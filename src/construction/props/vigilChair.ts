import type { MaterialKey } from '../../materials/materialCatalog';
import type { MeshBatcher } from '../MeshBatcher';

/** What the chairs that come to stand round a bed are of, whatever place they come to. */
export const vigilWood: MaterialKey = 'teak';

/** How wide a chair is from its middle for a body to meet, and how high, in metres. */
export const vigilChairSize = { radius: 0.24, height: 0.92 } as const;

/**
 * A plain kitchen chair with nobody on it, facing +z, its feet at 0: what is found by a bed that somebody has been sitting
 * beside (`design/sleeping.ts`).
 */
export const drawVigilChair = (mesh: MeshBatcher): void => {
    const half = 0.19;
    for (const x of [-half, half]) {
        mesh.tube(vigilWood, [x * 1.05, 0, half], [x, 0.44, half * 0.92], 0.017, 6);
        // The back legs run on up into the back, leaning away.
        mesh.tube(vigilWood, [x * 1.05, 0, -half * 1.1], [x, 0.45, -half * 0.95], 0.018, 6);
        mesh.tube(vigilWood, [x, 0.45, -half * 0.95], [x * 0.96, 0.91, -half * 1.5], 0.016, 6, true);
        mesh.tube(vigilWood, [x, 0.17, half * 0.97], [x, 0.17, -half * 1.02], 0.01, 5);
    }
    mesh.tube(vigilWood, [-half, 0.22, half * 0.95], [half, 0.22, half * 0.95], 0.01, 5);
    mesh.roundedBox(vigilWood, [-half - 0.025, 0.435, -half - 0.01], [half + 0.025, 0.465, half + 0.03], 0.012, 1);
    for (const y of [0.62, 0.74, 0.86]) {
        const z = -half * (0.95 + ((y - 0.45) / 0.46) * 0.55);
        mesh.box(vigilWood, [-half * 0.97, y - 0.022, z - 0.007], [half * 0.97, y + 0.022, z + 0.007]);
    }
};
