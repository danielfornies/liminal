import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { plateOutline } from '../props/estateStreetProps';
import { drawGable } from './estateHouses';
import { extrudeOutline } from './facadeSite';
import { addLeafClump } from './nature';
import {
    drawAerial,
    drawBalustrade,
    drawFrontDoor,
    drawSlope,
    drawWindow,
    groundFloor,
    type RoofTiles,
    upperFloor,
} from './villas';

/**
 * The houses built on the estate last, by whoever had done well: one in steps, each floor set back behind a terrace, one under
 * slate, and one of brick by an architect. The front of each looks to +z, and nobody can get in.
 */

/** A strip of roof along the front of a floor from `x0` to `x1`, falling from `inner` to `outer`, each as z and height. */
const drawSkirt = (context: ChunkContext, [x0, x1]: Vec2, { inner, outer }: { inner: Vec2; outer: Vec2 }): void => {
    const { mesh } = context;
    drawSlope(context, [
        [x0, outer[1], outer[0]],
        [x1, outer[1], outer[0]],
        [x1, inner[1], inner[0]],
        [x0, inner[1], inner[0]],
    ]);
    mesh.box(
        'plasterWall',
        [x0 + 0.06, outer[1] - 0.16, inner[0]],
        [x1 - 0.06, outer[1] - 0.04, outer[0] - 0.05],
        ['n'],
    );
    mesh.box(
        'plasterWall',
        [x0 + 0.06, outer[1] - 0.16, outer[0] - 0.06],
        [x1 - 0.06, outer[1] - 0.04, outer[0] - 0.02],
    );
    for (let x = x0 + 0.1; x < x1; x += 0.225)
        mesh.tube('pantile', [x, outer[1] + 0.01, outer[0] + 0.03], [x, outer[1] + 0.05, outer[0] - 0.12], 0.06, 5);
    for (const [x, facing] of [
        [x0, -1],
        [x1, 1],
    ])
        mesh.triangle(
            'plasterWall',
            [
                [x, outer[1] - 0.04, outer[0]],
                [x, outer[1] - 0.04, inner[0]],
                [x, inner[1], inner[0]],
            ],
            [facing, 0, 0],
        );
};

/** A trough of fired clay along x, geraniums in it. */
const drawPlanter = (context: ChunkContext, [x, y, z]: Vec3, width: number): void => {
    const { mesh, random } = context;
    mesh.box('terracotta', [x - width / 2, y, z - 0.13], [x + width / 2, y + 0.24, z + 0.13], ['bottom']);
    mesh.box('terracotta', [x - width / 2 - 0.02, y + 0.2, z - 0.15], [x + width / 2 + 0.02, y + 0.25, z + 0.15]);
    for (let at = x - width / 2 + 0.2; at < x + width / 2; at += 0.36)
        addLeafClump(context, random.pick(['azalea', 'leaf', 'leaf'] as const), [at, y + 0.4, z], {
            radii: [0.26, 0.24, 0.22],
            cover: 0.6,
        });
};

/** How a house in steps is finished: what each of its three floors is built of. */
export type SteppedLook = {
    base: MaterialKey;
    middle: MaterialKey;
    top: MaterialKey;
    /** Whether white balusters guard its balcony and terrace, or a bay window and troughs of flowers stand there instead. */
    balusters: boolean;
};

/** The ground a house in steps takes, its balcony included. */
export const steppedHouseSize: Vec2 = [8.6, 9.4];

const stepped = { half: 4.2, back: -4.5, front: 3.3, setBack: 0.9 } as const;

/** What stands at the front of a house in steps with balusters: its balcony over the garage, and the terrace over that. */
const drawBalconies = (context: ChunkContext): void => {
    const { mesh } = context;
    const { half, front } = stepped;
    const out = front + 1.25;
    mesh.box('estateBlind', [-half + 0.7, 0.03, front - 0.02], [-half + 3.7, 2.35, front + 0.03], ['n']);
    mesh.box('plasterWall', [-half, groundFloor - 0.18, front], [half, groundFloor + 0.06, out], ['n']);
    mesh.box(
        'plasterWall',
        [-half - 0.05, groundFloor - 0.04, front],
        [half + 0.05, groundFloor + 0.06, out + 0.06],
        ['n'],
    );
    drawBalustrade(context, [-half + 0.1, out - 0.1], [half - 0.1, out - 0.1], groundFloor + 0.06);
    for (const x of [-half + 0.1, half - 0.1])
        drawBalustrade(context, [x, front + 0.1], [x, out - 0.22], groundFloor + 0.06);
    const terrace = groundFloor + upperFloor + 0.42;
    drawBalustrade(context, [-half + 0.1, front + 0.05], [half - 0.1, front + 0.05], terrace);
};

/** What stands there otherwise: a bay of white glass in a corner, and a trough of flowers along the step before the house. */
const drawBay = (context: ChunkContext): void => {
    const { mesh } = context;
    const { half, front } = stepped;
    const [x0, x1, out] = [-half + 0.5, -half + 3.1, front + 0.85];
    mesh.box('greyRubble', [x0, -0.1, front], [x1, 0.85, out], ['n', 'bottom']);
    mesh.box('darkWindow', [x0 + 0.04, 0.85, front], [x1 - 0.04, 2.25, out - 0.04], ['n', 'bottom']);
    for (const x of [x0, (x0 + x1) / 2 - 0.03, x1 - 0.07])
        mesh.box('plasticWhite', [x, 0.85, out - 0.07], [x + 0.07, 2.25, out], ['bottom']);
    mesh.box('plasticWhite', [x0 - 0.12, 2.25, front], [x1 + 0.12, 2.37, out + 0.14], ['n']);
    mesh.box('greyRubble', [0.1, -0.1, front + 0.9], [half, 0.62, front + 1.3], ['bottom']);
    for (const x of [0.95, 2.1]) drawPlanter(context, [x, 0.62, front + 1.1], 0.95);
    context.addBoxCollider({ x0, z0: front, x1, z1: out });
    context.addBoxCollider({ x0: 0.1, z0: front + 0.9, x1: 2.7, z1: front + 1.3 }, { top: 0.9 });
};

/** The three faces of a house in steps that nobody passes, a round window high up in both its sides, its walls ending at `top`. */
const drawSteppedSides = (context: ChunkContext, top: number): void => {
    const { mesh } = context;
    const { half, back } = stepped;
    for (const [turns, side] of [
        [1, 1],
        [3, -1],
    ] as const)
        mesh.withFrame({ position: [0, 0], turns }, () => {
            for (const at of [-1.6, 1.5])
                for (const floor of [0, groundFloor])
                    drawWindow(context, half, [at - 0.4, at + 0.4], [floor + 1, floor + 2.1]);
            const oculus: Vec2 = [side * 1.4, top - 0.7];
            extrudeOutline(mesh, 'plasterWall', plateOutline(oculus, 0.38, 20), [half, half + 0.04]);
            extrudeOutline(mesh, 'darkWindow', plateOutline(oculus, 0.29, 20), [half + 0.04, half + 0.05]);
        });
    mesh.withFrame({ position: [0, 0], turns: 2 }, () => {
        for (const at of [-2, 1.8])
            for (const floor of [0, groundFloor, groundFloor + upperFloor])
                drawWindow(context, -back, [at - 0.5, at + 0.5], [floor + 0.95, floor + 2.05]);
    });
};

/**
 * A tall house on a slope, in steps: a foot of stone with the garage in it, a floor of brick behind a balcony, and over them a
 * floor set back under a low gable, with a round window in its side and a terrace before it.
 */
export const addSteppedHouse = (context: ChunkContext, placement: PropPlacement, look: SteppedLook): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { half, back, front, setBack } = stepped;
        const second = groundFloor + upperFloor;
        const top = second + 2.35;
        const upper: Vec2 = [back, front - setBack - 0.9];
        mesh.box(look.base, [-half, -0.2, back], [half, groundFloor, front], ['top', 'bottom']);
        mesh.box(look.middle, [-half, groundFloor, back], [half, second, front], ['top', 'bottom']);
        mesh.box(look.top, [-half, second, back], [half, top, upper[1]], ['top', 'bottom']);
        mesh.level('terracotta', { x0: -half, z0: upper[1], x1: half, z1: front }, second + 0.4);
        drawSkirt(context, [-half - 0.35, half + 0.35], {
            inner: [front - 0.1, second + 0.46],
            outer: [front + 1.05, second - 0.02],
        });
        for (const x of [-half - 0.02, half - 0.18])
            mesh.box(look.middle, [x, second, upper[1]], [x + 0.2, second + 0.62, front], ['bottom']);
        const ridge = drawGable(context, {
            half,
            along: upper,
            top,
            pitch: 0.4,
            overhang: 0.5,
            clip: 0,
            walls: look.top,
        });
        if (look.balusters) drawBalconies(context);
        else drawBay(context);
        drawFrontDoor(context, half - 1.2, front, false);
        for (const at of [-1.9, 1.7])
            drawWindow(
                context,
                front,
                [at - 0.75, at + 0.75],
                [groundFloor + (look.balusters ? 0.1 : 0.9), second - 0.45],
            );
        for (const at of [-1.8, 1.6]) drawWindow(context, upper[1], [at - 0.6, at + 0.6], [second + 0.44, top - 0.1]);
        drawSteppedSides(context, top);
        mesh.box('plasterWall', [half - 1.6, ridge - 1.6, -2.4], [half - 1, ridge + 0.35, -1.8], ['bottom']);
        mesh.cylinder('terracotta', [half - 1.3, -2.1], 0.14, [ridge + 0.35, ridge + 0.7], { segments: 10 });
        drawAerial(mesh, [-1.2, ridge - 0.6, back + 0.6], ridge + 1.7);
        context.addBoxCollider({ x0: -half, z0: back, x1: half, z1: front });
    });

/** The ground the slate house takes, its eaves included. */
export const slateHouseSize: Vec2 = [10.2, 8.4];

/** A roof falling to all four sides from the rectangle `inner` at `top` to `outer` at `eave`, each given as half its width and depth. */
const drawApron = (
    context: ChunkContext,
    { inner, outer, top, eave, tiles }: { inner: Vec2; outer: Vec2; top: number; eave: number; tiles: RoofTiles },
): void => {
    const { mesh } = context;
    const low = (sx: number, sz: number): Vec3 => [sx * outer[0], eave, sz * outer[1]];
    const high = (sx: number, sz: number): Vec3 => [sx * inner[0], top, sz * inner[1]];
    const corners: Vec2[] = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
    ];
    corners.forEach(([ax, az], index) => {
        const [bx, bz] = corners[(index + 1) % 4];
        drawSlope(context, [low(ax, az), low(bx, bz), high(bx, bz), high(ax, az)], { tiles });
        mesh.tube('metalPaint', low(ax, az), high(ax, az), 0.05, 5);
        mesh.tube('metalDark', low(ax, az), low(bx, bz), 0.06, 6);
    });
    mesh.level('plasterWall', { x0: -outer[0], z0: -outer[1], x1: outer[0], z1: outer[1] }, eave - 0.02, 'down');
};

/** The stack of stone up the gable of the slate house at `front`, and up its wall at `z` below that, to a cap over its `ridge`. */
const drawSlateStack = (
    context: ChunkContext,
    { front, z, ridge }: { front: number; z: number; ridge: number },
): void => {
    const { mesh } = context;
    mesh.box('greyRubble', [-0.42, -0.2, front - 0.2], [0.42, ridge + 0.75, front + 0.42], ['bottom']);
    mesh.box('greyRubble', [-0.42, -0.2, front + 0.4], [0.42, 2.4, z + 0.3], ['bottom']);
    for (const dx of [-0.36, 0.26])
        for (const dz of [-0.14, 0.26])
            mesh.box('greyRubble', [dx, ridge + 0.75, front + dz], [dx + 0.1, ridge + 1, front + dz + 0.1]);
    mesh.withFrame({ position: [0, front + 0.11], turns: 0 }, () => {
        mesh.box('metalPaint', [-0.53, ridge + 0.96, -0.43], [0.53, ridge + 1.02, 0.43]);
        for (const side of [1, -1])
            drawSlope(
                context,
                [
                    [-0.55, ridge + 1, side * 0.45],
                    [0.55, ridge + 1, side * 0.45],
                    [0.55, ridge + 1.3, 0],
                    [-0.55, ridge + 1.3, 0],
                ],
                { tiles: 'slate' },
            );
    });
};

/**
 * A white house under slate, low and wide: a skirt of slates all round it that comes down nearly to the windows, a steep gable
 * standing up through that, and a stack of rough stone up the middle of the gable to a cap of its own.
 */
export const addSlateHouse = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [4.4, 3.5];
        const [eave, skirt] = [2.62, 3.9];
        mesh.box('schoolPlasterWhite', [-x, -0.2, -z], [x, eave + 0.05, z], ['top', 'bottom']);
        mesh.box('estateRoughcast', [-x - 0.03, -0.2, -z - 0.03], [x + 0.03, 0.75, z + 0.03], ['bottom']);
        const half = 2.7;
        drawApron(context, {
            inner: [half - 0.05, z - 1.25],
            outer: [x + 0.7, z + 0.7],
            top: skirt,
            eave,
            tiles: 'slate',
        });
        const front = z - 0.9;
        const top = 4.05;
        mesh.box('schoolPlasterWhite', [-half, eave, -front], [half, top, front], ['top', 'bottom']);
        const ridge = drawGable(context, {
            half,
            along: [-front, front],
            top,
            pitch: 0.78,
            overhang: 0.5,
            clip: 0,
            walls: 'schoolPlasterWhite',
            tiles: 'slate',
        });
        drawSlateStack(context, { front, z, ridge });
        for (const at of [-1.5, 1.5]) drawWindow(context, front, [at - 0.42, at + 0.42], [skirt + 0.1, skirt + 0.95]);
        drawFrontDoor(context, 2.1, z, false);
        for (const at of [-3.1, -1.5]) drawWindow(context, z, [at - 0.5, at + 0.5], [0.95, 2.2]);
        for (const turns of [1, 2, 3] as const)
            mesh.withFrame({ position: [0, 0], turns }, () => {
                const [out, reach] = turns === 2 ? [z, 2.6] : [x, 1.7];
                for (const at of [-reach, reach]) drawWindow(context, out, [at - 0.5, at + 0.5], [0.95, 2.2]);
            });
        drawAerial(mesh, [1.6, ridge - 1.4, -1.4], ridge + 1.4);
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z + 0.3 });
    });

/** The ground the architect's house takes, its balcony included. */
export const finHouseSize: Vec2 = [9.4, 8.6];

/** A run of thin brick fins standing out of a wall at `z`, from `x0` to `x1`, dark glass behind them. */
const drawFins = ({ mesh }: ChunkContext, z: number, [x0, x1]: Vec2, [sill, head]: Vec2): void => {
    mesh.box('darkWindow', [x0, sill, z - 0.02], [x1, head, z + 0.01], ['n']);
    for (let x = x0; x <= x1 + 0.001; x += 0.27)
        mesh.box('estateBrick', [x - 0.05, sill, z], [x + 0.05, head, z + 0.3], ['n']);
    mesh.box('limestone', [x0 - 0.15, head, z], [x1 + 0.15, head + 0.12, z + 0.34], ['n']);
};

/** A patch of the wall at `z` with every other brick left out of it, for the air. */
const drawVent = ({ mesh }: ChunkContext, z: number, [x, y]: Vec2): void => {
    for (let row = 0; row < 5; row++)
        for (let brick = 0; brick < 3; brick++) {
            const at = x + (brick + (row % 2) / 2) * 0.17;
            mesh.box('darkWindow', [at, y + row * 0.075, z], [at + 0.08, y + row * 0.075 + 0.06, z + 0.006], ['n']);
        }
};

/**
 * A house of orange brick that an architect has been at: white bands from side to side, a balcony that is one box of brick, fins
 * of it standing before the windows of the ground floor, and bricks left out in a pattern where the larder is.
 */
export const addFinHouse = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, back, front] = [4.6, -3.9, 3.2];
        const second = groundFloor;
        const top = groundFloor + upperFloor;
        mesh.box('estateBrick', [-x, -0.2, back], [x, top, front], ['top', 'bottom']);
        for (const y of [second - 0.14, top - 0.34])
            mesh.box('schoolPlasterWhite', [-x - 0.04, y, back - 0.04], [x + 0.04, y + 0.2, front + 0.05]);
        // The low roof, seen only as a lip of tiles from the street, and the white box of the stairs behind it.
        for (const turns of [0, 1, 2, 3] as const) {
            const [half, out] = turns % 2 ? [(front - back) / 2, x] : [x, (front - back) / 2];
            mesh.withFrame({ position: [0, (front + back) / 2], turns }, () =>
                drawSkirt(context, [-half - 0.4, half + 0.4], {
                    inner: [out - 0.5, top + 0.24],
                    outer: [out + 0.4, top - 0.02],
                }),
            );
        }
        mesh.level('concrete', { x0: -x, z0: back, x1: x, z1: front }, top + 0.2);
        mesh.box('schoolPlasterWhite', [-x + 1, top, back + 0.6], [x - 2.4, top + 2.3, front - 2.2], ['bottom']);
        mesh.box('terracotta', [-x + 0.9, top + 2.3, back + 0.5], [x - 2.3, top + 2.38, front - 2.1]);
        drawWindow(context, front - 2.2, [-1.6, -0.2], [top + 0.75, top + 1.95]);
        const out = front + 1;
        mesh.box('schoolPlasterWhite', [-2.6, second - 0.16, front], [1.1, second + 0.02, out], ['n']);
        mesh.box('estateBrick', [-2.6, second + 0.02, front], [1.1, second + 0.86, out], ['n', 'top', 'bottom']);
        mesh.box('limestone', [-2.66, second + 0.86, front], [1.16, second + 0.94, out + 0.06], ['n']);
        drawWindow(context, front, [-2.1, 0.5], [second + 0.9, top - 0.45]);
        drawWindow(context, front, [1.8, 3.8], [second + 0.95, top - 0.45]);
        drawFins(context, front, [-2.3, -0.4], [0.35, 2.3]);
        drawFins(context, front, [2.2, 3.9], [0.35, 2.3]);
        drawVent(context, front, [1.22, top - 0.95]);
        drawVent(context, front, [1.22, second + 0.2]);
        drawFrontDoor(context, 0.9, front, false);
        for (const turns of [1, 2, 3] as const)
            mesh.withFrame({ position: [0, 0], turns }, () => {
                const face = turns === 2 ? -back : x;
                for (const at of [-2, 1.4])
                    for (const floor of [0, second])
                        drawWindow(context, face, [at - 0.6, at + 0.6], [floor + 1, floor + 2.1]);
            });
        drawAerial(mesh, [x - 3, top + 2.3, back + 1.2], top + 4.2);
        context.addBoxCollider({ x0: -x, z0: back, x1: x, z1: front });
    });
