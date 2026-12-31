import { lerp, smoothstep } from '../shared/math';
import { valueNoise } from '../shared/random';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ShoreShares } from './seaFloors';
import type { ShoreStyle } from './shores';

/**
 * What the water itself is like off a shore: how far it can be seen through, how much of its own colour it has, and what
 * hangs in it. The colour is the `sea` of the shore's finish (`zones/sea.ts`), and all of this goes with it.
 *
 * - `murk` is the share of the usual veil that hangs in it, 1 off a plain strand.
 * - `own` is how much of its colour its light keeps, for the silt that scatters the rest is grey, and `tint` what is steeped in
 *   it, a factor on that light.
 * - `swallows` is what a metre of it takes of the light coming down. Clear water takes the red first, and all goes blue; what
 *   has a wood or a marsh steeped in it takes the blue, and goes the brown of tea.
 * - `shafts` is how plainly the sun stands in it in beams.
 * - `motes` are the specks in it: their colour against the light there, how far they `shine` by themselves, how fast they
 *   `sink`, in metres a second, or below 0 rise, how large they are and how many there are, 1 being the usual of both.
 * - `jellies` is how thick jellyfish come in it, where they bloom, from 0 to 1.
 */
export type SeaWater = {
    murk: number;
    own: number;
    tint: Vec3;
    swallows: Vec3;
    shafts: number;
    motes: { color: Vec3; shine: number; sinks: number; size: number; share: number };
    jellies: number;
};

const strand: SeaWater = {
    murk: 0.95,
    own: 0.6,
    tint: [1.05, 1, 0.95],
    swallows: [0.25, 0.125, 0.135],
    shafts: 1.05,
    motes: { color: [1.3, 1.3, 1.25], shine: 0, sinks: 0.05, size: 1, share: 0.8 },
    jellies: 0.8,
};

const shoreWaters: Record<ShoreStyle, SeaWater> = {
    strand,
    /** Sun straight down through it, on sand that never settles. */
    dunes: {
        murk: 0.74,
        own: 0.75,
        tint: [1.12, 1.05, 0.86],
        swallows: [0.24, 0.105, 0.12],
        shafts: 1.4,
        motes: { color: [1.9, 1.5, 0.95], shine: 0, sinks: 0.09, size: 0.8, share: 0.9 },
        jellies: 0.6,
    },
    /** As brown as tea with what the wood has steeped in it, and leaves still coming down. */
    wood: {
        murk: 1.05,
        own: 0.75,
        tint: [3.6, 1.25, 0.62],
        swallows: [0.12, 0.155, 0.28],
        shafts: 1.25,
        motes: { color: [1.25, 0.95, 0.5], shine: 0, sinks: 0.13, size: 2.2, share: 0.55 },
        jellies: 0.35,
    },
    /** So cold that nothing clouds it. Needles of ice come up through it. */
    ice: {
        murk: 0.7,
        own: 0.8,
        tint: [0.85, 1, 1.1],
        swallows: [0.32, 0.135, 0.1],
        shafts: 0.95,
        motes: { color: [1.8, 2.3, 2.6], shine: 0, sinks: -0.11, size: 0.75, share: 0.75 },
        jellies: 1,
    },
    city: {
        murk: 1,
        own: 0.55,
        tint: [1.2, 1.12, 0.7],
        swallows: [0.18, 0.13, 0.155],
        shafts: 1,
        motes: { color: [1.35, 1.3, 1.2], shine: 0, sinks: 0.04, size: 1.7, share: 0.7 },
        jellies: 0.6,
    },
    /** Grey with the dust that comes off the wall. */
    seawall: {
        murk: 1.12,
        own: 0.35,
        tint: [1.06, 1.04, 0.9],
        swallows: [0.18, 0.13, 0.16],
        shafts: 0.9,
        motes: { color: [1.3, 1.25, 1.15], shine: 0, sinks: 0.16, size: 0.9, share: 1 },
        jellies: 0.5,
    },
    /** As blue as a pool, and something in it still glitters. */
    resort: {
        murk: 0.74,
        own: 0.9,
        tint: [0.9, 1.05, 1.05],
        swallows: [0.29, 0.108, 0.112],
        shafts: 1.3,
        motes: { color: [2.3, 1.9, 1.3], shine: 0, sinks: 0.035, size: 0.8, share: 0.6 },
        jellies: 0.9,
    },
    /** Small bubbles going up, as if from under a crowd. */
    pier: {
        murk: 0.95,
        own: 0.6,
        tint: [1.08, 0.95, 1.08],
        swallows: [0.19, 0.15, 0.125],
        shafts: 1.2,
        motes: { color: [1.9, 2, 2], shine: 0, sinks: -0.3, size: 1.1, share: 0.5 },
        jellies: 0.8,
    },
    /** Petals, or ash. */
    graves: {
        murk: 0.98,
        own: 0.65,
        tint: [0.92, 1.02, 0.94],
        swallows: [0.28, 0.122, 0.125],
        shafts: 1.15,
        motes: { color: [2, 1.95, 1.9], shine: 0, sinks: 0.07, size: 2, share: 0.4 },
        jellies: 0.8,
    },
    /** Lit from under as much as over, sparks going up through the soot. */
    black: {
        murk: 1.05,
        own: 0.9,
        tint: [1, 0.9, 0.85],
        swallows: [0.1, 0.2, 0.24],
        shafts: 0.7,
        motes: { color: [2.2, 0.75, 0.3], shine: 0.35, sinks: -0.16, size: 0.9, share: 0.6 },
        jellies: 0.15,
    },
    /** Hardly water: thick, and olive, and in no hurry. */
    mudflat: {
        murk: 1.28,
        own: 0.6,
        tint: [1.4, 1.1, 0.55],
        swallows: [0.14, 0.12, 0.24],
        shafts: 0.8,
        motes: { color: [1.05, 0.95, 0.7], shine: 0, sinks: 0.03, size: 1.5, share: 1 },
        jellies: 0.2,
    },
    /** Clear to the bottom at noon. */
    riviera: {
        murk: 0.58,
        own: 1.1,
        tint: [0.74, 1.05, 1.02],
        swallows: [0.29, 0.1, 0.105],
        shafts: 1.6,
        motes: { color: [1.7, 1.9, 1.8], shine: 0, sinks: 0.03, size: 0.7, share: 0.35 },
        jellies: 0.6,
    },
};

/** The water of the deep, alike off every shore: clear, colourless, and snowing for ever. */
const deepWater: SeaWater = {
    murk: 1,
    own: 0.45,
    tint: [0.9, 1, 1.05],
    swallows: [0.3, 0.13, 0.122],
    shafts: 0.7,
    motes: { color: [1.3, 1.3, 1.3], shine: 0, sinks: 0.06, size: 1.1, share: 1 },
    jellies: 0.9,
};

/** Metres out from the waterline over which the water of the place ashore gives way to that of the deep. */
const givesWay = { from: 62, to: 128 } as const;

/** Adds `share` of `more` to the water `sum`. */
const poured = (sum: SeaWater, more: SeaWater, share: number): SeaWater => {
    const add = (a: number, b: number): number => a + b * share;
    const each = (a: Vec3, b: Vec3): Vec3 => a.map((value, index) => add(value, b[index])) as Vec3;
    return {
        murk: add(sum.murk, more.murk),
        own: add(sum.own, more.own),
        tint: each(sum.tint, more.tint),
        swallows: each(sum.swallows, more.swallows),
        shafts: add(sum.shafts, more.shafts),
        motes: {
            color: each(sum.motes.color, more.motes.color),
            shine: add(sum.motes.shine, more.motes.shine),
            sinks: add(sum.motes.sinks, more.motes.sinks),
            size: add(sum.motes.size, more.motes.size),
            share: add(sum.motes.share, more.motes.share),
        },
        jellies: add(sum.jellies, more.jellies),
    };
};

const none: SeaWater = {
    murk: 0,
    own: 0,
    tint: [0, 0, 0],
    swallows: [0, 0, 0],
    shafts: 0,
    motes: { color: [0, 0, 0], shine: 0, sinks: 0, size: 0, share: 0 },
    jellies: 0,
};

/** The water where `shares` say how much each shore has a say, `out` metres from the waterline. */
export const waterOff = (shares: ShoreShares, out: number): SeaWater => {
    const lost = smoothstep(givesWay.from, givesWay.to, out);
    const ashore = shares.reduce((sum, [style, share]) => poured(sum, shoreWaters[style], share * (1 - lost)), none);
    return poured(ashore, deepWater, lost);
};

/** The water `amount` of the way from one to another, as it is swum through. */
export const waterBetween = (from: SeaWater, to: SeaWater, amount: number): SeaWater =>
    poured(poured(none, from, 1 - amount), to, amount);

/**
 * How the weather over it is met under the sea.
 *
 * - `sunlit` is from what share of the daylight being the sun's own its beams stand in the water, from what share in full, and how
 *   plainly then, 1 being as an eye in the shade of a cloud's edge has them.
 * - `gloom` is how bright the water is under a `fair` sky, and how much further than the day over it it dims under cloud, as a
 *   power of the light lost: the eye opens to a dark day, and a storm must still be darker down there than fair weather.
 * - `flash` is the share of a flash of lightning that gets down into it.
 * - `stirs` is how much more silt a swell half as high again brings up, and over how many metres of depth that is lost.
 * - `aurora` is the light of a polar aurora on the water, linear.
 */
export const seaSkyConfig = {
    sunlit: { from: 0.13, full: 0.4, beams: 1.7 },
    gloom: { fair: 1.35, power: 1.3 },
    flash: 0.45,
    stirs: { perSwell: 1.1, within: 9 },
    aurora: [0.02, 0.11, 0.07],
} as const;

/** How plainly beams stand in the water where the sun's own light is `share` of all there is. */
export const beamsUnder = (share: number): number => {
    const { from, full, beams } = seaSkyConfig.sunlit;
    return beams * smoothstep(from, full, share);
};

/** What is left of the light the weather lets into the water, where so much of a fair day's is `left` over it. */
export const gloomUnder = (left: number): number => {
    const { fair, power } = seaSkyConfig.gloom;
    return fair * Math.max(left, 0.05) ** power;
};

/** How much more silt hangs `depth` metres down under a swell `swells` high, 1 in an ordinary wind. */
export const stirredBy = (swells: number, depth: number): number => {
    const { perSwell, within } = seaSkyConfig.stirs;
    return lerp(1, 1 + Math.max(0, swells - 1) * perSwell, Math.exp(-Math.max(0, depth) / within));
};

/** How full of jellyfish the sea is at a world point, from 0 over most of it to 1 in the middle of a bloom. */
export const bloomAt = ([x, z]: Vec2): number => smoothstep(0.05, 0.6, valueNoise(x / 83, z / 83, 4251));
