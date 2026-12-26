import { middleOf } from '../../design/coast';
import { alongShore, coastConfig, onSpur } from '../../design/coastLand';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkAt, chunkKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { cellMeters, flood } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

const seeds = [1, 4, 6];
const size = worldConfig.chunkSize;

/** The rooms of the walk beside a bay, and how many ways lead down to the shore from each. */
const roomsBeside = (layout: WorldLayout, bay: number): { chunk: ChunkCoordinates; along: number; ways: number }[] => {
    const { from, to } = layout.journey?.bays?.bays[bay] ?? { from: 0, to: 0 };
    return [...(layout.journey?.places ?? [])]
        .filter(([, { along }]) => along >= from && along <= to)
        .map(([key, { along }]) => {
            const [x, z] = key.split(',').map(Number);
            const chunk = { x, z };
            const edges = layout.edgesOf(chunk);
            const ways = sides.filter(
                (side) => layout.isSea(neighborOf(chunk, side)) && edges[side].shape.kind !== 'wall',
            );
            return { chunk, along, ways: ways.length };
        });
};

const bayOfKind = (layout: WorldLayout, kind: string): number =>
    layout.journey?.bays?.kinds.findIndex((each) => each === kind) ?? -1;

/** The spur across the first shore of a walk that has one: where it lies, the rooms beside that shore, and those it stands in. */
const spurOf = (seed: number) => {
    const layout = new WorldLayout(seed, emptySave());
    const outward = layout.outToSea;
    const rooms = roomsBeside(layout, bayOfKind(layout, 'cutOff'));
    const shore = rooms
        .flatMap(({ chunk }) => sides.map((side) => neighborOf(chunk, side)))
        .find((chunk) => layout.isSea(chunk));
    const spur = shore && layout.commitInfo(shore).ground?.coast?.spur;
    if (!shore || spur === undefined) throw new Error(`no spur in ${seed}`);

    const [x, z] = middleOf(shore);
    const start = x * outward[0] + z * outward[1];
    const held = new Map<string, ChunkCoordinates>();
    for (let toSea = start - 200; toSea < start + 260; toSea += 2) {
        const chunk = chunkAt(...onSpur(spur, outward, toSea), size);
        if (layout.isSea(chunk) && layout.chunk(chunk).archetype === 'seaSpur') held.set(chunkKey(chunk), chunk);
    }
    return { seed, layout, spur, rooms, held: [...held.values()] };
};

/**
 * What lies on either side of a spur in one of its rooms: whether there is a shore on both, whether its tip and the bed
 * past it are there too, and whether anyone can walk from the one side to the other.
 */
const sidesOfSpur = (layout: WorldLayout, spur: number, chunk: ChunkCoordinates) => {
    const graph = walkGraph(build(layout.commitInfo(chunk)));
    const level = layout.seaLevelNear(chunk) ?? 0;
    const outward = layout.outToSea;
    const cells = graph.grounds.map((ground, index) => {
        const [i, j] = [index % graph.count, Math.floor(index / graph.count)];
        const at: Vec2 = [chunk.x * size + (i + 0.5) * cellMeters, chunk.z * size + (j + 0.5) * cellMeters];
        const line = onSpur(spur, outward, at[0] * outward[0] + at[1] * outward[1]);
        const past = alongShore(at, outward) - alongShore(line, outward);
        return { index, ground, past, out: layout.seaAt(at, level).out };
    });
    const { until, half, side } = coastConfig.spur;
    const beside = cells.filter(({ out, past }) => out < until - 4 && Math.abs(past) > half + side + 0.6);
    const [near, far] = [beside.filter(({ past }) => past < 0), beside.filter(({ past }) => past > 0)];
    const reached = flood(
        graph,
        near.map(({ index, ground }) => [index, ground]),
    );
    return {
        ashore: near.length > 0 && far.length > 0,
        hasTip: cells.some(({ out }) => out > until),
        isCrossed: far.some(({ index }) => graph.surfaces[index].some((surface) => reached.has(surface))),
    };
};

describe('the shores that shut the walk in', () => {
    const cutOff = seeds.map(spurOf);

    test.each(seeds)('seed %i: a cove has one way down to it', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const ways = roomsBeside(layout, bayOfKind(layout, 'cove')).filter((room) => room.ways > 0);
        expect(ways.length).toBeGreaterThan(0);
        const alongs = ways.map(({ along }) => along);
        expect(Math.max(...alongs) - Math.min(...alongs)).toBeLessThan(3.5);
    });

    test('no room of the walk leads down to the shore beside a spur', () => {
        for (const { layout, spur, rooms } of cutOff)
            for (const { chunk, ways } of rooms) {
                const off = Math.abs(alongShore(middleOf(chunk), layout.outToSea) - spur);
                if (off < size) expect(ways).toBe(0);
            }
    });

    test('a spur of rock is passed inland or round its tip, never over it', () => {
        let [barred, rounded] = [0, 0];
        for (const { seed, layout, spur, held } of cutOff) {
            expect(held.length).toBeGreaterThan(2);
            for (const chunk of held) {
                const { ashore, hasTip, isCrossed } = sidesOfSpur(layout, spur, chunk);
                if (!ashore) continue;
                if (hasTip) rounded += isCrossed ? 1 : 0;
                else {
                    barred++;
                    expect(isCrossed, `seed ${seed} at ${chunk.x},${chunk.z}`).toBe(false);
                }
            }
        }
        expect(barred).toBeGreaterThan(3);
        expect(rounded).toBeGreaterThan(0);
    });
});
