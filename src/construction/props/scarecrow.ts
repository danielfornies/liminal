import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { capsule, displace, ellipsoid, roundBox, roundCone, type Solid, smoothUnion } from '../sculpt/sdf';

/** How far a coat's hem hangs below its shoulders. */
const hem = 0.78;

/** What the cloth of a scarecrow does as it hangs: long folds that deepen towards the hem. */
const folds = (across: number, down: number, turn: number): number =>
    Math.sin(across * 41 + turn * 3 + Math.sin(down * 7) * 0.9) * 0.013 * Math.min(1, 0.25 + down * 1.4);

/** `solid` torn off along its lower edge, `at` metres down, in rags of different lengths. */
const tornAt = (solid: Solid, at: number, deep: number): Solid => ({
    field: (x, y, z) => {
        const angle = Math.atan2(z, x);
        const rag = deep * (0.55 * Math.sin(angle * 5 + 1.3) + 0.45 * Math.sin(angle * 11 + x * 9));
        return Math.max(solid.field(x, y, z), -at + rag - y);
    },
    bounds: solid.bounds,
});

/** The coat, its collar at the origin: square over the crossbar, taken in by its rope and flaring in folds to a torn hem. */
const coatSolid = (): Solid => {
    const cloth = smoothUnion(
        0.07,
        roundBox([0, -0.09, 0], [0.2, 0.085, 0.085], 0.06),
        roundCone([0, -0.14, 0], [0, -0.42, 0], 0.15, 0.115),
        roundCone([0, -0.46, 0.005], [0.015, -0.84, 0.01], 0.125, 0.23),
    );
    const flat: Solid = {
        field: (x, y, z) => cloth.field(x, y, z * 1.35) * 0.74,
        bounds: [
            [-0.3, -1, -0.24],
            [0.3, 0.05, 0.24],
        ],
    };
    return tornAt(
        displace(flat, (x, y, z) => folds(Math.atan2(z, x) * 0.16, -y, z > 0 ? 1 : 2), 0.016),
        hem,
        0.07,
    );
};

/** One sleeve along +x from the shoulder at the origin, slipping off the crossbar's end and hanging open at its cuff. */
const sleeveSolid = (): Solid => {
    const cloth = smoothUnion(
        0.05,
        roundCone([0.05, -0.03, 0], [0.62, -0.045, 0], 0.088, 0.07),
        roundCone([0.3, -0.06, 0], [0.64, -0.17, 0.01], 0.05, 0.075),
        ellipsoid([0.66, -0.15, 0.005], [0.05, 0.13, 0.06]),
    );
    return displace(
        cloth,
        (x, y, z) => Math.sin(x * 34 + y * 21 + (z > 0 ? 0 : 2)) * 0.01 * Math.min(1, x * 1.8),
        0.012,
    );
};

/** A stuffed sack tied at the neck, sagging to one side, its corners left standing like ears. */
const sackSolid = (): Solid => {
    const sack = smoothUnion(
        0.05,
        ellipsoid([0.012, 0.15, 0], [0.118, 0.135, 0.115]),
        ellipsoid([-0.02, 0.075, 0.02], [0.09, 0.075, 0.095]),
        roundCone([0, 0.03, 0], [0, -0.05, 0], 0.045, 0.075),
        capsule([0.075, 0.235, 0], [0.115, 0.285, -0.01], 0.016),
        capsule([-0.075, 0.235, 0], [-0.125, 0.265, 0.01], 0.014),
    );
    return displace(
        sack,
        (x, y, z) => Math.sin(Math.atan2(z, x) * 9) * 0.008 * Math.max(0, Math.min(1, (0.14 - y) * 9)),
        0.009,
    );
};

/** A felt hat with its crown knocked in and its brim gone soft, standing on a head whose top is at the origin. */
const hatSolid = (): Solid => {
    const brim: Solid = {
        field: (x, y, z) => {
            const out = Math.hypot(x, z);
            const sag = 0.035 * Math.sin(Math.atan2(z, x) * 2 + 0.6) * (out / 0.28) ** 2 - 0.28 * out ** 2;
            return Math.max(Math.abs(y - sag) - 0.02, out - 0.275 - 0.012 * Math.sin(Math.atan2(z, x) * 5)) * 0.8;
        },
        bounds: [
            [-0.3, -0.09, -0.3],
            [0.3, 0.06, 0.3],
        ],
    };
    const crown = displace(
        roundCone([0, 0.02, 0], [0.02, 0.12, -0.01], 0.128, 0.095),
        (x, y, z) => -0.05 * Math.exp(-((x - 0.02) ** 2 * 190 + (z * 6) ** 2 + ((y - 0.215) * 9) ** 2)),
        0.05,
    );
    return smoothUnion(0.02, brim, crown);
};

/** The coat on its crossbar, its collar at `y`, a sleeve to each of `sides` leaning down by its angle in radians. */
export const drawScarecrowCoat = (
    mesh: MeshBatcher,
    coat: MaterialKey,
    y: number,
    sleeves: readonly { side: number; lean: number }[],
): void => {
    mesh.withFrame({ position: [0, 0], turns: 0 }, () => mesh.sculpture(coat, 'scarecrowCoat', 0.056, coatSolid), y);
    for (const { side, lean } of sleeves)
        mesh.withFrame(
            { position: [side * 0.08, 0], turns: 0, pose: { yaw: side > 0 ? 0 : Math.PI, roll: -lean } },
            () => mesh.sculpture(coat, 'scarecrowSleeve', 0.05, sleeveSolid),
            y - 0.05,
        );
};

/** A sack for a head, its neck at `y`. */
export const drawScarecrowSack = (mesh: MeshBatcher, y: number): void =>
    mesh.withFrame({ position: [0, 0], turns: 0 }, () => mesh.sculpture('linen', 'scarecrowSack', 0.042, sackSolid), y);

/** A hat jammed down on a head whose top is at `y`, tipped by `tilt`. */
export const drawScarecrowHat = (mesh: MeshBatcher, material: MaterialKey, y: number, tilt: number): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { roll: tilt, pitch: 0.08 } },
        () => mesh.sculpture(material, 'scarecrowHat', 0.046, hatSolid),
        y,
    );

/** Where on a sack or a pumpkin its stitched face lies: how far out its front is. */
export const stitchedMouth = (y: number, front: number): [Vec3, Vec3][] =>
    [-3, -2, -1, 0, 1, 2, 3].map((stitch) => {
        const [x, up] = [stitch * 0.02, y + 0.004 * stitch ** 2 - 0.004];
        const out = front - 0.0045 * stitch ** 2;
        return [
            [x - 0.003, up - 0.014, out],
            [x + 0.005, up + 0.014, out + 0.004],
        ];
    });
