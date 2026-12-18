import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** A laminate desk with a drawer pedestal at its right, its user's side at +z. */
export const addDesk = (context: ChunkContext, placement: PropPlacement, width = 1.5, depth = 0.75): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [hw, hd] = [width / 2, depth / 2];
        mesh.roundedBox('laminate', [-hw, 0.72, -hd], [hw, 0.755, hd], 0.012, 1);
        mesh.box('rubber', [-hw + 0.01, 0.705, -hd + 0.01], [hw - 0.01, 0.72, hd - 0.01], ['top']);
        for (const x of [-hw + 0.02, hw - 0.05]) {
            mesh.box('metalDark', [x, 0.04, -hd + 0.05], [x + 0.03, 0.705, hd - 0.05], ['bottom', 'top']);
            mesh.roundedBox('metalDark', [x - 0.01, 0, -hd + 0.03], [x + 0.04, 0.04, hd - 0.03], 0.012, 1);
        }
        mesh.box('laminate', [-hw + 0.05, 0.3, -hd + 0.03], [hw - 0.05, 0.705, -hd + 0.05], ['top']);

        const pedestal = [hw - 0.48, hw - 0.06] as const;
        mesh.box('metalPaint', [pedestal[0], 0.06, -hd + 0.06], [pedestal[1], 0.705, hd - 0.08], ['top']);
        for (const [bottom, top] of [
            [0.08, 0.36],
            [0.38, 0.53],
            [0.55, 0.69],
        ]) {
            mesh.roundedBox(
                'metalPaint',
                [pedestal[0] + 0.01, bottom, hd - 0.085],
                [pedestal[1] - 0.01, top, hd - 0.06],
                0.006,
                1,
            );
            const middle = (pedestal[0] + pedestal[1]) / 2;
            mesh.box('chrome', [middle - 0.07, top - 0.045, hd - 0.06], [middle + 0.07, top - 0.03, hd - 0.04]);
        }
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });

/** A fabric task chair on a five-star base with casters, facing +z. */
export const addOfficeChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('fabricDark', [-0.24, 0.43, -0.23], [0.24, 0.52, 0.25], 0.035);
        mesh.box('metalDark', [-0.16, 0.4, -0.16], [0.16, 0.43, 0.16], ['top']);
        mesh.orientedBox('fabricDark', [0, 0.8, -0.29], [0.42, 0.42, 0.07], [-0.12, 0, 0], 0.03);
        mesh.orientedBox('metalDark', [0, 0.56, -0.27], [0.06, 0.26, 0.025], [-0.25, 0, 0]);
        for (const side of [-1, 1]) {
            mesh.tube('metalDark', [side * 0.21, 0.45, -0.12], [side * 0.25, 0.66, -0.08], 0.012, 6);
            mesh.roundedBox('rubber', [side * 0.25 - 0.035, 0.66, -0.16], [side * 0.25 + 0.035, 0.69, 0.12], 0.012, 1);
        }
        mesh.cylinder('chrome', [0, 0], 0.022, [0.2, 0.42], { segments: 10 });
        mesh.cylinder('metalDark', [0, 0], 0.035, [0.08, 0.22], { segments: 10 });
        for (let leg = 0; leg < 5; leg++) {
            const angle = (leg / 5) * Math.PI * 2 + 0.3;
            const tip: Vec2 = [Math.cos(angle) * 0.29, Math.sin(angle) * 0.29];
            mesh.orientedBox('metalDark', [tip[0] / 2, 0.1, tip[1] / 2], [0.29, 0.035, 0.045], [0, -angle, 0]);
            mesh.sphere('rubber', [tip[0], 0.03, tip[1]], 0.03, 6);
            mesh.box('metalDark', [tip[0] - 0.012, 0.05, tip[1] - 0.012], [tip[0] + 0.012, 0.09, tip[1] + 0.012]);
        }
        context.addCircleCollider([0, 0], 0.3);
        context.addSeat([0, 0.52, 0.02]);
    });

/** A beige CRT and keyboard on a desk top, screen facing +z. */
export const addCrtMonitor = (context: ChunkContext, placement: PropPlacement, isOn: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const top = 0.755;
        mesh.roundedBox('plasticBeige', [-0.12, top, -0.12], [0.12, top + 0.03, 0.08], 0.01, 1);
        mesh.cylinder('plasticBeige', [0, -0.02], 0.05, [top + 0.03, top + 0.06], { segments: 10 });
        mesh.roundedBox('plasticBeige', [-0.2, top + 0.06, -0.02], [0.2, top + 0.4, 0.1], 0.025);
        mesh.roundedBox('plasticBeige', [-0.16, top + 0.09, -0.28], [0.16, top + 0.35, -0.01], 0.05);
        for (let vent = 0; vent < 5; vent++) {
            const z = -0.24 + vent * 0.04;
            mesh.box('metalDark', [-0.1, top + 0.351, z], [0.1, top + 0.354, z + 0.015], ['bottom']);
        }
        mesh.box('screen', [-0.17, top + 0.09, 0.1], [0.17, top + 0.37, 0.104], ['n']);
        mesh.roundedBox(
            isOn ? 'screenGlow' : 'screen',
            [-0.15, top + 0.105, 0.09],
            [0.15, top + 0.355, 0.112],
            0.02,
            1,
        );
        mesh.box('rubber', [0.14, top + 0.07, 0.1], [0.17, top + 0.08, 0.104], ['n']);

        mesh.roundedBox('plasticBeige', [-0.23, top, 0.2], [0.23, top + 0.028, 0.37], 0.008, 1);
        for (let row = 0; row < 4; row++) {
            const z = 0.225 + row * 0.033;
            const [x0, x1] = row === 3 ? [-0.1, 0.1] : [-0.2, 0.2 - row * 0.02];
            mesh.box('plasticWhite', [x0, top + 0.028, z], [x1, top + 0.04, z + 0.026], ['bottom']);
        }
        for (const x of [0.06, 0.13])
            mesh.box('plasticBeige', [x, top + 0.028, 0.22], [x + 0.006, top + 0.042, 0.32], ['bottom']);
        mesh.roundedBox('plasticBeige', [0.3, top, 0.24], [0.36, top + 0.03, 0.33], 0.014, 1);
        mesh.tube('rubber', [0.33, top + 0.012, 0.24], [0.2, top + 0.012, 0.0], 0.004, 4);
    });

/** A cubicle: partitions behind and to the left, a desk, a chair and a computer. Opens towards +z. */
export const addWorkstation = (context: ChunkContext, placement: PropPlacement, cellSize = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = cellSize / 2;
        const height = 1.45;
        mesh.box('fabric', [-half, 0.08, -half], [half, height, -half + 0.06], ['bottom']);
        mesh.box('fabric', [-half, 0.08, -half + 0.06], [-half + 0.06, height, half - 0.4], ['bottom', 'n']);
        mesh.box('metalDark', [-half, 0, -half + 0.005], [half, 0.08, -half + 0.055], ['bottom']);
        mesh.box('metalDark', [-half + 0.005, 0, -half + 0.06], [-half + 0.055, 0.08, half - 0.4], ['bottom']);
        mesh.roundedBox('metalDark', [-half, height, -half - 0.005], [half, height + 0.03, -half + 0.065], 0.012, 1);
        mesh.roundedBox(
            'metalDark',
            [-half - 0.005, height, -half + 0.06],
            [-half + 0.065, height + 0.03, half - 0.4],
            0.012,
            1,
        );
        for (const x of [-half + 0.06, 0, half - 0.03])
            mesh.box(
                'metalDark',
                [x - 0.015, 0.08, -half + 0.06],
                [x + 0.015, height, -half + 0.07],
                ['bottom', 'top', 'n'],
            );
        mesh.box('metalDark', [-half + 0.06, 0.08, half - 0.42], [-half + 0.07, height, half - 0.4], ['bottom', 'top']);
        if (random.chance(0.6)) {
            const x = random.range(-half + 0.4, half - 0.4);
            mesh.box('plasticWhite', [x - 0.1, 1.05, -half + 0.061], [x + 0.1, 1.33, -half + 0.064], ['bottom', 'n']);
        }
        context.addBoxCollider({ x0: -half, z0: -half, x1: half, z1: -half + 0.06 });
        context.addBoxCollider({ x0: -half, z0: -half, x1: -half + 0.06, z1: half - 0.4 });
        addDesk(context, { position: [0.05, -half + 0.45], turns: 0 }, cellSize - 0.5);
        addCrtMonitor(context, { position: [0.15, -half + 0.4], turns: 0 }, random.chance(0.06));
        if (random.chance(0.85))
            addOfficeChair(context, { position: [random.range(-0.2, 0.4), random.range(-0.1, 0.3)], turns: 2 });
    });

/** A four-drawer steel filing cabinet, drawers facing +z. */
export const addFilingCabinet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('metalPaint', [-0.23, 0.04, -0.3], [0.23, 1.32, 0.29], ['bottom']);
        mesh.box('metalDark', [-0.22, 0, -0.29], [0.22, 0.04, 0.28], ['bottom']);
        mesh.roundedBox('metalPaint', [-0.235, 1.31, -0.305], [0.235, 1.33, 0.3], 0.008, 1);
        for (let drawer = 0; drawer < 4; drawer++) {
            const y = 0.06 + drawer * 0.315;
            mesh.roundedBox('metalPaint', [-0.22, y, 0.28], [0.22, y + 0.3, 0.305], 0.008, 1);
            mesh.box('chrome', [-0.08, y + 0.2, 0.305], [0.08, y + 0.215, 0.33]);
            for (const x of [-0.08, 0.065]) mesh.box('chrome', [x, y + 0.19, 0.305], [x + 0.015, y + 0.215, 0.33]);
            mesh.box('chrome', [-0.05, y + 0.235, 0.305], [0.05, y + 0.275, 0.31]);
            mesh.box('plasticWhite', [-0.042, y + 0.242, 0.306], [0.042, y + 0.268, 0.311], ['n']);
        }
        context.addBoxCollider({ x0: -0.23, z0: -0.3, x1: 0.23, z1: 0.33 });
    });

/** A bottled water cooler with taps and a drip tray at +z. */
export const addWaterCooler = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('plasticBeige', [-0.16, 0, -0.16], [0.16, 1.0, 0.16], 0.03);
        mesh.box('metalDark', [-0.1, 0.68, 0.155], [0.1, 0.9, 0.162], ['n']);
        for (const [x, tap] of [
            [-0.05, 'plasticRed'],
            [0.05, 'plasticWhite'],
        ] as const)
            mesh.roundedBox(tap, [x - 0.02, 0.78, 0.15], [x + 0.02, 0.83, 0.2], 0.008, 1);
        mesh.roundedBox('metalDark', [-0.09, 0.66, 0.14], [0.09, 0.68, 0.22], 0.006, 1);
        mesh.cylinder('plasticWhite', [0, 0], 0.1, [1.0, 1.02], { segments: 16 });
        mesh.lathe(
            'bottle',
            [0, 1.0, 0],
            [
                [0.03, 0],
                [0.035, 0.06],
                [0.1, 0.1],
                [0.135, 0.14],
                [0.14, 0.2],
                [0.132, 0.22],
                [0.14, 0.24],
                [0.14, 0.3],
                [0.132, 0.32],
                [0.14, 0.34],
                [0.14, 0.38],
                [0.1, 0.4],
                [0, 0.405],
            ],
            20,
        );
        context.addBoxCollider({ x0: -0.18, z0: -0.18, x1: 0.18, z1: 0.18 });
    });

/** A long boardroom table on two pedestals, with chairs down both sides, its length along x. */
export const addConferenceTable = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        mesh.roundedBox('laminate', [-half, 0.715, -0.7], [half, 0.76, 0.7], 0.02);
        for (const x of [-half + 0.6, half - 0.6]) {
            mesh.box('metalDark', [x - 0.2, 0.06, -0.25], [x + 0.2, 0.715, 0.25], ['bottom', 'top']);
            mesh.roundedBox('metalDark', [x - 0.28, 0, -0.45], [x + 0.28, 0.06, 0.45], 0.02, 1);
        }
        mesh.box('metalDark', [-half + 0.6, 0.4, -0.04], [half - 0.6, 0.46, 0.04]);
        context.addBoxCollider({ x0: -half, z0: -0.7, x1: half, z1: 0.7 });
        const seats = Math.floor(length / 0.9);
        for (let seat = 0; seat < seats; seat++) {
            const x = -half + 0.45 + seat * ((length - 0.9) / Math.max(1, seats - 1));
            if (context.random.chance(0.85)) addOfficeChair(context, { position: [x, -1.05], turns: 0 });
            if (context.random.chance(0.85)) addOfficeChair(context, { position: [x, 1.05], turns: 2 });
        }
    });

/** A small stack of lidded archive boxes with hand holes. */
export const addBoxStack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const levels = random.integer(1, 3);
        for (let level = 0; level < levels; level++) {
            const shift = random.range(-0.05, 0.05);
            const y = level * 0.31;
            mesh.box('cardboard', [-0.24 + shift, y, -0.19], [0.24 + shift, y + 0.26, 0.19], level ? [] : ['bottom']);
            mesh.roundedBox('cardboard', [-0.25 + shift, y + 0.22, -0.2], [0.25 + shift, y + 0.31, 0.2], 0.008, 1);
            for (const x of [-0.25, 0.25])
                mesh.box(
                    'rubber',
                    [x + shift - 0.002, y + 0.15, -0.05],
                    [x + shift + 0.002, y + 0.19, 0.05],
                    ['top', 'bottom'],
                );
            mesh.box('plasticWhite', [-0.12 + shift, y + 0.1, 0.19], [0.06 + shift, y + 0.18, 0.192], ['n']);
        }
        context.addBoxCollider({ x0: -0.3, z0: -0.22, x1: 0.3, z1: 0.22 });
    });
