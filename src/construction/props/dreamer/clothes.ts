import { lerp3, minus, plus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import { bar, slab, trunkFrame } from './frames';
import type { Bones, DreamerBody } from './poses';
import { movedStone, type Stone, stoneOf } from './stone';

/** What the statue wears under its coat, cut in planes: a sweatshirt and straight trousers, ending over bare feet. */

/** A trouser leg in two blocks that meet askew at the knee, its hem turned up. */
const trouserLeg = ({ root, joint, end }: Bones, side: -1 | 1): Stone[] => {
    const knee: Vec3 = [side * 0.3, 0, 1];
    const cuffAt = lerp3(end, joint, 0.12);
    const along = unit(minus(end, joint));
    return [
        bar('legs', { at: root, wide: 0.1, deep: 0.105 }, { at: joint, wide: 0.072, deep: 0.085 }, 5),
        bar(
            'legs',
            { at: plus(joint, times(along, -0.02)), wide: 0.074, deep: 0.09, turn: 0.12 },
            { at: cuffAt, wide: 0.062, deep: 0.078, turn: 0.12 },
            4,
            knee,
        ),
        bar(
            'legs',
            { at: plus(cuffAt, times(along, -0.045)), wide: 0.0735, deep: 0.0895, turn: 0.12 },
            { at: plus(cuffAt, times(along, 0.004)), wide: 0.071, deep: 0.087, turn: 0.12 },
            4,
            knee,
        ),
    ];
};

/** The seat of the trousers, as points of the trunk. */
const trouserSeat: readonly Vec3[] = [
    [-0.15, 0.1, 0.08],
    [0.15, 0.1, 0.08],
    [-0.16, -0.04, 0.08],
    [0.16, -0.04, 0.08],
    [0, -0.1, 0.09],
    [-0.14, 0, -0.1],
    [0.14, 0, -0.1],
];

export const trouserStones = (body: DreamerBody): Stone[] => {
    const at = trunkFrame(body);
    return [
        stoneOf(
            'legs',
            trouserSeat.map((point) => at(...point)),
        ),
        ...body.legs.flatMap(({ bones }, index) => trouserLeg(bones, index ? 1 : -1)),
    ];
};

/** The front of the sweatshirt where the open coat shows it, down to its ribbed hem. */
export const sweatshirtFront = (body: DreamerBody): Stone[] => {
    const at = trunkFrame(body);
    const block = (points: readonly Vec3[]): Stone =>
        stoneOf(
            'trunk',
            points.map((point) => at(...point)),
        );
    return [
        block([
            [-0.09, 0.48, 0.02],
            [0.09, 0.48, 0.02],
            [0.012, 0.36, 0.118],
            [-0.085, 0.02, 0.1],
            [0.085, 0.02, 0.1],
            [0.01, -0.02, 0.125],
            [0, 0.4, -0.05],
            [0, 0, -0.05],
        ]),
        block([
            [-0.095, 0.02, 0.105],
            [0.095, 0.02, 0.105],
            [0.008, 0.028, 0.136],
            [-0.09, -0.045, 0.1],
            [0.09, -0.045, 0.1],
            [0.012, -0.068, 0.13],
            [-0.09, 0, 0.04],
            [0.09, 0, 0.04],
        ]),
    ];
};

/** The sweatshirt's back and fronts, its hem and the pocket across it, as points of the trunk. */
const sweatshirt: readonly (readonly Vec3[])[] = [
    [
        [-0.05, 0.49, 0.03],
        [-0.15, 0.44, -0.01],
        [-0.165, 0.35, 0.06],
        [-0.05, 0.31, 0.145],
        [-0.185, 0.06, 0.09],
        [-0.05, 0.01, 0.148],
        [-0.18, 0, -0.06],
        [-0.05, 0.49, -0.08],
        [-0.1, 0.32, -0.155],
        [-0.1, 0, -0.135],
        [0.03, 0.32, -0.12],
        [0.03, 0, -0.1],
    ],
    [
        [0.05, 0.49, 0.03],
        [0.15, 0.44, -0.01],
        [0.168, 0.34, 0.07],
        [0.04, 0.34, 0.138],
        [0.185, 0.05, 0.085],
        [0.03, 0.01, 0.158],
        [0.182, 0, -0.07],
        [0.05, 0.49, -0.08],
        [0.07, 0.34, -0.165],
        [0.1, 0, -0.14],
        [-0.03, 0.32, -0.12],
        [-0.03, 0, -0.1],
    ],
    // The ribbed hem, drawn in below the cloth that hangs over it.
    [
        [-0.165, 0.02, 0.075],
        [0.165, 0.02, 0.07],
        [0.01, 0.02, 0.14],
        [-0.16, -0.065, 0.075],
        [0.16, -0.065, 0.07],
        [0.012, -0.075, 0.132],
        [-0.16, 0.02, -0.07],
        [0.16, 0.02, -0.075],
        [-0.155, -0.065, -0.07],
        [0.155, -0.065, -0.075],
        [0.01, 0.02, -0.145],
        [0.01, -0.07, -0.138],
    ],
    [
        [-0.07, 0.175, 0.135],
        [0.07, 0.17, 0.135],
        [-0.125, 0.06, 0.13],
        [0.125, 0.055, 0.125],
        [-0.11, 0.03, 0.135],
        [0.11, 0.03, 0.13],
        [0.02, 0.17, 0.168],
        [0.018, 0.03, 0.174],
        [0, 0.1, 0.09],
    ],
];

/** The sweatshirt worn with nothing over it: a back and two fronts, a pocket across them, and sleeves of its own. */
export const sweatshirtStones = (body: DreamerBody): Stone[] => {
    const at = trunkFrame(body);
    const block = (points: readonly Vec3[]): Stone =>
        stoneOf(
            'trunk',
            points.map((point) => at(...point)),
        );
    const sleeves = body.arms.flatMap(({ side, bones: { root, joint, end }, apart = [0, 0, 0] }) => {
        const [down, along] = [unit(minus(joint, root)), unit(minus(end, joint))];
        const front: Vec3 = [0.25 * side, 0, 1];
        return [
            shoulder(body, side, 0.9),
            bar(
                'arms',
                { at: plus(root, times(down, -0.02)), wide: 0.066, deep: 0.075, turn: 0.5 },
                { at: plus(joint, times(down, 0.02)), wide: 0.052, deep: 0.062, turn: 0.5 + side * 0.3 },
                5,
                front,
            ),
            ...[
                bar(
                    'forearm',
                    { at: plus(joint, times(along, -0.03)), wide: 0.056, deep: 0.066, turn: 0.2 },
                    { at: plus(end, times(along, -0.055)), wide: 0.05, deep: 0.054, turn: 0.2 + side * 0.4 },
                    5,
                    front,
                ),
                bar(
                    'forearm',
                    { at: plus(end, times(along, -0.066)), wide: 0.043, deep: 0.045 },
                    { at: plus(end, times(along, -0.002)), wide: 0.038, deep: 0.041 },
                    6,
                    front,
                ),
            ].map((stone) => movedStone(stone, apart)),
        ];
    });
    return [...sweatshirt.map(block), ...sleeves];
};

/** The block a sleeve hangs from, `size` as big as the coat's. */
export const shoulder = (body: DreamerBody, side: -1 | 1, size = 1): Stone => {
    const at = trunkFrame(body);
    const root = body.arms[side === 1 ? 1 : 0].bones.root;
    const out = (across: number, up: number, ahead: number): Vec3 =>
        plus(root, times([side * across, up, ahead], size));
    return stoneOf('trunk', [
        at(side * 0.05, 0.5, -0.02),
        at(side * 0.09, 0.4, 0.085),
        at(side * 0.09, 0.39, -0.115),
        at(side * 0.07, 0.3, 0),
        at(side * 0.09, 0.475, 0.05),
        out(0.045, 0.074, 0.006),
        out(0.098, 0.008, 0.052),
        out(0.096, 0, -0.06),
        out(0.02, 0, 0.1),
        out(0.02, -0.005, -0.105),
        out(0.03, -0.13, 0),
    ]);
};

/** A stud, square and standing on its corner. */
export const stud = (stone: Stone['part'], at: Vec3, out: Vec3, size = 0.024): Stone => {
    const right = unit([out[2], 0, -out[0]]);
    return slab(stone, at, plus(right, [0, 1, 0]), plus(times(right, -1), [0, 1, 0]), [size, size, 0.02]);
};
