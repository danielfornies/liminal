import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { neonColors } from './cityProps';

/**
 * A bowling lane, running along z from the player's end to its pins: polished boards with arrows, gutters
 * either side, ten pins in a triangle, a ball return hood and a screen above the pins.
 */
export const addBowlingLane = (context: ChunkContext, placement: PropPlacement, length = 7): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = 0.55;
        const board = random.pick([
            'walnut',
            'teak',
            'oakBleached',
            'pineWood',
        ] as const satisfies readonly MaterialKey[]);
        mesh.box(board, [-half, 0, 0], [half, 0.18, length], ['bottom']);
        for (const side of [-1, 1]) {
            mesh.box('metalDark', [side * (half + 0.02) - 0.14, 0, 0], [side * (half + 0.02) + 0.14, 0.14, length]);
            mesh.box('rubber', [side * half - 0.12 * side - 0.0, 0.16, 0], [side * half + 0.12 * side, 0.17, length]);
        }
        for (let arrow = 0; arrow < 7; arrow++) {
            const x = -0.4 + arrow * 0.133;
            mesh.box(
                'metalDark',
                [x - 0.012, 0.18, 2.2 + Math.abs(arrow - 3) * 0.12],
                [x + 0.012, 0.182, 2.5 + Math.abs(arrow - 3) * 0.12],
            );
        }
        mesh.box('metalDark', [-half, 0.001, length], [half, 0.7, length + 0.6]);
        const standing = random.chance(0.75);
        for (let row = 0; row < 4; row++)
            for (let pin = 0; pin <= row; pin++) {
                if (!standing && random.chance(0.4)) continue;

                const x = (pin - row / 2) * 0.15;
                const z = length - 0.5 + row * 0.13;
                mesh.lathe(
                    'plasticWhite',
                    [x, 0.18, z],
                    [
                        [0, 0],
                        [0.03, 0],
                        [0.04, 0.06],
                        [0.025, 0.2],
                        [0.03, 0.3],
                        [0.02, 0.38],
                        [0, 0.38],
                    ],
                    8,
                );
                mesh.cylinder('signalRed', [x, z], 0.027, [0.28, 0.3], { segments: 8, capped: false });
            }
        mesh.box('metalPaint', [-half - 0.1, 0.3, length + 0.1], [half + 0.1, 0.6, length + 0.5]);
        addGlow(
            context,
            random.pick(neonColors),
            { behavior: { kind: 'buzz' }, lightPosition: [0, 1.1, length - 0.3], candela: 5 },
            (slot) => mesh.box(slot, [-half, 1.0, length + 0.55], [half, 1.5, length + 0.58]),
        );
        mesh.sphere(random.pick(['carOxblood', 'carTeal', 'carBlack'] as const), [0.2, 0.28, 1.4], 0.11, 8);
        context.addBoxCollider({ x0: -half - 0.15, z0: 0, x1: half + 0.15, z1: length + 0.6 }, { top: 0.7 });
    });

/** A pachinko machine, front to +z: a lit board of pins behind glass, a tray of balls, a dial and a hooded lamp. */
export const addPachinkoMachine = (context: ChunkContext, placement: PropPlacement, castsLight = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('arcadeMachine', [0, 1, 0.2]);
        const shell = random.pick(['darkPaint', 'plasticRed', 'carTeal', 'metalPaint'] as const);
        mesh.box(shell, [-0.27, 0, -0.28], [0.27, 1.5, 0.26], ['bottom']);
        mesh.box('metalDark', [-0.25, 0.48, 0.22], [0.25, 1.4, 0.27]);
        const color = random.pick(neonColors);
        addGlow(
            context,
            'screenGlow',
            castsLight
                ? { behavior: { kind: 'buzz' }, lightPosition: [0, 1.0, 0.7], candela: 2 }
                : { behavior: { kind: 'buzz' } },
            (slot) => mesh.box(slot, [-0.22, 0.5, 0.268], [0.22, 1.35, 0.272]),
        );
        mesh.box('glass', [-0.22, 0.5, 0.272], [0.22, 1.35, 0.275]);
        for (let pin = 0; pin < 6; pin++)
            mesh.box(
                'brass',
                [-0.2 + random.range(0, 0.4), 0.55 + random.range(0, 0.75), 0.273],
                [-0.19 + random.range(0, 0.4), 0.56 + random.range(0, 0.75), 0.276],
                ['n', 'e', 'w', 'top', 'bottom'],
            );
        mesh.box('chrome', [-0.24, 0.32, 0.16], [0.24, 0.42, 0.3]);
        mesh.cylinder('plasticWhite', [0.18, 0.2], 0.05, [0.28, 0.33], { segments: 8 });
        addGlow(context, color, { behavior: { kind: 'flicker' } }, (slot) =>
            mesh.box(slot, [-0.2, 1.4, -0.1], [0.2, 1.58, 0.25]),
        );
        context.addBoxCollider({ x0: -0.3, z0: -0.3, x1: 0.3, z1: 0.3 });
    });

/** A karaoke booth, door to +z: a glass box with a neon strip, a banquette, a low table and a screen on the wall. */
export const addKaraokeBooth = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd] = [1.15, 1.0];
        const color = random.pick(neonColors);
        mesh.box('metalDark', [-hw, 0, -hd], [hw, 0.08, hd]);
        mesh.box('darkPaint', [-hw, 0.08, -hd], [hw, 2.3, -hd + 0.06]);
        for (const x of [-hw, hw]) mesh.box('darkPaint', [x - 0.03, 0.08, -hd], [x + 0.03, 2.3, hd]);
        mesh.box('darkPaint', [-hw, 2.3, -hd], [hw, 2.38, hd]);
        mesh.box('glass', [-hw, 0.9, hd - 0.02], [-0.3, 2.3, hd], ['n']);
        mesh.box('glass', [0.3, 0.9, hd - 0.02], [hw, 2.3, hd], ['n']);
        mesh.box('darkPaint', [-hw, 0.08, hd - 0.04], [-0.3, 0.9, hd]);
        mesh.box('darkPaint', [0.3, 0.08, hd - 0.04], [hw, 0.9, hd]);
        mesh.box('velvet', [-hw + 0.06, 0.08, -hd + 0.06], [hw - 0.06, 0.5, -hd + 0.6]);
        mesh.box('velvet', [-hw + 0.06, 0.5, -hd + 0.06], [hw - 0.06, 1.0, -hd + 0.2]);
        mesh.box('lacquerRed', [-0.4, 0.08, -0.15], [0.4, 0.4, 0.35]);
        addGlow(context, 'screenGlow', { behavior: { kind: 'buzz' }, lightPosition: [0, 1.5, 0], candela: 4 }, (slot) =>
            mesh.box(slot, [-0.5, 1.2, -hd + 0.06], [0.5, 1.8, -hd + 0.08]),
        );
        addGlow(context, color, { behavior: { kind: 'flicker' } }, (slot) => {
            mesh.box(slot, [-hw + 0.04, 2.2, -hd + 0.06], [hw - 0.04, 2.26, -hd + 0.1]);
            mesh.box(slot, [-hw + 0.04, 2.2, hd - 0.1], [hw - 0.04, 2.26, hd - 0.06]);
        });
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });

/** A photo booth, curtain to +z: a coloured box with a seat inside, a curtain hung from a rail and two feet below it. */
export const addPhotoBooth = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['plasticRed', 'paintBlue', 'paintGreen', 'plasticYellow'] as const);
        mesh.box(paint, [-0.5, 0, -0.5], [0.5, 2.3, -0.44]);
        for (const x of [-0.5, 0.44]) mesh.box(paint, [x, 0, -0.5], [x + 0.06, 2.3, 0.45]);
        mesh.box(paint, [-0.5, 2.3, -0.5], [0.5, 2.4, 0.5]);
        mesh.cylinder('metalDark', [0, -0.1], 0.14, [0.45, 0.5], { segments: 10 });
        mesh.cylinder('metalDark', [0, -0.1], 0.025, [0, 0.45], { segments: 5 });
        addGlow(context, 'plasticWhite', { lightPosition: [0, 1.4, 0], candela: 2 }, (slot) =>
            mesh.box(slot, [-0.2, 1.3, -0.44], [0.2, 1.6, -0.43]),
        );
        const curtain = random.pick(['velvet', 'plumVelvet', 'tealVelvet', 'fabricDark'] as const);
        const open = random.range(0.1, 0.5);
        mesh.box(curtain, [-0.44, 0.5, 0.44], [0.44 - open, 2.05, 0.47]);
        mesh.box('metalDark', [-0.46, 2.05, 0.43], [0.46, 2.1, 0.48]);
        context.addBoxCollider({ x0: -0.5, z0: -0.5, x1: 0.5, z1: 0.5 });
    });

/** A prize counter, facing +z: a glass case on a plinth, shelved with plush toys, tin robots and cups behind it. */
export const addPrizeCase = (context: ChunkContext, placement: PropPlacement, width = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        mesh.box('darkPaint', [-half, 0, -0.35], [half, 0.9, 0.35]);
        mesh.box('glass', [-half + 0.04, 0.9, -0.3], [half - 0.04, 1.2, 0.3]);
        mesh.box('metalDark', [-half, 1.2, -0.35], [half, 1.24, 0.35]);
        for (let toy = 0; toy < Math.floor(width * 2); toy++) {
            const x = -half + 0.25 + toy * 0.4;
            mesh.sphere(
                random.pick(['plasticRed', 'plasticYellow', 'carTeal', 'signOrange', 'plasticWhite'] as const),
                [x, 1.0, random.range(-0.15, 0.15)],
                0.1,
                6,
            );
        }
        for (const y of [1.4, 1.9, 2.4]) {
            mesh.box('metalDark', [-half, y, -0.5], [half, y + 0.03, -0.35]);
            for (let item = 0; item < Math.floor(width * 2.4); item++) {
                if (random.chance(0.25)) continue;

                const x = -half + 0.2 + item * 0.33;
                const kind = random.weighted({ plush: 3, cup: 1.5, robot: 1.5 });
                if (kind === 'plush')
                    mesh.ellipsoid(
                        random.pick(['plasticRed', 'toyTeal', 'toyYellow', 'plasticBeige'] as const),
                        [x, y + 0.14, -0.43],
                        [0.12, 0.14, 0.1],
                    );
                else if (kind === 'cup')
                    mesh.cylinder('gold', [x, -0.43], 0.06, [y + 0.03, y + 0.2], { topRadius: 0.09, segments: 8 });
                else mesh.box('metalPaint', [x - 0.07, y + 0.03, -0.48], [x + 0.07, y + 0.25, -0.38]);
            }
        }
        mesh.box('darkPaint', [-half, 0, -0.55], [half, 2.7, -0.5]);
        context.addBoxCollider({ x0: -half, z0: -0.55, x1: half, z1: 0.35 });
    });

/** A claw machine, front to +z: a glass cabinet piled with plush, a claw on its gantry and a lit marquee. */
export const addClawMachine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('arcadeMachine', [0, 1, 0]);
        const shell = random.pick(['plasticRed', 'carTeal', 'paintYellow', 'darkPaint'] as const);
        mesh.box(shell, [-0.45, 0, -0.45], [0.45, 0.8, 0.45]);
        for (const [x, z] of [
            [-0.45, -0.45],
            [0.45, -0.45],
            [-0.45, 0.45],
            [0.45, 0.45],
        ] as const)
            mesh.box(shell, [x - 0.03, 0.8, z - 0.03], [x + 0.03, 1.9, z + 0.03]);
        mesh.box('glass', [-0.43, 0.8, 0.44], [0.43, 1.9, 0.45]);
        mesh.box('glass', [-0.44, 0.8, -0.43], [-0.45, 1.9, 0.43]);
        mesh.box('glass', [0.44, 0.8, -0.43], [0.45, 1.9, 0.43]);
        mesh.box(shell, [-0.46, 1.9, -0.46], [0.46, 2.1, 0.46]);
        for (let toy = 0; toy < 6; toy++)
            mesh.sphere(
                random.pick(['plasticRed', 'toyYellow', 'toyTeal', 'plasticWhite'] as const),
                [random.range(-0.3, 0.3), 0.9 + random.range(0, 0.25), random.range(-0.3, 0.3)],
                0.1,
                6,
            );
        const [cx, cz] = [random.range(-0.2, 0.2), random.range(-0.2, 0.2)];
        mesh.tube('metalDark', [cx, 1.88, cz], [cx, 1.5 - random.range(0, 0.3), cz], 0.006, 3);
        for (const angle of [0, 2.1, 4.2])
            mesh.tube(
                'chrome',
                [cx, 1.5, cz],
                [cx + Math.cos(angle) * 0.07, 1.32, cz + Math.sin(angle) * 0.07],
                0.008,
                3,
            );
        addGlow(
            context,
            random.pick(neonColors),
            { behavior: { kind: 'buzz' }, lightPosition: [0, 2.0, 0.6], candela: 4 },
            (slot) => mesh.box(slot, [-0.4, 1.92, 0.46], [0.4, 2.08, 0.48]),
        );
        context.addBoxCollider({ x0: -0.47, z0: -0.47, x1: 0.47, z1: 0.47 });
    });

/** An air hockey table, long side along x: a glowing field with a rail, a puck stranded on it and two mallets. */
export const addAirHockeyTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const [x, z] of [
            [-1.0, -0.45],
            [1.0, -0.45],
            [-1.0, 0.45],
            [1.0, 0.45],
        ] as const)
            mesh.box('metalDark', [x - 0.04, 0, z - 0.04], [x + 0.04, 0.8, z + 0.04]);
        mesh.box('plasticWhite', [-1.15, 0.8, -0.55], [1.15, 0.88, 0.55]);
        const color = random.pick(neonColors);
        addGlow(context, color, { behavior: { kind: 'buzz' }, lightPosition: [0, 1.0, 0], candela: 3 }, (slot) =>
            mesh.box(slot, [-1.05, 0.88, -0.45], [1.05, 0.885, 0.45]),
        );
        mesh.box('plasticRed', [-1.15, 0.88, -0.55], [1.15, 0.96, -0.5]);
        mesh.box('plasticRed', [-1.15, 0.88, 0.5], [1.15, 0.96, 0.55]);
        mesh.box('plasticRed', [-1.15, 0.88, -0.5], [-1.1, 0.96, 0.5]);
        mesh.box('plasticRed', [1.1, 0.88, -0.5], [1.15, 0.96, 0.5]);
        mesh.cylinder('plasticBeige', [random.range(-0.8, 0.8), random.range(-0.3, 0.3)], 0.04, [0.885, 0.9], {
            segments: 8,
        });
        for (const x of [-0.8, 0.8])
            mesh.cylinder('plasticRed', [x, random.range(-0.2, 0.2)], 0.05, [0.885, 0.93], { segments: 8 });
        context.addBoxCollider({ x0: -1.2, z0: -0.6, x1: 1.2, z1: 0.6 }, { top: 0.96 });
    });

/** A dance machine: a platform of lit arrows with a rail behind it and a screen on a post. */
export const addDanceMachine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('arcadeMachine', [0, 1.4, -0.6]);
        mesh.box('metalDark', [-0.9, 0, -0.9], [0.9, 0.12, 0.9]);
        for (const [x, z] of [
            [0, -0.5],
            [0, 0.5],
            [-0.5, 0],
            [0.5, 0],
        ] as const)
            addGlow(
                context,
                random.pick(neonColors),
                { behavior: { kind: 'flicker' }, lightPosition: [x, 0.4, z], candela: 1.5 },
                (slot) => mesh.box(slot, [x - 0.2, 0.12, z - 0.2], [x + 0.2, 0.125, z + 0.2]),
            );
        mesh.tube('chrome', [-0.85, 0.12, -0.85], [-0.85, 1.1, -0.85], 0.02, 5);
        mesh.tube('chrome', [0.85, 0.12, -0.85], [0.85, 1.1, -0.85], 0.02, 5);
        mesh.tube('chrome', [-0.85, 1.1, -0.85], [0.85, 1.1, -0.85], 0.02, 5);
        mesh.box('darkPaint', [-0.5, 0.12, -1.05], [0.5, 2.0, -0.9]);
        addGlow(
            context,
            'screenGlow',
            { behavior: { kind: 'buzz' }, lightPosition: [0, 1.7, -0.5], candela: 3 },
            (slot) => mesh.box(slot, [-0.42, 1.2, -0.9], [0.42, 1.9, -0.88]),
        );
        context.addBoxCollider({ x0: -1.0, z0: -1.1, x1: 1.0, z1: 1.0 }, { top: 1.2 });
    });

/** A food court table with four stools bolted to its foot, on a tile or laminate top, to sit at. */
export const addFoodCourtTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = random.pick(['laminate', 'plasticWhite', 'pinkTile', 'tealTile'] as const);
        mesh.cylinder('metalDark', [0, 0], 0.06, [0, 0.74], { segments: 8 });
        mesh.cylinder('metalDark', [0, 0], 0.3, [0, 0.03], { segments: 10 });
        mesh.cylinder(top, [0, 0], 0.5, [0.74, 0.78], { segments: 16 });
        for (let stool = 0; stool < 4; stool++) {
            const angle = (stool / 4) * Math.PI * 2 + 0.78;
            const [x, z] = [Math.cos(angle) * 0.75, Math.sin(angle) * 0.75];
            mesh.tube('metalDark', [x * 0.4, 0.06, z * 0.4], [x, 0.4, z], 0.015, 4);
            mesh.cylinder(
                random.pick(['plasticRed', 'plasticYellow', 'plasticWhite'] as const),
                [x, z],
                0.17,
                [0.4, 0.46],
                { segments: 10 },
            );
            context.addCircleCollider([x, z], 0.2, { top: 0.5 });
            context.addSeat([x, 0.46, z]);
        }
        context.addCircleCollider([0, 0], 0.5, { top: 0.8 });
    });
