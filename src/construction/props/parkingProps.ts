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
            for (const x of [-0.75, 0.75]) mesh.torus('rubber', [x, 0.32 + lift, 0], 0.3, 0.07, { axis: 'x' });
            for (const x of [-0.75, 0.75])
                mesh.tube('chrome', [x, 0.32 + lift, -0.06], [x, 0.32 + lift, 0.06], 0.07, 8);
            mesh.roundedBox('metalDark', [-0.35, 0.3, -0.18], [0.35, 0.7, 0.18], 0.06);
            mesh.roundedBox(paint, [0.0, 0.7, -0.17], [0.55, 0.98, 0.17], 0.09);
            mesh.roundedBox('rubber', [-0.6, 0.72, -0.15], [0.05, 0.84, 0.15], 0.05);
            mesh.tube('chrome', [0.75, 0.32, 0], [0.55, 1.0, 0], 0.025, 6);
            mesh.tube('chrome', [0.55, 1.05, -0.35], [0.55, 1.05, 0.35], 0.016, 5);
            mesh.sphere('chrome', [0.62, 1.0, 0], 0.1, 8);
            mesh.tube('metalDark', [-0.3, 0.35, 0.18], [-1.0, 0.5, 0.15], 0.04, 6);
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
            context.addBoxCollider({ x0: -0.32, z0: -0.52, x1: 0.32, z1: 0.52 }, { top: 0.95 });
            return;
        }
        for (const x of [-0.35, 0.35]) mesh.tube('metalPaint', [x, 0.05, -0.4], [x, 1.3, -0.4], 0.02, 5);
        mesh.box('metalPaint', [-0.37, 0.12, -0.5], [0.37, 0.16, 0.2]);
        mesh.box('metalPaint', [-0.37, 0.7, -0.5], [0.37, 0.73, -0.1]);
        mesh.tube('metalPaint', [-0.35, 1.3, -0.4], [0.35, 1.3, -0.4], 0.02, 5);
        for (const x of [-0.3, 0.3]) mesh.cylinder('rubber', [x, 0.15], 0.07, [0, 0.14], { segments: 8 });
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
        }
    });
