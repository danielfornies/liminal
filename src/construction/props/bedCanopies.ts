import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * A canopy over the head of a bed, headboard at -z: a crown of `cloth` hung on a cord from the ceiling, opening as it falls
 * to the floor behind the bed and either side of the pillows, with nobody to draw it.
 */
export const addBedCanopy = (context: ChunkContext, placement: PropPlacement, cloth: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [crown, z] = [3.1, -0.62];
        mesh.tube('brass', [0, crown, z], [0, context.headroom, z], 0.006, 4);
        mesh.cylinder('brass', [0, z], 0.2, [crown - 0.03, crown + 0.03], { segments: 14 });
        mesh.cylinder(cloth, [0, z], 0.19, [crown + 0.03, crown + 0.2], { segments: 12, topRadius: 0.03 });
        const folds = 22;
        const hem = [0, 0.12, 0.3, 0.55, 0.8, 1];
        const row = (down: number): Vec3[] =>
            Array.from({ length: folds + 1 }, (_, fold) => {
                // From one side of the pillows round behind the headboard to the other.
                const angle = Math.PI * (-0.14 + (fold / folds) * 1.28);
                const flare = 0.19 + 0.84 * (1 - (1 - down) ** 2.2) + (fold % 2 ? 0.045 : 0) * (0.3 + down);
                return [
                    Math.cos(angle) * flare,
                    crown - down * (crown - 0.03),
                    z - Math.sin(angle) * flare * (0.19 + 0.35 * (1 - down)) - down * 0.02,
                ];
            });
        const rows = hem.map(row);
        for (let step = 0; step + 1 < rows.length; step++)
            for (const face of [-1, 1] as const)
                for (let fold = 0; fold < folds; fold++) {
                    const [a, b] = [rows[step].slice(fold, fold + 2), rows[step + 1].slice(fold, fold + 2)];
                    const outward: Vec3 = [a[0][0] + a[1][0], 0.2, a[0][2] + a[1][2] - 2 * z];
                    mesh.strip(cloth, a, b, [outward[0] * face, outward[1] * face, outward[2] * face]);
                }
    });
