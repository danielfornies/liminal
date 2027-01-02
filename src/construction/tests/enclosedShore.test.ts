import { middleOf } from '../../design/coast';
import { alongShore, coastConfig, onSpur, type Spur } from '../../design/coastLand';
import { waveEbb, waveSpan } from '../../design/greatWave';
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

/** A chunk of the sea beside a bay of the walk, as near as there is to `at` along it, and the spur across its shore nearest that, if there is one. */
const shoreBy = (layout: WorldLayout, bay: number, at?: number): { shore?: ChunkCoordinates; spur?: Spur } => {
    const { from, to } = layout.journey?.bays?.bays[bay] ?? { from: 0, to: 0 };
    const off = ({ along }: { along: number }) => Math.abs(along - (at ?? (from + to) / 2));
    const shore = roomsBeside(layout, bay)
        .sort((a, b) => off(a) - off(b))
        .flatMap(({ chunk }) => sides.map((side) => neighborOf(chunk, side)))
        .find((chunk) => layout.isSea(chunk));
    return { shore, spur: shore && layout.commitInfo(shore).ground?.coast?.spur };
};

/**
 * The spur across the first shore of a walk that is cut off, or the one at its further headland: where it lies, the rooms beside
 * that shore, and those it stands in.
 */
const spurOf = (seed: number, isHeadland = false) => {
    const layout = new WorldLayout(seed, emptySave());
    const outward = layout.outToSea;
    const bay = bayOfKind(layout, 'cutOff');
    const rooms = roomsBeside(layout, bay);
    const { shore, spur } = shoreBy(layout, bay, isHeadland ? layout.journey?.bays?.bays[bay].to : undefined);
    if (!shore || !spur) throw new Error(`no spur in ${seed}`);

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
 * What lies on either side of a spur in one of its rooms: whether there is ground on both, whether the bed past its tip is
 * there too, whether anyone can walk from the one side to the other, and whether each side there is leads out past the tip.
 */
const sidesOfSpur = (layout: WorldLayout, spur: Spur, chunk: ChunkCoordinates) => {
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
    const { half, side } = coastConfig.spur;
    const { until } = spur;
    const beside = cells.filter(({ out, past }) => out < until - 4 && Math.abs(past) > half + side + 0.6);
    const [near, far] = [beside.filter(({ past }) => past < 0), beside.filter(({ past }) => past > 0)];
    const beyond = cells.filter(({ out }) => out > until + 0.5);
    const reaches = (from: typeof cells, to: typeof cells): boolean => {
        const reached = flood(
            graph,
            from.map(({ index, ground }) => [index, ground]),
        );
        return to.some(({ index }) => graph.surfaces[index].some((surface) => reached.has(surface)));
    };
    const held = [near, far].filter((cellsBeside) => cellsBeside.length > 0);
    return {
        ashore: held.length === 2,
        hasTip: beyond.length > 0,
        isCrossed: reaches(near, far),
        isRounded: held.length > 0 && beyond.length > 0 && held.every((cellsBeside) => reaches(cellsBeside, beyond)),
    };
};

describe('the shores that shut the walk in', () => {
    const cutOff = seeds.map((seed) => spurOf(seed));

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
                const off = Math.abs(alongShore(middleOf(chunk), layout.outToSea) - spur.along);
                if (off < size) expect(ways).toBe(0);
            }
    });

    test.each([
        ['a spur of rock', cutOff],
        ['the headland a beach ends at', seeds.map((seed) => spurOf(seed, true))],
    ])('%s is passed inland or round its tip, never over it', (_, spurs) => {
        let [barred, rounded] = [0, 0];
        for (const { seed, layout, spur, held } of spurs) {
            expect(held.length).toBeGreaterThan(2);
            for (const chunk of held) {
                const { ashore, hasTip, isCrossed, isRounded } = sidesOfSpur(layout, spur, chunk);
                if (isRounded) rounded++;
                if (!ashore || hasTip) continue;

                barred++;
                expect(isCrossed, `seed ${seed} at ${chunk.x},${chunk.z}`).toBe(false);
            }
        }
        expect(barred).toBeGreaterThan(3);
        expect(rounded).toBeGreaterThan(0);
    });

    test('nobody rounds a spur but under water, however far the tide has drawn out before the wave', () => {
        for (const { seed, layout } of cutOff) {
            const { bays, kinds } = layout.journey?.bays ?? { bays: [], kinds: [] };
            for (const bay of kinds.keys()) {
                if (kinds[bay] !== 'cutOff') continue;

                const { shore, spur } = shoreBy(layout, bay);
                if (!shore || !spur) throw new Error(`no spur in ${seed} at bay ${bay}`);

                const [x, z] = middleOf(shore);
                const outward = layout.outToSea;
                const start = x * outward[0] + z * outward[1];
                const level = layout.seaLevelNear(shore) ?? 0;
                const [, nearest] = waveSpan({ bays }, bay, true);
                const pastTip = Array.from({ length: 160 }, (_, metres) => onSpur(spur, outward, start + metres))
                    .filter((at) => layout.isSea(chunkAt(...at, size)))
                    .map((at) => layout.seaAt(at, level))
                    .filter(({ out }) => out > spur.until && out < spur.until + 12);
                for (const { depth } of pastTip) expect(depth - waveEbb(nearest)).toBeGreaterThan(2);
            }
        }
    });

    test('a dream planned before the tide had a say in it keeps its spurs as they are', () => {
        const layout = new WorldLayout(seeds[0], { ...emptySave(), journey: 30 });
        expect(shoreBy(layout, bayOfKind(layout, 'cutOff')).spur?.until).toBe(coastConfig.spur.until);
    });
});
