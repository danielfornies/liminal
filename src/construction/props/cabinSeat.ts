import type { MaterialKey } from '../../materials/materialCatalog';
import { evenly } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Skin } from '../Skin';

const ways = [-1, 1] as const;

/**
 * Something soft or moulded: rings round a middle line, each with its middle, half its width and half its depth, square at its corners by
 * as little as `round` says, and shut at both ends.
 */
export const moulded = (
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
export type SeatState = { isFolded: boolean; isBare: boolean };

/** One seat of a plane, on the floor at its origin and facing −z: a thin back in a moulded shell, a cushion, wings to lean a head on, and a table shut up behind. */
export const drawSeat = (skin: Skin, [x, floor, z]: Vec3, { isFolded, isBare }: SeatState): void => {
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
