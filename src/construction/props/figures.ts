import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayKinds, drawDecayed } from '../sculpt/degenerate';
import {
    capsule,
    displace,
    ellipsoid,
    roundBox,
    roundCone,
    type Solid,
    smoothUnion,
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
    | 'huddled';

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
};

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const times = (a: Vec3, factor: number): Vec3 => [a[0] * factor, a[1] * factor, a[2] * factor];

const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

const unit = (v: Vec3): Vec3 => {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * How a sculptor saw the figure. `classical` is a body as it is; the rest are a dream of one: drawn out
 * thin and tall, bored through with holes, melting into a pool, with arms fanned out like a goddess's, or
 * a smooth egg where the head should be.
 */
export type FigureStyle = 'classical' | 'elongated' | 'hollow' | 'melting' | 'manyArmed' | 'eggHead';

/** How much taller than life each style stands. */
const styleStretch: Record<FigureStyle, number> = {
    classical: 1,
    elongated: 1.32,
    hollow: 1,
    melting: 1,
    manyArmed: 1,
    eggHead: 1.06,
};

/** How tall a figure in `pose` stands in `style`, for fitting under a ceiling. */
export const figureHeightOf = (pose: FigurePose, style: FigureStyle = 'classical'): number =>
    figureHeight[pose] * styleStretch[style];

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

/** One limb: a tapering upper part, a tapering lower part, and a hand or a foot, melted together. */
const limbSolid = ([root, joint, end]: Limb, radii: Vec3, isLeg: boolean): Solid => {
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
        parts.push(ellipsoid(plus(end, times(along, 0.07)), [0.036, 0.085, 0.05], along));
    }
    return smoothUnion(0.035, ...parts);
};

/**
 * The body of a figure in `pose` and `style`, life size, as a distance field: torso, neck and head, arms
 * and legs melted into one surface the way a carving is all one stone.
 */
const figureSolid = (pose: FigurePose, style: FigureStyle): Solid => {
    const stretch = styleStretch[style];
    const body = stretched(skeletons[pose], stretch);
    const thin = style === 'elongated' ? 0.74 : 1;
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
        ...arms.map((arm) => limbSolid(arm, [0.058 * thin, 0.046 * thin, 0.034 * thin], false)),
        ...body.legs.map((leg) => limbSolid(leg, [0.096 * thin, 0.062 * thin, 0.04 * thin], true)),
    ];
    let solid = smoothUnion(0.04, torso, roundCone(body.neck, chin, 0.062 * thin, 0.052 * headSize), head, ...limbs);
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
    return solid;
};

/** Cube sizes figures are meshed with, by how big they stand: life size, crowds, giants. */
const figureCells = [0.036, 0.025, 0.02, 0.017];

/** The body of a figure in `pose`, without colliders. A big frame gets a finer mesh, to stay smooth up close. */
export const drawFigure = (
    mesh: MeshBatcher,
    pose: FigurePose,
    material: MaterialKey,
    style: FigureStyle = 'classical',
    decay?: Decay,
): void => {
    const scale = mesh.frameScale;
    const cell = figureCells[scale > 3.5 ? 3 : scale > 2.2 ? 2 : scale > 1.3 ? 1 : 0];
    drawDecayed(mesh, material, `figure:${pose}:${style}`, cell, () => figureSolid(pose, style), decay);
};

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

/** A statue of a person in `pose`, life size unless its placement scales it, with colliders round its feet. */
export const addFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { pose: FigurePose; material: MaterialKey; style?: FigureStyle; decay?: Decay },
): void =>
    context.withFrame(placement, () => {
        drawFigure(context.mesh, options.pose, options.material, options.style, options.decay);
        for (const [x, z, radius] of footprints[options.pose]) context.addCircleCollider([x, z], radius);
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
        const pose = random.pick(['standing', 'mourning', 'coveringEyes'] as const);
        const folds = random.pick([5, 7, 9]);
        mesh.sculpture(material, `veiled:${pose}:${folds}`, 0.058, () => veiledSolid(pose, folds));
        context.addCircleCollider([0, 0], 0.34);
    });
