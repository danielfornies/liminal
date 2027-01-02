import type { WearState } from '../../design/wear';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { Skin } from '../Skin';
import { layCracks, layTeeth, type PaneState, strewGlass } from './shatteredGlass';

/**
 * A car of a metro train, as they were built for half a century: a body of bare aluminium 15.3 m long and 2.7 m wide, three pairs of red
 * doors in each side, and a red face where it has a cab. It lies along z round its own middle, on rails whose tops are at 0.
 */
export const metroCar = {
    half: 7.65,
    /** Half its width, where it is widest. */
    wide: 1.36,
    floor: 1.02,
    ceiling: 3.14,
    /** The middles of its doors, and half how wide they are and how high. */
    doors: [-5, 0, 5],
    doorHalf: 0.65,
    doorTop: 2.98,
    /** The way through to the next car: half its width, and its top. */
    gangway: { half: 0.43, top: 2.98 },
    rails: 0.72,
} as const;

/** What an end of a car has: a cab, or a way through to the next. */
export type CarEnd = 'cab' | 'gangway';

/**
 * A car by its ends, towards −z and +z, and what stands open of it: the one of its `doors` on either side that does, towards −x and +x, by
 * where its middle is, and the ways through at its ends.
 */
export type CarForm = {
    ends: readonly [CarEnd, CarEnd];
    open: readonly [number | undefined, number | undefined];
    through: readonly [boolean, boolean];
    /** How far gone it is, and which of a few cars so far gone: each has its own windows out and its own seats torn. */
    wear: WearState;
    look: number;
};

/** How many cars there are of each kind of wear. */
export const carLooks = 3;

/** The odds in a car so far gone that a pane is cracked or out of its frame, that a seat has lost its cushion, and that a strap is down. */
const carWear: Record<WearState, { cracked: number; broken: number; torn: number; strapless: number }> = {
    kept: { cracked: 0, broken: 0, torn: 0, strapless: 0 },
    tired: { cracked: 0.05, broken: 0, torn: 0.03, strapless: 0.06 },
    left: { cracked: 0.2, broken: 0.16, torn: 0.16, strapless: 0.3 },
    wrecked: { cracked: 0.22, broken: 0.52, torn: 0.42, strapless: 0.66 },
};

const ways = [-1, 1] as const;
const { half, floor, doors, doorHalf, doorTop, gangway } = metroCar;
const [metal, red, lining]: MaterialKey[] = ['trainMetal', 'trainRed', 'trainLining'];

/** How wide the body is at each height, from the foot of its side to the middle of its roof. */
const section: readonly Vec2[] = [
    [1.28, 0.82],
    [1.33, 0.99],
    [1.36, 1.45],
    [1.355, 1.86],
    [1.325, 2.72],
    [1.29, doorTop],
    [1.19, 3.17],
    [0.93, 3.34],
    [0.5, 3.43],
    [0, 3.46],
];
const windowRow = 3;
const doorRows: Vec2 = [1, 5];

const widthAt = (high: number): number => {
    const index = Math.max(0, section.findIndex(([, at]) => at >= high) - 1);
    const [a, b] = [section[index], section[index + 1]];
    return lerp(a[0], b[0], (high - a[1]) / (b[1] - a[1]));
};

/** The windows between the doors, two to a bay, and a small one past the last door at either end. */
const windowsOf = (): Vec2[] => {
    const bays = [-3.95, -2.15, 1.05, 2.85].map(
        (from): Vec2 => [from, from + (from === -3.95 || from === 1.05 ? 1.1 : 1.1)],
    );
    return [[-6.95, -6.05], ...bays, [6.05, 6.95]];
};
const windows = windowsOf();

const doorSpans = doors.map((at): Vec2 => [at - doorHalf, at + doorHalf]);
const within = (at: number, spans: readonly Vec2[]): boolean => spans.some(([from, to]) => at > from && at < to);

/** The places along the car where something in its side begins or ends. */
const stations = [-half, -half + 0.35, ...[...windows, ...doorSpans].flat(), half - 0.35, half].sort((a, b) => a - b);

/** How much narrower the body is at an end with a cab than in the middle. */
const drawnIn = (z: number, { ends }: CarForm): number => {
    const end = z < 0 ? ends[0] : ends[1];
    return Math.abs(z) > half - 0.01 && end === 'cab' ? 0.93 : 1;
};

const at = (way: number, [x, y]: Vec2, z: number, form: CarForm): Vec3 => {
    const share = drawnIn(z, form);
    return [way * x * share, lerp(1.9, y, lerp(1, share, 0.5)), z];
};

const drawShell = (skin: Skin, form: CarForm): void => {
    const isCut = (row: number, z: number): boolean =>
        (row === windowRow && within(z, windows)) || (row >= doorRows[0] && row < doorRows[1] && within(z, doorSpans));
    for (const way of ways) {
        const middle = (place: number): number => (stations[place] + stations[place + 1]) / 2;
        skin.sheet(
            (row, place) => (isCut(row, middle(place)) ? undefined : row >= 6 ? 'trainRoof' : metal),
            section.map((point) => stations.map((z) => at(way, point, z, form))),
            { towards: [way, 0.3, 0] },
        );
        const inner = section
            .filter(([, y]) => y >= 0.99)
            .map(([x, y]): Vec2 => [Math.max(0, x - 0.07), y < 1 ? floor : Math.min(metroCar.ceiling, y)]);
        const inside = stations.map((z) => Math.max(-half + 0.06, Math.min(half - 0.06, z)));
        skin.sheet(
            (row, place) => (isCut(row + 1, middle(place)) ? undefined : lining),
            inner.map(([x, y]) => inside.map((z): Vec3 => [way * x, y, z])),
            { towards: [-way, -0.3, 0] },
        );
        // The pressed ribs along its side, under the windows.
        const bays = stations.slice(1, -1).flatMap((from, index): Vec2[] => {
            const to = stations[index + 2];
            return within((from + to) / 2, doorSpans) ? [] : [[from, to]];
        });
        for (const y of [1.08, 1.2, 1.32, 1.44, 1.56, 1.68])
            for (const [from, to] of bays) {
                const x = way * widthAt(y);
                skin.box(metal, [Math.min(x, x + way * 0.016), y, from], [Math.max(x, x + way * 0.016), y + 0.035, to]);
            }
        // A gutter over the doors.
        const gutter = way * 1.28;
        skin.box(
            'metalDark',
            [Math.min(gutter, gutter + way * 0.03), 3.02, -half + 0.4],
            [Math.max(gutter, gutter + way * 0.03), 3.05, half - 0.4],
        );
    }
    skin.face(
        'trainFloor',
        [
            [-1.27, floor, -half],
            [1.27, floor, -half],
            [1.27, floor, half],
            [-1.27, floor, half],
        ],
        [0, 1, 0],
    );
    skin.face(
        'metalDark',
        [
            [-1.28, 0.82, -half],
            [1.28, 0.82, -half],
            [1.28, 0.82, half],
            [-1.28, 0.82, half],
        ],
        [0, -1, 0],
    );
};

/** A pane in a frame of black rubber, in the side of the car between `from` and `to`, seen from both sides. */
const drawPane = (
    skin: Skin,
    way: number,
    [from, to]: Vec2,
    [low, high]: Vec2,
    { aside = 0, state, random }: { aside?: number; state: PaneState; random: SeededRandom },
): void => {
    const edge = 0.045;
    const face = (y: number): number => way * (widthAt(y) - aside);
    const corner = (y: number, z: number, out: number): Vec3 => [face(y) + way * out, y, z];
    const glass: Vec3[] = [
        corner(low, from, -0.03),
        corner(low, to, -0.03),
        corner(high, to, -0.03),
        corner(high, from, -0.03),
    ];
    const inGlass = (along: number, up: number): Vec3 =>
        corner(lerp(low + edge, high - edge, up), lerp(from + edge, to - edge, along), -0.03);
    if (state === 'broken') {
        layTeeth(skin, inGlass, [way, 0, 0], random);
        const middle = (from + to) / 2;
        strewGlass(skin, { middle: [way * 1.02, middle], high: floor, reach: [0.55, 0.9], count: 42 }, random);
        strewGlass(skin, { middle: [way * 1.62, middle], high: 0.01, reach: [0.4, 0.8], count: 26 }, random);
    } else skin.face('trainGlass', glass, [way, 0, 0]);
    if (state === 'cracked') layCracks(skin, inGlass, random);
    const bar = (a: Vec2, b: Vec2, c: Vec2, d: Vec2): void => {
        for (const [out, towards] of [
            [0.008, way],
            [-0.078, -way],
        ])
            skin.face(
                'rubber',
                [a, b, c, d].map(([y, z]) => corner(y, z, out)),
                [towards, 0, 0],
            );
    };
    bar([low, from], [low, to], [low + edge, to], [low + edge, from]);
    bar([high - edge, from], [high - edge, to], [high, to], [high, from]);
    bar([low, from], [low, from + edge], [high, from + edge], [high, from]);
    bar([low, to - edge], [low, to], [high, to], [high, to - edge]);
    for (const [y, towards] of [
        [low + edge, 1],
        [high - edge, -1],
    ])
        skin.face(
            'rubber',
            [corner(y, from, 0.008), corner(y, to, 0.008), corner(y, to, -0.078), corner(y, from, -0.078)],
            [0, towards, 0],
        );
    for (const [z, towards] of [
        [from + edge, 1],
        [to - edge, -1],
    ])
        skin.face(
            'rubber',
            [corner(low, z, 0.008), corner(high, z, 0.008), corner(high, z, -0.078), corner(low, z, -0.078)],
            [0, 0, towards],
        );
};

/** What has become of the next pane of a car. */
const paneOf = ({ wear }: CarForm, random: SeededRandom): { state: PaneState; random: SeededRandom } => {
    const { cracked, broken } = carWear[wear];
    return { state: random.weighted({ whole: 1 - cracked - broken, cracked, broken }), random };
};

/** The doors, two leaves to each, let back a little into the side, and those drawn away into it where they stand `open`. */
const drawDoors = (skin: Skin, form: CarForm, random: SeededRandom): void => {
    const { open } = form;
    const [low, high] = [0.99, doorTop];
    const [sill, head] = [1.86, 2.72];
    for (const way of ways)
        for (const middle of doors) {
            // The frame it slides in, through the thickness of the side.
            const frame = (y: number, out: number, z: number): Vec3 => [way * (widthAt(y) + out), y, z];
            const heights = [low, 1.45, sill, head, high];
            for (const side of ways)
                skin.sheet(
                    'metalDark',
                    heights.map((y) => [0, -0.07].map((out) => frame(y, out, middle + side * doorHalf))),
                    { towards: [0, 0, -side] },
                );
            skin.face(
                'metalDark',
                [
                    frame(high, 0, middle - doorHalf),
                    frame(high, 0, middle + doorHalf),
                    frame(high, -0.07, middle + doorHalf),
                    frame(high, -0.07, middle - doorHalf),
                ],
                [0, -1, 0],
            );
            skin.box(
                'chrome',
                [way > 0 ? 1.2 : -1.35, floor - 0.02, middle - doorHalf],
                [way > 0 ? 1.35 : -1.2, floor + 0.006, middle + doorHalf],
            );
            if (open[way < 0 ? 0 : 1] === middle) {
                // A hand's breadth of each leaf still shows.
                for (const side of ways)
                    skin.sheet(
                        red,
                        heights.map((y) => [doorHalf - 0.06, doorHalf].map((z) => frame(y, -0.035, middle + side * z))),
                        { towards: [way, 0, 0] },
                    );
                continue;
            }
            for (const side of ways) {
                const [from, to] = [0.008, doorHalf].map((z) => middle + side * z);
                const [near, far] = [Math.min(from, to), Math.max(from, to)];
                const pane: Vec2 = [near + 0.11, far - 0.11];
                const along = [near, ...pane, far];
                for (const [out, paint, towards] of [
                    [-0.025, red, way],
                    [-0.06, lining, -way],
                ] as const)
                    skin.sheet(
                        (row, place) => (row === 2 && place === 1 ? undefined : paint),
                        heights.map((y) => along.map((z) => frame(y, out, z))),
                        { towards: [towards, 0, 0] },
                    );
                drawPane(skin, way, pane, [sill, head], { aside: 0.02, ...paneOf(form, random) });
            }
            skin.box(
                'rubber',
                [way > 0 ? 1.27 : -1.33, low, middle - 0.012],
                [way > 0 ? 1.33 : -1.27, 2.1, middle + 0.012],
            );
        }
};

/** The face of an end with a cab, towards `way`: a red mask with a door in its middle between two windows, and its lamps. */
const drawCab = (skin: Skin, way: number, form: CarForm): void => {
    const z = way * half;
    const outline = [
        ...section.map((point) => at(1, point, z, form)),
        ...[...section].reverse().map((point) => at(-1, point, z, form)),
    ];
    skin.face(red, outline, [0, 0, way]);
    skin.face(
        lining,
        outline
            .map(([x, y]): Vec3 => [x * 0.94, Math.min(y, metroCar.ceiling), z - way * 1.55])
            .filter(([, y]) => y > floor - 0.1)
            .map(([x, y, at]): Vec3 => [x, Math.max(y, floor), at]),
        [0, 0, -way],
    );
    const slab = (material: MaterialKey, [x0, x1]: Vec2, [y0, y1]: Vec2, [near, far]: Vec2): void =>
        skin.box(
            material,
            [x0, y0, Math.min(z + way * near, z + way * far)],
            [x1, y1, Math.max(z + way * near, z + way * far)],
        );
    // Two windows and the one in the door between them, in one black band.
    slab('rubber', [-1.12, 1.12], [1.88, 2.9], [0, 0.012]);
    for (const [from, to] of [
        [-1.07, -0.46],
        [0.46, 1.07],
        [-0.27, 0.27],
    ])
        slab('airframePane', [from, to], [1.95, 2.83], [0.01, 0.02]);
    slab(red, [-0.4, -0.33], [0.99, 3], [0, 0.03]);
    slab(red, [0.33, 0.4], [0.99, 3], [0, 0.03]);
    slab('metalDark', [-0.33, 0.33], [1, 1.016], [0, 0.02]);
    slab('chrome', [0.24, 0.27], [1.5, 1.8], [0.01, 0.05]);
    slab('screen', [-0.42, 0.42], [3.03, 3.2], [0, 0.014]);
    for (const side of ways) {
        // A wiper on each window, a rail to climb up by, and a pair of lamps.
        skin.rod(
            'metalDark',
            [side * 0.77, 1.93, z + way * 0.035],
            [side * 0.95, 2.5, z + way * 0.035],
            [0.01, 0.007],
            6,
        );
        skin.rod('chrome', [side * 1.17, 1.15, z + way * 0.05], [side * 1.14, 2.1, z + way * 0.05], [0.014, 0.014], 8);
        skin.rod('chrome', [side * 0.86, 1.42, z], [side * 0.86, 1.42, z + way * 0.035], [0.125, 0.12], 20);
        skin.rod(
            'trainLens',
            [side * 0.86, 1.42, z + way * 0.03],
            [side * 0.86, 1.42, z + way * 0.045],
            [0.1, 0.085],
            20,
        );
        skin.rod('chrome', [side * 0.6, 1.42, z], [side * 0.6, 1.42, z + way * 0.03], [0.075, 0.07], 16);
        skin.rod(
            'trainTail',
            [side * 0.6, 1.42, z + way * 0.025],
            [side * 0.6, 1.42, z + way * 0.04],
            [0.055, 0.05],
            16,
        );
    }
    slab('metalDark', [-1.15, 1.15], [0.8, 0.86], [0, 0.11]);
    slab('metalDark', [-1.15, 1.15], [0.9, 0.96], [0, 0.11]);
    slab('metalPaint', [-0.17, 0.17], [0.42, 0.74], [-0.2, 0.22]);
    slab('metalDark', [-0.22, 0.22], [0.38, 0.78], [0.2, 0.3]);
    for (const x of [-0.5, 0.5]) skin.rod('rubber', [x, 0.78, z], [x * 0.9, 0.5, z + way * 0.16], [0.022, 0.022], 7);
};

/** An end that joins on to the next car: its plate, and folds of rubber round the way through, its door shut where it is not `isThrough`. */
const drawGangway = (skin: Skin, way: number, isThrough: boolean): void => {
    const z = way * half;
    const heights = section.map(([, y]) => y);
    for (const [material, off, towards] of [
        [metal, 0, way],
        [lining, -0.06, -way],
    ] as const)
        for (const side of ways)
            skin.sheet(
                material,
                heights.map((y, index): Vec3[] => {
                    const x = section[index][0];
                    return [
                        [side * (y > gangway.top + 0.01 ? 0 : Math.min(gangway.half, x)), y, z + way * off],
                        [side * x, y, z + way * off],
                    ];
                }),
                { towards: [0, 0, towards] },
            );
    for (let fold = 0; fold < 4; fold++) {
        const [from, to] = [0.01 + fold * 0.085, 0.07 + fold * 0.085].map((out) => z + way * out);
        const swell = fold % 2 ? 0.05 : 0.11;
        const [near, far] = [Math.min(from, to), Math.max(from, to)];
        for (const side of ways) {
            const [x0, x1] = [side * gangway.half, side * (gangway.half + swell)];
            skin.box('rubber', [Math.min(x0, x1), floor - 0.1, near], [Math.max(x0, x1), gangway.top + 0.08, far]);
        }
        skin.box('rubber', [-gangway.half, gangway.top, near], [gangway.half, gangway.top + swell, far]);
    }
    const plate = [z - way * 0.1, z + way * 0.35];
    skin.box(
        'metalPaint',
        [-gangway.half, floor - 0.04, Math.min(...plate)],
        [gangway.half, floor + 0.008, Math.max(...plate)],
    );
    skin.rod('metalDark', [0, 0.6, z - way * 0.3], [0, 0.6, z + way * 0.35], [0.09, 0.09], 10);
    if (isThrough) return;

    const at = z - way * 0.03;
    for (const [off, towards] of [
        [0.02, way],
        [-0.02, -way],
    ]) {
        const face = at + way * off;
        skin.face(
            red,
            [
                [-gangway.half, floor, face],
                [gangway.half, floor, face],
                [gangway.half, 1.9, face],
                [-gangway.half, 1.9, face],
            ],
            [0, 0, towards],
        );
        skin.face(
            'trainGlass',
            [
                [-gangway.half, 1.9, face],
                [gangway.half, 1.9, face],
                [gangway.half, 2.7, face],
                [-gangway.half, 2.7, face],
            ],
            [0, 0, towards],
        );
        skin.face(
            red,
            [
                [-gangway.half, 2.7, face],
                [gangway.half, 2.7, face],
                [gangway.half, gangway.top, face],
                [-gangway.half, gangway.top, face],
            ],
            [0, 0, towards],
        );
    }
};

/** The trucks it runs on, and the boxes slung between them under its floor. */
const drawUnderneath = (skin: Skin): void => {
    const wheel = 0.42;
    for (const truck of [-5.1, 5.1]) {
        for (const axle of [truck - 1.05, truck + 1.05]) {
            skin.rod('metalDark', [-0.95, wheel, axle], [0.95, wheel, axle], [0.07, 0.07], 10);
            for (const side of ways) {
                const x = side * metroCar.rails;
                skin.rod(
                    'railIron',
                    [x - side * 0.05, wheel, axle],
                    [x + side * 0.065, wheel, axle],
                    [wheel, wheel],
                    28,
                );
                skin.rod(
                    'railIron',
                    [x - side * 0.08, wheel, axle],
                    [x - side * 0.05, wheel, axle],
                    [wheel + 0.03, wheel + 0.03],
                    28,
                );
                skin.box(
                    'metalDark',
                    [Math.min(side * 0.86, side * 1.04), 0.27, axle - 0.15],
                    [Math.max(side * 0.86, side * 1.04), 0.58, axle + 0.15],
                );
            }
        }
        for (const side of ways) {
            const [x0, x1] = [Math.min(side * 0.88, side * 1.02), Math.max(side * 0.88, side * 1.02)];
            skin.box('metalDark', [x0, 0.44, truck - 1.3], [x1, 0.62, truck + 1.3]);
            skin.box('metalDark', [x0, 0.28, truck - 0.42], [x1, 0.46, truck + 0.42]);
            for (const spring of [-0.22, 0.22])
                skin.rod(
                    'rubber',
                    [side * 0.95, 0.6, truck + spring],
                    [side * 0.95, 0.84, truck + spring],
                    [0.1, 0.1],
                    12,
                );
            skin.rod('metalPaint', [side * 1.07, 0.35, truck - 0.9], [side * 1.07, 0.78, truck - 0.5], [0.03, 0.03], 7);
            // The shoe that rides on the third rail.
            skin.box(
                'minePlank',
                [Math.min(side * 1.04, side * 1.14), 0.22, truck - 0.35],
                [Math.max(side * 1.04, side * 1.14), 0.32, truck + 0.35],
            );
        }
        skin.box('metalDark', [-0.55, 0.3, truck - 0.35], [0.55, 0.78, truck + 0.35]);
    }
    for (const [x0, x1, from, to, low, paint] of [
        [0.35, 1.2, -3.1, -1.3, 0.34, 'metalDark'],
        [0.35, 1.2, -1.1, 0.5, 0.42, 'metalPaint'],
        [0.35, 1.2, 0.75, 3.1, 0.3, 'metalDark'],
        [-1.2, -0.35, -3.1, -0.6, 0.38, 'metalPaint'],
        [-1.2, -0.35, -0.4, 1.1, 0.32, 'metalDark'],
        [-1.2, -0.35, 1.3, 3.1, 0.42, 'metalDark'],
    ] as const) {
        skin.box(paint, [x0, low, from], [x1, 0.82, to]);
        const face = x1 > 0 ? x1 : x0;
        for (let z = from + 0.3; z < to - 0.1; z += 0.45)
            skin.box('metalDark', [face - 0.008, low + 0.08, z], [face + 0.008, low + 0.1, z + 0.2]);
    }
    for (const side of ways) skin.rod('metalDark', [side * 0.25, 0.7, -4], [side * 0.25, 0.7, 4], [0.035, 0.035], 8);
};

/** The long benches along its sides, a screen and a pole at either end of each, rails overhead and straps hanging from them. */
export const benches: readonly Vec2[] = [
    [-7.15, -5.85],
    [-4.15, -0.85],
    [0.85, 4.15],
    [5.85, 7.15],
];

const drawInside = (skin: Skin, { ends, open, wear }: CarForm, random: SeededRandom): void => {
    const { torn, strapless } = carWear[wear];
    const isShort = (z: number): boolean => (z < 0 ? ends[0] : ends[1]) === 'cab' && Math.abs(z) > 5.5;
    for (const way of ways) {
        for (const [from, to] of benches) {
            if (isShort((from + to) / 2)) continue;

            const seats = Math.round((to - from) / 0.47);
            for (let seat = 0; seat < seats; seat++) {
                const [a, b] = [seat, seat + 1].map((index) => lerp(from, to, index / seats));
                const box = (x0: number, x1: number, [y0, y1]: Vec2, material: MaterialKey): void =>
                    skin.box(
                        material,
                        [Math.min(way * x0, way * x1), y0, a + 0.012],
                        [Math.max(way * x0, way * x1), y1, b - 0.012],
                    );
                // Torn out, a seat shows the board it was on.
                if (random.chance(torn)) box(0.85, 1.28, [floor + 0.36, floor + 0.375], 'minePlank');
                else box(0.83, 1.28, [floor + 0.36, floor + 0.46], 'trainSeat');
                box(1.18, 1.285, [floor + 0.46, floor + 0.86], random.chance(torn * 0.4) ? 'metalDark' : 'trainSeat');
            }
            skin.box(lining, [way > 0 ? 0.92 : -1.285, floor, from], [way > 0 ? 1.285 : -0.92, floor + 0.36, to]);
            for (const z of [from - 0.03, to + 0.03]) {
                if (Math.abs(z) > 7) continue;
                skin.box(
                    lining,
                    [way > 0 ? 0.84 : -1.285, floor, z - 0.015],
                    [way > 0 ? 1.285 : -0.84, floor + 0.95, z + 0.015],
                );
                skin.rod(
                    'chrome',
                    [way * 0.82, floor, z],
                    [way * 0.82, metroCar.ceiling - 0.04, z],
                    [0.018, 0.018],
                    10,
                );
            }
        }
        skin.rod('chrome', [way * 0.72, 2.9, -5.9], [way * 0.72, 2.9, 5.9], [0.016, 0.016], 8);
        for (let z = -3.9; z < 4; z += 0.52) {
            if (Math.abs(z) < 0.7 || random.chance(strapless)) continue;
            skin.rod('trainLining', [way * 0.72, 2.9, z], [way * 0.72, 2.72, z], [0.012, 0.012], 6);
            for (const [y, tall, deep] of [
                [2.71, 0.018, 0.13],
                [2.6, 0.018, 0.13],
            ])
                skin.box(
                    'trainLining',
                    [way * 0.72 - 0.009, y, z - deep / 2],
                    [way * 0.72 + 0.009, y + tall, z + deep / 2],
                );
            for (const side of ways)
                skin.box(
                    'trainLining',
                    [way * 0.72 - 0.009, 2.6, z + side * 0.06 - 0.009],
                    [way * 0.72 + 0.009, 2.72, z + side * 0.06 + 0.009],
                );
        }
    }
    for (const z of doors.filter((door) => !open.includes(door)))
        skin.rod('chrome', [0, floor, z], [0, metroCar.ceiling, z], [0.02, 0.02], 10);
    skin.box('trainLining', [-0.2, metroCar.ceiling - 0.035, -7], [0.2, metroCar.ceiling - 0.005, 7]);
};

const drawRoof = (skin: Skin): void => {
    for (const z of [-4.4, 0, 4.4]) {
        skin.box('trainRoof', [-0.62, 3.4, z - 1.05], [0.62, 3.56, z + 1.05]);
        for (let slot = -0.9; slot < 0.9; slot += 0.16)
            skin.box('metalDark', [-0.63, 3.46, z + slot], [0.63, 3.52, z + slot + 0.05]);
    }
};

/** What the paint and the metal of a car turn to once it has been left. */
const worn: Partial<Record<MaterialKey, MaterialKey>> = {
    trainMetal: 'trainMetalWorn',
    trainRed: 'trainRedWorn',
    trainLining: 'trainLiningWorn',
};

const made = new Map<string, Skin>();

export const carSkin = (form: CarForm): Skin => {
    const name = carName(form);
    const known = made.get(name);
    if (known) return known;

    const skin = new Skin();
    drawShell(skin, form);
    const random = new SeededRandom(hash('metro car', form.wear, form.look));
    for (const way of ways) for (const span of windows) drawPane(skin, way, span, [1.86, 2.72], paneOf(form, random));
    drawDoors(skin, form, random);
    for (const [index, way] of ways.entries())
        if (form.ends[index] === 'cab') drawCab(skin, way, form);
        else drawGangway(skin, way, form.through[index]);
    drawUnderneath(skin);
    drawInside(skin, form, random);
    drawRoof(skin);
    if (form.wear === 'left' || form.wear === 'wrecked') skin.repaint(worn);
    made.set(name, skin);
    return skin;
};

export const carName = ({ ends, open, through, wear, look }: CarForm): string =>
    [ends.join(), open.join(), through.join(), wear, look].join(':');
