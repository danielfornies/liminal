import type { WearState } from '../../design/wear';
import type { MaterialKey } from '../../materials/materialCatalog';
import { evenly, lerp, middleOfSpan } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addFlight } from '../elements/stairs';
import { Skin } from '../Skin';
import { type BodySection, bodyFrom, drawBlade, turned } from './aircraft';
import { drawSeat } from './cabinSeat';

/**
 * A small airliner with two propellers, of the kind that flies to islands: 14.6 m long and 15.5 m across, its wing over its cabin. Its nose is to
 * −z and its door on the +x side. Here are how high the middle of its body rides, its floor, where its cabin starts and ends, and the door.
 */
const airliner = {
    radius: 1.56,
    axis: 2.12,
    floor: 1.32,
    cabin: [-3.7, 3.7],
    nose: -6.95,
    tail: 7.65,
    door: [2.1, 3.45],
    doorTop: 3.32,
} as const;

const ways = [-1, 1] as const;
const { floor, cabin, door } = airliner;
const [white, grey, colour]: MaterialKey[] = ['airframeWhite', 'airframeGrey', 'airframeFin'];

const sections: readonly BodySection[] = [
    [-6.95, -0.58, -0.64, 0.03],
    [-6.86, -0.4, -0.82, 0.2],
    [-6.6, -0.22, -1, 0.44],
    [-6.1, 0, -1.2, 0.76],
    [-5.6, 0.18, -1.34, 1],
    [-5.2, 0.36, -1.42, 1.16],
    [-4.75, 0.86, -1.48, 1.3],
    [-4.3, 1.24, -1.52, 1.42],
    [-3.7, 1.47, -1.55, 1.52],
    [-3, 1.56, -1.56, 1.56],
    [3.5, 1.56, -1.56, 1.56],
    [4.6, 1.52, -1.3, 1.42],
    [5.7, 1.41, -0.78, 1.08],
    [6.6, 1.28, -0.26, 0.72],
    [7.25, 1.16, 0.18, 0.38],
    [7.65, 1.06, 0.5, 0.14],
];
const bodyAt = bodyFrom(sections, airliner.axis);

const skinAt = (along: number, turn: number, proud = 0): Vec3 => {
    const { top, foot, half } = bodyAt(along);
    const middle = (top + foot) / 2;
    return [Math.sin(turn) * (half + proud), middle + Math.cos(turn) * ((top - foot) / 2 + proud), along];
};

const turnAt = (along: number, high: number): number => {
    const { top, foot } = bodyAt(along);
    return Math.acos(Math.max(-1, Math.min(1, (high - (top + foot) / 2) / ((top - foot) / 2))));
};

/** How thick the side of the cabin is. */
const wall = 0.08;
const halfAt = (high: number): number => Math.abs(skinAt(0, turnAt(0, high), -wall)[0]);

const within = (value: number, [from, to]: Readonly<Vec2>): boolean => value > from && value < to;
const doorRound: Vec2 = [turnAt(0, airliner.doorTop), turnAt(0, floor)];

/** Where round the body the sheets have their corners: evenly, and at the edges of the door and of the stripe along its side. */
const turnsRound = (from: number, to: number, count: number, kept: readonly number[]): number[] =>
    [...evenly(from, to, count).filter((turn) => kept.every((at) => Math.abs(at - turn) > 0.04)), ...kept].sort(
        (a, b) => a - b,
    );

const drawBody = (skin: Skin): void => {
    const stripe = [turnAt(0, 1.78), turnAt(0, 1.5)];
    const turns = turnsRound(-Math.PI, Math.PI, 48, [...doorRound, ...stripe, ...stripe.map((turn) => -turn)]).slice(
        0,
        -1,
    );
    const stations = [
        ...sections.slice(0, 10).map(([at]) => at),
        -6.35,
        -5.85,
        // Close together under the windscreens, where the nose hollows before it climbs.
        ...[-5.45, -5.32, -5.1, -5, -4.9, -4.82, -4.65, -4.55, -4.42],
        -4,
        -1,
        1,
        ...door,
        ...evenly(4, 7.65, 9),
    ].sort((a, b) => a - b);
    skin.sheet(
        (row, place) => {
            const at = (stations[row] + stations[row + 1]) / 2;
            const turn = place + 1 < turns.length ? (turns[place] + turns[place + 1]) / 2 : Math.PI;
            if (within(at, door) && within(turn, doorRound)) return undefined;
            if (within(Math.abs(turn), [stripe[0], stripe[1]])) return colour;
            return Math.abs(turn) > stripe[1] ? grey : white;
        },
        stations.map((at) => turns.map((turn) => skinAt(at, turn))),
        { isRound: true, away: 'axis' },
    );
    // Its lining, and the floor in it.
    const inside = turnsRound(-turnAt(0, floor), turnAt(0, floor), 24, [doorRound[0], turnAt(0, floor) - 0.001]);
    const bays = [cabin[0], -3, ...door, 3.5, cabin[1]];
    skin.sheet(
        (row, place) =>
            row === 2 && within((inside[place] + inside[place + 1]) / 2, doorRound) ? undefined : 'cabinLining',
        bays.map((at) => inside.map((turn) => skinAt(at, turn, -wall))),
        { away: 'axis', isHollow: true },
    );
    const half = halfAt(floor);
    skin.box('cabinCarpet', [-half, floor - 0.05, cabin[0]], [half, floor, cabin[1]]);
    for (const way of ways) {
        const at = way < 0 ? cabin[0] : cabin[1];
        skin.face(
            'cabinTrim',
            inside.map((turn) => skinAt(at, turn, -wall)),
            [0, 0, -way],
        );
    }
    // The thickness of the wall round the door.
    for (const [at, towards] of [
        [door[0], 1],
        [door[1], -1],
    ])
        skin.sheet(
            'metalPaint',
            evenly(...doorRound, 8).map((turn) => [0, -wall].map((proud) => skinAt(at, turn, proud))),
            { towards: [0, 0, towards] },
        );
    skin.sheet(
        'metalPaint',
        [door[0], door[1]].map((at) => [0, -wall].map((proud) => skinAt(at, doorRound[0], proud))),
        { towards: [0, -1, 0] },
    );
};

/** A patch on the skin between two places along it and two round it. */
const patch = (
    skin: Skin,
    paint: MaterialKey,
    [from, to]: Vec2,
    [near, far]: readonly [Vec2, Vec2],
    proud: number,
): void =>
    skin.sheet(
        paint,
        evenly(0, 1, 5).map((share) =>
            evenly(0, 1, 5).map((round) =>
                skinAt(
                    lerp(from, to, share),
                    lerp(lerp(near[0], far[0], share), lerp(near[1], far[1], share), round),
                    proud,
                ),
            ),
        ),
        { away: 'axis' },
    );

/** What is let into the skin: the two windscreens and a pane beside each, the cabin's windows, seams, and the outline of the hold. */
const drawFittings = (skin: Skin): void => {
    for (const way of ways) {
        patch(
            skin,
            'airframePane',
            [-5.14, -4.5],
            [
                [way * 0.05, way * 0.86],
                [way * 0.06, way * 0.74],
            ],
            0.014,
        );
        patch(
            skin,
            'airframePane',
            [-5.02, -4.34],
            [
                [way * 0.95, way * 1.3],
                [way * 0.83, way * 1.28],
            ],
            0.014,
        );
        for (let row = 0; row < 7; row++) {
            const z = windowAt(row);
            if (way > 0 && z > door[0] - 0.3) continue;

            const middle = way * turnAt(0, 2.42);
            const pane = (grow: number, proud: number): Vec3[] =>
                evenly(0, Math.PI * 2, 24)
                    .slice(0, -1)
                    .map((angle) => {
                        const square = (value: number): number => Math.sign(value) * Math.abs(value) ** 0.6;
                        return skinAt(
                            z + square(Math.cos(angle)) * (0.15 + grow),
                            middle - way * square(Math.sin(angle)) * (0.13 + grow / 1.5),
                            proud,
                        );
                    });
            skin.face('airframeSeam', pane(0.025, 0.006), [way, 0.15, 0]);
            skin.face('cabinWindow', pane(0, 0.01), [way, 0.15, 0]);
            skin.sheet(
                'cabinShell',
                [pane(0.05, -wall - 0.012), pane(0.03, -wall - 0.032), pane(-0.005, -wall - 0.014)],
                {
                    isRound: true,
                    towards: [-way, 0, 0],
                },
            );
            skin.face('cabinWindow', pane(-0.004, -wall - 0.015), [-way, 0, 0]);
        }
        for (const at of [-4.15, 3.72, 5.4])
            skin.sheet(
                'airframeSeam',
                evenly(0.1, Math.PI, 16).map((turn) => [0, 0.012].map((z) => skinAt(at + z, way * turn, 0.004))),
                { away: 'axis' },
            );
        patch(
            skin,
            'airframeSeam',
            [4.2, 4.215],
            [
                [way * 1.35, way * 2.1],
                [way * 1.35, way * 2.1],
            ],
            0.005,
        );
        patch(
            skin,
            'airframeSeam',
            [5.1, 5.115],
            [
                [way * 1.35, way * 2.1],
                [way * 1.35, way * 2.1],
            ],
            0.005,
        );
    }
};

/** The wing, one piece from tip to tip over the cabin, the fin and the planes at either side of its foot. */
const drawWings = (skin: Skin): void => {
    const roof = airliner.axis + airliner.radius;
    const stations = [
        { out: 0, lead: -1.6, chord: 2.3, high: roof + 0.25, thick: 0.16 },
        { out: 2.9, lead: -1.55, chord: 2.25, high: roof + 0.26, thick: 0.155 },
        { out: 5.4, lead: -1.3, chord: 1.72, high: roof + 0.31, thick: 0.14 },
        { out: 7.45, lead: -1.06, chord: 1.28, high: roof + 0.37, thick: 0.12 },
        { out: 7.72, lead: -0.9, chord: 0.9, high: roof + 0.39, thick: 0.1 },
    ];
    for (const way of ways) {
        drawBlade(
            skin,
            stations.map(({ out, lead, chord, high, thick }) => ({
                chord,
                thick,
                place: (along, over) => [way * out, high + over, lead + along],
            })),
            { points: 15, paint: white, front: 'airframeBare', towards: [0, 1, 0] },
        );
        // The gap before the flap and the aileron.
        for (const [from, to] of [
            [1.7, 4.9],
            [5, 7.3],
        ])
            skin.rod(
                'airframeSeam',
                [way * from, roof + 0.34 + from * 0.008, 0.02 + from * 0.002],
                [way * to, roof + 0.33 + to * 0.01, 0.05 - (to - 4) * 0.02],
                [0.008, 0.008],
                4,
            );
        drawBlade(
            skin,
            [
                { out: 0.05, lead: 5.95, chord: 1.45, high: 3.34, thick: 0.1 },
                { out: 2.75, lead: 6.55, chord: 0.82, high: 3.4, thick: 0.09 },
            ].map(({ out, lead, chord, high, thick }) => ({
                chord,
                thick,
                place: (along, over) => [way * out, high + over, lead + along],
            })),
            { points: 11, paint: white, front: 'airframeBare', towards: [0, 1, 0] },
        );
    }
    drawBlade(
        skin,
        [
            { high: 3.3, lead: 4.5, chord: 2.95, thick: 0.1 },
            { high: 3.8, lead: 5.25, chord: 2.3, thick: 0.1 },
            { high: 5.62, lead: 6.45, chord: 1.3, thick: 0.09 },
        ].map(({ high, lead, chord, thick }) => ({ chord, thick, place: (along, over) => [over, high, lead + along] })),
        { points: 13, paint: colour, towards: [1, 0, 0] },
    );
    // The fairing that the wing sits in on the roof.
    for (const way of ways)
        skin.sheet(
            white,
            evenly(-2.1, 1.5, 12).map((z) => {
                const swell = Math.sin(Math.PI * ((z + 2.1) / 3.6)) ** 0.5;
                return evenly(0, 1, 5).map(
                    (share): Vec3 => [
                        way * share * 1.05 * swell,
                        roof - 0.42 * (share * swell) ** 2 + 0.32 * swell * (1 - share),
                        z,
                    ],
                );
            }),
            { towards: [way * 0.3, 1, 0] },
        );
};

/** The two engines on the wing, each with its propeller stopped as it came, and a pipe for what it burned. */
const drawEngines = (skin: Skin, random: SeededRandom): void => {
    for (const way of ways) {
        const at: Vec3 = [way * 2.75, airliner.axis + airliner.radius + 0.05, -3.15];
        turned(
            skin,
            (row) => (row < 1 ? 'airframeBare' : white),
            at,
            [
                [0, 0.19],
                [0.1, 0.27],
                [0.4, 0.35],
                [1, 0.41],
                [1.9, 0.42],
                [2.8, 0.36],
                [3.7, 0.22],
                [4.3, 0.06],
            ],
            24,
        );
        turned(
            skin,
            'airframeBlade',
            [at[0], at[1], at[2] - 0.5],
            [
                [0, 0.004],
                [0.06, 0.07],
                [0.18, 0.13],
                [0.34, 0.175],
                [0.52, 0.19],
            ],
            20,
        );
        // The mouth under its chin, and the pipe out of its side.
        skin.box('screen', [at[0] - 0.13, at[1] - 0.33, at[2] + 0.06], [at[0] + 0.13, at[1] - 0.2, at[2] + 0.12]);
        skin.rod(
            'airframeBlade',
            [at[0] + way * 0.34, at[1] - 0.1, at[2] + 0.9],
            [at[0] + way * 0.5, at[1] - 0.14, at[2] + 1.3],
            [0.07, 0.085],
            12,
        );
        const first = random.range(0, 2);
        for (let blade = 0; blade < 5; blade++) {
            const angle = first + (blade / 5) * Math.PI * 2;
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
            drawBlade(
                skin,
                [
                    { reach: 0.15, chord: 0.12, twist: 1.2, thick: 0.3 },
                    { reach: 0.4, chord: 0.2, twist: 0.95, thick: 0.16 },
                    { reach: 0.8, chord: 0.2, twist: 0.6, thick: 0.1 },
                    { reach: 1.14, chord: 0.13, twist: 0.4, thick: 0.08 },
                ].map(({ reach, chord, twist, thick }) => ({
                    chord,
                    thick,
                    place: (along, over) => {
                        const back = along - chord / 2;
                        const across = back * Math.cos(twist) - over * Math.sin(twist);
                        const deep = back * Math.sin(twist) + over * Math.cos(twist);
                        return [
                            at[0] + cos * reach - sin * across,
                            at[1] + sin * reach + cos * across,
                            at[2] - 0.2 + deep,
                        ];
                    },
                })),
                { points: 8, paint: 'gateSeat', towards: [0, 0, 1] },
            );
        }
    }
};

/** What it stands on: a wheel under its nose between two doors, and one either side let down out of a pod on its belly. */
const drawWheels = (skin: Skin): void => {
    const wheel = (x: number, z: number, radius: number, wide: number): void => {
        turnedAcross(
            skin,
            'rubber',
            [x, radius, z],
            [
                [-wide, radius * 0.8],
                [-wide * 0.8, radius * 0.96],
                [0, radius],
                [wide * 0.8, radius * 0.96],
                [wide, radius * 0.8],
            ],
        );
        for (const side of ways) {
            skin.rod(
                'airframeGrey',
                [x, radius, z],
                [x + side * (wide + 0.004), radius, z],
                [radius * 0.56, radius * 0.56],
                18,
            );
            skin.rod('metalDark', [x, radius, z], [x + side * (wide + 0.02), radius, z], [0.05, 0.05], 10);
        }
    };
    for (const way of ways) {
        turned(
            skin,
            white,
            [way * 1.18, 0.98, -0.75],
            [
                [0, 0.02],
                [0.2, 0.2],
                [0.6, 0.33],
                [1.3, 0.36],
                [2, 0.27],
                [2.7, 0.03],
            ],
            18,
        );
        wheel(way * 1.34, 0.55, 0.38, 0.13);
        skin.rod('airframeBare', [way * 1.24, 1, 0.55], [way * 1.24, 0.38, 0.55], [0.05, 0.042], 10);
        skin.rod('metalDark', [way * 1.2, 0.95, 1.1], [way * 1.24, 0.42, 0.62], [0.024, 0.024], 7);
        skin.box('airframeGrey', [way * 0.2 - 0.01, 0.5, -5.1], [way * 0.2 + 0.01, 0.86, -4.5]);
    }
    wheel(0, -4.8, 0.27, 0.09);
    skin.rod('airframeBare', [0, 0.95, -4.72], [0, 0.44, -4.78], [0.05, 0.045], 10);
    for (const side of ways)
        skin.rod('metalDark', [side * 0.11, 0.48, -4.78], [side * 0.11, 0.27, -4.8], [0.02, 0.02], 6);
};

/** Like {@link turned}, on an axis that runs across it: each step so far along x from `at`, and so wide. */
const turnedAcross = (skin: Skin, material: MaterialKey, at: Vec3, steps: readonly Vec2[]): void =>
    skin.sheet(
        material,
        steps.map(([along, radius]) =>
            evenly(0, Math.PI * 2, 26)
                .slice(0, -1)
                .map((turn): Vec3 => [at[0] + along, at[1] + Math.cos(turn) * radius, at[2] + Math.sin(turn) * radius]),
        ),
        { isRound: true, away: 'axis' },
    );

const windowAt = (row: number): number => cabin[0] + 0.68 + row * 0.86;
const seatAt = (row: number): number => cabin[0] + 0.75 + row * 0.86;
const seats = Array.from({ length: 7 }, (_, row) => row).flatMap((row) =>
    ways.filter((way) => way < 0 || seatAt(row) <= door[0] - 0.4).map((way) => ({ row, way })),
);

/** One seat to either side of the aisle, a lamp over each, and a shelf along the wall that hats went on. */
const drawCabin = (skin: Skin, state: WearState, random: SeededRandom): void => {
    const gone = { kept: 0, tired: 0.04, left: 0.2, wrecked: 0.45 }[state];
    for (const { row, way } of seats) {
        const [x, z] = [way * 0.86, seatAt(row)];
        drawSeat(skin, [x, floor, z], { isFolded: random.chance(gone), isBare: random.chance(gone * 0.6) });
        for (const side of ways)
            skin.box(
                'metalDark',
                [x + side * 0.16 - 0.015, floor, z - 0.2],
                [x + side * 0.16 + 0.015, floor + 0.34, z + 0.16],
            );
        skin.rod(
            'metalDark',
            [way * 0.92, floor + 1.84, z - 0.1],
            [way * 0.92, floor + 1.81, z - 0.1],
            [0.035, 0.03],
            10,
        );
        skin.rod(
            'trainLens',
            [way * 0.92, floor + 1.812, z - 0.1],
            [way * 0.92, floor + 1.805, z - 0.1],
            [0.022, 0.022],
            8,
        );
    }
    for (const way of ways)
        for (const [near, far, high] of [
            [0.82, 1.14, 1.86],
            [0.8, 0.83, 1.93],
        ])
            skin.box(
                'cabinShell',
                [Math.min(way * near, way * far), floor + high - 0.02, cabin[0]],
                [
                    Math.max(way * near, way * far),
                    floor + high + (near > 0.81 ? 0 : -0.01),
                    way > 0 ? door[0] - 0.1 : cabin[1],
                ],
            );
    // A line of light along the top of either shelf, where there is still anything to light it.
    const strip: MaterialKey = state === 'kept' || state === 'tired' ? 'cabinStrip' : 'cabinTable';
    for (const way of ways)
        skin.box(
            strip,
            [Math.min(way * 0.835, way * 0.9), floor + 1.862, cabin[0] + 0.1],
            [Math.max(way * 0.835, way * 0.9), floor + 1.875, (way > 0 ? door[0] : cabin[1]) - 0.2],
        );
    // The way to the two seats at the front, a curtain drawn across it.
    skin.sheet(
        'cabinCurtain',
        [floor + 0.06, floor + 1.95].map((y) =>
            evenly(0, 1, 40).map(
                (share): Vec3 => [lerp(-0.42, 0.42, share), y, cabin[0] + 0.05 + Math.sin(share * 40) * 0.016],
            ),
        ),
        { towards: [0, 0, 1] },
    );
    skin.rod(
        'metalPaint',
        [-0.5, floor + 1.97, cabin[0] + 0.05],
        [0.5, floor + 1.97, cabin[0] + 0.05],
        [0.01, 0.01],
        7,
    );
};

const made = new Map<WearState, Skin>();

const skinIn = (state: WearState): Skin => {
    const known = made.get(state);
    if (known) return known;

    const skin = new Skin();
    const random = new SeededRandom(hash('small airliner'));
    drawBody(skin);
    drawFittings(skin);
    drawWings(skin);
    drawEngines(skin, random);
    drawWheels(skin);
    drawCabin(skin, state, random);
    made.set(state, skin);
    return skin;
};

/**
 * A propeller airliner standing on its wheels with its door let down as a stair, and nobody aboard. The cabin can be walked from the door to
 * the front, and its lights are on, or trying to be where it has been left as long as `state` says.
 */
export const addAirliner = (context: ChunkContext, placement: PropPlacement, state: WearState = 'kept'): void =>
    context.withFrame(placement, () => {
        const { radius, nose, tail } = airliner;
        skinIn(state).drawIn(context.mesh, `airliner:${state}`);
        const half = halfAt(floor);
        context.addFloorRegion({ x0: -half + 0.05, z0: cabin[0], x1: half + 0.4, z1: cabin[1] }, floor);
        context.addBoxCollider(
            { x0: -half, z0: cabin[0], x1: half, z1: cabin[1] },
            { bottom: floor - 0.5, top: floor - 0.02 },
        );
        for (const { row, way } of seats) {
            const [x, z] = [way * 0.86, seatAt(row)];
            context.addBoxCollider(
                { x0: x - 0.26, z0: z - 0.25, x1: x + 0.26, z1: z + 0.36 },
                { bottom: floor, top: floor + 1.15 },
            );
        }
        const middle = middleOfSpan(door);
        addFlight(context, {
            start: [radius + 1.72, middle],
            heading: Math.PI,
            width: 1.2,
            from: 0,
            to: floor,
            tread: 0.25,
            material: 'metalPaint',
            sideMaterial: white,
            left: { height: 0.85 },
            right: { height: 0.85 },
        });
        // Its sides, inside and out, but for the door.
        const side = (from: Vec2, to: Vec2): void => context.addSegmentCollider(from, to, 0.1, { bottom: 0, top: 3.6 });
        side([-radius + 0.12, cabin[0]], [-radius + 0.12, cabin[1]]);
        side([radius - 0.12, cabin[0]], [radius - 0.12, door[0]]);
        side([radius - 0.12, door[1]], [radius - 0.12, cabin[1]]);
        for (const end of cabin) side([-radius, end], [radius, end]);
        context.addBoxCollider({ x0: -1, z0: nose, x1: 1, z1: cabin[0] }, { bottom: 0, top: 3.4 });
        context.addBoxCollider({ x0: -0.8, z0: cabin[1], x1: 0.8, z1: tail }, { bottom: 1.4, top: 4 });
        const isFailing = state === 'left' || state === 'wrecked';
        for (const z of [-2.2, 1])
            context.addLight([0, floor + 1.8, z], {
                color: 0xffdca8,
                candela: isFailing ? 2 : 3.6,
                behavior: isFailing ? flickeringLight : steadyLight,
                fill: true,
            });
    });
