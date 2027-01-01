import type { WolfBreed } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';

/**
 * How each breed of wolf is cut: its head, and how its body departs from the frames of `cubistBeasts.ts`. A head is told from
 * its own joint, looking to +z, and only its right half where both are alike, for a face is the same on both sides.
 */

/** A cut across a head: how low and how high it is there, half as wide as it is at the bottom and at the top, and how far ahead. */
export type Ring = readonly [low: number, high: number, wideLow: number, wideHigh: number, ahead: number];
/** A blade: the three corners it stands on, and its point. */
export type Blade = readonly [Vec3, Vec3, Vec3, Vec3];

type HeadShape = {
    skull: readonly Ring[];
    muzzle: readonly Ring[];
    jaw: readonly Ring[];
    /** The nose, a block set on the end. */
    nose: readonly Ring[];
    /** The brow over the right eye, slanting down to the middle, the eye in the dark under it. */
    brow: readonly Vec3[];
    /** A ridge down the middle, from the nose to between the ears. */
    crest?: readonly Vec3[];
    /** Its right ear, and the shards of the ruff swept back from that cheek. */
    blades: readonly Blade[];
};

/** Its fangs, `long` and so far `aside`, `front` ahead, and the `lesser` teeth behind each, which stand further apart by `widens`. */
type Fangs = { long: number; aside: number; front: number; lesser: number; widens: number };

/**
 * An eye: where the right one is, the way it looks, and how `long` it is from its middle to a corner, in metres, however large
 * the head. Its `lids` are told in lengths of that: how far towards the temple and how far up, from the inner corner over the
 * top and back. They lie round a `middle`, and slant up to the temple.
 */
export type WolfEyeShape = { at: Vec3; facing: Vec3; long: number; lids: readonly Vec2[]; middle: Vec2; slant: number };

/** How far a part of it is from where the frames have it, as it stands on level ground. */
type Stature = { hips: Vec3; withers: Vec3; head: Vec3; tail: readonly [Vec3, Vec3]; fore: Vec2; hind: Vec2 };

/** How many times as thick it is round the chest, the waist and the haunches. */
type Girth = readonly [chest: number, waist: number, haunches: number];

export type WolfBuild = {
    head: HeadShape;
    headSize: number;
    fangs: Fangs;
    eye: WolfEyeShape;
    stature: Stature;
    neck: number;
    legs: { fore: number; hind: number };
    wide: Girth;
    deep: Girth;
    /** How many times as high its shoulder blades stand over its spine. */
    blades: number;
    /** What stands on its back: hackles so many times as tall, or a mane of slabs. */
    back: { hackles: number } | 'mane';
    /** How much lower it carries itself down on its belly, in metres. */
    sinks: number;
    /** Whether its ribs show. */
    isRibbed: boolean;
};

/** Long and narrow under the brow, which cuts it off flat, and open below. */
const glaring: Pick<WolfEyeShape, 'lids' | 'middle' | 'slant'> = {
    lids: [
        [-1, -0.5],
        [-0.6, -0.24],
        [-0.2, 0],
        [0.2, 0.2],
        [0.6, 0.38],
        [1, 0.54],
        [1.36, 0.66],
        [1.16, 0.26],
        [0.84, -0.06],
        [0.44, -0.3],
        [0, -0.44],
        [-0.4, -0.5],
        [-0.72, -0.53],
    ],
    middle: [0.14, -0.06],
    slant: 0.46,
};

/** Small and nearly round, far back in its socket. */
const sunken: Pick<WolfEyeShape, 'lids' | 'middle' | 'slant'> = {
    lids: [
        [-0.9, -0.3],
        [-0.6, -0.02],
        [-0.2, 0.2],
        [0.2, 0.36],
        [0.6, 0.48],
        [0.95, 0.54],
        [1.05, 0.3],
        [0.95, 0],
        [0.7, -0.3],
        [0.35, -0.5],
        [-0.05, -0.58],
        [-0.45, -0.54],
        [-0.75, -0.44],
    ],
    middle: [0.06, -0.04],
    slant: 0.3,
};

const asFramed: Stature = {
    hips: [0, 0, 0],
    withers: [0, 0, 0],
    head: [0, 0, 0],
    tail: [
        [0, 0, 0],
        [0, 0, 0],
    ],
    fore: [0, 0],
    hind: [0, 0],
};

const watchful: WolfBuild = {
    head: {
        skull: [
            [-0.05, 0.062, 0.046, 0.036, -0.13],
            [-0.05, 0.088, 0.088, 0.055, -0.035],
            [-0.03, 0.05, 0.066, 0.034, 0.07],
        ],
        muzzle: [
            [-0.028, 0.05, 0.05, 0.022, 0.05],
            [-0.032, 0.03, 0.033, 0.017, 0.2],
            [-0.028, 0.018, 0.024, 0.013, 0.265],
        ],
        jaw: [
            [-0.074, -0.036, 0.034, 0.047, 0],
            [-0.064, -0.04, 0.016, 0.026, 0.22],
        ],
        nose: [
            [-0.004, 0.028, 0.013, 0.019, 0.255],
            [0.002, 0.024, 0.01, 0.015, 0.287],
        ],
        brow: [
            [0.1, 0.1, -0.02],
            [0.104, 0.074, 0.01],
            [0.05, 0.104, -0.01],
            [0.006, 0.05, 0.128],
            [0.012, 0.034, 0.124],
            [0.062, 0.058, 0.1],
        ],
        blades: [
            [
                [0.026, 0.07, -0.06],
                [0.084, 0.05, -0.05],
                [0.055, 0.06, -0.105],
                [0.098, 0.22, -0.17],
            ],
            [
                [0.06, 0.05, -0.04],
                [0.07, -0.05, 0.01],
                [0.03, -0.03, -0.1],
                [0.175, 0, -0.19],
            ],
            [
                [0.05, -0.02, 0],
                [0.045, -0.075, 0.02],
                [0.01, -0.05, -0.08],
                [0.11, -0.15, -0.14],
            ],
        ],
    },
    headSize: 1,
    fangs: { long: 0.07, aside: 0.019, front: 0.236, lesser: 4, widens: 0.02 },
    eye: { at: [0.049, 0.032, 0.1], facing: [0.34, 0.08, 1], long: 0.0255, ...glaring },
    stature: asFramed,
    neck: 1,
    legs: { fore: 1, hind: 1 },
    wide: [1, 1, 1],
    deep: [1, 1, 1],
    blades: 1,
    back: { hackles: 1 },
    sinks: 0.25,
    isRibbed: false,
};

const old: WolfBuild = {
    head: {
        skull: [
            [-0.06, 0.065, 0.056, 0.046, -0.13],
            [-0.06, 0.088, 0.108, 0.07, -0.04],
            [-0.036, 0.046, 0.08, 0.04, 0.065],
        ],
        muzzle: [
            [-0.034, 0.046, 0.062, 0.028, 0.045],
            [-0.036, 0.032, 0.046, 0.024, 0.17],
            [-0.032, 0.022, 0.036, 0.019, 0.236],
        ],
        jaw: [
            [-0.086, -0.036, 0.044, 0.06, -0.01],
            [-0.076, -0.04, 0.026, 0.037, 0.195],
        ],
        nose: [
            [-0.006, 0.034, 0.018, 0.024, 0.228],
            [0.002, 0.028, 0.013, 0.018, 0.258],
        ],
        brow: [
            [0.122, 0.098, -0.03],
            [0.124, 0.066, 0.008],
            [0.06, 0.116, -0.02],
            [0.004, 0.056, 0.132],
            [0.01, 0.034, 0.128],
            [0.07, 0.054, 0.104],
        ],
        crest: [
            [0.03, 0.07, 0.09],
            [0.012, 0.06, 0.15],
            [0.02, 0.118, -0.06],
            [0.03, 0.08, -0.12],
        ],
        blades: [
            [
                [0.05, 0.07, -0.06],
                [0.104, 0.05, -0.05],
                [0.075, 0.06, -0.11],
                [0.142, 0.17, -0.2],
            ],
            [
                [0.07, 0.07, -0.07],
                [0.1, 0.01, -0.03],
                [0.04, 0, -0.13],
                [0.168, 0.1, -0.27],
            ],
            [
                [0.08, 0.03, -0.05],
                [0.096, -0.04, -0.015],
                [0.04, -0.02, -0.12],
                [0.19, 0.01, -0.25],
            ],
            [
                [0.08, -0.01, -0.03],
                [0.08, -0.07, 0.005],
                [0.03, -0.04, -0.1],
                [0.17, -0.09, -0.22],
            ],
            [
                [0.06, -0.04, -0.01],
                [0.05, -0.09, 0.02],
                [0.01, -0.06, -0.09],
                [0.115, -0.18, -0.16],
            ],
        ],
    },
    headSize: 1.22,
    fangs: { long: 0.085, aside: 0.028, front: 0.21, lesser: 5, widens: 0.024 },
    eye: { at: [0.058, 0.028, 0.1], facing: [0.3, 0.06, 1], long: 0.0215, ...glaring },
    stature: {
        hips: [0, 0.02, -0.04],
        withers: [0, 0.16, 0],
        head: [0, 0.08, 0.04],
        tail: [
            [0, -0.02, -0.06],
            [0, -0.03, -0.06],
        ],
        fore: [0.03, 0.01],
        hind: [0.01, -0.02],
    },
    neck: 1.5,
    legs: { fore: 1.6, hind: 1.3 },
    wide: [1.5, 1.15, 1.1],
    deep: [1.1, 1, 1],
    blades: 1.35,
    back: 'mane',
    sinks: 0.33,
    isRibbed: false,
};

const starved: WolfBuild = {
    head: {
        skull: [
            [-0.045, 0.06, 0.036, 0.03, -0.12],
            [-0.03, 0.084, 0.074, 0.05, -0.035],
            [-0.018, 0.05, 0.056, 0.03, 0.06],
        ],
        muzzle: [
            [-0.022, 0.04, 0.036, 0.017, 0.045],
            [-0.026, 0.02, 0.022, 0.012, 0.23],
            [-0.024, 0.012, 0.018, 0.01, 0.335],
        ],
        jaw: [
            [-0.058, -0.036, 0.022, 0.034, 0],
            [-0.052, -0.04, 0.01, 0.018, 0.285],
        ],
        nose: [
            [-0.006, 0.02, 0.01, 0.014, 0.325],
            [0, 0.016, 0.008, 0.011, 0.35],
        ],
        brow: [
            [0.084, 0.092, -0.02],
            [0.09, 0.07, 0.014],
            [0.045, 0.1, -0.01],
            [0.01, 0.062, 0.1],
            [0.014, 0.046, 0.1],
            [0.055, 0.064, 0.082],
        ],
        blades: [
            [
                [0.022, 0.07, -0.05],
                [0.07, 0.05, -0.05],
                [0.046, 0.055, -0.1],
                [0.115, 0.235, -0.15],
            ],
            [
                [0.05, 0.02, -0.05],
                [0.05, -0.04, 0],
                [0.02, -0.02, -0.09],
                [0.1, -0.07, -0.17],
            ],
        ],
    },
    headSize: 1.12,
    fangs: { long: 0.06, aside: 0.014, front: 0.3, lesser: 6, widens: 0.018 },
    eye: { at: [0.045, 0.04, 0.084], facing: [0.2, 0.04, 1], long: 0.0135, ...sunken },
    stature: {
        hips: [0, 0.32, 0],
        withers: [0, 0.42, 0],
        head: [0, 0.26, -0.02],
        tail: [
            [0, 0.2, 0.08],
            [0, 0.01, 0.24],
        ],
        fore: [-0.01, 0.02],
        hind: [-0.01, -0.02],
    },
    neck: 0.72,
    legs: { fore: 0.85, hind: 0.85 },
    wide: [0.8, 0.62, 0.72],
    deep: [0.95, 0.6, 0.7],
    blades: 0.95,
    back: { hackles: 0.6 },
    sinks: 0.45,
    isRibbed: true,
};

export const wolfBuilds: Record<WolfBreed, WolfBuild> = { watchful, old, starved };
