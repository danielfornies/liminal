import { Euler, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { lerp3, minus, plus, times, unit } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import type { BeastEye } from './beastPieces';
import { bar } from './dreamer/frames';
import { meshStones, type Part, type Plane, type Stone, slipped, stoneOf } from './dreamer/stone';

/**
 * Beasts cut from the same hard stones as the statue of the dreamer (`dreamer/stone.ts`): wolves all blades and
 * wedges, hackles up, slabs of them slipped out of true, and the stag they brought down. They stand on the ground
 * itself, caught in the middle of what they were doing.
 */

/** What a cut wolf is caught doing: creeping up, baring its teeth, coming at you, howling, or only looking. */
export const cutWolfPoses = ['stalking', 'snarling', 'lunging', 'howling', 'watching'] as const;
export type CutWolfPose = (typeof cutWolfPoses)[number];

/** How far apart a wolf has come: its slabs drawn out a little, or so far that daylight shows between them. */
export type CutWolfSlip = 0 | 1 | 2;

/** How many metres each draws them. */
const slipReach: Record<CutWolfSlip, number> = { 0: 0, 1: 0.065, 2: 0.15 };

export type HeadTurn = { at: Vec3; pitch: number; yaw: number };

/** Where the bones of a beast lie, at life size: +z ahead, its feet on the ground. */
export type Frame = {
    hips: Vec3;
    withers: Vec3;
    head: HeadTurn;
    /** How wide its jaws are open, in radians. */
    gape: number;
    /** Its feet: left and right in front, left and right behind. */
    feet: readonly [Vec3, Vec3, Vec3, Vec3];
    tail: readonly [Vec3, Vec3];
};

export const wolfFrames: Record<CutWolfPose, Frame> = {
    stalking: {
        hips: [0, 0.7, -0.5],
        withers: [0, 0.74, 0.3],
        head: { at: [0, 0.56, 0.86], pitch: 0.12, yaw: 0 },
        gape: 0.1,
        feet: [
            [0.12, 0, 0.72],
            [-0.12, 0, 0.12],
            [0.12, 0, -0.86],
            [-0.12, 0, -0.3],
        ],
        tail: [
            [0, 0.5, -0.92],
            [0, 0.33, -1.2],
        ],
    },
    snarling: {
        hips: [0, 0.76, -0.52],
        withers: [0, 0.72, 0.28],
        head: { at: [0, 0.68, 0.8], pitch: 0.2, yaw: 0.12 },
        gape: 0.46,
        feet: [
            [0.2, 0, 0.5],
            [-0.2, 0, 0.42],
            [0.16, 0, -0.72],
            [-0.16, 0, -0.6],
        ],
        tail: [
            [0, 0.86, -0.92],
            [0.05, 0.9, -1.24],
        ],
    },
    lunging: {
        hips: [0, 0.66, -0.62],
        withers: [0, 0.98, 0.14],
        head: { at: [0, 1.12, 0.68], pitch: 0.05, yaw: 0 },
        gape: 0.62,
        feet: [
            [0.17, 0.62, 0.86],
            [-0.17, 0.44, 0.74],
            [0.14, 0, -0.96],
            [-0.14, 0, -0.74],
        ],
        tail: [
            [0, 0.6, -1.04],
            [0, 0.7, -1.36],
        ],
    },
    howling: {
        hips: [0, 0.74, -0.5],
        withers: [0, 0.82, 0.26],
        head: { at: [0, 1.22, 0.52], pitch: -0.95, yaw: 0 },
        gape: 0.36,
        feet: [
            [0.13, 0, 0.36],
            [-0.13, 0, 0.3],
            [0.14, 0, -0.62],
            [-0.14, 0, -0.76],
        ],
        tail: [
            [0, 0.52, -0.84],
            [0, 0.26, -0.96],
        ],
    },
    watching: {
        hips: [0, 0.76, -0.5],
        withers: [0, 0.82, 0.28],
        head: { at: [0, 0.84, 0.78], pitch: 0.22, yaw: 0 },
        gape: 0,
        feet: [
            [0.13, 0, 0.36],
            [-0.13, 0, 0.42],
            [0.14, 0, -0.56],
            [-0.14, 0, -0.7],
        ],
        tail: [
            [0, 0.54, -0.86],
            [0, 0.28, -1],
        ],
    },
};

type AtHead = (x: number, y: number, z: number) => Vec3;

const headOf = ({ at, pitch, yaw }: HeadTurn): AtHead => {
    const euler = new Euler(pitch, yaw, 0, 'YXZ');
    return (x, y, z) => {
        const point = new Vector3(x, y, z).applyEuler(euler);
        return plus(at, [point.x, point.y, point.z]);
    };
};

/** The points of a block between rings, each a height, half a width at its top and bottom, and how far ahead. */
const wedge = (part: Part, at: AtHead, rings: readonly (readonly [number, number, number, number, number])[]): Stone =>
    stoneOf(
        part,
        rings.flatMap(([low, high, wideLow, wideHigh, z]) => [
            at(-wideLow, low, z),
            at(wideLow, low, z),
            at(-wideHigh, high, z),
            at(wideHigh, high, z),
        ]),
    );

/** A blade: a flat stone from a base of three corners to a point. */
const blade = (part: Part, base: readonly [Vec3, Vec3, Vec3], tip: Vec3): Stone => stoneOf(part, [...base, tip]);

const sides = [-1, 1] as const;

/** Where the lower jaw hangs from, in the head's own frame: under the ears. */
export const jawHinge: Vec3 = [0, -0.035, -0.02];

/** A wolf's head: its stones and teeth, those of them in its lower `jaw`, and where its eyes are. */
type WolfHead = { stones: Stone[]; teeth: Stone[]; jaw: ReadonlySet<Stone>; eyes: [BeastEye, BeastEye] };

/** Where the eye on a wolf's right is in the head's own frame, under the brow, and the way it looks: ahead, a little out and up. */
const eyeSet = { at: [0.05, 0.036, 0.097] as Vec3, facing: [0.5, 0.16, 1] as Vec3 };

/** `vector` as it is on one `side` of the head or the other. */
const scaled = ([x, y, z]: Vec3, side: -1 | 1): Vec3 => [x * side, y, z];

/** A wolf's head: a long wedge under two brows that meet in a scowl, ears like blades, jaws of splinters. */
export const wolfHead = (head: HeadTurn, gape: number): WolfHead => {
    const at = headOf(head);
    const [sine, cosine] = [Math.sin(gape), Math.cos(gape)];
    const [, hingeY, hingeZ] = jawHinge;
    const jaw: AtHead = (x, y, z) => {
        const [down, ahead] = [y - hingeY, z - hingeZ];
        return at(x, hingeY + down * cosine - ahead * sine, hingeZ + ahead * cosine + down * sine);
    };
    const inJaw = new Set<Stone>();
    const ofJaw = (stone: Stone): Stone => {
        inJaw.add(stone);
        return stone;
    };
    const stones = [
        wedge('head', at, [
            [-0.05, 0.06, 0.045, 0.034, -0.13],
            [-0.045, 0.09, 0.082, 0.05, -0.03],
            [-0.02, 0.058, 0.05, 0.03, 0.09],
        ]),
        wedge('head', at, [
            [-0.026, 0.052, 0.05, 0.022, 0.05],
            [-0.03, 0.03, 0.03, 0.017, 0.2],
            [-0.026, 0.018, 0.02, 0.013, 0.265],
        ]),
        ofJaw(
            wedge('head', jaw, [
                [-0.07, -0.036, 0.03, 0.045, 0],
                [-0.062, -0.04, 0.012, 0.024, 0.22],
            ]),
        ),
        // The nose, a block set on the end.
        wedge('head', at, [
            [-0.004, 0.028, 0.012, 0.018, 0.255],
            [0.002, 0.024, 0.009, 0.014, 0.285],
        ]),
        ...sides.flatMap((side) => [
            // A brow slanting down to the middle, the eye in the dark under it.
            stoneOf('head', [
                at(side * 0.088, 0.088, -0.02),
                at(side * 0.092, 0.062, -0.01),
                at(side * 0.05, 0.098, -0.01),
                at(side * 0.01, 0.052, 0.115),
                at(side * 0.018, 0.034, 0.112),
                at(side * 0.052, 0.05, 0.085),
            ]),
            blade(
                'head',
                [at(side * 0.026, 0.07, -0.06), at(side * 0.084, 0.05, -0.05), at(side * 0.055, 0.06, -0.105)],
                at(side * 0.088, 0.235, -0.13),
            ),
            // The ruff, in shards swept back from the cheeks.
            blade(
                'head',
                [at(side * 0.06, 0.05, -0.04), at(side * 0.07, -0.05, 0.01), at(side * 0.03, -0.03, -0.1)],
                at(side * 0.165, -0.02, -0.2),
            ),
            blade(
                'head',
                [at(side * 0.05, -0.02, 0), at(side * 0.045, -0.075, 0.02), at(side * 0.01, -0.05, -0.08)],
                at(side * 0.1, -0.15, -0.15),
            ),
        ]),
    ];
    const spike = (from: AtHead, side: number, z: number, x: number, y: number, long: number, wide: number): Stone =>
        stoneOf('head', [
            from(side * (x - wide * 0.5), y, z - wide),
            from(side * (x + wide * 0.4), y, z - wide),
            from(side * x, y, z + wide),
            from(side * (x + 0.002), y + long, z + wide * 0.4),
        ]);
    const teeth =
        gape < 0.05
            ? []
            : sides.flatMap((side) => [
                  spike(at, side, 0.236, 0.018, -0.022, -0.062, 0.011),
                  ofJaw(spike(jaw, side, 0.205, 0.015, -0.046, 0.05, 0.009)),
                  ...[0.19, 0.15, 0.11].flatMap((z, index) => [
                      spike(at, side, z, 0.026 + index * 0.006, -0.024, -0.026, 0.012),
                      ofJaw(spike(jaw, side, z - 0.02, 0.022 + index * 0.006, -0.044, 0.022, 0.011)),
                  ]),
              ]);
    const eye = (side: -1 | 1): BeastEye => {
        const [middle, facing] = [scaled(eyeSet.at, side), unit(scaled(eyeSet.facing, side))];
        return { at: at(...middle), facing: minus(at(...plus(middle, facing)), at(...middle)) };
    };
    return { stones, teeth, jaw: inJaw, eyes: [eye(-1), eye(1)] };
};

/** The two joints a dog's leg bends at between `root` and `foot`, and where it meets the paw. */
export const legJoints = (root: Vec3, foot: Vec3, isHind: boolean): { upper: Vec3; lower: Vec3; lift: Vec3 } => {
    const lift = plus(foot, [0, 0.055, 0]);
    const reach = root[1] - foot[1];
    const [upper, lower] = isHind
        ? [plus(lerp3(root, lift, 0.4), [0, 0, reach * 0.2]), plus(lerp3(root, lift, 0.68), [0, 0, -reach * 0.17])]
        : [plus(lerp3(root, lift, 0.36), [0, 0, -reach * 0.1]), plus(lerp3(root, lift, 0.76), [0, 0, reach * 0.035])];
    return { upper, lower, lift };
};

/** One leg from `root` down to `foot`: the bar of each of its three bones in turn, then a paw of claws or a hoof. */
export const legStones = (root: Vec3, foot: Vec3, isHind: boolean, thick = 1, hoofed = false): Stone[] => {
    const { upper, lower, lift } = legJoints(root, foot, isHind);
    const [x, y, z] = foot;
    const hoof = (): Stone[] =>
        [-1, 1].map((toe) =>
            stoneOf('legs', [
                [x + toe * 0.004, y, z - 0.03],
                [x + toe * 0.046, y, z - 0.03],
                [x + toe * 0.006, y, z + 0.075],
                [x + toe * 0.034, y, z + 0.06],
                [x + toe * 0.004, y + 0.085, z - 0.025],
                [x + toe * 0.03, y + 0.085, z - 0.025],
                [x + toe * 0.006, y + 0.07, z + 0.025],
            ]),
        );
    const paw = (): Stone[] => [
        stoneOf('legs', [
            [x - 0.042 * thick, y, z - 0.04],
            [x + 0.042 * thick, y, z - 0.04],
            [x - 0.05 * thick, y, z + 0.06],
            [x + 0.05 * thick, y, z + 0.06],
            [x - 0.024, y + 0.07, z - 0.03],
            [x + 0.024, y + 0.07, z - 0.03],
            [x, y + 0.045, z + 0.06],
        ]),
        ...[-0.033, 0, 0.033].map((claw) =>
            blade(
                'legs',
                [
                    [x + claw - 0.011, y + 0.004, z + 0.05],
                    [x + claw + 0.011, y + 0.004, z + 0.05],
                    [x + claw, y + 0.034, z + 0.05],
                ],
                [x + claw * 1.2, y - 0.004, z + 0.112],
            ),
        ),
    ];
    return [
        bar(
            'legs',
            { at: root, wide: (isHind ? 0.075 : 0.06) * thick, deep: (isHind ? 0.15 : 0.11) * thick },
            { at: upper, wide: 0.04 * thick, deep: 0.062 * thick, turn: 0.3 },
            5,
        ),
        bar(
            'legs',
            { at: upper, wide: 0.045 * thick, deep: 0.066 * thick },
            { at: lower, wide: 0.026 * thick, deep: 0.034 * thick, turn: 0.5 },
            4,
        ),
        bar(
            'legs',
            { at: plus(lower, [0, 0.02, 0]), wide: 0.03 * thick, deep: 0.036 * thick },
            { at: lift, wide: 0.026 * thick, deep: 0.03 * thick },
            4,
        ),
        ...(hoofed ? hoof() : paw()),
    ];
};

/**
 * The body of a wolf without its legs: a chest like a ship's bow, a waist drawn in, shoulder `blades` over the spine
 * and hackles in shards.
 */
export const wolfBody = ({ hips, withers, head, tail }: Frame): { stones: Stone[]; blades: Stone[] } => {
    const along = (t: number, x: number, y: number, z = 0): Vec3 => plus(lerp3(hips, withers, t), [x, y, z]);
    const ring = (t: number, top: number, wide: number, bottom: number, z = 0): Vec3[] => [
        along(t, -0.035, top, z),
        along(t, 0.035, top, z),
        along(t, -wide, top * 0.2, z),
        along(t, wide, top * 0.2, z),
        along(t, -0.03, -bottom, z),
        along(t, 0.03, -bottom, z),
    ];
    const throat = plus(headOf(head)(0, -0.02, -0.08), [0, 0, 0]);
    const shaft = (t: number): Vec3 => lerp3(plus(withers, [0, -0.02, 0.04]), throat, t);
    const blades = sides.map((side) =>
        stoneOf('trunk', [
            plus(withers, [side * 0.05, 0.17, -0.06]),
            plus(withers, [side * 0.09, 0.12, 0.04]),
            plus(withers, [side * 0.165, -0.12, 0.13]),
            plus(withers, [side * 0.15, -0.16, -0.06]),
            plus(withers, [side * 0.09, 0.06, -0.15]),
            plus(withers, [side * 0.06, -0.1, 0]),
        ]),
    );
    const stones = [
        stoneOf('trunk', [
            ...ring(1.14, 0.03, 0.12, 0.2),
            ...ring(0.96, 0.1, 0.165, 0.32),
            ...ring(0.62, 0.05, 0.14, 0.27),
        ]),
        stoneOf('trunk', [...ring(0.68, 0.055, 0.125, 0.2), ...ring(0.2, 0.05, 0.095, 0.1)]),
        stoneOf('trunk', [...ring(0.32, 0.06, 0.1, 0.12), ...ring(0, 0.09, 0.15, 0.16), ...ring(-0.16, 0, 0.07, 0.12)]),
        // The neck in plates, each lapping the next.
        ...[0, 0.32, 0.62].map((t) =>
            bar(
                'trunk',
                { at: shaft(t), wide: lerp(0.15, 0.1, t), deep: lerp(0.2, 0.125, t), turn: t * 0.9 },
                { at: shaft(t + 0.44), wide: lerp(0.11, 0.07, t), deep: lerp(0.145, 0.085, t), turn: t * 0.9 + 0.35 },
                5,
                [0, 1, 0],
            ),
        ),
        ...blades,
        // Hackles, tallest over the shoulders.
        ...Array.from({ length: 9 }, (_, index) => {
            const t = 1.16 - index * 0.145;
            const root = t > 1 ? shaft((t - 1) * 3.4) : along(t, 0, 0.05);
            const tall = 0.17 - Math.abs(index - 2) * 0.014;
            return blade(
                'trunk',
                [
                    plus(root, [-0.04, 0, 0.05]),
                    plus(root, [0.04, 0, 0.05]),
                    plus(root, [index % 2 ? 0.02 : -0.02, 0, -0.07]),
                ],
                plus(root, [index % 2 ? 0.035 : -0.035, tall, -0.13]),
            );
        }),
        bar(
            'trunk',
            { at: plus(hips, [0, 0, -0.1]), wide: 0.045, deep: 0.05 },
            { at: tail[0], wide: 0.06, deep: 0.075 },
            4,
        ),
        stoneOf('trunk', [
            ...[-0.06, 0.06].flatMap((x): Vec3[] => [
                plus(tail[0], [x, 0.03, 0.03]),
                plus(tail[0], [x * 0.6, -0.07, 0.02]),
            ]),
            tail[1],
        ]),
    ];
    return { stones, blades };
};

/** Where the legs of a wolf hang from its body, in the order of its `feet`. */
export const wolfHaunches = ({ hips, withers }: Pick<Frame, 'hips' | 'withers'>): readonly [Vec3, Vec3, Vec3, Vec3] => [
    plus(withers, [0.11, -0.1, 0.02]),
    plus(withers, [-0.11, -0.1, 0.02]),
    plus(hips, [0.1, -0.04, 0]),
    plus(hips, [-0.1, -0.04, 0]),
];

/** A wolf from the neck back, legs and all. */
const wolfTrunk = (frame: Frame): Stone[] => [
    ...wolfBody(frame).stones,
    ...wolfHaunches(frame).flatMap((root, leg) => legStones(root, frame.feet[leg], leg > 1)),
];

/** The cuts through a wolf that has come `slip` apart: slabs of its body drawn out sideways, its head split down the face. */
export const cutApart = (stones: readonly Stone[], { hips, withers, head }: Frame, slip: CutWolfSlip): Stone[] => {
    const far = slipReach[slip];
    if (!far) return [...stones];

    const plane = (at: Vec3, facing: Vec3): Plane => {
        const length = Math.hypot(...facing);
        const unit = times(facing, 1 / length);
        return { facing: unit, reach: unit[0] * at[0] + unit[1] * at[1] + unit[2] * at[2] };
    };
    const chest = plane(lerp3(hips, withers, 0.74), [0, 0.25, 1]);
    const waist = plane(lerp3(hips, withers, 0.3), [0, -0.2, 1]);
    const face = plane(head.at, [1, 0.25, 0.12]);
    return [
        { parts: ['trunk'] as const, from: waist, to: chest, by: [far, far * 0.35, 0] as Vec3 },
        { parts: ['head'] as const, from: face, by: [0, far * 0.42, far * -0.5] as Vec3 },
    ].reduce(slipped, [...stones]);
};

/** How high the ground lies under each paw of a wolf, in the order of its `feet`, in metres from what it stands on. */
export type UnderPaws = readonly [number, number, number, number];

/** How a wolf is cut, and from what, and the ground it stands on where that is not level. */
export type CutWolf = { pose: CutWolfPose; slip?: CutWolfSlip; material?: MaterialKey; ground?: UnderPaws };

/** `frame` as the wolf stands on `ground`: each paw on what lies under it, and its body along the slope from its hind ones to its fore ones. */
export const standingOn = (frame: Frame, ground: UnderPaws): Frame => {
    const { hips, withers, head, feet, tail } = frame;
    const [fore, hind] = [0, 2].map((leg) => ({
        height: (ground[leg] + ground[leg + 1]) / 2,
        ahead: (feet[leg][2] + feet[leg + 1][2]) / 2,
    }));
    const slope = (fore.height - hind.height) / (fore.ahead - hind.ahead);
    const lifted = ([x, y, z]: Vec3): Vec3 => [x, y + hind.height + slope * (z - hind.ahead), z];
    return {
        ...frame,
        hips: lifted(hips),
        withers: lifted(withers),
        head: { ...head, at: lifted(head.at) },
        feet: feet.map((foot, leg) => plus(foot, [0, ground[leg], 0])) as [Vec3, Vec3, Vec3, Vec3],
        tail: [lifted(tail[0]), lifted(tail[1])],
    };
};

/** Where both eyes of a cut wolf in `frame` are once it is alive, come `slip` apart: the half of the face that has slid takes its eye with it. */
export const cutWolfEyes = ({ head, gape }: Frame, slip: CutWolfSlip): [BeastEye, BeastEye] => {
    const [still, slid] = wolfHead(head, gape).eyes;
    const far = slipReach[slip];
    return [still, { ...slid, at: plus(slid.at, [0, far * 0.42, far * -0.5]) }];
};

/** A cut wolf at life size, its feet at the origin, facing +z. Its eyes are dark: only one that is alive has them lit (`wolfEyes.ts`). */
export const drawCutWolf = (mesh: MeshBatcher, { pose, slip = 0, material = 'honedSlate', ground }: CutWolf): void => {
    const level = wolfFrames[pose];
    const name = `cutWolf:${pose}:${slip}`;
    const stonesOf = (frame: Frame) =>
        meshStones(cutApart([...wolfHead(frame.head, frame.gape).stones, ...wolfTrunk(frame)], frame, slip));
    const teethOf = (frame: Frame) => meshStones(cutApart(wolfHead(frame.head, frame.gape).teeth, frame, slip));
    const hasTeeth = level.gape >= 0.05;
    if (!ground?.some((height) => height)) {
        mesh.faceted(material, name, () => stonesOf(level));
        if (hasTeeth) mesh.faceted('bone', `${name}:teeth`, () => teethOf(level));
        return;
    }
    // Cut for this one place, it weighs what the wolf on level ground does.
    const frame = standingOn(level, ground);
    mesh.facetedOnce(material, stonesOf(frame), { name, make: () => stonesOf(level) });
    if (hasTeeth) mesh.facetedOnce('bone', teethOf(frame), { name: `${name}:teeth`, make: () => teethOf(level) });
};

/** How a cut stag lies or stands: brought down on its side, or stopped with its head up, having heard something. */
export type CutStagPose = 'fallen' | 'listening';

const stagHead = (head: HeadTurn, seed: number): Stone[] => {
    const at = headOf(head);
    const random = new SeededRandom(hash('cutStag', seed));
    return [
        wedge('head', at, [
            [-0.06, 0.07, 0.05, 0.036, -0.1],
            [-0.05, 0.085, 0.072, 0.045, 0],
            [-0.05, 0.03, 0.04, 0.026, 0.2],
            [-0.045, 0.012, 0.03, 0.018, 0.29],
        ]),
        ...sides.flatMap((side) => {
            const beam = [
                at(side * 0.04, 0.08, -0.03),
                at(side * 0.15, 0.3, -0.16),
                at(side * 0.34, 0.55, -0.18),
                at(side * 0.36, 0.86, -0.02),
            ];
            const tine = (from: Vec3, to: Vec3, wide: number): Stone =>
                bar('head', { at: from, wide, deep: wide * 1.2 }, { at: to, wide: wide * 0.22, deep: wide * 0.22 }, 4);
            return [
                ...[0, 1, 2].map((index) =>
                    bar(
                        'head',
                        { at: beam[index], wide: 0.04 - index * 0.008, deep: 0.05 - index * 0.009 },
                        { at: beam[index + 1], wide: 0.032 - index * 0.009, deep: 0.04 - index * 0.011, turn: 0.5 },
                        5,
                    ),
                ),
                tine(beam[1], at(side * 0.13, 0.42, 0.14), 0.03),
                tine(lerp3(beam[1], beam[2], 0.5), at(side * 0.42, 0.44, 0.1), 0.027),
                tine(beam[2], at(side * 0.56, 0.74 + random.range(-0.04, 0.06), -0.2), 0.026),
                tine(lerp3(beam[2], beam[3], 0.5), at(side * 0.5, 0.94, -0.12), 0.02),
                blade(
                    'head',
                    [at(side * 0.05, 0.06, -0.06), at(side * 0.07, 0.02, -0.03), at(side * 0.05, 0.02, -0.09)],
                    at(side * 0.2, 0.09, -0.12),
                ),
            ];
        }),
    ];
};

/** A stag at life size: `listening` it stands at the origin; `fallen` it lies on its side, its flank opened to the ribs. */
export const drawCutStag = (mesh: MeshBatcher, pose: CutStagPose, material: MaterialKey = 'honedSlate'): void => {
    const fallen = pose === 'fallen';
    const hips: Vec3 = [0, 1.05, -0.55];
    const withers: Vec3 = [0, 1.1, 0.45];
    const head: HeadTurn = fallen
        ? { at: [0, 1.32, 1.02], pitch: -0.75, yaw: 0 }
        : { at: [0, 1.62, 0.92], pitch: 0.25, yaw: 0.6 };
    const feet: [Vec3, Vec3, Vec3, Vec3] = fallen
        ? [
              [0.1, 0.12, 0.95],
              [-0.1, 0.05, 0.62],
              [0.1, 0.05, -1.05],
              [-0.1, 0.12, -0.72],
          ]
        : [
              [0.12, 0, 0.5],
              [-0.12, 0, 0.4],
              [0.12, 0, -0.62],
              [-0.12, 0, -0.76],
          ];
    const at = (t: number, x: number, y: number): Vec3 => plus(lerp3(hips, withers, t), [x, y, 0]);
    const ring = (t: number, top: number, wide: number, bottom: number): Vec3[] => [
        at(t, -0.04, top),
        at(t, 0.04, top),
        at(t, -wide, -0.03),
        at(t, wide, -0.03),
        at(t, -0.04, -bottom),
        at(t, 0.04, -bottom),
    ];
    const throat = headOf(head)(0, -0.02, -0.06);
    const neckFoot = plus(withers, [0, -0.02, 0.05]);
    const stones = (): Stone[] => [
        ...stagHead(head, 1),
        stoneOf('trunk', [
            ...ring(1.12, 0.03, 0.12, 0.2),
            ...ring(0.94, 0.13, 0.19, 0.34),
            ...ring(0.74, 0.1, 0.17, 0.33),
        ]),
        ...(fallen
            ? // What is left between them once the ribs show: the spine, and the hide it lies on.
              [
                  stoneOf('trunk', [
                      at(0.8, -0.05, 0.12),
                      at(0.8, 0.05, 0.02),
                      at(0.2, -0.05, 0.11),
                      at(0.2, 0.05, 0.02),
                      at(0.5, -0.12, -0.02),
                  ]),
                  stoneOf('trunk', [
                      at(0.8, -0.18, -0.05),
                      at(0.2, -0.16, -0.05),
                      at(0.8, -0.1, -0.33),
                      at(0.2, -0.08, -0.24),
                      at(0.5, -0.12, -0.1),
                  ]),
              ]
            : [stoneOf('trunk', [...ring(0.8, 0.09, 0.17, 0.32), ...ring(0.2, 0.08, 0.15, 0.2)])]),
        stoneOf('trunk', [
            ...ring(0.26, 0.08, 0.15, 0.22),
            ...ring(0, 0.12, 0.19, 0.22),
            ...ring(-0.18, 0, 0.09, 0.16),
        ]),
        ...[0, 0.38].map((t) =>
            bar(
                'trunk',
                { at: lerp3(neckFoot, throat, t), wide: lerp(0.13, 0.08, t), deep: lerp(0.2, 0.12, t), turn: t },
                { at: lerp3(neckFoot, throat, t + 0.62), wide: 0.065, deep: 0.09, turn: t + 0.4 },
                5,
                [0, 1, 0],
            ),
        ),
        ...legStones(plus(withers, [0.11, -0.14, 0.02]), feet[0], false, 0.8, true),
        ...legStones(plus(withers, [-0.11, -0.14, 0.02]), feet[1], false, 0.8, true),
        ...legStones(plus(hips, [0.11, -0.06, 0]), feet[2], true, 0.9, true),
        ...legStones(plus(hips, [-0.11, -0.06, 0]), feet[3], true, 0.9, true),
    ];
    const ribs = (): Stone[] =>
        Array.from({ length: 7 }, (_, index) => {
            const t = 0.27 + index * 0.078;
            const bones: Vec3[] = [at(t, 0.03, 0.06), at(t, 0.17, 0), at(t, 0.2, -0.13), at(t, 0.13, -0.27)];
            return bones.slice(1).map((to, step) => {
                const wide = 0.013 - step * 0.002;
                return bar(
                    'trunk',
                    { at: bones[step], wide, deep: wide * 1.5 },
                    { at: to, wide: wide * 0.85, deep: wide * 1.2 },
                    4,
                );
            });
        }).flat();
    if (!fallen) {
        mesh.faceted(material, 'cutStag:listening', () => meshStones(stones()));
        return;
    }
    // Tipped over onto its left flank, and let down a little into the ground.
    mesh.withFrame(
        { position: [1.05, 0], turns: 0, pose: { roll: Math.PI / 2 - 0.12 } },
        () => {
            mesh.faceted(material, 'cutStag:fallen', () => meshStones(stones()));
            mesh.faceted('bone', 'cutStag:ribs', () => meshStones(ribs()));
        },
        0.06,
    );
};
