import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * A lecture chair with a fold-up writing tablet, facing +z: a padded shell seat and back between two steel side
 * standards, a cushioned arm on the left and on the right a post that carries a laminate tablet out over the lap, or
 * stowed upright against the side. Its cushions are one of a few colours unless given a `cover`. Offers its seat to anyone
 * who wants to sit.
 */
export const addTabletChair = (context: ChunkContext, placement: PropPlacement, cover?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shell =
            cover ?? random.pick(['fabricDark', 'fabricDark', 'paintBlue', 'paintRed', 'enamelGreen'] as const);
        mesh.roundedBox(shell, [-0.2, 0.4, -0.2], [0.2, 0.47, 0.22], 0.025, 1);
        mesh.orientedBox(shell, [0, 0.68, -0.25], [0.4, 0.46, 0.07], [-0.12, 0, 0]);
        for (const x of [-0.235, 0.235]) {
            mesh.box('metalDark', [x - 0.015, 0, -0.26], [x + 0.015, 0.4, 0.2]);
            mesh.box('metalDark', [x - 0.015, 0.4, -0.27], [x + 0.015, 0.72, -0.2]);
        }
        mesh.roundedBox(shell, [-0.29, 0.62, -0.18], [-0.2, 0.66, 0.16], 0.015, 1);
        mesh.tube('metalDark', [0.235, 0.47, -0.1], [0.235, 0.7, -0.1], 0.014, 4);
        if (random.chance(0.7)) {
            mesh.roundedBox('laminate', [-0.08, 0.7, -0.14], [0.46, 0.73, 0.26], 0.008, 1);
            mesh.box('metalDark', [0.2, 0.68, -0.14], [0.26, 0.7, -0.08]);
        } else {
            mesh.roundedBox('laminate', [0.245, 0.5, -0.12], [0.275, 0.9, 0.22], 0.008, 1);
        }
        context.addSeat([0, 0.47, -0.02], { span: 0 });
        context.withDetail(
            'tablet chair',
            () => {
                mesh.box('metalDark', [-0.22, 0.12, -0.03], [0.22, 0.14, 0], ['bottom']);
                mesh.orientedBox('darkPaint', [0, 0.72, -0.207], [0.36, 0.006, 0.003], [-0.12, 0, 0]);
            },
            true,
        );
    });
