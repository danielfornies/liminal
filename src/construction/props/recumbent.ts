import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import type { MeshBatcher } from '../MeshBatcher';
import { above, displace, ellipsoid, roundBox, roundCone, type Solid, smoothUnion, valueNoise } from '../sculpt/sdf';

/**
 * How somebody carved on a tomb lies: with their hands `praying` or `crossed` on their chest, or `veiled`, a sheet drawn over
 * them from head to foot and everything under it showing through.
 */
export const reposes = ['praying', 'crossed', 'veiled'] as const;
export type Repose = (typeof reposes)[number];

/** The head on its pillow, looking straight up. */
const headSolid = (): Solid =>
    smoothUnion(
        0.018,
        ellipsoid([0, 0.2, -0.8], [0.083, 0.1, 0.112]),
        roundCone([0, 0.24, -0.72], [0, 0.225, -0.68], 0.05, 0.034),
        // The nose, the brow and the lips.
        roundCone([0, 0.292, -0.8], [0, 0.315, -0.762], 0.013, 0.02),
        roundCone([-0.045, 0.288, -0.822], [0.045, 0.288, -0.822], 0.017, 0.017),
        roundCone([-0.018, 0.287, -0.728], [0.018, 0.287, -0.728], 0.014, 0.014),
        roundCone([0, 0.17, -0.7], [0, 0.15, -0.56], 0.062, 0.08),
    );

const arms = (repose: Repose): Solid[] =>
    ([-1, 1] as const).flatMap((side) => {
        const upper = roundCone([side * 0.19, 0.15, -0.54], [side * 0.235, 0.12, -0.2], 0.068, 0.056);
        return repose === 'praying'
            ? [
                  upper,
                  roundCone([side * 0.235, 0.12, -0.2], [side * 0.035, 0.29, -0.33], 0.058, 0.036),
                  roundBox([side * 0.016, 0.375, -0.365], [0.012, 0.085, 0.032], 0.012, [-0.25, 0, 0]),
              ]
            : [
                  upper,
                  roundCone([side * 0.235, 0.12, -0.2], [side * -0.03, 0.255, -0.37 + side * 0.035], 0.058, 0.036),
                  roundBox([side * -0.075, 0.262, -0.4 + side * 0.035], [0.05, 0.016, 0.034], 0.014),
              ];
    });

/** The body under its robe, the cloth falling in long folds to feet that stand up side by side. */
const bodySolid = (repose: Repose): Solid => {
    const robe = displace(
        smoothUnion(
            0.09,
            ellipsoid([0, 0.13, -0.38], [0.2, 0.115, 0.33]),
            ellipsoid([0, 0.09, 0.2], [0.21, 0.12, 0.72]),
            roundBox([0, 0.03, 0.55], [0.2, 0.03, 0.34], 0.03),
        ),
        (x, _y, z) => {
            const fall = clamp((z + 0.25) / 0.5, 0, 1);
            return 0.016 * fall * (Math.abs(Math.sin(x * 34 + valueNoise(x * 3, 1, z * 2.4) * 2.2)) - 0.6);
        },
        0.016,
    );
    const feet = ([-1, 1] as const).map((side) =>
        roundCone([side * 0.066, 0.08, 0.84], [side * 0.074, 0.225, 0.9], 0.058, 0.036),
    );
    return smoothUnion(0.022, robe, ...feet, ...arms(repose));
};

/** The sheet: whatever lies under it run together, creased from the raised places down, and spread on the lid around them. */
const sheetSolid = (): Solid =>
    displace(
        smoothUnion(0.085, headSolid(), bodySolid('crossed'), roundBox([0, 0, 0.02], [0.3, 0.05, 0.97], 0.045)),
        (x, y, z) => {
            const raised = clamp((y - 0.04) / 0.05, 0, 1);
            const crease = Math.abs(Math.sin(z * 15 + x * 19 + valueNoise(x * 4, y * 4, z * 3) * 3.4));
            return 0.013 * raised * (crease - 0.64);
        },
        0.013,
    );

const recumbentSolid = (repose: Repose): Solid => {
    const pillow = roundBox([0, 0.055, -0.82], [0.24, 0.045, 0.16], 0.04);
    const figure = repose === 'veiled' ? sheetSolid() : smoothUnion(0.02, headSolid(), bodySolid(repose));
    return above(smoothUnion(0.03, pillow, figure), 0);
};

/** Somebody carved lying on a tomb's lid in the current frame, a man's length along z, their head to −z on a pillow. */
export const drawRecumbent = (mesh: MeshBatcher, material: MaterialKey, repose: Repose): void =>
    mesh.withoutRefinement(() => mesh.sculpture(material, `recumbent:${repose}`, 0.036, () => recumbentSolid(repose)));
