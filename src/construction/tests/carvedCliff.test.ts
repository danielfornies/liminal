import { archetypes } from '../../design/archetypes';
import { gardenPitch, gardensAcross, legAcross } from '../../design/windingWay';
import type { Vec2 } from '../../types/geometry';
import { chunkKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { faceOn, lane } from '../elements/carvedCliff';
import { cellMeters, flood, type Surface } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

/** How far over the steps no rock may come, short of the height of a head. */
const stride = { over: 0.14, under: 1.7 };

/** Rooms of the gardens side by side, and all that can be got to on foot from the brink of the first of them. */
const walkGardens = (seed: number, columns: readonly number[], rows: readonly number[]) => {
    const layout = new WorldLayout(seed, emptySave(), { archetype: 'hangingGardens' });
    const rooms = new Map(
        rows.flatMap((z) =>
            columns.map((x) => {
                const context = build(layout.commitInfo({ x, z }));
                return [
                    chunkKey({ x, z }),
                    { context, graph: walkGraph(context), reached: new Set<Surface>() },
                ] as const;
            }),
        ),
    );
    const waiting: { x: number; z: number; starts: [number, number][] }[] = [];
    const first = rooms.get(chunkKey({ x: columns[0], z: rows[0] }));
    if (!first) throw new Error('no rooms');

    waiting.push({
        x: columns[0],
        z: rows[0],
        starts: [[first.graph.count * 2 + 2, first.graph.grounds[first.graph.count * 2 + 2]]],
    });
    for (let next = waiting.pop(); next; next = waiting.pop()) {
        const { x, z, starts } = next;
        const room = rooms.get(chunkKey({ x, z }));
        if (!room) continue;

        const { count, surfaces } = room.graph;
        const fresh = [...flood(room.graph, starts)].filter((surface) => !room.reached.has(surface));
        if (!fresh.length) continue;

        for (const surface of fresh) room.reached.add(surface);
        for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const across = Array.from({ length: count }, (_, step): [number, number][] => {
                const from = dx ? step * count + (dx > 0 ? count - 1 : 0) : (dz > 0 ? count - 1 : 0) * count + step;
                const to = dx ? step * count + (dx > 0 ? 0 : count - 1) : (dz > 0 ? 0 : count - 1) * count + step;
                return surfaces[from].filter((surface) => room.reached.has(surface)).map(({ height }) => [to, height]);
            }).flat();
            if (across.length) waiting.push({ x: x + dx, z: z + dz, starts: across });
        }
    }
    return [...rooms.values()];
};

describe('the gardens down the cliff', () => {
    test.each([3, 7])('seed %i: every ledge is got to on foot from the brink, and nowhere is the sea', (seed) => {
        const stood = new Set<number>();
        for (const { context, graph, reached } of walkGardens(seed, [0, 1, 2, 3], [-2, -1, 0])) {
            const face = faceOn(context);
            if (!face?.way.gardens) continue;

            const { gardens } = face.way;
            for (const [index, surfaces] of graph.surfaces.entries()) {
                if (!surfaces.some((surface) => reached.has(surface))) continue;

                const at: Vec2 = [
                    ((index % graph.count) + 0.5) * cellMeters,
                    (Math.floor(index / graph.count) + 0.5) * cellMeters,
                ];
                const { across } = face.onFace(at);
                if (across > 0 && across < gardensAcross(face.way))
                    stood.add(Math.floor(across / gardenPitch(gardens)));
                expect(across).toBeLessThan(legAcross(face.way, face.way.legs - 1)[1] + 0.3);
            }
        }
        expect([...stood].sort()).toEqual([0, 1, 2]);
    });
});

describe('the stair cut into the cliff', () => {
    test.each([
        { id: 'carvedCliff', seed: 3, row: 0 },
        { id: 'carvedCliff', seed: 7, row: 0 },
        { id: 'hangingGardens', seed: 7, row: 1 },
    ] as const)('$id, seed $seed: is clear of rock from its steps to the height of a head', ({ id, seed, row }) => {
        const layout = new WorldLayout(seed, emptySave(), { archetype: id });
        let steps = 0;
        for (let column = 0; column < 6; column++) {
            const context = new ChunkContext(layout.commitInfo({ x: column, z: row }), 1);
            archetypes[id].build(context);
            const face = faceOn(context);
            if (!face) continue;

            for (const { slot, positions } of context.mesh.entries()) {
                if (slot.material === 'carvedStone') steps += positions.length / 9;
                if (slot.material !== 'cliffRock' && slot.material !== 'cliffWet') continue;

                for (let at = 0; at < positions.length; at += 3) {
                    const [x, y, z] = [positions[at], positions[at + 1], positions[at + 2]];
                    const { along, across } = face.onFace([x, z]);
                    const leg = Array.from({ length: face.way.legs }, (_, each) => each).find(
                        (each) => Math.abs(across - legAcross(face.way, each)[0] - lane.middle) < lane.half - 0.1,
                    );
                    if (leg === undefined || Math.abs(y - face.legHeight(leg, along)) > stride.under) continue;

                    expect(y - context.groundHeight([x, z]), `${column} at ${x},${z}`).toBeLessThan(stride.over);
                }
            }
        }
        expect(steps).toBeGreaterThan(300);
    });
});
