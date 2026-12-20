import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** What a guest's rooms hold besides beds and chairs: bathroom fittings, a minibar, furniture under dust sheets. */

/** A toilet with its cistern against the wall behind it, the bowl towards +z. */
export const addToilet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('porcelain', [-0.19, 0.42, 0], [0.19, 0.8, 0.18], 0.03, 1);
        mesh.roundedBox('porcelain', [-0.14, 0, 0.14], [0.14, 0.38, 0.6], 0.06, 1);
        mesh.roundedBox('plasticWhite', [-0.18, 0.38, 0.12], [0.18, 0.42, 0.66], 0.03, 1);
        mesh.roundedBox('brass', [-0.04, 0.8, 0.06], [0.04, 0.815, 0.12], 0.005, 1);
        context.addBoxCollider({ x0: -0.19, z0: 0, x1: 0.19, z1: 0.66 }, { top: 0.8 });
    });

/**
 * A bath `length` long against the wall behind it, a rolled rim round a deep tub with a brass tap at one end.
 * With a shower over it, a rose on the wall and a curtain hung half drawn along its front.
 */
export const addBathtub = (context: ChunkContext, placement: PropPlacement, length = 1.6, shower = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, depth, rim, top] = [length / 2, 0.72, 0.07, 0.56];
        mesh.box('porcelain', [-half, 0, 0], [half, 0.12, depth], ['bottom']);
        mesh.box('porcelain', [-half, 0, 0], [-half + rim, top, depth], ['bottom']);
        mesh.box('porcelain', [half - rim, 0, 0], [half, top, depth], ['bottom']);
        mesh.box('porcelain', [-half + rim, 0, 0], [half - rim, top, rim], ['bottom']);
        mesh.box('porcelain', [-half + rim, 0, depth - rim], [half - rim, top, depth], ['bottom']);
        const tap = -half + 0.22;
        mesh.tube('brass', [tap, top - 0.02, 0.03], [tap, top + 0.2, 0.03], 0.018, 8);
        mesh.tube('brass', [tap, top + 0.2, 0.03], [tap, top + 0.2, 0.16], 0.016, 8, true);
        if (shower) {
            mesh.tube('chrome', [tap + 0.3, top, 0.03], [tap + 0.3, 2.0, 0.03], 0.014, 8);
            mesh.cylinder('chrome', [tap + 0.3, 0.14], 0.07, [1.98, 2.0], { segments: 10 });
            mesh.tube('chrome', [-half, 1.95, depth], [half, 1.95, depth], 0.01, 6);
            const cloth = random.pick(['linen', 'plasticWhite', 'chintz'] as const);
            mesh.box(cloth, [-half, 0.7, depth - 0.01], [-half + length * random.range(0.3, 0.6), 1.93, depth + 0.01]);
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: depth }, { top });
    });

/** A pedestal basin on the wall behind it with brass taps, a mirror in a brass frame above it and a lamp either side. */
export const addBasin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('porcelain', [0, 0.14], 0.08, [0, 0.74], { segments: 10 });
        mesh.roundedBox('porcelain', [-0.26, 0.74, 0], [0.26, 0.88, 0.44], 0.05, 1);
        mesh.box('porcelain', [-0.24, 0.88, 0], [0.24, 0.92, 0.04]);
        mesh.tube('brass', [0, 0.92, 0.06], [0, 1.04, 0.06], 0.012, 6);
        mesh.tube('brass', [0, 1.04, 0.06], [0, 1.04, 0.2], 0.01, 6, true);
        mesh.box('brass', [-0.37, 1.18, 0.005], [0.37, 1.94, 0.03]);
        mesh.box('mirrorSilver', [-0.33, 1.22, 0.03], [0.33, 1.9, 0.035]);
        mesh.tube('brass', [-0.45, 1.3, 0.06], [0.45, 1.3, 0.06], 0.01, 6);
        context.addBoxCollider({ x0: -0.27, z0: 0, x1: 0.27, z1: 0.46 }, { top: 0.92 });
    });

/** A cabinet with a small fridge behind its door, bottles and two glasses on a tray on top. */
export const addMinibar = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['woodPanel', 'teak', 'mahogany'] as const);
        mesh.roundedBox(wood, [-0.3, 0, -0.22], [0.3, 0.82, 0.22], 0.015, 1);
        mesh.box('plasticWhite', [-0.25, 0.1, 0.22], [0.25, 0.74, 0.228]);
        mesh.box('chrome', [0.2, 0.3, 0.228], [0.215, 0.55, 0.245]);
        mesh.box('brass', [-0.22, 0.82, -0.2], [0.22, 0.835, 0.2]);
        for (const x of [-0.12, 0, 0.12])
            mesh.cylinder(
                random.pick<MaterialKey>(['glass', 'plantPotWhite', 'celadon']),
                [x, -0.05],
                0.03,
                [0.835, 1.0],
                {
                    segments: 8,
                    topRadius: 0.015,
                },
            );
        context.addBoxCollider({ x0: -0.3, z0: -0.22, x1: 0.3, z1: 0.22 });
        context.addSurface({ x0: -0.3, z0: -0.22, x1: 0.3, z1: 0.22 }, 0.82, 'table');
    });

/** A toilet in its own stall, steel partitions either side and a door left ajar or wide. */
export const addToiletStall = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const panel = random.pick(['metalPaint', 'plasticBeige', 'serviceWall'] as const);
        for (const x of [-0.45, 0.45]) {
            mesh.box(panel, [x - 0.015, 0.2, 0], [x + 0.015, 1.9, 1.5], ['bottom']);
            context.addBoxCollider({ x0: x - 0.02, z0: 0, x1: x + 0.02, z1: 1.5 });
        }
        mesh.orientedBox(panel, [-0.08, 1.05, 1.5], [0.8, 1.6, 0.025], [0, random.range(-1.3, -0.4), 0]);
        addToilet(context, { position: [0, 0], turns: 0 });
    });

/**
 * Furniture under a dust sheet: a lumpy shroud `size` (width, depth) wide and `height` high, folds
 * hanging from its edges, grey with the months it has stood.
 */
export const addDustSheet = (context: ChunkContext, placement: PropPlacement, size: Vec2, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd] = [size[0] / 2, size[1] / 2];
        mesh.roundedBox('linen', [-hw, 0, -hd], [hw, height * 0.78, hd], 0.12, 2);
        mesh.roundedBox('linen', [-hw * 0.8, height * 0.6, -hd * 0.8], [hw * 0.8, height, hd * 0.8], 0.14, 2);
        for (let fold = 0; fold < 4; fold++) {
            const along = random.range(-0.8, 0.8);
            mesh.orientedBox(
                'linen',
                [along * hw, height * 0.4, random.pick([-1, 1]) * (hd + 0.02)],
                [random.range(0.15, 0.3), height * 0.7, 0.05],
                [0, random.range(-0.1, 0.1), 0],
                0.02,
            );
        }
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });
