import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp, middleOfSpan } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import { flickeringLight, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { raisedFrame } from '../elements/fixings';
import { glowColorOf } from '../elements/lighting';
import { drawPlate } from '../elements/turnedParts';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/**
 * The machines of the mainframe: racks shut back to back, the pillars that cool them, walls of screens, consoles, and the
 * tape drives and processors of the first of them. Each is worked on every side that shows, and its lamps blink.
 */

/** The ways the small lamps blink. Every lamp of a chunk keeps to one of these, so all of them are a few rows of paint. */
const blinks: readonly LightBehavior[] = [
    { kind: 'blink', periodSeconds: 0.7, duty: 0.5 },
    { kind: 'blink', periodSeconds: 1.1, duty: 0.35, phase: 0.3 },
    { kind: 'blink', periodSeconds: 1.7, duty: 0.6, phase: 0.7 },
    { kind: 'blink', periodSeconds: 2.9, duty: 0.25, phase: 0.5 },
    { kind: 'blink', periodSeconds: 5.3, duty: 0.7, phase: 0.2 },
];

/** A small lamp of `material`: steady, or blinking `restless` of the time. */
const lampOf = (random: SeededRandom, material: MaterialKey, restless = 0.5): SlotInput =>
    random.chance(restless) ? { material, animation: random.pick(blinks) } : material;

/** Which way a face of a cabinet looks: along +z or −z. */
type Facing = 1 | -1;

/** A flat patch on a face at `z`, from one corner to the other, `proud` of it. */
const patch = (
    mesh: MeshBatcher,
    slot: SlotInput,
    facing: Facing,
    z: number,
    [x0, y0]: Vec2,
    [x1, y1]: Vec2,
    proud = 0.004,
): void => {
    const at = facing * (z + proud);
    mesh.quad(
        slot,
        [
            [x0, y0, at],
            [x1, y0, at],
            [x1, y1, at],
            [x0, y1, at],
        ],
        [0, 0, facing],
    );
};

/** A panel standing `proud` of a face at `z`. */
const panel = (
    mesh: MeshBatcher,
    material: MaterialKey,
    facing: Facing,
    z: number,
    [x0, y0]: Vec2,
    [x1, y1]: Vec2,
    proud = 0.014,
): void => {
    const [near, far] = [facing * z, facing * (z + proud)];
    mesh.box(material, [x0, y0, Math.min(near, far)], [x1, y1, Math.max(near, far)], [facing > 0 ? 'n' : 's']);
};

/** How wide, deep and tall a rack is, back to back with its twin. */
export const rackSize = { width: 0.6, depth: 0.96, height: 2.3 } as const;

/** One unit of a rack: the face it is on, the lamps it has, and its foot and head. */
type Unit = { mesh: MeshBatcher; random: SeededRandom; facing: Facing; inner: number; lamp: MaterialKey; span: Vec2 };

/** Draws a flat patch just proud of a unit's own panel. */
const onUnit = ({ mesh, facing }: Unit, slot: SlotInput, from: Vec2, to: Vec2, proud = 0.018): void =>
    patch(mesh, slot, facing, rackSize.depth / 2, from, to, proud);

const drawServer = (unit: Unit): void => {
    const { random, inner, lamp } = unit;
    const [low, high] = unit.span;
    const middle = (low + high) / 2;
    onUnit(unit, 'serverBlack', [-inner + 0.03, low + 0.02], [inner * 0.3, high - 0.02]);
    for (let light = 0; light < 3; light++) {
        const x = inner * 0.42 + light * 0.05;
        if (random.chance(0.85))
            onUnit(
                unit,
                lampOf(random, light === 2 ? 'rackAmber' : lamp),
                [x, middle - 0.012],
                [x + 0.03, middle + 0.012],
            );
    }
};

const drawSwitch = (unit: Unit): void => {
    const { random, inner, lamp } = unit;
    const middle = middleOfSpan(unit.span);
    for (let port = 0; port < 10; port++) {
        const x = -inner + 0.04 + port * ((inner * 2 - 0.08) / 10);
        if (random.chance(0.8))
            onUnit(unit, lampOf(random, lamp, 0.7), [x, middle - 0.004], [x + 0.022, middle + 0.016]);
    }
};

const drawDriveBays = (unit: Unit): void => {
    const { random, inner, lamp } = unit;
    const [low, high] = unit.span;
    const wide = (inner * 2 - 0.04) / 4;
    for (let bay = 0; bay < 4; bay++) {
        const x = -inner + 0.02 + bay * wide;
        onUnit(unit, 'serverBlack', [x + 0.008, low + 0.02], [x + wide - 0.008, high - 0.02]);
        if (random.chance(0.85))
            onUnit(unit, lampOf(random, lamp, 0.35), [x + 0.02, low + 0.035], [x + wide - 0.02, low + 0.05], 0.021);
    }
};

/** What a rack may be filled with: how often, how many units of it stand from foot to head, and what each looks like. */
const rackKinds = {
    servers: { weight: 4, units: 9, panel: 'metalPaint', draw: drawServer },
    switches: { weight: 2.4, units: 14, panel: 'metalDark', draw: drawSwitch },
    drives: { weight: 2.5, units: 6, panel: 'metalPaint', draw: drawDriveBays },
} as const satisfies Record<string, { weight: number; units: number; panel: MaterialKey; draw: (unit: Unit) => void }>;

const rackOdds = {
    servers: rackKinds.servers.weight,
    switches: rackKinds.switches.weight,
    drives: rackKinds.drives.weight,
    shut: 1,
};

/** Where the units of a rack begin and end. */
const [rackFoot, rackHead] = [0.14, rackSize.height - 0.1];

/** A blind door, and one line of cold light down its edge. */
const drawShutRack = (mesh: MeshBatcher, facing: Facing, inner: number): void => {
    const z = rackSize.depth / 2;
    panel(mesh, 'metalDark', facing, z, [-inner, rackFoot], [inner, rackHead]);
    patch(mesh, 'coolantGlow', facing, z, [inner - 0.05, rackFoot + 0.1], [inner - 0.035, rackHead - 0.1], 0.018);
    for (let slot = 0; slot < 7; slot++)
        patch(
            mesh,
            'serverBlack',
            facing,
            z,
            [-inner + 0.06, 0.4 + slot * 0.24],
            [inner - 0.12, 0.52 + slot * 0.24],
            0.018,
        );
};

/** Patch leads looped from one unit of a rack to another. */
const drawLeads = (context: ChunkContext, facing: Facing, inner: number): void => {
    const { mesh, random } = context;
    const color = random.pick(['plasticRed', 'plasticYellow', 'toyBlue'] as const);
    const [out, inwards] = [0.05, 0.016].map((proud) => facing * (rackSize.depth / 2 + proud));
    for (let lead = 0; lead < 4; lead++) {
        const x = random.range(-inner + 0.05, inner - 0.05);
        const [from, to] = [random.range(0.5, 1.1), random.range(1.3, 2)];
        const middle: Vec3 = [x + 0.03, (from + to) / 2 - 0.08, out];
        mesh.tube(color, [x, from, inwards], middle, 0.006, 4);
        mesh.tube(color, middle, [x - 0.02, to, inwards], 0.006, 4);
    }
};

const drawRackFace = (context: ChunkContext, facing: Facing, half: number): void => {
    const { mesh, random } = context;
    const inner = half - 0.035;
    const kind = random.weighted(rackOdds);
    if (kind === 'shut') {
        drawShutRack(mesh, facing, inner);
        return;
    }
    const { units, panel: front, draw } = rackKinds[kind];
    const pitch = (rackHead - rackFoot) / units;
    const lamp = random.pick(['rackGreen', 'rackBlue', 'rackGreen', 'rackAmber'] as const);
    for (let unit = 0; unit < units; unit++) {
        if (random.chance(0.1)) continue;

        const span: Vec2 = [rackFoot + unit * pitch, rackFoot + (unit + 1) * pitch - 0.014];
        panel(mesh, front, facing, rackSize.depth / 2, [-inner, span[0]], [inner, span[1]]);
        draw({ mesh, random, facing, inner, lamp, span });
    }
    if (kind !== 'drives' && random.chance(0.45))
        context.withDetail(`leads ${facing}`, () => drawLeads(context, facing, inner));
};

/** Two racks shut back to back, `width` across, a face of machines on either side and cables up out of the top. */
export const addTwinRack = (context: ChunkContext, placement: PropPlacement, width: number = rackSize.width): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { depth, height } = rackSize;
        const half = width / 2;
        mesh.box('serverBlack', [-half, 0, -depth / 2], [half, height, depth / 2], ['bottom']);
        for (const facing of [1, -1] as const) drawRackFace(context, facing, half);
        const top = context.ceilingHeight - 0.35;
        for (let cable = 0; cable < random.integer(0, 3); cable++) {
            const x = random.range(-half + 0.08, half - 0.08);
            const color = random.pick(['cable', 'cable', 'toyBlue', 'plasticRed'] as const);
            mesh.tube(color, [x, height, 0.1], [x + random.range(-0.15, 0.15), top, random.range(-0.2, 0.2)], 0.014, 4);
        }
        context.addBoxCollider({ x0: -half, z0: -depth / 2 - 0.02, x1: half, z1: depth / 2 + 0.02 });
    });

/** The pillar at the end of a run of racks, floor to ceiling, that breathes cold: louvres, and a seam of blue up each face. */
export const addCoolingPillar = (context: ChunkContext, [x, z]: Vec2): void => {
    const half = rackSize.depth / 2;
    context.withFrame({ position: [x, z], turns: 0, decay: 'whole' }, () => {
        const { mesh, ceilingHeight } = context;
        mesh.box('metalDark', [-half, 0, -half], [half, ceilingHeight, half], ['top', 'bottom']);
        for (const turns of [0, 1, 2, 3] as const)
            context.withFrame({ position: [0, 0], turns }, () => {
                if (turns % 2 === 0)
                    patch(mesh, 'coolantGlow', 1, half, [half - 0.1, 0.2], [half - 0.08, ceilingHeight - 0.3]);
                context.withDetail('louvres', () => {
                    for (let slat = 0; slat < 9; slat++)
                        panel(
                            mesh,
                            'serverBlack',
                            1,
                            half,
                            [-half + 0.1, 0.35 + slat * 0.09],
                            [half - 0.2, 0.4 + slat * 0.09],
                            0.02,
                        );
                });
            });
        context.addWallCollider({ x0: -half, z0: -half, x1: half, z1: half });
    });
};

/** A pane of glass on a steel frame as tall as the racks, `length` along x: what lies past it is in sight and out of reach. */
export const addColdGlass = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = length / 2;
        const top = rackSize.height;
        mesh.box('glass', [-half, 0.08, -0.008], [half, top, 0.008]);
        mesh.box('metalDark', [-half, 0, -0.04], [half, 0.08, 0.04], ['bottom']);
        mesh.box('metalDark', [-half, top, -0.04], [half, top + 0.06, 0.04]);
        for (const x of [-half + 0.03, 0, half - 0.03])
            mesh.box('metalDark', [x - 0.02, 0.08, -0.03], [x + 0.02, top, 0.03]);
        context.addWallCollider({ x0: -half, z0: -0.05, x1: half, z1: 0.05 }, true);
    });

/** A panel of the floor cut in slots, the blue of the cold plant under it showing through, and its light on whatever stands by. */
export const addColdVent = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    mesh.level('serverBlack', { x0: x - 0.29, z0: z - 0.29, x1: x + 0.29, z1: z + 0.29 }, 0.004);
    for (let slot = 0; slot < 6; slot++) {
        const at = x - 0.23 + slot * 0.085;
        mesh.level('coolantGlow', { x0: at, z0: z - 0.24, x1: at + 0.035, z1: z + 0.24 }, 0.007);
    }
    context.addLight([x, 0.35, z], { color: glowColorOf('coolantGlow'), candela: 2.6, behavior: steadyLight });
};

/** The pictures of the sheet `screenPictures`, in its order (`materials/textures/screenTextures.ts`). */
const screenPictures = [
    'greenListing',
    'amberListing',
    'traces',
    'bars',
    'plan',
    'waves',
    'figures',
    'snow',
    'corridor',
    'someone',
    'radar',
    'alarm',
    'waiting',
    'web',
    'colourBars',
    'face',
] as const;
export type ScreenPicture = (typeof screenPictures)[number];

/** What a screen shows, by how often: work, mostly, and seldom anybody. */
const pictureOdds: Record<ScreenPicture, number> = {
    greenListing: 4,
    amberListing: 2.5,
    traces: 2.5,
    bars: 2,
    plan: 2,
    waves: 2,
    figures: 3,
    snow: 1,
    corridor: 2.5,
    someone: 0.35,
    radar: 1.2,
    alarm: 0.8,
    waiting: 1.5,
    web: 1.5,
    colourBars: 0.6,
    face: 0.15,
};

const pickPicture = (random: SeededRandom): ScreenPicture => random.weighted(pictureOdds);

/** One picture laid over a rectangle facing +z at depth `z`, shimmering now and then where it is `failing`. */
const drawPicture = (
    mesh: MeshBatcher,
    picture: ScreenPicture,
    [x0, y0]: Vec2,
    [x1, y1]: Vec2,
    z: number,
    failing = false,
): void => {
    const cell = screenPictures.indexOf(picture);
    const [u, v] = [(cell % 4) / 4, 1 - (Math.floor(cell / 4) + 1) / 4];
    // Kept a hair inside its own cell, so no neighbour shows along an edge.
    const [near, far] = [0.004, 0.246];
    mesh.quad(
        failing ? { material: 'screenPictures', animation: flickeringLight } : 'screenPictures',
        [
            [x0, y0, z],
            [x1, y0, z],
            [x1, y1, z],
            [x0, y1, z],
        ],
        [0, 0, 1],
        [
            [u + near, v + near],
            [u + far, v + near],
            [u + far, v + far],
            [u + near, v + far],
        ],
    );
};

/** How big a wall of screens is: `columns` by `rows` of them, over a plinth, and how deep it stands. */
export const screenWall = { columns: 8, rows: 4, cell: [1.18, 0.76], foot: 0.42, depth: 0.5 } as const;

export const screenWallWidth = screenWall.columns * screenWall.cell[0] + 0.2;

type Tile = { column: number; row: number; span: number };

/** The screens of a wall: one great one of two by two in the middle now and then, and small ones round it. */
const tilesOf = (random: SeededRandom): Tile[] => {
    const { columns, rows } = screenWall;
    const great: Tile[] = random.chance(0.6) ? [{ column: random.integer(2, 4), row: 1, span: 2 }] : [];
    const isTaken = (column: number, row: number) =>
        great.some(
            (tile) => column >= tile.column && column < tile.column + 2 && row >= tile.row && row < tile.row + 2,
        );
    const small = Array.from(
        { length: columns * rows },
        (_, index): Tile => ({
            column: index % columns,
            row: Math.floor(index / columns),
            span: 1,
        }),
    ).filter(({ column, row }) => !isTaken(column, row));
    return [...great, ...small];
};

/** The back of a wall of screens: ribs, the hot ends of the tubes, and all their cables let down to the floor. */
const drawScreenWallBack = (context: ChunkContext, half: number, top: number): void => {
    const { mesh, random } = context;
    const { columns, rows, cell, foot, depth } = screenWall;
    for (let column = 0; column <= columns; column++) {
        const x = -columns * cell[0] * 0.5 + column * cell[0];
        mesh.box('metalPaint', [x - 0.03, 0, -depth - 0.05], [x + 0.03, top, -depth], ['bottom', 's']);
    }
    for (let column = 0; column < columns; column++) {
        const x = (column + 0.5 - columns / 2) * cell[0];
        for (let row = 0; row < rows; row++) {
            const y = foot + (row + 0.5) * cell[1];
            mesh.box('metalDark', [x - 0.22, y - 0.16, -depth - 0.1], [x + 0.22, y + 0.16, -depth], ['s']);
            if (random.chance(0.8))
                patch(mesh, lampOf(random, 'rackRed', 0.3), -1, depth + 0.1, [x + 0.14, y + 0.1], [x + 0.16, y + 0.12]);
            const drift = random.range(-0.25, 0.25);
            mesh.tube('cable', [x, y - 0.1, -depth - 0.09], [x + drift, 0.05, -depth - 0.16], 0.014, 4);
        }
    }
    mesh.box('serverBlack', [-half, 0, -depth - 0.24], [half, 0.07, -depth], ['bottom']);
};

/**
 * A wall of screens facing +z, its middle at the placement, every one of them on: at work on something, or all showing
 * `only` one thing. It lights whatever stands before it.
 */
export const addScreenWall = (context: ChunkContext, placement: PropPlacement, only?: ScreenPicture): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { rows, columns, cell, foot, depth } = screenWall;
        const half = screenWallWidth / 2;
        const top = foot + rows * cell[1] + 0.1;
        mesh.box('serverBlack', [-half, 0, -depth], [half, top, 0], ['bottom']);
        for (const { column, row, span } of tilesOf(random)) {
            const [x, y] = [(column - columns / 2) * cell[0], foot + row * cell[1]];
            const [wide, high] = [cell[0] * span, cell[1] * span];
            panel(mesh, 'metalDark', 1, 0, [x + 0.012, y + 0.012], [x + wide - 0.012, y + high - 0.012], 0.03);
            const [a, b]: [Vec2, Vec2] = [
                [x + 0.05, y + 0.05],
                [x + wide - 0.05, y + high - 0.05],
            ];
            if (!only && random.chance(0.08)) patch(mesh, 'screen', 1, 0, a, b, 0.034);
            else drawPicture(mesh, only ?? pickPicture(random), a, b, 0.034, random.chance(0.07));
        }
        for (let light = 0; light < 16; light++) {
            const x = -half + 0.4 + light * 0.12;
            patch(
                mesh,
                lampOf(random, random.pick(['rackGreen', 'rackAmber', 'rackRed'] as const)),
                1,
                0,
                [x, 0.24],
                [x + 0.03, 0.27],
            );
        }
        for (const x of [-half * 0.6, 0, half * 0.6])
            context.addLight([x, foot + 1.5, 1.3], { color: 0x8fc4e6, candela: 9, behavior: steadyLight });
        drawScreenWallBack(context, half, top);
        context.addEmitter('serverRack', [0, 1.2, -depth]);
        context.addWallCollider({ x0: -half, z0: -depth - 0.24, x1: half, z1: 0.05 });
    });

/** How wide and deep a console is. */
export const consoleSize: Vec2 = [2.1, 0.95];

/** The back of a console, which is what the room sees of it: louvred doors, and a lamp or two over them. */
const drawConsoleBack = (context: ChunkContext, half: number): void => {
    const { mesh, random } = context;
    for (const place of [-1, 0, 1]) {
        const x = place * (half * 0.66);
        panel(mesh, 'metalPaint', -1, 0.45, [x - 0.32, 0.08], [x + 0.32, 0.66], 0.012);
        for (let slat = 0; slat < 5; slat++)
            patch(mesh, 'serverBlack', -1, 0.45, [x - 0.24, 0.2 + slat * 0.08], [x + 0.24, 0.24 + slat * 0.08], 0.016);
        const lamp = lampOf(random, random.pick(['rackGreen', 'rackAmber'] as const));
        patch(mesh, lamp, -1, 0.45, [x - 0.05, 0.94], [x + 0.05, 0.97]);
    }
};

/** An operator's console, worked from +z: a sloping desk of keys and lamps under three screens, a lid of steel over them. */
export const addConsole = (context: ChunkContext, placement: PropPlacement, only?: ScreenPicture): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = consoleSize[0] / 2;
        mesh.box('metalDark', [-half, 0, -0.45], [half, 0.7, 0.12], ['bottom']);
        mesh.box('serverBlack', [-half, 0.7, -0.45], [half, 0.76, 0.46]);
        for (const x of [-half + 0.03, half - 0.03])
            mesh.box('metalPaint', [x - 0.03, 0, 0.12], [x + 0.03, 0.7, 0.44], ['bottom']);
        mesh.box('metalDark', [-half, 0.76, -0.45], [half, 1.18, -0.12], ['bottom']);
        drawConsoleBack(context, half);
        for (const place of [-1, 0, 1]) {
            const x = place * 0.66;
            panel(mesh, 'metalDark', 1, -0.12, [x - 0.29, 0.8], [x + 0.29, 1.15], 0.02);
            drawPicture(
                mesh,
                only ?? pickPicture(random),
                [x - 0.26, 0.825],
                [x + 0.26, 1.125],
                -0.096,
                random.chance(0.08),
            );
        }
        const lamps = ['rackGreen', 'rackAmber', 'rackRed', 'rackWhite'] as const;
        for (let row = 0; row < 3; row++)
            for (let key = 0; key < 26; key++) {
                const [x, z] = [-half + 0.14 + key * 0.072, 0.02 + row * 0.07];
                if (random.chance(0.25)) continue;

                const slot = random.chance(0.4) ? lampOf(random, random.pick(lamps), 0.35) : 'plasticBeige';
                mesh.level(slot, { x0: x, z0: z, x1: x + 0.04, z1: z + 0.036 }, 0.768);
            }
        mesh.roundedBox('plasticBeige', [-0.24, 0.76, 0.26], [0.24, 0.785, 0.41], 0.008, 1);
        context.addSurface({ x0: half - 0.6, z0: 0.24, x1: half - 0.06, z1: 0.44 }, 0.76, 'desk');
        context.addLight([0, 1.05, 0.35], { color: 0x8fc4e6, candela: 2.4, behavior: steadyLight });
        context.addBoxCollider({ x0: -half, z0: -0.47, x1: half, z1: 0.46 });
    });

/** What the cabinets of a hall of the first machines are enamelled in. */
export const driveColors = [
    'driveBlue',
    'driveOrange',
    'driveGreen',
    'driveCream',
] as const satisfies readonly MaterialKey[];

export const tapeDriveSize: Vec2 = [0.78, 0.74];

/** A reel of tape behind its window, `radius` across its flange, going round at `rate` turns a second, or stopped. */
const drawReel = (
    mesh: MeshBatcher,
    [x, y, z]: Vec3,
    radius: number,
    wound: number,
    turning?: { rate: number; phase: number },
) => {
    const draw = () => {
        mesh.tube('tapeBrown', [x, y, z], [x, y, z + 0.024], radius * wound, 18, true);
        mesh.tube('metalPaint', [x, y, z + 0.024], [x, y, z + 0.034], radius * 0.36, 12, true);
        mesh.tube('driveCream', [x, y, z + 0.034], [x, y, z + 0.044], radius * 0.14, 8, true);
        for (let arm = 0; arm < 3; arm++) {
            const angle = (arm / 3) * Math.PI * 2;
            const [dx, dy] = [Math.cos(angle) * radius * 0.62, Math.sin(angle) * radius * 0.62];
            mesh.orientedBox('metalPaint', [x + dx, y + dy, z + 0.03], [radius * 0.72, 0.026, 0.008], [0, 0, angle]);
        }
    };
    if (turning) mesh.driven({ kind: 'turn', pivot: [x, y, z], axis: [0, 0, 1], ...turning }, draw);
    else draw();
};

/** The back of a tape drive: two doors in its colour, the upper one a grille with the heat coming out of it. */
const drawDriveBack = (mesh: MeshBatcher, color: MaterialKey, half: number, deep: number): void => {
    panel(mesh, color, -1, deep, [-half + 0.03, 0.1], [half - 0.03, 0.9], 0.014);
    panel(mesh, 'metalDark', -1, deep, [-half + 0.06, 1], [half - 0.06, 1.8], 0.014);
    for (let slat = 0; slat < 8; slat++)
        patch(mesh, 'serverBlack', -1, deep, [-half + 0.1, 1.06 + slat * 0.09], [half - 0.1, 1.1 + slat * 0.09], 0.018);
    patch(mesh, 'chrome', -1, deep, [half - 0.12, 0.48], [half - 0.09, 0.62], 0.018);
};

/** A tape drive taller than a person, facing +z: two reels behind glass, turning if it `runs`, and a row of lamps over them. */
export const addTapeDrive = (
    context: ChunkContext,
    placement: PropPlacement,
    color: MaterialKey,
    runs: boolean,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, deep, high] = [tapeDriveSize[0] / 2, tapeDriveSize[1] / 2, 1.92];
        mesh.box('driveCream', [-half, 0, -deep], [half, high, deep], ['bottom']);
        panel(mesh, color, 1, deep, [-half + 0.02, 0.1], [half - 0.02, 0.74], 0.018);
        panel(mesh, color, 1, deep, [-half + 0.02, 1.72], [half - 0.02, high - 0.02], 0.018);
        panel(mesh, 'metalDark', 1, deep, [-half + 0.03, 0.78], [half - 0.03, 1.69], 0.01);
        drawDriveBack(mesh, color, half, deep);
        const rate = random.pick([0.32, 0.45, 0.6]);
        const wound = random.range(0.55, 0.94);
        for (const [x, y, share] of [
            [-0.13, 1.48, wound],
            [0.13, 1.14, 1.49 - wound],
        ] as const)
            drawReel(mesh, [x, y, deep + 0.012], 0.18, share, runs ? { rate, phase: random.next() } : undefined);
        mesh.box('metalPaint', [-0.05, 0.86, deep + 0.01], [0.05, 0.94, deep + 0.05], ['n']);
        mesh.tube('tapeBrown', [-0.27, 1.42, deep + 0.03], [-0.04, 0.92, deep + 0.03], 0.004, 4);
        mesh.tube('tapeBrown', [0.27, 1.1, deep + 0.03], [0.04, 0.92, deep + 0.03], 0.004, 4);
        for (let lamp = 0; lamp < 7; lamp++) {
            const x = -0.27 + lamp * 0.085;
            const slot = runs ? lampOf(random, lamp === 6 ? 'rackRed' : 'panelLamp', 0.7) : 'metalDark';
            patch(mesh, slot, 1, deep, [x, 1.79], [x + 0.05, 1.83], 0.022);
        }
        context.withDetail('tape drive', () => {
            for (const y of [0.2, 0.26, 0.32, 0.38])
                panel(mesh, 'serverBlack', 1, deep, [-0.26, y], [0.26, y + 0.02], 0.022);
            mesh.box('chrome', [half - 0.08, 1.16, deep + 0.01], [half - 0.055, 1.32, deep + 0.03], ['n']);
        });
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep + 0.06 });
    });

export const processorSize: Vec2 = [2.6, 0.96];

/** The lamps on one face of the processor: whole rows count together, each a beat behind the one over it, a few of them gone. */
const drawCountingLamps = (
    mesh: MeshBatcher,
    random: SeededRandom,
    facing: Facing,
    half: number,
    deep: number,
): void => {
    for (let row = 0; row < 9; row++) {
        const counting: SlotInput = { material: 'panelLamp', animation: blinks[row % blinks.length] };
        const slots = random.shuffle([0, 1, 2]);
        for (let lamp = 0; lamp < 30; lamp++) {
            if (lamp % 8 === 7 || random.chance(0.12)) continue;

            const [x, y] = [-half + 0.14 + lamp * 0.079, 1.0 + row * 0.09];
            const slot = random.weighted({ counting: slots[0] + 1, panelLamp: 1, metalDark: 1.5 });
            patch(mesh, slot === 'counting' ? counting : slot, facing, deep, [x, y], [x + 0.042, y + 0.042], 0.022);
        }
    }
};

/** The machine all of it was for: a cabinet with a panel of a few hundred lamps on both faces, counting something. */
export const addProcessor = (context: ChunkContext, placement: PropPlacement, color: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, deep, high] = [processorSize[0] / 2, processorSize[1] / 2, 2.05];
        mesh.box('driveCream', [-half, 0, -deep], [half, high, deep], ['bottom']);
        for (const facing of [1, -1] as const) {
            for (const place of [-1, 0, 1])
                panel(mesh, color, facing, deep, [place * 0.86 - 0.41, 0.1], [place * 0.86 + 0.41, 0.86], 0.018);
            panel(mesh, 'serverBlack', facing, deep, [-half + 0.05, 0.92], [half - 0.05, 1.86], 0.018);
            drawCountingLamps(mesh, random, facing, half, deep);
            context.addLight([0, 1.4, facing * (deep + 0.5)], {
                color: glowColorOf('panelLamp'),
                candela: 3,
                behavior: steadyLight,
            });
        }
        context.addEmitter('serverRack', [0, 1.2, 0]);
        context.addBoxCollider({ x0: -half, z0: -deep - 0.02, x1: half, z1: deep + 0.02 });
    });

export const linePrinterSize: Vec2 = [1.2, 0.8];

/** The rest of a line printer: its plinth and doors, the smoked lid over its drum, its keys, the vents in its flanks, and the pale blue bars its paper is ruled with. */
const finishPrinter = (mesh: MeshBatcher, color: MaterialKey): void => {
    mesh.box('metalDark', [-0.57, 0, 0.3], [0.57, 0.06, 0.306], ['n', 'bottom']);
    patch(mesh, 'metalDark', 1, 0.314, [-0.004, 0.1], [0.004, 0.5], 0.002);
    for (const x of [-0.05, 0.05]) mesh.box('chrome', [x - 0.01, 0.24, 0.314], [x + 0.01, 0.38, 0.332], ['n']);
    raisedFrame(mesh, 'metalDark', [-0.4, 0.53], [0.4, 0.98], 0.3, { width: 0.035, proud: 0.022 });
    // The lid slopes down to the front over the drum, a strip of chrome along its lip.
    mesh.extrudeSide(
        'serverBlack',
        [
            [-0.2, 1.04],
            [-0.2, 1.17],
            [0.06, 1.15],
            [0.24, 1.0],
            [0.24, 0.985],
            [0.2, 1.04],
        ],
        [-0.45, 0.45],
    );
    mesh.box('chrome', [-0.45, 0.985, 0.24], [0.45, 1.002, 0.252], ['n']);
    mesh.box(color, [-0.6, 0.98, -0.4], [0.6, 1.01, -0.21], ['bottom']);
    mesh.box('serverBlack', [0.47, 0.98, -0.12], [0.58, 0.995, 0.24], ['bottom']);
    for (let key = 0; key < 4; key++)
        mesh.box(
            key ? 'plasticBeige' : 'warningRed',
            [0.49, 0.995, -0.09 + key * 0.08],
            [0.56, 1.008, -0.04 + key * 0.08],
            ['bottom'],
        );
    for (const side of [-1, 1])
        for (let slat = 0; slat < 6; slat++)
            mesh.box(
                'metalDark',
                [side * 0.6, 0.62 + slat * 0.05, -0.3],
                [side * 0.606, 0.64 + slat * 0.05, 0.16],
                [side > 0 ? 'w' : 'e'],
            );
    for (const [low, high] of [
        [0.6, 0.67],
        [0.74, 0.81],
        [0.88, 0.95],
    ])
        patch(mesh, 'mattressStripe', 1, 0.312, [-0.33, low], [0.33, high], 0.001);
    // It arches over from its slot to the heap it has made.
    drawPlate(
        mesh,
        'plasticWhite',
        [
            [0.56, 0.313],
            [0.38, 0.36],
            [0.2, 0.45],
            [0.09, 0.55],
        ].map(([y, z]) => [-0.36, 0.36].map((x): Vec3 => [x, y, z])),
    );
};

/** A line printer, facing +z, that nobody has torn the paper off: it has folded itself out over the floor in front. */
export const addLinePrinter = (context: ChunkContext, placement: PropPlacement, color: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('driveCream', [-0.6, 0, -0.4], [0.6, 0.98, 0.3], ['bottom']);
        panel(mesh, color, 1, 0.3, [-0.56, 0.1], [0.56, 0.5], 0.014);
        mesh.box('serverBlack', [-0.45, 0.98, -0.2], [0.45, 1.04, 0.2], ['bottom']);
        mesh.box('plasticWhite', [-0.36, 0.55, 0.3], [0.36, 0.99, 0.312]);
        for (let fold = 0; fold < random.integer(7, 16); fold++)
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.03, 0.03), 0.01 + fold * 0.016, 0.52 + random.range(-0.03, 0.03)],
                [0.72, 0.005, 0.3],
                [random.range(-0.03, 0.03), random.range(-0.08, 0.08), 0],
            );
        for (let line = 0; line < 7; line++)
            patch(
                mesh,
                'metalDark',
                1,
                0.312,
                [-0.3, 0.62 + line * 0.045],
                [random.range(-0.1, 0.28), 0.63 + line * 0.045],
                0.002,
            );
        mesh.withoutHolding(() => finishPrinter(mesh, color));
        context.addBoxCollider({ x0: -0.6, z0: -0.4, x1: 0.6, z1: 0.34 });
    });

/** Punched cards gone over the floor round `centre`, within `reach`: a program, once, in an order nobody can put back. */
export const strewCards = (context: ChunkContext, [x, z]: Vec2, reach: number, count: number): void => {
    const { mesh, random } = context;
    for (let card = 0; card < count; card++) {
        const [angle, far] = [random.range(0, Math.PI * 2), Math.sqrt(random.next()) * reach];
        mesh.orientedBox(
            'punchCard',
            [x + Math.cos(angle) * far, 0.004 + card * 0.0002, z + Math.sin(angle) * far],
            [0.19, 0.002, 0.083],
            [0, random.range(0, Math.PI), 0],
        );
    }
};

/** How tall a tier of a cliff or a tower of machines is, foot to foot. */
export const tierHeight = 2.62;

/** One bay of machines too far off or too high to be told one by one: a panel, and a line of lamps to each shelf of it. */
const drawFarBay = (mesh: MeshBatcher, random: SeededRandom, [x, y]: Vec2, wide: number, shelves: number): void => {
    const high = (tierHeight - 0.32) / shelves;
    patch(
        mesh,
        random.chance(0.6) ? 'metalPaint' : 'metalDark',
        1,
        0,
        [x + 0.03, y],
        [x + wide - 0.03, y + tierHeight - 0.32],
        0.02,
    );
    for (let shelf = 0; shelf < shelves; shelf++) {
        const foot = y + shelf * high;
        patch(mesh, 'serverBlack', 1, 0, [x + 0.06, foot + 0.03], [x + wide - 0.06, foot + high - 0.03], 0.024);
        if (random.chance(0.18)) continue;

        const color = random.weighted({ rackGreen: 4, rackBlue: 3, rackAmber: 1.4, rackWhite: 0.8, rackRed: 0.25 });
        const [from, long] = [x + 0.09 + random.range(0, wide * 0.4), random.range(0.05, wide * 0.4)];
        patch(
            mesh,
            lampOf(random, color, 0.45),
            1,
            0,
            [from, foot + high * 0.42],
            [from + long, foot + high * 0.42 + 0.035],
            0.03,
        );
    }
};

/**
 * A cliff of machines facing +z, `length` across along x, its middle at the placement: tier over tier from the first of
 * `heights` to the second, a ledge and a thread of blue along the foot of every fourth.
 */
export const addRackCliff = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    [bottom, top]: Vec2,
): void =>
    context.withFrame({ ...placement, elevation: 0, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const bays = Math.max(1, Math.round(length / 0.8));
        const wide = length / bays;
        const tiers = Math.floor((top - bottom) / tierHeight);
        for (let tier = 0; tier < tiers; tier++) {
            const y = bottom + tier * tierHeight;
            mesh.box('metalDark', [-length / 2, y - 0.14, 0], [length / 2, y - 0.04, 0.16], ['n']);
            if (tier % 4 === 0) patch(mesh, 'coolantGlow', 1, 0.16, [-length / 2, y - 0.11], [length / 2, y - 0.075]);
            // What is far from any floor is only ever seen small.
            const shelves = Math.abs(y) < 16 ? 5 : 3;
            for (let bay = 0; bay < bays; bay++) {
                if (random.chance(0.05)) continue;

                drawFarBay(mesh, random, [-length / 2 + bay * wide, y], wide, shelves);
            }
        }
    });

/** A tier of racks over the ones on the floor, their foot at the placement's elevation, a face on either side. */
export const addUpperRack = (context: ChunkContext, placement: PropPlacement, width: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const deep = rackSize.depth / 2;
        mesh.box('serverBlack', [-width / 2, -0.32, -deep], [width / 2, tierHeight - 0.32, deep], ['bottom']);
        for (const turns of [0, 2] as const)
            context.withFrame({ position: [0, 0], turns }, () => {
                mesh.withFrame({ position: [0, deep], turns: 0 }, () =>
                    drawFarBay(mesh, random, [-width / 2, 0], width, 5),
                );
            });
    });

/** The trunk everything is joined to: a core of light the whole height of a tower, and cables as thick as a leg wound up it. */
export const addCableTrunk = (context: ChunkContext, [x, z]: Vec2, height: number): void =>
    context.withFrame({ position: [x, z], turns: 0, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.cylinder('metalDark', [0, 0], 1.05, [0, 0.5], { segments: 20 });
        mesh.cylinder('serverBlack', [0, 0], 0.86, [0.5, 1.1], { segments: 20 });
        mesh.tube('coolantGlow', [0, 1.1, 0], [0, height, 0], 0.13, 8);
        const [cables, pieces] = [11, 9];
        for (let cable = 0; cable < cables; cable++) {
            const [start, twist] = [(cable / cables) * Math.PI * 2, random.range(0.5, 1.3)];
            const thick = random.range(0.05, 0.12);
            const material = random.pick(['cable', 'cable', 'cable', 'toyBlue', 'plasticRed'] as const);
            const at = (piece: number): Vec3 => {
                const up = piece / pieces;
                const [angle, reach] = [start + up * twist * Math.PI, 0.62 - Math.sin(up * Math.PI) * 0.22];
                return onCircle(angle, reach, lerp(1.05, height, up));
            };
            for (let piece = 0; piece < pieces; piece++) mesh.tube(material, at(piece), at(piece + 1), thick, 6);
        }
        for (let lamp = 0; lamp < 24; lamp++) {
            const angle = (lamp / 24) * Math.PI * 2;
            mesh.orientedBox(
                lampOf(random, random.pick(['rackGreen', 'rackAmber', 'rackBlue'] as const)),
                [Math.sin(angle) * 0.865, 0.8, Math.cos(angle) * 0.865],
                [0.06, 0.03, 0.01],
                [0, angle, 0],
            );
        }
        context.addEmitter('serverRack', [0, 1.4, 0]);
        context.addCircleCollider([0, 0], 1.08);
    });

/** How the slabs of a memory go out: shelf after shelf, each dark for a while and then lit again, as if thought better of. */
const forgetting = Array.from(
    { length: 6 },
    (_, shelf): LightBehavior => ({ kind: 'blink', periodSeconds: 38, duty: 0.72, phase: shelf / 6 }),
);

/** How a wall of memory is shelved: slabs of glass standing on end, side by side. */
const memoryShelf = { foot: 0.3, high: 0.34, pitch: 0.42, slab: 0.075 } as const;

/**
 * A wall of memory facing +z, `length` across: slabs of clear glass on their shelves like books, floor to `top`, a red
 * light in every one that still holds something. Some are drawn halfway out, and those are dark.
 */
export const addMemoryWall = (context: ChunkContext, placement: PropPlacement, length: number, top: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { foot, high, pitch, slab } = memoryShelf;
        const shelves = Math.floor((top - foot - 0.2) / pitch);
        const count = Math.floor((length - 0.2) / slab);
        for (let shelf = 0; shelf <= shelves; shelf++)
            mesh.box(
                'metalDark',
                [-length / 2, foot + shelf * pitch - 0.05, 0],
                [length / 2, foot + shelf * pitch - 0.02, 0.1],
                ['n'],
            );
        for (let shelf = 0; shelf < shelves; shelf++) {
            const y = foot + shelf * pitch;
            const material = random.pick(['memoryRed', 'memoryRed', 'memoryEmber'] as const);
            const lit: SlotInput = { material, animation: forgetting[random.integer(0, forgetting.length - 1)] };
            for (let index = 0; index < count; index++) {
                const x = -length / 2 + 0.1 + index * slab;
                if (random.chance(shelf < 5 ? 0.09 : 0.02)) {
                    const out = random.range(0.1, 0.24);
                    mesh.box('memoryGlass', [x + 0.012, y, 0], [x + slab - 0.012, y + high, out], ['n']);
                    continue;
                }
                patch(
                    mesh,
                    random.chance(0.06) ? 'serverBlack' : lit,
                    1,
                    0,
                    [x + 0.012, y],
                    [x + slab - 0.012, y + high],
                    0.05,
                );
            }
        }
    });

/** Slabs of memory laid out on the floor in a row, dark, in the order somebody took them down. */
export const layMemoryOut = (context: ChunkContext, placement: PropPlacement, count: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let index = 0; index < count; index++)
            mesh.orientedBox(
                'memoryGlass',
                [(index - (count - 1) / 2) * 0.16, 0.026, random.range(-0.015, 0.015)],
                [0.1, 0.05, 0.34],
                [0, random.range(-0.05, 0.05), 0],
            );
    });
