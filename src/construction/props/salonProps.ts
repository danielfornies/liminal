import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLeafClump } from '../elements/nature';

/** Dark woods and lacquers a fine piece of furniture is made in. */
const finewoods = ['grandEbony', 'grandEbony', 'woodPanel', 'teak', 'grandOak', 'grandLacquer'] as const;

/** Soft covers for seats and benches. */
const covers = ['velvet', 'grandVelvetGreen', 'grandVelvetBlue', 'damask', 'grandLeather', 'fabricDark'] as const;

/** The finer parts of a grand piano, drawn only where detail allows. */
const drawGrandPianoDetails = (context: ChunkContext, body: MaterialKey, lid: 'off' | 'propped' | 'shut'): void => {
    const { mesh } = context;
    for (const [x, z] of [
        [-0.55, 0.45],
        [0.55, 0.45],
        [0, -1.5],
    ] as Vec2[]) {
        mesh.cylinder('brass', [x, z], 0.065, [0.61, 0.63], { segments: 6 });
        mesh.sphere('brass', [x, 0.03, z], 0.04, 6);
    }
    for (const x of [-0.12, 0.12]) mesh.tube(body, [x, 0.7, 0.55], [x, 0.14, 0.58], 0.015, 5);
    mesh.box(body, [-0.15, 0.12, 0.54], [0.15, 0.16, 0.62]);
    for (const x of [-0.08, 0, 0.08]) mesh.box('brass', [x - 0.025, 0.1, 0.6], [x + 0.025, 0.115, 0.76]);
    mesh.tube('brass', [-0.74, 0.925, 0.76], [0.74, 0.925, 0.76], 0.006, 4);
    mesh.tube('brass', [-0.75, 0.9, -2.1], [-0.75, 0.9, 0.75], 0.006, 4);

    for (let leg = 0; leg < 3; leg++) {
        const angle = (leg / 3) * Math.PI * 2 + 0.6;
        mesh.tube(body, [0.05, 0.4, 1.2], [0.05 + Math.cos(angle) * 0.2, 0.0, 1.2 + Math.sin(angle) * 0.2], 0.014, 4);
    }
    if (lid !== 'shut') {
        mesh.orientedBox(body, [0, 1.05, 0.12], [0.9, 0.34, 0.02], [-0.3, 0, 0], 0.005);
        mesh.box('brass', [-0.45, 0.93, 0.1], [0.45, 0.95, 0.16]);
        mesh.orientedBox('grandIvory', [-0.2, 1.06, 0.14], [0.3, 0.26, 0.002], [-0.3, 0, 0]);
        mesh.orientedBox('grandIvory', [0.15, 1.06, 0.14], [0.3, 0.26, 0.002], [-0.3, 0, 0]);
    }
};

/**
 * A grand piano facing +z at its keyboard end, `length` long along z behind it: a curved case on three turned
 * legs, the lid down, propped on its short stick or off altogether, and a stool before the keys. Some stand
 * open with a score on the desk, some are shut.
 */
export const addGrandPiano = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = wood ?? random.pick(finewoods);
        const lid = random.weighted({ shut: 3, propped: 3, off: 0.8 });
        for (const [x, z] of [
            [-0.55, 0.45],
            [0.55, 0.45],
            [0, -1.5],
        ] as Vec2[])
            mesh.lathe(
                body,
                [x, 0, z],
                [
                    [0, 0],
                    [0.05, 0],
                    [0.05, 0.06],
                    [0.035, 0.2],
                    [0.06, 0.55],
                    [0.07, 0.7],
                    [0, 0.7],
                ],
                8,
            );
        mesh.roundedBox(body, [-0.75, 0.7, -2.1], [0.75, 0.9, 0.75], 0.02, 1);
        // The tail curves away at its right-hand side.
        mesh.orientedBox(body, [0.7, 0.8, -1.7], [0.5, 0.2, 1.1], [0, 0.5, 0], 0.02);
        mesh.box('grandIvory', [-0.6, 0.9, 0.2], [0.6, 0.93, 0.7]);
        for (let key = 0; key < 14; key++)
            mesh.box('grandLeatherBlack', [-0.55 + key * 0.085, 0.93, 0.35], [-0.5 + key * 0.085, 0.95, 0.6]);
        mesh.box(body, [-0.75, 0.9, 0.7], [0.75, 0.95, 0.77]);
        if (lid === 'shut') mesh.orientedBox(body, [0, 0.93, -0.9], [1.5, 0.04, 2.4], [0, 0, 0], 0.01);
        else if (lid === 'propped') {
            mesh.orientedBox(body, [-0.35, 1.18, -1.2], [0.8, 0.03, 2.2], [0, 0, 0.5], 0.01);
            mesh.tube('brass', [0.15, 0.9, -1.4], [0.15, 1.25, -1.4], 0.012);
        } else mesh.box('grandFelt', [-0.7, 0.9, -2.0], [0.7, 0.92, 0.1]);
        // The stool, turned a little as a player left it.
        mesh.cylinder(covers[0], [0.05, 1.2], 0.2, [0.44, 0.52], { segments: 10 });
        mesh.cylinder(body, [0.05, 1.2], 0.03, [0, 0.44], { segments: 6 });
        context.withDetail('grandPianoFittings', () => drawGrandPianoDetails(context, body, lid));
        context.withDetail(
            'grandPianoKeyGaps',
            () => {
                for (let key = 1; key < 14; key++)
                    mesh.box(
                        'grandLeatherBlack',
                        [-0.6 + key * 0.0857 - 0.001, 0.93, 0.2],
                        [-0.6 + key * 0.0857 + 0.001, 0.934, 0.7],
                    );
            },
            true,
        );
        context.addBoxCollider({ x0: -0.8, z0: -2.15, x1: 0.8, z1: 0.8 });
        context.addBoxCollider({ x0: -0.25, z0: 0.95, x1: 0.35, z1: 1.45 });
        context.addSeat([0.05, 0.52, 1.2], { backless: true });
    });

/** The finer parts of a harp, drawn only where detail allows. */
const drawHarpDetails = (context: ChunkContext, frame: 'brass' | 'gold' | 'grandEbony', column: number): void => {
    const { mesh } = context;
    mesh.roundedBox(frame, [-0.32, 0, -0.22], [0.32, 0.04, 0.3], 0.01, 1);
    for (let flute = 0; flute < 6; flute++) {
        const angle = (flute / 6) * Math.PI * 2;
        mesh.tube(
            frame,
            [column + Math.cos(angle) * 0.036, 0.15, Math.sin(angle) * 0.036],
            [column + Math.cos(angle) * 0.036, 1.65, Math.sin(angle) * 0.036],
            0.004,
            3,
        );
    }
    mesh.cylinder(frame, [column, 0], 0.055, [0.1, 0.16], { segments: 8 });
    mesh.orientedBox('gold', [-0.05, 0.75, 0.062], [0.04, 1.5, 0.004], [0, 0, 0.12]);
    for (let pedal = 0; pedal < 7; pedal++)
        mesh.box('brass', [-0.24 + pedal * 0.07 - 0.015, 0.04, 0.28], [-0.24 + pedal * 0.07 + 0.015, 0.06, 0.36]);
    mesh.torus('gold', [column, 1.0, 0], 0.04, 0.008, { axis: 'y' });
};

/**
 * A concert harp standing on its pedestal, facing +z: a fluted column, a bowed neck over its strings and a
 * soundboard swelling to the floor. Gilt, or dark wood with gilt about its crown.
 */
export const addHarp = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(['gold', 'gold', 'grandEbony', 'brass'] as const);
        const column = 0.32;
        mesh.box(frame, [-0.3, 0, -0.2], [0.3, 0.1, 0.28]);
        mesh.tube(frame, [column, 0.1, 0], [column, 1.7, 0], 0.035, 8);
        mesh.lathe(
            frame,
            [column, 1.7, 0],
            [
                [0.05, 0],
                [0.07, 0.03],
                [0.05, 0.08],
                [0, 0.08],
            ],
            8,
        );
        // The soundboard, a tall wedge swelling at the foot and leaning back to the neck.
        mesh.orientedBox(frame, [-0.05, 0.75, 0], [0.22, 1.5, 0.12], [0, 0, 0.12]);
        mesh.torus(frame, [0, 1.62, 0], 0.32, 0.018, { arc: Math.PI * 0.6, turn: 0.2 });
        for (let string = 0; string < 8; string++) {
            const x = -0.3 + string * 0.082;
            mesh.tube('grandIvory', [x, 0.2 + string * 0.02, 0], [x * 0.5 + 0.1, 1.55 - string * 0.01, 0], 0.004, 3);
        }
        context.withDetail('concertHarpFittings', () => drawHarpDetails(context, frame, column));
        context.withDetail(
            'concertHarpPegs',
            () => {
                for (let string = 0; string < 8; string++) {
                    const x = -0.3 + string * 0.082;
                    mesh.sphere('brass', [x * 0.5 + 0.1, 1.56 - string * 0.01, 0.012], 0.01, 4);
                    mesh.sphere('brass', [x, 0.2 + string * 0.02, 0.012], 0.008, 4);
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -0.35, z0: -0.25, x1: 0.4, z1: 0.3 });
    });

/** The finer parts of a console table, drawn only where detail allows. */
const drawConsoleTableDetails = (
    context: ChunkContext,
    half: number,
    frame: 'brass' | 'gold' | 'grandEbony',
    style: 'scrolled' | 'slab' | 'turned',
    height: number,
    adornment: 'bowl' | 'lamp' | 'none' | 'vase',
): void => {
    const { mesh } = context;
    mesh.roundedBox(frame, [-half + 0.1, height - 0.17, 0.19], [half - 0.1, height - 0.05, 0.215], 0.005, 1);
    mesh.sphere('brass', [0, height - 0.11, 0.225], 0.014, 6);
    for (const x of [-half + 0.1, half - 0.1]) mesh.sphere(frame, [x, height - 0.11, 0.222], 0.022, 6);
    mesh.tube('gold', [-half - 0.02, height - 0.002, 0.222], [half + 0.02, height - 0.002, 0.222], 0.006, 4);
    if (style !== 'slab') {
        for (const x of [-half + 0.07, half - 0.07]) mesh.tube(frame, [x, 0.15, -0.15], [x, 0.15, 0.15], 0.008, 4);
        for (const z of [-0.15, 0.15]) mesh.tube(frame, [-half + 0.07, 0.15, z], [half - 0.07, 0.15, z], 0.008, 4);
        for (const x of [-half + 0.07, half - 0.07])
            for (const z of [-0.15, 0.15]) mesh.sphere('brass', [x, 0.015, z], 0.03, 6);
    } else
        for (const x of [-half + 0.06, half - 0.06])
            mesh.torus('gold', [x, height - 0.2, 0.185], 0.04, 0.007, { axis: 'z' });
    if (adornment === 'lamp') {
        mesh.torus('gold', [-half + 0.3, height + 0.5, 0], 0.09, 0.003, { axis: 'y' });
        mesh.torus('gold', [-half + 0.3, height + 0.28, 0], 0.13, 0.003, { axis: 'y' });
    } else if (adornment === 'vase') mesh.torus('gold', [half - 0.3, height + 0.3, 0], 0.07, 0.006, { axis: 'y' });
};

/** What stands on a console table: a copper bowl, a lamp on a gilt foot or a porcelain vase. */
const drawConsoleAdornment = (
    context: ChunkContext,
    adornment: 'bowl' | 'lamp' | 'none' | 'vase',
    frame: MaterialKey,
    half: number,
    height: number,
): void => {
    const { mesh, random } = context;
    if (adornment === 'bowl')
        mesh.lathe(
            'grandCopper',
            [random.range(-0.2, 0.2), height, 0],
            [
                [0, 0],
                [0.1, 0.02],
                [0.17, 0.09],
                [0.15, 0.09],
                [0, 0.03],
            ],
            12,
        );
    else if (adornment === 'lamp') {
        mesh.lathe(
            frame,
            [-half + 0.3, height, 0],
            [
                [0, 0],
                [0.07, 0],
                [0.04, 0.12],
                [0.02, 0.3],
                [0, 0.3],
            ],
            8,
        );
        mesh.cylinder('grandCanvas', [-half + 0.3, 0], 0.13, [height + 0.28, height + 0.5], {
            topRadius: 0.09,
            segments: 10,
        });
    } else if (adornment === 'vase')
        mesh.lathe(
            'porcelain',
            [half - 0.3, height, 0],
            [
                [0, 0],
                [0.07, 0],
                [0.12, 0.1],
                [0.05, 0.25],
                [0.07, 0.3],
                [0, 0.3],
            ],
            10,
        );
};

/** A console table against a wall, facing +z: a marble or lacquered top on gilt legs, a drawer below, a lamp or a bowl on it now and then. */
export const addConsoleTable = (context: ChunkContext, placement: PropPlacement, length = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const top = random.pick([
            'marbleWhite',
            'marbleBlack',
            'grandRoseMarble',
            'grandEbony',
            'grandGreenMarble',
        ] as const);
        const frame = random.pick(['gold', 'gold', 'brass', 'grandEbony'] as const);
        const style = random.weighted({ turned: 3, slab: 2, scrolled: 1.4 });
        const height = 0.82;
        if (style === 'slab')
            for (const x of [-half + 0.06, half - 0.06])
                mesh.box(frame, [x - 0.05, 0, -0.18], [x + 0.05, height - 0.05, 0.18]);
        else
            for (const x of [-half + 0.07, half - 0.07])
                for (const z of [-0.15, 0.15]) {
                    mesh.lathe(
                        frame,
                        [x, 0, z],
                        [
                            [0, 0],
                            [0.03, 0],
                            [0.025, 0.2],
                            [0.04, 0.5],
                            [0.03, height - 0.05],
                            [0, height - 0.05],
                        ],
                        8,
                    );
                    if (style === 'scrolled')
                        mesh.torus(frame, [x, 0.25, z], 0.08, 0.012, { axis: 'x', arc: Math.PI * 1.4 });
                }
        mesh.box(frame, [-half, height - 0.1, -0.2], [half, height - 0.05, 0.2]);
        mesh.roundedBox(top, [-half - 0.02, height - 0.05, -0.22], [half + 0.02, height, 0.22], 0.01, 1);
        const adornment = random.weighted({ none: 2, bowl: 1.4, lamp: 1, vase: 1.2 });
        drawConsoleAdornment(context, adornment, frame, half, height);
        context.withDetail('consoleTableFittings', () =>
            drawConsoleTableDetails(context, half, frame, style, height, adornment),
        );
        context.addBoxCollider({ x0: -half, z0: -0.22, x1: half, z1: 0.22 });
    });

/** The finer parts of a card table, drawn only where detail allows. */
const drawCardTableDetails = (
    context: ChunkContext,
    round: boolean,
    wood: 'grandEbony' | 'grandLacquer' | 'grandOak' | 'teak' | 'woodPanel',
    cloth: 'grandFelt' | 'grandVelvetBlue' | 'grandVelvetGreen',
): void => {
    const { mesh } = context;
    if (round) {
        mesh.torus(wood, [0, 0.76, 0], 0.5, 0.012, { axis: 'y' });
        mesh.torus(cloth, [0, 0.785, 0], 0.46, 0.005, { axis: 'y' });
        mesh.cylinder(wood, [0, 0], 0.16, [0.7, 0.74], { segments: 10 });
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2 + 0.5;
            mesh.tube(wood, [0, 0.05, 0], [Math.cos(angle) * 0.3, 0, Math.sin(angle) * 0.3], 0.02, 5);
        }
        for (let well = 0; well < 4; well++) {
            const angle = (well / 4) * Math.PI * 2 + Math.PI / 4;
            mesh.torus('brass', [Math.cos(angle) * 0.36, 0.787, Math.sin(angle) * 0.36], 0.03, 0.004, {
                axis: 'y',
            });
        }
    } else {
        for (const z of [-0.43, 0.43]) mesh.box(wood, [-0.4, 0.67, z - 0.012], [0.4, 0.74, z + 0.012]);
        for (const x of [-0.43, 0.43]) mesh.box(wood, [x - 0.012, 0.67, -0.4], [x + 0.012, 0.74, 0.4]);
        for (const [x, z] of [
            [-0.4, -0.4],
            [0.4, -0.4],
            [-0.4, 0.4],
            [0.4, 0.4],
        ] as Vec2[]) {
            mesh.torus('brass', [x * 0.9, 0.787, z * 0.9], 0.03, 0.004, { axis: 'y' });
            mesh.cylinder('brass', [x, z], 0.022, [0, 0.015], { segments: 6 });
        }
        mesh.tube(wood, [-0.4, 0.2, -0.4], [0.4, 0.2, -0.4], 0.01, 4);
        mesh.tube(wood, [-0.4, 0.2, 0.4], [0.4, 0.2, 0.4], 0.01, 4);
    }
};

/** The chairs drawn up to a card table: a padded seat on four legs and a tall back, each turned a little from the last. */
const drawCardChairs = (context: ChunkContext, chairs: number, wood: MaterialKey): void => {
    const { mesh, random } = context;
    for (let chair = 0; chair < chairs; chair++) {
        const angle = (chair / 4) * Math.PI * 2 + random.range(-0.15, 0.15);
        const [x, z] = [Math.sin(angle) * 0.85, Math.cos(angle) * 0.85];
        const seatCover = random.pick(covers);
        mesh.roundedBox(seatCover, [x - 0.2, 0.4, z - 0.2], [x + 0.2, 0.46, z + 0.2], 0.02, 1);
        context.withDetail(
            'cardChairFittings',
            () => {
                for (const side of [-1, 1]) {
                    mesh.tube(seatCover, [x - 0.2, 0.46, z + side * 0.2], [x + 0.2, 0.46, z + side * 0.2], 0.008, 4);
                    mesh.tube(wood, [x - 0.17, 0.18, z + side * 0.17], [x + 0.17, 0.18, z + side * 0.17], 0.008, 4);
                    mesh.tube(wood, [x + side * 0.17, 0.18, z - 0.17], [x + side * 0.17, 0.18, z + 0.17], 0.008, 4);
                }
            },
            true,
        );
        for (const [lx, lz] of [
            [-0.17, -0.17],
            [0.17, -0.17],
            [-0.17, 0.17],
            [0.17, 0.17],
        ] as Vec2[])
            mesh.box(wood, [x + lx - 0.015, 0, z + lz - 0.015], [x + lx + 0.015, 0.4, z + lz + 0.015]);
        mesh.box(
            wood,
            [x - 0.2 + Math.sin(angle) * 0.18, 0.46, z - 0.2 + Math.cos(angle) * 0.18],
            [x + 0.2 + Math.sin(angle) * 0.18, 0.9, z + 0.2 + Math.cos(angle) * 0.18],
            [],
        );
        context.addSeat([x, 0.46, z], { span: 0 });
    }
};

/** A card table, round or square, baize-topped on folding legs, with a hand dealt and four chairs drawn up. */
export const addCardTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const round = random.chance(0.5);
        const wood = random.pick(finewoods);
        const cloth = random.pick(['grandFelt', 'grandFelt', 'grandVelvetBlue', 'grandVelvetGreen'] as const);
        if (round) {
            mesh.cylinder(wood, [0, 0], 0.05, [0, 0.74], { segments: 8 });
            mesh.cylinder(wood, [0, 0], 0.5, [0.74, 0.78], { segments: 20 });
            mesh.cylinder(cloth, [0, 0], 0.46, [0.78, 0.785], { segments: 20 });
        } else {
            for (const [x, z] of [
                [-0.4, -0.4],
                [0.4, -0.4],
                [-0.4, 0.4],
                [0.4, 0.4],
            ] as Vec2[])
                mesh.box(wood, [x - 0.025, 0, z - 0.025], [x + 0.025, 0.74, z + 0.025]);
            mesh.box(wood, [-0.47, 0.74, -0.47], [0.47, 0.78, 0.47]);
            mesh.box(cloth, [-0.43, 0.78, -0.43], [0.43, 0.785, 0.43]);
        }
        for (let card = 0; card < 5; card++)
            mesh.orientedBox(
                'grandIvory',
                [random.range(-0.25, 0.25), 0.79, random.range(-0.25, 0.25)],
                [0.06, 0.002, 0.09],
                [0, random.range(-1.5, 1.5), 0],
            );
        const chairs = random.pick([2, 3, 4]);
        drawCardChairs(context, chairs, wood);
        context.withDetail('cardTableFittings', () => drawCardTableDetails(context, round, wood, cloth));
        context.addCircleCollider([0, 0], 0.52);
    });

/** The finer parts of a lectern, drawn only where detail allows. */
const drawLecternDetails = (context: ChunkContext, body: MaterialKey, make: 'box' | 'brass' | 'column'): void => {
    const { mesh } = context;
    mesh.tube('brass', [-0.32, 1.065, 0.26], [0.32, 1.065, 0.26], 0.008, 5);
    mesh.box(body, [-0.32, 1.1, -0.24], [0.32, 1.22, -0.2]);
    mesh.tube('brass', [-0.3, 1.2, -0.2], [0.3, 1.2, -0.2], 0.006, 4);
    if (make === 'box') {
        mesh.roundedBox(body, [-0.22, 0.15, 0.25], [0.22, 0.85, 0.258], 0.004, 1);
        mesh.roundedBox(body, [-0.17, 0.2, 0.258], [0.17, 0.8, 0.264], 0.004, 1);
        mesh.sphere('brass', [0.12, 0.5, 0.272], 0.012, 5);
        mesh.box(body, [-0.33, 0, -0.26], [0.33, 0.06, 0.26]);
    } else if (make === 'column') {
        mesh.torus('brass', [0, 0.45, 0], 0.085, 0.01, { axis: 'y' });
        mesh.torus('brass', [0, 0.1, 0], 0.15, 0.008, { axis: 'y' });
    } else {
        mesh.torus('brass', [0, 0.5, 0], 0.03, 0.007, { axis: 'y' });
        mesh.sphere('brass', [0, 1.07, 0], 0.035, 7);
        for (let foot = 0; foot < 3; foot++) {
            const angle = (foot / 3) * Math.PI * 2;
            mesh.sphere('brass', [Math.cos(angle) * 0.22, 0.02, Math.sin(angle) * 0.22], 0.025, 5);
        }
    }
};

/**
 * A lectern facing +z: a reading slope on a column (a pulpit with a canopy, a slim stand of brass, or a box of
 * dark wood), a book open on it, and now and then a lamp or a candle burnt to its stub.
 */
export const addLectern = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = wood ?? random.pick(finewoods);
        const make = random.weighted({ box: 3, column: 2.4, brass: 1.5 });
        if (make === 'box') mesh.roundedBox(body, [-0.3, 0, -0.25], [0.3, 1.0, 0.25], 0.02, 1);
        else if (make === 'column') {
            mesh.lathe(
                body,
                [0, 0, 0],
                [
                    [0, 0],
                    [0.25, 0],
                    [0.22, 0.08],
                    [0.07, 0.2],
                    [0.09, 0.9],
                    [0.18, 1.0],
                    [0, 1.0],
                ],
                10,
            );
        } else {
            mesh.tube('brass', [0, 0, 0], [0, 1.05, 0], 0.025, 8);
            mesh.cylinder('brass', [0, 0], 0.25, [0, 0.03], { segments: 12 });
        }
        mesh.orientedBox(body, [0, 1.12, 0], [0.64, 0.04, 0.5], [0.45, 0, 0], 0.01);
        mesh.box(body, [-0.32, 1.02, 0.18], [0.32, 1.06, 0.26]);
        if (random.chance(0.7)) {
            mesh.orientedBox('grandIvory', [-0.12, 1.15, 0], [0.22, 0.02, 0.3], [0.45, 0, 0]);
            mesh.orientedBox('grandIvory', [0.12, 1.15, 0], [0.22, 0.02, 0.3], [0.45, 0, 0]);
        }
        context.withDetail('lecternFittings', () => drawLecternDetails(context, body, make));
        context.addBoxCollider({ x0: -0.32, z0: -0.28, x1: 0.32, z1: 0.28 });
    });

/**
 * Library steps on a rail, along x against a bookcase wall facing +z: a ladder leaning on a brass rail with a
 * hook at its head, its feet on little wheels. `reach` is how high it climbs.
 */
export const addLibraryLadder = (context: ChunkContext, placement: PropPlacement, reach = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(finewoods);
        const lean = 0.35;
        for (const x of [-0.25, 0.25]) mesh.tube(wood, [x, 0, 0.25], [x, reach, -0.05], 0.025, 6);
        for (let rung = 1; rung < reach / 0.3; rung++) {
            const y = rung * 0.3;
            const z = 0.25 - (y / reach) * (0.25 + 0.05) + 0;
            mesh.box(wood, [-0.25, y - 0.015, z - 0.04], [0.25, y + 0.015, z + 0.04]);
        }
        mesh.tube('brass', [-0.5, reach + 0.1 - lean, -0.12], [0.5, reach + 0.1 - lean, -0.12], 0.015, 6);
        context.withDetail('libraryLadderFittings', () => {
            for (const x of [-0.25, 0.25]) {
                mesh.cylinder('rubber', [x, 0.28], 0.035, [0, 0.07], { segments: 8 });
                mesh.sphere('brass', [x, reach + 0.02, -0.06], 0.03, 6);
                mesh.torus('brass', [x, reach + 0.1 - lean, -0.12], 0.028, 0.006, { axis: 'x' });
                mesh.tube('brass', [x, reach, -0.05], [x, reach + 0.1 - lean, -0.12], 0.008, 4);
                mesh.sphere('brass', [x * 2, reach + 0.1 - lean, -0.12], 0.02, 6);
            }
            mesh.tube(wood, [-0.25, reach * 0.5, 0.0], [0.25, reach * 0.5, 0.0], 0.008, 4);
            mesh.tube('brass', [-0.25, reach * 0.9, -0.05], [0.25, reach * 0.9, -0.05], 0.012, 5);
        });
        context.withDetail(
            'libraryLadderTreads',
            () => {
                for (let rung = 1; rung < reach / 0.3; rung++) {
                    const y = rung * 0.3;
                    const z = 0.25 - (y / reach) * (0.25 + 0.05);
                    mesh.box('brass', [-0.25, y + 0.015, z + 0.04], [0.25, y + 0.02, z + 0.045]);
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -0.3, z0: -0.1, x1: 0.3, z1: 0.3 });
    });

/** The finer parts of a bar counter, drawn only where detail allows. */
const drawBarCounterDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    front: 'grandEbony' | 'grandLacquer' | 'grandLozenge' | 'woodPanel',
): void => {
    const { mesh } = context;
    for (let panel = 0; panel < Math.floor(length / 0.5); panel++) {
        const x = -half + 0.25 + panel * 0.5;
        mesh.box(front, [x - 0.2, 0.15, 0.35], [x + 0.2, 0.85, 0.358]);
    }
    mesh.tube('brass', [-half - 0.04, 1.065, 0.45], [half + 0.04, 1.065, 0.45], 0.01, 5);
    for (let bracket = 0; bracket <= Math.floor(length / 1.2); bracket++) {
        const x = -half + 0.1 + bracket * ((length - 0.2) / Math.max(1, Math.floor(length / 1.2)));
        mesh.tube('brass', [x, 0.15, 0.4], [x, 0.15, 0.35], 0.012, 5);
    }
    mesh.roundedBox(front, [-half - 0.02, 2.3, -0.4], [half + 0.02, 2.36, -0.28], 0.008, 1);
    for (const [y0, y1] of [
        [1.08, 1.28],
        [1.82, 2.28],
    ] as const)
        mesh.box('chrome', [-half + 0.1, y0, -0.3], [half - 0.1, y1, -0.298]);
    for (const x of [-0.3, 0, 0.3]) {
        mesh.cylinder('brass', [x, 0.0], 0.03, [1.06, 1.1], { segments: 8 });
        mesh.tube('brass', [x, 1.1, 0.0], [x, 1.25, 0.0], 0.012, 5);
        mesh.tube('brass', [x, 1.25, 0.0], [x, 1.2, 0.1], 0.01, 5);
        mesh.sphere('grandIvory', [x, 1.27, 0.0], 0.02, 5);
    }
};

/** A bar counter `length` along x, its customers at +z: a front of panelled wood or tile, a brass foot-rail, bottles on shelves behind, stools drawn up. */
export const addBarCounter = (context: ChunkContext, placement: PropPlacement, length = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const front = random.pick(['woodPanel', 'grandEbony', 'grandLacquer', 'grandLozenge'] as const);
        const top = random.pick(['marbleBlack', 'grandLeatherBlack', 'grandEbony', 'marbleWhite'] as const);
        mesh.box(front, [-half, 0, -0.35], [half, 1.0, 0.35]);
        mesh.roundedBox(top, [-half - 0.04, 1.0, -0.4], [half + 0.04, 1.06, 0.45], 0.02, 1);
        mesh.tube('brass', [-half, 0.15, 0.4], [half, 0.15, 0.4], 0.02, 6);
        // Shelves behind, the bottles still stood in rows.
        mesh.box(front, [-half, 1.0, -0.38], [half, 2.3, -0.3]);
        for (const y of [1.3, 1.75]) mesh.box('grandEbony', [-half, y, -0.38], [half, y + 0.03, -0.12]);
        for (const y of [1.33, 1.78])
            for (let bottle = 0; bottle < length / 0.2; bottle++)
                if (random.chance(0.8))
                    mesh.cylinder(
                        random.pick(['bottle', 'glass', 'grandCopper'] as const),
                        [-half + 0.15 + bottle * 0.2, -0.2],
                        0.04,
                        [y, y + random.range(0.2, 0.32)],
                        { segments: 6 },
                    );
        const stools = Math.max(2, Math.round(length / 0.8));
        for (let stool = 0; stool < stools; stool++) {
            if (random.chance(0.1)) continue;
            const x = -half + 0.4 + (stool * (length - 0.8)) / Math.max(1, stools - 1);
            mesh.cylinder('brass', [x, 0.8], 0.02, [0, 0.62], { segments: 6 });
            mesh.cylinder('brass', [x, 0.8], 0.15, [0, 0.02], { segments: 8 });
            mesh.cylinder(random.pick(covers), [x, 0.8], 0.17, [0.62, 0.7], { segments: 12 });
            context.addCircleCollider([x, 0.8], 0.18);
            context.addSeat([x, 0.7, 0.8], { backless: true });
            context.withDetail(
                'barStoolFittings',
                () => {
                    mesh.cylinder('brass', [x, 0.8], 0.135, [0.245, 0.255], { segments: 8 });
                    for (let leg = 0; leg < 3; leg++) {
                        const angle = (leg / 3) * Math.PI * 2;
                        mesh.tube(
                            'brass',
                            [x, 0.25, 0.8],
                            [x + Math.cos(angle) * 0.13, 0.02, 0.8 + Math.sin(angle) * 0.13],
                            0.008,
                            4,
                        );
                    }
                },
                true,
            );
        }
        context.withDetail('barCounterFittings', () => drawBarCounterDetails(context, length, half, front));
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.4, x1: half + 0.05, z1: 0.45 });
    });

/** The finer parts of a linen cart, drawn only where detail allows. */
const drawLinenCartDetails = (context: ChunkContext, frame: 'brass' | 'chrome' | 'metalDark'): void => {
    const { mesh } = context;
    for (const z of [-0.35, 0.35]) mesh.tube('grandCanvas', [-0.5, 0.88, z], [0.5, 0.88, z], 0.01, 5);
    for (const x of [-0.5, 0.5]) mesh.tube('grandCanvas', [x, 0.88, -0.35], [x, 0.88, 0.35], 0.01, 5);
    mesh.tube(frame, [-0.45, 0.9, 0.3], [-0.45, 0.9, -0.3], 0.014, 6);
    mesh.tube(frame, [0.45, 0.9, 0.3], [0.45, 0.9, -0.3], 0.014, 6);
    for (const z of [-0.3, 0.3]) mesh.tube(frame, [-0.45, 0.4, z], [0.45, 0.4, z], 0.01, 5);
    for (const [x, z] of [
        [-0.45, -0.3],
        [0.45, -0.3],
        [-0.45, 0.3],
        [0.45, 0.3],
    ] as Vec2[])
        mesh.cylinder('brass', [x, z], 0.018, [0.12, 0.17], { segments: 6 });
    mesh.box('fairCream', [-0.1, 0.55, 0.35], [0.1, 0.65, 0.352]);
};

/** A laundry cart of white canvas on a frame of brass wheels, along x facing +z, heaped with sheets, towels or nothing at all. */
export const addLinenCart = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(['metalDark', 'chrome', 'brass'] as const);
        mesh.box(frame, [-0.5, 0.15, -0.35], [0.5, 0.2, 0.35]);
        for (const [x, z] of [
            [-0.45, -0.3],
            [0.45, -0.3],
            [-0.45, 0.3],
            [0.45, 0.3],
        ] as Vec2[]) {
            mesh.tube(frame, [x, 0.2, z], [x, 0.9, z], 0.012, 6);
            mesh.sphere('rubber', [x, 0.07, z], 0.07, 6);
        }
        mesh.box('grandCanvas', [-0.5, 0.4, -0.35], [0.5, 0.88, -0.33]);
        mesh.box('grandCanvas', [-0.5, 0.4, 0.33], [0.5, 0.88, 0.35]);
        mesh.box('grandCanvas', [-0.5, 0.4, -0.35], [-0.48, 0.88, 0.35]);
        mesh.box('grandCanvas', [0.48, 0.4, -0.35], [0.5, 0.88, 0.35]);
        const load = random.weighted({ sheets: 3, towels: 2, empty: 1.2 });
        if (load !== 'empty')
            mesh.roundedBox(
                load === 'sheets' ? 'linen' : 'grandIvory',
                [-0.46, 0.4, -0.3],
                [0.46, random.range(0.7, 1.0), 0.3],
                0.08,
                2,
            );
        context.withDetail('linenCartFittings', () => drawLinenCartDetails(context, frame));
        context.addBoxCollider({ x0: -0.52, z0: -0.37, x1: 0.52, z1: 0.37 });
    });

/** Open linen shelving against a wall, facing +z: bays of slatted shelves piled with folded sheets and towels. */
export const addLinenShelves = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        for (const x of [-half, 0, half]) mesh.box('grandOak', [x - 0.03, 0, -0.25], [x + 0.03, 2.1, 0.25]);
        for (let shelf = 0; shelf < 5; shelf++) {
            const y = 0.2 + shelf * 0.45;
            mesh.box('grandOak', [-half, y, -0.25], [half, y + 0.03, 0.25]);
            for (const x of [-half / 2, half / 2]) {
                const count = random.integer(0, 4);
                for (let pile = 0; pile < count; pile++)
                    mesh.roundedBox(
                        random.pick(['linen', 'grandIvory', 'fabric', 'grandCanvas'] as const),
                        [x - 0.36 + pile * 0.02, y + 0.03 + pile * 0.07, -0.2],
                        [x + 0.36 - pile * 0.02, y + 0.1 + pile * 0.07, 0.2],
                        0.02,
                        1,
                    );
            }
        }
        context.withDetail('linenShelvesFittings', () => {
            for (let shelf = 0; shelf < 5; shelf++) {
                const y = 0.2 + shelf * 0.45;
                mesh.box('grandOak', [-half, y - 0.03, 0.25], [half, y + 0.03, 0.262]);
                for (const x of [-half / 2, half / 2])
                    mesh.box('fairCream', [x - 0.06, y - 0.025, 0.262], [x + 0.06, y + 0.02, 0.265]);
            }
            for (const x of [-half, 0, half]) mesh.sphere('grandOak', [x, 2.13, 0], 0.04, 6);
            mesh.box('grandOak', [-half, 2.1, -0.27], [half, 2.14, 0.27]);
            mesh.box('grandOak', [-half, 0, -0.25], [half, 0.07, 0.27]);
            mesh.tube('grandOak', [-half, 0.3, -0.24], [half, 2.0, -0.24], 0.01, 4);
        });
        context.addBoxCollider({ x0: -half, z0: -0.27, x1: half, z1: 0.27 });
    });

/** The leaves standing out all round an orange tree's clipped ball, so its outline is a crown's and not a sphere's. */
const drawOrangeTreeLeaves = (context: ChunkContext, height: number, crown: number): void => {
    const middle: Vec3 = [0.03, height - crown * 0.6, 0];
    for (let tuft = 0; tuft < 8; tuft++) {
        // Spread evenly over the ball by the golden angle, so its clipped outline is leaves all round.
        const rise = 0.95 - (tuft / 7) * 1.75;
        const [ring, angle] = [Math.sqrt(Math.max(0, 1 - rise * rise)), tuft * 2.4];
        const at: Vec3 = [
            middle[0] + Math.cos(angle) * ring * crown * 0.47,
            middle[1] + rise * crown * 0.47,
            middle[2] + Math.sin(angle) * ring * crown * 0.47,
        ];
        addLeafClump(context, 'clippedHedge', at, { radii: [crown * 0.38, crown * 0.36, crown * 0.38] }, middle);
    }
};

/** The finer parts of an orange tree, drawn only where detail allows. */
const drawOrangeTreeDetails = (
    context: ChunkContext,
    height: number,
    tub: 'concrete' | 'grandIvory' | 'grandLacquer' | 'terracotta',
    crown: number,
): void => {
    const { mesh } = context;
    for (const [x, z] of [
        [-0.34, -0.34],
        [0.34, -0.34],
        [-0.34, 0.34],
        [0.34, 0.34],
    ] as Vec2[]) {
        mesh.box(tub, [x - 0.04, 0.5, z - 0.04], [x + 0.04, 0.58, z + 0.04]);
        mesh.sphere(tub, [x, 0.62, z], 0.04, 6);
    }
    mesh.roundedBox(tub, [-0.3, 0.1, 0.34], [0.3, 0.42, 0.346], 0.004, 1);
    mesh.roundedBox(tub, [-0.3, 0.1, -0.346], [0.3, 0.42, -0.34], 0.004, 1);
    for (const x of [-0.34, 0.34]) mesh.torus('brass', [x + Math.sign(x) * 0.01, 0.3, 0], 0.05, 0.006, { axis: 'x' });
    mesh.box('brass', [-0.36, 0.1, -0.36], [0.36, 0.14, 0.36], ['bottom']);
    mesh.tube('teak', [0.03, height * 0.55, 0], [-0.15, height * 0.72, 0.1], 0.012, 4);
    for (let blossom = 0; blossom < 3; blossom++) {
        const angle = context.random.range(0, Math.PI * 2);
        mesh.sphere(
            'plasticWhite',
            [
                0.03 + Math.cos(angle) * crown * 0.62,
                height - crown * 0.6 + context.random.range(-0.3, 0.3) * crown,
                Math.sin(angle) * crown * 0.62,
            ],
            0.014,
            4,
        );
    }
};

/**
 * A small orange tree in a tub, `height` tall: a trunk, a ball of dark leaf and a few orange fruit, in a
 * painted wooden Versailles tub or a stone urn.
 */
export const addOrangeTree = (context: ChunkContext, placement: PropPlacement, height = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const tub = random.pick(['grandLacquer', 'grandIvory', 'terracotta', 'concrete'] as const);
        mesh.box(tub, [-0.34, 0, -0.34], [0.34, 0.5, 0.34]);
        mesh.box('brass', [-0.36, 0.44, -0.36], [0.36, 0.48, 0.36], ['bottom']);
        mesh.box('plasterWall', [-0.3, 0.5, -0.3], [0.3, 0.52, 0.3]);
        mesh.tube('teak', [0, 0.5, 0], [0.03, height * 0.65, 0], 0.035, 6);
        const crown = height * 0.38;
        mesh.sphere('clippedHedge', [0.03, height - crown * 0.6, 0], crown * 0.62, 10);
        for (let fruit = 0; fruit < random.integer(0, 7); fruit++) {
            const angle = random.range(0, Math.PI * 2);
            mesh.sphere(
                'plasticYellow',
                [
                    0.03 + Math.cos(angle) * crown * 0.6,
                    height - crown * 0.6 + random.range(-0.3, 0.3) * crown,
                    Math.sin(angle) * crown * 0.6,
                ],
                0.05,
                5,
            );
        }
        context.withDetail('orangeTreeFittings', () => drawOrangeTreeDetails(context, height, tub, crown));
        context.withDetail('leaves', () => drawOrangeTreeLeaves(context, height, crown), true);
        context.addBoxCollider({ x0: -0.36, z0: -0.36, x1: 0.36, z1: 0.36 });
    });

/** A gilt throne on its own step, facing +z: a high carved back, a canopy of cloth now and then, lions for arms. */
export const addThrone = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const cloth = random.pick(['velvet', 'grandVelvetBlue', 'grandVelvetGreen'] as const);
        mesh.box('gold', [-0.9, 0, -0.8], [0.9, 0.18, 0.8]);
        mesh.box(cloth, [-0.8, 0.18, -0.7], [0.8, 0.2, 0.7]);
        mesh.roundedBox('gold', [-0.36, 0.2, -0.35], [0.36, 0.5, 0.35], 0.02, 1);
        mesh.roundedBox(cloth, [-0.32, 0.5, -0.31], [0.32, 0.58, 0.31], 0.03, 1);
        mesh.roundedBox('gold', [-0.38, 0.5, -0.38], [0.38, 1.9, -0.28], 0.03, 1);
        mesh.roundedBox(cloth, [-0.3, 0.7, -0.28], [0.3, 1.7, -0.24], 0.04, 1);
        mesh.sphere('gold', [0, 2.0, -0.33], 0.1, 8);
        for (const x of [-0.38, 0.38]) {
            mesh.box('gold', [x - 0.03, 0.5, -0.3], [x + 0.03, 0.78, 0.3]);
            mesh.sphere('gold', [x, 0.8, 0.28], 0.06, 6);
        }
        if (random.chance(0.4)) {
            for (const x of [-0.7, 0.7]) mesh.tube('gold', [x, 0.2, -0.65], [x, 2.6, -0.65], 0.04, 8);
            mesh.box(cloth, [-0.78, 2.6, -0.7], [0.78, 2.9, -0.1]);
        }
        context.withDetail('throneFittings', () => {
            mesh.roundedBox('gold', [-0.2, 1.9, -0.38], [0.2, 1.97, -0.28], 0.015, 1);
            for (const x of [-0.36, 0.36]) mesh.sphere('gold', [x, 1.93, -0.33], 0.04, 6);
            mesh.box('brass', [-0.9, 0.17, -0.8], [0.9, 0.19, 0.8], ['bottom']);
            mesh.tube('gold', [-0.38, 0.5, 0.36], [0.38, 0.5, 0.36], 0.015, 5);
            for (const x of [-0.36, 0.36])
                mesh.cylinder('gold', [x, 0.3], 0.04, [0.0, 0.2], { segments: 8, topRadius: 0.025 });
            mesh.tube('gold', [-0.28, 0.58, 0.3], [0.28, 0.58, 0.3], 0.012, 5);
            for (const x of [-0.2, 0, 0.2]) for (const y of [0.9, 1.3]) mesh.sphere('gold', [x, y, -0.235], 0.014, 4);
            for (const x of [-0.36, 0.36]) mesh.ellipsoid('gold', [x, 0.72, 0.3], [0.035, 0.07, 0.05], [0, 1, 0], 0, 6);
        });
        context.addBoxCollider({ x0: -0.9, z0: -0.8, x1: 0.9, z1: 0.8 }, { top: 0.2 });
        context.addSeat([0, 0.58, 0], { span: 0 });
    });

/** A pew `length` long along x, facing +z with its back at -z: a plain bench of wood with a tall back, a kneeler, and a hymn book left on it. */
export const addPew = (context: ChunkContext, placement: PropPlacement, length = 2.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['woodPanel', 'grandOak', 'teak'] as const);
        const half = length / 2;
        for (const x of [-half + 0.04, half - 0.04]) mesh.box(wood, [x - 0.04, 0, -0.3], [x + 0.04, 0.95, 0.3]);
        mesh.box(wood, [-half, 0.42, -0.25], [half, 0.46, 0.25]);
        mesh.box(wood, [-half, 0.5, -0.3], [half, 0.95, -0.24]);
        mesh.box(wood, [-half, 0.1, 0.28], [half, 0.14, 0.4]);
        if (random.chance(0.4))
            mesh.box(
                'grandLeather',
                [random.range(-half + 0.3, half - 0.3), 0.46, 0.0],
                [0.2, 0.03, 0.14].map((value, index) => (index === 0 ? 0.2 : value)) as [number, number, number],
            );
        context.withDetail('pewFittings', () => {
            for (const x of [-half + 0.04, half - 0.04]) {
                mesh.roundedBox(wood, [x - 0.05, 0.93, -0.32], [x + 0.05, 1.0, 0.32], 0.02, 1);
                mesh.roundedBox(wood, [x - 0.03, 0.2, 0.3], [x + 0.03, 0.8, 0.306], 0.004, 1);
            }
            mesh.roundedBox(wood, [-half, 0.93, -0.32], [half, 0.97, -0.22], 0.01, 1);
            mesh.roundedBox('grandLeather', [-half + 0.1, 0.14, 0.28], [half - 0.1, 0.19, 0.4], 0.02, 1);
            mesh.box('brass', [-0.04, 0.85, -0.24], [0.04, 0.9, -0.236]);
            mesh.tube(wood, [-half + 0.08, 0.3, -0.2], [half - 0.08, 0.3, -0.2], 0.01, 4);
            mesh.tube(wood, [-half, 0.46, 0.25], [half, 0.46, 0.25], 0.01, 5);
        });
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.42 });
        const seats = Math.max(2, Math.round(length / 0.9));
        for (let seat = 0; seat < seats; seat++)
            context.addSeat([-half + (length * (seat + 0.5)) / seats, 0.46, 0], { span: 0 });
    });

/** A copper pot on a hook or on the floor of a kitchen: a stock pot, a pan or a kettle, burnished or gone green. */
export const addCopperPots = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const metal = random.pick(['grandCopper', 'grandCopper', 'brass', 'verdigris'] as const);
        for (let pot = 0; pot < random.integer(1, 3); pot++) {
            const radius = random.range(0.12, 0.26);
            const x = pot * 0.5 - 0.3;
            mesh.cylinder(metal, [x, 0], radius, [0, radius * 1.4], { segments: 12, topRadius: radius * 1.05 });
            mesh.torus(metal, [x + radius + 0.04, radius, 0], 0.05, 0.012, { axis: 'z', arc: Math.PI });
            context.withDetail('copperPotFittings', () => {
                mesh.torus(metal, [x, radius * 1.4, 0], radius * 1.05, 0.01, { axis: 'y' });
                mesh.torus('brass', [x, radius * 0.35, 0], radius * 1.01, 0.006, { axis: 'y' });
                mesh.cylinder(metal, [x, 0], radius * 1.0, [radius * 1.4, radius * 1.43], { segments: 12 });
                mesh.sphere('brass', [x, radius * 1.43 + 0.02, 0], 0.025, 6);
                mesh.sphere('brass', [x + radius * 1.03, radius * 1.2, 0.0], 0.012, 4);
            });
        }
        context.addBoxCollider({ x0: -0.5, z0: -0.3, x1: 0.5, z1: 0.3 }, { top: 0.4 });
    });

/** The finer parts of a kitchen range, drawn only where detail allows. */
const drawKitchenRangeDetails = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const x of [-0.5, 0, 0.5]) {
        mesh.torus('metalDark', [x, 0.952, 0], 0.12, 0.007, { axis: 'y' });
        mesh.torus('metalDark', [x, 0.952, 0], 0.07, 0.007, { axis: 'y' });
        mesh.cylinder('chrome', [x, 0], 0.025, [0.95, 0.965], { segments: 8 });
    }
    for (const x of [-0.45, 0.45]) {
        mesh.box('darkPaint', [x - 0.25, 0.28, 0.42], [x + 0.25, 0.56, 0.424]);
        mesh.box('glass', [x - 0.22, 0.3, 0.424], [x + 0.22, 0.54, 0.427]);
        for (const hinge of [-0.3, 0.3])
            mesh.box('brass', [x + hinge - 0.02, 0.17, 0.42], [x + hinge + 0.02, 0.2, 0.425]);
        mesh.tube('brass', [x - 0.25, 0.7, 0.45], [x - 0.25, 0.7, 0.42], 0.01, 4);
        mesh.tube('brass', [x + 0.25, 0.7, 0.45], [x + 0.25, 0.7, 0.42], 0.01, 4);
    }
    for (let knob = 0; knob < 6; knob++) mesh.sphere('brass', [-0.75 + knob * 0.3, 0.8, 0.425], 0.02, 6);
    mesh.box('chrome', [-0.9, 0.74, 0.41], [0.9, 0.86, 0.416]);
    for (const x of [-0.9, 0.9]) mesh.tube('brass', [x, 1.4, 0.45], [x, 1.4, -0.3], 0.01, 4);
    for (const [x, width] of [
        [-0.5, 0.3],
        [0.35, 0.28],
    ] as const)
        mesh.box('grandCanvas', [x - width / 2, 1.1, 0.447], [x + width / 2, 1.4, 0.453]);
    mesh.tube('metalDark', [0, 1.9, -0.35], [0, 2.4, -0.35], 0.07, 8);
    mesh.box('metalDark', [-0.88, 0, 0.4], [0.88, 0.08, 0.45]);
};

/** A cast-iron kitchen range along x facing +z: a black hob of rings, an oven door, a rail of towels and a kettle that never boiled. */
export const addKitchenRange = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('metalDark', [-0.9, 0, -0.4], [0.9, 0.9, 0.4]);
        mesh.box('chrome', [-0.9, 0.9, -0.42], [0.9, 0.93, 0.42]);
        for (const x of [-0.5, 0, 0.5])
            mesh.cylinder('grandLeatherBlack', [x, 0], 0.17, [0.93, 0.95], { segments: 10 });
        for (const x of [-0.45, 0.45]) {
            mesh.box('chrome', [x - 0.35, 0.15, 0.4], [x + 0.35, 0.65, 0.42]);
            mesh.tube('brass', [x - 0.25, 0.7, 0.45], [x + 0.25, 0.7, 0.45], 0.015, 6);
        }
        mesh.box('metalDark', [-0.9, 0.93, -0.4], [0.9, 1.9, -0.3]);
        mesh.tube('brass', [-0.9, 1.4, 0.45], [0.9, 1.4, 0.45], 0.015, 6);
        context.withDetail('kitchenRangeFittings', () => drawKitchenRangeDetails(context));
        if (random.chance(0.6))
            mesh.lathe(
                'grandCopper',
                [0, 0.95, 0],
                [
                    [0, 0],
                    [0.14, 0],
                    [0.12, 0.2],
                    [0.05, 0.28],
                    [0, 0.28],
                ],
                10,
            );
        context.addBoxCollider({ x0: -0.9, z0: -0.4, x1: 0.9, z1: 0.5 });
    });

/** The finer parts of a canopy frame, drawn only where detail allows. */
const drawCanopyFrameDetails = (
    context: ChunkContext,
    half: number,
    wood: 'grandEbony' | 'grandLacquer' | 'grandOak' | 'teak' | 'woodPanel',
    cloth: 'damask' | 'grandVelvetBlue' | 'grandVelvetGreen' | 'velvet',
): void => {
    const { mesh } = context;
    for (const x of [-half, half])
        for (const z of [-1.15, 1.15]) {
            mesh.sphere(wood, [x, 2.38, z], 0.05, 7);
            mesh.tube(wood, [x, 2.4, z], [x, 2.46, z], 0.008, 4);
            mesh.torus('brass', [x, 1.0, z], 0.05, 0.01, { axis: 'y' });
        }
    for (const z of [-1.15, 1.15]) mesh.box(wood, [-half, 2.25, z - 0.02], [half, 2.3, z + 0.02]);
    for (const x of [-half, half]) mesh.box(wood, [x - 0.02, 2.25, -1.15], [x + 0.02, 2.3, 1.15]);
    for (const z of [-1.2, 1.2]) mesh.box(cloth, [-half - 0.05, 2.18, z - 0.003], [half + 0.05, 2.3, z + 0.003]);
    for (const x of [-half - 0.05, half + 0.05]) mesh.box(cloth, [x - 0.003, 2.18, -1.2], [x + 0.003, 2.3, 1.2]);
    for (const x of [-half, half]) mesh.torus('gold', [x, 1.25, -0.7], 0.05, 0.008, { axis: 'z' });
};

/** A four-poster's frame round a bed: tall turned posts and a tester of cloth, hung with curtains tied back. Draw the bed itself inside it. */
export const addCanopyFrame = (context: ChunkContext, placement: PropPlacement, half = 1.0): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(finewoods);
        const cloth = random.pick(['velvet', 'grandVelvetGreen', 'grandVelvetBlue', 'damask'] as const);
        for (const x of [-half, half])
            for (const z of [-1.15, 1.15]) {
                mesh.lathe(
                    wood,
                    [x, 0, z],
                    [
                        [0, 0],
                        [0.06, 0],
                        [0.04, 0.3],
                        [0.07, 0.5],
                        [0.04, 0.8],
                        [0.04, 2.2],
                        [0.06, 2.3],
                        [0, 2.3],
                    ],
                    8,
                );
            }
        mesh.box(cloth, [-half - 0.05, 2.3, -1.2], [half + 0.05, 2.35, 1.2]);
        for (const x of [-half, half]) mesh.box(cloth, [x - 0.02, 1.2, -1.15], [x + 0.02, 2.3, -0.7]);
        context.withDetail('canopyFrameFittings', () => drawCanopyFrameDetails(context, half, wood, cloth));
    });

/** The finer parts of a bunk bed, drawn only where detail allows. */
const drawBunkBedDetails = (
    context: ChunkContext,
    wood: 'grandOak' | 'metalDark' | 'woodPanel',
    cover: 'fabric' | 'grandVelvetBlue' | 'linen' | 'quilt',
): void => {
    const { mesh } = context;
    for (const z of [1.0, 1.06]) mesh.box(wood, [0.5, 0.1, z], [0.56, 1.4, z + 0.02]);
    for (const [x, z] of [
        [-0.5, -1.0],
        [0.5, -1.0],
        [-0.5, 1.0],
        [0.5, 1.0],
    ] as Vec2[])
        mesh.sphere(wood, [x, 1.83, z], 0.05, 6);
    for (const y of [0.35, 1.25]) {
        for (let slat = 0; slat < 5; slat++)
            mesh.box(wood, [-0.48, y - 0.03, -0.9 + slat * 0.45], [0.48, y, -0.84 + slat * 0.45]);
        mesh.tube(cover, [-0.46, y + 0.2, -0.95], [-0.46, y + 0.2, 0.95], 0.008, 4);
        mesh.tube(cover, [0.46, y + 0.2, -0.95], [0.46, y + 0.2, 0.95], 0.008, 4);
        mesh.tube(cover, [-0.46, y + 0.2, 0.95], [0.46, y + 0.2, 0.95], 0.008, 4);
    }
    mesh.box(wood, [0.5, 1.3, 0.2], [0.54, 1.65, 1.0]);
    mesh.tube(wood, [-0.5, 1.65, 0.2], [-0.5, 1.65, 1.0], 0.012, 5);
};

/** A bunk bed, two beds one over the other with a ladder at the foot, along z with its head at -z: for a dormitory, or a child's room. */
export const addBunkBed = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['grandOak', 'woodPanel', 'metalDark'] as const);
        const cover = random.pick(['quilt', 'fabric', 'grandVelvetBlue', 'linen'] as const);
        for (const x of [-0.5, 0.5])
            for (const z of [-1.0, 1.0]) mesh.box(wood, [x - 0.04, 0, z - 0.04], [x + 0.04, 1.8, z + 0.04]);
        for (const y of [0.35, 1.25]) {
            mesh.box(wood, [-0.5, y, -1.0], [0.5, y + 0.06, 1.0]);
            mesh.roundedBox(cover, [-0.46, y + 0.06, -0.95], [0.46, y + 0.2, 0.95], 0.04, 1);
            mesh.box(wood, [-0.5, y + 0.06, -1.0], [0.5, y + 0.4, -0.96]);
        }
        mesh.box(wood, [-0.5, 1.4, 0.2], [-0.46, 1.65, 1.0]);
        for (let rung = 0; rung < 5; rung++)
            mesh.box(wood, [0.5, 0.2 + rung * 0.24, 1.0], [0.56, 0.24 + rung * 0.24, 1.08]);
        context.withDetail('bunkBedFittings', () => drawBunkBedDetails(context, wood, cover));
        context.addBoxCollider({ x0: -0.56, z0: -1.05, x1: 0.56, z1: 1.1 });
        context.addSurface({ x0: -0.4, z0: -0.8, x1: 0.4, z1: 0.8 }, 0.55, 'bed');
    });

/** The finer parts of a wicker chair, drawn only where detail allows. */
const drawWickerChairDetails = (context: ChunkContext, cane: 'grandCanvas' | 'grandWickerPale' | 'teak'): void => {
    const { mesh } = context;
    for (const y of [0.55, 0.7, 0.85, 1.0]) mesh.tube(cane, [-0.33, y, -0.19], [0.33, y, -0.19], 0.008, 4);
    for (const [x, z] of [
        [-0.25, -0.25],
        [0.25, -0.25],
        [-0.25, 0.25],
        [0.25, 0.25],
    ] as Vec2[]) {
        mesh.cylinder(cane, [x, z], 0.026, [0.08, 0.1], { segments: 6 });
    }
    for (const side of [-1, 1]) {
        mesh.sphere(cane, [side * 0.3, 0.64, 0.25], 0.03, 5);
        mesh.tube(cane, [side * 0.3, 0.42, 0.25], [side * 0.3, 0.58, 0.25], 0.012, 4);
    }
    mesh.tube(cane, [-0.28, 0.3, 0.28], [0.28, 0.3, 0.28], 0.01, 4);
    mesh.tube(cane, [-0.28, 0.24, 0.28], [0.28, 0.24, 0.28], 0.01, 4);
    mesh.sphere('fabricDark', [0, 0.505, 0.0], 0.012, 4);
};

/** A wicker armchair for a conservatory, facing +z: a tall fan back of woven cane, a cushion, a round wicker table beside it now and then. */
export const addWickerChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const cane = random.pick(['grandWickerPale', 'grandWickerPale', 'teak', 'grandCanvas'] as const);
        mesh.roundedBox(cane, [-0.28, 0.25, -0.28], [0.28, 0.42, 0.28], 0.04, 1);
        for (const [x, z] of [
            [-0.25, -0.25],
            [0.25, -0.25],
            [-0.25, 0.25],
            [0.25, 0.25],
        ] as Vec2[])
            mesh.tube(cane, [x, 0, z], [x, 0.3, z], 0.02, 5);
        mesh.torus(cane, [0, 0.45, -0.22], 0.34, 0.03, { axis: 'z', arc: Math.PI, turn: 0 });
        mesh.disc(cane, [0, -0.25], [0.01, 0.01], 0.001);
        mesh.roundedBox(cane, [-0.33, 0.42, -0.3], [0.33, 1.1, -0.2], 0.1, 2);
        for (const x of [-0.3, 0.3]) mesh.roundedBox(cane, [x - 0.03, 0.42, -0.25], [x + 0.03, 0.62, 0.25], 0.02, 1);
        mesh.roundedBox(random.pick(covers), [-0.22, 0.42, -0.2], [0.22, 0.5, 0.24], 0.03, 1);
        context.withDetail('wickerChairFittings', () => drawWickerChairDetails(context, cane));
        context.addBoxCollider({ x0: -0.34, z0: -0.32, x1: 0.34, z1: 0.3 });
        context.addSeat([0, 0.5, 0.02]);
    });
