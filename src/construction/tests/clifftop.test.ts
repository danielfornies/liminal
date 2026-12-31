import { alongShore, coastConfig, guardOut } from '../../design/coastLand';
import { cliffWays, faceOf, legAcross, swayAt } from '../../design/windingWay';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { cellMeters, flood } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

/** The rooms on top of the cliffs beside a bay of a drift, and the ways out to them from the walk. */
const clifftopOf = (seed: number, bay: number) => {
    const layout = new WorldLayout(seed, emptySave());
    const bays = layout.journey?.bays;
    const { from, to } = bays?.bays[bay] ?? { from: 0, to: 0 };
    const rooms = new Map<string, ChunkCoordinates>();
    let ways = 0;
    for (const [key, { along }] of layout.journey?.places ?? []) {
        if (along < from || along > to) continue;

        const [x, z] = key.split(',').map(Number);
        for (const side of sides) {
            const beside = neighborOf({ x, z }, side);
            if (!layout.isSea(beside) || layout.edgesOf({ x, z })[side].shape.kind === 'wall') continue;

            ways++;
            // Down to the last railing of whatever goes down the cliff.
            const [outX, outZ] = layout.outToSea;
            const down = [1, 2, 3, 4].map((by) => ({
                x: Math.round(beside.x + outX * by),
                z: Math.round(beside.z + outZ * by),
            }));
            const next = [beside, ...down, ...sides.map((way) => neighborOf(beside, way))];
            for (const each of next.flatMap((chunk) => [chunk, ...sides.map((way) => neighborOf(chunk, way))]))
                if (
                    layout.isSea(each) &&
                    ['seaCliff', 'seaBank', 'hangingGardens'].includes(layout.chunk(each).archetype)
                )
                    rooms.set(`${each.x},${each.z}`, each);
        }
    }
    return { layout, kind: bays?.kinds[bay], ways, rooms: [...rooms.values()] };
};

/** The bed of the sea straight out from rooms by it, as far as any lock stands. */
const bedsOff = (layout: WorldLayout, rooms: readonly ChunkCoordinates[]): ChunkCoordinates[] => {
    const [outX, outZ] = layout.outToSea;
    return rooms
        .flatMap(({ x, z }) =>
            Array.from({ length: 14 }, (_, index) => ({
                x: Math.round(x + outX * (index + 4)),
                z: Math.round(z + outZ * (index + 4)),
            })),
        )
        .filter((bed) => layout.isSea(bed));
};

const { hanging } = cliffWays;

/** How far out a world point lies off a shore that ends in a cliff, as if the face of it ran straight. */
const straightOut = (layout: WorldLayout, end: keyof typeof limits, point: Vec2, level: number): number => {
    const { out } = layout.seaAt(point, level);
    return end === 'hanging' ? out - swayAt(hanging, alongShore(point, layout.outToSea)) : out;
};

/** How far out nobody gets, and up to where the land is as it stands on top, by how it ends there. */
const limits = {
    bank: { brink: guardOut('bank'), guard: guardOut('bank') },
    hanging: {
        brink: -hanging.beach - faceOf(hanging),
        guard: legAcross(hanging, hanging.legs - 1)[1] - 0.12 - hanging.beach - faceOf(hanging),
    },
};

describe('the first two bays of a drift', () => {
    const bays = [
        { bay: 0, kind: 'glimpsed', end: 'bank' },
        { bay: 1, kind: 'hanging', end: 'hanging' },
    ] as const;
    test.each([2, 5].flatMap((seed) => bays.map((each) => ({ seed, ...each }))))(
        'seed $seed: the $kind one is walked out to on top of its cliffs, and never got down to the water from, nor come up under',
        ({ seed, bay, kind, end }) => {
            const { layout, kind: laid, ways, rooms } = clifftopOf(seed, bay);
            expect(laid).toBe(kind);
            expect(ways).toBeGreaterThan(2);
            expect(bedsOff(layout, rooms).map((bed) => layout.chunk(bed).archetype)).not.toContain('seaHatch');
            let railed = 0;
            const { brink, guard } = limits[end];
            const off = (chunk: ChunkCoordinates) => {
                const middle: Vec2 = [(chunk.x + 0.5) * 16, (chunk.z + 0.5) * 16];
                return Math.abs(straightOut(layout, end, middle, layout.seaLevelNear(chunk) ?? 0) - guard);
            };
            for (const chunk of rooms.sort((a, b) => off(a) - off(b)).slice(0, 6)) {
                const context = build(layout.commitInfo(chunk));
                const graph = walkGraph(context);
                const level = layout.seaLevelNear(chunk) ?? 0;
                const outs = Array.from({ length: graph.count ** 2 }, (_, index) => {
                    const [i, j] = [index % graph.count, Math.floor(index / graph.count)];
                    const [x, z] = [(i + 0.5) * cellMeters, (j + 0.5) * cellMeters];
                    return straightOut(layout, end, [x + chunk.x * context.size, z + chunk.z * context.size], level);
                });
                // On the path as well as on top: whoever is on any leg of it gets no further either.
                const top = outs.flatMap((out, index): [number, number][] =>
                    out < guard - 0.8 ? [[index, graph.grounds[index]]] : [],
                );
                const reached = flood(graph, top);
                const where = `seed ${seed} at ${chunk.x},${chunk.z}`;
                for (const [index, out] of outs.entries()) {
                    if (Math.abs(out - guard) < 0.2) railed++;
                    if (out < guard + 0.6) continue;

                    expect(
                        graph.surfaces[index].some((surface) => reached.has(surface)),
                        where,
                    ).toBe(false);
                }
                for (const [index] of top.filter(([index]) => outs[index] < brink - 0.8))
                    expect(graph.grounds[index] - level, where).toBeGreaterThan(coastConfig.cliff.least - 3);
            }
            expect(railed).toBeGreaterThan(20);
        },
    );
});
