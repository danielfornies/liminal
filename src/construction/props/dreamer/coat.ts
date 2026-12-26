import { cross, dot, minus, plus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import { shoulder, stud } from './clothes';
import { bar, slab, trunkFrame } from './frames';
import type { DreamerBody } from './poses';
import { movedStone, type Stone, stoneOf } from './stone';

/**
 * The statue's coat: long, plain and a size too big, open in front, cut in great planes. Over a body that stands it
 * falls to the knee. Over one that sits or crouches its fronts lie along the thighs.
 */

/** How far up the spine the coat's skirts start, under the blocks of its chest. */
const waist = 0.09;

/** The coat above the waist, as points of the trunk. */
const chest: readonly (readonly Vec3[])[] = [
    // Two unequal halves, each folding along a ridge off its middle.
    [
        [-0.05, 0.5, 0.03],
        [-0.14, 0.45, -0.02],
        [-0.17, 0.36, 0.07],
        [-0.075, 0.3, 0.158],
        [-0.19, 0.06, 0.11],
        [-0.085, 0.02, 0.15],
        [-0.21, 0.04, -0.06],
        [-0.05, 0.5, -0.08],
        [-0.1, 0.3, -0.17],
        [-0.12, 0.03, -0.13],
        [0.02, 0.3, -0.12],
        [0.02, 0.04, -0.1],
    ],
    [
        [0.05, 0.5, 0.03],
        [0.14, 0.45, -0.02],
        [0.17, 0.35, 0.08],
        [0.08, 0.33, 0.135],
        [0.2, 0.05, 0.1],
        [0.075, 0.02, 0.165],
        [0.205, 0.04, -0.08],
        [0.05, 0.5, -0.08],
        [0.06, 0.34, -0.185],
        [0.1, 0.03, -0.14],
        [-0.02, 0.3, -0.12],
        [-0.02, 0.04, -0.1],
    ],
    // The lapels, one longer than the other.
    [
        [-0.05, 0.47, 0.09],
        [-0.12, 0.428, 0.108],
        [-0.16, 0.375, 0.13],
        [-0.128, 0.33, 0.166],
        [-0.06, 0.18, 0.194],
        [-0.048, 0.2, 0.15],
        [-0.13, 0.385, 0.08],
    ],
    [
        [0.05, 0.47, 0.085],
        [0.112, 0.436, 0.096],
        [0.152, 0.395, 0.112],
        [0.126, 0.35, 0.154],
        [0.066, 0.25, 0.186],
        [0.055, 0.26, 0.135],
        [0.12, 0.4, 0.07],
    ],
    // A half belt across the small of the back.
    [
        [-0.105, 0.135, -0.135],
        [0.1, 0.125, -0.14],
        [-0.105, 0.09, -0.13],
        [0.1, 0.08, -0.135],
        [-0.1, 0.13, -0.172],
        [0.095, 0.12, -0.178],
        [-0.1, 0.092, -0.17],
        [0.095, 0.083, -0.176],
    ],
];

const chestStones = (body: DreamerBody): Stone[] => {
    const at = trunkFrame(body);
    const behind = minus(at(0, 0.1, -1), at(0, 0.1, 0));
    return [
        ...chest.map((points) =>
            stoneOf(
                'trunk',
                points.map((point) => at(...point)),
            ),
        ),
        ...[-0.078, 0.074].map((u) => stud('trunk', at(u, 0.108, -0.174), behind)),
        stud('trunk', at(0.098, 0.2, 0.156), minus(at(0.3, 0.2, 1), at(0, 0.2, 0))),
        stud('trunk', at(0.1, 0.1, 0.163), minus(at(0.3, 0.1, 1), at(0, 0.1, 0))),
    ];
};

/** A wide sleeve in two blocks that meet askew at the elbow, a fold caught in its crook and a deep cuff with a strap. */
const sleeveStones = ({
    side,
    bones: { root, joint, end },
    apart = [0, 0, 0],
}: DreamerBody['arms'][number]): Stone[] => {
    const front: Vec3 = [0.25 * side, 0, 1];
    const [down, along] = [unit(minus(joint, root)), unit(minus(end, joint))];
    const cuff = (back: number): Vec3 => plus(end, times(along, 0.012 - back));
    const out = unit(minus([side, 0.1, 0.35], times(along, dot([side, 0.1, 0.35], along))));
    return [
        bar(
            'arms',
            { at: plus(root, times(down, -0.015)), wide: 0.076, deep: 0.086, turn: 0.5 },
            { at: plus(joint, times(down, 0.03)), wide: 0.064, deep: 0.076, turn: 0.5 + side * 0.35 },
            5,
            front,
        ),
        bar(
            'arms',
            { at: plus(joint, times(down, -0.075)), wide: 0.058, deep: 0.074, turn: 0.1 },
            { at: plus(joint, times(along, 0.045)), wide: 0.07, deep: 0.088, turn: 0.1 - side * 0.4 },
            4,
            front,
        ),
        ...[
            bar(
                'forearm',
                { at: plus(joint, times(along, -0.03)), wide: 0.07, deep: 0.082, turn: 0.2 },
                { at: cuff(0), wide: 0.066, deep: 0.07, turn: 0.2 + side * 0.5 },
                4,
                front,
            ),
            bar(
                'forearm',
                { at: cuff(0.066), wide: 0.076, deep: 0.083, turn: 0.2 + side * 0.42 },
                { at: cuff(-0.003), wide: 0.074, deep: 0.079, turn: 0.2 + side * 0.5 },
                4,
                front,
            ),
            slab(
                'forearm',
                plus(cuff(0.034), times(out, 0.058)),
                cross(along, out),
                along,
                [0.07, 0.024, 0.02],
                side * 0.004,
            ),
        ].map((stone) => movedStone(stone, apart)),
    ];
};

/** A point of the hanging skirts: `u` across from the hips, at the height `y`, and `w` out in front. */
type SkirtPoint = (u: number, y: number, w: number) => Vec3;

/** Where the skirts hang, from `top` to `hem`, each side of them pushed out by a leg that strides, ahead or behind. */
type Hang = {
    top: number;
    hem: number;
    ahead: readonly [SkirtPoint, SkirtPoint];
    behind: readonly [SkirtPoint, SkirtPoint];
};

const hangOf = ({ hips, legs, coat: { hem, sweep = [0, 0] } }: DreamerBody): Hang => {
    const top = hips[1] + waist;
    const pushed = (index: 0 | 1, way: 1 | -1): SkirtPoint => {
        const push = way * Math.max(0, way * (legs[index].bones.joint[2] - hips[2]) - 0.05) * 0.95;
        return (u, y, w) => {
            const low = (top - y) / (top - hem);
            return [hips[0] + u + sweep[0] * low, y, hips[2] + w + (sweep[1] + push) * low];
        };
    };
    return { top, hem, ahead: [pushed(0, 1), pushed(1, 1)], behind: [pushed(0, -1), pushed(1, -1)] };
};

const frontFolds = ({ top, hem, ahead: [right, left] }: Hang): Vec3[][] => {
    const half = (top + hem) / 2;
    return [
        [
            right(-0.085, top, 0.15),
            right(-0.2, top, 0.1),
            right(-0.19, top, 0),
            right(-0.1, top, 0.07),
            right(-0.09, hem + 0.02, 0.2),
            right(-0.24, hem - 0.03, 0.155),
            right(-0.23, hem - 0.01, 0.02),
            right(-0.13, hem + 0.01, 0.11),
            right(-0.19, half, 0.165),
        ],
        [
            left(0.075, top, 0.16),
            left(0.2, top, 0.1),
            left(0.19, top, 0),
            left(0.09, top, 0.07),
            left(0.1, hem - 0.05, 0.215),
            left(0.215, hem, 0.17),
            left(0.225, hem + 0.02, 0.02),
            left(0.12, hem - 0.03, 0.12),
        ],
        // The sides, each turned a little against the front it runs on from.
        [
            right(-0.205, top, 0.075),
            right(-0.214, top, -0.07),
            right(-0.12, top, -0.02),
            right(-0.262, hem - 0.015, 0.125),
            right(-0.272, hem + 0.012, -0.06),
            right(-0.16, hem, 0),
        ],
        [
            left(0.206, top, 0.07),
            left(0.21, top, -0.085),
            left(0.12, top, -0.02),
            left(0.243, hem + 0.012, 0.14),
            left(0.283, hem + 0.03, -0.05),
            left(0.16, hem, 0),
        ],
    ];
};

/** The back, open in a vent below the half belt, one side of it lying over the other. */
const backFolds = ({ top, hem, behind: [rightBack, leftBack] }: Hang): Vec3[][] => [
    [
        rightBack(-0.212, top, -0.05),
        rightBack(-0.1, top, -0.145),
        rightBack(0.03, top, -0.12),
        rightBack(-0.05, top, -0.05),
        rightBack(-0.255, hem, -0.05),
        rightBack(-0.13, hem - 0.04, -0.23),
        rightBack(-0.004, hem - 0.01, -0.17),
        rightBack(-0.06, hem, -0.09),
    ],
    [
        leftBack(0.207, top, -0.07),
        leftBack(0.1, top, -0.15),
        leftBack(-0.01, top, -0.115),
        leftBack(0.05, top, -0.05),
        leftBack(0.272, hem + 0.03, -0.04),
        leftBack(0.14, hem + 0.02, -0.205),
        leftBack(0.022, hem + 0.012, -0.185),
        leftBack(0.06, hem, -0.09),
    ],
];

/** The coat hanging below the waist in great folds, with a flap over each pocket. */
const hangingSkirts = (body: DreamerBody): Stone[] => {
    const hang = hangOf(body);
    const { top, hem, ahead } = hang;
    const pocket = (side: -1 | 1, y: number): Stone => {
        const share = (top - y) / (top - hem);
        const middle = ahead[side === 1 ? 1 : 0](side * (0.152 + 0.018 * share), y, 0.137 + 0.045 * share);
        return slab('skirts', middle, [1, side * 0.1, side * -0.42], [0, 1, 0.05], [0.115, 0.052, 0.034], side * 0.008);
    };
    return [
        ...[...frontFolds(hang), ...backFolds(hang)].map((points) => stoneOf('skirts', points)),
        pocket(-1, top - 0.13),
        pocket(1, top - 0.165),
    ];
};

/** The fronts of the coat of a body that sits or crouches: one along each thigh, falling beside it. */
const lapStones = (body: DreamerBody): Stone[] => {
    const { legs, coat } = body;
    const at = trunkFrame(body);
    return legs.flatMap(({ bones: { root, joint } }, index) => {
        const side = index ? 1 : -1;
        const along = unit(minus(joint, root));
        const over = unit(cross(along, [1, 0, 0]));
        const on = (reach: number, out: number, up: number): Vec3 =>
            plus(plus(root, times(along, reach)), plus([side * out, 0, 0], times(over, up)));
        const reach = 0.385 + side * 0.02;
        const low = (point: Vec3): Vec3 => [
            point[0],
            Math.max(coat.hem, Math.min(point[1] - 0.09, coat.hem + 0.16)),
            point[2],
        ];
        return [
            stoneOf('legs', [
                at(side * 0.075, 0.12, 0.14),
                at(side * 0.2, 0.11, 0.08),
                on(0.02, 0.12, 0.06),
                on(0.02, -0.03, 0.09),
                on(reach * 0.55, -0.045, 0.122),
                on(reach, -0.03, 0.112),
                on(reach + 0.015, 0.07, 0.1),
                on(reach - 0.01, 0.12, 0.03),
                on(0.05, 0.13, -0.02),
                on(reach * 0.5, 0, 0.04),
            ]),
            stoneOf('legs', [
                on(-0.03, 0.115, 0.07),
                on(reach - 0.02, 0.122, 0.05),
                low(on(-0.02, 0.15, 0)),
                low(on(reach - 0.06, 0.16, 0)),
                on(0, 0.085, 0.02),
                on(reach - 0.05, 0.085, 0.01),
            ]),
        ];
    });
};

/** The coat of a body that sits or crouches: its fronts over the thighs and its back hanging behind. */
const foldedSkirts = (body: DreamerBody): Stone[] => {
    const {
        hips,
        coat: { hem, sweep = [0, 0] },
    } = body;
    const top = hips[1] + waist;
    const hung = (u: number, y: number, w: number): Vec3 => [hips[0] + u, y, hips[2] + w + sweep[1]];
    const back = [-1, 1].map((side) =>
        stoneOf('skirts', [
            hung(side * 0.205, top, 0.02),
            hung(side * 0.2, top, -0.08),
            hung(side * 0.09, top, -0.15),
            hung(side * -0.01, top, -0.12),
            hung(side * 0.225, hem, 0.05),
            hung(side * 0.225, hem + 0.01, -0.09),
            hung(side * (0.11 + 0.01 * side), hem - 0.004 * side, -0.185),
            hung(side * -0.01, hem, -0.14),
            hung(side * 0.03, top, 0),
        ]),
    );
    return [...lapStones(body), ...back];
};

/** Whether a body stands, so that its coat hangs plumb from the waist. */
export const isStanding = ({ legs }: DreamerBody): boolean =>
    legs.every(({ bones: { root, joint } }) => unit(minus(joint, root))[1] < -0.6);

export const coatStones = (body: DreamerBody): Stone[] => [
    ...chestStones(body),
    ...body.arms.flatMap((arm) => [shoulder(body, arm.side), ...sleeveStones(arm)]),
    ...(isStanding(body) ? hangingSkirts(body) : foldedSkirts(body)),
];
