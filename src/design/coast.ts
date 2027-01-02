import { smoothstep } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { chunkKey } from '../world/chunkKeys';
import { type Bays, bayNear, headlandsBy, seawardWidthAt, spurBy, standoffAt } from './coastBays';
import { alongShore, backshoreOf, coastConfig, type LandsEnd, outWhereDeep, type Spur, waterlineOf } from './coastLand';
import { waveEbb, waveSpan } from './greatWave';
import { bandHalfWidthAt, bandHeading, bandRoomToward, type JourneyPlan, laysTideSpurs, placeOf } from './journey';
import type { LandForm } from './landForm';
import { worldConfig } from './worldConfig';

/** Where the sea lies in a world: how far out any point is, and which chunks are its own. */
export type Coast = {
    /** How far a world point lies offshore, in metres out from the band's edge; negative inland. */
    offshoreAt: (point: Vec2) => number;
    /** The spur of rock across the shore nearest a chunk, in its bay or at a headland of it; undefined where none is. */
    spurAt?: (chunk: ChunkCoordinates) => Spur | undefined;
    /** Whether a chunk lies past a headland its bay's beach ends at, where nobody comes. */
    isPastHeadland?: (chunk: ChunkCoordinates) => boolean;
    /** How far along the walk the headlands lie that the beach a chunk lies by ends at, in chunks; none where it runs on. */
    headlandsOf?: (chunk: ChunkCoordinates) => Vec2 | undefined;
    /** The bay a chunk lies by. */
    bayOf: (chunk: ChunkCoordinates) => number;
    /** Whether a chunk is the sea's: its water, its bed, or the shore between it and the band. */
    isSea: (chunk: ChunkCoordinates) => boolean;
    /** The room of the band inland of a chunk of the sea, whose place its shore belongs to; none in a preview. */
    inlandOf: (chunk: ChunkCoordinates) => ChunkCoordinates | undefined;
};

const size = worldConfig.chunkSize;

/** How far inland of the shore's line the coast's own ground still runs on, in metres: past it the world is walled off. */
const dryMargin = 1.5 * size;

/** Samples of the band's line either side of a point's own that may be the nearest to it, in chunks along it. */
const nearestWithin = 16;

/** How far off, in chunks, a point lies where no stretch of the band is near enough to measure from: out over the abyss. */
const outOfReach = 1000;

export const middleOf = ({ x, z }: ChunkCoordinates): Vec2 => [(x + 0.5) * size, (z + 0.5) * size];

/** Reads `at` on the lattice the whole coast is worked out on, even between its points, keeping what it worked out. */
const onLattice = (at: (point: Vec2) => number): ((point: Vec2) => number) => {
    const known = new Map<number, number>();
    const { lattice } = coastConfig;
    const node = (i: number, j: number): number => {
        const key = (i + 32_768) * 65_536 + j + 32_768;
        let value = known.get(key);
        if (value === undefined) {
            if (known.size > 200_000) known.clear();
            value = at([i * lattice, j * lattice]);
            known.set(key, value);
        }
        return value;
    };
    return ([x, z]) => {
        const [u, v] = [x / lattice, z / lattice];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [s, t] = [u - i, v - j];
        const near = s ? node(i, j) * (1 - s) + node(i + 1, j) * s : node(i, j);
        if (!t) return near;

        return near * (1 - t) + (s ? node(i, j + 1) * (1 - s) + node(i + 1, j + 1) * s : node(i, j + 1)) * t;
    };
};

/** How far past a headland, in chunks, a chunk's middle lies once none of the headland's rock can be in it. */
const clearOfHeadland = 1.15;

/**
 * The spurs of rock across a bay's shore: the one that cuts it off, and those at its headlands. Where the tide has a say in
 * them, their tips stand under water even once the great wave has come as near as that bay lets it, so nobody ever walks
 * round one dry.
 */
const spursIn = (seed: number, { edition, spine: [start], dealt }: JourneyPlan, bays: Bays, bay: number): Spur[] => {
    const across = spurBy(seed, bays, bay);
    const alongs = [...(across === undefined ? [] : [across]), ...(headlandsBy(bays, bay) ?? [])];
    if (!alongs.length) return [];

    const [x, z] = bandHeading(seed);
    // The sea lies square to the band's heading, on the one side of it.
    const outward: Vec2 = [-z * bays.side, x * bays.side];
    const { until, under, further } = coastConfig.spur;
    const [, nearest] = waveSpan(bays, bay, true);
    const tip = laysTideSpurs(edition) ? outWhereDeep(waveEbb(nearest) + under) + (dealt ? further : 0) : until;
    return alongs.map((along) => ({
        along: alongShore([(start.x + x * along) * size, (start.z + z * along) * size], outward),
        until: tip,
    }));
};

/** The coast along a journey, on the side its bays lie. */
export const layCoast = (seed: number, plan: JourneyPlan, bays: Bays): Coast => {
    const heading = bandHeading(seed);
    const [start] = plan.spine;
    const step = plan.spine[1].along - start.along;
    const projected = ([x, z]: Vec2) => (x / size - start.x) * heading[0] + (z / size - start.z) * heading[1];
    const nearest = (point: Vec2) => {
        const [x, z] = [point[0] / size, point[1] / size];
        const middle = projected(point);
        const first = Math.max(0, Math.floor((middle - nearestWithin) / step));
        const last = Math.min(plan.spine.length - 1, Math.ceil((middle + nearestWithin) / step));
        let best = plan.spine[Math.min(first, plan.spine.length - 1)];
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let index = first; index <= last; index++) {
            const sample = plan.spine[index];
            const distance = (sample.x - x) ** 2 + (sample.z - z) ** 2;
            if (distance < bestDistance) [best, bestDistance] = [sample, distance];
        }
        const across = (x - best.x) * -best.tangent[1] + (z - best.z) * best.tangent[0];
        return { sample: best, distance: Math.sqrt(bestDistance), across: across * bays.side };
    };
    const offshoreAt = onLattice((point) => {
        const { sample, distance, across } = nearest(point);
        const reach = Math.min(distance, outOfReach);
        const beyond =
            (across < 0 ? -reach : reach) - seawardWidthAt(bays, sample.along, bandHalfWidthAt(seed, sample.along));
        return (beyond - standoffAt(seed, bays, projected(point))) * size;
    });
    const bayOf = (chunk: ChunkCoordinates) => bayNear(bays, projected(middleOf(chunk))) ?? 0;
    const spurs = bays.bays.map((_, bay) => spursIn(seed, plan, bays, bay));
    const [headingX, headingZ] = heading;
    const outward: Vec2 = [-headingZ * bays.side, headingX * bays.side];
    const headlandsOf = (chunk: ChunkCoordinates) => headlandsBy(bays, bayOf(chunk));
    const seaChunks = new Map<string, boolean>();
    const inland = new Map<string, ChunkCoordinates | undefined>();
    return {
        offshoreAt,
        bayOf,
        spurAt: (chunk) => {
            const here = alongShore(middleOf(chunk), outward);
            const off = ({ along }: Spur) => Math.abs(along - here);
            return spurs[bayOf(chunk)]?.reduce<Spur | undefined>(
                (near, spur) => (near && off(near) <= off(spur) ? near : spur),
                undefined,
            );
        },
        headlandsOf,
        isPastHeadland: (chunk) => {
            const headlands = headlandsOf(chunk);
            if (!headlands) return false;

            const along = projected(middleOf(chunk));
            return along < headlands[0] - clearOfHeadland || along > headlands[1] + clearOfHeadland;
        },
        isSea: (chunk) => {
            const key = chunkKey(chunk);
            let sea = seaChunks.get(key);
            if (sea === undefined) {
                const middle = middleOf(chunk);
                const along = projected(middle);
                const beside = bays.bays.some(({ from, to }) => along > from - 1 && along < to + 1);
                sea =
                    !placeOf(plan, chunk) &&
                    along > 0 &&
                    nearest(middle).across > 0 &&
                    offshoreAt(middle) > (beside ? -dryMargin : 0);
                seaChunks.set(key, sea);
            }
            return sea;
        },
        inlandOf: (chunk) => {
            const key = chunkKey(chunk);
            if (!inland.has(key)) {
                const { sample, distance } = nearest(middleOf(chunk));
                // Infinitely far where no stretch of the walk is within `nearestWithin`, as far behind its start.
                if (!Number.isFinite(distance)) return undefined;

                inland.set(key, bandRoomToward(plan, chunk, sample));
            }
            return inland.get(key);
        },
    };
};

/** The waterline of a preview, in metres offshore, over a plain back of the shore. */
const plainWaterline = (end: LandsEnd): number => waterlineOf(backshoreOf(end), 0, end);

/**
 * The coast a preview is laid on. Of the whole zone: the sea to the south, the origin on its beach. Of one room of it:
 * every chunk as far `out` past the waterline as that room lies, give or take a few metres, so the bed rolls under it, and
 * the land meeting the sea in the way it asks for.
 */
export const previewCoast = (out?: number, end: LandsEnd = 'beach'): Coast => ({
    offshoreAt: ([x, z]) => {
        if (out === undefined) return z + plainWaterline(end) - 26;

        const wave = (at: number) => smoothstep(0, 1, Math.abs(((((at / (size * 2)) % 2) + 2) % 2) - 1)) - 0.5;
        return plainWaterline(end) + out + 5 * wave(x) + 9 * wave(z + size);
    },
    bayOf: () => 0,
    isSea: () => true,
    inlandOf: () => undefined,
});

/** The coast a preview of a room with its front on the sea is laid on: rooms to the north, their floors on its beach. */
export const previewSeafront = (): Coast => ({
    offshoreAt: ([, z]) => z - size,
    bayOf: () => 0,
    isSea: ({ z }) => z > 0,
    inlandOf: () => undefined,
});

/** The way out to the open sea from anywhere on the land of a world, a unit vector; to the south where no walk has one. */
export const wayToSea = (seed: number, landForm: LandForm | undefined): Vec2 => {
    if (!landForm) return [0, 1];

    const [x, z] = bandHeading(seed);
    return [-z * landForm.bays.side, x * landForm.bays.side];
};
