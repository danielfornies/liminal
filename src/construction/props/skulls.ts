import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec3 } from '../../types/geometry';
import { addCarving, mirrored } from '../elements/carving';
import type { MeshBatcher } from '../MeshBatcher';
import { capsule, ellipsoid, roundBox, roundCone, type Solid, smoothUnion, subtract } from '../sculpt/sdf';
import { simplified } from '../sculpt/simplify';

/** `part` on either side of the skull. */
const both = (part: (side: -1 | 1) => Solid): [Solid, Solid] => [part(-1), part(1)];

/** A human skull life size, its chin at the origin's height and its face to +z. */
const humanSkull = (): Solid => {
    const bone = smoothUnion(
        0.012,
        ellipsoid([0, 0.108, -0.012], [0.07, 0.076, 0.088]),
        ellipsoid([0, 0.115, 0.052], [0.05, 0.026, 0.026]),
        ellipsoid([0, 0.046, 0.055], [0.031, 0.028, 0.028]),
        ...both((side) => capsule([side * 0.028, 0.068, 0.066], [side * 0.064, 0.078, 0.018], 0.0085)),
        ellipsoid([0, 0.013, 0.06], [0.026, 0.0145, 0.016]),
        ...both((side) => capsule([side * 0.018, 0.011, 0.06], [side * 0.05, 0.026, 0.002], 0.01)),
        ...both((side) => capsule([side * 0.05, 0.026, 0.002], [side * 0.056, 0.078, -0.006], 0.009)),
    );
    const hollows = smoothUnion(
        0,
        ...both((side) => ellipsoid([side * 0.031, 0.094, 0.078], [0.0195, 0.0175, 0.03], [side * -0.25, 1, 0])),
        ...both((side) => ellipsoid([side * 0.082, 0.098, 0.036], [0.017, 0.03, 0.028])),
        ellipsoid([0, 0.071, 0.086], [0.0125, 0.0185, 0.024]),
        roundBox([0, 0.0275, 0.08], [0.034, 0.0035, 0.026], 0.002),
    );
    return subtract(bone, hollows, 0.003);
};

/**
 * A human skull in the current frame, its chin at the origin and its face to +z. Given a `cell` it is meshed that many
 * metres fine, to be looked at closely. Without one it is a skull among many: at the highest detail a fine one thinned
 * where the crown is smooth, which keeps its sockets and jaw for fewer triangles than a coarse one.
 */
export const drawHumanSkull = (mesh: MeshBatcher, material: MaterialKey, cell?: number): void => {
    if (cell === undefined && mesh.detail > 1)
        mesh.sculpture(material, 'humanSkullThinned', 0.0165, humanSkull, (fine) => simplified(fine, 0.25));
    else mesh.sculpture(material, 'humanSkull', cell ?? 0.0245, humanSkull);
};

/** The skull of a grazing beast, its cheeks resting on the ground at the origin and its nose out along +z. */
const beastSkull = (): Solid => {
    const bone = smoothUnion(
        0.018,
        ellipsoid([0, 0.1, -0.07], [0.078, 0.062, 0.085]),
        capsule([-0.075, 0.142, 0], [0.075, 0.142, 0], 0.022),
        roundCone([0, 0.115, 0.03], [0, 0.072, 0.3], 0.052, 0.026),
        ...both((side) => capsule([side * 0.088, 0.1, 0.03], [side * 0.04, 0.06, 0.2], 0.013)),
        ...both((side) => capsule([side * 0.03, 0.045, 0.1], [side * 0.022, 0.045, 0.28], 0.014)),
    );
    const hollows = smoothUnion(
        0,
        ...both((side) => ellipsoid([side * 0.087, 0.12, 0.045], [0.03, 0.026, 0.036])),
        ...both((side) => ellipsoid([side * 0.09, 0.1, -0.05], [0.024, 0.032, 0.036])),
        ellipsoid([0, 0.092, 0.3], [0.017, 0.022, 0.062], [0, 1, -0.15]),
        ellipsoid([0, 0.02, 0.16], [0.02, 0.034, 0.15]),
    );
    return subtract(bone, hollows, 0.004);
};

/** A horn's core: where each length of it ends, and how thick it is there. */
type Horn = readonly (readonly [Vec3, number])[];

const steerHorn: Horn = [
    [[0.07, 0.145, -0.02], 0.03],
    [[0.15, 0.16, -0.03], 0.026],
    [[0.24, 0.165, -0.01], 0.021],
    [[0.32, 0.2, 0.03], 0.015],
    [[0.36, 0.27, 0.06], 0.002],
];

const ramHorn: Horn = [
    [[0.055, 0.155, -0.02], 0.034],
    [[0.1, 0.2, -0.07], 0.034],
    [[0.15, 0.185, -0.135], 0.031],
    [[0.185, 0.115, -0.145], 0.027],
    [[0.2, 0.055, -0.09], 0.023],
    [[0.205, 0.045, -0.02], 0.018],
    [[0.215, 0.08, 0.03], 0.013],
    [[0.235, 0.125, 0.035], 0.002],
];

/** A horn in ridged lengths, four-sided, each flaring over the foot of the next. */
const hornStones = (horn: Horn): Vec3[][] =>
    horn.slice(1).map(([to, thinner], length) => {
        const [from, thick] = horn[length];
        const ends: [Vec3, number][] = [
            [from, thick * 1.08],
            [to, thinner * 0.94],
        ];
        return ends.flatMap(([[x, y, z], radius]) =>
            [
                [1, 0, 0],
                [-1, 0, 0],
                [0, 1, 0],
                [0, -1, 0],
                [0, 0, 1],
                [0, 0, -1],
            ].map(([dx, dy, dz]): Vec3 => [x + dx * radius, y + dy * radius, z + dz * radius]),
        );
    });

/** The bleached skull of a `beast` long gone, lying on the ground with its horns still on it. */
export const drawBeastSkull = (mesh: MeshBatcher, material: MaterialKey, beast: 'ram' | 'steer'): void => {
    mesh.sculpture(material, 'beastSkull', 0.024, beastSkull);
    addCarving(mesh, material, `beastHorns:${beast}`, () =>
        mirrored(hornStones(beast === 'ram' ? ramHorn : steerHorn)),
    );
};
