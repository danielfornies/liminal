import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** The bright paints and plastics of a modern primary school's walls and furniture. */
export const brightColours = [
    'schoolDadoOrange',
    'schoolDadoBlue',
    'schoolDadoYellow',
    'paintRed',
    'enamelGreen',
    'toyPink',
    'toyTeal',
] as const satisfies MaterialKey[];

/** How a group of tables is laid out and what its pupils sit on. */
export type TableGroupKind = 'six' | 'ring' | 'kidney' | 'sled';

/** The floor a group of each kind needs, `[width, depth]` in metres, chairs pulled out included. */
export const tableGroupFootprints: Record<TableGroupKind, Vec2> = {
    six: [2.6, 2.4],
    ring: [2.4, 2.4],
    kidney: [2.3, 2.4],
    sled: [1.6, 1.4],
};

const facing = ([x, z]: Vec2): number => Math.atan2(-x, -z);

type SeatStyle = 'shell' | 'whiteShell' | 'sled' | 'mushroom';

/** A pupil's seat at `position` of the current frame, turned `yaw` about the vertical: its front is the way it faces. */
const drawSeat = (context: ChunkContext, position: Vec2, yaw: number, style: SeatStyle, colour: MaterialKey): void =>
    context.withFrame({ position, turns: 0, pose: { yaw } }, () => {
        const { mesh } = context;
        if (style === 'mushroom') {
            mesh.cylinder(colour, [0, 0], 0.03, [0, 0.3], { segments: 6 });
            mesh.cylinder(colour, [0, 0], 0.15, [0.3, 0.34], { segments: 10, topRadius: 0.17 });
            context.addSeat([0, 0.34, 0], { span: 0 });
            return;
        }
        const frame = style === 'whiteShell' ? 'chrome' : 'metalPaint';
        const seat: MaterialKey = style === 'whiteShell' ? 'schoolDadoOrange' : colour;
        const back: MaterialKey = style === 'whiteShell' ? 'plasticWhite' : colour;
        mesh.roundedBox(seat, [-0.2, 0.42, -0.2], [0.2, 0.46, 0.2], 0.012, 1);
        mesh.roundedBox(back, [-0.19, 0.58, -0.235], [0.19, 0.86, -0.2], 0.014, 1);
        if (style === 'sled')
            for (const x of [-0.17, 0.17]) {
                mesh.tube(frame, [x, 0.02, 0.2], [x, 0.02, -0.22], 0.011, 4);
                mesh.tube(frame, [x, 0.02, 0.2], [x, 0.42, 0.17], 0.011, 4);
                mesh.tube(frame, [x, 0.02, -0.22], [x, 0.58, -0.22], 0.011, 4);
            }
        else
            for (const x of [-0.17, 0.17]) {
                mesh.tube(frame, [x, 0, 0.17], [x, 0.42, 0.17], 0.012, 4);
                mesh.tube(frame, [x, 0, -0.17], [x, 0.58, -0.22], 0.012, 4);
            }
        context.addSeat([0, 0.46, 0.02], { span: 0 });
    });

const tableLegs = (context: ChunkContext, [x, z]: Vec2, [halfX, halfZ]: Vec2, finish: MaterialKey): void => {
    for (const dx of [-1, 1])
        for (const dz of [-1, 1])
            context.mesh.tube(
                finish,
                [x + dx * (halfX - 0.06), 0, z + dz * (halfZ - 0.06)],
                [x + dx * (halfX - 0.06), 0.7, z + dz * (halfZ - 0.06)],
                0.018,
                4,
            );
};

/** Tables of 1.2 by 0.6 m pushed into a block of four, six pupils round it on shell chairs in red or blue. */
const sixTables = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const top = random.pick(['laminate', 'birch', 'plasticWhite'] as const);
    const edge = random.pick(brightColours);
    const chair = random.pick(['paintRed', 'schoolDadoBlue'] as const);
    for (const x of [-0.6, 0.6])
        for (const z of [-0.3, 0.3]) {
            mesh.roundedBox(top, [x - 0.6, 0.7, z - 0.3], [x + 0.6, 0.735, z + 0.3], 0.008, 1);
            mesh.box(edge, [x - 0.6, 0.69, z - 0.3], [x + 0.6, 0.7, z + 0.3]);
            tableLegs(context, [x, z], [0.6, 0.3], 'metalPaint');
        }
    for (let place = 0; place < 3; place++) {
        const x = (place - 1) * 0.8;
        for (const z of [-1, 1])
            drawSeat(context, [x, z * (0.3 + 0.44 + random.range(0, 0.18))], z < 0 ? 0 : Math.PI, 'shell', chair);
    }
    context.addBoxCollider({ x0: -1.2, z0: -0.6, x1: 1.2, z1: 0.6 });
    context.addSurface({ x0: -1.2, z0: -0.6, x1: 1.2, z1: 0.6 }, 0.735, 'desk');
};

/** Six trapezoid tables fitted into a hexagon with a hole at its middle, a white shell chair on an orange seat at each. */
const trapezoidRing = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const top = random.pick(['laminate', 'birch', 'schoolDadoYellow'] as const);
    for (let table = 0; table < 6; table++) {
        const angle = (table / 6) * Math.PI * 2;
        const [sx, sz] = [Math.sin(angle), Math.cos(angle)];
        mesh.orientedBox(top, [sx * 0.62, 0.7, sz * 0.62], [0.64, 0.04, 0.54], [0, angle, 0]);
        mesh.tube('chrome', [sx * 0.62, 0, sz * 0.62], [sx * 0.62, 0.68, sz * 0.62], 0.02, 5);
        drawSeat(context, [sx * 1.08, sz * 1.08], facing([sx, sz]), 'whiteShell', 'plasticWhite');
    }
    context.addBoxCollider({ x0: -0.9, z0: -0.9, x1: 0.9, z1: 0.9 });
};

/** A curved table top of `thickness` m at `height`: the band between radii `inner` and `outer` about `centre`, over `from` to `to` radians. */
const arcTable = (
    context: ChunkContext,
    material: MaterialKey,
    centre: Vec2,
    radii: Vec2,
    span: Vec2,
    sign: 1 | -1,
): void => {
    const { mesh } = context;
    const steps = 8;
    const point = (radius: number, angle: number, height: number): Vec3 => [
        centre[0] + radius * Math.sin(angle),
        height,
        centre[1] - sign * radius * Math.cos(angle),
    ];
    for (let step = 0; step < steps; step++) {
        const [a, b] = [
            span[0] + ((span[1] - span[0]) * step) / steps,
            span[0] + ((span[1] - span[0]) * (step + 1)) / steps,
        ];
        mesh.quad(
            material,
            [point(radii[0], a, 0.72), point(radii[1], a, 0.72), point(radii[1], b, 0.72), point(radii[0], b, 0.72)],
            [0, 1, 0],
        );
        for (const radius of radii) {
            const outward = radius === radii[1] ? 1 : -1;
            const mid = (a + b) / 2;
            mesh.quad(
                material,
                [point(radius, a, 0.68), point(radius, b, 0.68), point(radius, b, 0.72), point(radius, a, 0.72)],
                [outward * Math.sin(mid), 0, -sign * outward * Math.cos(mid)],
            );
        }
    }
    for (const angle of [span[0] + 0.1, span[1] - 0.1])
        mesh.tube(
            'metalPaint',
            point((radii[0] + radii[1]) / 2, angle, 0),
            point((radii[0] + radii[1]) / 2, angle, 0.7),
            0.018,
            4,
        );
};

/** Two wave tables in orange and green curved away from each other, a mushroom stool for each place on their hollow sides. */
const kidneyTables = (context: ChunkContext): void => {
    const { random } = context;
    const tops = random.pick([
        ['schoolDadoOrange', 'enamelGreen'],
        ['enamelGreen', 'schoolDadoOrange'],
    ] as const);
    const stools = random.pick(['schoolDadoOrange', 'enamelGreen', 'schoolDadoBlue'] as const);
    for (const [table, material] of tops.entries()) {
        const sign = table === 0 ? 1 : -1;
        const centre: Vec2 = [0, sign * 1.5];
        arcTable(context, material, centre, [0.75, 1.25], [-0.8, 0.8], sign);
        for (const angle of [-0.7, 0, 0.7]) {
            const radius = 0.5;
            const spot: Vec2 = [Math.sin(angle) * radius, sign * 1.5 - sign * radius * Math.cos(angle)];
            drawSeat(context, spot, Math.atan2(Math.sin(angle), -sign * Math.cos(angle)), 'mushroom', stools);
        }
    }
    context.addBoxCollider({ x0: -0.9, z0: -0.75, x1: 0.9, z1: 0.75 });
};

/** One table for two with a chair either side of its front, on sled bases of bent tube. */
const sledPair = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const top = random.pick(['laminate', 'birch'] as const);
    const chair = random.pick(['schoolDadoBlue', 'paintRed', 'schoolDadoYellow', 'enamelGreen'] as const);
    mesh.roundedBox(top, [-0.6, 0.7, -0.3], [0.6, 0.735, 0.3], 0.008, 1);
    tableLegs(context, [0, 0], [0.6, 0.3], 'metalPaint');
    for (const x of [-0.3, 0.3]) drawSeat(context, [x, -0.5 - random.range(0, 0.2)], 0, 'sled', chair);
    context.addBoxCollider({ x0: -0.6, z0: -0.3, x1: 0.6, z1: 0.3 });
    context.addSurface({ x0: -0.58, z0: -0.28, x1: 0.58, z1: 0.28 }, 0.735, 'desk');
};

const groups: Record<TableGroupKind, (context: ChunkContext) => void> = {
    six: sixTables,
    ring: trapezoidRing,
    kidney: kidneyTables,
    sled: sledPair,
};

/** A group of pupils' tables of a modern primary classroom, centred on the frame's origin: see {@link TableGroupKind}. */
export const addTableGroup = (context: ChunkContext, placement: PropPlacement, kind: TableGroupKind): void =>
    context.withFrame(placement, () => groups[kind](context));

/** An interactive screen on the wall, facing +z, `width` wide: a lit panel in a white frame with a pen tray and a small speaker either side. */
export const addInteractiveScreen = (context: ChunkContext, placement: PropPlacement, width = 1.9): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        mesh.box('plasticWhite', [-half - 0.1, 0.95, 0], [half + 0.1, 0.99, 0.04]);
        mesh.box('plasticWhite', [-half - 0.1, 0.95, 0], [half + 0.1, 2.0, 0.01]);
        mesh.box('metalDark', [-half, 0.99, 0.01], [half, 1.95, 0.05]);
        mesh.box(random.chance(0.7) ? 'screenGlow' : 'screen', [-half + 0.04, 1.03, 0.05], [half - 0.04, 1.91, 0.054]);
        mesh.box('plasticWhite', [-half - 0.1, 2.0, 0], [half + 0.1, 2.06, 0.05]);
        for (const x of [-half - 0.06, half + 0.06])
            mesh.box('metalDark', [x - 0.03, 1.3, 0.04], [x + 0.03, 1.7, 0.07]);
    });

/**
 * A board of children's paintings on the wall, facing +z, `width` wide: a bright border, a sheet of backing paper
 * and a grid of small paintings, each a white sheet with blocks and a sun of colour.
 */
export const addPaintingBoard = (context: ChunkContext, placement: PropPlacement, width = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const border = random.pick(brightColours);
        const sheet = random.pick(['toyYellow', 'paintCream', 'toyWhite', 'toyPink'] as const);
        mesh.box(border, [-half - 0.05, 0.85, 0], [half + 0.05, 1.95, 0.016]);
        mesh.box(sheet, [-half, 0.9, 0.016], [half, 1.9, 0.02]);
        const columns = Math.max(2, Math.floor(width / 0.42));
        for (let column = 0; column < columns; column++)
            for (let row = 0; row < 3; row++) {
                const x = -half + 0.1 + (column + 0.5) * ((width - 0.2) / columns);
                const y = 0.98 + row * 0.3;
                mesh.box('plasticWhite', [x - 0.16, y, 0.02], [x + 0.16, y + 0.25, 0.0225]);
                mesh.box(random.pick(brightColours), [x - 0.14, y + 0.02, 0.0225], [x + 0.02, y + 0.15, 0.025]);
                mesh.box(random.pick(brightColours), [x - 0.02, y + 0.09, 0.025], [x + 0.14, y + 0.23, 0.0275]);
                if (random.chance(0.6))
                    mesh.box(
                        random.pick(['toyYellow', 'toyRed', 'toyPink'] as const),
                        [x - 0.12, y + 0.16, 0.0275],
                        [x - 0.06, y + 0.22, 0.03],
                    );
            }
    });

/** A strip of children's portraits along the top of a wall, facing +z, `length` long: a square of coloured card each with a face, hair and shoulders. */
export const addPortraitStrip = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const count = Math.floor(length / 0.27);
        for (let portrait = 0; portrait < count; portrait++) {
            const x = (portrait - (count - 1) / 2) * (length / count);
            mesh.box(random.pick(brightColours), [x - 0.11, 2.1, 0], [x + 0.11, 2.34, 0.008]);
            mesh.box(
                random.pick(['toyBlue', 'toyGreen', 'toyRed', 'toyYellow'] as const),
                [x - 0.085, 2.1, 0.008],
                [x + 0.085, 2.16, 0.012],
            );
            context.withDetail('portraits', () => {
                const skin = random.pick(['plasticBeige', 'toyBrick', 'paintCream', 'schoolDadoYellow'] as const);
                mesh.ellipsoid(skin, [x, 2.24, 0.012], [0.05, 0.06, 0.006], [0, 0, 1], 0, 6);
                mesh.box(
                    random.pick(['metalDark', 'toyBrick', 'schoolDadoYellow', 'rubber'] as const),
                    [x - 0.052, 2.27, 0.008],
                    [x + 0.052, 2.31, 0.016],
                );
            });
        }
    });

/** A frieze of letters or numbers along a wall, facing +z, `length` long: a row of coloured squares each with a white mark. */
export const addFrieze = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const count = Math.floor(length / 0.2);
        const height = random.range(1.9, 2.05);
        for (let tile = 0; tile < count; tile++) {
            const x = (tile - (count - 1) / 2) * (length / count);
            mesh.box(
                brightColours[tile % brightColours.length],
                [x - 0.09, height, 0],
                [x + 0.09, height + 0.19, 0.006],
            );
            mesh.box('plasticWhite', [x - 0.035, height + 0.03, 0.006], [x - 0.01, height + 0.16, 0.0085]);
            mesh.box(
                'plasticWhite',
                [x - 0.035, height + 0.03 + (tile % 2) * 0.09, 0.006],
                [x + 0.045, height + 0.055 + (tile % 2) * 0.09, 0.0085],
            );
        }
    });

/** A tray unit on castors, facing +z: a frame of birch with two rows of shallow trays in bright plastic, `columns` across. */
export const addTrayUnit = (context: ChunkContext, placement: PropPlacement, columns = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = (columns * 0.38) / 2;
        mesh.box('birch', [-half, 0.08, 0], [-half + 0.02, 0.98, 0.45]);
        mesh.box('birch', [half - 0.02, 0.08, 0], [half, 0.98, 0.45]);
        mesh.box('birch', [-half, 0.08, 0.43], [half, 0.98, 0.45]);
        mesh.box('birch', [-half, 0.96, 0], [half, 0.99, 0.46]);
        for (let column = 0; column < columns; column++)
            for (let row = 0; row < 6; row++)
                mesh.box(
                    random.pick(brightColours),
                    [-half + 0.03 + column * 0.38, 0.12 + row * 0.14, 0.4],
                    [-half + 0.37 + column * 0.38, 0.24 + row * 0.14, 0.46],
                );
        for (const x of [-half + 0.05, half - 0.05])
            for (const z of [0.06, 0.4]) mesh.cylinder('rubber', [x, z], 0.03, [0, 0.08], { segments: 6 });
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.46 }, { top: 1.0 });
    });

/** A beanbag on the floor, `size` across, squashed where someone sat, in a bright fabric. */
export const addBeanbag = (context: ChunkContext, placement: PropPlacement, size = 0.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour = random.pick([
            'paintRed',
            'schoolDadoBlue',
            'schoolDadoOrange',
            'enamelGreen',
            'toyPink',
        ] as const);
        mesh.ellipsoid(
            colour,
            [0, size * 0.28, 0],
            [size / 2, size * 0.3, size / 2],
            [0, 1, 0],
            random.range(0, 3),
            10,
        );
        context.addBoxCollider({ x0: -size / 2, z0: -size / 2, x1: size / 2, z1: size / 2 }, { top: size * 0.5 });
    });

/** A computer bench against a wall, facing +z, with `count` flat monitors, keyboards and chairs pushed under it. */
export const addComputerBench = (context: ChunkContext, placement: PropPlacement, count = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const length = count * 0.8;
        const half = length / 2;
        mesh.roundedBox('laminate', [-half, 0.72, 0], [half, 0.755, 0.65], 0.008, 1);
        for (const x of [-half + 0.04, half - 0.04]) mesh.box('metalPaint', [x - 0.02, 0, 0.04], [x + 0.02, 0.72, 0.6]);
        for (let place = 0; place < count; place++) {
            const x = -half + (place + 0.5) * 0.8;
            mesh.box('metalDark', [x - 0.25, 0.9, 0.22], [x + 0.25, 1.2, 0.25]);
            mesh.box(random.chance(0.6) ? 'screenGlow' : 'screen', [x - 0.23, 0.92, 0.25], [x + 0.23, 1.18, 0.252]);
            mesh.box('metalDark', [x - 0.03, 0.755, 0.2], [x + 0.03, 0.9, 0.26]);
            mesh.box('plasticBeige', [x - 0.2, 0.755, 0.34], [x + 0.2, 0.77, 0.5]);
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.65 }, { top: 1.2 });
        context.addSurface({ x0: -half, z0: 0, x1: half, z1: 0.65 }, 0.755, 'desk');
    });
