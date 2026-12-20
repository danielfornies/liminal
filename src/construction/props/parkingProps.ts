import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';

/** A ticket barrier, arm along +x from its housing at the origin: down across the lane, raised, or snapped and hanging. */
export const addTicketBarrier = (context: ChunkContext, placement: PropPlacement, reach = 2.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const state = random.weighted({ down: 4, raised: 2, broken: 1 });
        mesh.box('concrete', [-0.3, 0, -0.3], [0.3, 0.12, 0.3]);
        mesh.roundedBox(
            random.pick(['paintYellow', 'plasticRed', 'metalPaint'] as const),
            [-0.2, 0.12, -0.2],
            [0.2, 1.1, 0.2],
            0.03,
        );
        addGlow(
            context,
            random.pick(['signalRed', 'signalGreen'] as const),
            { lightPosition: [0, 1.0, 0.4], candela: 2 },
            (slot) => mesh.box(slot, [-0.1, 0.9, 0.2], [0.1, 1.0, 0.205]),
        );
        if (state === 'down') {
            mesh.box('plasticWhite', [0.2, 0.95, -0.03], [reach, 1.03, 0.03]);
            for (let stripe = 0; stripe < 6; stripe++)
                mesh.box('plasticRed', [0.4 + stripe * 0.4, 0.95, -0.031], [0.55 + stripe * 0.4, 1.03, 0.031]);
            mesh.box('metalDark', [reach, 0, -0.04], [reach + 0.05, 0.96, 0.04]);
        } else if (state === 'raised') mesh.orientedBox('plasticWhite', [0.2, 1.9, 0], [0.06, 1.7, 0.06], [0, 0, 0.12]);
        else {
            mesh.box('plasticWhite', [0.2, 0.95, -0.03], [reach * 0.4, 1.03, 0.03]);
            mesh.orientedBox('plasticWhite', [reach * 0.4 + 0.5, 0.5, 0], [1.0, 0.07, 0.06], [0, 0, -0.9]);
        }
        context.withDetail(
            'barrier',
            () => {
                for (const x of [-0.25, 0.25])
                    for (const z of [-0.25, 0.25])
                        mesh.cylinder('chrome', [x, z], 0.015, [0.12, 0.135], { segments: 6 });
                mesh.roundedBox('metalDark', [-0.21, 1.1, -0.21], [0.21, 1.14, 0.21], 0.02, 1);
                mesh.box('chrome', [-0.14, 0.6, 0.2], [0.14, 0.66, 0.2015]);
                mesh.box('darkPaint', [-0.1, 0.62, 0.2015], [0.1, 0.63, 0.202]);
                mesh.box('metalDark', [-0.1, 0.4, 0.2], [0.1, 0.55, 0.2015]);
                for (let slat = 0; slat < 5; slat++)
                    mesh.box('chrome', [-0.08, 0.41 + slat * 0.026, 0.2015], [0.08, 0.416 + slat * 0.026, 0.2025]);
                mesh.tube('plasticYellow', [0.12, 0.78, 0.2], [0.12, 0.78, 0.208], 0.022, 8, true);
                mesh.box('plasticWhite', [-0.17, 0.2, 0.2], [0.0, 0.34, 0.2012]);
                mesh.box('darkPaint', [-0.15, 0.3, 0.2012], [-0.03, 0.31, 0.2017]);
                mesh.box('darkPaint', [-0.15, 0.26, 0.2012], [-0.07, 0.27, 0.2017]);
                mesh.box('darkPaint', [0.188, 0.14, 0.2], [0.192, 1.0, 0.2012]);
                mesh.tube('chrome', [0.23, 0.99, -0.06], [0.23, 0.99, 0.06], 0.05, 8, true);
                if (state === 'down') {
                    mesh.box('rubber', [0.2, 0.94, -0.025], [reach, 0.95, 0.025]);
                    mesh.box('rubber', [reach - 0.02, 0.9, -0.05], [reach + 0.07, 0.94, 0.05]);
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -0.3, z0: -0.3, x1: 0.3, z1: 0.3 });
        if (state === 'down')
            context.addBoxCollider({ x0: 0.3, z0: -0.05, x1: reach, z1: 0.05 }, { bottom: 0.9, top: 1.05 });
    });

/** A pay station, front to +z: a tall steel box with a screen, a coin slot, a ticket mouth and a keypad. */
export const addPayStation = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shell = random.pick(['metalPaint', 'paintBlue', 'paintYellow', 'metalDark'] as const);
        mesh.box('concrete', [-0.3, 0, -0.25], [0.3, 0.1, 0.25]);
        mesh.roundedBox(shell, [-0.25, 0.1, -0.2], [0.25, 1.6, 0.2], 0.03);
        const alive = random.chance(0.5);
        addGlow(
            context,
            alive ? 'screenGlow' : 'screen',
            { lightPosition: alive ? [0, 1.3, 0.6] : undefined, candela: alive ? 2 : undefined },
            (slot) => mesh.box(slot, [-0.17, 1.2, 0.2], [0.17, 1.45, 0.205]),
        );
        mesh.box('metalDark', [-0.16, 0.95, 0.2], [0.16, 1.1, 0.215]);
        for (let key = 0; key < 9; key++)
            mesh.box(
                'plasticWhite',
                [-0.12 + (key % 3) * 0.08, 0.65 + Math.floor(key / 3) * 0.08, 0.2],
                [-0.07 + (key % 3) * 0.08, 0.7 + Math.floor(key / 3) * 0.08, 0.212],
            );
        mesh.box('metalDark', [-0.1, 0.4, 0.2], [0.1, 0.46, 0.215]);
        context.withDetail(
            'pay-station',
            () => {
                mesh.box('metalDark', [-0.2, 1.46, 0.2], [0.2, 1.5, 0.3], ['bottom']);
                mesh.box('chrome', [-0.12, 1.0, 0.215], [0.12, 1.04, 0.218]);
                mesh.box('darkPaint', [-0.1, 1.015, 0.218], [0.1, 1.025, 0.2185]);
                mesh.box('chrome', [-0.1, 0.46, 0.2], [0.1, 0.5, 0.216]);
                mesh.box('darkPaint', [-0.08, 0.475, 0.216], [0.08, 0.485, 0.2165]);
                mesh.box('plasticWhite', [-0.19, 0.2, 0.2], [0.0, 0.34, 0.2015]);
                for (const line of [0.31, 0.27, 0.23])
                    mesh.box(
                        'darkPaint',
                        [-0.17, line, 0.2015],
                        [-0.17 + 0.06 + (line - 0.23) * 1.5, line + 0.01, 0.202],
                    );
                for (const [x, shape] of [
                    [-0.12, 'plasticRed'],
                    [0.0, 'metalDark'],
                    [0.12, 'plasticYellow'],
                ] as const)
                    mesh.box(shape, [x - 0.03, 0.57, 0.2], [x + 0.03, 0.6, 0.212]);
                mesh.box('plasticWhite', [0.1, 0.2, 0.2], [0.2, 0.3, 0.202]);
                mesh.tube('plasticRed', [0.15, 0.36, 0.2], [0.15, 0.36, 0.212], 0.025, 8, true);
                for (const x of [-0.24, 0.24]) {
                    mesh.cylinder('chrome', [x, -0.19], 0.015, [0.1, 0.112], { segments: 6 });
                    mesh.cylinder('chrome', [x, 0.19], 0.015, [0.1, 0.112], { segments: 6 });
                }
                mesh.box('darkPaint', [0.25, 0.9, 0.0], [0.2512, 1.2, 0.12]);
            },
            true,
        );
        context.addBoxCollider({ x0: -0.3, z0: -0.25, x1: 0.3, z1: 0.25 });
    });

/** A motorcycle along x, nose to +x: on its stand, or lying on its side where it was dropped; in red, black or cream. */
export const addMotorcycle = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['carOxblood', 'carBlack', 'carCream', 'carTeal', 'carMustard'] as const);
        const fallen = random.chance(0.12);
        mesh.withFrame({ position: [0, 0], turns: 0, pose: fallen ? { roll: Math.PI / 2 - 0.15 } : {} }, () => {
            const lift = fallen ? 0.0 : 0;
            for (const x of [-0.75, 0.75]) mesh.torus('rubber', [x, 0.32 + lift, 0], 0.3, 0.07, { axis: 'z' });
            for (const x of [-0.75, 0.75])
                mesh.tube('chrome', [x, 0.32 + lift, -0.06], [x, 0.32 + lift, 0.06], 0.07, 8);
            mesh.roundedBox('metalDark', [-0.35, 0.3, -0.18], [0.35, 0.7, 0.18], 0.06);
            mesh.roundedBox(paint, [0.0, 0.7, -0.17], [0.55, 0.98, 0.17], 0.09);
            mesh.roundedBox('rubber', [-0.6, 0.72, -0.15], [0.05, 0.84, 0.15], 0.05);
            mesh.tube('chrome', [0.75, 0.32, 0], [0.55, 1.0, 0], 0.025, 6);
            mesh.tube('chrome', [0.55, 1.05, -0.35], [0.55, 1.05, 0.35], 0.016, 5);
            mesh.sphere('chrome', [0.62, 1.0, 0], 0.1, 8);
            mesh.tube('metalDark', [-0.3, 0.35, 0.18], [-1.0, 0.5, 0.15], 0.04, 6);
            context.withDetail('motorcycle', () => {
                for (const x of [-0.75, 0.75])
                    for (let spoke = 0; spoke < 10; spoke++) {
                        const angle = (spoke / 10) * Math.PI * 2;
                        mesh.tube(
                            'chrome',
                            [x, 0.32, 0],
                            [x + Math.cos(angle) * 0.25, 0.32 + Math.sin(angle) * 0.25, 0],
                            0.003,
                            3,
                        );
                    }
                mesh.tube('metalDark', [0.75, 0.32, 0.07], [0.75, 0.32, 0.078], 0.11, 10, true);
                for (const z of [-0.07, 0.07]) mesh.tube('chrome', [0.75, 0.32, z], [0.58, 0.98, z], 0.014, 5);
                mesh.roundedBox(paint, [0.5, 0.62, -0.07], [0.98, 0.66, 0.07], 0.02, 1);
                mesh.roundedBox(paint, [-1.0, 0.66, -0.07], [-0.5, 0.7, 0.07], 0.02, 1);
                mesh.sphere('chrome', [0.64, 0.92, 0], 0.085, 8);
                mesh.sphere('glass', [0.69, 0.92, 0], 0.06, 6);
                for (const z of [-1, 1]) {
                    mesh.tube('chrome', [0.55, 1.06, z * 0.33], [0.5, 1.2, z * 0.4], 0.006, 4);
                    mesh.sphere('chrome', [0.5, 1.22, z * 0.4], 0.035, 6);
                    mesh.tube('rubber', [0.55, 1.05, z * 0.3], [0.55, 1.05, z * 0.42], 0.02, 5);
                    mesh.tube('chrome', [-0.1, 0.3, z * 0.2], [-0.1, 0.3, z * 0.3], 0.01, 4);
                }
                mesh.taperedTube('chrome', [0.2, 0.26, -0.22], [-0.95, 0.32, -0.23], [0.04, 0.06], 8);
                mesh.box('plasticRed', [-0.64, 0.74, -0.05], [-0.6, 0.8, 0.05]);
                mesh.cylinder('chrome', [0.3, 0], 0.035, [0.98, 0.995], { segments: 8 });
                for (let fin = 0; fin < 5; fin++)
                    for (const z of [-0.18, 0.18])
                        mesh.box(
                            'metalDark',
                            [-0.3 + fin * 0.14, 0.34, z - 0.015],
                            [-0.27 + fin * 0.14, 0.66, z + 0.015],
                        );
                mesh.box('metalDark', [-0.75, 0.3, 0.1], [-0.3, 0.33, 0.12]);
                if (!fallen) mesh.tube('metalDark', [-0.15, 0.3, 0.18], [-0.2, 0.0, 0.34], 0.012, 4);
            });
        });
        context.addBoxCollider({ x0: -1.1, z0: -0.4, x1: 1.1, z1: 0.4 }, { top: fallen ? 0.6 : 1.2 });
    });

/**
 * A car wash bay's gantry across the lane along z: two posts, an overhead beam and a pair of great side brushes
 * of coloured bristle, a spray bar, and the amber lamp that says it still runs.
 */
export const addCarWashGantry = (context: ChunkContext, placement: PropPlacement, width = 3.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const bristle = random.pick(['plasticRed', 'toyBlue', 'plasticYellow', 'paintGreen'] as const);
        for (const x of [-half - 0.3, half + 0.3]) {
            mesh.box('metalPaint', [x - 0.2, 0, -0.35], [x + 0.2, 2.6, 0.35]);
            context.addBoxCollider({ x0: x - 0.2, z0: -0.35, x1: x + 0.2, z1: 0.35 });
        }
        mesh.box('metalPaint', [-half - 0.5, 2.6, -0.4], [half + 0.5, 2.9, 0.4]);
        for (const x of [-half + 0.2, half - 0.2]) {
            mesh.cylinder('metalDark', [x, 0], 0.04, [0.1, 2.6], { segments: 6 });
            mesh.cylinder(bristle, [x, 0], 0.28, [0.2, 2.4], { topRadius: 0.22, segments: 12 });
        }
        context.withDetail('car-wash', () => {
            for (const x of [-half + 0.2, half - 0.2]) {
                for (let ring = 0; ring < 6; ring++) {
                    const y = 0.4 + ring * 0.38;
                    mesh.cylinder(bristle, [x, 0], 0.285 - (0.06 * (y - 0.2)) / 2.2, [y, y + 0.03], {
                        segments: 12,
                        capped: false,
                    });
                }
                mesh.cylinder('metalDark', [x, 0], 0.3, [0, 0.1], { segments: 10 });
                mesh.cylinder('metalDark', [x, 0], 0.1, [2.4, 2.46], { segments: 10 });
            }
            for (const x of [-half - 0.3, half + 0.3]) {
                const inner = x < 0 ? x + 0.2 : x - 0.2;
                for (let band = 0; band < 3; band++)
                    mesh.box(
                        band % 2 ? 'darkPaint' : 'paintYellow',
                        [x - 0.205, band * 0.1, -0.355],
                        [x + 0.205, band * 0.1 + 0.1, 0.355],
                    );
                mesh.box(
                    'metalDark',
                    [inner - 0.02 * Math.sign(x), 1.1, -0.12],
                    [inner + 0.06 * -Math.sign(x), 1.5, 0.12],
                );
                mesh.box(
                    'screen',
                    [inner - 0.062 * Math.sign(x), 1.3, -0.08],
                    [inner - 0.064 * Math.sign(x), 1.45, 0.08],
                );
                mesh.tube(
                    'plasticRed',
                    [inner - 0.06 * Math.sign(x), 1.18, 0],
                    [inner - 0.07 * Math.sign(x), 1.18, 0],
                    0.025,
                    8,
                    true,
                );
                mesh.box('rubber', [inner - 0.012 * Math.sign(x), 0, -0.3], [inner + 0.012 * Math.sign(x), 2.5, -0.28]);
            }
            mesh.box('signOrange', [-0.5, 2.65, 0.4], [0.5, 2.85, 0.402]);
            mesh.box('plasticWhite', [-0.4, 2.7, 0.402], [0.4, 2.8, 0.403]);
            for (const x of [-half + 0.3, half - 0.3])
                mesh.box('metalDark', [x - 0.02, 2.4, 0.2], [x + 0.02, 2.5, 0.4]);
            mesh.tube('chrome', [-half, 2.38, 0.3], [half, 2.38, 0.3], 0.012, 5);
        });
        mesh.tube('chrome', [-half, 2.5, 0.3], [half, 2.5, 0.3], 0.03, 6);
        for (let nozzle = 0; nozzle < 6; nozzle++)
            mesh.cylinder('metalDark', [-half + 0.3 + nozzle * ((width - 0.6) / 5), 0.3], 0.02, [2.4, 2.5], {
                segments: 5,
            });
        addGlow(
            context,
            'signalAmber',
            { behavior: { kind: 'flicker' }, lightPosition: [0, 2.7, 0.6], candela: 4 },
            (slot) => mesh.sphere(slot, [0, 3.0, 0], 0.14, 8),
        );
    });

/** A charging post for cars, facing +z: a slim pillar with a lit ring, a coiled cable on its hook, and a wheel stop. */
export const addCarCharger = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('curb', [-0.7, 0, 0.6], [0.7, 0.1, 0.8]);
        mesh.roundedBox('plasticWhite', [-0.12, 0, -0.1], [0.12, 1.5, 0.1], 0.04);
        mesh.box('metalDark', [-0.09, 1.0, 0.1], [0.09, 1.35, 0.11]);
        addGlow(
            context,
            random.pick(['signalGreen', 'neonCyan', 'signalAmber'] as const),
            { behavior: { kind: 'buzz' }, lightPosition: [0, 1.3, 0.5], candela: 3 },
            (slot) => mesh.torus(slot, [0, 1.17, 0.115], 0.06, 0.008, { axis: 'z' }),
        );
        mesh.torus('rubber', [0.18, 0.9, 0], 0.18, 0.02, { axis: 'x' });
        context.withDetail(
            'charger',
            () => {
                mesh.roundedBox('metalDark', [-0.13, 1.5, -0.11], [0.13, 1.54, 0.11], 0.02, 1);
                mesh.box('screen', [-0.07, 1.38, 0.1], [0.07, 1.46, 0.102]);
                mesh.box('plasticWhite', [-0.05, 1.2, 0.1], [0.05, 1.3, 0.1015]);
                mesh.box('darkPaint', [-0.03, 1.24, 0.1015], [0.03, 1.245, 0.102]);
                mesh.box('metalDark', [-0.07, 0.8, 0.1], [0.07, 0.95, 0.12]);
                mesh.tube('metalDark', [0.0, 0.9, 0.12], [0.0, 0.9, 0.2], 0.03, 6, true);
                mesh.tube('plasticRed', [0.09, 0.62, 0.1], [0.09, 0.62, 0.115], 0.022, 8, true);
                mesh.box('metalDark', [-0.14, 0, -0.12], [0.14, 0.04, 0.12]);
                for (let vent = 0; vent < 4; vent++)
                    mesh.box('darkPaint', [-0.122, 0.3 + vent * 0.04, -0.06], [-0.1205, 0.32 + vent * 0.04, 0.06]);
                mesh.box('paintYellow', [-0.6, 0.1, 0.65], [0.6, 0.102, 0.75]);
                for (const x of [-0.5, 0.5]) mesh.sphere('chrome', [x, 0.102, 0.7], 0.012, 4);
            },
            true,
        );
        context.addCircleCollider([0, 0], 0.15);
    });

/** A trolley left in a car park: a shopping cart, or a luggage trolley with its bar and two tiers. */
export const addTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        if (random.chance(0.6)) {
            mesh.box('grating', [-0.3, 0.3, -0.5], [0.3, 0.85, 0.3]);
            mesh.box('grating', [-0.3, 0.3, -0.5], [0.3, 0.34, 0.3]);
            mesh.tube('chrome', [-0.3, 0.9, 0.3], [0.3, 0.9, 0.3], 0.02, 5);
            mesh.tube('chrome', [-0.3, 0.85, 0.3], [-0.3, 0.9, 0.5], 0.02, 5);
            for (const [x, z] of [
                [-0.25, -0.45],
                [0.25, -0.45],
                [-0.25, 0.25],
                [0.25, 0.25],
            ] as const)
                mesh.cylinder('rubber', [x, z], 0.05, [0, 0.1], { segments: 6 });
            context.withDetail(
                'cart',
                () => {
                    for (const x of [-0.3, 0.3]) {
                        mesh.tube('chrome', [x, 0.85, -0.5], [x, 0.85, 0.3], 0.01, 4);
                        mesh.tube('chrome', [x * 0.85, 0.2, -0.45], [x * 0.85, 0.2, 0.25], 0.01, 4);
                        mesh.tube('chrome', [x, 0.3, -0.5], [x * 0.85, 0.2, -0.45], 0.008, 4);
                    }
                    for (const z of [-0.5, 0.3]) mesh.tube('chrome', [-0.3, 0.85, z], [0.3, 0.85, z], 0.01, 4);
                    for (let bar = 0; bar < 5; bar++)
                        mesh.tube('chrome', [-0.3 + bar * 0.15, 0.2, -0.45], [-0.3 + bar * 0.15, 0.2, 0.25], 0.005, 3);
                    mesh.tube('rubber', [-0.18, 0.9, 0.3], [0.18, 0.9, 0.3], 0.024, 5);
                    mesh.box('chrome', [-0.03, 0.9, 0.3], [0.03, 0.94, 0.34]);
                    mesh.box('plasticYellow', [-0.05, 0.88, 0.34], [0.05, 0.92, 0.35]);
                    for (const [x, z] of [
                        [-0.25, -0.45],
                        [0.25, -0.45],
                        [-0.25, 0.25],
                        [0.25, 0.25],
                    ] as const) {
                        mesh.box('metalDark', [x - 0.03, 0.1, z - 0.03], [x + 0.03, 0.13, z + 0.03]);
                        mesh.tube('chrome', [x, 0.1, z], [x, 0.2, z], 0.006, 4);
                    }
                    mesh.box('plasticRed', [-0.28, 0.72, -0.5], [0.28, 0.82, -0.498]);
                },
                true,
            );
            context.addBoxCollider({ x0: -0.32, z0: -0.52, x1: 0.32, z1: 0.52 }, { top: 0.95 });
            return;
        }
        for (const x of [-0.35, 0.35]) mesh.tube('metalPaint', [x, 0.05, -0.4], [x, 1.3, -0.4], 0.02, 5);
        mesh.box('metalPaint', [-0.37, 0.12, -0.5], [0.37, 0.16, 0.2]);
        mesh.box('metalPaint', [-0.37, 0.7, -0.5], [0.37, 0.73, -0.1]);
        mesh.tube('metalPaint', [-0.35, 1.3, -0.4], [0.35, 1.3, -0.4], 0.02, 5);
        for (const x of [-0.3, 0.3]) mesh.cylinder('rubber', [x, 0.15], 0.07, [0, 0.14], { segments: 8 });
        context.withDetail(
            'luggage-trolley',
            () => {
                mesh.tube('rubber', [-0.2, 1.3, -0.4], [0.2, 1.3, -0.4], 0.026, 6);
                for (const x of [-0.3, 0.3]) {
                    mesh.box('metalDark', [x - 0.03, 0.12, 0.1], [x + 0.03, 0.16, 0.18]);
                    mesh.tube('metalPaint', [x, 0.16, -0.45], [x * 0.7, 0.72, -0.1], 0.012, 4);
                }
                mesh.box('rubber', [-0.33, 0.16, -0.45], [0.33, 0.165, 0.15]);
                mesh.box('rubber', [-0.33, 0.73, -0.45], [0.33, 0.735, -0.15]);
                mesh.box('brass', [-0.06, 1.05, -0.4], [0.06, 1.12, -0.38]);
                mesh.box('plasticYellow', [-0.35, 0.8, -0.5], [-0.28, 0.9, -0.5], ['n']);
                for (const [x, z] of [
                    [-0.3, -0.45],
                    [0.3, -0.45],
                    [-0.3, 0.15],
                    [0.3, 0.15],
                ] as const)
                    mesh.box('metalDark', [x - 0.025, 0.14, z - 0.03], [x + 0.025, 0.2, z + 0.03]);
            },
            true,
        );
        context.addBoxCollider({ x0: -0.4, z0: -0.52, x1: 0.4, z1: 0.22 }, { top: 1.3 });
    });

/** A speed hump across the lane along x, `length` long: a ramp of black rubber with yellow chevrons. */
export const addSpeedHump = (context: ChunkContext, placement: PropPlacement, length = 3): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.extrudeSide(
            'rubber',
            [
                [-0.45, 0],
                [-0.2, 0.07],
                [0.2, 0.07],
                [0.45, 0],
            ],
            [-length / 2, length / 2],
        );
        for (let chevron = 0; chevron < Math.floor(length / 0.4); chevron++) {
            const x = -length / 2 + 0.2 + chevron * 0.4;
            mesh.box('paintYellow', [x, 0.07, -0.2], [x + 0.18, 0.073, 0.2]);
            context.withDetail(
                `chevron${chevron}`,
                () => mesh.box('darkPaint', [x - 0.012, 0.0695, -0.212], [x + 0.192, 0.0715, 0.212]),
                true,
            );
        }
        context.withDetail(
            'speed-hump',
            () => {
                for (const z of [-0.4, 0.4])
                    mesh.box('paintYellow', [-length / 2, 0.0, z - 0.02], [length / 2, 0.004, z + 0.02]);
                for (let stud = 0; stud < Math.floor(length / 0.6); stud++)
                    for (const z of [-0.12, 0.12])
                        mesh.cylinder('plasticWhite', [-length / 2 + 0.3 + stud * 0.6, z], 0.018, [0.07, 0.078], {
                            segments: 6,
                        });
                for (const x of [-length / 2 + 0.04, length / 2 - 0.04])
                    mesh.box('paintYellow', [x - 0.04, 0.0, -0.45], [x + 0.04, 0.012, 0.45]);
            },
            true,
        );
    });
