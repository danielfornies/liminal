import { clamp, lerp } from '../shared/math';
import { hash, SeededRandom, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { liesOpen } from './openYards';
import { worldConfig } from './worldConfig';

/**
 * What stands on the roofs of the works, a skyline round every yard: towers of plant built as a great organ is, a
 * chimney on every corner where one draws in, a rank of pipes from each to the next, and a sheaf of chimneys out of its
 * head, so that they set off from high up and climb higher still. It is worked out over the whole world, in rises tens of metres across with low roofs
 * between, and lies lower by an open yard, so that the cathedrals past the works show over it (`chimneyCathedrals.ts`).
 */

/**
 * A chimney in its chunk, in metres over the roof the plan gives it: where it stands, the radius of its foot, how high the
 * ledge under it and its lip lie, and what it pours out.
 */
export type RoofChimney = { at: Vec2; radius: number; foot: number; top: number; pours?: 'smoke' | 'fire' };

/** One storey of a heap of plant: its middle, how wide it is along x and z, the heights it fills over the planned roof, and how it is turned. */
export type RoofStorey = { at: Vec2; size: Vec2; from: number; to: number; turns: number };

/**
 * A rank of pipes such as an organ has, each as thick as a chimney, tall beside what stands at its ends and sweeping down
 * between: the middle of its foot, how high that lies, how wide the rank is and how tall its longest pipe, and which way it
 * looks, in radians.
 */
export type PipeRank = { at: Vec2; foot: number; wide: number; tall: number; facing: number };

export type Roofscape = {
    storeys: readonly RoofStorey[];
    chimneys: readonly RoofChimney[];
    ranks: readonly PipeRank[];
};

export const roofChimneyConfig = {
    /** The places whose roofs carry them. */
    zone: 'works' satisfies ZoneId,
    /** Metres from one rise to the next. */
    apart: 92,
    /** How high a storey of a heap is, how wide the tower at its foot, how narrow it may get, and how far it draws in on every side
     * where it does, in metres. */
    storey: { height: 9, widest: 13.2, narrowest: 5.6, ledge: [1.5, 2.1] },
    /** The most storeys, at a summit. */
    storeys: 6,
    /** How far over their ledge chimneys rise, on the way up and on the crown of a heap, where the roofs are lowest and at a summit. */
    rises: { ledge: [13, 34], crown: [18, 62] },
    /** How much of its height a rise keeps in the chunks round an open yard. */
    foothill: 0.6,
    /** How far up a rise a roof must lie to carry more than a chimney by itself, and the share of the others with one. */
    plain: 0.2,
    alone: 0.4,
    /** Of the ledges with chimneys, the share where one burns, and where they smoke; the others are cold. */
    pours: { fire: 0.17, smoke: 0.4 },
} as const;

const { chunkSize: size } = worldConfig;

/** How far up a rise the roof of a chunk lies, from 0 in the plains between them to 1 at a summit. */
export const chimneysHeaped = (seed: number, { x, z }: ChunkCoordinates): number => {
    const chunks = roofChimneyConfig.apart / size;
    const risen = clamp(0.6 + 0.95 * valueNoise(x / chunks, z / chunks, hash(seed, 'chimneys heaped')), 0, 1);
    const isByYard = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => liesOpen(seed, { x: x + dx, z: z + dz })));
    return risen * (isByYard ? roofChimneyConfig.foothill : 1);
};

/** A stretch of a tower as wide all the way up: half its width and the heights it fills. */
type Stage = { half: number; from: number; to: number };

/** A tower of plant, each storey standing on the one below and often drawn in from it on every side alike. */
const towerOf = (random: SeededRandom, count: number): { storeys: RoofStorey[]; stages: Stage[] } => {
    const { height, widest, narrowest, ledge } = roofChimneyConfig.storey;
    const storeys: RoofStorey[] = [];
    const stages: Stage[] = [];
    let half = widest / 2;
    let from = 0;
    for (let storey = 0; storey < count; storey++) {
        const wide = random.range(ledge[0], ledge[1]);
        const drawsIn = storey > 0 && random.chance(0.7) && half - wide >= narrowest / 2;
        if (drawsIn) half -= wide;
        const to = from + height * random.range(0.75, 1.25);
        storeys.push({ at: [size / 2, size / 2], size: [half * 2, half * 2], from, to, turns: random.integer(0, 3) });
        if (drawsIn || !storey) stages.push({ half, from, to });
        else stages[stages.length - 1].to = to;
        from = to;
    }
    return { storeys, stages };
};

/** What the chimneys of a ledge pour out. Only one of them ever burns. */
const pouredOn = (random: SeededRandom): ((index: number) => Pick<RoofChimney, 'pours'>) => {
    const { fire, smoke } = roofChimneyConfig.pours;
    const drawn = random.next();
    return (index) => {
        if (drawn < fire) return index ? {} : { pours: 'fire' };

        return drawn < fire + smoke && index < 2 ? { pours: 'smoke' } : {};
    };
};

/** What stands round a stage of a tower: a chimney on every corner, and before every side a rank of pipes from one to the next. */
const organOn = (
    random: SeededRandom,
    { half, from, to }: Stage,
    heaped: number,
): Pick<Roofscape, 'chimneys' | 'ranks'> => {
    const poured = pouredOn(random);
    const { ledge } = roofChimneyConfig.rises;
    const rise = lerp(ledge[0], ledge[1], heaped) * random.range(0.8, 1.15);
    const middle = size / 2;
    const radius = random.range(0.66, 0.8);
    const corner = half + radius * 0.6;
    return {
        chimneys: Array.from({ length: 4 }, (_, index) => ({
            at: [middle + (index % 2 ? corner : -corner), middle + (index < 2 ? corner : -corner)],
            radius,
            foot: from,
            top: to + rise * random.range(0.95, 1.05),
            ...poured(index),
        })),
        ranks: Array.from({ length: 4 }, (_, side) => {
            const facing = (side * Math.PI) / 2;
            const out = half + 0.5;
            return {
                at: [middle + Math.sin(facing) * out, middle + Math.cos(facing) * out],
                foot: from,
                wide: (corner - radius) * 2 - 0.1,
                tall: to - from + rise * 0.7,
                facing,
            };
        }),
    };
};

/** Chimneys shoulder to shoulder on the crown of a heap, each lower the further it stands from the highest of them. */
const crownOf = (random: SeededRandom, { half: wide, to: height }: Stage, heaped: number): RoofChimney[] => {
    const count = 3 + Math.round(heaped * 4);
    const turned = random.range(0, Math.PI * 2);
    const { crown } = roofChimneyConfig.rises;
    const peak = lerp(crown[0], crown[1], heaped) * random.range(0.85, 1.1);
    const poured = pouredOn(random);
    return Array.from({ length: count }, (_, index) => {
        // Laid on a sunflower's spiral, so that they crowd round the highest without a gap.
        const away = 1.65 * Math.sqrt(index);
        const angle = turned + index * 2.4;
        const radius = lerp(1.3, 0.6, index / count) * (0.8 + heaped * 0.35);
        const within = (offset: number): number => size / 2 + clamp(offset, radius - wide, wide - radius);
        return {
            at: [within(Math.cos(angle) * away), within(Math.sin(angle) * away)],
            radius,
            foot: height,
            top: height + peak * lerp(1, 0.4, (index / count) ** 0.7) * (index ? random.range(0.9, 1.05) : 1),
            ...poured(index),
        };
    });
};

/** What stands on the roof of a chunk of the works, the same however often it is asked for. */
export const roofscapeOf = (seed: number, coordinates: ChunkCoordinates): Roofscape => {
    const random = new SeededRandom(hash(seed, 'roof chimneys', coordinates.x, coordinates.z));
    const heaped = chimneysHeaped(seed, coordinates);
    const { plain, alone, storeys: most, rises } = roofChimneyConfig;
    if (heaped < plain) {
        if (!random.chance(alone)) return { storeys: [], chimneys: [], ranks: [] };

        const at: Vec2 = [size * random.range(0.25, 0.75), size * random.range(0.25, 0.75)];
        const top = rises.crown[0] * random.range(0.9, 1.4);
        return { storeys: [], ranks: [], chimneys: [{ at, radius: 0.9, foot: 0, top, ...pouredOn(random)(0) }] };
    }

    const climbed = (heaped - plain) / (1 - plain);
    const count = Math.max(1, Math.round(most * climbed * random.range(0.65, 1.1)));
    const { storeys, stages } = towerOf(random, count);
    const organs = stages.map((stage) => organOn(random, stage, heaped));
    return {
        storeys,
        chimneys: [
            ...crownOf(random, stages[stages.length - 1], heaped),
            ...organs.flatMap(({ chimneys }) => chimneys),
        ],
        ranks: organs.flatMap(({ ranks }) => ranks),
    };
};
