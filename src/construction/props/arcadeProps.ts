import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { stud, thinRing } from '../elements/fixings';
import { addGlow } from '../elements/lighting';
import { neonColors } from './cityProps';

/** Ten pins in a triangle at the far end of a lane `length` long, a few knocked down, each with its red neck stripes. */
const drawPins = (context: ChunkContext, length: number): void => {
    const { mesh, random } = context;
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
            for (const [radius, heights] of [
                [0.0365, [0.28, 0.3]],
                [0.032, [0.46, 0.48]],
                [0.0295, [0.49, 0.505]],
            ] as [number, Vec2][])
                mesh.cylinder('signalRed', [x, z], radius, heights, { segments: 8, capped: false });
        }
};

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
        drawPins(context, length);
        mesh.box('metalPaint', [-half - 0.1, 0.3, length + 0.1], [half + 0.1, 0.6, length + 0.5]);
        addGlow(
            context,
            random.pick(neonColors),
            { behavior: { kind: 'buzz' }, lightPosition: [0, 1.1, length - 0.3], candela: 5 },
            (slot) => mesh.box(slot, [-half, 1.0, length + 0.55], [half, 1.5, length + 0.58]),
        );
        mesh.sphere(random.pick(['carOxblood', 'carTeal', 'carBlack'] as const), [0.2, 0.28, 1.4], 0.11, 8);
        detailBowlingLane(context, half, length);
        context.addBoxCollider({ x0: -half - 0.15, z0: 0, x1: half + 0.15, z1: length + 0.6 }, { top: 0.7 });
    });

/** The foul line, lane dots, pin-deck sweep, ball finger holes and the scoring screen's bezel on a bowling lane. */
const detailBowlingLane = (context: ChunkContext, half: number, length: number): void => {
    const { mesh } = context;
    mesh.box('metalDark', [-half, 0.18, 0.55], [half, 0.183, 0.6]);
    for (const x of [-0.3, -0.15, 0, 0.15, 0.3])
        mesh.cylinder('metalDark', [x, 1.6], 0.012, [0.18, 0.183], { segments: 6 });
    mesh.box('chrome', [-half, 0.2, length - 0.62], [half, 0.26, length - 0.6]);
    for (const x of [-half, half])
        mesh.box('metalPaint', [x - 0.015, 0.14, length - 0.7], [x + 0.015, 0.4, length + 0.05]);
    for (const [x, z] of [
        [0.17, 1.37],
        [0.23, 1.37],
        [0.2, 1.34],
    ] as Vec2[])
        stud(mesh, 'darkPaint', [x, 0.28 + Math.sqrt(0.11 ** 2 - (x - 0.2) ** 2 - (z - 1.4) ** 2), z], 0.0192);
    mesh.box('chrome', [-half - 0.1, 0.58, length + 0.1], [half + 0.1, 0.6, length + 0.5]);
    mesh.cylinder('metalDark', [0, length + 0.4], 0.04, [0.6, 1.0], { segments: 6 });
    mesh.box('darkPaint', [-half - 0.04, 0.97, length + 0.52], [half + 0.04, 1.0, length + 0.6]);
    mesh.box('darkPaint', [-half - 0.04, 1.5, length + 0.52], [half + 0.04, 1.53, length + 0.6]);
    for (const x of [-half - 0.04, half]) mesh.box('darkPaint', [x, 1.0, length + 0.52], [x + 0.04, 1.5, length + 0.6]);
    context.withDetail(
        'lane',
        () => {
            for (const x of [-half + 0.08, half - 0.08]) stud(mesh, 'chrome', [x, 0.172, length - 0.65], 0.0192);
            for (let screw = 0; screw < 6; screw++)
                stud(mesh, 'chrome', [-half + 0.15 + screw * 0.16, 0.59, length + 0.3], 0.016);
        },
        true,
    );
};

/** The bezel round a pachinko board, its ball tray with balls, the dial with its grip, a coin slot, a side vent and feet. */
const detailPachinko = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const x of [-0.25, 0.22]) mesh.box('chrome', [x, 0.46, 0.265], [x + 0.03, 1.42, 0.285]);
    mesh.box('chrome', [-0.25, 1.38, 0.265], [0.25, 1.42, 0.285]);
    mesh.box('chrome', [-0.25, 0.46, 0.265], [0.25, 0.5, 0.285]);
    mesh.box('brass', [-0.2, 1.3, 0.275], [0.2, 1.33, 0.282]);
    mesh.box('chrome', [-0.24, 0.3, 0.2], [0.24, 0.32, 0.34]);
    mesh.box('chrome', [-0.24, 0.32, 0.33], [0.24, 0.38, 0.34]);
    for (let ball = 0; ball < 5; ball++)
        stud(mesh, 'chrome', [-0.16 + ball * 0.08, 0.345, 0.28 + (ball % 2) * 0.03], 0.03);
    mesh.box('metalDark', [0.17, 0.2, 0.34], [0.19, 0.27, 0.36]);
    mesh.box('metalDark', [-0.2, 0.15, 0.255], [-0.12, 0.2, 0.27]);
    mesh.box('brass', [-0.17, 0.165, 0.27], [-0.15, 0.19, 0.272]);
    for (const side of [-1, 1])
        for (let slat = 0; slat < 3; slat++)
            mesh.box(
                'metalDark',
                [side * 0.27 - 0.003, 0.15 + slat * 0.08, -0.15],
                [side * 0.27 + 0.003, 0.17 + slat * 0.08, 0.1],
            );
    for (const [x, z] of [
        [-0.23, -0.24],
        [0.23, -0.24],
        [-0.23, 0.22],
        [0.23, 0.22],
    ] as Vec2[])
        stud(mesh, 'rubber', [x, -0.01, z], 0.05);
    mesh.cylinder('metalDark', [0, -0.02], 0.12, [1.5, 1.56], { topRadius: 0.1, segments: 8 });
    context.withDetail(
        'pachinko',
        () => {
            const { random } = context;
            for (let row = 0; row < 6; row++)
                for (let column = 0; column < 5; column++) {
                    if (random.chance(0.2)) continue;

                    stud(mesh, 'brass', [-0.16 + column * 0.08 + (row % 2) * 0.04, 0.58 + row * 0.13, 0.279], 0.012);
                }
            for (const x of [-0.2, 0.2]) stud(mesh, 'chrome', [x, 1.38, 0.29], 0.0128);
        },
        true,
    );
};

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
        detailPachinko(context);
        context.addBoxCollider({ x0: -0.3, z0: -0.3, x1: 0.3, z1: 0.3 });
    });

/** A karaoke booth's door handles, speakers, ceiling vent, songbook and microphone, and the studs of its banquette. */
const detailKaraokeBooth = (context: ChunkContext, hw: number, hd: number): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) {
        mesh.tube('chrome', [side * 0.38, 1.0, hd + 0.03], [side * 0.38, 1.7, hd + 0.03], 0.012, 5);
        for (const y of [1.05, 1.65])
            mesh.box('chrome', [side * 0.38 - 0.015, y, hd], [side * 0.38 + 0.015, y + 0.02, hd + 0.03]);
        mesh.box('metalDark', [side * 0.3 - 0.02, 0.08, hd - 0.05], [side * 0.3 + 0.02, 2.3, hd + 0.01]);
        mesh.roundedBox(
            'darkPaint',
            [side * (hw - 0.3) - 0.14, 2.38, -hd + 0.1],
            [side * (hw - 0.3) + 0.14, 2.62, -hd + 0.34],
            0.02,
            1,
        );
        mesh.cylinder('metalDark', [side * (hw - 0.3), -hd + 0.34], 0.07, [2.45, 2.47], { segments: 8 });
    }
    mesh.box('chrome', [-0.45, 2.38, -0.1], [0.45, 2.4, 0.1]);
    for (let slat = 0; slat < 6; slat++)
        mesh.box('metalDark', [-0.4 + slat * 0.15, 2.4, -0.1], [-0.37 + slat * 0.15, 2.41, 0.1]);
    mesh.box('metalDark', [-hw, 0.9, hd - 0.04], [hw, 0.94, hd]);
    mesh.box('chrome', [-hw, 0.08, hd], [hw, 0.12, hd + 0.01]);
    mesh.box('fairCream', [-0.2, 0.4, -0.05], [-0.04, 0.412, 0.15]);
    mesh.cylinder('metalDark', [0.25, 0.1], 0.015, [0.4, 0.55], { segments: 6 });
    stud(mesh, 'chrome', [0.25, 0.57, 0.1], 0.048);
    mesh.box('metalDark', [-0.5, 1.15, -hd + 0.06], [0.5, 1.2, -hd + 0.09]);
    mesh.box('metalDark', [-0.5, 1.8, -hd + 0.06], [0.5, 1.85, -hd + 0.09]);
    mesh.box('metalDark', [-0.55, 1.15, -hd + 0.06], [-0.5, 1.85, -hd + 0.09]);
    mesh.box('metalDark', [0.5, 1.15, -hd + 0.06], [0.55, 1.85, -hd + 0.09]);
    context.withDetail(
        'karaoke',
        () => {
            for (let button = 0; button < 8; button++)
                stud(mesh, 'brass', [-hw + 0.3 + button * 0.25, 0.75, -hd + 0.215], 0.0224);
            for (let button = 0; button < 8; button++)
                stud(mesh, 'brass', [-hw + 0.3 + button * 0.25, 0.3, -hd + 0.605], 0.0224);
        },
        true,
    );
};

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
        detailKaraokeBooth(context, hw, hd);
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });

/** A photo booth's header board, camera, coin box, curtain rings, stool and side seams. */
const detailPhotoBooth = (context: ChunkContext, paint: MaterialKey): void => {
    const { mesh } = context;
    mesh.box('plasticWhite', [-0.42, 2.4, -0.44], [0.42, 2.46, 0.45]);
    mesh.box('plasticYellow', [-0.4, 2.42, 0.45], [0.4, 2.62, 0.48]);
    mesh.box('darkPaint', [-0.36, 2.45, 0.48], [0.36, 2.59, 0.485]);
    mesh.box('darkPaint', [-0.48, 1.35, 0.45], [-0.3, 1.75, 0.47]);
    mesh.box('plasticWhite', [-0.46, 1.45, 0.47], [-0.32, 1.7, 0.472]);
    mesh.box('chrome', [0.31, 1.0, 0.45], [0.49, 1.3, 0.47]);
    mesh.box('darkPaint', [0.36, 1.18, 0.47], [0.44, 1.2, 0.475]);
    mesh.cylinder('plasticRed', [0.4, 0.475], 0.02, [1.08, 1.09], { segments: 8 });
    mesh.box('metalDark', [0.38, 1.1, 0.47], [0.42, 1.15, 0.472]);
    mesh.box('darkPaint', [-0.16, 1.55, -0.44], [0.16, 1.9, -0.425]);
    mesh.cylinder('glass', [0, -0.42], 0.035, [1.7, 1.705], { segments: 8 });
    mesh.box('metalDark', [-0.14, 1.0, -0.44], [0.14, 1.04, -0.43]);
    mesh.cylinder('metalDark', [0, -0.15], 0.01, [0.42, 0.5], { segments: 5 });
    mesh.cylinder('plasticRed', [0, -0.15], 0.14, [0.5, 0.54], { segments: 10 });
    for (const y of [0.4, 1.2, 2.0]) mesh.box('metalDark', [-0.5, y, -0.5], [-0.48, y + 0.02, 0.45]);
    context.withDetail(
        'photobooth',
        () => {
            for (let ring = 0; ring < 5; ring++) stud(mesh, 'brass', [-0.4 + ring * 0.2, 2.05, 0.455], 0.04);
            for (const [x, y] of [
                [-0.38, 2.5],
                [0.38, 2.5],
                [-0.46, 1.4],
                [-0.46, 1.7],
            ] as Vec2[])
                stud(mesh, 'chrome', [x, y, 0.49], 0.016);
        },
        true,
    );
};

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
        detailPhotoBooth(context, paint);
        context.addBoxCollider({ x0: -0.5, z0: -0.5, x1: 0.5, z1: 0.5 });
    });

/** A prize counter's glass frame and sliding door, lock, price tags, shelf brackets, kick plate and light bar. */
const detailPrizeCase = (context: ChunkContext, half: number): void => {
    const { mesh } = context;
    mesh.box('chrome', [-half, 0.04, 0.35], [half, 0.12, 0.37]);
    for (const x of [-half + 0.04, half - 0.04]) mesh.box('chrome', [x - 0.02, 0.9, -0.3], [x + 0.02, 1.2, 0.3]);
    for (const z of [-0.3, 0.3]) {
        mesh.box('chrome', [-half + 0.04, 0.9, z - 0.01], [half - 0.04, 0.93, z + 0.01]);
        mesh.box('chrome', [-half + 0.04, 1.17, z - 0.01], [half - 0.04, 1.2, z + 0.01]);
    }
    mesh.box('chrome', [0.1 - 0.02, 0.93, 0.29], [0.1 + 0.02, 1.17, 0.31]);
    mesh.box('brass', [0.04, 1.0, 0.31], [0.08, 1.06, 0.325]);
    mesh.box('darkPaint', [-half, 0, 0.35], [half, 0.12, 0.37]);
    mesh.box('metalDark', [-half + 0.1, 0.3, 0.35], [-half + 0.5, 0.7, 0.36]);
    mesh.box('metalDark', [-half, 0.88, -0.36], [half, 0.9, 0.36]);
    for (const y of [1.4, 1.9, 2.4])
        for (const x of [-half + 0.1, half - 0.1])
            mesh.box('metalDark', [x - 0.015, y - 0.2, -0.5], [x + 0.015, y, -0.45]);
    mesh.box('plasticWhite', [-half, 2.7, -0.56], [half, 2.78, -0.49]);
    mesh.box('darkPaint', [-half - 0.02, 2.78, -0.58], [half + 0.02, 2.82, -0.47]);
    context.withDetail(
        'prizecase',
        () => {
            const { random } = context;
            for (let tag = 0; tag < Math.floor(half * 4); tag++)
                mesh.orientedBox(
                    'fairCream',
                    [-half + 0.3 + tag * 0.4, 0.93, random.range(0.05, 0.2)],
                    [0.08, 0.004, 0.05],
                    [0, random.range(-0.2, 0.2), 0],
                );
            for (const x of [-half + 0.04, half - 0.04])
                for (const y of [0.92, 1.18]) stud(mesh, 'brass', [x, y, 0.33], 0.016);
        },
        true,
    );
};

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
        detailPrizeCase(context, half);
        context.addBoxCollider({ x0: -half, z0: -0.55, x1: half, z1: 0.35 });
    });

/** A claw machine's gantry rails, control panel with joystick and button, coin door, prize chute, feet and marquee frame. */
const detailClawMachine = (context: ChunkContext, shell: MaterialKey): void => {
    const { mesh } = context;
    mesh.box('metalDark', [-0.4, 0.6, 0.4], [0.4, 0.8, 0.5]);
    mesh.box('chrome', [-0.4, 0.78, 0.4], [0.4, 0.8, 0.5]);
    mesh.cylinder('metalDark', [-0.2, 0.46], 0.012, [0.8, 0.9], { segments: 6 });
    mesh.sphere('signalRed', [-0.2, 0.93, 0.46], 0.032, 8);
    mesh.cylinder('plasticYellow', [0.2, 0.46], 0.04, [0.8, 0.83], { segments: 10 });
    thinRing(mesh, 'chrome', [0.2, 0.83, 0.46], 0.042, 'y');
    mesh.box('chrome', [-0.1, 0.62, 0.5], [0.1, 0.74, 0.505]);
    mesh.box('darkPaint', [-0.07, 0.66, 0.505], [0.07, 0.7, 0.51]);
    mesh.box('metalDark', [-0.2, 0.12, 0.45], [0.2, 0.42, 0.455]);
    mesh.box('darkPaint', [-0.15, 0.15, 0.455], [0.15, 0.35, 0.47]);
    mesh.box('chrome', [-0.15, 0.35, 0.455], [0.15, 0.37, 0.48]);
    mesh.box('metalDark', [-0.38, 0.5, 0.45], [-0.3, 0.58, 0.46]);
    mesh.box('brass', [0.28, 0.4, 0.45], [0.32, 0.5, 0.46]);
    mesh.box('chrome', [-0.4, 1.9, -0.44], [0.4, 1.93, -0.4]);
    mesh.box('chrome', [-0.4, 1.9, 0.4], [0.4, 1.93, 0.44]);
    for (const x of [-0.38, 0.38]) mesh.box('chrome', [x - 0.015, 1.88, -0.44], [x + 0.015, 1.91, 0.44]);
    mesh.box('metalDark', [-0.44, 0.8, 0.44], [0.44, 0.84, 0.455]);
    mesh.box('plasticWhite', [-0.4, 1.7, 0.45], [0.4, 1.86, 0.452]);
    mesh.box(shell, [-0.46, 2.1, -0.46], [0.46, 2.14, 0.46]);
    for (const [x, z] of [
        [-0.4, -0.4],
        [0.4, -0.4],
        [-0.4, 0.4],
        [0.4, 0.4],
    ] as Vec2[])
        mesh.cylinder('rubber', [x, z], 0.035, [-0.01, 0.02], { segments: 6 });
    mesh.box('metalDark', [-0.45, 0, -0.45], [0.45, 0.04, 0.45]);
    context.withDetail(
        'claw',
        () => {
            const { random } = context;
            for (const x of [-0.38, 0.38]) stud(mesh, 'chrome', [x, 1.915, 0.43], 0.016);
            for (const x of [-0.3, -0.1, 0.1, 0.3]) stud(mesh, 'chrome', [x, 0.78, 0.455], 0.0128);
            for (let bolt = 0; bolt < 4; bolt++) stud(mesh, 'brass', [-0.14 + bolt * 0.09, 0.2, 0.47], 0.0096);
            for (let toy = 0; toy < 4; toy++)
                mesh.sphere(
                    random.pick(['plasticRed', 'toyYellow', 'toyTeal', 'plasticWhite'] as const),
                    [random.range(-0.3, 0.3), 0.86 + random.range(0, 0.1), random.range(-0.3, 0.3)],
                    0.07,
                    5,
                );
        },
        true,
    );
};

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
        detailClawMachine(context, shell);
        context.addBoxCollider({ x0: -0.47, z0: -0.47, x1: 0.47, z1: 0.47 });
    });

/** An air hockey table's centre line and circle, goal mouths, blower housing, leg braces, feet and score counters. */
const detailAirHockey = (context: ChunkContext): void => {
    const { mesh } = context;
    mesh.box('plasticWhite', [-0.01, 0.885, -0.45], [0.01, 0.887, 0.45]);
    thinRing(mesh, 'plasticWhite', [0, 0.887, 0], 0.14, 'y');
    for (const x of [-1.05, 1.05]) mesh.torus('plasticWhite', [x, 0.887, 0], 0.2, 0.004, { axis: 'y', arc: Math.PI });
    for (const x of [-1.15, 1.1]) mesh.box('darkPaint', [x, 0.88, -0.17], [x + 0.05, 0.96, 0.17]);
    mesh.box('metalDark', [-1.1, 0.5, -0.5], [1.1, 0.8, 0.5]);
    mesh.box('chrome', [-1.17, 0.96, -0.57], [1.17, 0.975, 0.57]);
    for (const z of [-0.45, 0.45]) mesh.tube('metalDark', [-1.0, 0.25, z], [1.0, 0.25, z], 0.015, 5);
    for (const x of [-1.0, 1.0]) mesh.tube('metalDark', [x, 0.25, -0.45], [x, 0.25, 0.45], 0.015, 5);
    for (const [x, z] of [
        [-1.0, -0.45],
        [1.0, -0.45],
        [-1.0, 0.45],
        [1.0, 0.45],
    ] as Vec2[])
        mesh.cylinder('rubber', [x, z], 0.05, [-0.01, 0.03], { segments: 8 });
    for (const x of [-0.25, 0.25]) mesh.box('darkPaint', [x - 0.12, 0.96, -0.58], [x + 0.12, 1.08, -0.5]);
    for (const x of [-0.25, 0.25]) mesh.box('signalRed', [x - 0.08, 0.99, -0.505], [x + 0.08, 1.05, -0.5]);
    for (const x of [-0.8, 0.8]) mesh.cylinder('plasticWhite', [x, 0], 0.016, [0.93, 0.96], { segments: 6 });
    context.withDetail(
        'hockey',
        () => {
            for (let column = 0; column < 8; column++)
                for (let row = 0; row < 3; row++)
                    mesh.box(
                        'darkPaint',
                        [-1.0 + column * 0.28, 0.887, -0.3 + row * 0.3],
                        [-0.994 + column * 0.28, 0.889, -0.294 + row * 0.3],
                    );
        },
        true,
    );
};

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
        detailAirHockey(context);
        context.addBoxCollider({ x0: -1.2, z0: -0.6, x1: 1.2, z1: 0.6 }, { top: 0.96 });
    });

/** A dance machine's panel frames, rail bolts, screen bezel, speakers, button panel and corner caps. */
const detailDanceMachine = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const [x, z] of [
        [0, -0.5],
        [0, 0.5],
        [-0.5, 0],
        [0.5, 0],
    ] as Vec2[]) {
        for (const side of [-1, 1]) {
            mesh.box('chrome', [x + side * 0.22 - 0.015, 0.12, z - 0.22], [x + side * 0.22 + 0.015, 0.14, z + 0.22]);
            mesh.box('chrome', [x - 0.22, 0.12, z + side * 0.22 - 0.015], [x + 0.22, 0.14, z + side * 0.22 + 0.015]);
        }
        mesh.box('plasticWhite', [x - 0.04, 0.1255, z - 0.1], [x + 0.04, 0.1262, z + 0.1]);
    }
    mesh.box('metalPaint', [-0.9, 0.12, -0.9], [0.9, 0.14, -0.88]);
    mesh.box('metalPaint', [-0.9, 0.12, 0.88], [0.9, 0.14, 0.9]);
    mesh.box('metalPaint', [-0.9, 0.12, -0.88], [-0.88, 0.14, 0.88]);
    mesh.box('metalPaint', [0.88, 0.12, -0.88], [0.9, 0.14, 0.88]);
    for (const x of [-0.85, 0.85]) {
        stud(mesh, 'chrome', [x, 1.1, -0.85], 0.048);
        mesh.cylinder('chrome', [x, -0.85], 0.05, [0.12, 0.14], { segments: 8 });
    }
    mesh.tube('chrome', [-0.85, 0.7, -0.85], [0.85, 0.7, -0.85], 0.015, 5);
    mesh.box('metalDark', [-0.46, 1.15, -0.9], [0.46, 1.2, -0.87]);
    mesh.box('metalDark', [-0.46, 1.9, -0.9], [0.46, 1.95, -0.87]);
    for (const x of [-0.46, 0.42]) mesh.box('metalDark', [x, 1.15, -0.9], [x + 0.04, 1.95, -0.87]);
    for (const x of [-0.38, 0.38]) {
        mesh.roundedBox('darkPaint', [x - 0.1, 0.3, -0.9], [x + 0.1, 1.0, -0.78], 0.02, 1);
        for (const y of [0.5, 0.8])
            mesh.cylinder('metalDark', [x, -0.78], 0.07, [y - 0.07, y + 0.07], { segments: 8, capped: false });
    }
    mesh.box('metalDark', [-0.2, 1.0, -0.9], [0.2, 1.12, -0.8]);
    for (const [x, color] of [
        [-0.12, 'signalRed'],
        [-0.04, 'plasticYellow'],
        [0.04, 'paintGreen'],
        [0.12, 'paintBlue'],
    ] as const)
        mesh.cylinder(color, [x, -0.82], 0.025, [1.12, 1.135], { segments: 8 });
    mesh.box('brass', [-0.3, 1.97, -1.0], [0.3, 2.0, -0.9]);
    mesh.cylinder('rubber', [0, -1.1], 0.06, [1.1, 1.12], { segments: 8 });
};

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
        detailDanceMachine(context);
        context.addBoxCollider({ x0: -1.0, z0: -1.1, x1: 1.0, z1: 1.0 }, { top: 1.2 });
    });

/** A food court table's edge band, pedestal collar, foot ring, stool footrests and rubber feet. */
const detailFoodCourtTable = (context: ChunkContext, top: MaterialKey): void => {
    const { mesh } = context;
    thinRing(mesh, 'chrome', [0, 0.76, 0], 0.5, 'y');
    mesh.cylinder('chrome', [0, 0], 0.09, [0.68, 0.74], { segments: 10 });
    mesh.cylinder('chrome', [0, 0], 0.08, [0.03, 0.1], { topRadius: 0.06, segments: 10 });
    for (const stool of [0, 1, 2, 3]) {
        const angle = (stool / 4) * Math.PI * 2 + 0.78;
        const [x, z] = [Math.cos(angle) * 0.75, Math.sin(angle) * 0.75];
        thinRing(mesh, 'chrome', [x, 0.2, z], 0.1, 'y');
        mesh.cylinder('metalDark', [x, z], 0.19, [0.39, 0.41], { segments: 10 });
        mesh.cylinder('rubber', [x * 0.4, z * 0.4], 0.03, [0.03, 0.07], { segments: 6 });
    }
    mesh.cylinder(top, [0, 0], 0.46, [0.78, 0.782], { segments: 16 });
};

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
        detailFoodCourtTable(context, top);
        context.addCircleCollider([0, 0], 0.5, { top: 0.8 });
    });

/** A change machine, back to a wall and facing +z: a tall steel kiosk with a note slot, a lit display and a coin tray. */
export const addChangeMachine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['metalPaint', 'plasticRed', 'paintGreen'] as const satisfies readonly MaterialKey[]);
        mesh.box(paint, [-0.32, 0, -0.25], [0.32, 1.85, 0.25]);
        mesh.box('metalDark', [-0.32, 0, -0.25], [0.32, 0.1, 0.27]);
        mesh.box('chrome', [-0.2, 1.3, 0.25], [0.2, 1.36, 0.27]);
        mesh.box('metalDark', [-0.14, 1.325, 0.27], [0.14, 1.34, 0.28]);
        mesh.box('metalDark', [-0.22, 0.5, 0.25], [0.22, 0.72, 0.3]);
        mesh.box('chrome', [-0.16, 0.54, 0.3], [0.16, 0.68, 0.31]);
        mesh.box('plasticWhite', [-0.25, 1.55, 0.25], [0.25, 1.8, 0.26]);
        addGlow(
            context,
            'screenGlow',
            { behavior: { kind: 'buzz' }, lightPosition: [0, 1.7, 0.6], candela: 1.5 },
            (slot) => mesh.box(slot, [-0.18, 1.6, 0.26], [0.18, 1.75, 0.27]),
        );
        context.addBoxCollider({ x0: -0.32, z0: -0.25, x1: 0.32, z1: 0.27 });
    });

/** A medal pusher, facing +z: a glass-hooded deck of gold medals, a shelf that sweeps them to the edge, a lit marquee. */
export const addMedalPusher = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd] = [0.8, 0.65];
        mesh.box('darkPaint', [-hw, 0, -hd], [hw, 0.85, hd]);
        mesh.box('metalDark', [-hw, 0.85, -hd], [hw, 0.9, hd]);
        mesh.box('gold', [-hw + 0.06, 0.9, -hd + 0.1], [hw - 0.06, 0.94, hd - 0.35]);
        for (const x of [-hw, hw]) mesh.box('metalDark', [x - 0.03, 0.9, -hd], [x + 0.03, 1.55, hd - 0.2]);
        mesh.box('glass', [-hw, 0.9, hd - 0.22], [hw, 1.45, hd - 0.2]);
        mesh.box('glass', [-hw, 1.45, -hd], [hw, 1.47, hd - 0.2]);
        mesh.box('darkPaint', [-hw, 1.47, -hd], [hw, 2.0, -hd + 0.12]);
        for (let medal = 0; medal < 40; medal++)
            mesh.cylinder(
                'gold',
                [random.range(-hw + 0.1, hw - 0.1), random.range(-hd + 0.3, hd - 0.4)],
                0.04,
                [0.94, 0.955],
                {
                    segments: 6,
                },
            );
        mesh.box('metalDark', [-0.3, 0.7, hd], [0.3, 0.78, hd + 0.04]);
        addGlow(context, random.pick(neonColors), { behavior: { kind: 'flicker' } }, (slot) =>
            mesh.box(slot, [-hw + 0.1, 1.55, -hd + 0.12], [hw - 0.1, 1.95, -hd + 0.15]),
        );
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd + 0.04 }, { top: 0.9 });
    });

/** A bowling ball rack, facing +z: a low steel frame of two tiers, a ball in most cradles, for shelf and lane alike. */
export const addBallRack = (context: ChunkContext, placement: PropPlacement, length = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('metalDark', [-half, 0, -0.25], [half, 0.12, 0.25]);
        mesh.box('metalPaint', [-half, 0.12, -0.25], [half, 0.18, 0.25]);
        mesh.box('metalPaint', [-half, 0.6, -0.25], [half, 0.66, 0.25]);
        for (const x of [-half, half]) mesh.box('metalDark', [x - 0.03, 0, -0.25], [x + 0.03, 0.95, 0.25]);
        for (const y of [0.18, 0.66])
            for (let cradle = 0; cradle < Math.floor(length / 0.26); cradle++) {
                if (random.chance(0.2)) continue;

                mesh.sphere(
                    random.pick(['carOxblood', 'carTeal', 'carBlack', 'plasticRed', 'signOrange'] as const),
                    [-half + 0.2 + cradle * 0.26, y + 0.11, 0],
                    0.11,
                    8,
                );
            }
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.25, x1: half + 0.03, z1: 0.25 }, { top: 0.95 });
    });

/** A food court tray return, facing +z: a steel trolley of slotted shelves, trays and cups stacked on them. */
export const addTrayReturn = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const [x, z] of [
            [-0.3, -0.25],
            [0.3, -0.25],
            [-0.3, 0.25],
            [0.3, 0.25],
        ])
            mesh.tube('chrome', [x, 0.08, z], [x, 1.6, z], 0.015, 5);
        for (let shelf = 0; shelf < 6; shelf++) {
            const y = 0.2 + shelf * 0.26;
            mesh.box('chrome', [-0.32, y, -0.27], [0.32, y + 0.02, 0.27]);
            if (random.chance(0.7))
                mesh.box(
                    random.pick(['plasticRed', 'plasticYellow', 'plasticWhite', 'laminate'] as const),
                    [-0.27, y + 0.02, -0.2],
                    [0.27, y + 0.05, 0.2],
                );
            if (random.chance(0.4))
                mesh.cylinder(
                    'plasticWhite',
                    [random.range(-0.2, 0.2), random.range(-0.1, 0.1)],
                    0.04,
                    [y + 0.05, y + 0.12],
                    { segments: 6 },
                );
        }
        for (const x of [-0.28, 0.28]) {
            mesh.cylinder('rubber', [x, -0.2], 0.04, [0, 0.08], { segments: 6 });
            mesh.cylinder('rubber', [x, 0.2], 0.04, [0, 0.08], { segments: 6 });
        }
        context.addBoxCollider({ x0: -0.34, z0: -0.29, x1: 0.34, z1: 0.29 });
    });
