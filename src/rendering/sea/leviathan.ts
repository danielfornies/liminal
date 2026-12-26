import type { BufferGeometry } from 'three';
import { mirrored, splinter } from '../../construction/elements/carving';
import { lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { bodyThrough, curveThrough, eyeshine, faceted, geometryOf, type Part, shard } from './swimmerParts';

/**
 * What lives in the abyss: a shark gone wrong, starved thin and all blades. Its skull is a wedge run back into two of them,
 * with its eyes sunk underneath, and its back a saw of plates and spines. Its fins are scythes, the bones run out past the
 * skin, and its lower jaw is parted down the middle, each half its own hook.
 */

/** Where its lower jaw turns, and how far its mouth reaches. */
export const jaws = { hinge: 0.366, tip: 0.472 };

/** How pale its hide is, its plates' edges and spines, its teeth, and the inside of its mouth, which gives back nothing. */
const pales = { hide: 0.42, blade: 0.62, teeth: 1, mouth: 0 };

/** Where the arms of its front fins are rooted. They beat from there. */
const shoulder: Vec3 = [0.03, -0.01, 0.17];

/** A number from 0 to 1 of its own for each blade of a row. */
const ownOf = (row: string, index: number): number => hashUnit(46, index, 0, 'leviathan', row);

/** Its trunk: plates that each stand out at the back over the next, on a body with an edge along its back and belly. */
const trunk = (): Part => {
    const cuts: readonly (readonly [along: number, wide: number, over: number, under: number])[] = [
        [0.36, 0.02, 0.024, 0.018],
        [0.29, 0.026, 0.034, 0.03],
        [0.2, 0.036, 0.055, 0.042],
        [0.1, 0.035, 0.056, 0.046],
        [0, 0.028, 0.044, 0.036],
        [-0.12, 0.018, 0.03, 0.024],
        [-0.25, 0.0105, 0.02, 0.0155],
        [-0.37, 0.006, 0.013, 0.0105],
        [-0.47, 0.003, 0.006, 0.005],
    ];
    const [wide, over, under] = ([1, 2, 3] as const).map((column) =>
        curveThrough(
            cuts.map(([along]) => along),
            cuts.map((cut) => cut[column]),
        ),
    );
    const plates = 15;
    const edgeAt = (plate: number): number =>
        lerp(0.36, -0.47, (plate + 0.75 * (plate % plates && ownOf('plate', plate) - 0.5)) / plates);
    const rounds = Array.from({ length: plates }, (_, plate) => {
        const [front, rear] = [edgeAt(plate), edgeAt(plate + 1) + 0.0015];
        const stands = 1.03 + 0.13 * ownOf('stands', plate);
        return ([[front, 0.93] as const, [rear, stands] as const] as const).map(
            ([along, out]) => [along, wide(along) * out, over(along) * out, under(along) * out] as const,
        );
    }).flat();
    return faceted(
        bodyThrough([[0.362, 0, 0, 0], ...rounds, [-0.475, 0, 0, 0]], {
            sides: 12,
            steps: 1,
            pale: (_, up) => lerp(pales.blade, pales.hide, Math.abs(up)),
            // Drawn in between its back and its flanks, so that both are edges.
            swells: (_, up) => (Math.abs(up) > 0.4 && Math.abs(up) < 0.9 ? -0.2 : 0),
        }),
    );
};

/** The spines of its back, raked, long and short by turns, with one great torn sail among them, and the barbs under it. */
const spines = (): Part[] => {
    const back = Array.from({ length: 19 }, (_, index) => {
        const along = lerp(0.285, -0.4, index / 18);
        const high = lerp(0.036, 0.008, Math.max(0, (0.12 - along) / 0.52));
        const long = (0.024 + 0.05 * ownOf('back', index) ** 2) * lerp(1, 0.55, index / 18);
        return [
            [0, high * 0.6, along + 0.014],
            [0, high * 0.6, along - 0.012],
            [0.0032, high * 0.8, along],
            [-0.0032, high * 0.8, along],
            [0, high + long, along - 0.03 - long * 0.8],
        ] satisfies Vec3[];
    });
    const sail: Vec3[][] = [
        [
            [0, 0.04, 0.17],
            [0, 0.03, 0.05],
            [0.006, 0.05, 0.1],
            [-0.006, 0.05, 0.1],
            [0, 0.215, -0.045],
        ],
        [
            [0, 0.04, 0.09],
            [0, 0.03, -0.01],
            [0.005, 0.045, 0.04],
            [-0.005, 0.045, 0.04],
            [0, 0.135, -0.085],
        ],
        [
            [0, 0.035, 0.03],
            [0, 0.02, -0.05],
            [0.004, 0.035, -0.01],
            [-0.004, 0.035, -0.01],
            [0, 0.088, -0.115],
        ],
    ];
    const barbs = Array.from({ length: 8 }, (_, index) => {
        const along = lerp(0.24, -0.24, index / 7);
        const low = -lerp(0.036, 0.012, index / 7);
        return splinter([0, low, along], [0, low - 0.014 - 0.022 * ownOf('belly', index), along - 0.045], 0.0045);
    });
    return [...back, ...sail, ...barbs].map((stone) => shard(stone, pales.blade));
};

/** Its gills: plates that stand open behind the skull, one behind the other, with the dark between them. */
const gills = (): Part[] =>
    mirrored(
        Array.from({ length: 6 }, (_, index) => {
            const along = 0.315 - index * 0.021;
            const reach = 0.026 + index * 0.0024;
            return [
                [reach * 0.8, 0.026, along],
                [reach * 0.8, -0.022, along - 0.004],
                [reach * 0.7, 0.002, along - 0.012],
                [reach + 0.021, 0.016 - index * 0.002, along - 0.032],
                [reach + 0.014, -0.022, along - 0.038],
            ] satisfies Vec3[];
        }),
    ).map((stone) => shard(stone, pales.blade));

/**
 * The upper part of its skull: a snout like a ploughshare that runs out over its mouth, and
 * a blade swept back from either side of its brow, as if the head of a hammerhead had been broken backwards.
 */
const skull = (): Part[] => [
    shard(
        [
            [0, 0.011, 0.5],
            [0.007, 0.008, 0.49],
            [-0.007, 0.008, 0.49],
            [0.0125, 0.001, 0.462],
            [-0.0125, 0.001, 0.462],
            [0.029, 0.012, 0.405],
            [-0.029, 0.012, 0.405],
            [0.03, 0, 0.375],
            [-0.03, 0, 0.375],
            [0, 0.024, 0.45],
            [0, 0.041, 0.365],
            [0.026, 0.016, 0.31],
            [-0.026, 0.016, 0.31],
            [0, 0.034, 0.29],
        ],
        pales.hide,
    ),
    ...[
        ...mirrored([
            [
                [0.017, 0.016, 0.432],
                [0.024, 0.005, 0.39],
                [0.022, 0.021, 0.352],
                [0.024, 0.006, 0.34],
                [0.058, 0.013, 0.352],
                [0.092, 0.002, 0.268],
            ],
            [
                [0.024, 0.004, 0.36],
                [0.024, -0.006, 0.335],
                [0.03, 0.004, 0.32],
                [0.062, -0.016, 0.27],
            ],
        ]),
        // What was the crest of it, broken off low.
        [
            [0, 0.03, 0.4],
            [0.005, 0.03, 0.36],
            [-0.005, 0.03, 0.36],
            [0, 0.026, 0.3],
            [0, 0.066, 0.292],
        ] satisfies Vec3[],
    ].map((stone) => shard(stone, pales.blade)),
    // The roof of its mouth.
    shard(
        [
            [0, -0.0005, 0.46],
            [0.0255, -0.002, 0.388],
            [-0.0255, -0.002, 0.388],
            [0.02, -0.003, 0.34],
            [-0.02, -0.003, 0.34],
            [0, 0.006, 0.4],
        ],
        pales.mouth,
    ),
];

/** Two slits of eyes under either blade of its brow, looking ahead, the second smaller than the first and further out. */
const eyes = (): Part[] =>
    mirrored([
        [
            [0.0325, 0.0002, 0.3755],
            [0.0455, 0.0066, 0.362],
            [0.0385, 0.0018, 0.367],
            [0.0375, 0.0042, 0.367],
            [0.0385, 0.0036, 0.35],
        ],
        [
            [0.0485, 0.0032, 0.3555],
            [0.0565, 0.0076, 0.346],
            [0.0525, 0.0042, 0.35],
            [0.0518, 0.0058, 0.35],
            [0.0525, 0.0052, 0.338],
        ],
    ]).map((stone) => shard(stone, eyeshine));

/** A part of its lower jaw, which drops as its mouth opens, the more the further it lies from the hinge. */
const gaping = (part: Part): Part => ({
    ...part,
    skins: part.skins.map(([pale], index): Vec2 => [pale, Math.min(0, jaws.hinge - part.points[index][2])]),
});

/** Either half of its lower jaw, a hook with a spur where it turns, dark on the inside. */
const mandibles = (): Part[] => [
    ...mirrored([
        [
            [0.036, -0.002, 0.342],
            [0.031, -0.01, 0.39],
            [0.034, -0.026, 0.365],
            [0.02, -0.02, 0.365],
            [0.019, -0.033, 0.43],
            [0.008, -0.022, 0.464],
            [0.005, -0.006, 0.472],
            [0.0145, -0.014, 0.435],
        ],
        splinter([0.033, -0.02, 0.37], [0.05, -0.05, 0.295], 0.008),
        splinter([0.019, -0.028, 0.425], [0.024, -0.056, 0.385], 0.005),
    ]).map((stone) => gaping(shard(stone, pales.hide))),
    ...mirrored([
        [
            [0.028, -0.0085, 0.385],
            [0.016, -0.019, 0.37],
            [0.004, -0.009, 0.46],
            [0.0125, -0.0125, 0.435],
            [0.009, -0.022, 0.435],
        ],
    ]).map((stone) => gaping(shard(stone, pales.mouth))),
];

/** Its teeth, needles of every length, too long for its mouth to close over, and more of them round its throat. */
const teeth = (): Part[] => {
    const rows = (['upper', 'lower'] as const).flatMap((jaw) =>
        ([-1, 1] as const).flatMap((side) =>
            Array.from({ length: 13 }, (_, index) => {
                const t = (index + (jaw === 'upper' ? 0.15 : 0.6)) / 13;
                const own = ownOf(`${jaw} ${side}`, index);
                const long = (0.008 + 0.02 * own ** 1.6) * lerp(0.8, 1.25, t);
                const along = lerp(0.382, 0.466, t);
                const foot: Vec3 =
                    jaw === 'upper'
                        ? [side * lerp(0.0265, 0.007, t), 0.001, along]
                        : [side * lerp(0.0285, 0.0055, t), lerp(-0.011, -0.008, t), along];
                const point: Vec3 = [
                    foot[0] * lerp(1.12, 1.3, own),
                    foot[1] + (jaw === 'upper' ? -long : long),
                    along + (own - 0.7) * 0.012,
                ];
                const tooth = shard(splinter(foot, point, 0.0017), pales.teeth);
                return jaw === 'lower' ? gaping(tooth) : tooth;
            }),
        ),
    );
    const throat = [0, 1].flatMap((ring) =>
        Array.from({ length: 13 }, (_, index) => {
            const turn = ((index + ring / 2) / 13) * Math.PI * 2;
            const [x, y] = [Math.cos(turn), Math.sin(turn)];
            const [reach, long] = [0.0245 - ring * 0.006, 0.45 + 0.35 * ownOf(`throat ${ring}`, index)];
            return shard(
                splinter(
                    [x * reach, y * reach * 0.8 - 0.017, 0.378],
                    [x * reach * (1 - long), y * reach * 0.8 * (1 - long) - 0.017, 0.39],
                    0.0017,
                ),
                pales.teeth,
            );
        }),
    );
    return [...rows, ...throat];
};

/** Its throat, behind the teeth: only black. */
const throat = (): Part =>
    faceted(
        bodyThrough(
            [
                [0.379, 0, 0, 0, -0.017],
                [0.378, 0.031, 0.02, 0.025, -0.017],
                [0.3, 0, 0, 0],
            ],
            { sides: 9, steps: 1, pale: () => pales.mouth },
        ),
    );

/** Its front fins: scythes, each on an arm, with two bones run out of it past the skin. */
const arms = (): Part[] =>
    mirrored([
        [
            [0.022, -0.006, 0.205],
            [0.022, -0.014, 0.135],
            [0.07, 0.006, 0.17],
            [0.066, -0.01, 0.168],
            [0.122, 0.006, 0.152],
            [0.108, -0.004, 0.122],
        ],
        [
            [0.112, 0.008, 0.16],
            [0.1, -0.006, 0.12],
            [0.152, -0.012, 0.118],
            [0.14, -0.022, 0.085],
            [0.175, -0.036, 0.062],
            [0.218, -0.112, -0.085],
        ],
        splinter([0.102, -0.002, 0.128], [0.142, -0.112, -0.045], 0.011),
        splinter([0.08, -0.004, 0.137], [0.088, -0.082, 0.01], 0.0095),
    ]).map((stone) => {
        const part = shard(stone, pales.blade);
        const skins = part.points.map(
            ([x, y, z]): Vec2 => [
                pales.blade,
                Math.max(0, Math.hypot(Math.abs(x) - shoulder[0], y - shoulder[1], z - shoulder[2]) - 0.03),
            ],
        );
        return { ...part, skins };
    });

/** Its small hooks of fins behind, and its tail, all blades. */
const rear = (): Part[] => {
    const hooks = mirrored([
        [
            [0.01, -0.012, -0.08],
            [0.009, -0.014, -0.135],
            [0.04, -0.02, -0.125],
            [0.074, -0.082, -0.255],
        ],
        [
            [0.006, -0.008, -0.2],
            [0.005, -0.009, -0.235],
            [0.02, -0.014, -0.232],
            [0.036, -0.05, -0.315],
        ],
    ]);
    const tail: Vec3[][] = [
        [
            [0, 0.006, -0.35],
            [0, -0.004, -0.46],
            [0.0035, 0.02, -0.42],
            [-0.0035, 0.02, -0.42],
            [0, 0.105, -0.475],
            [0, 0.205, -0.565],
        ],
        [
            [0, 0.004, -0.42],
            [0, -0.003, -0.47],
            [0.0025, 0.01, -0.45],
            [-0.0025, 0.01, -0.45],
            [0, 0.07, -0.545],
        ],
        [
            [0, -0.002, -0.375],
            [0, 0.002, -0.465],
            [0.003, -0.014, -0.43],
            [-0.003, -0.014, -0.43],
            [0, -0.108, -0.535],
        ],
    ];
    return [...hooks, ...tail].map((stone) => shard(stone, pales.blade));
};

export const leviathanGeometry = (): BufferGeometry =>
    geometryOf([
        trunk(),
        ...spines(),
        ...gills(),
        ...skull(),
        ...eyes(),
        ...mandibles(),
        ...teeth(),
        throat(),
        ...arms(),
        ...rear(),
    ]);
