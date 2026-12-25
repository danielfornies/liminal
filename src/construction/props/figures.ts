import { Quaternion, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { smoothstep } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayKinds, drawDecayed } from '../sculpt/degenerate';
import {
    above,
    capsule,
    displace,
    ellipsoid,
    intersect,
    roundBox,
    roundCone,
    type Solid,
    smoothUnion,
    sphere,
    subtract,
    torus,
    valueNoise,
} from '../sculpt/sdf';

/**
 * Human figures for statues and casts: a smooth, faceless body built of ellipsoids and tapered limbs, in
 * one of a few poses. A figure stands 1.75 m tall with its feet at its origin, facing +z; a placement's
 * pose scales it up to a colossus or lays it down.
 */

/** A limb from its root (shoulder or hip) through its joint (elbow or knee) to its end (wrist or ankle). */
type Limb = [Vec3, Vec3, Vec3];

type Skeleton = {
    pelvis: Vec3;
    /** The top of the spine, where the neck starts. */
    neck: Vec3;
    head: Vec3;
    /** Which way the crown of the head points: tipped forwards to bow it, back to look up. */
    crown: Vec3;
    /** Left (-x) then right (+x). */
    arms: [Limb, Limb];
    legs: [Limb, Limb];
};

export type FigurePose =
    | 'standing'
    | 'walking'
    | 'reaching'
    | 'armsOpen'
    | 'mourning'
    | 'coveringEyes'
    | 'kneeling'
    | 'praying'
    | 'seated'
    | 'huddled'
    | 'running'
    | 'bowing'
    | 'throwing'
    | 'crouching'
    | 'diving'
    | 'dancingUp'
    | 'dancingSway'
    | 'dancingTwist'
    | 'dancingHands'
    | 'armsCrossed'
    | 'whispering'
    | 'pointing'
    | 'filming'
    | 'drinking'
    | 'writhing'
    | 'screaming'
    | 'clawingUp'
    | 'hauling';

const mirrored = ([x, y, z]: Vec3): Vec3 => [-x, y, z];

/** A limb on each side, mirrored from the right one. */
const pair = (right: Limb): [Limb, Limb] => [right.map(mirrored) as Limb, right];

const legsStanding = pair([
    [0.1, 0.95, 0],
    [0.11, 0.52, 0.02],
    [0.12, 0.08, 0],
]);

const shoulders: Vec3 = [0.19, 1.42, 0];

const upright = {
    pelvis: [0, 0.98, 0],
    neck: [0, 1.47, 0],
    head: [0, 1.61, 0.01],
    crown: [0, 1, 0],
} satisfies Partial<Skeleton>;

const skeletons: Record<FigurePose, Skeleton> = {
    standing: {
        ...upright,
        arms: pair([shoulders, [0.22, 1.13, -0.02], [0.23, 0.86, 0.03]]),
        legs: legsStanding,
    },
    walking: {
        ...upright,
        arms: [
            [mirrored(shoulders), [-0.21, 1.14, 0.1], [-0.22, 0.9, 0.2]],
            [shoulders, [0.21, 1.14, -0.1], [0.22, 0.88, -0.17]],
        ],
        legs: [
            [
                [-0.1, 0.95, 0],
                [-0.11, 0.53, 0.16],
                [-0.12, 0.08, 0.26],
            ],
            [
                [0.1, 0.95, 0],
                [0.11, 0.5, -0.06],
                [0.12, 0.16, -0.32],
            ],
        ],
    },
    reaching: {
        ...upright,
        crown: [0, 1, -0.3],
        arms: [
            [mirrored(shoulders), [-0.22, 1.13, -0.02], [-0.23, 0.86, 0.03]],
            [shoulders, [0.21, 1.52, 0.26], [0.2, 1.7, 0.5]],
        ],
        legs: legsStanding,
    },
    armsOpen: {
        ...upright,
        crown: [0, 1, -0.15],
        arms: pair([shoulders, [0.47, 1.38, 0.03], [0.74, 1.33, 0.06]]),
        legs: legsStanding,
    },
    mourning: {
        pelvis: [0, 0.98, 0],
        neck: [0, 1.45, 0.06],
        head: [0, 1.56, 0.1],
        crown: [0, 1, 0.65],
        arms: pair([
            [0.19, 1.4, 0.04],
            [0.17, 1.2, 0.24],
            [0.05, 1.5, 0.19],
        ]),
        legs: legsStanding,
    },
    coveringEyes: {
        ...upright,
        arms: pair([shoulders, [0.22, 1.26, 0.16], [0.05, 1.6, 0.12]]),
        legs: legsStanding,
    },
    kneeling: {
        pelvis: [0, 0.6, -0.02],
        neck: [0, 1.08, 0.04],
        head: [0, 1.2, 0.09],
        crown: [0, 1, 0.45],
        arms: pair([
            [0.19, 1.03, 0.03],
            [0.22, 0.76, 0.05],
            [0.18, 0.55, 0.22],
        ]),
        legs: pair([
            [0.1, 0.57, -0.02],
            [0.12, 0.07, 0.06],
            [0.12, 0.08, -0.4],
        ]),
    },
    praying: {
        pelvis: [0, 0.6, -0.02],
        neck: [0, 1.09, 0.02],
        head: [0, 1.22, 0.05],
        crown: [0, 1, 0.25],
        arms: pair([
            [0.19, 1.04, 0.02],
            [0.21, 0.82, 0.14],
            [0.03, 0.95, 0.26],
        ]),
        legs: pair([
            [0.1, 0.57, -0.02],
            [0.12, 0.07, 0.06],
            [0.12, 0.08, -0.4],
        ]),
    },
    running: {
        pelvis: [0, 0.95, 0],
        neck: [0, 1.45, 0.14],
        head: [0, 1.59, 0.2],
        crown: [0, 1, 0.25],
        arms: [
            [mirrored(shoulders), [-0.2, 1.2, 0.2], [-0.2, 1.3, 0.42]],
            [shoulders, [0.2, 1.15, -0.18], [0.2, 1.3, -0.3]],
        ],
        legs: [
            [
                [-0.1, 0.93, 0],
                [-0.11, 0.62, 0.3],
                [-0.12, 0.3, 0.12],
            ],
            [
                [0.1, 0.93, 0],
                [0.11, 0.5, -0.22],
                [0.12, 0.08, -0.5],
            ],
        ],
    },
    bowing: {
        pelvis: [0, 0.98, -0.06],
        neck: [0, 1.28, 0.3],
        head: [0, 1.28, 0.46],
        crown: [0, 0.3, 1],
        arms: pair([
            [0.19, 1.24, 0.28],
            [0.2, 0.98, 0.3],
            [0.1, 0.78, 0.28],
        ]),
        legs: legsStanding,
    },
    throwing: {
        ...upright,
        crown: [0, 1, -0.2],
        arms: [
            [mirrored(shoulders), [-0.25, 1.42, 0.22], [-0.2, 1.5, 0.5]],
            [shoulders, [0.3, 1.62, -0.12], [0.26, 1.88, -0.28]],
        ],
        legs: [
            [
                [-0.1, 0.95, 0],
                [-0.12, 0.52, 0.2],
                [-0.13, 0.08, 0.32],
            ],
            [
                [0.1, 0.95, 0],
                [0.11, 0.5, -0.1],
                [0.12, 0.08, -0.34],
            ],
        ],
    },
    crouching: {
        pelvis: [0, 0.4, -0.12],
        neck: [0, 0.86, 0.08],
        head: [0, 0.99, 0.14],
        crown: [0, 1, 0.4],
        arms: pair([
            [0.19, 0.82, 0.08],
            [0.24, 0.55, 0.3],
            [0.2, 0.3, 0.4],
        ]),
        legs: pair([
            [0.1, 0.4, -0.12],
            [0.13, 0.42, 0.3],
            [0.12, 0.07, 0.18],
        ]),
    },
    seated: {
        pelvis: [0, 0.52, -0.06],
        neck: [0, 1.0, -0.08],
        head: [0, 1.14, -0.06],
        crown: [0, 1, 0.1],
        arms: pair([
            [0.19, 0.95, -0.07],
            [0.22, 0.7, 0.02],
            [0.15, 0.55, 0.28],
        ]),
        legs: pair([
            [0.1, 0.5, -0.06],
            [0.11, 0.52, 0.38],
            [0.12, 0.08, 0.42],
        ]),
    },
    huddled: {
        pelvis: [0, 0.14, -0.12],
        neck: [0, 0.6, -0.03],
        head: [0, 0.66, 0.11],
        crown: [0, 0.55, 1],
        arms: pair([
            [0.19, 0.56, -0.04],
            [0.25, 0.42, 0.28],
            [0.05, 0.4, 0.38],
        ]),
        legs: pair([
            [0.1, 0.12, -0.1],
            [0.1, 0.5, 0.2],
            [0.11, 0.07, 0.3],
        ]),
    },
    diving: {
        pelvis: [0, 0.94, -0.05],
        neck: [0, 1.4, 0.08],
        head: [0, 1.53, 0.15],
        crown: [0, 1, 0.35],
        arms: pair([
            [0.18, 1.37, 0.08],
            [0.15, 1.64, 0.2],
            [0.035, 1.87, 0.29],
        ]),
        legs: pair([
            [0.09, 0.91, -0.05],
            [0.08, 0.5, 0.07],
            [0.07, 0.08, -0.02],
        ]),
    },
    dancingUp: {
        pelvis: [0, 0.98, 0],
        neck: [0, 1.47, -0.02],
        head: [0, 1.62, -0.05],
        crown: [0, 1, -0.55],
        arms: pair([shoulders, [0.36, 1.72, 0.04], [0.52, 2.0, 0.08]]),
        legs: pair([
            [0.1, 0.95, 0],
            [0.2, 0.52, 0.1],
            [0.25, 0.08, 0.06],
        ]),
    },
    dancingSway: {
        pelvis: [0.05, 0.97, 0],
        neck: [-0.02, 1.46, 0.02],
        head: [-0.05, 1.6, 0.04],
        crown: [-0.3, 1, 0.1],
        arms: [
            [mirrored(shoulders), [-0.3, 1.2, 0.14], [-0.1, 1.32, 0.24]],
            [shoulders, [0.36, 1.58, 0.12], [0.22, 1.9, 0.2]],
        ],
        legs: [
            [
                [-0.05, 0.94, 0],
                [-0.02, 0.52, 0.1],
                [0.12, 0.08, 0.05],
            ],
            [
                [0.15, 0.94, 0],
                [0.2, 0.5, 0.04],
                [0.23, 0.08, -0.04],
            ],
        ],
    },
    dancingTwist: {
        pelvis: [0, 0.96, 0],
        neck: [0.02, 1.45, 0.04],
        head: [0.04, 1.59, 0.08],
        crown: [0.2, 1, -0.2],
        arms: [
            [mirrored(shoulders), [-0.46, 1.58, 0.06], [-0.74, 1.76, 0.1]],
            [shoulders, [0.42, 1.2, 0.12], [0.66, 0.98, 0.16]],
        ],
        legs: [
            [
                [-0.1, 0.94, 0],
                [-0.3, 0.55, 0.06],
                [-0.43, 0.08, 0.02],
            ],
            [
                [0.1, 0.94, 0],
                [0.15, 0.5, 0.14],
                [0.18, 0.08, 0.1],
            ],
        ],
    },
    dancingHands: {
        ...upright,
        crown: [0, 1, -0.35],
        arms: pair([shoulders, [0.44, 1.62, 0.04], [0.12, 1.84, -0.07]]),
        legs: pair([
            [0.1, 0.95, 0],
            [0.17, 0.52, 0.12],
            [0.2, 0.08, 0.04],
        ]),
    },
    armsCrossed: {
        pelvis: [0.04, 0.97, 0],
        neck: [0, 1.46, -0.03],
        head: [0, 1.6, -0.05],
        crown: [0.12, 1, -0.38],
        arms: [
            [mirrored(shoulders), [-0.27, 1.16, 0.1], [0.08, 1.17, 0.21]],
            [shoulders, [0.27, 1.17, 0.12], [-0.1, 1.23, 0.23]],
        ],
        legs: [
            [
                [-0.07, 0.94, 0],
                [-0.13, 0.52, 0.08],
                [-0.19, 0.08, 0.08],
            ],
            [
                [0.13, 0.94, 0],
                [0.13, 0.51, 0.01],
                [0.11, 0.08, -0.03],
            ],
        ],
    },
    whispering: {
        pelvis: [0, 0.97, 0],
        neck: [0.09, 1.45, 0.04],
        head: [0.18, 1.57, 0.08],
        crown: [0.45, 1, 0.1],
        arms: [
            [
                [-0.11, 1.43, 0.02],
                [-0.17, 1.14, 0.06],
                [-0.14, 0.89, 0.15],
            ],
            [
                [0.27, 1.38, 0.04],
                [0.41, 1.2, 0.22],
                [0.3, 1.46, 0.24],
            ],
        ],
        legs: legsStanding,
    },
    pointing: {
        ...upright,
        neck: [0, 1.46, -0.03],
        head: [-0.02, 1.59, -0.06],
        crown: [-0.15, 1, -0.5],
        arms: [
            [mirrored(shoulders), [-0.33, 1.2, 0.02], [-0.12, 1.08, 0.18]],
            [shoulders, [0.22, 1.34, 0.27], [0.13, 1.37, 0.53]],
        ],
        legs: legsStanding,
    },
    filming: {
        ...upright,
        head: [0, 1.61, 0.02],
        crown: [0, 1, 0.1],
        arms: pair([shoulders, [0.24, 1.22, 0.16], [0.06, 1.44, 0.34]]),
        legs: legsStanding,
    },
    drinking: {
        pelvis: [-0.04, 0.97, 0],
        neck: [0, 1.47, -0.01],
        head: [0.02, 1.61, 0],
        crown: [0.28, 1, -0.12],
        arms: [
            [mirrored(shoulders), [-0.4, 1.2, -0.08], [-0.2, 1.01, 0.06]],
            [shoulders, [0.25, 1.15, 0.06], [0.17, 1.24, 0.29]],
        ],
        legs: legsStanding,
    },
    writhing: {
        pelvis: [0, 0.9, 0.04],
        neck: [0, 1.38, -0.1],
        head: [0, 1.49, -0.17],
        crown: [0, 0.6, -0.8],
        arms: [
            [
                [-0.19, 1.34, -0.08],
                [-0.42, 1.5, -0.06],
                [-0.52, 1.78, 0.06],
            ],
            [
                [0.19, 1.34, -0.08],
                [0.36, 1.6, 0],
                [0.3, 1.88, 0.12],
            ],
        ],
        legs: [
            [
                [-0.1, 0.88, 0.04],
                [-0.14, 0.48, 0.18],
                [-0.2, 0.08, -0.06],
            ],
            [
                [0.1, 0.88, 0.04],
                [0.16, 0.5, 0.22],
                [0.18, 0.08, 0.02],
            ],
        ],
    },
    screaming: {
        pelvis: [0, 0.92, -0.04],
        neck: [0, 1.36, 0.14],
        head: [0, 1.46, 0.24],
        crown: [0, 0.85, 0.55],
        arms: pair([
            [0.19, 1.32, 0.1],
            [0.36, 1.4, 0.3],
            [0.13, 1.52, 0.25],
        ]),
        legs: pair([
            [0.11, 0.9, -0.04],
            [0.17, 0.5, 0.13],
            [0.19, 0.08, -0.02],
        ]),
    },
    clawingUp: {
        pelvis: [0, 0.6, -0.02],
        neck: [0, 1.06, 0.02],
        head: [0, 1.17, -0.01],
        crown: [0, 1, -0.6],
        arms: [
            [
                [-0.18, 1.02, 0.02],
                [-0.27, 0.7, 0.22],
                [-0.24, 0.34, 0.4],
            ],
            [
                [0.18, 1.02, 0.02],
                [0.24, 1.38, 0.1],
                [0.27, 1.74, 0.17],
            ],
        ],
        legs: pair([
            [0.1, 0.57, -0.02],
            [0.12, 0.07, 0.06],
            [0.12, 0.08, -0.4],
        ]),
    },
    // Leaning back against a rope, both hands on it and the heels dug in.
    hauling: {
        pelvis: [0, 0.84, -0.24],
        neck: [0, 1.24, -0.5],
        head: [0, 1.38, -0.51],
        crown: [0, 1, -0.15],
        arms: pair([
            [0.19, 1.19, -0.48],
            [0.2, 1.05, -0.18],
            [0.045, 1.1, 0.1],
        ]),
        legs: [
            [
                [-0.1, 0.82, -0.24],
                [-0.13, 0.46, 0.05],
                [-0.14, 0.08, 0.24],
            ],
            [
                [0.1, 0.82, -0.24],
                [0.16, 0.42, -0.02],
                [0.17, 0.08, -0.1],
            ],
        ],
    },
};

/** Floor each pose stands on, `[x, z, radius]` circles, for its colliders. */
const footprints: Record<FigurePose, [number, number, number][]> = {
    standing: [[0, 0, 0.28]],
    walking: [[0, 0, 0.32]],
    reaching: [[0, 0.1, 0.32]],
    armsOpen: [[0, 0, 0.32]],
    mourning: [[0, 0.05, 0.28]],
    coveringEyes: [[0, 0, 0.28]],
    kneeling: [[0, -0.12, 0.34]],
    praying: [[0, -0.12, 0.34]],
    seated: [[0, 0.12, 0.34]],
    huddled: [[0, 0.06, 0.34]],
    running: [[0, 0, 0.4]],
    bowing: [[0, 0.1, 0.34]],
    throwing: [[0, 0, 0.38]],
    crouching: [[0, 0.05, 0.36]],
    diving: [[0, 0.05, 0.32]],
    dancingUp: [[0, 0.05, 0.36]],
    dancingSway: [[0.08, 0, 0.34]],
    dancingTwist: [[-0.1, 0.03, 0.4]],
    dancingHands: [[0, 0.05, 0.34]],
    armsCrossed: [[0, 0.03, 0.29]],
    whispering: [[0.06, 0.03, 0.29]],
    pointing: [[0, 0.04, 0.3]],
    filming: [[0, 0.05, 0.3]],
    drinking: [[0, 0.03, 0.3]],
    writhing: [[0, 0.03, 0.38]],
    screaming: [[0, 0.05, 0.34]],
    clawingUp: [[0, -0.05, 0.38]],
    hauling: [[0, -0.1, 0.38]],
};

/** How tall each pose stands, for fitting under a ceiling. */
export const figureHeight: Record<FigurePose, number> = {
    standing: 1.75,
    walking: 1.75,
    reaching: 1.8,
    armsOpen: 1.75,
    mourning: 1.7,
    coveringEyes: 1.75,
    kneeling: 1.33,
    praying: 1.35,
    seated: 1.27,
    huddled: 0.78,
    running: 1.7,
    bowing: 1.5,
    throwing: 1.95,
    crouching: 1.05,
    diving: 2.02,
    dancingUp: 2.08,
    dancingSway: 1.92,
    dancingTwist: 1.82,
    dancingHands: 1.88,
    armsCrossed: 1.74,
    whispering: 1.71,
    pointing: 1.73,
    filming: 1.75,
    drinking: 1.75,
    writhing: 1.98,
    screaming: 1.6,
    clawingUp: 1.9,
    hauling: 1.52,
};

export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];

export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const times = (a: Vec3, factor: number): Vec3 => [a[0] * factor, a[1] * factor, a[2] * factor];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

export const unit = (v: Vec3): Vec3 => {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * How a sculptor saw the figure. `classical` is a body as it is; the rest are a dream of one: drawn out
 * thin and tall, bored through with holes, melting into a pool, with arms fanned out like a goddess's, a
 * smooth egg where the head should be, or `tormented`, starved to the ribs, clawed and screaming.
 */
export type FigureStyle =
    | 'classical'
    | 'elongated'
    | 'hollow'
    | 'melting'
    | 'manyArmed'
    | 'eggHead'
    | 'giantHands'
    | 'headless'
    | 'stackedHeads'
    | 'tormented';

/** How a body is built: a slight frame, an ordinary one, a broad one. */
export type FigureBuild = 'slight' | 'average' | 'broad';

const buildGirth: Record<FigureBuild, number> = { slight: 0.86, average: 1, broad: 1.14 };

/** How much taller than life each style stands. */
const styleStretch: Record<FigureStyle, number> = {
    classical: 1,
    elongated: 1.32,
    hollow: 1,
    melting: 1,
    manyArmed: 1,
    eggHead: 1.06,
    giantHands: 1,
    headless: 1,
    stackedHeads: 1,
    tormented: 1.06,
};

/** How tall a figure in `pose` stands in `style`, for fitting under a ceiling. */
export const figureHeightOf = (pose: FigurePose, style: FigureStyle = 'classical'): number =>
    figureHeight[pose] * styleStretch[style] + (style === 'stackedHeads' ? 0.5 : 0);

/** The skeleton drawn out to `stretch` times its height, the feet staying on the floor. */
const stretched = (body: Skeleton, stretch: number): Skeleton => {
    if (stretch === 1) return body;
    const up = ([x, y, z]: Vec3): Vec3 => [x, y * stretch, z];
    const limb = (l: Limb): Limb => l.map(up) as Limb;
    return {
        pelvis: up(body.pelvis),
        neck: up(body.neck),
        head: up(body.head),
        crown: body.crown,
        arms: [limb(body.arms[0]), limb(body.arms[1])],
        legs: [limb(body.legs[0]), limb(body.legs[1])],
    };
};

/** The bones of a figure in `pose`, drawn out to `stretch` times its height, for bodies modelled another way. */
export const skeletonOf = (pose: FigurePose, stretch = 1): Skeleton => stretched(skeletons[pose], stretch);

/** An arm swung `angle` radians about the shoulder, in the plane facing forward. */
const swung = ([root, joint, end]: Limb, angle: number, lift: number): Limb => {
    const turn = (point: Vec3): Vec3 => {
        const [dx, dy, dz] = minus(point, root);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        return plus(root, [dx * c - dy * s, dx * s + dy * c, dz + lift * Math.hypot(dx, dy)]);
    };
    return [root, turn(joint), turn(end)];
};

/**
 * A smooth head facing +z with its crown along `crown`: skull, jaw, brow, a nose, and carved on them ears,
 * a hairline, cheekbones, lips, a chin, the sockets of the eyes and the nostrils. Or an egg in its place.
 */
const headSolid = (center: Vec3, crown: Vec3, size: number, egg: boolean): Solid => {
    const up = unit(crown);
    const forward = unit(minus([0, 0, 1], times(up, up[2])));
    const right = cross(up, forward);
    const at = ([x, y, z]: Vec3): Vec3 =>
        plus(center, plus(times(right, x * size), plus(times(up, y * size), times(forward, z * size))));
    if (egg) return ellipsoid(at([0, 0.03, 0]), [0.12 * size, 0.16 * size, 0.12 * size], up);
    const sides = [-1, 1] as const;
    const head = smoothUnion(
        0.03 * size,
        ellipsoid(at([0, 0.012, -0.012]), [0.079 * size, 0.1 * size, 0.094 * size], up),
        ellipsoid(at([0, -0.04, 0.028]), [0.058 * size, 0.066 * size, 0.066 * size], up),
        ellipsoid(at([0, 0.03, 0.07]), [0.064 * size, 0.022 * size, 0.026 * size], up),
        roundCone(at([0, 0.025, 0.082]), at([0, -0.018, 0.1]), 0.011 * size, 0.017 * size),
    );
    const earTilt = (side: number): Vec3 => unit(minus(at([side * 0.012, 1, -0.2]), at([0, 0, 0])));
    const carved = smoothUnion(
        0.012 * size,
        head,
        // The hair: a mass over the crown and the back of the skull, its edge a hairline over the brow.
        ellipsoid(at([0, 0.022, -0.022]), [0.086 * size, 0.1 * size, 0.1 * size], up),
        ...sides.flatMap((side) => [
            ellipsoid(at([side * 0.079, -0.004, -0.004]), [0.009 * size, 0.032 * size, 0.021 * size], earTilt(side)),
            ellipsoid(at([side * 0.047, -0.016, 0.05]), [0.02 * size, 0.014 * size, 0.017 * size], up),
            ellipsoid(at([side * 0.012, -0.012, 0.094]), [0.01 * size, 0.009 * size, 0.01 * size], up),
        ]),
        ellipsoid(at([0, -0.038, 0.086]), [0.022 * size, 0.01 * size, 0.014 * size], up),
        ellipsoid(at([0, -0.088, 0.066]), [0.02 * size, 0.014 * size, 0.016 * size], up),
    );
    const cuts = smoothUnion(
        0.008 * size,
        ...sides.flatMap((side) => [
            sphere(at([side * 0.033, 0.01, 0.083]), 0.0115 * size),
            sphere(at([side * 0.008, -0.026, 0.1]), 0.0065 * size),
            // The hollow of the ear, in front of its rim.
            ellipsoid(at([side * 0.074, -0.004, 0.003]), [0.006 * size, 0.02 * size, 0.011 * size], earTilt(side)),
        ]),
    );
    return subtract(carved, cuts, 0.006 * size);
};

/** A smooth human head with its neck, at the origin, about 0.2 m across, facing +z: to set on something else's shoulders. */
export const drawHumanHead = (mesh: MeshBatcher, material: MaterialKey): void =>
    mesh.sculpture(material, 'figure:head', 0.009, () =>
        smoothUnion(
            0.03,
            headSolid([0, 0, 0], [0, 1, 0], 1, false),
            roundCone([0, -0.06, -0.01], [0, -0.2, -0.02], 0.052, 0.07),
        ),
    );

/** Where a foot at the end of `leg` has its heel, and which way its toes point. */
const footOf = ([, joint, end]: Limb): { heel: Vec3; toes: Vec3 } => {
    const along = unit(minus(end, joint));
    const sideways = cross(along, [1, 0, 0]);
    const toes = sideways[1] < -0.5 ? along : unit([sideways[0], Math.max(sideways[1], 0), sideways[2]]);
    return { heel: [end[0], end[1] - 0.035, end[2] - 0.02], toes };
};

/** One limb: a tapering upper part, a tapering lower part, and a hand or a foot, melted together. */
const limbSolid = (limb: Limb, radii: Vec3, isLeg: boolean, handSize = 1): Solid => {
    const [root, joint, end] = limb;
    const [upper, middle, lower] = radii;
    const parts = [roundCone(root, joint, upper, middle), roundCone(joint, end, middle * 0.98, lower)];
    const along = unit(minus(end, joint));
    if (isLeg) {
        const { heel, toes } = footOf(limb);
        parts.push(roundCone(heel, plus(heel, times(toes, 0.17)), 0.036, 0.03));
        // The swell of the calf, behind the shin, and the heel under the ankle.
        parts.push(ellipsoid(plus(lerp3(joint, end, 0.3), [0, 0, -0.012]), [middle * 0.95, 0.11, middle], along));
        parts.push(sphere(plus(heel, times(toes, -0.004)), 0.036));
    } else {
        parts.push(
            ellipsoid(
                plus(end, times(along, 0.07 * handSize)),
                [0.036 * handSize, 0.085 * handSize, 0.05 * handSize],
                along,
            ),
        );
    }
    return smoothUnion(0.035, ...parts);
};

/** The point where the skin of `solid` is met coming from `from` in the direction `inward`, if it is. */
export const skinAt = (solid: Solid, from: Vec3, inward: Vec3): Vec3 | undefined => {
    let point = from;
    for (let step = 0; step < 24; step++) {
        const distance = solid.field(...point);
        if (Math.abs(distance) < 0.002) return point;

        point = plus(point, times(inward, distance));
    }
    return undefined;
};

type Modelling = { adds: Solid[]; cuts: Solid[] };

/** The collarbones, notches, pectorals, shoulder blades, spine groove and buttocks of a torso. */
const modelledTorso = (solid: Solid, body: Skeleton, thin: number): Modelling => {
    const spine = unit(minus(body.neck, body.pelvis));
    const forward = unit(minus([0, 0, 1], times(spine, spine[2])));
    const right = cross(spine, forward);
    const onTorso = (along: number, across: number, front: 1 | -1): Vec3 | undefined =>
        skinAt(
            solid,
            plus(lerp3(body.pelvis, body.neck, along), plus(times(right, across * thin), times(forward, front * 0.4))),
            times(forward, -front),
        );
    const adds: Solid[] = [];
    const cuts: Solid[] = [];
    for (const side of [-1, 1]) {
        const [neckFoot, shoulder] = [onTorso(0.96, side * 0.035, 1), onTorso(0.9, side * 0.15, 1)];
        if (neckFoot && shoulder) adds.push(capsule(neckFoot, shoulder, 0.011));
        const chest = onTorso(0.66, side * 0.075, 1);
        if (chest) adds.push(ellipsoid(chest, [0.078 * thin, 0.05, 0.018], spine));
        const blade = onTorso(0.78, side * 0.08, -1);
        if (blade) adds.push(ellipsoid(blade, [0.055 * thin, 0.07, 0.012], spine));
        const seat = onTorso(0.04, side * 0.08, -1);
        if (seat) adds.push(ellipsoid(seat, [0.075 * thin, 0.085, 0.03], spine));
    }
    for (const along of [0.99, 0.1]) {
        const notch = onTorso(along, 0, 1);
        if (notch) cuts.push(sphere(notch, 0.012));
    }
    const [spineTop, spineFoot] = [onTorso(0.9, 0, -1), onTorso(0.25, 0, -1)];
    if (spineTop && spineFoot) cuts.push(capsule(spineTop, spineFoot, 0.009));
    return { adds, cuts };
};

/** The kneecaps, the bones of the ankles and the points of the elbows. */
const modelledJoints = (solid: Solid, body: Skeleton, thin: number, arms: readonly Limb[]): Solid[] => {
    const adds: Solid[] = [];
    for (const [root, joint, end] of body.legs) {
        const front = unit(cross(unit(minus(end, root)), [1, 0, 0]));
        const knee = skinAt(solid, plus(joint, times(front, 0.3)), times(front, -1));
        if (knee) adds.push(sphere(minus(knee, times(front, 0.012)), 0.036));
        for (const side of [-1, 1]) {
            const bone = skinAt(solid, plus(end, [side * 0.3, 0.01, 0]), [-side, 0, 0]);
            if (bone) adds.push(sphere(minus(bone, [side * 0.006, 0, 0]), 0.017));
        }
    }
    for (const [root, joint, end] of arms) {
        const bend = plus(unit(minus(root, joint)), unit(minus(end, joint)));
        if (Math.hypot(...bend) < 0.15) continue;

        const out = unit(times(bend, -1));
        const elbow = skinAt(solid, plus(joint, times(out, 0.3)), times(out, -1));
        if (elbow) adds.push(sphere(minus(elbow, times(out, 0.008)), 0.03 * thin));
    }
    return adds;
};

/**
 * What a sculptor models on the bare body once it is blocked in: collarbones and the notch between them,
 * the pectorals, a navel, shoulder blades and the groove of the spine, buttocks, kneecaps, elbows and the
 * bones of the ankles. Each is set on the skin where it is, however the pose bends the body.
 */
const modelled = (solid: Solid, body: Skeleton, thin: number, arms: readonly Limb[]): Solid => {
    const { adds, cuts } = modelledTorso(solid, body, thin);
    adds.push(...modelledJoints(solid, body, thin, arms));
    return subtract(smoothUnion(0.02, solid, ...adds), smoothUnion(0.01, ...cuts), 0.012);
};

/** The arms of a body: its two, or in a goddess's style three a side, fanned out. */
const armsOf = (body: Skeleton, style: FigureStyle): Limb[] =>
    style === 'manyArmed'
        ? body.arms.flatMap((arm, side) => {
              const outward = side === 0 ? -1 : 1;
              return [arm, swung(arm, outward * 0.55, 0.15), swung(arm, outward * 1.1, 0.3)];
          })
        : [...body.arms];

/** Four long fingers hooked from the wrist of `arm` like claws, spreading as they go. */
const clawsOf = ([, joint, end]: Limb): Solid[] => {
    const along = unit(minus(end, joint));
    const across = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const curl = cross(across, along);
    const palm = plus(end, times(along, 0.07));
    return [-1.5, -0.5, 0.5, 1.5].map((finger) => {
        const root = plus(palm, times(across, finger * 0.022));
        const knuckle = plus(root, plus(times(along, 0.08), times(across, finger * 0.016)));
        const tip = plus(knuckle, plus(times(along, 0.07 - Math.abs(finger) * 0.01), times(curl, 0.04)));
        return smoothUnion(0.008, roundCone(root, knuckle, 0.014, 0.01), roundCone(knuckle, tip, 0.01, 0.003));
    });
};

/**
 * A body starved and in agony, over `solid`: hooked claws at its wrists, ribs standing out over a sunken
 * belly, sinews drawn tight under lumpy skin, its mouth torn open in a scream and its eyes hollow.
 */
const tormentedSolid = (solid: Solid, body: Skeleton, arms: readonly Limb[]): Solid => {
    const spine = minus(body.neck, body.pelvis);
    const spineLength = Math.hypot(...spine);
    const upSpine = unit(spine);
    const crown = unit(body.crown);
    const forward = unit(minus([0, 0, 1], times(crown, crown[2])));
    const right = cross(crown, forward);
    const face = (x: number, y: number, z: number): Vec3 =>
        plus(body.head, plus(times(right, x), plus(times(crown, y), times(forward, z))));
    const ribbed = displace(
        smoothUnion(0.012, solid, ...arms.flatMap(clawsOf)),
        (x, y, z) => {
            const offset = minus([x, y, z], body.pelvis);
            const share = (offset[0] * upSpine[0] + offset[1] * upSpine[1] + offset[2] * upSpine[2]) / spineLength;
            const ribs = smoothstep(0.42, 0.5, share) * smoothstep(0.88, 0.78, share) * Math.max(0, 0.12 - Math.abs(x));
            const skin = valueNoise(x * 11, y * 11, z * 11) * 0.006 + valueNoise(x * 4, y * 4, z * 4) * 0.01;
            return ribs * 0.12 * Math.sin((share * spineLength * Math.PI * 2) / 0.08) - 0.006 + skin;
        },
        0.03,
    );
    const belly = ellipsoid(
        plus(lerp3(body.pelvis, body.neck, 0.28), times(forward, 0.14)),
        [0.12, 0.1, 0.06],
        upSpine,
    );
    const mouth = ellipsoid(face(0, -0.05, 0.1), [0.03, 0.052, 0.06], crown);
    const eyes = [-1, 1].map((side) => sphere(face(side * 0.034, 0.028, 0.085), 0.024));
    return subtract(subtract(ribbed, belly, 0.05), smoothUnion(0, mouth, ...eyes), 0.012);
};

/**
 * The body of a figure in `pose` and `style`, life size, as a distance field: torso, neck and head, arms
 * and legs melted into one surface the way a carving is all one stone.
 */
export const figureSolid = (pose: FigurePose, style: FigureStyle, build: FigureBuild = 'average'): Solid => {
    const stretch = styleStretch[style];
    const body = stretched(skeletons[pose], stretch);
    const thin = (style === 'elongated' ? 0.74 : style === 'tormented' ? 0.8 : 1) * buildGirth[build];
    const spine = unit(minus(body.neck, body.pelvis));
    const torso = smoothUnion(
        0.07,
        ellipsoid(lerp3(body.pelvis, body.neck, 0.7), [0.178 * thin, 0.18 * stretch, 0.12 * thin], spine),
        ellipsoid(lerp3(body.pelvis, body.neck, 0.38), [0.142 * thin, 0.17 * stretch, 0.108 * thin], spine),
        ellipsoid(lerp3(body.pelvis, body.neck, 0.04), [0.172 * thin, 0.13, 0.122 * thin], spine),
        ...body.arms.map(([shoulder]) =>
            roundCone(lerp3(body.pelvis, body.neck, 0.9), shoulder, 0.072 * thin, 0.062 * thin),
        ),
    );
    const crown = unit(body.crown);
    const headSize = style === 'elongated' ? 0.88 : 1.05;
    const chin = minus(body.head, times(crown, 0.075 * headSize));
    const head = headSolid(body.head, crown, headSize, style === 'eggHead');
    const arms = armsOf(body, style);
    const limbs = [
        ...arms.map((arm) =>
            limbSolid(
                arm,
                [0.058 * thin, 0.046 * thin, 0.034 * thin],
                false,
                style === 'giantHands' ? 2.6 : style === 'tormented' ? 0.8 : 1,
            ),
        ),
        ...body.legs.map((leg) => limbSolid(leg, [0.096 * thin, 0.062 * thin, 0.04 * thin], true)),
    ];
    const neckAndHead: Solid[] =
        style === 'headless'
            ? [roundCone(body.neck, plus(body.neck, [0, 0.04, 0]), 0.062 * thin, 0.05 * thin)]
            : [roundCone(body.neck, chin, 0.062 * thin, 0.052 * headSize), head];
    if (style === 'stackedHeads')
        for (const [step, size] of [
            [1, 0.8],
            [2, 0.6],
        ] as const)
            neckAndHead.push(headSolid(plus(body.head, [0, 0.2 * step, 0.005 * step]), crown, headSize * size, false));
    const modelledBody = modelled(smoothUnion(0.04, torso, ...neckAndHead, ...limbs), body, thin, arms);
    if (style === 'hollow') return bored(modelledBody, body);
    if (style === 'tormented') return tormentedSolid(modelledBody, body, arms);
    return style === 'melting' ? melted(modelledBody, body, arms) : modelledBody;
};

/** A body bored through, front to back, as a carver opens a figure to the air. */
const bored = (solid: Solid, body: Skeleton): Solid => {
    const middle = lerp3(body.pelvis, body.neck, 0.48);
    let result = subtract(solid, capsule(plus(middle, [0, 0, -0.4]), plus(middle, [0, 0, 0.4]), 0.075), 0.04);
    const face = body.head;
    result = subtract(result, capsule(plus(face, [0, 0, -0.3]), plus(face, [0, 0, 0.3]), 0.032), 0.02);
    for (const [hip, knee] of body.legs)
        result = subtract(result, torus(lerp3(hip, knee, 0.5), 0.06, 0.028, [1, 0, 0]), 0.015);
    return result;
};

/** A body slumping into a pool at its feet, running from its wrists, the lower the more. */
const melted = (solid: Solid, body: Skeleton, arms: readonly Limb[]): Solid => {
    const lowest = Math.min(...body.legs.map(([, , ankle]) => ankle[1]));
    const pool = ellipsoid([0, lowest - 0.02, 0.05], [0.55, 0.07, 0.5]);
    const drips = arms.map(([, , wrist]) => roundCone(wrist, plus(wrist, [0, -0.32, 0.02]), 0.03, 0.012));
    return displace(
        smoothUnion(0.05, smoothUnion(0.18, solid, pool), ...drips),
        (x, y, z) => Math.max(0, 0.9 - y) * 0.035 * (valueNoise(x * 9, y * 4, z * 9) + 0.6),
        0.06,
    );
};

/** Cube sizes figures are meshed with, by how big they stand: life size, crowds, giants. */
const figureCells = [0.034, 0.025, 0.02, 0.017];

/** The cube size a figure drawn `scale` times life size is meshed with, in its own metres. */
export const figureCellAt = (scale: number): number =>
    figureCells[scale > 3.5 ? 3 : scale > 2.2 ? 2 : scale > 1.3 ? 1 : 0];

/** The styles that keep a hand and a foot to their shape, where fingers and toes may be laid on. */
const keepsExtremities: ReadonlySet<FigureStyle> = new Set([
    'classical',
    'elongated',
    'hollow',
    'manyArmed',
    'eggHead',
    'giantHands',
    'headless',
    'stackedHeads',
]);

const axisOf = (x: number, y: number, z: number, turn: Quaternion): Vec3 => {
    const axis = new Vector3(x, y, z).applyQuaternion(turn);
    return [axis.x, axis.y, axis.z];
};

/**
 * Fingers along each hand and toes along each foot, laid on the skin as ridges: the sculpted body is too
 * coarsely meshed to carry them. A hand is a flat mitten, with its knuckles outward and its thumb forward.
 */
const drawExtremities = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose, style: FigureStyle): void => {
    const body = stretched(skeletons[pose], styleStretch[style]);
    const handSize = style === 'giantHands' ? 2.6 : 1;
    for (const [, joint, end] of armsOf(body, style)) {
        const along = unit(minus(end, joint));
        const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...along));
        const thick = axisOf(1, 0, 0, turn);
        const wide = axisOf(0, 0, 1, turn);
        const outward = (end[0] < 0 ? -1 : 1) * (thick[0] < 0 ? -1 : 1);
        const palm = plus(end, times(along, 0.07 * handSize));
        const surface = (across: number, distance: number): number =>
            0.036 *
            handSize *
            Math.sqrt(Math.max(0, 1 - (across / (0.05 * handSize)) ** 2 - (distance / (0.085 * handSize)) ** 2));
        for (const across of [-0.03, -0.01, 0.01, 0.03]) {
            const knuckles = [0.0, 0.04, 0.074].map((distance): Vec3 => {
                const [x, y] = [across * handSize, distance * handSize];
                return plus(
                    plus(palm, times(along, y)),
                    plus(times(wide, x), times(thick, outward * surface(x, y) * 0.96)),
                );
            });
            mesh.tube(material, knuckles[0], knuckles[1], 0.0086 * handSize, 5);
            mesh.tube(material, knuckles[1], knuckles[2], 0.0078 * handSize, 5);
        }
        const forwardSide = wide[2] < 0 ? -1 : 1;
        const thumbBase = plus(palm, plus(times(along, -0.015 * handSize), times(wide, forwardSide * 0.04 * handSize)));
        mesh.tube(
            material,
            thumbBase,
            plus(thumbBase, plus(times(along, 0.05 * handSize), times(wide, forwardSide * 0.008 * handSize))),
            0.011 * handSize,
            5,
        );
    }
    for (const leg of body.legs) {
        const { heel, toes } = footOf(leg);
        const across = unit(cross(toes, [0, 1, 0]));
        const tip = plus(heel, times(toes, 0.17));
        for (const [step, offset] of [-0.024, -0.012, 0, 0.012, 0.024].entries()) {
            const reach = step === 2 ? 0.016 : 0.01;
            const crest = plus(tip, plus(times(across, offset), [0, 0.021 - Math.abs(offset) * 0.35, 0]));
            mesh.tube(material, plus(crest, times(toes, -0.045)), plus(crest, times(toes, reach)), 0.0072, 5);
        }
    }
};

/** The cube size a tormented figure needs, for its ribs, claws and open mouth to show. */
const tormentedCell = 0.028;

/**
 * How a crowd's many figures are meshed, which they can only afford coarse: a `loose` crowd a little finer
 * than a `packed` one shoulder to shoulder, and those `behind` its front row, whom no one comes near, at half
 * the triangles again. Neither of these two is drawn any finer at a higher quality, nor given fingers and
 * toes, which cost as much as the rest of a body.
 */
export type FigureCrowd = 'loose' | 'packed' | 'behind';

const crowdCells: Record<FigureCrowd, number> = { loose: 0.046, packed: 0.058, behind: 0.08 };

/** The body of a figure in `pose`, without colliders. A big frame gets a finer mesh, to stay smooth up close. */
export const drawFigure = (
    mesh: MeshBatcher,
    pose: FigurePose,
    material: MaterialKey,
    style: FigureStyle = 'classical',
    decay?: Decay,
    build: FigureBuild = 'average',
    crowd?: FigureCrowd,
): void => {
    const cell = crowd ? crowdCells[crowd] : style === 'tormented' ? tormentedCell : figureCellAt(mesh.frameScale);
    const named = build === 'average' ? `figure:${pose}:${style}` : `figure:${pose}:${style}:${build}`;
    const name = crowd ? `${named}:${crowd}` : named;
    const draw = () => drawDecayed(mesh, material, name, cell, () => figureSolid(pose, style, build), decay);
    if (crowd && crowd !== 'loose') mesh.withoutRefinement(draw);
    else draw();
    if (!decay && (!crowd || crowd === 'loose') && mesh.showsFineParts && keepsExtremities.has(style))
        drawExtremities(mesh, material, pose, style);
};

/**
 * As much of a tormented figure in `pose` as strains out of a wall it is sunk in: from the hips up and the
 * front of it, the rest left in the rock. It faces +z, with its back a little behind its origin.
 * One of a `crowded` wall is meshed coarsely at any quality.
 */
export const drawSunkFigure = (mesh: MeshBatcher, pose: FigurePose, material: MaterialKey, crowded = false): void => {
    const draw = (cell: number) =>
        mesh.sculpture(material, `figure:${pose}:tormented:sunk`, cell, () =>
            intersect(figureSolid(pose, 'tormented', 'slight'), roundBox([0, 1.6, 0.6], [1.2, 0.85, 0.75])),
        );
    if (crowded) mesh.withoutRefinement(() => draw(crowdCells.loose));
    else draw(tormentedCell);
};

/**
 * As much of a figure in `pose` as stands out of the lava it is melting into, from the thighs up, its wrists running
 * down. It faces +z with its feet at y 0, and is meshed as coarsely as one of a crowd at any quality.
 */
export const drawMoltenFigure = (mesh: MeshBatcher, pose: FigurePose, material: MaterialKey): void =>
    mesh.withoutRefinement(() =>
        mesh.sculpture(material, `figure:${pose}:molten`, crowdCells.loose, () =>
            above(figureSolid(pose, 'melting', 'slight'), 0.5),
        ),
    );

/**
 * A decay for a figure in `pose`, drawn from `random`: up from somewhere about the waist, so the body
 * comes apart towards the head and reaching hands, or now and then down from the chest, so it stands on
 * the ruin of its legs.
 */
export const figureDecay = (random: SeededRandom, pose: FigurePose, style: FigureStyle = 'classical'): Decay => {
    const height = figureHeightOf(pose, style);
    const kind = random.pick(decayKinds);
    const seed = random.integer(0, 3);
    if (random.chance(0.25)) return { kind, seed, from: -height * 0.75, to: -height * 0.2, axis: [0, -1, 0] };
    const start = random.range(0.3, 0.55);
    return { kind, seed, from: height * start, to: height * Math.min(1.05, start + 0.45), axis: [0, 1, 0] };
};

/** The circles a figure in `pose` stands on, in its frame. */
export const figureFootprint = (pose: FigurePose): readonly [number, number, number][] => footprints[pose];

/** The poses that stand on their feet, where a coat or a skirt hangs straight. */
const onFeet: ReadonlySet<FigurePose> = new Set([
    'standing',
    'walking',
    'reaching',
    'armsOpen',
    'mourning',
    'coveringEyes',
]);

export type FigureHat = 'brim' | 'cap' | 'tall' | 'cone';
export type FigureGarment = 'skirt' | 'coat' | 'apron';
export type FigureHeld =
    'bag' | 'suitcase' | 'umbrella' | 'cane' | 'bucket' | 'book' | 'bundle' | 'bowl' | 'lantern' | 'flower';

/** What a cast person wears and carries, cast in the same plaster as the body. */
export type FigureOutfit = {
    hat?: FigureHat;
    garment?: FigureGarment;
    scarf?: boolean;
    /** A clown's pleated collar. */
    ruff?: boolean;
    held?: FigureHeld;
    /** Which hand holds it: 0 the left (-x), 1 the right. */
    hand?: 0 | 1;
};

const heldBy: Partial<Record<FigurePose, readonly FigureHeld[]>> = {
    standing: ['bag', 'suitcase', 'umbrella', 'cane', 'bucket', 'book', 'bag'],
    walking: ['bag', 'suitcase', 'umbrella', 'cane', 'bucket'],
    seated: ['book', 'bundle'],
    kneeling: ['bowl', 'bundle'],
    reaching: ['lantern', 'flower'],
};

/** A hat, a coat or a scarf, and something carried, each now and then, picked from `random` for `pose`. */
export const figureOutfit = (random: SeededRandom, pose: FigurePose, dressed = 0.6): FigureOutfit => {
    if (!random.chance(dressed)) return {};
    const outfit: FigureOutfit = { hand: random.chance(0.7) ? 1 : 0 };
    if (random.chance(0.45)) outfit.hat = random.pick(['brim', 'cap', 'tall'] as const);
    if (onFeet.has(pose) && random.chance(0.6))
        outfit.garment = random.pick(['skirt', 'coat', 'coat', 'apron'] as const);
    if (random.chance(0.25)) outfit.scarf = true;
    const held = heldBy[pose];
    if (held && random.chance(0.5)) outfit.held = random.pick(held);
    return outfit;
};

/** As much of `outfit` as a figure in `pose` can wear and carry. */
export const outfitFor = (pose: FigurePose, outfit: FigureOutfit): FigureOutfit => ({
    ...outfit,
    garment: onFeet.has(pose) ? outfit.garment : undefined,
    held: outfit.held && heldBy[pose]?.includes(outfit.held) ? outfit.held : undefined,
});

/** A hat on a head at `head` whose crown points along `crown`: its band, its brim's edge, its seam. */
const drawHat = (mesh: MeshBatcher, material: MaterialKey, hat: FigureHat, head: Vec3, crown: Vec3): void => {
    const [hx, hy, hz] = head;
    const along = (distance: number): Vec3 => plus(head, times(crown, distance));
    const band = (distance: number, radius: number) =>
        mesh.torus(material, along(distance), radius, 0.008, { axis: 'y' });
    if (hat === 'brim') {
        mesh.tube(material, along(0.06), along(0.08), 0.2, 12, true);
        mesh.tube(material, along(0.06), along(0.17), 0.105, 10, true);
        mesh.torus(material, along(0.08), 0.2, 0.007, { axis: 'y' });
        band(0.095, 0.107);
        mesh.ellipsoid(material, along(0.175), [0.07, 0.012, 0.07], crown, 0, 8);
    } else if (hat === 'cap') {
        mesh.ellipsoid(material, along(0.06), [0.118, 0.075, 0.128], crown, 0, 10);
        mesh.box(material, [hx - 0.07, hy + 0.05, hz + 0.1], [hx + 0.07, hy + 0.065, hz + 0.19]);
        mesh.sphere(material, along(0.132), 0.011, 6);
        band(0.07, 0.118);
        mesh.tube(material, along(0.06), along(0.13), 0.004, 4);
    } else if (hat === 'cone') {
        mesh.taperedTube(material, along(0.055), along(0.34), [0.105, 0.012], 12);
        mesh.torus(material, along(0.06), 0.105, 0.012, { axis: 'y' });
        for (const [distance, radius] of [
            [0.345, 0.03],
            [0.16, 0.022],
            [0.24, 0.02],
        ])
            mesh.sphere(
                material,
                plus(along(distance), [0, 0, distance > 0.3 ? 0 : 0.105 * (1 - distance / 0.36)]),
                radius,
                6,
            );
    } else {
        mesh.tube(material, along(0.06), along(0.075), 0.15, 10, true);
        mesh.tube(material, along(0.06), along(0.3), 0.098, 10, true);
        mesh.torus(material, along(0.075), 0.15, 0.007, { axis: 'y' });
        band(0.11, 0.1);
        mesh.tube(material, along(0.3), along(0.304), 0.092, 10, true);
        mesh.torus(material, along(0.3), 0.098, 0.006, { axis: 'y' });
    }
};

/** A skirt, a coat or an apron on a body in `pose`: hems, a collar, lapels, a belt, buttons, pleats, ties. */
const drawGarment = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose, garment: FigureGarment): void => {
    const neck = skeletons[pose].neck;
    if (garment === 'skirt') {
        const flare = pose === 'walking' ? 0.36 : 0.3;
        mesh.taperedTube(material, [0, 0.3, 0.02], [0, 1.02, 0], [flare, 0.17], 12);
        mesh.torus(material, [0, 0.31, 0.02], flare, 0.012, { axis: 'y' });
        mesh.torus(material, [0, 1.0, 0], 0.172, 0.014, { axis: 'y' });
        for (let pleat = 0; pleat < 8; pleat++) {
            const angle = (pleat / 8) * Math.PI * 2;
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            mesh.tube(
                material,
                [c * 0.18, 0.99, s * 0.18],
                [c * (flare + 0.008), 0.32, 0.02 + s * (flare + 0.008)],
                0.008,
                4,
            );
        }
    } else if (garment === 'coat') {
        mesh.taperedTube(material, [0, 0.42, 0.01], [0, 1.44, 0], [0.28, 0.185], 12);
        mesh.box(material, [-0.012, 0.5, 0.2], [0.012, 1.3, 0.26], ['top', 'bottom']);
        mesh.torus(material, [0, 0.43, 0.01], 0.28, 0.011, { axis: 'y' });
        mesh.torus(material, [0, 1.43, 0], 0.19, 0.016, { axis: 'y' });
        mesh.torus(material, [0, 1.04, 0.005], 0.215, 0.01, { axis: 'y' });
        for (const side of [-1, 1]) {
            mesh.orientedBox(material, [side * 0.06, 1.28, 0.2], [0.06, 0.2, 0.012], [0, 0, side * 0.3]);
            mesh.box(material, [side * 0.12 - 0.05, 0.6, 0.222], [side * 0.12 + 0.05, 0.64, 0.236]);
        }
        if (mesh.showsFineParts)
            for (const y of [1.2, 1.05, 0.9, 0.75, 0.6]) mesh.sphere(material, [0.03, y, 0.262], 0.012, 6);
    } else {
        mesh.box(material, [-0.15, 0.5, 0.1], [0.15, 1.14, 0.125]);
        mesh.box(material, [-0.12, 0.6, 0.125], [0.12, 0.76, 0.133]);
        mesh.box(material, [-0.16, 1.1, 0.095], [0.16, 1.15, 0.13]);
        for (const side of [-1, 1]) {
            mesh.tube(material, [side * 0.1, 1.14, 0.11], [side * 0.08, neck[1] - 0.04, 0.085], 0.007, 4);
            mesh.tube(material, [side * 0.16, 1.12, 0.1], [side * 0.14, 1.12, -0.12], 0.007, 4);
        }
    }
};

/** A scarf round the neck of a body in `pose`: its wraps, a knot, and the ends hanging with fringes. */
const drawScarf = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose): void => {
    const { neck } = skeletons[pose];
    mesh.torus(material, [0, neck[1] - 0.005, neck[2]], 0.082, 0.032, { axis: 'y' });
    mesh.torus(material, [0, neck[1] + 0.025, neck[2]], 0.074, 0.02, { axis: 'y' });
    mesh.ellipsoid(material, [0.03, neck[1] - 0.02, neck[2] + 0.085], [0.035, 0.03, 0.025], [0, 1, 0], 0, 8);
    if (!onFeet.has(pose)) return;

    mesh.box(material, [0.02, neck[1] - 0.45, 0.085], [0.09, neck[1] - 0.02, 0.115]);
    if (mesh.showsFineParts)
        for (let tassel = 0; tassel < 4; tassel++)
            mesh.tube(
                material,
                [0.03 + tassel * 0.017, neck[1] - 0.45, 0.1],
                [0.03 + tassel * 0.017, neck[1] - 0.5, 0.1],
                0.004,
                4,
            );
};

/** A clown's ruff round the neck of a body in `pose`: two flounces, scalloped round the edge. */
const drawRuff = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose): void => {
    const [x, y, z] = skeletons[pose].neck;
    const reach = 0.19;
    mesh.taperedTube(material, [x, y - 0.03, z], [x, y + 0.025, z], [reach, 0.07], 14);
    mesh.taperedTube(material, [x, y - 0.055, z], [x, y - 0.03, z], [0.1, reach], 14);
    const scallops = 14;
    for (let scallop = 0; scallop < scallops; scallop++) {
        const angle = (scallop / scallops) * Math.PI * 2;
        const at: Vec3 = [x + Math.cos(angle) * reach, y - 0.03, z + Math.sin(angle) * reach];
        mesh.ellipsoid(material, at, [0.038, 0.026, 0.038], [0, 1, 0], 0, 5);
    }
};

/** How each thing carried is drawn at `[x, y, z]`, a hand's height below the wrist: handles, clasps, rims, ties, hinges. */
const heldDrawers: Record<FigureHeld, (mesh: MeshBatcher, material: MaterialKey, [x, y, z]: Vec3) => void> = {
    bag: (mesh, material, [x, y, z]) => {
        mesh.roundedBox(material, [x - 0.1, y - 0.36, z - 0.06], [x + 0.1, y - 0.1, z + 0.06], 0.015, 1);
        mesh.box(material, [x - 0.1, y - 0.2, z - 0.066], [x + 0.1, y - 0.1, z + 0.066]);
        mesh.sphere(material, [x, y - 0.2, z + 0.068], 0.014, 6);
        mesh.tube(material, [x, y, z], [x - 0.05, y - 0.1, z], 0.01, 4);
        mesh.tube(material, [x, y, z], [x + 0.05, y - 0.1, z], 0.01, 4);
        mesh.box(material, [x - 0.1, y - 0.35, z + 0.058], [x + 0.1, y - 0.33, z + 0.07]);
    },
    suitcase: (mesh, material, [x, y, z]) => {
        mesh.roundedBox(material, [x - 0.04, y - 0.5, z - 0.22], [x + 0.06, y - 0.08, z + 0.22], 0.02, 1);
        mesh.tube(material, [x, y, z - 0.07], [x, y - 0.08, z - 0.07], 0.01, 4);
        mesh.tube(material, [x, y, z + 0.07], [x, y - 0.08, z + 0.07], 0.01, 4);
        mesh.torus(material, [x, y - 0.08, z], 0.01, 0.007, { axis: 'z' });
        for (const end of [-1, 1]) {
            mesh.box(
                material,
                [x + 0.058, y - 0.3, z + end * 0.2 - 0.025],
                [x + 0.068, y - 0.26, z + end * 0.2 + 0.025],
            );
            for (const corner of [-0.5, -0.08])
                mesh.box(
                    material,
                    [x - 0.046, y + corner - 0.01, z + end * 0.2 - 0.03],
                    [x + 0.066, y + corner + 0.01, z + end * 0.2 + 0.03],
                );
        }
        mesh.box(material, [x - 0.046, y - 0.3, z - 0.222], [x + 0.066, y - 0.29, z + 0.222]);
    },
    umbrella: (mesh, material, [x, y, z]) => {
        mesh.tube(material, [x, y + 0.08, z], [x + 0.03, 0, z + 0.1], 0.011, 5, true);
        mesh.taperedTube(material, [x + 0.04, 0.12, z + 0.1], [x + 0.01, 0.62, z + 0.05], [0.015, 0.05], 6);
        mesh.torus(material, [x + 0.012, 0.5, z + 0.065], 0.034, 0.007, { axis: 'y' });
        mesh.tube(material, [x + 0.04, 0.12, z + 0.1], [x + 0.04, 0.0, z + 0.1], 0.006, 4, true);
        mesh.sphere(material, [x + 0.008, 0.625, z + 0.05], 0.014, 6);
    },
    cane: (mesh, material, [x, y, z]) => {
        mesh.tube(material, [x, y + 0.1, z], [x + 0.02, 0, z + 0.14], 0.012, 5, true);
        mesh.tube(material, [x - 0.04, y + 0.1, z], [x + 0.02, y + 0.1, z], 0.014, 5, true);
        mesh.torus(material, [x, y + 0.04, z], 0.014, 0.006, { axis: 'y' });
        mesh.cylinder(material, [x + 0.02, z + 0.14], 0.016, [0, 0.03], { segments: 6, topRadius: 0.011 });
    },
    bucket: (mesh, material, [x, y, z]) => {
        mesh.cylinder(material, [x, z], 0.085, [y - 0.38, y - 0.14], { segments: 8, topRadius: 0.11 });
        mesh.tube(material, [x, y - 0.14, z - 0.1], [x, y, z], 0.008, 4);
        mesh.tube(material, [x, y - 0.14, z + 0.1], [x, y, z], 0.008, 4);
        mesh.torus(material, [x, y - 0.14, z], 0.11, 0.009, { axis: 'y' });
        mesh.torus(material, [x, y - 0.27, z], 0.097, 0.006, { axis: 'y' });
        mesh.torus(material, [x, y - 0.37, z], 0.087, 0.006, { axis: 'y' });
    },
    book: (mesh, material, [x, y, z]) => {
        mesh.orientedBox(material, [x, y + 0.02, z + 0.04], [0.05, 0.2, 0.15], [0, 0, 0], 0.006);
        mesh.box(material, [x - 0.03, y - 0.075, z - 0.025], [x - 0.022, y + 0.115, z + 0.105]);
        mesh.box(material, [x + 0.024, y - 0.07, z - 0.02], [x + 0.027, y + 0.11, z + 0.1]);
        for (const band of [-0.04, 0.02, 0.08])
            mesh.box(
                material,
                [x - 0.03, y + 0.02 + band - 0.006, z - 0.028],
                [x - 0.02, y + 0.02 + band + 0.006, z + 0.108],
            );
    },
    bundle: (mesh, material, [x, y, z]) => {
        mesh.ellipsoid(material, [x, y + 0.03, z + 0.08], [0.13, 0.09, 0.15], [0, 1, 0], 0, 8);
        mesh.torus(material, [x, y + 0.04, z + 0.08], 0.095, 0.007, { axis: 'z' });
        mesh.sphere(material, [x, y + 0.115, z + 0.08], 0.022, 6);
        for (const side of [-1, 1])
            mesh.tube(material, [x, y + 0.115, z + 0.08], [x + side * 0.05, y + 0.1, z + 0.1], 0.007, 4);
    },
    bowl: (mesh, material, [x, y, z]) => {
        mesh.cylinder(material, [x, z + 0.06], 0.06, [y - 0.04, y + 0.06], { segments: 8, topRadius: 0.13 });
        mesh.torus(material, [x, y + 0.06, z + 0.06], 0.13, 0.007, { axis: 'y' });
        mesh.cylinder(material, [x, z + 0.06], 0.045, [y - 0.065, y - 0.04], { segments: 8 });
    },
    lantern: (mesh, material, [x, y, z]) => {
        mesh.box(material, [x - 0.05, y - 0.14, z - 0.05], [x + 0.05, y + 0.02, z + 0.05]);
        mesh.tube(material, [x, y + 0.02, z], [x, y + 0.1, z], 0.008, 4);
        mesh.torus(material, [x, y + 0.1, z], 0.016, 0.005, { axis: 'z' });
        mesh.box(material, [x - 0.06, y + 0.02, z - 0.06], [x + 0.06, y + 0.035, z + 0.06]);
        mesh.box(material, [x - 0.058, y - 0.155, z - 0.058], [x + 0.058, y - 0.14, z + 0.058]);
        for (const [cx, cz] of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
        ] as const)
            mesh.tube(
                material,
                [x + cx * 0.052, y - 0.14, z + cz * 0.052],
                [x + cx * 0.052, y + 0.02, z + cz * 0.052],
                0.005,
                4,
            );
    },
    flower: (mesh, material, [x, y, z]) => {
        mesh.tube(material, [x, y - 0.1, z], [x, y + 0.18, z + 0.04], 0.008, 4);
        mesh.ellipsoid(material, [x, y + 0.2, z + 0.04], [0.05, 0.035, 0.05], [0, 1, 0], 0, 7);
        for (let petal = 0; petal < 6; petal++) {
            const angle = (petal / 6) * Math.PI * 2;
            mesh.ellipsoid(
                material,
                [x + Math.cos(angle) * 0.05, y + 0.205, z + 0.04 + Math.sin(angle) * 0.05],
                [0.022, 0.01, 0.03],
                [Math.cos(angle) * 0.3, 1, Math.sin(angle) * 0.3],
                0,
                6,
            );
        }
        mesh.ellipsoid(material, [x + 0.03, y + 0.02, z + 0.02], [0.03, 0.008, 0.012], [0, 1, 0], 0.6, 6);
        mesh.ellipsoid(material, [x - 0.03, y + 0.05, z + 0.02], [0.03, 0.008, 0.012], [0, 1, 0], -0.6, 6);
    },
};

/** Draws `outfit` on a figure in `pose`, in its frame. */
export const drawOutfit = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose, outfit: FigureOutfit): void => {
    const body = skeletons[pose];
    if (outfit.hat) drawHat(mesh, material, outfit.hat, body.head, unit(body.crown));
    if (outfit.scarf) drawScarf(mesh, material, pose);
    if (outfit.ruff) drawRuff(mesh, material, pose);
    if (outfit.garment) drawGarment(mesh, material, pose, outfit.garment);
    if (!outfit.held) return;

    const [, , wrist] = body.arms[outfit.hand ?? 1];
    heldDrawers[outfit.held](mesh, material, [wrist[0], wrist[1] - 0.06, wrist[2] + 0.02]);
};

/** How the figure's frame is scaled by its build, for colliders and the casual eye. */
const buildHeight: Record<FigureBuild, number> = { slight: 1.03, average: 1, broad: 0.98 };

/**
 * A statue of a person in `pose`, life size unless its placement scales it, with colliders round its feet.
 * Statues standing together may murmur like a crowd far off (`design/samples.ts`).
 */
export const addFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    options: {
        pose: FigurePose;
        material: MaterialKey;
        style?: FigureStyle;
        decay?: Decay;
        build?: FigureBuild;
        outfit?: FigureOutfit;
        /** Meshed coarsely, as the figures of a crowd are. */
        crowd?: FigureCrowd;
        /** Draws the body and what it wears, in place of a plain figure and its outfit. */
        drawBody?: () => void;
    },
): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const style = options.style ?? 'classical';
        const build = options.build ?? random.weighted({ slight: 1, average: 3, broad: 1.2 });
        const outfit = options.outfit ?? (style === 'classical' ? figureOutfit(random, options.pose) : {});
        const height = buildHeight[build];
        context.mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale: height } },
            () => {
                if (options.drawBody) {
                    options.drawBody();
                    return;
                }
                drawFigure(context.mesh, options.pose, options.material, style, options.decay, build, options.crowd);
                drawOutfit(context.mesh, options.material, options.pose, outfit);
            },
            0,
        );
        for (const [x, z, radius] of footprints[options.pose]) context.addCircleCollider([x, z], radius);
        context.addEmitter('statue', [0, 1.2, 0]);
    });

/**
 * A body in `pose` under a sheet: the cloth lies over the head and shoulders, then falls clear of the body
 * to the floor in `folds` deep vertical folds.
 */
const veiledSolid = (pose: FigurePose, folds: number): Solid => {
    const body = figureSolid(pose, 'classical');
    const top = figureHeight[pose];
    const skirt = roundCone([0, 0.02, 0.02], [0, top * 0.8, 0], 0.4, 0.17);
    const draped = smoothUnion(
        0.3,
        displace(body, () => 0.03, 0.03),
        skirt,
    );
    const hung = displace(
        draped,
        (x, y, z) => {
            const angle = Math.atan2(z, x);
            const fall = Math.max(0, 1 - y / (top * 0.85));
            const drag = Math.max(0, 1 - y / (top * 0.35)) ** 2;
            const hem = Math.max(0, 1 - y / 0.07) * 0.018;
            return (
                fall * fall * 0.045 * Math.sin(angle * folds + valueNoise(x * 3, y * 2, z * 3) * 1.2) +
                drag * 0.02 * Math.sin(angle * folds * 2.4 + y * 9) * fall +
                hem * fall
            );
        },
        0.05,
    );
    return subtract(hung, roundBox([0, -0.5, 0], [2, 0.5, 2]));
};

/**
 * A figure standing under a sheet: the shape of shoulders and a head under cloth falling in folds to the
 * floor, the bump of a nose where the cloth lies over the face.
 */
export const addVeiledFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'linen',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const pose = random.pick(['standing', 'mourning', 'coveringEyes', 'reaching', 'armsOpen'] as const);
        const folds = random.pick([4, 5, 6, 7, 9, 11]);
        // Dust sheets are not all the same cloth; one has slipped and the figure leans a little in it.
        const cloth = random.pick<MaterialKey>([material, material, 'linen', 'fabric', 'plasterCast']);
        const lean = random.chance(0.3) ? { pitch: random.range(-0.05, 0.05), roll: random.range(-0.05, 0.05) } : {};
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: lean },
            () => mesh.sculpture(cloth, `veiled:${pose}:${folds}`, 0.05, () => veiledSolid(pose, folds)),
            0,
        );
        context.addCircleCollider([0, 0], 0.34);
    });
