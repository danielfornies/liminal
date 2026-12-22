import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * A flatwork ironer `length` long on the x axis, the operator's side at +z: a feed table with its guide
 * rollers, the heated chest with its steel hood, and a delivery apron where sheets come out hot. A belt of
 * tapes runs the length of it.
 */
export const addFlatworkIroner = (context: ChunkContext, placement: PropPlacement, length = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('washer', [0, 0.8, 0]);
        const half = length / 2;
        const hood = random.pick(['metalPaint', 'chrome', 'greyPaint'] as const);
        const chestStart = -0.7;
        const chestEnd = 0.7;
        mesh.box('metalPaint', [chestStart, 0, -0.55], [chestEnd, 0.95, 0.55]);
        mesh.roundedBox(hood, [chestStart - 0.02, 0.95, -0.55], [chestEnd + 0.02, 1.35, 0.55], 0.08, 1);
        mesh.box('metalDark', [chestStart, 0.82, 0.55], [chestEnd, 0.9, 0.62]);
        mesh.tube('chrome', [chestStart + 0.05, 1.1, 0.57], [chestEnd - 0.05, 1.1, 0.57], 0.012, 6);
        mesh.box('screen', [0.3, 1.0, 0.55], [0.58, 1.14, 0.558], ['n']);
        mesh.box('signalAmber', [0.2, 1.05, 0.55], [0.24, 1.09, 0.558]);
        mesh.tube('metalDark', [-0.4, 1.35, -0.2], [-0.4, context.ceilingHeight, -0.2], 0.09, 8, true);
        const table = [-half, chestStart] as const;
        mesh.box('metalPaint', [table[0], 0.78, -0.55], [table[1], 0.84, 0.55]);
        mesh.box('plasticWhite', [table[0] + 0.05, 0.84, -0.5], [table[1] - 0.05, 0.86, 0.5]);
        const apron = [chestEnd, half] as const;
        mesh.box('metalPaint', [apron[0], 0.55, -0.55], [apron[1], 0.6, 0.55]);
        mesh.box('metalDark', [apron[0], 0.3, 0.5], [apron[0] + 0.04, 0.55, 0.55]);
        mesh.box('metalDark', [apron[1] - 0.04, 0.3, 0.5], [apron[1], 0.55, 0.55]);
        mesh.box('linen', [apron[0] + 0.1, 0.6, -0.4], [apron[1] - 0.3, 0.64, 0.4]);
        for (const x of [table[0] + 0.1, table[1] - 0.1])
            for (const z of [-0.5, 0.5]) mesh.box('metalDark', [x - 0.03, 0, z - 0.03], [x + 0.03, 0.78, z + 0.03]);
        for (const x of [apron[0] + 0.1, apron[1] - 0.1])
            for (const z of [-0.5, 0.5]) mesh.box('metalDark', [x - 0.03, 0, z - 0.03], [x + 0.03, 0.55, z + 0.03]);
        for (const x of [table[1] - 0.25, table[1] - 0.45])
            mesh.tube('chrome', [x, 0.9, -0.5], [x, 0.9, 0.5], 0.015, 6);
        mesh.box('signalRed', [-0.08, 0.5, 0.55], [0.08, 0.62, 0.575]);
        context.addBoxCollider({ x0: -half, z0: -0.55, x1: half, z1: 0.62 });
        context.addSurface({ x0: apron[0], z0: -0.55, x1: apron[1], z1: 0.55 }, 0.6, 'table');
    });

/**
 * A folding table `length` along x for clean linen: a stainless top on a steel frame, sheets and towels
 * folded in stacks along it and one half-folded, a lower shelf for the rest. Folders stand at +z.
 */
export const addFoldingTable = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('chrome', [-half, 0.86, -0.45], [half, 0.9, 0.45]);
        mesh.box('metalDark', [-half + 0.05, 0.82, -0.4], [half - 0.05, 0.86, 0.4]);
        for (const x of [-half + 0.08, half - 0.08])
            for (const z of [-0.38, 0.38])
                mesh.box('metalDark', [x - 0.025, 0, z - 0.025], [x + 0.025, 0.82, z + 0.025]);
        mesh.box('metalPaint', [-half + 0.08, 0.2, -0.38], [half - 0.08, 0.23, 0.38]);
        const colour = random.pick(['linen', 'plasticWhite', 'fabric', 'fairCream'] as const);
        for (const x of [-half + 0.45, -half + 0.45 + random.range(0.6, 0.9)])
            if (x < half - 0.3)
                mesh.roundedBox(colour, [x - 0.25, 0.9, -0.3], [x + 0.25, 0.9 + random.range(0.12, 0.3), 0.3], 0.02, 1);
        mesh.orientedBox(colour, [half - 0.5, 0.92, 0.05], [0.8, 0.03, 0.7], [0, random.range(-0.3, 0.3), 0], 0.01);
        for (const x of [-half + 0.5, 0, half - 0.5])
            mesh.roundedBox(
                random.pick(['linen', 'fabric', 'plasticBeige'] as const),
                [x - 0.3, 0.23, -0.3],
                [x + 0.3, 0.23 + random.range(0.15, 0.4), 0.3],
                0.02,
                1,
            );
        context.addBoxCollider({ x0: -half, z0: -0.45, x1: half, z1: 0.45 });
        context.addSurface({ x0: -half, z0: -0.45, x1: half, z1: 0.45 }, 0.9, 'table');
    });
