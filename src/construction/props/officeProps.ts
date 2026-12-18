import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, PropPose, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** A pose turned up to `yaw` radians either way. */
const turned = (random: SeededRandom, yaw: number): PropPose => ({ yaw: random.range(-yaw, yaw) });

/** Something small and flat left lying on a desk top: a sheet of paper, turned any way. */
const sheet = (context: ChunkContext, [x, z]: Vec2, top: number, yaw: number, material: MaterialKey = 'plasticWhite') =>
    context.mesh.orientedBox(material, [x, top + 0.002, z], [0.21, 0.003, 0.297], [0, yaw, 0]);

/** One thing a person left on a desk: papers, a mug, a lamp, a telephone, binders, a pot plant, a note pad. */
const deskClutter = (context: ChunkContext, [x, z]: Vec2, top: number): void => {
    const { mesh, random } = context;
    switch (random.integer(0, 6)) {
        case 0:
            for (let index = 0; index < random.integer(1, 3); index++)
                sheet(
                    context,
                    [x + random.range(-0.05, 0.05), z + random.range(-0.05, 0.05)],
                    top + index * 0.004,
                    random.range(-1, 1),
                );
            break;
        case 1:
            mesh.cylinder(
                random.pick(['plasticWhite', 'plasticRed', 'plasticBeige'] as const),
                [x, z],
                0.04,
                [top, top + 0.09],
                {
                    segments: 8,
                },
            );
            break;
        case 2:
            mesh.cylinder('metalDark', [x, z], 0.07, [top, top + 0.02], { segments: 8 });
            mesh.tube('metalDark', [x, top + 0.02, z], [x + 0.08, top + 0.34, z - 0.04], 0.008, 4);
            mesh.orientedBox('metalPaint', [x + 0.14, top + 0.35, z - 0.05], [0.16, 0.07, 0.1], [0, 0.2, 0.3]);
            break;
        case 3:
            mesh.roundedBox('plasticBeige', [x - 0.1, top, z - 0.1], [x + 0.1, top + 0.07, z + 0.1], 0.015, 1);
            mesh.orientedBox('plasticBeige', [x, top + 0.085, z], [0.2, 0.03, 0.06], [0, random.range(-0.5, 0.5), 0]);
            break;
        case 4:
            for (let index = 0; index < random.integer(2, 3); index++)
                mesh.orientedBox(
                    random.pick(['fabricDark', 'plasticRed', 'plasticBeige', 'metalPaint'] as const),
                    [x, top + 0.04 + index * 0.08, z],
                    [0.3, 0.08, 0.24],
                    [0, random.range(-0.25, 0.25), 0],
                );
            break;
        case 5:
            mesh.cylinder('terracotta', [x, z], 0.07, [top, top + 0.11], { segments: 7 });
            mesh.sphere('leaf', [x, top + 0.2, z], 0.11, 6);
            break;
        default:
            mesh.box('plasticYellow', [x - 0.04, top, z - 0.04], [x + 0.04, top + 0.03, z + 0.04]);
            sheet(context, [x + 0.3, z], top, random.range(-1.5, 1.5));
    }
};

/** Up to two things left on a desk top between `from` and `to` across it, set down apart from each other. */
const leaveClutter = (context: ChunkContext, [from, to]: number[], hd: number): void => {
    const { random } = context;
    const set: Vec2[] = [];
    for (let item = 0; item < random.integer(0, 2); item++) {
        if (to <= from) continue;
        const at: Vec2 = [random.range(from, to), random.range(-hd + 0.14, hd - 0.14)];
        // Two things set down side by side, not one inside the other.
        if (set.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < 0.4)) continue;
        set.push(at);
        deskClutter(context, at, 0.755);
    }
};

/** A laminate desk with a drawer pedestal at its right, its user's side at +z. */
export const addDesk = (context: ChunkContext, placement: PropPlacement, width = 1.5, depth = 0.75): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd] = [width / 2, depth / 2];
        // The drawers stand at the right or, now and then, the left; one is sometimes left pulled out.
        const side = random.chance(0.8) ? 1 : -1;
        const open = random.chance(0.3) ? random.integer(0, 2) : -1;
        mesh.roundedBox('laminate', [-hw, 0.72, -hd], [hw, 0.755, hd], 0.012, 1);
        mesh.box('rubber', [-hw + 0.01, 0.705, -hd + 0.01], [hw - 0.01, 0.72, hd - 0.01], ['top']);
        for (const x of [-hw + 0.02, hw - 0.05]) {
            mesh.box('metalDark', [x, 0.04, -hd + 0.05], [x + 0.03, 0.705, hd - 0.05], ['bottom', 'top']);
            mesh.roundedBox('metalDark', [x - 0.01, 0, -hd + 0.03], [x + 0.04, 0.04, hd - 0.03], 0.012, 1);
        }
        mesh.box('laminate', [-hw + 0.05, 0.3, -hd + 0.03], [hw - 0.05, 0.705, -hd + 0.05], ['top']);

        const pedestal = (side > 0 ? [hw - 0.48, hw - 0.06] : [-hw + 0.06, -hw + 0.48]) as readonly [number, number];
        mesh.box('metalPaint', [pedestal[0], 0.06, -hd + 0.06], [pedestal[1], 0.705, hd - 0.08], ['top']);
        for (const { drawer, out } of [
            [0.08, 0.36],
            [0.38, 0.53],
            [0.55, 0.69],
        ].map((drawer, index) => ({ drawer, out: index === open ? random.range(0.18, 0.34) : 0 }))) {
            const [bottom, top] = drawer;
            mesh.roundedBox(
                'metalPaint',
                [pedestal[0] + 0.01, bottom, hd - 0.085 + out],
                [pedestal[1] - 0.01, top, hd - 0.06 + out],
                0.006,
                1,
            );
            const middle = (pedestal[0] + pedestal[1]) / 2;
            mesh.box(
                'chrome',
                [middle - 0.07, top - 0.045, hd - 0.06 + out],
                [middle + 0.07, top - 0.03, hd - 0.04 + out],
            );
            if (out > 0) {
                // The drawer's floor and sides run out to the back of its front.
                const front = hd - 0.085 + out;
                mesh.box(
                    'metalDark',
                    [pedestal[0] + 0.03, bottom + 0.02, hd - 0.06],
                    [pedestal[1] - 0.03, bottom + 0.04, front],
                );
                for (const x of [pedestal[0] + 0.03, pedestal[1] - 0.04])
                    mesh.box('metalDark', [x, bottom + 0.04, hd - 0.06], [x + 0.01, top - 0.04, front]);
                sheet(context, [middle, hd - 0.06 + out / 2], bottom + 0.04, random.range(-0.3, 0.3));
            }
        }
        // Whatever the last person left on the top, off to the side of where a screen would stand.
        const clutterX = side > 0 ? [-hw + 0.14, -0.4] : [0.55, hw - 0.14];
        leaveClutter(context, clutterX, hd);
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });

/** A fabric task chair on a five-star base with casters, facing +z. */
export const addOfficeChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const cover = random.pick(['fabricDark', 'fabricDark', 'fabric', 'plasticRed'] as const);
        mesh.roundedBox(cover, [-0.24, 0.43, -0.23], [0.24, 0.52, 0.25], 0.035);
        mesh.box('metalDark', [-0.16, 0.4, -0.16], [0.16, 0.43, 0.16], ['top']);
        mesh.orientedBox(cover, [0, 0.8, -0.29], [0.42, 0.42, 0.07], [-0.12, 0, 0], 0.03);
        mesh.orientedBox('metalDark', [0, 0.56, -0.27], [0.06, 0.26, 0.025], [-0.25, 0, 0]);
        // Some have lost their arms to somebody who needed them more; some have a different cover.
        const arms = random.chance(0.7);
        for (const side of arms ? [-1, 1] : []) {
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
        const { mesh, random } = context;
        const top = 0.755;
        // Now and then the machine has gone and only its keyboard is left; sometimes notes are stuck on its frame.
        const gone = random.chance(0.1);
        if (!gone) {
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
            for (let note = 0; note < random.integer(0, 3); note++)
                mesh.orientedBox(
                    random.pick(['plasticYellow', 'plasticWhite', 'plasticRed'] as const),
                    [random.range(-0.17, 0.17), top + random.range(0.12, 0.34), 0.108],
                    [0.05, 0.05, 0.003],
                    [0, 0, random.range(-0.3, 0.3)],
                );
        }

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
        addCrtMonitor(
            context,
            {
                position: [random.range(0.05, 0.25), -half + random.range(0.35, 0.45)],
                turns: 0,
                pose: turned(random, 0.18),
            },
            random.chance(0.06),
        );
        // The chair is wherever its last sitter shoved it, turned a little or a lot.
        if (random.chance(0.85))
            addOfficeChair(context, {
                position: [random.range(-0.3, 0.5), random.range(-0.15, 0.5)],
                turns: 2,
                pose: turned(random, random.chance(0.3) ? 1.4 : 0.35),
            });
    });

/** A steel filing cabinet of two to four drawers facing +z, now and then one pulled out and left. */
export const addFilingCabinet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const drawers = random.integer(2, 4);
        const height = 0.02 + drawers * 0.315;
        const body = random.chance(0.8) ? 'metalPaint' : 'metalDark';
        // A drawer is left out only where the floor it sweeps is free.
        const sweep = mesh.toChunkRect({ x0: -0.23, z0: 0.3, x1: 0.23, z1: 0.75 });
        const open = random.chance(0.3) && context.placement.claim(sweep) ? random.integer(0, drawers - 1) : -1;
        mesh.box(body, [-0.23, 0.04, -0.3], [0.23, height, 0.29], ['bottom']);
        mesh.box('metalDark', [-0.22, 0, -0.29], [0.22, 0.04, 0.28], ['bottom']);
        mesh.roundedBox(body, [-0.235, height - 0.01, -0.305], [0.235, height + 0.01, 0.3], 0.008, 1);
        let reach = 0.33;
        for (let drawer = 0; drawer < drawers; drawer++) {
            const y = 0.06 + drawer * 0.315;
            const out = drawer === open ? random.range(0.2, 0.4) : 0;
            if (out > 0) {
                reach += out;
                mesh.box('metalDark', [-0.2, y + 0.02, 0.28], [0.2, y + 0.04, 0.28 + out]);
                for (const x of [-0.2, 0.19])
                    mesh.box('metalDark', [x, y + 0.04, 0.28], [x + 0.01, y + 0.22, 0.28 + out]);
                mesh.orientedBox('plasticBeige', [0, y + 0.2, 0.3 + out / 2], [0.015, 0.2, out - 0.04], [0.25, 0, 0]);
                mesh.orientedBox(
                    'plasticWhite',
                    [0.05, y + 0.2, 0.3 + out / 2],
                    [0.015, 0.2, out - 0.06],
                    [-0.2, 0, 0],
                );
            }
            mesh.roundedBox(body, [-0.22, y, 0.28 + out], [0.22, y + 0.3, 0.305 + out], 0.008, 1);
            mesh.box('chrome', [-0.08, y + 0.2, 0.305 + out], [0.08, y + 0.215, 0.33 + out]);
            for (const x of [-0.08, 0.065])
                mesh.box('chrome', [x, y + 0.19, 0.305 + out], [x + 0.015, y + 0.215, 0.33 + out]);
            mesh.box('chrome', [-0.05, y + 0.235, 0.305 + out], [0.05, y + 0.275, 0.31 + out]);
            if (random.chance(0.8))
                mesh.box('plasticWhite', [-0.042, y + 0.242, 0.306 + out], [0.042, y + 0.268, 0.311 + out], ['n']);
        }
        if (random.chance(0.3))
            sheet(context, [random.range(-0.1, 0.1), random.range(-0.1, 0.1)], height + 0.01, random.range(-1, 1));
        context.addBoxCollider({ x0: -0.23, z0: -0.3, x1: 0.23, z1: reach });
    });

/** A bottled water cooler with taps and a drip tray at +z. */
export const addWaterCooler = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox('plasticBeige', [-0.16, 0, -0.16], [0.16, 1.0, 0.16], 0.03);
        // A stack of paper cups beside it, or a spill of them on the floor.
        if (random.chance(0.5)) {
            const cups = random.integer(2, 5);
            mesh.cylinder('plasticWhite', [0.24, 0.1], 0.035, [0.8, 0.8 + cups * 0.025], { segments: 6 });
        }
        mesh.box('metalDark', [-0.1, 0.68, 0.155], [0.1, 0.9, 0.162], ['n']);
        for (const [x, tap] of [
            [-0.05, 'plasticRed'],
            [0.05, 'plasticWhite'],
        ] as const)
            mesh.roundedBox(tap, [x - 0.02, 0.78, 0.15], [x + 0.02, 0.83, 0.2], 0.008, 1);
        mesh.roundedBox('metalDark', [-0.09, 0.66, 0.14], [0.09, 0.68, 0.22], 0.006, 1);
        mesh.cylinder('plasticWhite', [0, 0], 0.1, [1.0, 1.02], { segments: 16 });
        // Most still have their bottle; some stand empty, some have only a spare one at their foot.
        const state = random.weighted({ full: 5, none: 2, spare: 1 });
        if (state === 'spare') {
            mesh.cylinder('bottle', [0, 0.3], 0.11, [0, 0.38], { segments: 10 });
            context.addCircleCollider([0, 0.3], 0.11);
        }
        if (state === 'full')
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
        const { mesh, random } = context;
        const half = length / 2;
        mesh.roundedBox('laminate', [-half, 0.715, -0.7], [half, 0.76, 0.7], 0.02);
        for (const x of [-half + 0.6, half - 0.6]) {
            mesh.box('metalDark', [x - 0.2, 0.06, -0.25], [x + 0.2, 0.715, 0.25], ['bottom', 'top']);
            mesh.roundedBox('metalDark', [x - 0.28, 0, -0.45], [x + 0.28, 0.06, 0.45], 0.02, 1);
        }
        mesh.box('metalDark', [-half + 0.6, 0.4, -0.04], [half - 0.6, 0.46, 0.04]);
        context.addBoxCollider({ x0: -half, z0: -0.7, x1: half, z1: 0.7 });
        // Papers and a cup or two where people sat; the chairs are pushed back, turned, or have been taken away.
        for (let item = 0; item < random.integer(0, 4); item++) {
            const at: Vec2 = [random.range(-half + 0.5, half - 0.5), random.range(-0.45, 0.45)];
            if (random.chance(0.6)) sheet(context, at, 0.76, random.range(-1.5, 1.5));
            else mesh.cylinder('plasticWhite', at, 0.04, [0.76, 0.85], { segments: 8 });
        }
        const seats = Math.floor(length / 0.9);
        for (let seat = 0; seat < seats; seat++) {
            const x = -half + 0.45 + seat * ((length - 0.9) / Math.max(1, seats - 1));
            for (const side of [-1, 1]) {
                if (!random.chance(0.85)) continue;

                const away = random.chance(0.12);
                addOfficeChair(context, {
                    position: [x + random.range(-0.06, 0.06), side * random.range(1.0, 1.15)],
                    turns: side < 0 ? 0 : 2,
                    pose: { yaw: away ? random.range(1.2, 2.2) : random.range(-0.45, 0.45) },
                });
            }
        }
    });

/** A small stack of lidded archive boxes with hand holes, each set down a little off the one below. */
export const addBoxStack = (context: ChunkContext, placement: PropPlacement, loose = true): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const levels = random.integer(1, 4);
        for (let level = 0; level < levels; level++) {
            const top = level === levels - 1;
            const pose: PropPose = {
                yaw: random.range(-0.1, 0.1) * (top && random.chance(0.4) ? 3 : 1),
                ...(top && random.chance(0.2) ? { roll: random.range(-0.08, 0.08) } : {}),
            };
            const lid = random.chance(0.12) ? random.range(0.05, 0.12) : 0;
            context.withFrame({ position: [random.range(-0.05, 0.05), 0], turns: 0, pose }, () => {
                const y = level * 0.31;
                mesh.box('cardboard', [-0.24, y, -0.19], [0.24, y + 0.26, 0.19], level ? [] : ['bottom']);
                mesh.roundedBox('cardboard', [-0.25, y + 0.22 + lid, -0.2], [0.25, y + 0.31 + lid, 0.2], 0.008, 1);
                for (const x of [-0.25, 0.25])
                    mesh.box('rubber', [x - 0.002, y + 0.15, -0.05], [x + 0.002, y + 0.19, 0.05], ['top', 'bottom']);
                if (random.chance(0.8))
                    mesh.box('plasticWhite', [-0.12, y + 0.1, 0.19], [0.06, y + 0.18, 0.192], ['n']);
            });
        }
        // One that has slid off and lies on the floor beside the rest.
        if (loose && levels > 1 && random.chance(0.2)) {
            const side = random.chance(0.5) ? 1 : -1;
            const yaw = random.range(0.3, 1.2) * side;
            mesh.orientedBox('cardboard', [side * 0.46, 0.13, 0.12], [0.48, 0.26, 0.38], [0, yaw, 0], 0.008);
            context.addBoxCollider({ x0: side * 0.46 - 0.25, z0: -0.05, x1: side * 0.46 + 0.25, z1: 0.3 });
        }
        context.addBoxCollider({ x0: -0.3, z0: -0.22, x1: 0.3, z1: 0.22 });
    });

/** A wire waste bin with a few crumpled sheets in it, or tipped on its side and spilling them. */
export const addWasteBin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.cylinder(random.pick(['metalDark', 'plasticBeige', 'metalPaint'] as const), [0, 0], 0.15, [0.01, 0.32], {
            segments: 10,
        });
        mesh.torus('metalDark', [0, 0.32, 0], 0.15, 0.008, { axis: 'y' });
        for (let wad = 0; wad < random.integer(0, 3); wad++)
            mesh.sphere('plasticWhite', [random.range(-0.08, 0.08), 0.33, random.range(-0.08, 0.08)], 0.06, 5);
        for (let wad = 0; wad < random.integer(0, 4); wad++)
            mesh.sphere('plasticWhite', [random.range(-0.35, 0.35), 0.04, random.range(0.15, 0.4)], 0.05, 5);
        context.addCircleCollider([0, 0], 0.16);
    });

/** Sheets of paper strewn across the floor where a cabinet was emptied or a window was open, with no furniture at all. */
export const addPaperSpill = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        for (let index = 0; index < random.integer(4, 8); index++)
            sheet(
                context,
                [random.range(-0.45, 0.45), random.range(-0.45, 0.45)],
                index * 0.0015,
                random.range(-Math.PI, Math.PI),
            );
    });
