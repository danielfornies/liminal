import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { raisedFrame, stud } from '../elements/fixings';

/** What makes an ironer a machine: panelled flanks, a row of rollers feeding it, a gauge, vents, switches and a warning. */
const drawIronerFittings = (context: ChunkContext, [start, end]: readonly [number, number], half: number): void => {
    const { mesh } = context;
    for (let panel = 0; panel < 2; panel++)
        raisedFrame(
            mesh,
            'metalPaint',
            [start + panel * 0.7 + 0.02, 0.06],
            [start + (panel + 1) * 0.7 - 0.02, 0.78],
            0.55,
        );
    for (let slat = 0; slat < 6; slat++)
        mesh.box(
            'metalDark',
            [start + 0.12, 0.14 + slat * 0.035, 0.55],
            [start + 0.52, 0.155 + slat * 0.035, 0.556],
            ['n'],
        );
    for (let roller = 0; roller < 5; roller++) {
        const x = start - 0.06 - roller * 0.07;
        if (x > -half + 0.1) mesh.tube('chrome', [x, 0.885, -0.48], [x, 0.885, 0.48], 0.022, 7);
    }
    for (const x of [start + 0.06, end - 0.06])
        for (const y of [0.99, 1.28]) stud(mesh, 'chrome', [x, y, 0.552], 0.022);
    for (let key = 0; key < 4; key++)
        mesh.box('plasticWhite', [0.31 + key * 0.065, 1.17, 0.55], [0.35 + key * 0.065, 1.2, 0.562], ['n']);
    mesh.box('plasticYellow', [-0.32, 1.16, 0.55], [-0.12, 1.28, 0.555], ['n']);
    mesh.box('inkBlack', [-0.23, 1.19, 0.555], [-0.21, 1.26, 0.557], ['n']);
    mesh.cylinder('chrome', [-0.4, -0.2], 0.11, [1.34, 1.38], { segments: 10 });
    mesh.box('chrome', [-half, 0.835, 0.55], [start, 0.855, 0.565], ['n']);
};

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
        context.withDetail('ironer', () => drawIronerFittings(context, [chestStart, chestEnd], half));
    });

/** The folds of a pile of linen `half` wide about `x`, from `bottom` to `top`: every other layer stands out a little. */
const drawFolds = (
    { mesh }: ChunkContext,
    cloth: MaterialKey,
    x: number,
    half: number,
    bottom: number,
    top: number,
): void => {
    const layer = 0.034;
    for (let y = bottom + 0.012; y + layer * 0.6 < top; y += layer)
        mesh.box(cloth, [x - half - 0.008, y, -0.308], [x + half + 0.008, y + layer * 0.55, 0.31]);
};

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
            if (x < half - 0.3) {
                const top = 0.9 + random.range(0.12, 0.3);
                mesh.roundedBox(colour, [x - 0.25, 0.9, -0.3], [x + 0.25, top, 0.3], 0.02, 1);
                context.withDetail(`folds ${x.toFixed(2)}`, () => drawFolds(context, colour, x, 0.25, 0.9, top));
            }
        mesh.orientedBox(colour, [half - 0.5, 0.92, 0.05], [0.8, 0.03, 0.7], [0, random.range(-0.3, 0.3), 0], 0.01);
        for (const x of [-half + 0.5, 0, half - 0.5]) {
            const cloth = random.pick(['linen', 'fabric', 'plasticBeige'] as const);
            const top = 0.23 + random.range(0.15, 0.4);
            mesh.roundedBox(cloth, [x - 0.3, 0.23, -0.3], [x + 0.3, top, 0.3], 0.02, 1);
            context.withDetail(`stored ${x.toFixed(2)}`, () => drawFolds(context, cloth, x, 0.3, 0.23, top));
        }
        context.addBoxCollider({ x0: -half, z0: -0.45, x1: half, z1: 0.45 });
        context.addSurface({ x0: -half, z0: -0.45, x1: half, z1: 0.45 }, 0.9, 'table');
    });
