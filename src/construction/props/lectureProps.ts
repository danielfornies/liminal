import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * A lecture chair with a fold-up writing wing, facing +z: a moulded seat and back on a steel frame, the tablet
 * arm swung out over the lap or stowed against the side. Offers its seat to anyone who wants to sit.
 */
export const addTabletChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shell = random.pick(['fabricDark', 'fabricDark', 'paintBlue', 'plasticRed', 'enamelGreen'] as const);
        mesh.box(shell, [-0.2, 0.42, -0.2], [0.2, 0.46, 0.2]);
        mesh.box(shell, [-0.19, 0.5, -0.24], [0.19, 0.88, -0.2]);
        for (const x of [-0.19, 0.19]) mesh.tube('metalDark', [x, 0, 0.18], [x, 0.42, 0.14], 0.012, 4);
        mesh.tube('metalDark', [-0.19, 0.02, 0.18], [-0.19, 0.02, -0.22], 0.012, 4);
        mesh.tube('metalDark', [0.19, 0.02, 0.18], [0.19, 0.02, -0.22], 0.012, 4);
        mesh.tube('metalDark', [-0.19, 0.02, -0.22], [-0.19, 0.5, -0.22], 0.012, 4);
        mesh.tube('metalDark', [0.19, 0.02, -0.22], [0.19, 0.5, -0.22], 0.012, 4);
        if (random.chance(0.7)) {
            mesh.box('deskOak', [0.2, 0.67, -0.12], [0.46, 0.69, 0.28]);
            mesh.tube('metalDark', [0.2, 0.55, -0.1], [0.24, 0.67, -0.1], 0.01, 3);
        } else mesh.box('deskOak', [0.2, 0.45, -0.2], [0.22, 0.85, 0.15]);
        context.addSeat([0, 0.46, -0.02], { span: 0 });
    });
