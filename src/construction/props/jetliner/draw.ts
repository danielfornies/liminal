import type { MaterialKey } from '../../../materials/materialCatalog';
import { lerp } from '../../../shared/math';
import type { Vec2, Vec3 } from '../../../types/geometry';
import { type Sheet, Skin } from '../../Skin';
import { bodyAt, jetliner, skinAt, turnAtHeight, wingSection } from './form';

/** How finely it is drawn: as it is walked round, or as it stands a long way off. */
export type JetlinerGrain = 'near' | 'far';

const ways = [-1, 1] as const;
const white: MaterialKey = 'airframeWhite';
const grey: MaterialKey = 'airframeGrey';
const bare: MaterialKey = 'airframeBare';

const evenly = (from: number, to: number, count: number): number[] =>
    Array.from({ length: count + 1 }, (_, index) => lerp(from, to, index / count));

/** A patch laid on the skin of the body, its corners each so far along and so far round, `proud` of it by a hair. */
const patch = (
    skin: Skin,
    material: MaterialKey,
    [a, b, c, d]: readonly [Vec2, Vec2, Vec2, Vec2],
    proud: number,
    [down, across]: Vec2 = [3, 3],
): void => {
    const rows: Sheet = evenly(0, 1, down).map((v) =>
        evenly(0, 1, across).map((u) => {
            const [along, turn] = [0, 1].map((part) => lerp(lerp(a[part], b[part], u), lerp(d[part], c[part], u), v));
            return skinAt(along, turn, proud);
        }),
    );
    const [along, turn] = [0, 1].map((part) => (a[part] + b[part] + c[part] + d[part]) / 4);
    const { top, foot } = bodyAt(along);
    const out = skinAt(along, turn);
    skin.sheet(material, rows, { towards: [out[0], out[1] - (top + foot) / 2, 0] });
};

/** A door on the left that stands open, as the body's skin has it: from where to where along it, and from its sill to its head round it. */
export type Doorway = { along: Vec2; round: Vec2 };

const doorwayOf = ({ from, wide, high }: { from: number; wide: number; high: number }): Doorway => {
    const at = from + wide / 2;
    return {
        along: [from, from + wide],
        round: [-turnAtHeight(at, jetliner.floor), -turnAtHeight(at, jetliner.floor + high)],
    };
};

/** The two doors on the left that stand open, at the front and at the back. */
export const doorways = (): readonly [Doorway, Doorway] => [doorwayOf(jetliner.door), doorwayOf(jetliner.backDoor)];

const bodyStations = (grain: JetlinerGrain): number[] => {
    const [front, back] = doorways();
    if (grain === 'far') return [0, 0.2, 0.8, 1.75, 2.6, 3.8, 6, 14, 23.6, 27.5, 31.5, 35.3, 37.57];

    const nose = [0, 0.03, 0.08, 0.15, 0.25, 0.4, 0.6, 0.85, 1.15, 1.45, 1.75, 2, 2.3, 2.6, 2.9, 3.2, 3.6, 4.1];
    return [
        ...nose,
        ...front.along,
        6,
        6.7,
        ...evenly(8, 23, 10),
        ...evenly(23.6, 29.5, 9),
        ...back.along,
        ...evenly(31.6, 37.3, 9),
        37.57,
    ];
};

/** The body: white over grey, its foot drawn up to a tail, and the doors on its left standing open. */
const drawBody = (skin: Skin, grain: JetlinerGrain): void => {
    const open = doorways();
    const [line, low] = [2.05, 1.8];
    /** The grey of the belly begins at one height all along, so it runs out where the body draws up to its nose and its tail. */
    const settled = (at: number, turn: number): number => {
        const [round, split] = [Math.abs(turn), Math.max(low, turnAtHeight(at, jetliner.axis - 0.95))];
        if (round <= low) return turn;
        const past =
            round <= line
                ? lerp(low, split, (round - low) / (line - low))
                : lerp(split, Math.PI, (round - line) / (Math.PI - line));
        return Math.sign(turn) * past;
    };
    const fine = grain === 'near';
    const even = evenly(-Math.PI, Math.PI, fine ? 64 : 18).slice(0, -1);
    const kept = fine ? [...open.flatMap(({ round }) => round), -line, line] : [-line, line];
    const turns = [...even.filter((turn) => kept.every((at) => Math.abs(at - turn) > 0.03)), ...kept].sort(
        (a, b) => a - b,
    );
    const stations = bodyStations(grain);
    const within = (value: number, [from, to]: Vec2): boolean => value > from && value < to;
    skin.sheet(
        (row, place) => {
            const at = (stations[row] + stations[row + 1]) / 2;
            const turn = place + 1 < turns.length ? (turns[place] + turns[place + 1]) / 2 : Math.PI;
            if (fine && open.some(({ along, round }) => within(at, along) && within(turn, round))) return undefined;
            return Math.abs(turn) > line ? grey : white;
        },
        stations.map((at) => turns.map((turn) => skinAt(at, settled(at, turn)))),
        { isRound: true, away: 'axis' },
    );
    // The small turbine at the very end of it breathes out through its tail.
    const { top, foot } = bodyAt(jetliner.length);
    skin.rod('metalDark', [0, (top + foot) / 2, 37.5], [0, (top + foot) / 2, 37.6], [0.1, 0.09], 12);
};

/** The fairing under the body where the wings go through it, and its wheels are folded up into. */
const drawFairing = (skin: Skin, grain: JetlinerGrain): void => {
    const swell = (share: number): number => Math.sin(Math.PI * Math.min(1, Math.max(0, share))) ** 0.55;
    const [start, end] = [10.4, 22.6];
    const rows = evenly(0, 1, grain === 'near' ? 22 : 7).map((share) =>
        evenly(-1, 1, grain === 'near' ? 22 : 8).map((across): Vec3 => {
            const turn = across * 1.62;
            const [half, deep] = [1.55 + 0.66 * swell(share), 0.9 + 0.5 * swell(share)];
            // Squarer than a circle, as a box for wheels is.
            const square = (value: number): number => Math.sign(value) * Math.abs(value) ** 0.72;
            return [square(Math.sin(turn)) * half, 2.72 - square(Math.cos(turn)) * deep, lerp(start, end, share)];
        }),
    );
    skin.sheet(grey, rows, { towards: [0, -1, 0] });
};

/** Something flat that flies: its stations out from the body, each a section of it `chord` long, its `front` edge bare metal where that is kept warm in the cold. */
const drawBlade = (
    skin: Skin,
    stations: readonly { chord: number; thick: number; place: (along: number, over: number) => Vec3 }[],
    {
        points,
        paint,
        front = paint,
        towards,
    }: { points: number; paint: MaterialKey; front?: MaterialKey; towards: Vec3 },
): void => {
    const sheets = (side: 'over' | 'under'): Vec3[][] =>
        stations.map(({ chord, thick, place }) =>
            wingSection(thick, points)[side].map(([along, high]) => place(along * chord, high * chord)),
        );
    const [above, below] = [sheets('over'), sheets('under')];
    const edged = (_: number, place: number): MaterialKey => (place < Math.ceil(points * 0.2) ? front : paint);
    skin.sheet(edged, above, { towards });
    skin.sheet(edged, below, { towards: [-towards[0], -towards[1], -towards[2]] });
    const last = stations.length - 1;
    const tip: Sheet = [above[last], below[last]];
    const out = above[last][0].map((part, axis) => part - above[0][0][axis]) as Vec3;
    skin.sheet(paint, tip, { towards: out });
};

const wingAt = (out: number): { lead: number; chord: number; high: number; thick: number } => {
    const { stations } = jetliner.wing;
    const inner = out < stations[1].out ? 0 : 1;
    const [from, to] = [stations[inner], stations[inner + 1]];
    const t = (out - from.out) / (to.out - from.out);
    return {
        lead: lerp(from.lead, to.lead, t),
        chord: lerp(from.chord, to.chord, t),
        // It bends up a little towards its tip, which carries nothing on the ground.
        high: lerp(from.high, to.high, t) - (inner ? 0.14 * Math.sin(Math.PI * t) : 0),
        thick: lerp(from.thick, to.thick, t),
    };
};

/** The wings, a small fence at each tip and the covers of the flaps' tracks under them. */
const drawWings = (skin: Skin, grain: JetlinerGrain): void => {
    const fine = grain === 'near';
    const stations = fine ? [1.6, 2.6, 3.6, 4.6, 5.5, 6.4, 7.6, 9, 10.5, 12, 13.5, 15, 16.2, 16.9] : [1.6, 6.4, 16.9];
    for (const way of ways) {
        drawBlade(
            skin,
            stations.map((out) => {
                const { lead, chord, high, thick } = wingAt(out);
                return { chord, thick, place: (along, over) => [way * out, high + over, lead + along] };
            }),
            { points: fine ? 17 : 6, paint: grey, front: bare, towards: [0, 1, 0] },
        );
        const tip = wingAt(16.9);
        const x = way * 16.93;
        const fence: Vec3[] = [
            [x, tip.high + 0.02, tip.lead + 0.2],
            [x, tip.high + 0.56, tip.lead + 1.2],
            [x, tip.high + 0.56, tip.lead + 1.5],
            [x, tip.high + 0.02, tip.lead + 1.56],
            [x, tip.high - 0.44, tip.lead + 1.52],
            [x, tip.high - 0.44, tip.lead + 1.26],
        ];
        for (const face of ways)
            skin.face(
                'airframeFin',
                fence.map(([, y, z]) => [x + face * 0.025, y, z]),
                [face, 0, 0],
            );
        if (!fine) continue;

        for (const out of [4.9, 8.6, 12.2]) {
            const { lead, chord, high } = wingAt(out);
            const [from, to] = [lead + chord * 0.52, lead + chord + 0.75];
            const thick = 0.2 - out * 0.006;
            const rows = evenly(0, 1, 12).map((share) => {
                const swell = Math.sin(Math.PI * Math.min(1, share * 0.96 + 0.03)) ** 0.6 * thick;
                const middle = high - 0.16 - 0.12 * share;
                return evenly(0, Math.PI * 2, 12)
                    .slice(0, -1)
                    .map(
                        (turn): Vec3 => [
                            way * out + Math.cos(turn) * swell * 0.62,
                            middle + Math.sin(turn) * swell,
                            lerp(from, to, share),
                        ],
                    );
            });
            skin.sheet(grey, rows, { isRound: true, away: 'axis' });
        }
        // The gaps between the wing and its flaps, its ailerons and its spoilers.
        const gap = (from: Vec2, to: Vec2): void => {
            const points = evenly(0, 1, 6).map((t): Vec3 => {
                const [out, share] = [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
                const { lead, chord, high, thick } = wingAt(out);
                const section = wingSection(thick, 41).over;
                const over = section.reduce((best, point) =>
                    Math.abs(point[0] - share) < Math.abs(best[0] - share) ? point : best,
                )[1];
                return [way * out, high + over * chord + 0.014, lead + share * chord];
            });
            const isAlong = Math.abs(from[0] - to[0]) > 0.5;
            const wide: Vec3 = isAlong ? [0, 0, 0.022] : [0.022, 0, 0];
            skin.sheet(
                'airframeSeam',
                [points, points.map(([a, b, c]): Vec3 => [a + wide[0], b + wide[1], c + wide[2]])],
                { towards: [0, 1, 0] },
            );
        };
        gap([2.2, 0.74], [6.4, 0.72]);
        gap([6.4, 0.72], [13.4, 0.73]);
        gap([13.4, 0.73], [16.5, 0.74]);
        for (const out of [6.4, 13.4, 16.5]) gap([out, 0.73], [out, 0.99]);
        gap([6.6, 0.58], [13.2, 0.59]);
    }
};

/** The fin, in the one colour it has, and the planes at either side of its foot. */
const drawTail = (skin: Skin, grain: JetlinerGrain): void => {
    const points = grain === 'near' ? 15 : 6;
    const shares = grain === 'near' ? evenly(0, 1, 6) : [0, 1];
    const [foot, top] = jetliner.fin;
    drawBlade(
        skin,
        shares.map((share) => ({
            chord: lerp(foot.chord, top.chord, share),
            thick: 0.1,
            place: (along, over) => [over, lerp(foot.high, top.high, share), lerp(foot.lead, top.lead, share) + along],
        })),
        { points, paint: 'airframeFin', towards: [1, 0, 0] },
    );
    // The body runs up into the fin in a low spine before it.
    const spine = (y: number, z: number): Vec3[] => [
        [-0.05, y, z],
        [0.05, y, z],
    ];
    for (const way of ways)
        skin.face(
            white,
            [
                [way * 0.06, 5.84, 27.4],
                [way * 0.1, 6.55, 30.3],
                [way * 0.14, 5.7, 31],
            ],
            [way, 0.3, 0],
        );
    skin.face(white, [...spine(5.84, 27.4), ...spine(6.55, 30.3).reverse()], [0, 1, -0.3]);
    const [root, tip] = jetliner.tailPlane;
    for (const way of ways)
        drawBlade(
            skin,
            shares.map((share) => ({
                chord: lerp(root.chord, tip.chord, share),
                thick: 0.1,
                place: (along, over) => [
                    way * lerp(root.out, tip.out, share),
                    lerp(root.high, tip.high, share) + over,
                    lerp(root.lead, tip.lead, share) + along,
                ],
            })),
            { points, paint: grey, front: bare, towards: [0, 1, 0] },
        );
};

/** A shape turned on the long axis of an engine, its mouth at `at`: each step so far back from there, and so wide. It is seen from inside where it `isHollow`. */
const turned = (
    skin: Skin,
    material: MaterialKey | ((row: number) => MaterialKey),
    at: Vec3,
    steps: readonly Vec2[],
    around: number,
    isHollow = false,
): void => {
    const rows = steps.map(([back, radius]) =>
        evenly(0, Math.PI * 2, around)
            .slice(0, -1)
            .map((turn): Vec3 => [at[0] + Math.cos(turn) * radius, at[1] + Math.sin(turn) * radius, at[2] + back]),
    );
    skin.sheet(material, rows, { isRound: true, away: 'axis', isHollow });
};

/** The two engines under the wings: a bright lip, the fan inside with its white curl, and the hot end behind. */
const drawEngines = (skin: Skin, grain: JetlinerGrain): void => {
    const fine = grain === 'near';
    const around = fine ? 40 : 12;
    const { out, high, inlet } = jetliner.engine;
    for (const way of ways) {
        const at: Vec3 = [way * out, high, inlet];
        const outer: Vec2[] = [
            [0, 0.93],
            [0.02, 0.985],
            [0.09, 1.035],
            [0.22, 1.085],
            [0.55, 1.15],
            [1.05, 1.19],
            [1.7, 1.185],
            [2.4, 1.13],
            [3, 1.04],
            [3.45, 0.95],
        ];
        turned(
            skin,
            (row) => (row < 3 ? bare : white),
            at,
            fine ? outer : [outer[0], outer[3], outer[5], outer[9]],
            around,
        );
        turned(
            skin,
            (row) => (row < 1 ? bare : 'metalDark'),
            at,
            fine
                ? [
                      [0, 0.93],
                      [0.07, 0.885],
                      [0.3, 0.855],
                      [0.95, 0.875],
                  ]
                : [
                      [0, 0.93],
                      [0.5, 0.86],
                  ],
            around,
            true,
        );
        const core: Vec2[] = [
            [2.9, 0.68],
            [3.6, 0.64],
            [4.3, 0.53],
            [4.85, 0.42],
        ];
        turned(skin, 'airframeBare', at, core, fine ? 28 : 8);
        turned(
            skin,
            'metalDark',
            at,
            [
                [4.5, 0.3],
                [5, 0.19],
                [5.45, 0.03],
            ],
            fine ? 18 : 6,
        );
        for (const [back, radius] of [
            [1.02, 0.87],
            [3.3, 0.93],
            [4.7, 0.41],
        ])
            skin.face(
                'rubber',
                evenly(0, Math.PI * 2, around)
                    .slice(0, -1)
                    .map(
                        (turn): Vec3 => [at[0] + Math.cos(turn) * radius, high + Math.sin(turn) * radius, inlet + back],
                    ),
                [0, 0, back < 2 ? -1 : 1],
            );
        // The pylon it hangs by.
        const { lead } = wingAt(out);
        const pylon: Vec3[] = [
            [0, high + 1.1, inlet + 0.9],
            [0, high + 1.32, inlet + 2.1],
            [0, wingAt(out).high + 0.12, lead + 0.25],
            [0, wingAt(out).high - 0.2, lead + 2.9],
            [0, high + 0.56, inlet + 4.5],
            [0, high + 0.6, inlet + 3],
        ];
        for (const face of ways)
            skin.face(
                white,
                pylon.map(([, y, z]) => [at[0] + face * 0.13, y, z]),
                [face, 0, 0],
            );
        skin.face(
            white,
            [
                [at[0] - 0.13, pylon[0][1], pylon[0][2]],
                [at[0] + 0.13, pylon[0][1], pylon[0][2]],
                [at[0] + 0.13, pylon[1][1], pylon[1][2]],
                [at[0] - 0.13, pylon[1][1], pylon[1][2]],
            ],
            [0, 1, -0.2],
        );
        skin.face(
            white,
            [
                [at[0] - 0.13, pylon[1][1], pylon[1][2]],
                [at[0] + 0.13, pylon[1][1], pylon[1][2]],
                [at[0] + 0.13, pylon[2][1], pylon[2][2]],
                [at[0] - 0.13, pylon[2][1], pylon[2][2]],
            ],
            [0, 1, -0.2],
        );
        if (!fine) continue;

        // The fan: broad blades, each twisted from its root to its tip, round a cone.
        const blades = 24;
        for (let blade = 0; blade < blades; blade++) {
            const turn = (blade / blades) * Math.PI * 2;
            const rows = evenly(0, 1, 4).map((share) => {
                const radius = lerp(0.27, 0.862, share);
                const [twist, half] = [lerp(0.35, 1.08, share), lerp(0.09, 0.13, share)];
                return ways.map((edge): Vec3 => {
                    const round = turn + (edge * Math.sin(twist) * half) / radius;
                    return [
                        at[0] + Math.cos(round) * radius,
                        high + Math.sin(round) * radius,
                        inlet + 0.86 + edge * Math.cos(twist) * half,
                    ];
                });
            });
            skin.sheet('airframeBlade', rows, { towards: [0, 0, -1] });
        }
        turned(
            skin,
            'metalDark',
            at,
            [
                [0.38, 0.01],
                [0.45, 0.08],
                [0.58, 0.17],
                [0.74, 0.245],
                [0.92, 0.285],
            ],
            24,
        );
        // The mark painted on the cone, so that anyone can see whether it turns.
        const curl = evenly(0, 1, 9).map((t) => {
            const [turn, radius] = [0.6 + t * 2.6, lerp(0.05, 0.2, t)];
            const back = lerp(0.41, 0.63, t) - 0.012;
            return [0.72, 1.18].map(
                (share): Vec3 => [
                    at[0] + Math.cos(turn) * radius * share,
                    high + Math.sin(turn) * radius * share,
                    inlet + back + (share - 0.95) * 0.1 - 0.01,
                ],
            );
        });
        skin.sheet(white, curl, { towards: [0, 0, -1] });
        turned(
            skin,
            'airframeSeam',
            at,
            [
                [1.52, 1.1905],
                [1.545, 1.1905],
            ],
            around,
        );
    }
};

/** A wheel on its axle, its hub in the middle. */
const drawWheel = (skin: Skin, [x, y, z]: Vec3, radius: number, half: number, around: number): void => {
    const profile: Vec2[] = [
        [-half * 0.72, radius * 0.56],
        [-half, radius * 0.7],
        [-half * 0.94, radius * 0.9],
        [-half * 0.6, radius],
        [half * 0.6, radius],
        [half * 0.94, radius * 0.9],
        [half, radius * 0.7],
        [half * 0.72, radius * 0.56],
    ];
    const rows = profile.map(([across, wide]) =>
        evenly(0, Math.PI * 2, around)
            .slice(0, -1)
            .map((turn): Vec3 => [x + across, y + Math.cos(turn) * wide, z + Math.sin(turn) * wide]),
    );
    skin.sheet('rubber', rows, { isRound: true, away: 'middle' });
    skin.rod('metalPaint', [x - half * 0.6, y, z], [x + half * 0.6, y, z], [radius * 0.57, radius * 0.57], around);
    skin.rod('metalDark', [x - half * 0.95, y, z], [x + half * 0.95, y, z], [radius * 0.2, radius * 0.2], 10);
};

/** What it stands on: two small wheels under the nose, and two large ones at the root of each wing. */
const drawWheels = (skin: Skin, grain: JetlinerGrain): void => {
    const around = grain === 'near' ? 28 : 8;
    const { noseWheel, mainWheel } = jetliner;
    for (const way of ways)
        drawWheel(skin, [way * noseWheel.apart, noseWheel.radius, noseWheel.at], noseWheel.radius, 0.11, around);
    skin.rod(
        'metalPaint',
        [-noseWheel.apart, noseWheel.radius, noseWheel.at],
        [noseWheel.apart, noseWheel.radius, noseWheel.at],
        [0.05, 0.05],
    );
    skin.rod('chrome', [0, noseWheel.radius, noseWheel.at], [0, 1.1, noseWheel.at - 0.06], [0.055, 0.055]);
    skin.rod('metalPaint', [0, 0.85, noseWheel.at - 0.04], [0, 2.1, noseWheel.at - 0.14], [0.085, 0.1]);
    skin.rod('metalPaint', [0, 0.95, noseWheel.at - 0.06], [0, 1.95, noseWheel.at - 1.1], [0.04, 0.045], 8);
    for (const way of ways) {
        // The doors it came down through hang open beside it.
        skin.box(white, [way * 0.36 - 0.015, 1.3, noseWheel.at + 0.1], [way * 0.36 + 0.015, 1.9, noseWheel.at + 0.8]);
        const { at, out, radius, apart } = mainWheel;
        for (const beside of ways) drawWheel(skin, [way * out + beside * apart, radius, at], radius, 0.2, around);
        skin.rod('metalPaint', [way * out - apart, radius, at], [way * out + apart, radius, at], [0.08, 0.08]);
        skin.rod('chrome', [way * out, radius, at], [way * out, 1.25, at - 0.02], [0.085, 0.085]);
        skin.rod('metalPaint', [way * out, 1.1, at - 0.02], [way * out, 2.55, at - 0.1], [0.13, 0.15], 14);
        skin.rod('metalPaint', [way * out, 1.25, at - 0.05], [way * 2.25, 2.4, at - 0.1], [0.055, 0.065], 8);
        skin.rod('metalPaint', [way * out, 1.5, at - 0.1], [way * out, 2.5, at - 1.05], [0.04, 0.05], 8);
        skin.box(grey, [way * (out + 0.24) - 0.02, 1.02, at - 0.5], [way * (out + 0.24) + 0.02, 2.5, at + 0.42]);
    }
};

/** Everything let into the skin that the eye looks for: panes, windows, doors and the seams of its plates. */
const drawFittings = (skin: Skin): void => {
    const turn = (degrees: number): number => (degrees * Math.PI) / 180;
    for (const way of ways) {
        /** One pane of the cockpit, its corners so far along and so many degrees round, in its black frame. */
        const pane = (corners: readonly [Vec2, Vec2, Vec2, Vec2]): void => {
            const placed = corners.map(([along, degrees]): Vec2 => [along, way * turn(degrees)]);
            const middle = [0, 1].map((part) => placed.reduce((sum, corner) => sum + corner[part], 0) / 4);
            const wider = placed.map(
                ([along, round]): Vec2 => [
                    middle[0] + (along - middle[0]) * 1.1,
                    middle[1] + (round - middle[1]) * 1.13,
                ],
            );
            patch(skin, 'rubber', wider as [Vec2, Vec2, Vec2, Vec2], 0.008, [5, 5]);
            patch(skin, 'airframePane', placed as [Vec2, Vec2, Vec2, Vec2], 0.014, [5, 5]);
        };
        pane([
            [1.84, 3],
            [2.12, 47],
            [2.68, 35],
            [2.56, 3],
        ]);
        pane([
            [2.2, 52],
            [2.84, 64.5],
            [3.12, 48],
            [2.78, 38.5],
        ]);
        pane([
            [2.95, 65.5],
            [3.56, 66],
            [3.52, 54],
            [3.22, 49.5],
        ]);

        const seam = (from: Vec2, to: Vec2, wide = 0.014): void => {
            const isAlong = Math.abs(from[0] - to[0]) > 0.01;
            const [aside, round] = isAlong ? [0, wide / 2 / 1.9] : [wide / 2, 0];
            patch(
                skin,
                'airframeSeam',
                [
                    [from[0] - aside, from[1] - round],
                    [to[0] - aside, to[1] - round],
                    [to[0] + aside, to[1] + round],
                    [from[0] + aside, from[1] + round],
                ],
                0.01,
                [1, isAlong ? 3 : Math.max(6, Math.ceil(Math.abs(to[1] - from[1]) * 12))],
            );
        };
        const outline = (from: number, wide: number, [low, high]: Vec2): void => {
            const at = from + wide / 2;
            const [sill, head] = [way * turnAtHeight(at, low), way * turnAtHeight(at, high)];
            seam([from, sill], [from, head], 0.022);
            seam([from + wide, sill], [from + wide, head], 0.022);
            seam([from, sill], [from + wide, sill], 0.022);
            seam([from, head], [from + wide, head], 0.022);
        };
        const { floor, door, backDoor, windows } = jetliner;
        outline(door.from, door.wide, [floor, floor + door.high]);
        outline(backDoor.from, backDoor.wide, [floor, floor + backDoor.high]);
        for (const from of [14.75, 15.82]) outline(from, 0.53, [floor + 0.32, floor + 1.36]);
        // The holds open on the right.
        if (way > 0) for (const from of [8.3, 24.4]) outline(from, 1.82, [2.02, 3.2]);
        for (const at of [5.95, 9.9, 13.6, 18.6, 22.4, 25.9, 29.6, 33])
            seam([at, 0], [at, way * (at > 12 && at < 21 ? 1.95 : Math.PI)], 0.012);

        // The cabin's windows: a grey frame, the pane, and behind some of them the blind drawn down.
        const [half, tall] = [windows.size[0] / 2, windows.size[1] / 2];
        const count = Math.floor((windows.to - windows.from) / windows.apart);
        for (let index = 0; index <= count; index++) {
            const at = windows.from + index * windows.apart;
            const middle = way * turnAtHeight(at, jetliner.axis + windows.over);
            /** A rounded window on the skin, its upper part alone where a blind is `drawn` so far down. */
            const light = (material: MaterialKey, grow: number, proud: number, drawn = 1): void => {
                const round = Array.from({ length: 20 }, (_, corner): Vec2 => {
                    const angle = (corner / 20) * Math.PI * 2;
                    const square = (value: number): number => Math.sign(value) * Math.abs(value) ** 0.62;
                    return [square(Math.cos(angle)) * (half + grow), square(Math.sin(angle)) * (tall + grow)];
                });
                const clipped = round.map(
                    ([along, up]): Vec2 => [along, Math.max(up, tall + grow - drawn * 2 * (tall + grow))],
                );
                const points = clipped.map(([along, up]) => skinAt(at + along, middle - (way * up) / 2.02, proud));
                skin.face(material, points, [way, 0.12, 0]);
            };
            light('airframeSeam', 0.022, 0.006);
            light('cabinWindow', 0, 0.01);
            // By its number alone, so that it is the same plane from every room it stands in.
            const blind = ((index * 7 + (way > 0 ? 3 : 0)) * 37) % 11;
            if (blind < 6) light('airframeBlind', 0.001, 0.014, blind < 3 ? 1 : 0.3 + blind * 0.1);
        }
    }
    // The aerials along its back and its belly.
    for (const [z, high, way] of [
        [9.2, 0.34, 1],
        [20.6, 0.3, 1],
        [11, 0.28, -1],
    ]) {
        const { top, foot } = bodyAt(z);
        const from = way > 0 ? top - 0.02 : foot + 0.02;
        for (const face of ways)
            skin.face(
                white,
                [
                    [face * 0.012, from, z - 0.16],
                    [face * 0.012, from + way * high, z + 0.1],
                    [face * 0.012, from + way * high, z + 0.2],
                    [face * 0.012, from, z + 0.22],
                ],
                [face, 0, 0],
            );
    }
};

const drawn = new Map<JetlinerGrain, Skin>();

/** The whole airliner, made once. */
export const jetlinerSkin = (grain: JetlinerGrain): Skin => {
    const known = drawn.get(grain);
    if (known) return known;

    const skin = new Skin();
    for (const draw of [drawBody, drawFairing, drawWings, drawTail, drawEngines, drawWheels]) draw(skin, grain);
    if (grain === 'near') drawFittings(skin);
    drawn.set(grain, skin);
    return skin;
};
