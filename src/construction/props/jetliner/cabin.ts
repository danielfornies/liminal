import type { WearState } from '../../../design/wear';
import type { MaterialKey } from '../../../materials/materialCatalog';
import { lerp } from '../../../shared/math';
import { hash, SeededRandom } from '../../../shared/random';
import type { Vec2, Vec3 } from '../../../types/geometry';
import { Skin } from '../../Skin';
import type { Doorway } from './draw';
import { bodyAt, jetliner, skinAt, turnAtHeight } from './form';

/**
 * The cabin from the shut door of the cockpit to the galley at the back: the way in past the front galley, twenty-eight rows of seats with
 * three on either side of the aisle, and the washrooms and a second galley behind them. What has become of it goes by its
 * {@link WearState}: lockers hanging open, masks let down from over the seats.
 */
export const cabin = {
    from: 4.34,
    to: 31.05,
    /** How thick the wall of the body is. */
    wall: 0.11,
    rows: Array.from({ length: 28 }, (_, row) => 6.98 + row * 0.79),
    seats: [0.64, 1.1, 1.56],
    /** How far from the middle the seats and the galley begin. */
    aisle: 0.41,
    galley: [4.42, 5.95],
    washrooms: [28.95, 29.85],
} as const;

const ways = [-1, 1] as const;
const { floor } = jetliner;
const lining: MaterialKey = 'cabinLining';

const evenly = (from: number, to: number, count: number): number[] =>
    Array.from({ length: count + 1 }, (_, index) => lerp(from, to, index / count));

/** Half the width of the cabin `along` it, `high` over the ground. */
export const cabinHalfAt = (along: number, high: number): number =>
    Math.abs(skinAt(along, turnAtHeight(along, high), -cabin.wall)[0]);

/**
 * Something soft or moulded: rings round a middle line, each with its middle, half its width and half its depth, square at its corners by
 * as little as `round` says, and shut at both ends.
 */
const moulded = (
    skin: Skin,
    material: MaterialKey,
    rings: readonly { at: Vec3; half: number; deep: number; lean?: number }[],
    round = 0.55,
    around = 10,
): void => {
    const square = (value: number): number => Math.sign(value) * Math.abs(value) ** round;
    const rows = rings.map(({ at: [x, y, z], half, deep, lean = 0 }) =>
        evenly(0, Math.PI * 2, around)
            .slice(0, -1)
            .map((turn): Vec3 => {
                const out = square(Math.sin(turn)) * deep;
                return [x + square(Math.cos(turn)) * half, y + out * Math.sin(lean), z + out * Math.cos(lean)];
            }),
    );
    skin.sheet(material, rows, { isRound: true, away: 'axis' });
    const [first, last] = [rows[0], rows[rows.length - 1]];
    const along = rings[rings.length - 1].at.map((part, axis) => part - rings[0].at[axis]) as Vec3;
    const length = Math.hypot(...along) || 1;
    const towards = along.map((part) => part / length) as Vec3;
    skin.face(material, first, towards.map((part) => -part) as Vec3);
    skin.face(material, last, towards);
};

/** How a seat stands: whether its back has fallen forward, and whether its cushion is gone. */
type SeatState = { isFolded: boolean; isBare: boolean };

/** One seat facing the nose: a thin back in a moulded shell, a cushion, wings to lean a head on, and a table shut up behind. */
const drawSeat = (skin: Skin, x: number, z: number, { isFolded, isBare }: SeatState): void => {
    const half = 0.212;
    const hinge: Vec3 = [x, floor + 0.44, z + 0.2];
    const lean = isFolded ? -1.25 : 0.2;
    /** A point of the back, `up` it from its hinge and `behind` its middle. */
    const back = (up: number, behind: number): Vec3 => [
        x,
        hinge[1] + Math.cos(lean) * up - Math.sin(lean) * behind * 0.4,
        hinge[2] + Math.sin(lean) * up + Math.cos(lean) * behind,
    ];
    const ring = (up: number, behind: number, wide: number, deep: number) => ({
        at: back(up, behind),
        half: wide,
        deep,
        lean: -lean,
    });
    moulded(skin, 'cabinSeat', [
        ring(-0.02, 0, half * 0.94, 0.03),
        ring(0.05, -0.005, half, 0.045),
        ring(0.22, -0.012, half, 0.05),
        ring(0.45, -0.005, half, 0.042),
        ring(0.56, 0, half * 0.97, 0.036),
    ]);
    moulded(skin, 'cabinHeadrest', [
        ring(0.55, 0, half * 0.94, 0.03),
        ring(0.6, -0.008, half * 0.96, 0.045),
        ring(0.7, -0.008, half * 0.95, 0.046),
        ring(0.755, 0, half * 0.86, 0.028),
    ]);
    // The shell behind, the table folded up into it and the net under that.
    moulded(
        skin,
        'cabinShell',
        [
            ring(0.0, 0.05, half * 0.98, 0.012),
            ring(0.3, 0.052, half, 0.014),
            ring(0.7, 0.046, half * 0.93, 0.012),
            ring(0.75, 0.03, half * 0.8, 0.008),
        ],
        0.4,
    );
    const panel = (material: MaterialKey, [low, high]: Vec2, [near, far]: Vec2, wide: number): void => {
        const corner = (up: number, side: number, out: number): Vec3 => {
            const [, y, at] = back(up, out);
            return [x + side * wide, y, at];
        };
        const facing: Vec3 = [0, -Math.sin(lean) * 0.4, Math.cos(lean)];
        skin.face(
            material,
            [corner(low, -1, far), corner(low, 1, far), corner(high, 1, far), corner(high, -1, far)],
            facing,
        );
        skin.face(
            material,
            [corner(low, -1, near), corner(low, 1, near), corner(low, 1, far), corner(low, -1, far)],
            [0, -1, 0],
        );
        skin.face(
            material,
            [corner(high, -1, near), corner(high, 1, near), corner(high, 1, far), corner(high, -1, far)],
            [0, 1, 0],
        );
        for (const side of ways)
            skin.face(
                material,
                [corner(low, side, near), corner(high, side, near), corner(high, side, far), corner(low, side, far)],
                [side, 0, 0],
            );
    };
    panel('cabinTable', [0.3, 0.55], [0.06, 0.082], 0.185);
    panel('metalDark', [0.555, 0.575], [0.06, 0.09], 0.025);
    panel('cabinSeat', [0.02, 0.24], [0.06, 0.078], 0.17);
    panel('linen', [0.1, 0.27], [0.07, 0.074], 0.07);
    if (!isBare)
        moulded(skin, 'cabinSeat', [
            { at: [x, floor + 0.415, z - 0.27], half: half * 0.95, deep: 0.02, lean: Math.PI / 2 },
            { at: [x, floor + 0.425, z - 0.24], half, deep: 0.05, lean: Math.PI / 2 },
            { at: [x, floor + 0.42, z - 0.05], half, deep: 0.05, lean: Math.PI / 2 },
            { at: [x, floor + 0.405, z + 0.17], half: half * 0.97, deep: 0.045, lean: Math.PI / 2 },
        ]);
    skin.box('cabinShell', [x - half, floor + 0.33, z - 0.24], [x + half, floor + 0.37, z + 0.2]);
    if (isBare) return;
    // The two ends of the belt, laid across it.
    for (const side of ways)
        skin.box(
            'metalPaint',
            [x + side * 0.05 - 0.035, floor + 0.472, z - 0.02],
            [x + side * 0.05 + 0.035, floor + 0.482, z + 0.02],
        );
};

const drawRow = (skin: Skin, way: number, z: number, states: readonly SeatState[]): void => {
    for (const [index, from] of cabin.seats.entries()) drawSeat(skin, way * from, z, states[index]);
    for (const from of [cabin.aisle, 0.87, 1.33, 1.79]) {
        const x = way * from;
        moulded(
            skin,
            'cabinShell',
            [
                { at: [x, floor + 0.62, z - 0.18], half: 0.016, deep: 0.014, lean: Math.PI / 2 },
                { at: [x, floor + 0.625, z - 0.15], half: 0.026, deep: 0.02, lean: Math.PI / 2 },
                { at: [x, floor + 0.625, z + 0.2], half: 0.026, deep: 0.02, lean: Math.PI / 2 },
            ],
            0.6,
            8,
        );
        skin.box('cabinShell', [x - 0.012, floor + 0.36, z + 0.1], [x + 0.012, floor + 0.62, z + 0.18]);
    }
    const [inner, outer] = [way * cabin.aisle, way * 1.79];
    for (const along of [-0.15, 0.14])
        skin.rod('metalDark', [inner, floor + 0.3, z + along], [outer, floor + 0.3, z + along], [0.022, 0.022], 6);
    for (const from of [0.64, 1.45]) {
        const x = way * from;
        skin.rod('metalDark', [x, floor + 0.3, z - 0.15], [x, floor + 0.02, z - 0.24], [0.018, 0.018], 5);
        skin.rod('metalDark', [x, floor + 0.3, z + 0.14], [x, floor + 0.02, z + 0.26], [0.018, 0.018], 5);
        skin.rod('metalDark', [x, floor + 0.06, z - 0.22], [x, floor + 0.28, z + 0.13], [0.012, 0.012], 4);
        skin.box('metalPaint', [x - 0.02, floor, z - 0.39], [x + 0.02, floor + 0.012, z + 0.4]);
    }
};

/** A screen across the cabin at `z`, cut to its round, seen from both sides: on each of `beside`, from `inner` out to the wall, up to `high`. */
const drawScreen = (
    skin: Skin,
    material: MaterialKey,
    z: number,
    { beside = ways, inner = 0, high }: { beside?: readonly number[]; inner?: number; high?: number } = {},
): void => {
    const top = high === undefined ? bodyAt(z).top - cabin.wall - 0.02 : floor + high;
    const heights = evenly(floor, top, 10);
    for (const way of beside)
        for (const towards of ways)
            skin.sheet(
                material,
                heights.map((y): Vec3[] => [
                    [way * inner, y, z + towards * 0.015],
                    [way * Math.max(inner, cabinHalfAt(z, y)), y, z + towards * 0.015],
                ]),
                { towards: [0, 0, towards] },
            );
    for (const way of beside)
        if (inner) skin.box(material, [way * inner - 0.016, floor, z - 0.016], [way * inner + 0.016, top, z + 0.016]);
};

/** The underside of the lockers, from where they meet the ceiling, round and out to the wall: how far from the middle, and how high. */
const locker: readonly Vec2[] = [
    [0.6, 2.13],
    [0.585, 2.05],
    [0.6, 1.95],
    [0.66, 1.83],
    [0.77, 1.73],
    [0.92, 1.665],
    [1.08, 1.64],
];
/** The strip under them with a row's lamps in it, and the cove that runs down from there to the windows. */
const strip: readonly Vec2[] = [
    [1.08, 1.64],
    [1.1, 1.665],
    [1.36, 1.665],
    [1.38, 1.64],
    [1.5, 1.55],
    [1.6, 1.42],
];
const ceiling: readonly Vec2[] = [
    [0.6, 2.13],
    [0.57, 2.17],
    [0.46, 2.2],
    [0.36, 2.255],
    [0.18, 2.285],
    [0, 2.295],
];

/** One side of everything overhead between `from` and `to`, which narrows where the body does towards its tail. */
const drawOverhead = (skin: Skin, way: number, [from, to]: Vec2): void => {
    const stations = evenly(from, to, Math.max(2, Math.round((to - from) / 1.6)));
    const narrowed = (along: number): number => Math.min(1, (cabinHalfAt(along, floor + 1.45) - 0.02) / 1.62);
    const lay = (material: MaterialKey, line: readonly Vec2[], towards: Vec3): void =>
        skin.sheet(
            material,
            line.map(([x, y]) => stations.map((z): Vec3 => [way * x * narrowed(z), floor + y, z])),
            { towards },
        );
    lay(lining, locker, [-way, -1, 0]);
    lay('cabinShell', strip.slice(0, 4), [0, -1, 0]);
    lay(lining, strip.slice(3), [-way, -0.6, 0]);
    lay('cabinCeiling', ceiling, [0, -1, 0]);
    for (const end of [from, to])
        skin.face(
            lining,
            [...locker, [1.38, 1.64], [1.5, 1.55], [1.1, 2.1]].map(
                ([x, y]): Vec3 => [way * x * narrowed(end), floor + y, end],
            ),
            [0, 0, end === from ? -1 : 1],
        );
};

const lockerLong = 1.58;

/** Every length of the cabin one locker long, from its front to its back, and whether the strip of light along the tops of the lockers still burns there. */
export const lightedBays = (state: WearState): { from: number; to: number; isLit: boolean }[] => {
    const random = new SeededRandom(hash('cabin lamps', state));
    const share = { kept: 1, tired: 0.9, left: 0.45, wrecked: 0.16 }[state];
    const from = 6.3;
    return Array.from({ length: 14 }, (_, bay) => ({
        from: from + bay * lockerLong,
        to: from + (bay + 1) * lockerLong,
        isLit: random.chance(share),
    }));
};

const drawGlow = (skin: Skin, state: WearState): void => {
    for (const { from, to, isLit } of lightedBays(state))
        for (const way of ways)
            skin.sheet(
                isLit ? 'cabinGlow' : 'cabinTable',
                [
                    [0.592, 2.128],
                    [0.568, 2.158],
                ].map(([x, y]) => [from + 0.02, to - 0.02].map((z): Vec3 => [way * x, floor + y, z])),
                { towards: [-way, -1, 0] },
            );
};

/** The seam of a locker's door and its latch, or where it `isOpen` the door swung up and whatever was left inside. */
const drawLockerDoor = (skin: Skin, way: number, z: number, isOpen: boolean, random: SeededRandom): void => {
    const [near, far] = [z + 0.02, z + lockerLong - 0.02];
    if (!isOpen) {
        const seam = locker.map(([x, y]): Vec3 => [way * (x - 0.004), floor + y - 0.004, z]);
        skin.sheet('airframeSeam', [seam, seam.map(([a, b, c]): Vec3 => [a, b, c + 0.016])], {
            towards: [-way, -1, 0],
        });
        const middle = (near + far) / 2;
        skin.box(
            'cabinShell',
            [Math.min(way * 0.63, way * 0.7), floor + 1.765, middle - 0.06],
            [Math.max(way * 0.63, way * 0.7), floor + 1.79, middle + 0.06],
        );
        return;
    }
    // The dark inside, seen past the edge of the door, which has swung up and out on its hinge.
    const mouth: readonly Vec2[] = [
        [0.583, 2.05],
        [0.597, 1.94],
        [0.657, 1.825],
        [0.765, 1.725],
    ];
    skin.sheet(
        'rubber',
        mouth.map(([x, y]) => [near, far].map((at): Vec3 => [way * x - way * 0.004, floor + y - 0.004, at])),
        { towards: [-way, -1, 0] },
    );
    const door: readonly Vec2[] = [
        [0.6, 2.1],
        [0.5, 2.02],
        [0.36, 1.98],
        [0.2, 2.0],
    ];
    for (const towards of ways)
        skin.sheet(
            lining,
            door.map(([x, y]) => [near, far].map((at): Vec3 => [way * x, floor + y + towards * 0.008, at])),
            { towards: [0, towards, 0] },
        );
    if (!random.chance(0.6)) return;
    const at = random.range(near + 0.2, far - 0.5);
    const tall = random.range(0.1, 0.16);
    skin.box(
        random.pick(['fabricDark', 'plasticBeige', 'trainSeat'] as const),
        [Math.min(way * 0.6, way * 0.9), floor + 1.74, at],
        [Math.max(way * 0.6, way * 0.9), floor + 1.76 + tall, at + random.range(0.3, 0.5)],
    );
};

/** What is over each row: its lamps and its vents, and where they have come down, three masks swinging on their hoses. */
const drawRowOverhead = (skin: Skin, way: number, z: number, isDown: boolean, random: SeededRandom): void => {
    const y = floor + 1.66;
    for (const offset of [-0.09, 0, 0.09]) {
        skin.rod(
            'metalDark',
            [way * 1.23, y + 0.004, z + offset],
            [way * 1.23, y - 0.012, z + offset],
            [0.028, 0.024],
            12,
        );
        skin.rod(
            'trainLens',
            [way * 1.23, y - 0.01, z + offset],
            [way * 1.23, y - 0.014, z + offset],
            [0.018, 0.018],
            10,
        );
    }
    for (const offset of [-0.07, 0.07])
        skin.rod(
            'cabinTable',
            [way * 1.14, y + 0.004, z + offset],
            [way * 1.14, y - 0.02, z + offset],
            [0.026, 0.018],
            12,
        );
    if (!isDown) return;
    // The flap they came out of hangs by one edge.
    skin.box(
        'cabinShell',
        [Math.min(way * 1.3, way * 1.31), y - 0.15, z + 0.14],
        [Math.max(way * 1.3, way * 1.31), y, z + 0.34],
    );
    for (const [index, seat] of cabin.seats.entries()) {
        const from: Vec3 = [way * lerp(1.22, seat, 0.35), y - 0.005, z + 0.18 + index * 0.05];
        const drop = random.range(0.34, 0.6);
        const to: Vec3 = [from[0] + random.range(-0.03, 0.03), y - drop, from[2] + random.range(-0.03, 0.03)];
        skin.rod('cabinTable', from, [to[0], to[1] + 0.07, to[2]], [0.003, 0.003], 4);
        skin.rod('plasticYellow', [to[0], to[1] + 0.075, to[2]], to, [0.022, 0.04], 12);
        skin.rod('plasticYellow', to, [to[0], to[1] - 0.012, to[2]], [0.043, 0.036], 12);
    }
};

/** The inside of a window: a deep frame on the lining, a pane with the night in it, and its blind, as far down as it was left. */
const drawWindow = (skin: Skin, way: number, at: number, drawn: number): void => {
    const middle = way * turnAtHeight(at, jetliner.axis + jetliner.windows.over);
    const ring = (half: number, tall: number, proud: number, low = 0): Vec3[] =>
        evenly(0, Math.PI * 2, 24)
            .slice(0, -1)
            .map((turn) => {
                const round = (value: number): number => Math.sign(value) * Math.abs(value) ** 0.6;
                const up = Math.max(round(Math.sin(turn)) * tall, tall - 2 * tall * (1 - low));
                return skinAt(at + round(Math.cos(turn)) * half, middle - (way * up) / 1.9, proud);
            });
    const { wall } = cabin;
    const inwards: Vec3 = [-way, 0, 0];
    skin.sheet(
        'cabinShell',
        [
            ring(0.19, 0.25, -wall - 0.002),
            ring(0.172, 0.232, -wall - 0.018),
            ring(0.128, 0.187, -wall - 0.016),
            ring(0.115, 0.172, -wall - 0.006),
        ],
        { isRound: true, towards: inwards },
    );
    skin.face('airframePane', ring(0.117, 0.174, -wall - 0.007), inwards);
    if (drawn > 0.05) skin.face('cabinTable', ring(0.117, 0.174, -wall - 0.012, 1 - drawn), inwards);
};

/** Carts behind their doors and ovens over them, along `x` at one side or across the cabin at its end. */
const drawCarts = (
    skin: Skin,
    count: number,
    place: (along: number, high: number, out: number) => Vec3,
    wide = 0.37,
): void => {
    const slab = (material: MaterialKey, [a, b]: Vec2, [low, high]: Vec2, [near, far]: Vec2): void => {
        const [p, q] = [place(a, low, near), place(b, high, far)];
        skin.box(
            material,
            p.map((part, axis) => Math.min(part, q[axis])) as Vec3,
            p.map((part, axis) => Math.max(part, q[axis])) as Vec3,
        );
    };
    for (let cart = 0; cart < count; cart++) {
        const from = cart * wide;
        slab('metalPaint', [from + 0.015, from + wide - 0.015], [0.05, 1.02], [0, 0.02]);
        slab('metalDark', [from + 0.09, from + wide - 0.09], [0.86, 0.9], [0.02, 0.04]);
        slab('plasticRed', [from + 0.05, from + 0.09], [0.94, 0.98], [0.02, 0.03]);
        slab('airframeBare', [from + 0.015, from + wide - 0.015], [1.3, 1.72], [0, 0.02]);
        slab('metalDark', [from + 0.05, from + 0.08], [1.38, 1.64], [0.02, 0.045]);
        slab('airframePane', [from + 0.12, from + wide - 0.05], [1.5, 1.66], [0.02, 0.024]);
        slab('cabinTable', [from + 0.015, from + wide - 0.015], [1.75, 1.98], [0, 0.015]);
    }
    slab('metalPaint', [0, count * wide], [1.05, 1.08], [0, 0.08]);
};

const drawFront = (skin: Skin): void => {
    const { from, galley } = cabin;
    // The cockpit's door is shut, and nobody answers it.
    drawScreen(skin, lining, from + 0.01);
    skin.box('cabinTrim', [-0.3, floor, from + 0.02], [0.3, floor + 1.86, from + 0.045]);
    skin.box('airframeSeam', [-0.31, floor, from + 0.02], [-0.3, floor + 1.87, from + 0.05]);
    skin.box('airframeSeam', [0.3, floor, from + 0.02], [0.31, floor + 1.87, from + 0.05]);
    skin.rod('airframePane', [0, floor + 1.52, from + 0.04], [0, floor + 1.52, from + 0.052], [0.016, 0.016], 12);
    skin.box('metalDark', [0.2, floor + 0.95, from + 0.04], [0.26, floor + 1.08, from + 0.07]);
    skin.box('cabinTable', [0.36, floor + 1.05, from + 0.02], [0.52, floor + 1.35, from + 0.04]);

    skin.box(lining, [0.62, floor, galley[0]], [0.66, floor + 2.02, galley[1]]);
    for (const z of galley) drawScreen(skin, lining, z, { beside: [1], inner: 0.62, high: 2.02 });
    skin.box(lining, [0.62, floor + 2, galley[0]], [0.98, floor + 2.02, galley[1]]);
    drawCarts(skin, 4, (along, high, out) => [0.62 - out, floor + high, galley[0] + 0.02 + along]);

    // A screen on either side before the first row, and a curtain tied back to each.
    for (const way of ways) {
        drawScreen(skin, 'cabinTrim', 6.08, { beside: [way], inner: 0.46, high: 1.62 });
        skin.sheet(
            'cabinCurtain',
            evenly(0.3, 1.62, 6).map((y) =>
                evenly(0, 1, 30).map((t): Vec3 => {
                    const gather = 0.05 + 0.1 * Math.abs(y - 0.95);
                    return [way * (0.47 + t * (0.1 + gather)), floor + y, 6.14 + Math.sin(t * 34) * 0.022];
                }),
            ),
            { towards: [0, 0, 1] },
        );
    }
    skin.rod('metalPaint', [-1.1, floor + 1.98, 6.12], [1.1, floor + 1.98, 6.12], [0.012, 0.012], 8);
};

/** The door at the back on the right, shut: a broad handle, and the slide packed in the foot of it. */
const drawShutDoor = (skin: Skin): void => {
    const { from: start, wide } = jetliner.backDoor;
    const at = start + wide / 2;
    for (const [[low, high], [a, b], paint, deep] of [
        [[0.02, 0.5], [0.08, 0.78], 'cabinShell', 0.14],
        [[0.5, 1.8], [0.02, 0.84], 'cabinTrim', 0.03],
        [[1, 1.06], [0.2, 0.66], 'metalPaint', 0.09],
    ] as const) {
        const x = Math.min(cabinHalfAt(at, floor + low), cabinHalfAt(at, floor + high)) - 0.02;
        skin.box(paint, [x - deep, floor + low, start + a], [x, floor + high, start + b]);
    }
};

const drawBack = (skin: Skin): void => {
    const [from, to] = cabin.washrooms;
    for (const way of ways) {
        for (const z of [from, to]) drawScreen(skin, lining, z, { beside: [way], inner: 0.45 });
        const [x0, x1] = [Math.min(way * 0.45, way * 0.47), Math.max(way * 0.45, way * 0.47)];
        skin.box(lining, [x0, floor, from], [x1, floor + 2.16, to]);
        // A door that folds in the middle.
        const face = way * 0.445;
        for (const [a, b] of [
            [from + 0.14, from + 0.44],
            [from + 0.45, from + 0.75],
        ])
            skin.box(
                'cabinShell',
                [Math.min(face, face - way * 0.008), floor + 0.02, a],
                [Math.max(face, face - way * 0.008), floor + 1.88, b],
            );
        skin.box(
            'metalDark',
            [Math.min(face, face - way * 0.03), floor + 0.95, to - 0.2],
            [Math.max(face, face - way * 0.03), floor + 1.08, to - 0.16],
        );
        skin.box(
            'metalPaint',
            [Math.min(face, face - way * 0.02), floor + 0.55, to - 0.3],
            [Math.max(face, face - way * 0.02), floor + 0.62, to - 0.24],
        );
    }
    drawShutDoor(skin);
    drawScreen(skin, lining, cabin.to - 0.02);
    drawCarts(skin, 6, (along, high, out) => [-1.11 + along, floor + high, cabin.to - 0.04 - out]);
};

/** A door that stands open: the thickness of the wall round it, its sill, and the door itself, swung out and forward along the body on its arm. */
const drawDoorway = (skin: Skin, door: Doorway): void => {
    const { wall } = cabin;
    const edge = (corners: readonly Vec2[], towards: Vec3): void =>
        skin.sheet(
            'metalPaint',
            [0, -wall].map((proud) => corners.map(([along, turn]) => skinAt(along, turn, proud))),
            { towards },
        );
    const jamb = evenly(door.round[0], door.round[1], 8);
    edge(
        jamb.map((turn): Vec2 => [door.along[0], turn]),
        [0, 0, 1],
    );
    edge(
        jamb.map((turn): Vec2 => [door.along[1], turn]),
        [0, 0, -1],
    );
    edge(
        [door.along[0], door.along[1]].map((along): Vec2 => [along, door.round[1]]),
        [0, -1, 0],
    );
    const half = cabinHalfAt((door.along[0] + door.along[1]) / 2, floor);
    skin.box('metalPaint', [-half - 0.13, floor - 0.05, door.along[0]], [-half + 0.14, floor + 0.004, door.along[1]]);
    const [open, shut] = [door.along[0] - 0.94, door.along[0] - 0.08];
    for (const [proud, material, towards] of [
        [0.24, 'airframeWhite', -1],
        [0.13, lining, 1],
    ] as const)
        skin.sheet(
            material,
            jamb.map((turn) => [open, (open + shut) / 2, shut].map((along) => skinAt(along, turn, proud))),
            { towards: [towards, 0, 0] },
        );
    for (const [along, way] of [
        [open, -1],
        [shut, 1],
    ])
        skin.sheet(
            'metalPaint',
            jamb.map((turn) => [0.13, 0.24].map((proud) => skinAt(along, turn, proud))),
            { towards: [0, 0, way] },
        );
    for (const turn of door.round)
        skin.sheet(
            'metalPaint',
            [open, shut].map((along) => [0.13, 0.24].map((proud) => skinAt(along, turn, proud))),
            { towards: [0, turn === door.round[1] ? 1 : -1, 0] },
        );
    const halfway = lerp(door.round[0], door.round[1], 0.5);
    skin.rod('metalDark', skinAt(shut, halfway, 0.13), skinAt(door.along[0] + 0.03, halfway, -0.03), [0.03, 0.03], 8);
};

/** Everything inside, in what has become of it. */
const drawCabin = (skin: Skin, doors: readonly Doorway[], state: WearState): void => {
    const random = new SeededRandom(hash('cabin', state));
    const { from, to, wall } = cabin;
    const far = { kept: 0, tired: 0.03, left: 0.24, wrecked: 0.62 }[state];
    const sill = turnAtHeight(5, floor);
    const stations = [
        from,
        ...doors[0].along,
        5.9,
        ...evenly(7, 26, 12),
        ...evenly(27, 29.6, 3),
        ...doors[1].along,
        to,
    ];
    // Towards the tail the body draws up and in, and the lining stops at the floor.
    const reachAt = (at: number): number => (at < 6 ? 1 : turnAtHeight(at, floor) / sill);
    const openings = doors.map(({ along, round }) => ({
        along,
        round: round.map((turn) => turn / reachAt((along[0] + along[1]) / 2)) as Vec2,
    }));
    const edges = openings.flatMap(({ round }) => round);
    const even = evenly(-1, 1, 30).map((share) => share * sill);
    const turns = [...even.filter((turn) => edges.every((at) => Math.abs(at - turn) > 0.03)), ...edges].sort(
        (a, b) => a - b,
    );
    const within = (value: number, [start, end]: Vec2): boolean => value > start && value < end;
    skin.sheet(
        (row, place) =>
            openings.some(
                ({ along, round }) =>
                    within((stations[row] + stations[row + 1]) / 2, along) &&
                    within((turns[place] + turns[place + 1]) / 2, round),
            )
                ? undefined
                : lining,
        stations.map((at) => turns.map((turn) => skinAt(at, turn * reachAt(at), -wall))),
        { away: 'axis', isHollow: true },
    );
    for (const way of ways)
        skin.sheet(
            'cabinTrim',
            [0, 0.16].map((y) =>
                stations.slice(3).map((z): Vec3 => [way * (cabinHalfAt(z, floor + y) - 0.012), floor + y, z]),
            ),
            { towards: [-way, 0, 0] },
        );

    skin.sheet(
        'cabinCarpet',
        stations.map((z) => [-1, 1].map((way): Vec3 => [way * (cabinHalfAt(z, floor) + 0.04), floor, z])),
        { towards: [0, 1, 0] },
    );
    skin.box('bridgeFloor', [-1.84, floor, from], [1.84, floor + 0.003, 6.02]);
    skin.box('bridgeFloor', [-1.5, floor, cabin.washrooms[1] + 0.02], [1.5, floor + 0.003, to]);
    // The strips let into the floor either side of the aisle, that glow when everything else has gone out.
    for (const way of ways)
        skin.box(
            'aisleStrip',
            [way * 0.36 - 0.012, floor, 6.2],
            [way * 0.36 + 0.012, floor + 0.004, cabin.washrooms[0]],
        );

    drawFront(skin);
    drawBack(skin);
    drawGlow(skin, state);
    const overhead: Vec2 = [6.3, cabin.washrooms[0] - 0.02];
    for (const way of ways) {
        drawOverhead(skin, way, overhead);
        for (let z: number = overhead[0]; z + lockerLong < overhead[1]; z += lockerLong)
            drawLockerDoor(skin, way, z, random.chance(far * 0.8), random);
        for (const row of cabin.rows) {
            drawRow(
                skin,
                way,
                row,
                cabin.seats.map(() => ({ isFolded: random.chance(far * 0.4), isBare: random.chance(far * 0.22) })),
            );
            drawRowOverhead(skin, way, row - 0.1, random.chance(state === 'wrecked' ? 0.85 : far * 0.9), random);
        }
        for (let window = 0; ; window++) {
            const at = jetliner.windows.from + window * jetliner.windows.apart;
            if (at > jetliner.windows.to - 0.5) break;
            drawWindow(skin, way, at, random.pick([0, 0, 0, 0, 0.35, 0.35, 1, 1]));
        }
    }
    // Over the way in and the back the ceiling is one flat panel.
    for (const [a, b, half] of [
        [from + 0.03, 6.3, 0.9],
        [cabin.washrooms[0], to - 0.03, 0.62],
    ])
        skin.box('cabinCeiling', [-half, floor + 2.16, a], [half, floor + 2.18, b]);
    for (const door of doors) drawDoorway(skin, door);
};

const made = new Map<WearState, Skin>();

/** The cabin in what has become of it, made once. */
export const cabinSkin = (doors: readonly Doorway[], state: WearState): Skin => {
    const known = made.get(state);
    if (known) return known;

    const skin = new Skin();
    drawCabin(skin, doors, state);
    made.set(state, skin);
    return skin;
};
