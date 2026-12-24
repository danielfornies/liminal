import { Matrix4, Quaternion, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, lerp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { type BarEnd, bar } from './dreamer/frames';
import { dot, meshStones, movedStone, type Part, type Stone, slipped, stoneOf } from './dreamer/stone';
import { cross, lerp3, minus, plus, times, unit } from './figures';

/**
 * The goat of hell, cut from black stone in slabs and splinters: starved to its ribs, its face split down the middle
 * and slipped, one horn curled round on itself and the other snapped, its forelegs a joint too long. It stands on its
 * hind legs among the damned, and goes on all fours.
 *
 * Every piece of it is cut about its own joint and hung from the joints of a {@link GoatHold}, so the statue and the
 * goat that comes after the player (`props/huntingGoat.ts`) are the same stones.
 */

const sides = [0, 1] as const;
type Side = (typeof sides)[number];
/** Which way a side lies: 0 is its right, towards −x, where its great horn is. */
const outOf = (side: Side): -1 | 1 => (side === 0 ? -1 : 1);

type ArmBone = 'upper' | 'fore' | 'wrist' | 'claw';
type LegBone = 'thigh' | 'shin' | 'cannon';

/** A piece that moves as one. */
export type GoatPiece = 'hips' | 'chest' | 'neck' | 'head' | 'jaw' | `${ArmBone | LegBone}:${Side}`;

/** Where a piece's joint is, from the ground the goat stands on, and how the piece is turned about it. */
export type PieceStance = { at: Vec3; turn: Quaternion };

/** How the goat holds itself, facing +z. Leans are from upright, forwards, in radians. */
export type GoatHold = {
    hips: Vec3;
    /** How far its hips, chest and neck each lean, and how far its chest is tipped to one side. */
    lean: { hips: number; chest: number; neck: number };
    roll: number;
    head: { pitch: number; yaw: number; roll: number };
    /** How wide its jaws are open. */
    gape: number;
    /** The tips of its forelegs, and which way each goes from the shoulder and points at its end. */
    claws: readonly [Vec3, Vec3];
    upper: readonly [Vec3, Vec3];
    pointing: readonly [Vec3, Vec3];
    hooves: readonly [Vec3, Vec3];
    /** How far each hind hoof is folded back under it. */
    folded: readonly [number, number];
    /** How far its elbows and knees stand out to its sides, 1 where it has the room. */
    splay: number;
};

/** How long its bones are, in metres. */
const bones = {
    waist: 0.25,
    shoulders: 0.43,
    neckFoot: 0.47,
    neck: 0.36,
    upper: 0.34,
    fore: 0.42,
    wrist: 0.37,
    claw: 0.28,
    thigh: 0.45,
    shin: 0.45,
    cannon: 0.36,
} as const;

/** Where the limbs hang from the pieces that carry them. One shoulder sits higher than the other. */
const shoulderAt = (side: Side): Vec3 => [outOf(side) * 0.19, bones.shoulders + (side === 0 ? 0.045 : -0.02), 0.01];
const hipAt = (side: Side): Vec3 => [outOf(side) * 0.115, -0.01, 0];
/** Where its lower jaw hangs from, in the head's own frame. */
const jawHinge: Vec3 = [0, -0.05, 0.005];
/** How far its hind hooves reach ahead of the hock as it stands. */
const cannonLean = 0.36;

const splinter = (part: Part, base: readonly Vec3[], tip: Vec3): Stone => stoneOf(part, [...base, tip]);

/** A block between rings, each a height low and high, half a width at both, and how far ahead. */
const block = (part: Part, rings: readonly (readonly [number, number, number, number, number])[]): Stone =>
    stoneOf(
        part,
        rings.flatMap(([low, high, wideLow, wideHigh, z]): Vec3[] => [
            [-wideLow, low, z],
            [wideLow, low, z],
            [-wideHigh, high, z],
            [wideHigh, high, z],
        ]),
    );

const chain = (part: Part, points: readonly BarEnd[], count: number, step: number): Stone[] =>
    points.slice(1).map((to, index) => {
        const from = points[index];
        // Each link starts wider than the last one ended, as the rings of a horn do.
        return bar(
            part,
            { ...from, turn: index * step },
            { ...to, wide: to.wide * 0.82, deep: to.deep * 0.82, turn: index * step + 0.25 },
            count,
        );
    });

/** A splinter of matted hide hanging from `at` to `tip`. */
const shag = (part: Part, at: Vec3, tip: Vec3, wide: number): Stone => {
    const along = unit(minus(tip, at));
    const across = unit(cross(along, Math.abs(along[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1]));
    const out = cross(across, along);
    return splinter(
        part,
        [
            plus(at, times(across, -wide)),
            plus(at, times(across, wide)),
            plus(at, times(out, wide * 0.55)),
            plus(lerp3(at, tip, 0.35), times(out, wide * 0.7)),
        ],
        tip,
    );
};

const hipStones = (): Stone[] => [
    stoneOf('trunk', [
        [-0.07, 0.185, 0.03],
        [0.07, 0.185, 0.03],
        [-0.06, 0.17, -0.08],
        [0.06, 0.17, -0.08],
        [-0.165, 0.07, 0.095],
        [0.165, 0.07, 0.095],
        [-0.15, 0.05, -0.1],
        [0.15, 0.05, -0.1],
        [0, -0.13, 0.085],
        [0, -0.12, -0.07],
    ]),
    // The blades of its hips, standing out through the hide.
    ...sides.map((side) => {
        const out = outOf(side);
        return stoneOf('trunk', [
            [out * 0.07, 0.08, -0.06],
            [out * 0.12, 0, 0.1],
            [out * 0.215, 0.1, 0.075],
            [out * 0.205, 0.05, -0.05],
            [out * 0.16, side === 0 ? 0.25 : 0.2, -0.01],
        ]);
    }),
    // What there is of a waist: the bones of its back.
    ...[0, 1, 2].map((index) =>
        bar(
            'trunk',
            { at: [index % 2 ? 0.012 : -0.01, 0.1 + index * 0.055, -0.03], wide: 0.07, deep: 0.066, turn: index * 0.5 },
            { at: [0, 0.165 + index * 0.055, -0.03], wide: 0.05, deep: 0.048, turn: index * 0.5 + 0.4 },
            5,
        ),
    ),
    splinter(
        'trunk',
        [
            [-0.03, 0.06, -0.06],
            [0.03, 0.06, -0.06],
            [0, -0.01, -0.07],
        ],
        [0.03, 0.12, -0.25],
    ),
    ...[-0.09, -0.045, 0, 0.05, 0.095].map((x, index) =>
        shag('trunk', [x, -0.02, 0.045 - Math.abs(x) * 0.3], [x * 1.25, -0.2 - (index % 2) * 0.07, 0.07], 0.034),
    ),
    ...[-0.08, 0, 0.08].map((x, index) =>
        shag('trunk', [x, -0.01, -0.06], [x * 1.2, -0.19 - (index % 2) * 0.05, -0.12], 0.036),
    ),
];

const chestStones = (): Stone[] => {
    const ribs = sides.flatMap((side) =>
        Array.from({ length: 4 }, (_, index) => {
            const out = outOf(side);
            const y = 0.09 + index * 0.068;
            const wide = 0.125 + index * 0.014;
            const points: Vec3[] = [
                [out * 0.02, y + 0.03, -0.075],
                [out * wide, y + 0.02, -0.045],
                [out * wide * 1.04, y - 0.03, 0.055],
                [out * 0.05, y - 0.07, 0.135],
            ];
            return points.slice(1).map((to, step) => {
                const thick = 0.026 - step * 0.004;
                return bar(
                    'arms',
                    { at: points[step], wide: thick, deep: thick * 1.35, turn: step },
                    { at: to, wide: thick * 0.85, deep: thick * 1.15, turn: step + 0.3 },
                    4,
                );
            });
        }).flat(),
    );
    const shoulders = sides.map((side) => {
        const out = outOf(side);
        const [x, y, z] = shoulderAt(side);
        const big = side === 0 ? 1.7 : 1.15;
        return stoneOf('trunk', [
            [out * 0.035, y + 0.02 * big, -0.06],
            [out * 0.05, y - 0.05, 0.075],
            [x - out * 0.05, y + 0.085 * big, z - 0.04],
            [x + out * 0.075, y + 0.03 * big, z + 0.03],
            [x + out * 0.06, y - 0.09, z + 0.06],
            [x + out * 0.03, y - 0.1, z - 0.075],
            [out * 0.07, y - 0.12, -0.075],
        ]);
    });
    const stones = [
        // The dark inside of it.
        stoneOf('trunk', [
            [-0.055, 0.05, -0.055],
            [0.055, 0.05, -0.055],
            [-0.04, 0.03, 0.06],
            [0.04, 0.03, 0.06],
            [-0.12, 0.36, -0.07],
            [0.12, 0.36, -0.07],
            [-0.11, 0.38, 0.1],
            [0.11, 0.38, 0.1],
            [0, 0.5, -0.01],
        ]),
        // Its breast, two slabs that meet in a keel, one lower than the other.
        ...sides.map((side) => {
            const out = outOf(side);
            const low = side === 0 ? 0.045 : 0;
            return stoneOf('trunk', [
                [out * 0.004, 0.45, 0.075],
                [out * 0.185, 0.45 - low * 0.5, 0.045],
                [out * 0.004, 0.37 - low, 0.185],
                [out * 0.13, 0.35 - low, 0.13],
                [out * 0.165, 0.32 - low, 0.05],
                [out * 0.006, 0.24 - low, 0.145],
                [out * 0.07, 0.27 - low, 0.06],
            ]);
        }),
        // Hide dried onto it, down over the belly.
        shag('arms', [0.02, 0.2, 0.09], [0.05, -0.2, 0.075], 0.06),
        shag('arms', [-0.045, 0.16, 0.06], [-0.06, -0.12, 0.05], 0.045),
        ...Array.from({ length: 6 }, (_, index) =>
            bar(
                'arms',
                { at: [0, -0.015 + index * 0.078, -0.06], wide: 0.044, deep: 0.042, turn: index * 0.7 },
                { at: [0, 0.075 + index * 0.078, -0.064], wide: 0.03, deep: 0.03, turn: index * 0.7 + 0.5 },
                4,
            ),
        ),
        ...shoulders,
        // Spikes down its back, tallest between the shoulders.
        ...Array.from({ length: 7 }, (_, index) => {
            const y = 0.02 + index * 0.072;
            const tall = 0.075 + 0.02 * index;
            const aside = index % 2 ? 0.02 : -0.02;
            return splinter(
                'arms',
                [
                    [-0.026, y - 0.02, -0.075],
                    [0.026, y - 0.02, -0.075],
                    [0, y + 0.035, -0.08],
                ],
                [aside, y - 0.035, -0.08 - tall],
            );
        }),
    ];
    // A slab of its chest has slid out to one side, and the ribs it is hung with stay.
    const at = (y: number, facing: Vec3) => ({ facing: unit(facing), reach: dot(unit(facing), [0, y, 0]) });
    return [
        ...slipped(stones, {
            parts: ['trunk'],
            from: at(0.25, [0.35, 1, 0]),
            to: at(0.37, [0.25, 1, 0.1]),
            by: [0.055, 0.004, 0.012],
        }),
        ...ribs,
    ];
};

const neckStones = (): Stone[] => [
    ...[0, 1, 2].map((index) =>
        bar(
            'trunk',
            {
                at: [index % 2 ? 0.02 : -0.014, -0.05 + index * 0.11, 0],
                wide: 0.1 - index * 0.012,
                deep: 0.125 - index * 0.016,
                turn: index * 0.6,
            },
            {
                at: [0, 0.14 + index * 0.115, 0.004],
                wide: 0.068 - index * 0.006,
                deep: 0.086 - index * 0.008,
                turn: index * 0.6 + 0.5,
            },
            5,
        ),
    ),
    ...[0, 1, 2, 3].map((index) =>
        shag(
            'trunk',
            [index % 2 ? 0.03 : -0.03, 0.29 - index * 0.075, -0.05],
            [index % 2 ? 0.055 : -0.055, 0.17 - index * 0.08, -0.17 - index * 0.012],
            0.033,
        ),
    ),
    ...[-1, 1].map((out) => shag('trunk', [out * 0.04, 0.14, 0.05], [out * 0.05, -0.04, 0.125], 0.03)),
];

/** The half of its face that has slipped goes up and back by this. */
const slip: Vec3 = [0.012, 0.055, -0.045];
const facePlane = { facing: unit([1, 0.16, 0.06]), reach: 0.004 };

/** The great horn: up and back from the brow, round under itself and out, in ridges. */
const greatHorn = (): Stone[] => {
    const links = 13;
    const points = Array.from({ length: links + 1 }, (_, index): BarEnd => {
        const t = index / links;
        const angle = 0.15 + t * Math.PI * 1.72;
        const round = lerp(0.225, 0.1, t ** 1.2);
        const thick = lerp(0.074, 0.009, t ** 1.1);
        return {
            at: [
                -0.05 - 0.13 * t - 0.15 * t * t,
                0.105 + round * Math.sin(angle) - 0.03 * t,
                -0.01 - 0.225 + round * Math.cos(angle) + 0.02 * t,
            ],
            wide: thick * 0.8,
            deep: thick * 1.15,
        };
    });
    return chain('arms', points, 5, 0.35);
};

/** What is left of the other: a stump, broken off slantwise. */
const snappedHorn = (): Stone[] => {
    const root: Vec3 = plus([0.052, 0.095, -0.03], slip);
    const along: Vec3 = [0.045, 0.15, -0.06];
    const [low, high] = [plus(root, times(along, 0.5)), plus(root, along)];
    const breaks = unit([-0.75, 0.8, 0.35]);
    return [
        bar('arms', { at: root, wide: 0.062, deep: 0.078 }, { at: low, wide: 0.05, deep: 0.064, turn: 0.3 }, 5),
        ...slipped(
            [bar('arms', { at: low, wide: 0.054, deep: 0.07, turn: 0.4 }, { at: high, wide: 0.044, deep: 0.056 }, 5)],
            {
                parts: ['arms'],
                from: { facing: breaks, reach: dot(breaks, plus(root, times(along, 0.72))) },
                by: 'gone',
            },
        ),
        splinter(
            'arms',
            [plus(low, [0.036, 0.02, 0.02]), plus(low, [0.036, 0.02, -0.03]), plus(low, [0.008, 0.02, -0.01])],
            plus(high, [0.034, 0.045, -0.03]),
        ),
    ];
};

/** Where its eyes are, in the head's own frame, and which way each looks. */
const eyes: readonly { at: Vec3; facing: Vec3 }[] = sides.map((side) => {
    const out = outOf(side);
    const at: Vec3 = [out * 0.0655, 0.062, 0.105];
    return { at: side === 1 ? plus(at, slip) : at, facing: unit([out * 0.72, 0.12, 0.69]) };
});

const headStones = (): Stone[] => {
    const skull = [
        block('head', [
            [-0.06, 0.09, 0.045, 0.04, -0.12],
            [-0.07, 0.125, 0.085, 0.055, 0],
            [-0.035, 0.1, 0.06, 0.036, 0.15],
        ]),
        // A long hooked nose, blunt at the end.
        block('head', [
            [-0.045, 0.108, 0.056, 0.034, 0.08],
            [-0.05, 0.094, 0.046, 0.03, 0.2],
            [-0.046, 0.04, 0.042, 0.027, 0.315],
        ]),
        block('head', [
            [-0.056, 0.042, 0.05, 0.034, 0.285],
            [-0.05, 0.012, 0.036, 0.024, 0.35],
        ]),
        ...sides.flatMap((side) => {
            const out = outOf(side);
            return [
                // A brow like a lid of slate, driven down towards the nose.
                stoneOf('head', [
                    [out * 0.105, 0.112, 0.045],
                    [out * 0.098, 0.082, 0.07],
                    [out * 0.055, 0.128, 0.04],
                    [out * 0.018, 0.088, 0.185],
                    [out * 0.038, 0.07, 0.17],
                    [out * 0.06, 0.112, 0.115],
                ]),
                // The bone under the eye, sharp as a keel.
                stoneOf('head', [
                    [out * 0.094, 0.018, 0.03],
                    [out * 0.07, -0.03, 0.04],
                    [out * 0.05, -0.03, 0.2],
                    [out * 0.045, 0.02, 0.185],
                    [out * 0.082, 0.03, 0.09],
                ]),
            ];
        }),
    ];
    const ears = sides.flatMap((side) => {
        const out = outOf(side);
        const root: Vec3 = plus([out * 0.07, 0.07, -0.045], side === 1 ? slip : [0, 0, 0]);
        // One ear hangs, and half of the other is gone.
        const tip = plus(root, side === 0 ? [out * 0.23, -0.08, -0.03] : [out * 0.12, 0.02, -0.045]);
        return [
            splinter(
                'arms',
                [
                    plus(root, [0, 0.022, 0.012]),
                    plus(root, [0, -0.026, 0.012]),
                    plus(root, [0, 0, -0.03]),
                    plus(lerp3(root, tip, 0.45), [0, 0.042, 0]),
                    plus(lerp3(root, tip, 0.45), [0, -0.044, 0.006]),
                ],
                tip,
            ),
        ];
    });
    return [
        ...slipped(skull, { parts: ['head'], from: facePlane, by: slip }),
        ...ears,
        ...greatHorn(),
        ...snappedHorn(),
    ];
};

const tooth = (side: -1 | 1, x: number, y: number, z: number, long: number, wide: number, lean = 0): Stone =>
    splinter(
        'head',
        [
            [side * (x - wide), y, z - wide],
            [side * (x + wide), y, z - wide],
            [side * x, y, z + wide],
        ],
        [side * (x + lean), y + long, z + wide * 0.6],
    );

const upperTeeth = (): Stone[] =>
    ([-1, 1] as const).flatMap((out) => {
        const [, lifted, back] = out === 1 ? slip : [0, 0, 0];
        return [
            tooth(out, 0.026, -0.044 + lifted, 0.325 + back, -0.062, 0.0125, 0.008),
            ...[0.285, 0.25, 0.215, 0.18].map((z, index) =>
                tooth(out, 0.033 + index * 0.002, -0.043 + lifted, z + back, -0.03 - (index % 2) * 0.012, 0.0135),
            ),
        ];
    });

/** The jaw about its hinge, slewed to one side, with a beard of splinters. */
const jawStones = (): Stone[] => [
    stoneOf('head', [
        [-0.066, 0.02, -0.02],
        [0.066, 0.02, -0.02],
        [-0.04, -0.075, 0.03],
        [0.04, -0.075, 0.03],
        [-0.024, -0.006, 0.285],
        [0.052, -0.006, 0.275],
        [-0.01, -0.052, 0.27],
        [0.04, -0.052, 0.26],
    ]),
    // The beard, in long shards.
    ...[0.262, 0.215, 0.165, 0.115].map((z, index) =>
        shag(
            'head',
            [0.014 + (index % 2 ? 0.016 : -0.014), -0.04, z],
            [0.014 + (index % 2 ? 0.03 : -0.026), -0.33 + index * 0.055, z - 0.05 - index * 0.016],
            0.034,
        ),
    ),
];

const lowerTeeth = (): Stone[] =>
    [0.262, 0.262, 0.225, 0.19, 0.155].flatMap((z, index) =>
        ([-1, 1] as const).map((out) =>
            movedStone(tooth(out, index ? 0.03 + index * 0.002 : 0.009, -0.01, z, index ? 0.03 : 0.05, 0.0115), [
                0.014 * (z / 0.26),
                0,
                0,
            ]),
        ),
    );

/** A bone hanging `long` below its joint, thick at one end and thin at the other, a spur of it standing out behind. */
const bone = (part: Part, long: number, top: Vec3, low: Vec3, spur = 0): Stone[] => [
    bar(
        part,
        { at: [0, 0.025, 0], wide: top[0], deep: top[1] },
        { at: [0, -long * 0.98, 0], wide: low[0], deep: low[1], turn: 0.4 },
        5,
    ),
    ...(spur
        ? [
              splinter(
                  part,
                  [
                      [-top[0] * 0.8, -0.03, 0],
                      [top[0] * 0.8, -0.03, 0],
                      [0, -0.09, -top[1] * 0.4],
                  ],
                  [0, 0.04, -spur],
              ),
          ]
        : []),
];

const armStones: Record<ArmBone, (side: Side) => Stone[]> = {
    upper: (side) => {
        const thick = side === 0 ? 1.2 : 1;
        return [
            ...bone('arms', bones.upper, [0.07 * thick, 0.088 * thick, 0], [0.036, 0.046, 0]),
            ...[-0.05, -0.12, -0.19].map((y, index) =>
                shag('arms', [0, y, -0.035], [outOf(side) * 0.02 * index, y - 0.15, -0.115], 0.034),
            ),
        ];
    },
    fore: () => bone('arms', bones.fore, [0.052, 0.066, 0], [0.026, 0.032, 0], 0.14),
    wrist: () => bone('arms', bones.wrist, [0.038, 0.047, 0], [0.026, 0.031, 0], 0.1),
    // A hoof split so far up that it has become two fingers.
    claw: (side) =>
        [-1, 1].flatMap((toe) => {
            const long = bones.claw * (toe === outOf(side) ? 1 : 0.86);
            return [
                stoneOf('arms', [
                    [toe * 0.002, 0.025, -0.032],
                    [toe * 0.036, 0.02, -0.026],
                    [toe * 0.004, 0.02, 0.034],
                    [toe * 0.042, -0.1, -0.026],
                    [toe * 0.078, -0.1, -0.006],
                    [toe * 0.046, -0.09, 0.046],
                ]),
                splinter(
                    'arms',
                    [
                        [toe * 0.03, -0.08, -0.028],
                        [toe * 0.084, -0.085, -0.01],
                        [toe * 0.044, -0.075, 0.05],
                        [toe * 0.072, -0.15, 0.026],
                    ],
                    [toe * 0.036, -long, 0.014],
                ),
            ];
        }),
};

const legStones: Record<LegBone, (side: Side) => Stone[]> = {
    thigh: (side) => [
        stoneOf('legs', [
            [-0.066, 0.07, -0.085],
            [0.066, 0.07, -0.085],
            [-0.06, 0.05, 0.09],
            [0.06, 0.05, 0.09],
            [-0.078, -0.13, 0.095],
            [0.078, -0.13, 0.095],
            [-0.062, -0.17, -0.105],
            [0.062, -0.17, -0.105],
            [-0.038, -bones.thigh, 0.045],
            [0.038, -bones.thigh, 0.045],
            [0, -bones.thigh, -0.03],
        ]),
        ...[0, 1, 2, 3, 4].map((index) => {
            const y = -0.07 - index * 0.07;
            const out = index % 2 ? outOf(side) * 0.035 : outOf(side) * -0.01;
            return shag('legs', [out, y, -0.05 + index * 0.006], [out * 1.6, y - 0.16, -0.125 + index * 0.012], 0.034);
        }),
        ...[0, 1, 2].map((index) =>
            shag(
                'legs',
                [outOf(side) * 0.05, -0.08 - index * 0.1, 0.02],
                [outOf(side) * 0.085, -0.25 - index * 0.09, 0.03],
                0.03,
            ),
        ),
    ],
    shin: (side) => [
        ...bone('legs', bones.shin, [0.054, 0.078, 0], [0.03, 0.041, 0]),
        ...[0, 1, 2].map((index) =>
            shag(
                'legs',
                [outOf(side) * 0.012 * (index - 1), -0.08 - index * 0.085, -0.03 + index * 0.004],
                [outOf(side) * 0.02 * (index - 1), -0.23 - index * 0.08, -0.095],
                0.026,
            ),
        ),
    ],
    cannon: () => {
        const [cosine, sine] = [Math.cos(cannonLean), Math.sin(cannonLean)];
        /** A point told from the ground under the hoof, in the frame of the bone that leans over it. */
        const onGround = ([x, y, z]: Vec3): Vec3 => [x, y * cosine - z * sine - bones.cannon, y * sine + z * cosine];
        return [
            ...bone('legs', bones.cannon * 0.86, [0.036, 0.046, 0], [0.032, 0.036, 0], 0.1),
            ...[-1, 1].map((toe) =>
                stoneOf(
                    'legs',
                    (
                        [
                            [toe * 0.006, 0, -0.055],
                            [toe * 0.052, 0, -0.05],
                            [toe * 0.012, 0, 0.095],
                            [toe * 0.046, 0, 0.085],
                            [toe * 0.003, 0.12, -0.05],
                            [toe * 0.034, 0.12, -0.05],
                            [toe * 0.005, 0.085, 0.02],
                            [toe * 0.034, 0.08, 0.018],
                        ] satisfies Vec3[]
                    ).map(onGround),
                ),
            ),
        ];
    },
};

/** What the pieces are cut from: stone, but for its teeth and what burns in its eyes. */
export const goatStuffs = { stone: 'hellStatue', teeth: 'bone', eyes: 'lavaSeam' } as const satisfies Record<
    string,
    MaterialKey
>;
type GoatStuff = keyof typeof goatStuffs;
type GoatCut = { piece: GoatPiece; stuff: GoatStuff; stones: Stone[] };

/** An eye like a goat's: a long ember with a bar of the stone across it for a pupil. */
const eyeStones = (): { embers: Stone[]; pupils: Stone[] } => {
    const cut = eyes.map(({ at, facing }) => {
        const across = unit(cross([0, 1, 0], facing));
        const up = cross(facing, across);
        const point = (x: number, y: number, out: number): Vec3 =>
            plus(at, plus(plus(times(across, x), times(up, y)), times(facing, out)));
        return {
            ember: stoneOf('head', [
                ...[-1, 1].flatMap((x) => [point(x * 0.027, 0, 0.005), point(x * 0.014, 0.016, 0.008)]),
                ...[-1, 1].map((x) => point(x * 0.014, -0.016, 0.008)),
                point(0, 0, -0.02),
            ]),
            pupil: stoneOf('head', [
                ...[-1, 1].flatMap((x) =>
                    [-1, 1].flatMap((y) => [point(x * 0.017, y * 0.004, 0), point(x * 0.017, y * 0.004, 0.015)]),
                ),
            ]),
        };
    });
    return { embers: cut.map(({ ember }) => ember), pupils: cut.map(({ pupil }) => pupil) };
};

/** Its head is too big for it by this much. */
const headScale = 1.22;
const ofHead = (stone: Stone): Stone => ({
    ...stone,
    planes: stone.planes.map(({ facing, reach }) => ({ facing, reach: reach * headScale })),
});

/** The goat in its pieces, each told from its own joint. */
export const goatCuts = (): GoatCut[] => {
    const { embers, pupils } = eyeStones();
    return [
        { piece: 'hips', stuff: 'stone', stones: hipStones() },
        { piece: 'chest', stuff: 'stone', stones: chestStones() },
        { piece: 'neck', stuff: 'stone', stones: neckStones() },
        { piece: 'head', stuff: 'stone', stones: [...headStones(), ...pupils].map(ofHead) },
        { piece: 'head', stuff: 'teeth', stones: upperTeeth().map(ofHead) },
        { piece: 'head', stuff: 'eyes', stones: embers.map(ofHead) },
        { piece: 'jaw', stuff: 'stone', stones: jawStones().map(ofHead) },
        { piece: 'jaw', stuff: 'teeth', stones: lowerTeeth().map(ofHead) },
        ...sides.flatMap((side): GoatCut[] => [
            ...(['upper', 'fore', 'wrist', 'claw'] as const).map(
                (each): GoatCut => ({ piece: `${each}:${side}`, stuff: 'stone', stones: armStones[each](side) }),
            ),
            ...(['thigh', 'shin', 'cannon'] as const).map(
                (each): GoatCut => ({ piece: `${each}:${side}`, stuff: 'stone', stones: legStones[each](side) }),
            ),
        ]),
    ];
};

/** The turn of a bone that hangs down `along`, its front towards `ahead`. */
const hanging = (along: Vec3, ahead: Vec3): Quaternion => {
    const up = times(unit(along), -1);
    const front = Math.abs(dot(up, unit(ahead))) > 0.97 ? ([0, 1, 0] satisfies Vec3) : ahead;
    const forward = unit(minus(front, times(up, dot(front, up))));
    const right = cross(up, forward);
    const basis = new Matrix4().makeBasis(new Vector3(...right), new Vector3(...up), new Vector3(...forward));
    return new Quaternion().setFromRotationMatrix(basis);
};

/** The joint between two bones `long` and `short` from `from` to `to`, bent towards `hint`, and where the second ends. */
const bent = (from: Vec3, to: Vec3, long: number, short: number, hint: Vec3): { joint: Vec3; end: Vec3 } => {
    const way = minus(to, from);
    const straight = Math.max(Math.hypot(...way), 1e-6);
    const reach = clamp(straight, Math.abs(long - short) + 1e-3, long + short - 1e-3);
    const along = times(way, 1 / straight);
    const aside = unit(minus(hint, times(along, dot(hint, along))));
    const down = (long * long + reach * reach - short * short) / (2 * reach);
    const out = Math.sqrt(Math.max(0, long * long - down * down));
    return { joint: plus(from, plus(times(along, down), times(aside, out))), end: plus(from, times(along, reach)) };
};

const xAxis = new Vector3(1, 0, 0);
const yAxis = new Vector3(0, 1, 0);
const zAxis = new Vector3(0, 0, 1);
const leaning = (lean: number, roll = 0): Quaternion =>
    new Quaternion().setFromAxisAngle(zAxis, roll).multiply(new Quaternion().setFromAxisAngle(xAxis, lean));

/** Where a point told from a piece's joint is, for that piece as it stands. */
export const fromPiece = ({ at, turn }: PieceStance, point: Vec3): Vec3 => {
    const { x, y, z } = new Vector3(...point).applyQuaternion(turn);
    return [at[0] + x, at[1] + y, at[2] + z];
};

/** Where every piece of the goat is as it holds itself so. */
export const goatStance = (hold: GoatHold): Map<GoatPiece, PieceStance> => {
    const { lean, roll, head } = hold;
    const hips: PieceStance = { at: hold.hips, turn: leaning(lean.hips, roll * 0.3) };
    const chest: PieceStance = { at: fromPiece(hips, [0, bones.waist, -0.03]), turn: leaning(lean.chest, roll) };
    const neck: PieceStance = { at: fromPiece(chest, [0, bones.neckFoot, 0]), turn: leaning(lean.neck, roll * 0.5) };
    const skull: PieceStance = {
        at: fromPiece(neck, [0, bones.neck, 0]),
        turn: new Quaternion()
            .setFromAxisAngle(yAxis, head.yaw)
            .multiply(new Quaternion().setFromAxisAngle(xAxis, head.pitch))
            .multiply(new Quaternion().setFromAxisAngle(zAxis, head.roll)),
    };
    const jaw: PieceStance = {
        at: fromPiece(skull, times(jawHinge, headScale)),
        turn: skull.turn.clone().multiply(new Quaternion().setFromAxisAngle(xAxis, hold.gape)),
    };
    const arms = sides.flatMap((side): [GoatPiece, PieceStance][] => {
        const out = outOf(side);
        const shoulder = fromPiece(chest, shoulderAt(side));
        const upper = unit(hold.upper[side]);
        const elbow = plus(shoulder, times(upper, bones.upper));
        const pointing = unit(hold.pointing[side]);
        const wrist = plus(hold.claws[side], times(pointing, -bones.claw));
        const { joint, end } = bent(elbow, wrist, bones.fore, bones.wrist, [out * 0.5 * hold.splay, 0.1, 0.8]);
        return [
            [`upper:${side}`, { at: shoulder, turn: hanging(upper, [0, 0, 1]) }],
            [`fore:${side}`, { at: elbow, turn: hanging(minus(joint, elbow), [0, 0, 1]) }],
            [`wrist:${side}`, { at: joint, turn: hanging(minus(end, joint), [0, 0, 1]) }],
            [`claw:${side}`, { at: end, turn: hanging(pointing, [0, 0, 1]) }],
        ];
    });
    const legs = sides.flatMap((side): [GoatPiece, PieceStance][] => {
        const root = fromPiece(hips, hipAt(side));
        const tip = cannonLean - hold.folded[side];
        const down: Vec3 = [0, -Math.cos(tip), Math.sin(tip)];
        const hock = plus(hold.hooves[side], times(down, -bones.cannon));
        const { joint, end } = bent(root, hock, bones.thigh, bones.shin, [outOf(side) * 0.3 * hold.splay, 0, 1]);
        return [
            [`thigh:${side}`, { at: root, turn: hanging(minus(joint, root), [0, 0, 1]) }],
            [`shin:${side}`, { at: joint, turn: hanging(minus(end, joint), [0, 0, 1]) }],
            [`cannon:${side}`, { at: end, turn: hanging(down, [0, 0, 1]) }],
        ];
    });
    return new Map([['hips', hips], ['chest', chest], ['neck', neck], ['head', skull], ['jaw', jaw], ...arms, ...legs]);
};

/** The ways a goat of hell stands: among the damned on its hind legs, clawing at the air, or down on all fours. */
export const goatPoses = ['looming', 'clawing', 'stalking'] as const;
export type GoatPose = (typeof goatPoses)[number];

export const goatHolds: Record<GoatPose, GoatHold> = {
    looming: {
        hips: [0, 1.02, -0.06],
        lean: { hips: 0.08, chest: 0.42, neck: 0.62 },
        roll: 0.07,
        head: { pitch: 0.3, yaw: 0.05, roll: -0.16 },
        gape: 0.22,
        claws: [
            [-0.42, 0.52, 0.34],
            [0.36, 0.6, 0.2],
        ],
        upper: [
            [-0.55, -0.8, -0.1],
            [0.5, -0.85, -0.22],
        ],
        pointing: [
            [0.1, -1, 0.25],
            [-0.1, -1, 0.12],
        ],
        hooves: [
            [-0.17, 0, 0.1],
            [0.16, 0, -0.12],
        ],
        folded: [0, 0],
        splay: 1,
    },
    clawing: {
        hips: [0, 1.04, -0.1],
        lean: { hips: 0, chest: 0.22, neck: 0.3 },
        roll: -0.1,
        head: { pitch: 0.1, yaw: 0, roll: 0.22 },
        gape: 0.62,
        claws: [
            [-0.4, 1.66, 0.74],
            [0.36, 1.18, 0.78],
        ],
        upper: [
            [-0.85, 0.12, 0.5],
            [0.75, -0.5, 0.45],
        ],
        pointing: [
            [0.35, 0.1, 0.9],
            [-0.3, -0.1, 0.9],
        ],
        hooves: [
            [-0.18, 0, 0.16],
            [0.17, 0, -0.16],
        ],
        folded: [0, 0],
        splay: 1,
    },
    stalking: {
        hips: [0, 0.925, -0.52],
        lean: { hips: 1.5, chest: 1.72, neck: 1.45 },
        roll: 0.1,
        head: { pitch: 0.2, yaw: 0.06, roll: -0.2 },
        gape: 0.25,
        claws: [
            [-0.4, 0, 0.56],
            [0.36, 0, 0.1],
        ],
        upper: [
            [-0.85, 0.34, 0],
            [0.8, 0.36, -0.3],
        ],
        pointing: [
            [0.05, -1, 0.14],
            [-0.05, -1, 0.05],
        ],
        hooves: [
            [-0.18, 0, -0.62],
            [0.18, 0, -0.3],
        ],
        folded: [0, 0],
        splay: 1,
    },
};

/** How high the horn of one that has reared up stands, at most. */
export const goatHeight = 2.65;

/** A stone as it is once the piece it belongs to stands so. */
const stood = (stone: Stone, { at, turn }: PieceStance): Stone => ({
    ...stone,
    planes: stone.planes.map(({ facing, reach }) => {
        const { x, y, z } = new Vector3(...facing).applyQuaternion(turn);
        const turned: Vec3 = [x, y, z];
        return { facing: turned, reach: reach + dot(turned, at) };
    }),
});

/** A goat of hell, its hooves at the origin, facing +z. */
export const drawCutGoat = (mesh: MeshBatcher, pose: GoatPose): void => {
    for (const stuff of ['stone', 'teeth', 'eyes'] as const)
        mesh.faceted(goatStuffs[stuff], `cutGoat:${pose}:${stuff}`, () => {
            const stance = goatStance(goatHolds[pose]);
            return meshStones(
                goatCuts().flatMap((cut) => {
                    const standing = stance.get(cut.piece);
                    return cut.stuff === stuff && standing ? cut.stones.map((stone) => stood(stone, standing)) : [];
                }),
            );
        });
};
