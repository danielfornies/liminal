import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** Dark woods and lacquers a fine piece of furniture is made in. */
const finewoods = ['grandEbony', 'grandEbony', 'woodPanel', 'teak', 'grandOak', 'grandLacquer'] as const;

/** Soft covers for seats and benches. */
const covers = ['velvet', 'grandVelvetGreen', 'grandVelvetBlue', 'damask', 'grandLeather', 'fabricDark'] as const;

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
        context.addBoxCollider({ x0: -0.8, z0: -2.15, x1: 0.8, z1: 0.8 });
        context.addBoxCollider({ x0: -0.25, z0: 0.95, x1: 0.35, z1: 1.45 });
        context.addSeat([0.05, 0.52, 1.2], { backless: true });
    });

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
        context.addBoxCollider({ x0: -0.35, z0: -0.25, x1: 0.4, z1: 0.3 });
    });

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
        context.addBoxCollider({ x0: -half, z0: -0.22, x1: half, z1: 0.22 });
    });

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
        for (let chair = 0; chair < chairs; chair++) {
            const angle = (chair / 4) * Math.PI * 2 + random.range(-0.15, 0.15);
            const [x, z] = [Math.sin(angle) * 0.85, Math.cos(angle) * 0.85];
            mesh.roundedBox(random.pick(covers), [x - 0.2, 0.4, z - 0.2], [x + 0.2, 0.46, z + 0.2], 0.02, 1);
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
        context.addCircleCollider([0, 0], 0.52);
    });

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
        context.addBoxCollider({ x0: -0.3, z0: -0.1, x1: 0.3, z1: 0.3 });
    });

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
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.4, x1: half + 0.05, z1: 0.45 });
    });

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
        context.addBoxCollider({ x0: -half, z0: -0.27, x1: half, z1: 0.27 });
    });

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
        mesh.sphere('leaf', [0.03, height - crown * 0.6, 0], crown * 0.62, 10);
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
        }
        context.addBoxCollider({ x0: -0.5, z0: -0.3, x1: 0.5, z1: 0.3 }, { top: 0.4 });
    });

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
    });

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
        context.addBoxCollider({ x0: -0.56, z0: -1.05, x1: 0.56, z1: 1.1 });
        context.addSurface({ x0: -0.4, z0: -0.8, x1: 0.4, z1: 0.8 }, 0.55, 'bed');
    });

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
        context.addBoxCollider({ x0: -0.34, z0: -0.32, x1: 0.34, z1: 0.3 });
        context.addSeat([0, 0.5, 0.02]);
    });
