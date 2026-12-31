import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { above, displace, ellipsoid, roundCone, type Solid, smoothUnion, subtract, valueNoise } from '../sculpt/sdf';

/** How a mourner holds its sleeves: joined before it, raised over the hood's mouth, or one held out over the way. */
export const mournerPoses = ['joined', 'hiding', 'pointing'] as const;
export type MournerPose = (typeof mournerPoses)[number];

/** A sleeve from the shoulder on `side` by its elbow to where the hand would be, wide at the cuff. */
const sleeve = (side: -1 | 1, elbow: Vec3, hand: Vec3): Solid =>
    smoothUnion(
        0.05,
        roundCone([side * 0.17, 1.3, 0], [side * elbow[0], elbow[1], elbow[2]], 0.1, 0.085),
        roundCone([side * elbow[0], elbow[1], elbow[2]], [side * hand[0], hand[1], hand[2]], 0.085, 0.115),
        // What hangs from the cuff, drawn out to a point.
        roundCone(
            [side * hand[0], hand[1], hand[2]],
            [side * hand[0] * 1.2, hand[1] - 0.36, hand[2] - 0.05],
            0.1,
            0.02,
        ),
    );

const sleeves: Record<MournerPose, () => Solid[]> = {
    joined: () => ([-1, 1] as const).map((side) => sleeve(side, [0.27, 1.02, 0.08], [0.055, 1.05, 0.27])),
    hiding: () => ([-1, 1] as const).map((side) => sleeve(side, [0.27, 1.12, 0.2], [0.07, 1.42, 0.27])),
    pointing: () => [
        sleeve(-1, [0.27, 1.02, 0.08], [0.07, 1.02, 0.25]),
        sleeve(1, [0.36, 1.2, 0.2], [0.42, 1.22, 0.62]),
    ],
};

/** Cloth over `solid` gathered into `folds` heavy folds with a hard crease between each and the next. */
const pleated = (solid: Solid, folds: number, depth: number, from: number): Solid =>
    displace(
        solid,
        (x, y, z) => {
            const fall = clamp((from - y) / from, 0, 1);
            const angle = Math.atan2(z, x) + valueNoise(x * 2, y * 1.6, z * 2) * 0.22;
            return depth * fall ** 0.8 * (Math.abs(Math.sin((angle * folds) / 2)) - 0.62);
        },
        depth,
    );

const mournerSolid = (pose: MournerPose): Solid => {
    const robe = pleated(
        smoothUnion(
            0.12,
            roundCone([0, 0.02, -0.02], [0, 0.95, 0], 0.4, 0.2),
            roundCone([0, 0.95, 0], [0, 1.32, 0], 0.2, 0.16),
            // The train, dragging behind.
            roundCone([0, -0.02, -0.52], [0, 0.6, -0.12], 0.16, 0.2),
        ),
        11,
        0.09,
        1.25,
    );
    const mantle = pleated(roundCone([0, 1.02, 0.01], [0, 1.4, 0], 0.27, 0.12), 9, 0.05, 1.6);
    const cowl = smoothUnion(
        0.05,
        roundCone([0, 1.42, 0], [0, 1.56, 0.1], 0.15, 0.145),
        roundCone([0, 1.62, 0.04], [0, 1.74, -0.16], 0.12, 0.012),
        // The hood's lip, hanging over where a face would be.
        roundCone([0, 1.7, 0.1], [0, 1.68, 0.26], 0.085, 0.035),
    );
    const hollow = smoothUnion(
        0.03,
        ellipsoid([0, 1.5, 0.23], [0.088, 0.15, 0.17], [0, 1, 0.12]),
        ellipsoid([0, 1.38, 0.24], [0.035, 0.12, 0.1]),
    );
    const cloth = smoothUnion(0.035, robe, subtract(above(mantle, 1), ellipsoid([0, 0.9, 0], [0.1, 0.12, 0.1])), cowl);
    return above(smoothUnion(0.03, subtract(cloth, hollow), ...sleeves[pose]()), 0);
};

/**
 * One of the hooded mourners carved for the tombs of dukes, a man's height, facing +z with its hem on the floor: a robe
 * in heavy folds dragging behind it, wide sleeves, and a cowl pulled forward over nothing.
 */
export const drawMourner = (mesh: MeshBatcher, material: MaterialKey, pose: MournerPose): void => {
    mesh.withoutRefinement(() => mesh.sculpture(material, `mourner:${pose}`, 0.062, () => mournerSolid(pose)));
    mesh.ellipsoid('inkBlack', [0, 1.49, 0.115], [0.098, 0.165, 0.05], [0, 1, 0.12], 0, 10);
};
