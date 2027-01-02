import type { MaterialKey } from '../../../materials/materialCatalog';
import { lerp } from '../../../shared/math';
import type { Vec2, Vec3 } from '../../../types/geometry';
import type { Skin } from '../../Skin';
import { bodyAt, jetliner, skinAt, turnAtHeight } from './form';

/**
 * The front of the cabin, as far as the curtain: from the shut door of the cockpit past the galley and the way in, and between the first
 * rows of seats, three on either side of the aisle.
 */
export const cabin = {
    from: 4.34,
    to: 10.3,
    /** How thick the wall of the body is. */
    wall: 0.11,
    rows: [6.95, 7.75, 8.55, 9.35],
    seats: [0.63, 1.095, 1.56],
    /** How far from the middle the seats and the galley begin. */
    aisle: 0.4,
    galley: [4.42, 5.95],
} as const;

const ways = [-1, 1] as const;
const { floor } = jetliner;
const lining: MaterialKey = 'cabinLining';

/** Half the width of the cabin `along` it, `high` over the ground. */
const halfAt = (along: number, high: number): number =>
    Math.abs(skinAt(along, turnAtHeight(along, high), -cabin.wall)[0]);

/** An outline of heights and lengths, drawn out from `x0` to `x1`. */
const extrude = (skin: Skin, material: MaterialKey, outline: readonly Vec2[], [x0, x1]: Vec2): void => {
    const at = (x: number): Vec3[] => outline.map(([y, z]) => [x, y, z]);
    skin.face(material, at(x0), [-1, 0, 0]);
    skin.face(material, at(x1), [1, 0, 0]);
    const middle = [0, 1].map((part) => outline.reduce((sum, point) => sum + point[part], 0) / outline.length);
    for (const [index, [y, z]] of outline.entries()) {
        const [nextY, nextZ] = outline[(index + 1) % outline.length];
        const out: Vec3 = [0, nextZ - z, y - nextY];
        const isOut = out[1] * ((y + nextY) / 2 - middle[0]) + out[2] * ((z + nextZ) / 2 - middle[1]) > 0;
        const length = Math.hypot(out[1], out[2]) || 1;
        skin.face(
            material,
            [
                [x0, y, z],
                [x1, y, z],
                [x1, nextY, nextZ],
                [x0, nextY, nextZ],
            ],
            out.map((part) => (part / length) * (isOut ? 1 : -1)) as Vec3,
        );
    }
};

/** Three seats in a row, facing the nose, with what is kept in the backs of them. */
const drawSeats = (skin: Skin, way: number, z: number): void => {
    for (const from of cabin.seats) {
        const x = way * from;
        const wide: Vec2 = [x - 0.208, x + 0.208];
        extrude(
            skin,
            'cabinSeat',
            [
                [floor + 0.33, z - 0.25],
                [floor + 0.44, z - 0.27],
                [floor + 0.47, z - 0.2],
                [floor + 0.44, z + 0.2],
                [floor + 0.33, z + 0.2],
            ],
            wide,
        );
        extrude(
            skin,
            'cabinSeat',
            [
                [floor + 0.4, z + 0.14],
                [floor + 0.95, z + 0.2],
                [floor + 1.14, z + 0.25],
                [floor + 1.16, z + 0.31],
                [floor + 0.9, z + 0.3],
                [floor + 0.36, z + 0.24],
            ],
            wide,
        );
        extrude(
            skin,
            'linen',
            [
                [floor + 0.92, z + 0.192],
                [floor + 1.145, z + 0.243],
                [floor + 1.17, z + 0.316],
                [floor + 1.0, z + 0.318],
                [floor + 1.15, z + 0.27],
            ],
            [x - 0.14, x + 0.14],
        );
        skin.box(lining, [x - 0.19, floor + 0.6, z + 0.265], [x + 0.19, floor + 0.84, z + 0.292]);
    }
    const [inner, outer] = [cabin.aisle, 1.79];
    for (const x of [0.4, 0.863, 1.328, 1.79]) {
        const at = way * x;
        skin.box('metalDark', [at - 0.02, floor + 0.58, z - 0.16], [at + 0.02, floor + 0.62, z + 0.2]);
    }
    for (const along of [-0.14, 0.14])
        skin.box(
            'metalDark',
            [way > 0 ? inner : -outer, floor + 0.27, z + along - 0.02],
            [way > 0 ? outer : -inner, floor + 0.31, z + along + 0.02],
        );
    for (const x of [0.62, 1.36])
        skin.box('metalDark', [way * x - 0.02, floor, z - 0.18], [way * x + 0.02, floor + 0.3, z + 0.18]);
};

/** A screen across the cabin at `z`, cut to its round, seen from both sides: on each of `beside`, from `inner` out to the wall, up to `high`. */
const drawScreen = (
    skin: Skin,
    material: MaterialKey,
    z: number,
    { beside = ways, inner = 0, high }: { beside?: readonly number[]; inner?: number; high?: number } = {},
): void => {
    const top = high === undefined ? bodyAt(z).top - cabin.wall - 0.02 : floor + high;
    const heights = Array.from({ length: 11 }, (_, index) => lerp(floor, top, index / 10));
    for (const way of beside)
        for (const towards of ways)
            skin.sheet(
                material,
                heights.map((y): Vec3[] => [
                    [way * inner, y, z + towards * 0.015],
                    [way * Math.max(inner, halfAt(z, y)), y, z + towards * 0.015],
                ]),
                { towards: [0, 0, towards] },
            );
    for (const way of beside)
        if (inner) skin.box(material, [way * inner - 0.016, floor, z - 0.016], [way * inner + 0.016, top, z + 0.016]);
};

/** Everything inside that can be seen by whoever comes up the steps and looks in. */
export const drawCabin = (skin: Skin, door: { along: Vec2; round: Vec2 }): void => {
    const { from, to, wall, galley } = cabin;
    const sill = turnAtHeight(5, floor);
    const stations = [from, door.along[0], door.along[1], 5.9, 6.5, 8, 9.2, to];
    const even = Array.from({ length: 29 }, (_, index) => lerp(-sill, sill, index / 28));
    const turns = [...even.filter((turn) => door.round.every((at) => Math.abs(at - turn) > 0.03)), ...door.round].sort(
        (a, b) => a - b,
    );
    const within = (value: number, [start, end]: Vec2): boolean => value > start && value < end;
    skin.sheet(
        (row, place) =>
            within((stations[row] + stations[row + 1]) / 2, door.along) &&
            within((turns[place] + turns[place + 1]) / 2, door.round)
                ? undefined
                : lining,
        stations.map((at) => turns.map((turn) => skinAt(at, turn, -wall))),
        { away: 'axis', isHollow: true },
    );
    // The frame of the door, through the thickness of the body.
    const edge = (corners: readonly Vec2[], towards: Vec3): void =>
        skin.sheet(
            'metalPaint',
            [0, -wall].map((proud) => corners.map(([along, turn]) => skinAt(along, turn, proud))),
            { towards },
        );
    const jamb = Array.from({ length: 9 }, (_, index) => lerp(door.round[0], door.round[1], index / 8));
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
    skin.box('metalPaint', [-1.96, floor - 0.05, door.along[0]], [-1.7, floor + 0.004, door.along[1]]);
    skin.box('cabinCarpet', [-1.86, floor - 0.04, from], [1.86, floor, to]);

    // The cockpit's door is shut, and nobody answers it.
    drawScreen(skin, lining, from + 0.01);
    skin.box('cabinTrim', [-0.3, floor, from + 0.01], [0.3, floor + 1.84, from + 0.035]);
    skin.box('metalDark', [0.2, floor + 0.95, from + 0.03], [0.26, floor + 1.08, from + 0.06]);

    // The galley: carts behind their doors, and ovens over them.
    skin.box(lining, [0.62, floor, galley[0]], [0.66, floor + 2.02, galley[1]]);
    for (const z of galley) drawScreen(skin, lining, z, { beside: [1], inner: 0.62, high: 2.02 });
    skin.box(lining, [0.62, floor + 2, galley[0]], [0.98, floor + 2.02, galley[1]]);
    for (let cart = 0; cart < 4; cart++) {
        const z = galley[0] + 0.04 + cart * 0.37;
        skin.box('metalPaint', [0.6, floor + 0.05, z], [0.62, floor + 1.02, z + 0.34]);
        skin.box('metalDark', [0.585, floor + 0.86, z + 0.08], [0.605, floor + 0.9, z + 0.26]);
        skin.box('airframeBare', [0.6, floor + 1.3, z], [0.62, floor + 1.72, z + 0.34]);
        skin.box('metalDark', [0.585, floor + 1.5, z + 0.03], [0.605, floor + 1.54, z + 0.1]);
    }
    skin.box('metalPaint', [0.56, floor + 1.05, galley[0]], [0.66, floor + 1.08, galley[1]]);

    // Past the door a screen on either side, and then the seats, with the lockers over them.
    for (const way of ways) {
        drawScreen(skin, 'cabinTrim', 6.08, { beside: [way], inner: 0.45, high: 1.62 });
        for (const z of cabin.rows) drawSeats(skin, way, z);
        const locker: readonly Vec2[] = [
            [0.62, 2.06],
            [0.66, 1.84],
            [0.98, 1.6],
            [1.5, 1.53],
            [1.12, 2.02],
            [0.8, 2.22],
        ];
        const profile = locker.map(([x, y]): Vec2 => [way * x, floor + y]);
        for (const [index, [x, y]] of profile.entries()) {
            const [nextX, nextY] = profile[(index + 1) % profile.length];
            const out: Vec3 = [(nextY - y) * way, (x - nextX) * way, 0];
            const length = Math.hypot(out[0], out[1]);
            const isDown = index < 3;
            skin.face(
                lining,
                [
                    [x, y, 6.1],
                    [nextX, nextY, 6.1],
                    [nextX, nextY, to],
                    [x, y, to],
                ],
                out.map((part) => ((isDown ? 1 : -1) * Math.abs(part) * (part === out[0] ? -way : 1)) / length) as Vec3,
            );
        }
        skin.face(
            lining,
            profile.map(([x, y]): Vec3 => [x, y, 6.1]),
            [0, 0, -1],
        );
        for (let z = 7.1; z < to; z += 1)
            skin.box(
                'airframeSeam',
                [way * 0.63 - 0.006, floor + 1.86, z],
                [way * 0.63 + 0.006, floor + 2.05, z + 0.012],
            );
        skin.box('cabinStrip', [way * 0.66 - 0.05, floor + 2.25, 6.1], [way * 0.66 + 0.05, floor + 2.27, to]);
        for (let window = 0; ; window++) {
            const at = jetliner.windows.from + window * jetliner.windows.apart;
            if (at > to) break;
            const turn = way * turnAtHeight(at, jetliner.axis + jetliner.windows.over);
            const corners = Array.from({ length: 16 }, (_, corner): Vec3 => {
                const angle = (corner / 16) * Math.PI * 2;
                const round = (value: number): number => Math.sign(value) * Math.abs(value) ** 0.62;
                return skinAt(
                    at + round(Math.cos(angle)) * 0.115,
                    turn - (way * round(Math.sin(angle)) * 0.17) / 1.95,
                    -wall - 0.006,
                );
            });
            skin.face(window % 3 === 1 ? 'airframeBlind' : 'airframePane', corners, [-way, 0, 0]);
        }
    }
    skin.box('cabinStrip', [-0.09, floor + 2.16, 4.9], [0.09, floor + 2.19, 5.5]);

    // The curtain is drawn. It hangs in folds from wall to wall.
    const top = floor + 2.3;
    skin.sheet(
        'cabinCurtain',
        Array.from({ length: 9 }, (_, row) => {
            const y = lerp(floor + 0.03, top, row / 8);
            const half = halfAt(to, y);
            return Array.from({ length: 97 }, (_, fold): Vec3 => {
                const across = lerp(-half, half, fold / 96);
                return [across, y, to - 0.06 + Math.sin(across * 30) * lerp(0.045, 0.02, row / 8)];
            });
        }),
        { towards: [0, 0, -1] },
    );

    // The door itself, swung out and forward along the body on its arm.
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
    const arm = skinAt(shut, lerp(door.round[0], door.round[1], 0.5), 0.13);
    skin.rod(
        'metalDark',
        arm,
        skinAt(door.along[0] + 0.03, lerp(door.round[0], door.round[1], 0.5), -0.03),
        [0.03, 0.03],
        8,
    );
};
