import type { MaterialKey } from '../../materials/materialCatalog';
import { smoothstep } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayKinds, drawDecayed } from '../sculpt/degenerate';
import {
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
    | 'dancingUp'
    | 'dancingSway'
    | 'dancingTwist'
    | 'dancingHands'
    | 'writhing'
    | 'screaming'
    | 'clawingUp';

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
    dancingUp: [[0, 0.05, 0.36]],
    dancingSway: [[0.08, 0, 0.34]],
    dancingTwist: [[-0.1, 0.03, 0.4]],
    dancingHands: [[0, 0.05, 0.34]],
    writhing: [[0, 0.03, 0.38]],
    screaming: [[0, 0.05, 0.34]],
    clawingUp: [[0, -0.05, 0.38]],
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
    dancingUp: 2.08,
    dancingSway: 1.92,
    dancingTwist: 1.82,
    dancingHands: 1.88,
    writhing: 1.98,
    screaming: 1.6,
    clawingUp: 1.9,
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

/** An arm swung `angle` radians about the shoulder, in the plane facing forward. */
const swung = ([root, joint, end]: Limb, angle: number, lift: number): Limb => {
    const turn = (point: Vec3): Vec3 => {
        const [dx, dy, dz] = minus(point, root);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        return plus(root, [dx * c - dy * s, dx * s + dy * c, dz + lift * Math.hypot(dx, dy)]);
    };
    return [root, turn(joint), turn(end)];
};

/** A smooth head facing +z with its crown along `crown`: skull, jaw, brow, a nose. Or an egg in its place. */
const headSolid = (center: Vec3, crown: Vec3, size: number, egg: boolean): Solid => {
    const up = unit(crown);
    const forward = unit(minus([0, 0, 1], times(up, up[2])));
    const right = cross(up, forward);
    const at = ([x, y, z]: Vec3): Vec3 =>
        plus(center, plus(times(right, x * size), plus(times(up, y * size), times(forward, z * size))));
    if (egg) return ellipsoid(at([0, 0.03, 0]), [0.12 * size, 0.16 * size, 0.12 * size], up);
    return smoothUnion(
        0.03 * size,
        ellipsoid(at([0, 0.012, -0.012]), [0.079 * size, 0.1 * size, 0.094 * size], up),
        ellipsoid(at([0, -0.04, 0.028]), [0.058 * size, 0.066 * size, 0.066 * size], up),
        ellipsoid(at([0, 0.03, 0.07]), [0.064 * size, 0.022 * size, 0.026 * size], up),
        roundCone(at([0, 0.025, 0.082]), at([0, -0.018, 0.1]), 0.011 * size, 0.017 * size),
    );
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

/** One limb: a tapering upper part, a tapering lower part, and a hand or a foot, melted together. */
const limbSolid = ([root, joint, end]: Limb, radii: Vec3, isLeg: boolean, handSize = 1): Solid => {
    const [upper, middle, lower] = radii;
    const parts = [roundCone(root, joint, upper, middle), roundCone(joint, end, middle * 0.98, lower)];
    const along = unit(minus(end, joint));
    if (isLeg) {
        const sideways = cross(along, [1, 0, 0]);
        const toes = sideways[1] < -0.5 ? along : unit([sideways[0], Math.max(sideways[1], 0), sideways[2]]);
        const heel: Vec3 = [end[0], end[1] - 0.035, end[2] - 0.02];
        parts.push(roundCone(heel, plus(heel, times(toes, 0.17)), 0.036, 0.03));
        // The swell of the calf, behind the shin.
        parts.push(ellipsoid(plus(lerp3(joint, end, 0.3), [0, 0, -0.012]), [middle * 0.95, 0.11, middle], along));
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
const figureSolid = (pose: FigurePose, style: FigureStyle, build: FigureBuild = 'average'): Solid => {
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
    let arms: Limb[] = [...body.arms];
    if (style === 'manyArmed')
        arms = body.arms.flatMap((arm, side) => {
            const outward = side === 0 ? -1 : 1;
            return [arm, swung(arm, outward * 0.55, 0.15), swung(arm, outward * 1.1, 0.3)];
        });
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
    let solid = smoothUnion(0.04, torso, ...neckAndHead, ...limbs);
    if (style === 'hollow') {
        // Bored through, front to back, as a carver opens a figure to the air.
        const middle = lerp3(body.pelvis, body.neck, 0.48);
        solid = subtract(solid, capsule(plus(middle, [0, 0, -0.4]), plus(middle, [0, 0, 0.4]), 0.075), 0.04);
        const face = body.head;
        solid = subtract(solid, capsule(plus(face, [0, 0, -0.3]), plus(face, [0, 0, 0.3]), 0.032), 0.02);
        for (const [hip, knee] of body.legs)
            solid = subtract(solid, torus(lerp3(hip, knee, 0.5), 0.06, 0.028, [1, 0, 0]), 0.015);
    }
    if (style === 'melting') {
        const lowest = Math.min(...body.legs.map(([, , ankle]) => ankle[1]));
        const pool = ellipsoid([0, lowest - 0.02, 0.05], [0.55, 0.07, 0.5]);
        const drips = arms.map(([, , wrist]) => roundCone(wrist, plus(wrist, [0, -0.32, 0.02]), 0.03, 0.012));
        solid = smoothUnion(0.18, solid, pool);
        solid = smoothUnion(0.05, solid, ...drips);
        // The lower it is, the more it slumps and runs.
        solid = displace(
            solid,
            (x, y, z) => Math.max(0, 0.9 - y) * 0.035 * (valueNoise(x * 9, y * 4, z * 9) + 0.6),
            0.06,
        );
    }
    if (style === 'tormented') solid = tormentedSolid(solid, body, arms);
    return solid;
};

/** Cube sizes figures are meshed with, by how big they stand: life size, crowds, giants. */
const figureCells = [0.036, 0.025, 0.02, 0.017];

/** The cube size a tormented figure needs, for its ribs, claws and open mouth to show. */
const tormentedCell = 0.028;

/**
 * How a crowd's many figures are meshed, which they can only afford coarse: a `loose` crowd a little finer
 * than a `packed` one shoulder to shoulder.
 */
export type FigureCrowd = 'loose' | 'packed';

const crowdCells: Record<FigureCrowd, number> = { loose: 0.046, packed: 0.058 };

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
    const scale = mesh.frameScale;
    const sized = figureCells[scale > 3.5 ? 3 : scale > 2.2 ? 2 : scale > 1.3 ? 1 : 0];
    const cell = crowd ? crowdCells[crowd] : style === 'tormented' ? tormentedCell : sized;
    const named = build === 'average' ? `figure:${pose}:${style}` : `figure:${pose}:${style}:${build}`;
    const name = crowd ? `${named}:${crowd}` : named;
    drawDecayed(mesh, material, name, cell, () => figureSolid(pose, style, build), decay);
};

/**
 * As much of a tormented figure in `pose` as strains out of a wall it is sunk in: from the hips up and the
 * front of it, the rest left in the rock. It faces +z, with its back a little behind its origin.
 */
export const drawSunkFigure = (mesh: MeshBatcher, pose: FigurePose, material: MaterialKey): void =>
    mesh.sculpture(material, `figure:${pose}:tormented:sunk`, tormentedCell, () =>
        intersect(figureSolid(pose, 'tormented', 'slight'), roundBox([0, 1.6, 0.6], [1.2, 0.85, 0.75])),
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

export type FigureHat = 'brim' | 'cap' | 'tall';
export type FigureGarment = 'skirt' | 'coat' | 'apron';
export type FigureHeld =
    'bag' | 'suitcase' | 'umbrella' | 'cane' | 'bucket' | 'book' | 'bundle' | 'bowl' | 'lantern' | 'flower';

/** What a cast person wears and carries, cast in the same plaster as the body. */
export type FigureOutfit = {
    hat?: FigureHat;
    garment?: FigureGarment;
    scarf?: boolean;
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

/** Draws `outfit` on a figure in `pose`, in its frame. */
export const drawOutfit = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose, outfit: FigureOutfit): void => {
    const body = skeletons[pose];
    const crown = unit(body.crown);
    const [hx, hy, hz] = body.head;
    const along = (distance: number): Vec3 => [
        hx + crown[0] * distance,
        hy + crown[1] * distance,
        hz + crown[2] * distance,
    ];
    if (outfit.hat === 'brim') {
        mesh.tube(material, along(0.06), along(0.08), 0.2, 12, true);
        mesh.tube(material, along(0.06), along(0.17), 0.105, 10, true);
    } else if (outfit.hat === 'cap') {
        mesh.ellipsoid(material, along(0.06), [0.118, 0.075, 0.128], crown, 0, 10);
        mesh.box(material, [hx - 0.07, hy + 0.05, hz + 0.1], [hx + 0.07, hy + 0.065, hz + 0.19]);
    } else if (outfit.hat === 'tall') {
        mesh.tube(material, along(0.06), along(0.075), 0.15, 10, true);
        mesh.tube(material, along(0.06), along(0.3), 0.098, 10, true);
    }
    if (outfit.scarf) {
        mesh.torus(material, [0, body.neck[1] - 0.005, body.neck[2]], 0.082, 0.032, { axis: 'y' });
        if (onFeet.has(pose))
            mesh.box(material, [0.02, body.neck[1] - 0.45, 0.085], [0.09, body.neck[1] - 0.02, 0.115]);
    }
    if (outfit.garment === 'skirt') {
        const flare = pose === 'walking' ? 0.36 : 0.3;
        mesh.taperedTube(material, [0, 0.3, 0.02], [0, 1.02, 0], [flare, 0.17], 12);
    } else if (outfit.garment === 'coat') {
        mesh.taperedTube(material, [0, 0.42, 0.01], [0, 1.44, 0], [0.28, 0.185], 12);
        mesh.box(material, [-0.012, 0.5, 0.2], [0.012, 1.3, 0.26], ['top', 'bottom']);
    } else if (outfit.garment === 'apron') {
        mesh.box(material, [-0.15, 0.5, 0.1], [0.15, 1.14, 0.125]);
    }
    if (!outfit.held) return;

    const [, , wrist] = body.arms[outfit.hand ?? 1];
    const [x, y, z] = [wrist[0], wrist[1] - 0.06, wrist[2] + 0.02];
    switch (outfit.held) {
        case 'bag':
            mesh.box(material, [x - 0.1, y - 0.36, z - 0.06], [x + 0.1, y - 0.1, z + 0.06]);
            mesh.tube(material, [x, y, z], [x - 0.05, y - 0.1, z], 0.01, 4);
            mesh.tube(material, [x, y, z], [x + 0.05, y - 0.1, z], 0.01, 4);
            break;
        case 'suitcase':
            mesh.roundedBox(material, [x - 0.04, y - 0.5, z - 0.22], [x + 0.06, y - 0.08, z + 0.22], 0.02, 1);
            mesh.tube(material, [x, y, z - 0.07], [x, y - 0.08, z - 0.07], 0.01, 4);
            mesh.tube(material, [x, y, z + 0.07], [x, y - 0.08, z + 0.07], 0.01, 4);
            break;
        case 'umbrella':
            mesh.tube(material, [x, y + 0.08, z], [x + 0.03, 0, z + 0.1], 0.011, 5, true);
            mesh.taperedTube(material, [x + 0.04, 0.12, z + 0.1], [x + 0.01, 0.62, z + 0.05], [0.015, 0.05], 6);
            break;
        case 'cane':
            mesh.tube(material, [x, y + 0.1, z], [x + 0.02, 0, z + 0.14], 0.012, 5, true);
            mesh.tube(material, [x - 0.04, y + 0.1, z], [x + 0.02, y + 0.1, z], 0.014, 5, true);
            break;
        case 'bucket':
            mesh.cylinder(material, [x, z], 0.085, [y - 0.38, y - 0.14], { segments: 8, topRadius: 0.11 });
            mesh.tube(material, [x, y - 0.14, z - 0.1], [x, y, z], 0.008, 4);
            mesh.tube(material, [x, y - 0.14, z + 0.1], [x, y, z], 0.008, 4);
            break;
        case 'book':
            mesh.orientedBox(material, [x, y + 0.02, z + 0.04], [0.05, 0.2, 0.15], [0, 0, 0], 0.006);
            break;
        case 'bundle':
            mesh.ellipsoid(material, [x, y + 0.03, z + 0.08], [0.13, 0.09, 0.15], [0, 1, 0], 0, 8);
            break;
        case 'bowl':
            mesh.cylinder(material, [x, z + 0.06], 0.06, [y - 0.04, y + 0.06], { segments: 8, topRadius: 0.13 });
            break;
        case 'lantern':
            mesh.box(material, [x - 0.05, y - 0.14, z - 0.05], [x + 0.05, y + 0.02, z + 0.05]);
            mesh.tube(material, [x, y + 0.02, z], [x, y + 0.1, z], 0.008, 4);
            break;
        case 'flower':
            mesh.tube(material, [x, y - 0.1, z], [x, y + 0.18, z + 0.04], 0.008, 4);
            mesh.ellipsoid(material, [x, y + 0.2, z + 0.04], [0.05, 0.035, 0.05], [0, 1, 0], 0, 7);
            break;
    }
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
            return fall * fall * 0.045 * Math.sin(angle * folds + valueNoise(x * 3, y * 2, z * 3) * 1.2);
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
            () => mesh.sculpture(cloth, `veiled:${pose}:${folds}`, 0.058, () => veiledSolid(pose, folds)),
            0,
        );
        context.addCircleCollider([0, 0], 0.34);
    });
