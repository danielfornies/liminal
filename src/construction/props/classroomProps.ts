import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { stud } from '../elements/fixings';

/** The plastics a pupil's chair is moulded in. */
const chairPlastics = ['plasticRed', 'plasticYellow', 'paintBlue', 'enamelGreen', 'plasticBeige'] as const;

const pennantColours = [
    'paintRed',
    'paintYellow',
    'paintBlue',
    'enamelGreen',
    'toyPink',
    'schoolDadoOrange',
    'toyTeal',
] as const satisfies MaterialKey[];

/** The make of a pupil's desk and chair, by the age of the school that bought it. */
export type DeskKind = 'iron' | 'paired' | 'single' | 'seminar' | 'exam';

/**
 * A pupil's chair facing +z in `placement`: a moulded plastic seat and back on four steel legs, or a plain wooden one.
 * Nobody is offered the seat.
 */
const drawChairFrame = (
    context: ChunkContext,
    placement: PropPlacement,
    kind: 'moulded' | 'wooden',
    shell: MaterialKey,
    isPlain = false,
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const frame = kind === 'wooden' ? 'deskOak' : 'metalPaint';
        mesh.box(kind === 'wooden' ? 'deskOak' : shell, [-0.2, 0.43, -0.2], [0.2, 0.46, 0.2]);
        mesh.box(kind === 'wooden' ? 'deskOak' : shell, [-0.19, 0.62, -0.22], [0.19, 0.88, -0.19]);
        for (const dx of [-0.17, 0.17]) {
            mesh.tube(frame, [dx, 0, 0.17], [dx, 0.43, 0.17], 0.012, 4);
            mesh.tube(frame, [dx, 0, -0.17], [dx, 0.62, -0.2], 0.012, 4);
        }
        if (isPlain) return;

        context.withDetail(
            'pupil chair',
            () => {
                const seat = kind === 'wooden' ? 'deskOak' : shell;
                mesh.box(seat, [-0.2, 0.405, 0.185], [0.2, 0.432, 0.205], ['top']);
                mesh.box('darkPaint', [-0.05, 0.8, -0.191], [0.05, 0.835, -0.187], ['n']);
                mesh.box(frame, [-0.17, 0.2, -0.186], [0.17, 0.215, -0.176], ['w', 'e']);
                for (const dx of [-0.17, 0.17])
                    for (const dz of [-0.17, 0.17])
                        mesh.box('darkPaint', [dx - 0.016, 0, dz - 0.016], [dx + 0.016, 0.03, dz + 0.016], ['bottom']);
                for (const dx of [-0.15, 0.15])
                    mesh.box(frame, [dx - 0.008, 0.672, -0.19], [dx + 0.008, 0.688, -0.186], ['n']);
            },
            true,
        );
    });

/** A pupil's chair at (`x`, `z`) of the current frame, its seat offered to anyone who wants to sit. */
const drawChair = (
    context: ChunkContext,
    [x, z]: Vec2,
    kind: 'moulded' | 'wooden',
    shell: MaterialKey,
    yaw = 0,
): void => {
    const placement: PropPlacement = { position: [x, z], turns: 0, pose: { yaw } };
    drawChairFrame(context, placement, kind, shell);
    context.withFrame(placement, () => context.addSeat([0, 0.46, 0.02], { span: 0 }));
};

/** A pupil's chair gone over backwards, its legs in the air before it, turned a little by `yaw`. */
const drawFallenChair = (
    context: ChunkContext,
    placement: PropPlacement,
    kind: 'moulded' | 'wooden',
    shell: MaterialKey,
    yaw: number,
): void =>
    drawChairFrame(
        context,
        { ...placement, elevation: 0.22, pose: { pitch: -Math.PI / 2, yaw } },
        kind,
        shell,
        kind === 'moulded',
    );

/** An exam chair on its back, where someone got up too fast. */
export const addFallenExamChair = (context: ChunkContext, placement: PropPlacement): void =>
    drawFallenChair(context, placement, 'moulded', 'paintBlue', 0.35);

/** A plain wooden chair on its back in a room it is not from, where water put it down. */
export const addStrandedChair = (context: ChunkContext, placement: PropPlacement, yaw: number): void => {
    drawFallenChair(context, placement, 'wooden', 'deskOak', yaw);
    context.withFrame(placement, () =>
        context.addBoxCollider({ x0: -0.26, z0: -0.42, x1: 0.26, z1: 0.42 }, { top: 0.45 }),
    );
};

/**
 * A single exam table set out exactly like every other: the same top, the same chair squared up to it unless `hasChair`
 * is off, and one paper lying straight on it.
 */
const drawExamDesk = (context: ChunkContext, hasChair: boolean): void => {
    const { mesh } = context;
    const [half, deep] = [0.31, 0.25];
    mesh.box('birch', [-half, 0.72, -deep], [half, 0.755, deep]);
    for (const x of [-half + 0.05, half - 0.05]) {
        for (const z of [-deep + 0.05, deep - 0.05]) mesh.tube('metalPaint', [x, 0, z], [x, 0.72, z], 0.016, 4);
        mesh.tube('metalPaint', [x, 0.12, -deep + 0.05], [x, 0.12, deep - 0.05], 0.011, 4);
    }
    mesh.level('plasticWhite', { x0: -0.105, z0: -0.14, x1: 0.105, z1: 0.157 }, 0.757);
    context.withDetail(
        'exam paper',
        () => {
            mesh.level('darkPaint', { x0: -0.06, z0: 0.11, x1: 0.06, z1: 0.125 }, 0.758);
            for (let line = 0; line < 4; line++)
                mesh.level(
                    'metalDark',
                    { x0: -0.08, z0: 0.06 - line * 0.05, x1: 0.08, z1: 0.064 - line * 0.05 },
                    0.758,
                );
        },
        true,
    );
    if (hasChair) drawChairFrame(context, { position: [0, -0.4], turns: 0 }, 'moulded', 'paintBlue', true);
    context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep }, { top: 0.76 });
    if (hasChair) context.addSeat([0, 0.46, -0.38], { span: 0 });
};

/**
 * Pupils' chairs of one colour stood each on the seat of the last up to `height`, leaning one way and then another as
 * they go. The last of them is out of reach of anyone who could have put it there.
 */
export const addChairTower = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const shell = random.pick(chairPlastics);
        const lean = random.range(0, Math.PI * 2);
        for (let elevation = 0; elevation + 0.9 < height; elevation += 0.46) {
            const sway = Math.sin(elevation * 0.55) * Math.min(elevation * 0.06, 0.3);
            drawChairFrame(
                context,
                {
                    position: polarOffset(lean, sway),
                    turns: 0,
                    elevation,
                    pose: { yaw: elevation * 0.9 + random.range(-0.25, 0.25) },
                },
                'moulded',
                shell,
            );
        }
        context.addCircleCollider([0, 0], 0.4);
    });

/** What hangs under a pupil's desk top and shows its use: a wire shelf for books, a dark edge band, a pencil groove, feet. */
const drawPupilDeskFittings = (
    context: ChunkContext,
    half: number,
    [back, front]: Vec2,
    legs: readonly number[],
    places: number,
): void => {
    const { mesh, random } = context;
    mesh.box('darkPaint', [-half + 0.004, 0.728, front - 0.002], [half - 0.004, 0.747, front + 0.002], ['n']);
    mesh.box('darkPaint', [-half + 0.004, 0.728, back - 0.002], [half - 0.004, 0.747, back + 0.002], ['s']);
    for (const x of legs)
        for (const z of [front - 0.06, back + 0.06])
            mesh.box('darkPaint', [x - 0.02, 0, z - 0.02], [x + 0.02, 0.04, z + 0.02], ['bottom']);
    for (let place = 0; place < places; place++) {
        const [x0, x1] = [-half + (place * half * 2) / places + 0.09, -half + ((place + 1) * half * 2) / places - 0.09];
        mesh.box('metalPaint', [x0, 0.61, back + 0.05], [x1, 0.618, front - 0.08], ['w']);
        mesh.box('metalPaint', [x0, 0.618, front - 0.09], [x1, 0.65, front - 0.08], ['bottom']);
        for (const x of [x0, x1])
            mesh.box('metalPaint', [x - 0.005, 0.61, back + 0.05], [x + 0.005, 0.72, back + 0.07], ['top']);
        mesh.box('darkPaint', [x0 + 0.05, 0.7552, front - 0.07], [x1 - 0.05, 0.7562, front - 0.055], ['bottom']);
        if (random.chance(0.6))
            mesh.box(
                random.pick(['paintBlue', 'paintRed', 'paintYellow', 'plasticWhite'] as const),
                [x0 + 0.04, 0.618, back + 0.09],
                [x0 + 0.27, 0.618 + random.range(0.02, 0.06), front - 0.12],
                ['bottom'],
            );
    }
};

/**
 * A pupils' desk facing +z, the board and the teacher's way, with its pupils sitting behind it at -z. Of
 * `kind`: cast-iron double desks with a sloped lid, an inkwell and a bench seat bolted on; a table for two
 * on steel legs with moulded chairs, some pulled out; a single exam table and chair; or a seminar table for
 * `seats` people on a side, with wooden chairs; or an `exam` table set out to a rule, with no chair where `seats` is 0.
 */
export const addPupilDesk = (context: ChunkContext, placement: PropPlacement, kind: DeskKind, seats = 2): void =>
    context.withFrame(placement, () => {
        if (kind === 'exam') {
            drawExamDesk(context, seats > 0);
            return;
        }
        const { mesh, random } = context;
        const width = kind === 'single' ? 0.62 : kind === 'seminar' ? seats * 0.62 : 1.2;
        const half = width / 2;
        const shell = random.pick(chairPlastics);
        const top = random.pick(['laminate', 'birch', 'laminate'] as const);
        if (kind === 'iron') {
            mesh.orientedBox('deskOak', [0, 0.73, 0.05], [width, 0.03, 0.5], [0.12, 0, 0]);
            mesh.box('deskOak', [-half, 0.68, -0.27], [half, 0.7, -0.2]);
            mesh.box('deskOak', [-half, 0.745, 0.28], [half, 0.775, 0.3]);
            for (const x of [-half + 0.02, half - 0.02])
                mesh.box('metalDark', [x - 0.02, 0, -0.22], [x + 0.02, 0.72, 0.3]);
            for (const x of [-half + 0.02, half - 0.02])
                mesh.box('metalDark', [x - 0.02, 0.4, -0.95], [x + 0.02, 0.42, -0.2]);
            mesh.box('deskOak', [-half, 0.42, -0.8], [half, 0.45, -0.5]);
            mesh.box('deskOak', [-half, 0.6, -0.97], [half, 0.7, -0.94]);
            for (const x of [-half + 0.02, half - 0.02])
                mesh.box('metalDark', [x - 0.02, 0, -0.97], [x + 0.02, 0.42, -0.9]);
            for (const x of [-0.3, 0.3]) context.addSeat([x, 0.45, -0.65], { span: 0 });
            context.withDetail('iron-desk', () => {
                for (const x of [-0.3, 0.3])
                    mesh.cylinder('metalDark', [x, 0.12], 0.025, [0.745, 0.76], { segments: 6 });
                mesh.box('metalDark', [-half + 0.02, 0.73, -0.2], [half - 0.02, 0.735, -0.18]);
            });
            context.addBoxCollider({ x0: -half - 0.03, z0: -0.3, x1: half + 0.03, z1: 0.3 }, { top: 0.8 });
            context.addSurface({ x0: -half + 0.05, z0: -0.18, x1: half - 0.05, z1: 0.28 }, 0.75, 'desk');
            return;
        }
        const depth = kind === 'seminar' ? 0.7 : 0.55;
        const [front, back] = [depth / 2, -depth / 2];
        mesh.roundedBox(kind === 'seminar' ? 'deskOak' : top, [-half, 0.72, back], [half, 0.755, front], 0.01, 1);
        const legs = kind === 'seminar' ? [-half + 0.05, half - 0.05] : [-half + 0.06, half - 0.06];
        for (const x of legs) {
            mesh.tube('metalPaint', [x, 0, front - 0.06], [x, 0.72, front - 0.06], 0.017, 4);
            mesh.tube('metalPaint', [x, 0, back + 0.06], [x, 0.72, back + 0.06], 0.017, 4);
            mesh.tube('metalPaint', [x, 0.05, back + 0.06], [x, 0.05, front - 0.06], 0.012, 4);
        }
        mesh.box('metalPaint', [-half + 0.06, 0.2, back + 0.05], [half - 0.06, 0.205, back + 0.07]);
        const count = kind === 'seminar' ? seats : kind === 'single' ? 1 : 2;
        for (let place = 0; place < count; place++) {
            const x = -half + (place + 0.5) * (width / count);
            const out = random.range(-0.02, 0.32);
            drawChair(
                context,
                [x, back - 0.12 - out],
                kind === 'seminar' ? 'wooden' : 'moulded',
                shell,
                random.range(-0.18, 0.18) * (out > 0.15 ? 1 : 0.3),
            );
        }
        context.withDetail('desk-wear', () => {
            if (random.chance(0.4)) mesh.box('plasticWhite', [-0.25, 0.755, -0.1], [-0.05, 0.757, 0.15]);
            if (random.chance(0.25)) mesh.box('paintRed', [0.12, 0.755, 0.1], [0.3, 0.775, 0.2]);
        });
        context.withDetail(
            'desk fittings',
            () => drawPupilDeskFittings(context, half, [back, front], legs, count),
            true,
        );
        context.addBoxCollider({ x0: -half, z0: back, x1: half, z1: front });
        context.addSurface({ x0: -half + 0.03, z0: back + 0.03, x1: half - 0.03, z1: front - 0.03 }, 0.755, 'desk');
    });

/**
 * A raised teacher's platform of oak boards, `size` wide and deep, facing +z, with a tall desk on it the height of a
 * lectern, a stool and a drawer; the front edge has a step.
 */
export const addTeacherPlatform = (context: ChunkContext, placement: PropPlacement, size: Vec2 = [2.6, 1.3]): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [halfX, halfZ] = [size[0] / 2, size[1] / 2];
        mesh.box('officeParquet', [-halfX, 0, -halfZ], [halfX, 0.18, halfZ], ['bottom']);
        mesh.box('deskOak', [-halfX, 0.16, halfZ - 0.015], [halfX, 0.18, halfZ + 0.02]);
        const desk = 0.18;
        mesh.orientedBox('deskOak', [0, desk + 1.0, -0.1], [1.3, 0.03, 0.62], [0.14, 0, 0]);
        mesh.box('deskOak', [-0.62, desk, -0.4], [0.62, desk + 0.98, -0.32]);
        for (const x of [-0.62, 0.58]) mesh.box('deskOak', [x, desk, -0.4], [x + 0.04, desk + 0.98, 0.1]);
        mesh.box('deskOak', [-0.58, desk + 0.5, -0.36], [0.58, desk + 0.52, 0.1]);
        mesh.cylinder('deskOak', [0.9, -0.1], 0.18, [desk + 0.6, desk + 0.64], { segments: 8 });
        mesh.tube('deskOak', [0.9, desk, -0.1], [0.9, desk + 0.6, -0.1], 0.02, 4);
        context.withDetail('platform', () => {
            mesh.box('darkPaint', [-0.3, desk + 1.0, -0.35], [-0.22, desk + 1.08, -0.3]);
            mesh.box('brass', [0.2, desk + 0.97, 0.1], [0.4, desk + 0.99, 0.11]);
        });
        context.addFloorRegion({ x0: -halfX, z0: -halfZ, x1: halfX, z1: halfZ }, 0.18);
        context.addBoxCollider({ x0: -0.64, z0: -0.42, x1: 0.64, z1: 0.12 }, { bottom: 0.18, top: 1.3 });
    });

/** A blackboard on a wooden easel, facing +z: an A-frame of oak with a ledge, a board still marked with the last lesson. */
export const addEaselBoard = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.55, 0.55]) {
            mesh.tube('deskOak', [x, 0, 0.35], [x * 0.9, 1.9, 0.02], 0.025, 4);
            mesh.tube('deskOak', [x, 0, -0.25], [x * 0.9, 1.7, -0.02], 0.02, 4);
        }
        mesh.box('deskOak', [-0.65, 0.95, 0.0], [0.65, 1.0, 0.1]);
        mesh.box('deskOak', [-0.62, 1.0, 0.0], [0.62, 1.98, 0.04]);
        mesh.box('chalkboard', [-0.57, 1.05, 0.04], [0.57, 1.93, 0.045]);
        mesh.box('deskOak', [-0.6, 1.0, 0.1], [0.6, 1.03, 0.15]);
        for (let line = random.integer(2, 5); line > 0; line--)
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.3, 0.3), random.range(1.2, 1.85), 0.047],
                [random.range(0.2, 0.7), 0.012, 0.002],
                [0, 0, random.range(-0.06, 0.06)],
            );
        context.addBoxCollider({ x0: -0.65, z0: -0.27, x1: 0.65, z1: 0.36 }, { top: 2 });
    });

/** A data projector hung from the ceiling on a pole, throwing its lens towards +z. */
export const addProjector = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const top = context.ceilingHeight;
        mesh.tube('metalPaint', [0, top, 0], [0, top - 0.55, 0], 0.02, 4);
        mesh.box('plasticWhite', [-0.15, top - 0.7, -0.15], [0.15, top - 0.55, 0.15]);
        mesh.cylinder('metalDark', [0, 0.16], 0.045, [top - 0.66, top - 0.62], { segments: 8 });
        context.withDetail('projector', () => {
            mesh.box('metalPaint', [-0.09, top - 0.012, -0.09], [0.09, top, 0.09], ['top']);
            mesh.box('metalDark', [-0.05, top - 0.55, -0.05], [0.05, top - 0.535, 0.05]);
            context.mesh.withFrame(
                { position: [0, 0.15], turns: 0, pose: { pitch: Math.PI / 2 } },
                () => {
                    mesh.cylinder('metalDark', [0.03, 0], 0.045, [0, 0.03], { segments: 14 });
                    mesh.cylinder('glass', [0.03, 0], 0.034, [0.03, 0.034], { segments: 12 });
                },
                top - 0.62,
            );
            for (let slat = 0; slat < 5; slat++)
                for (const side of [-1, 1])
                    mesh.box(
                        'metalDark',
                        [side * 0.15, top - 0.67 + slat * 0.02, -0.11],
                        [side * 0.152, top - 0.66 + slat * 0.02, 0.05],
                    );
            stud(mesh, 'plasticWhite', [-0.11, top - 0.58, 0.15], 0.008);
            mesh.tube('darkPaint', [0.06, top - 0.62, -0.15], [0.02, top, -0.02], 0.006, 4);
        });
    });

/** A teaching poster on the wall, facing +z, `width` wide: a coloured sheet in bands of primary colour, such as a map of letters or a chart of the water cycle. */
export const addPoster = (context: ChunkContext, placement: PropPlacement, width = 0.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = width * random.range(1.1, 1.4);
        const base = random.pick(['paintBlue', 'paintYellow', 'enamelGreen', 'paintRed', 'paintCream'] as const);
        mesh.box(base, [-width / 2, 1.2, 0], [width / 2, 1.2 + height, 0.006]);
        for (let band = 0; band < 3; band++)
            mesh.box(
                random.pick(['plasticWhite', 'paintYellow', 'paintRed', 'paintBlue'] as const),
                [-width / 2 + 0.05, 1.2 + 0.08 + band * (height / 3.3), 0.006],
                [width / 2 - 0.05, 1.2 + 0.08 + band * (height / 3.3) + 0.07, 0.008],
            );
        context.withDetail('poster', () => {
            for (const x of [-width / 2 + 0.02, width / 2 - 0.02])
                for (const y of [1.215, 1.185 + height]) stud(mesh, 'chrome', [x, y, 0.008], 0.012);
            for (let line = 0; line < 6; line++)
                mesh.box(
                    'darkPaint',
                    [
                        -width / 2 + 0.07,
                        1.2 + 0.095 + Math.floor(line / 2) * (height / 3.3) + (line % 2) * 0.028,
                        0.008,
                    ],
                    [
                        width / 2 - 0.07 - context.random.range(0.02, width * 0.4),
                        1.2 + 0.107 + Math.floor(line / 2) * (height / 3.3) + (line % 2) * 0.028,
                        0.0095,
                    ],
                    ['n'],
                );
            for (let shape = 0; shape < 3; shape++) {
                const x = (shape - 1) * width * 0.27;
                mesh.orientedBox(
                    context.random.pick(['plasticWhite', 'paintYellow', 'paintRed', 'paintBlue'] as const),
                    [x, 1.2 + height * 0.93, 0.008],
                    [width * 0.13, width * 0.13, 0.003],
                    [0, 0, shape * 0.5],
                );
            }
        });
    });

/**
 * A string of paper pennants hung across `length`, centred on the frame's origin along x, sagging a little between its
 * ends and `height` up, each a triangle point-down in a bright colour, painted on both sides: a welcome banner over a
 * primary classroom.
 */
export const addBunting = (context: ChunkContext, placement: PropPlacement, length: number, height = 2.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const count = Math.floor(length / 0.28);
        const sag = (along: number) => Math.sin((along / length) * Math.PI) * 0.18;
        mesh.tube('plasticWhite', [-length / 2, height, 0], [0, height - 0.18, 0], 0.004, 3);
        mesh.tube('plasticWhite', [0, height - 0.18, 0], [length / 2, height, 0], 0.004, 3);
        for (let flag = 0; flag < count; flag++) {
            const along = (flag + 0.5) * (length / count) - length / 2;
            const top = height - sag(along + length / 2) - 0.01;
            const sway = random.range(-0.04, 0.04);
            const colour = random.pick(pennantColours);
            const corners: [Vec3, Vec3, Vec3] = [
                [along - 0.1, top, 0],
                [along + 0.1, top, 0],
                [along + sway, top - 0.25, 0],
            ];
            mesh.triangle(colour, corners, [0, 0, 1]);
            mesh.triangle(colour, corners, [0, 0, -1]);
        }
    });
