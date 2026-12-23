import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** What a guest's rooms hold besides beds and chairs: bathroom fittings, a minibar, furniture under dust sheets. */

/** How a toilet bowl, round on the lathe, is drawn out into an oval towards +z. */
const bowlStretch: Vec2 = [0.9, 1.25];

/** The bowl of a toilet from its foot to its rim and down inside it to the water, `[radius, height]`. */
const bowlProfile: Vec2[] = [
    [0.11, 0],
    [0.105, 0.03],
    [0.09, 0.12],
    [0.1, 0.22],
    [0.15, 0.31],
    [0.185, 0.37],
    [0.19, 0.39],
    [0.175, 0.4],
    [0.14, 0.385],
    [0.09, 0.3],
    [0.05, 0.24],
    [0, 0.235],
];

/** A toilet seat in section, round from its underside out over its edge and back over its top. */
const seatProfile: Vec2[] = [
    [0.12, 0],
    [0.185, 0.004],
    [0.192, 0.014],
    [0.178, 0.026],
    [0.13, 0.024],
    [0.115, 0.012],
    [0.12, 0],
];

/** A lid flat underneath and a little domed over the top. */
const lidProfile: Vec2[] = [
    [0, 0],
    [0.188, 0],
    [0.194, 0.012],
    [0.17, 0.024],
    [0, 0.028],
];

/**
 * A toilet with its cistern against the wall behind it and the bowl towards +z: a pedestal swelling into an
 * oval bowl with water in it, a seat on the rim and the lid raised against the cistern.
 */
export const addToilet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const bowl: Vec3 = [0, 0, 0.37];
        context.withDetail('toilet bowl', () => {
            mesh.lathe('porcelain', bowl, bowlProfile, 16, bowlStretch);
            mesh.roundedBox('porcelain', [-0.085, 0, 0.06], [0.085, 0.3, 0.28], 0.04, 1);
            mesh.disc('darkWater', [0, bowl[2]], [0.07 * bowlStretch[0], 0.07 * bowlStretch[1]], 0.26);
            mesh.lathe('plasticWhite', [0, 0.4, bowl[2]], seatProfile, 16, bowlStretch);
            mesh.withFrame(
                { position: [0, 0.15], turns: 0, pose: { pitch: -1.42 } },
                () => mesh.lathe('plasticWhite', [0, 0.02, bowl[2] - 0.15], lidProfile, 16, bowlStretch),
                0.42,
            );
        });
        mesh.roundedBox('porcelain', [-0.19, 0.42, 0], [0.19, 0.78, 0.17], 0.025, 1);
        mesh.roundedBox('porcelain', [-0.2, 0.78, -0.005], [0.2, 0.81, 0.185], 0.01, 1);
        mesh.cylinder('chrome', [0, 0.09], 0.022, [0.81, 0.818], { segments: 12 });
        context.addBoxCollider({ x0: -0.19, z0: 0, x1: 0.19, z1: 0.66 }, { top: 0.8 });
    });

/** How far a bath's roll top reaches out from its middle on the lathe, before it is drawn out into an oval. */
const bathRadius = 0.8;

/** A roll-top bath from the middle of its underside out and up to its rolled rim and down inside it. */
const bathProfile: Vec2[] = [
    [0, 0.12],
    [0.6, 0.12],
    [0.7, 0.18],
    [0.76, 0.35],
    [0.79, 0.52],
    [0.81, 0.55],
    [0.8, 0.575],
    [0.77, 0.57],
    [0.75, 0.5],
    [0.69, 0.3],
    [0.6, 0.2],
    [0.4, 0.17],
    [0, 0.165],
];

/**
 * A roll-top bath `length` long on four feet against the wall behind it, a brass tap at one end. With a
 * shower over it, a rose on the wall and a curtain hung half drawn along its front.
 */
export const addBathtub = (context: ChunkContext, placement: PropPlacement, length = 1.6, shower = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, depth, top] = [length / 2, 0.72, 0.56];
        const stretch: Vec2 = [half / bathRadius, depth / 2 / bathRadius];
        context.withDetail('roll top', () => {
            mesh.lathe('porcelain', [0, 0, depth / 2], bathProfile, 28, stretch);
            for (const x of [-half * 0.7, half * 0.7])
                for (const z of [depth * 0.25, depth * 0.75])
                    mesh.ellipsoid('brass', [x, 0.07, z], [0.04, 0.08, 0.04], [Math.sign(x) * 0.4, 1, 0], 0, 8);
        });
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

/** A basin's pedestal, flared at its foot and at its head under the bowl, `[radius, height]`. */
const pedestalProfile: Vec2[] = [
    [0.11, 0],
    [0.1, 0.03],
    [0.075, 0.2],
    [0.07, 0.55],
    [0.1, 0.72],
];

/** A basin from under its bowl out to its rolled rim and down inside to the plughole. */
const basinProfile: Vec2[] = [
    [0.1, 0.7],
    [0.17, 0.76],
    [0.2, 0.84],
    [0.205, 0.88],
    [0.195, 0.895],
    [0.175, 0.89],
    [0.12, 0.84],
    [0.05, 0.805],
    [0, 0.8],
];

/** The mirror over a basin, in metres: how wide it is, and the heights it hangs between. */
const basinGlass = { width: 0.66, from: 1.22, to: 1.9 };

/** A pedestal basin on the wall behind it with brass taps, a mirror in a brass frame above it and a lamp either side. */
export const addBasin = (context: ChunkContext, placement: PropPlacement, glass = basinGlass): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const side = glass.width / 2;
        context.withDetail('basin', () => {
            mesh.lathe('porcelain', [0, 0, 0.17], pedestalProfile, 16);
            mesh.lathe('porcelain', [0, 0, 0.23], basinProfile, 20, [1.3, 1]);
        });
        mesh.box('porcelain', [-0.24, 0.88, 0], [0.24, 0.92, 0.04]);
        mesh.tube('brass', [0, 0.92, 0.06], [0, 1.04, 0.06], 0.012, 6);
        mesh.tube('brass', [0, 1.04, 0.06], [0, 1.04, 0.2], 0.01, 6, true);
        mesh.box('brass', [-side - 0.04, glass.from - 0.04, 0.005], [side + 0.04, glass.to + 0.04, 0.03]);
        mesh.box('mirrorSilver', [-side, glass.from, 0.03], [side, glass.to, 0.035]);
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
