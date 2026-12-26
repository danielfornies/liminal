import { minus, plus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import { bar, headFrame, trunkFrame } from './frames';
import type { DreamerBody } from './poses';
import { reachThrough, type Slip, type Stone, slipped, stoneOf } from './stone';

/** The statue's head: a neck, a blank face of two great planes and the hood drawn up round it. */

/** The face from the head's middle: one plane looks ahead and one looks away, and they meet on a ridge off its middle. */
const face: readonly Vec3[] = [
    [-0.045, 0.1, 0.055],
    [0.05, 0.105, 0.05],
    [-0.074, 0.03, 0.045],
    [0.076, 0.045, 0.02],
    [-0.022, 0.07, 0.092],
    [0.02, -0.06, 0.098],
    [-0.056, -0.05, 0.055],
    [-0.012, -0.112, 0.066],
    [0.034, -0.102, 0.05],
    [0.066, -0.03, 0.01],
    [0, 0.08, -0.06],
    [0, -0.06, -0.05],
];

/** The statue's face, blank: never cut anything into it. */
export const faceStone = (body: DreamerBody): Stone => {
    const at = headFrame(body);
    return stoneOf(
        'head',
        face.map((point) => at(...point)),
    );
};

/**
 * Three rings round the hood, from its open rim back over the crown to behind the head. Each starts at its peak and goes
 * down past the brow and the throat on the side of its left hand, then up the other.
 */
const rings: readonly (readonly Vec3[])[] = [
    [
        [0.014, 0.146, 0.144],
        [0.088, 0.066, 0.124],
        [0.05, -0.198, 0.086],
        [-0.056, -0.2, 0.088],
        [-0.082, 0.082, 0.128],
    ],
    [
        [0.02, 0.2, 0.002],
        [0.122, 0.088, -0.008],
        [0.104, -0.222, -0.008],
        [-0.106, -0.222, -0.008],
        [-0.114, 0.104, -0.006],
    ],
    [
        [0.002, 0.12, -0.158],
        [0.068, 0.036, -0.152],
        [0.076, -0.212, -0.104],
        [-0.076, -0.212, -0.104],
        [-0.06, 0.054, -0.156],
    ],
];

/** Between which two of a ring's points the hood stands open under the chin. */
const throat = 2;

/** A point of a ring drawn in to the hood's lining. */
const lined = ([x, y, z]: Vec3, share: number): Vec3 => [x * share, (y + 0.02) * share - 0.02, z - 0.004];

const hoodStones = (body: DreamerBody): Stone[] => {
    const at = headFrame(body);
    const block = (points: readonly Vec3[]): Stone =>
        stoneOf(
            'head',
            points.map((point) => at(...point)),
        );
    const [rim, crown, back] = rings;
    const around = rim.map((_, index) => [index, (index + 1) % rim.length] as const);
    const shell = [
        { from: rim, into: crown, shares: [0.76, 0.8] },
        { from: crown, into: back, shares: [0.82, 0.8] },
    ].flatMap(({ from, into, shares: [near, far] }) =>
        around
            .filter(([index]) => from !== rim || index !== throat)
            .map(([a, b]) =>
                block([
                    ...[from[a], from[b], into[a], into[b]],
                    ...[lined(from[a], near), lined(from[b], near), lined(into[a], far), lined(into[b], far)],
                ]),
            ),
    );
    // The hem of the hood, turned back over each brow, its two halves not quite meeting at the peak.
    const hem = [
        { peak: rim[0], brow: rim[1], out: 1 },
        { peak: rim[0], brow: rim[4], out: -1 },
    ].map(({ peak, brow, out }) =>
        block(
            [peak, brow].flatMap(([x, y, z], index) => [
                [x + out * 0.008, y + 0.008, z + 0.006] satisfies Vec3,
                [x + out * 0.012, y + 0.012 + index * 0.004, z - 0.036 - index * 0.012] satisfies Vec3,
                [x * 0.86 + out * 0.004, y - 0.022, z + 0.006] satisfies Vec3,
                [x * 0.86 + out * 0.004, y - 0.022, z - 0.03] satisfies Vec3,
            ]),
        ),
    );
    const nape = block([...back, ...back.map(([x, y, z]): Vec3 => [x * 0.8, y * 0.8, z + 0.03])]);
    return [...shell, ...hem, nape];
};

/** The neck, the face and the hood drawn up over them. */
export const headStones = (body: DreamerBody): Stone[] => {
    const at = headFrame(body);
    const neck = bar(
        'head',
        { at: plus(body.neck, times(body.up, -0.05)), wide: 0.055, deep: 0.055, turn: 0.3 },
        { at: at(0, -0.03, -0.01), wide: 0.05, deep: 0.05, turn: 0.3 },
        5,
    );
    return [neck, faceStone(body), ...hoodStones(body)];
};

/**
 * Where two eyes would be: how far either side of their middle, how far up the head, how far off the stone, and how much
 * is left free beside them.
 */
const eyes = { apart: 0.032, up: 0.012, off: 0.004, free: 0.008 } as const;
/** How far to its right the two may move together, from where a slipped hood would cover one: the first that will do. */
const eyeShifts = [0, 0.004, 0.008, 0.012, 0.016, 0.02] as const;

/**
 * Where two eyes would be, on a head cut by `slips`: side by side and level with the floor however the head leans or has
 * slid apart, both as far out as the foremost piece of the face, and clear of the hood.
 */
export const eyePoints = (body: DreamerBody, slips: readonly Slip[]): Vec3[] => {
    const at = headFrame(body);
    const middle = at(0, eyes.up, 0);
    const ahead = minus(at(0, 0, 1), at(0, 0, 0));
    const across = unit([ahead[2], 0, -ahead[0]]);
    const furthestOut = (stones: readonly Stone[], asides: readonly number[]): number =>
        Math.max(
            ...asides.flatMap((aside) =>
                stones.map((stone) => reachThrough(stone, plus(middle, times(across, aside)), ahead) ?? 0),
            ),
        );
    const face = slips.reduce(slipped, [faceStone(body)]);
    const hood = slips.reduce(slipped, hoodStones(body));
    const placed = eyeShifts.map((shift) => {
        const asides = [-eyes.apart - shift, eyes.apart - shift];
        const edges = [asides[0] - eyes.free, ...asides, asides[1] + eyes.free];
        const out = furthestOut(face, asides) + eyes.off;
        return { asides, out, isClear: furthestOut(hood, edges) < out };
    });
    const { asides, out } = placed.find(({ isClear }) => isClear) ?? placed[0];
    return asides.map((aside) => plus(plus(middle, times(across, aside)), times(ahead, out)));
};

/** The folds the foot of the hood lies in, as points of the trunk. */
const cowlFolds: readonly (readonly Vec3[])[] = [
    // The near fold crosses the throat from its right shoulder, and the far one tucks under it.
    [
        [-0.118, 0.5, 0.03],
        [-0.128, 0.462, 0.045],
        [-0.07, 0.505, 0.082],
        [0.034, 0.452, 0.118],
        [0.04, 0.418, 0.124],
        [-0.05, 0.436, 0.122],
        [0.02, 0.43, 0.07],
        [-0.1, 0.47, 0.01],
    ],
    [
        [0.122, 0.496, 0.028],
        [0.134, 0.452, 0.034],
        [0.074, 0.5, 0.074],
        [0.012, 0.462, 0.1],
        [0.03, 0.43, 0.112],
        [0.082, 0.432, 0.104],
        [0.1, 0.46, 0.005],
    ],
    [
        [-0.1, 0.52, -0.07],
        [0.104, 0.515, -0.07],
        [-0.125, 0.47, -0.1],
        [0.12, 0.468, -0.104],
        [0.02, 0.452, -0.2],
        [-0.004, 0.52, -0.15],
        [0.01, 0.425, -0.165],
    ],
];

/** The foot of the hood on the shoulders, folded over itself at the throat, and the ends of its cord. */
export const cowlStones = (body: DreamerBody): Stone[] => {
    const at = trunkFrame(body);
    const block = (points: readonly Vec3[]): Stone =>
        stoneOf(
            'trunk',
            points.map((point) => at(...point)),
        );
    const yoke = block([
        [-0.146, 0.435, -0.085],
        [0.146, 0.435, -0.085],
        [-0.122, 0.44, 0.066],
        [0.126, 0.432, 0.058],
        [0.01, 0.415, 0.11],
        [0.015, 0.4, -0.185],
        [-0.085, 0.553, -0.08],
        [0.09, 0.55, -0.08],
        [-0.082, 0.525, 0.048],
        [0.086, 0.52, 0.044],
        [0.006, 0.492, 0.084],
        [0, 0.556, -0.12],
    ]);
    const cords = [
        { u: -0.032, from: 0.43, to: 0.25 },
        { u: 0.03, from: 0.42, to: 0.285 },
    ].flatMap(({ u, from, to }) => {
        const [top, end, tip] = [at(u, from, 0.128), at(u * 1.25, to, 0.142), at(u * 1.25, to - 0.028, 0.143)];
        return [
            bar(
                'trunk',
                { at: top, wide: 0.0065, deep: 0.0065, turn: Math.PI / 4 },
                { at: end, wide: 0.0065, deep: 0.0065, turn: Math.PI / 4 },
                4,
            ),
            bar('trunk', { at: end, wide: 0.011, deep: 0.011 }, { at: tip, wide: 0.0085, deep: 0.0085 }, 4),
        ];
    });
    return [yoke, ...cowlFolds.map(block), ...cords];
};
