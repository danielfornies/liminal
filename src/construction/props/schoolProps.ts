import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { addLeafClump, type Foliage } from '../elements/nature';
import type { MeshBatcher } from '../MeshBatcher';

/** The bright plastics and paints of a young child's things. */
const primaries = ['toyRed', 'toyYellow', 'toyBlue', 'toyGreen', 'toyTeal', 'toyPink'] as const satisfies MaterialKey[];

/**
 * A board fixed to the wall, its back on the wall and its face at +z: a green chalkboard with a ledge of
 * chalk and a duster, or a whiteboard ghosted with old marker. `width` is along the wall.
 */
export const addClassroomBoard = (
    context: ChunkContext,
    placement: PropPlacement,
    width = 2.8,
    kind: 'chalk' | 'white' = 'chalk',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const [bottom, top] = [0.9, 1.95];
        mesh.box('teak', [-half - 0.04, bottom - 0.04, 0], [half + 0.04, top + 0.04, 0.025]);
        mesh.box(kind === 'chalk' ? 'chalkboard' : 'whiteboard', [-half, bottom, 0.025], [half, top, 0.03]);
        mesh.box('teak', [-half - 0.04, bottom - 0.07, 0.025], [half + 0.04, bottom - 0.03, 0.1]);
        for (let ghost = random.integer(2, 6); ghost > 0; ghost--)
            mesh.orientedBox(
                kind === 'chalk' ? 'plasticWhite' : 'metalDark',
                [random.range(-half + 0.3, half - 0.3), random.range(bottom + 0.2, top - 0.2), 0.032],
                [random.range(0.2, 0.7), 0.012, 0.002],
                [0, 0, random.range(-0.1, 0.1)],
            );
        if (kind === 'chalk') {
            mesh.box('plasticWhite', [-half + 0.3, bottom - 0.03, 0.05], [-half + 0.4, bottom - 0.01, 0.06]);
            mesh.box('fabricDark', [half - 0.5, bottom - 0.03, 0.04], [half - 0.3, bottom + 0.03, 0.09]);
        }
    });

/** A round school clock on the wall, facing +z, its hands at any time and its rim in black plastic. */
export const addWallClock = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.ellipsoid('plasticWhite', [0, 0, 0.02], [0.16, 0.16, 0.012], [0, 1, 0], 0, 10);
        mesh.torus('metalDark', [0, 0, 0.025], 0.16, 0.013, { axis: 'z' });
        mesh.box('metalDark', [-0.004, 0, 0.034], [0.004, 0.13, 0.037]);
        mesh.orientedBox('metalDark', [0, 0, 0.04], [0.008, 0.2, 0.003], [0, 0, random.range(0, Math.PI * 2)]);
    });

/** A rail of coat pegs `count` long at a child's height, facing +z, a coat or a bag hung on most pegs. */
export const addCoatPegs = (context: ChunkContext, placement: PropPlacement, count = 5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const spacing = 0.3;
        const half = (count * spacing) / 2;
        mesh.box('woodPanel', [-half, 1.08, 0], [half, 1.2, 0.025]);
        for (let peg = 0; peg < count; peg++) {
            const x = -half + (peg + 0.5) * spacing;
            mesh.tube('chrome', [x, 1.14, 0.02], [x, 1.14, 0.08], 0.01, 5);
            if (!random.chance(0.7)) continue;

            const coat = random.pick([...primaries, 'fabricDark', 'fabric'] as const);
            if (random.chance(0.6)) {
                mesh.roundedBox(coat, [x - 0.12, 0.55, 0.07], [x + 0.12, 1.12, 0.14], 0.03, 1);
                mesh.box(coat, [x - 0.1, 0.5, 0.075], [x + 0.1, 0.6, 0.135]);
            } else mesh.roundedBox(coat, [x - 0.1, 0.62, 0.09], [x + 0.1, 1.1, 0.22], 0.04, 1);
        }
    });

/** A tall wooden stationery cupboard against a wall, its doors shut or one standing ajar on shelves of paper. */
export const addSchoolCupboard = (context: ChunkContext, placement: PropPlacement, width = 0.9): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const ajar = random.chance(0.3);
        mesh.box('woodPanel', [-half, 0, 0], [half, 1.85, 0.5], ['bottom']);
        mesh.box('darkPaint', [-0.004, 0.08, 0.5], [0.004, 1.8, 0.502]);
        for (const side of [-1, 1] as const) {
            if (ajar && side === 1) {
                for (const y of [0.4, 0.9, 1.4]) mesh.box('plasticWhite', [0.05, y, 0.1], [half - 0.04, y + 0.2, 0.45]);
                mesh.orientedBox('woodPanel', [half - 0.14, 0.95, 0.68], [0.02, 1.7, 0.42], [0, -0.57, 0]);
                continue;
            }
            mesh.box('darkPaint', [side * 0.03 - 0.002, 0.9, 0.5], [side * 0.03 + 0.002, 1.1, 0.51]);
            mesh.sphere('brass', [side * 0.07, 0.95, 0.51], 0.014, 5);
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: ajar ? 0.85 : 0.5 });
    });

/** A glass-fronted trophy cabinet on the wall, its shelves of cups, shields and pennants, facing +z. */
export const addTrophyCabinet = (context: ChunkContext, placement: PropPlacement, width = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        mesh.box('woodPanel', [-half, 0.7, 0], [half, 1.95, 0.38]);
        mesh.box('feltGreen', [-half + 0.04, 0.74, 0.02], [half - 0.04, 1.91, 0.04]);
        mesh.box('glass', [-half + 0.03, 0.76, 0.37], [half - 0.03, 1.9, 0.375]);
        mesh.box('woodPanel', [-half, 0, 0.02], [half, 0.7, 0.4], ['bottom']);
        for (const y of [1.1, 1.5]) mesh.box('glass', [-half + 0.04, y, 0.04], [half - 0.04, y + 0.012, 0.34]);
        for (const shelf of [0.76, 1.12, 1.52]) {
            for (let cup = 0; cup < random.integer(2, 5); cup++) {
                const [x, tall] = [random.range(-half + 0.15, half - 0.15), random.range(0.12, 0.26)];
                mesh.cylinder('brass', [x, 0.2], 0.025, [shelf, shelf + 0.03], { segments: 6 });
                mesh.cylinder('brass', [x, 0.2], 0.012, [shelf + 0.03, shelf + tall * 0.6], { segments: 5 });
                mesh.cylinder('brass', [x, 0.2], 0.04, [shelf + tall * 0.6, shelf + tall], {
                    segments: 7,
                    topRadius: 0.065,
                });
            }
        }
        mesh.box(random.pick(['toyRed', 'toyBlue'] as const), [half - 0.25, 1.62, 0.05], [half - 0.1, 1.85, 0.06]);
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.4 });
    });

/** A drinking fountain bolted to the wall: a steel basin on a plinth of tile, a bubbler, a worn push button. */
export const addDrinkingFountain = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('schoolDadoGreen', [-0.22, 0.2, 0], [0.22, 0.78, 0.2]);
        mesh.roundedBox('chrome', [-0.24, 0.78, 0], [0.24, 0.86, 0.42], 0.03, 1);
        mesh.box('metalDark', [-0.14, 0.86, 0.06], [0.14, 0.865, 0.34]);
        mesh.tube('chrome', [0, 0.86, 0.08], [0, 0.98, 0.08], 0.015, 6);
        mesh.sphere('chrome', [0, 0.98, 0.1], 0.02, 6);
        mesh.sphere('chrome', [0.17, 0.82, 0.43], 0.025, 6);
        context.addBoxCollider({ x0: -0.25, z0: 0, x1: 0.25, z1: 0.43 }, { top: 1 });
    });

/** A cork noticeboard on the wall, facing +z: papers pinned in drifts, most of them curled or fallen. */
export const addWallBoard = (context: ChunkContext, placement: PropPlacement, width = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        mesh.box('woodPanel', [-half - 0.03, 1.0, 0], [half + 0.03, 1.95, 0.02]);
        mesh.box('corkBoard', [-half, 1.03, 0.02], [half, 1.92, 0.03]);
        for (let sheet = random.integer(4, 14); sheet > 0; sheet--)
            mesh.orientedBox(
                random.pick(['plasticWhite', 'plasticWhite', 'toyYellow', 'toyPink', 'toyBlue'] as const),
                [random.range(-half + 0.15, half - 0.15), random.range(1.15, 1.8), 0.034],
                [random.range(0.15, 0.3), random.range(0.2, 0.3), 0.003],
                [0, 0, random.range(-0.25, 0.25)],
            );
    });

/**
 * A display board of children's work on the wall, facing +z, `width` wide: sugar paper in a bright colour
 * with a border of corrugated card, paintings and cut-out animals mounted on it in rows, a title in cut letters.
 */
export const addDisplayBoard = (context: ChunkContext, placement: PropPlacement, width = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const sheet = random.pick(['toyBlue', 'toyGreen', 'toyYellow', 'toyTeal', 'toyPink'] as const);
        mesh.box('corkBoard', [-half - 0.03, 0.9, 0], [half + 0.03, 1.95, 0.015]);
        mesh.box(sheet, [-half, 0.94, 0.015], [half, 1.91, 0.02]);
        for (let letter = 0; letter < 7; letter++)
            mesh.box(
                random.pick(primaries),
                [-0.6 + letter * 0.17, 1.72, 0.02],
                [-0.6 + letter * 0.17 + 0.12, 1.84, 0.024],
            );
        const columns = Math.max(2, Math.floor(width / 0.5));
        for (let column = 0; column < columns; column++)
            for (let row = 0; row < 2; row++) {
                const x = -half + 0.12 + (column + 0.5) * ((width - 0.24) / columns);
                const y = 1.05 + row * 0.32;
                mesh.box('plasticWhite', [x - 0.19, y, 0.02], [x + 0.19, y + 0.27, 0.0225]);
                if (random.chance(0.85))
                    mesh.box(random.pick(primaries), [x - 0.16, y + 0.03, 0.0225], [x + 0.16, y + 0.24, 0.025]);
            }
    });

/** A red fire extinguisher hung on the wall on its bracket, facing +z, a hose coiled to its side and a cream label on it. */
export const addFireExtinguisher = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('paintRed', [0, 0.1], 0.07, [0.55, 1.1], { segments: 8 });
        mesh.cylinder('paintRed', [0, 0.1], 0.035, [1.1, 1.18], { segments: 6 });
        mesh.box('metalDark', [-0.045, 1.14, 0.02], [0.045, 1.2, 0.16]);
        mesh.box('plasticBeige', [-0.04, 0.75, 0.0], [0.04, 0.95, 0.172]);
        mesh.box('metalDark', [-0.08, 0.5, 0.0], [0.08, 0.53, 0.04]);
        mesh.box('metalDark', [-0.08, 0.95, 0.0], [0.08, 0.98, 0.04]);
    });

/** A green running-man sign over a doorway, facing +z, lit from within. */
export const addExitSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('metalDark', [-0.22, 2.22, 0], [0.22, 2.38, 0.05]);
        mesh.box('ledGreen', [-0.2, 2.24, 0.05], [0.2, 2.36, 0.055]);
        mesh.box('plasticWhite', [-0.12, 2.27, 0.055], [0.0, 2.33, 0.057]);
        mesh.box('plasticWhite', [0.04, 2.27, 0.055], [0.12, 2.3, 0.057]);
    });

/**
 * An infants' classroom sink, against a wall and facing +z: a low steel basin on a children's-height bench,
 * a tap, and above it a rack of coloured plastic trays and aprons on hooks.
 */
export const addInfantsSink = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('birch', [-0.6, 0, 0], [0.6, 0.55, 0.45], ['bottom']);
        mesh.box('chrome', [-0.35, 0.55, 0.05], [0.0, 0.58, 0.4]);
        mesh.tube('chrome', [-0.18, 0.58, 0.08], [-0.18, 0.78, 0.08], 0.012, 4);
        mesh.tube('chrome', [-0.18, 0.78, 0.08], [-0.18, 0.78, 0.2], 0.01, 4);
        mesh.box('birch', [0.0, 0.55, 0.0], [0.6, 0.58, 0.45]);
        for (let tray = 0; tray < 6; tray++)
            mesh.box(
                random.pick(primaries),
                [0.05 + (tray % 3) * 0.17, 0.58 + Math.floor(tray / 3) * 0.06, 0.08],
                [0.19 + (tray % 3) * 0.17, 0.63 + Math.floor(tray / 3) * 0.06, 0.38],
            );
        for (let hook = 0; hook < 4; hook++)
            mesh.box(random.pick(primaries), [-0.55 + hook * 0.3, 1.0, 0.0], [-0.4 + hook * 0.3, 1.45, 0.02]);
        mesh.box('woodPanel', [-0.6, 0.98, 0.0], [0.6, 1.02, 0.03]);
        context.addBoxCollider({ x0: -0.6, z0: 0, x1: 0.6, z1: 0.45 });
        context.addSurface({ x0: 0.0, z0: 0.0, x1: 0.6, z1: 0.45 }, 0.58, 'counter');
    });

/** A small chair for a small child, drawn at `position` in the current frame, turned `turns` quarters. */
const drawTinyChair = (mesh: MeshBatcher, position: Vec2, turns: 0 | 1 | 2 | 3, shell: MaterialKey): void =>
    mesh.withFrame({ position, turns }, () => {
        mesh.roundedBox(shell, [-0.14, 0.26, -0.14], [0.14, 0.29, 0.14], 0.01, 1);
        mesh.roundedBox(shell, [-0.14, 0.3, -0.16], [0.14, 0.52, -0.13], 0.01, 1);
        for (const x of [-0.12, 0.12])
            for (const z of [-0.12, 0.12]) mesh.tube('metalPaint', [x, 0, z], [x, 0.26, z], 0.01, 4);
    });

/**
 * A low table for small children with `seats` tiny chairs round it, each pushed in or out and in a bright
 * colour of its own; the top is birch or a primary colour.
 */
export const addChildTable = (context: ChunkContext, placement: PropPlacement, seats = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = random.chance(0.5) ? 'birch' : random.pick(primaries);
        const [halfX, halfZ] = seats > 4 ? [0.6, 0.4] : [0.4, 0.4];
        mesh.roundedBox(top, [-halfX, 0.46, -halfZ], [halfX, 0.5, halfZ], 0.015, 1);
        for (const x of [-halfX + 0.05, halfX - 0.05])
            for (const z of [-halfZ + 0.05, halfZ - 0.05]) mesh.tube('metalPaint', [x, 0, z], [x, 0.46, z], 0.016, 4);
        const places: [Vec2, 0 | 1 | 2 | 3][] = [
            [[-halfX / 2, halfZ + 0.2], 2],
            [[halfX / 2, -halfZ - 0.2], 0],
            [[-halfX / 2, -halfZ - 0.2], 0],
            [[halfX / 2, halfZ + 0.2], 2],
            [[-halfX - 0.2, 0], 1],
            [[halfX + 0.2, 0], 3],
        ];
        const shell = random.pick(primaries);
        for (const [at, turns] of places.slice(0, seats)) {
            const push = random.range(-0.08, 0.1);
            const out: Vec2 =
                turns % 2
                    ? [at[0] + (turns === 1 ? -1 : 1) * push, at[1]]
                    : [at[0], at[1] + (turns === 2 ? -1 : 1) * push];
            drawTinyChair(mesh, out, turns, random.chance(0.6) ? shell : random.pick(primaries));
        }
        context.addBoxCollider({ x0: -halfX - 0.3, z0: -halfZ - 0.3, x1: halfX + 0.3, z1: halfZ + 0.3 }, { top: 0.55 });
        context.addSurface({ x0: -halfX, z0: -halfZ, x1: halfX, z1: halfZ }, 0.5, 'table');
    });

/** A row of `count` open cubbies for children's things, facing +z, a coloured tray in each and coats on top. */
export const addCubbies = (context: ChunkContext, placement: PropPlacement, count = 5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = (count * 0.36) / 2;
        mesh.box('birch', [-half, 0, 0], [half, 0.9, 0.36], ['bottom']);
        for (let cubby = 0; cubby < count; cubby++) {
            const x = -half + cubby * 0.36;
            mesh.box('darkPaint', [x + 0.03, 0.05, 0.1], [x + 0.33, 0.43, 0.361]);
            mesh.box('darkPaint', [x + 0.03, 0.48, 0.1], [x + 0.33, 0.86, 0.361]);
            for (const y of [0.05, 0.48])
                if (random.chance(0.8))
                    mesh.box(random.pick(primaries), [x + 0.05, y, 0.14], [x + 0.31, y + 0.1, 0.359]);
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.36 });
    });

/** A rug laid for story time, `size` wide and deep, squared off in a patchwork of primary colours. */
export const addPlayRug = (context: ChunkContext, placement: PropPlacement, size: Vec2 = [2.6, 2.2]): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [halfX, halfZ] = [size[0] / 2, size[1] / 2];
        mesh.roundedBox('greenRug', [-halfX, 0, -halfZ], [halfX, 0.012, halfZ], 0.005, 1);
        const squares = [Math.round(size[0] / 0.4), Math.round(size[1] / 0.4)];
        for (let column = 0; column < squares[0]; column++)
            for (let row = 0; row < squares[1]; row++) {
                if (!random.chance(0.35)) continue;

                const [x, z] = [
                    -halfX + (column + 0.5) * (size[0] / squares[0]),
                    -halfZ + (row + 0.5) * (size[1] / squares[1]),
                ];
                mesh.box(random.pick(primaries), [x - 0.15, 0.011, z - 0.15], [x + 0.15, 0.015, z + 0.15]);
            }
    });

/** Wooden building blocks and a few plastic toys left in a heap on the floor. */
export const addToyBlocks = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let block = random.integer(4, 9); block > 0; block--) {
            const size = random.range(0.05, 0.09);
            const [x, z] = [random.range(-0.25, 0.25), random.range(-0.25, 0.25)];
            const stacked = random.chance(0.3) ? size * 2 : 0;
            mesh.orientedBox(
                random.pick(primaries),
                [x, size / 2 + stacked, z],
                [size, size, size],
                [0, random.range(0, 1.5), 0],
                0.004,
            );
        }
        context.addCircleCollider([0, 0], 0.3, { top: 0.1 });
    });

/** A basketball hoop on a backboard fixed to the wall, facing +z, a net of white cord under its orange rim. */
export const addBasketballHoop = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('metalDark', [-0.05, 3.0, 0], [0.05, 3.5, 0.2]);
        mesh.box('plasticWhite', [-0.9, 2.95, 0.2], [0.9, 4.0, 0.23]);
        mesh.box('plasticRed', [-0.3, 3.05, 0.231], [0.3, 3.4, 0.234]);
        mesh.box('plasticWhite', [-0.27, 3.08, 0.234], [0.27, 3.37, 0.236]);
        mesh.torus('plasticRed', [0, 3.05, 0.65], 0.23, 0.012, { axis: 'y' });
        mesh.box('metalDark', [-0.04, 3.04, 0.23], [0.04, 3.07, 0.42]);
        for (let strand = 0; strand < 8; strand++) {
            const angle = (strand / 8) * Math.PI * 2;
            mesh.tube(
                'plasticWhite',
                [Math.cos(angle) * 0.23, 3.05, 0.65 + Math.sin(angle) * 0.23],
                [Math.cos(angle) * 0.13, 2.75, 0.65 + Math.sin(angle) * 0.13],
                0.004,
                3,
            );
        }
    });

/** Wall bars `length` wide fixed to the wall, facing +z: two wooden uprights and rungs the height of a child's reach. */
export const addWallBars = (context: ChunkContext, placement: PropPlacement, length = 3): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        for (const x of [-half, 0, half - 0.06]) mesh.box('woodPanel', [x, 0, 0], [x + 0.06, 2.7, 0.06]);
        for (let rung = 0; rung < 17; rung++)
            mesh.tube('birch', [-half, 0.14 + rung * 0.15, 0.1], [half, 0.14 + rung * 0.15, 0.1], 0.016, 5);
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.14 });
    });

/** A knotted rope hung from the gym ceiling, its tail a hand's breadth off the floor. */
export const addClimbingRope = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = context.ceilingHeight - 0.05;
        mesh.box('metalDark', [-0.1, top, -0.1], [0.1, top + 0.05, 0.1]);
        mesh.tube('rope', [0, top, 0], [0, 0.3, 0], 0.025, 6);
        for (const y of [0.45, 0.7, 1.0]) mesh.sphere('rope', [0, y + random.range(-0.03, 0.03), 0], 0.04, 6);
        mesh.box('rope', [-0.025, 0.2, -0.025], [0.025, 0.3, 0.025]);
        context.addCircleCollider([0, 0], 0.12, { top: 2.6 });
    });

/** A stack of thick blue gym mats on the floor, slipped a little out of line. */
export const addGymMats = (context: ChunkContext, placement: PropPlacement, count = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let mat = 0; mat < count; mat++)
            mesh.orientedBox(
                'schoolGymMat',
                [random.range(-0.05, 0.05), 0.06 + mat * 0.12, random.range(-0.05, 0.05)],
                [1.8, 0.11, 0.9],
                [0, random.range(-0.05, 0.05), 0],
                0.03,
            );
        context.addBoxCollider({ x0: -0.95, z0: -0.5, x1: 0.95, z1: 0.5 }, { top: count * 0.12 + 0.1 });
    });

/** A long gym bench, its plank seat on two sled runners, wide enough for three. */
export const addGymBench = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.roundedBox(random.pick(['birch', 'woodPanel'] as const), [-half, 0.34, -0.14], [half, 0.4, 0.14], 0.01, 1);
        for (const z of [-0.12, 0.12]) {
            mesh.box('metalPaint', [-half + 0.1, 0.02, z - 0.015], [half - 0.1, 0.04, z + 0.015]);
            for (const x of [-half + 0.2, half - 0.2])
                mesh.box('metalPaint', [x - 0.015, 0.02, z - 0.015], [x + 0.015, 0.34, z + 0.015]);
        }
        context.addBoxCollider({ x0: -half, z0: -0.15, x1: half, z1: 0.15 }, { top: 0.45 });
        context.addSeat([0, 0.4, 0], { span: half - 0.3, backless: true });
    });

/**
 * A canteen table `length` along x, its two benches folded out from it on steel frames: a laminate top and
 * a seat each side. Offers a seat either way along both benches.
 */
export const addCanteenTable = (
    context: ChunkContext,
    placement: PropPlacement,
    length = 3.6,
    seating: 'benches' | 'stools' = 'benches',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const top = random.pick(['laminate', 'laminate', 'plasticBeige', 'woodPanel'] as const);
        mesh.roundedBox(top, [-half, 0.72, -0.4], [half, 0.76, 0.4], 0.01, 1);
        if (seating === 'stools') {
            const stools = Math.floor(length / 0.9);
            for (const side of [-1, 1] as const)
                for (let stool = 0; stool < stools; stool++) {
                    const x = -half + (length / stools) * (stool + 0.5);
                    mesh.cylinder('plasticBeige', [x, side * 0.62], 0.16, [0.43, 0.46], { segments: 8 });
                    mesh.tube('metalPaint', [x, 0.43, side * 0.62], [x, 0.43, side * 0.45], 0.012, 4);
                    context.addSeat([x, 0.46, side * 0.62], { span: 0 });
                }
            for (const x of [-half + 0.3, half - 0.3]) {
                mesh.box('metalPaint', [x - 0.03, 0, -0.04], [x + 0.03, 0.72, 0.04]);
                mesh.box('metalPaint', [x - 0.25, 0.0, -0.04], [x + 0.25, 0.03, 0.04]);
                mesh.box('metalPaint', [x - 0.03, 0.4, -0.45], [x + 0.03, 0.43, 0.45]);
            }
            context.addBoxCollider({ x0: -half, z0: -0.8, x1: half, z1: 0.8 }, { top: 0.8 });
            context.addSurface({ x0: -half + 0.1, z0: -0.35, x1: half - 0.1, z1: 0.35 }, 0.76, 'table');
            return;
        }
        for (const side of [-1, 1] as const) {
            mesh.roundedBox(
                'plasticBeige',
                [-half + 0.1, 0.42, side * 0.55 - 0.15],
                [half - 0.1, 0.46, side * 0.55 + 0.15],
                0.01,
                1,
            );
            context.addSeat([0, 0.46, side * 0.55], { span: half - 0.5, backless: true });
        }
        for (const x of [-half + 0.3, half - 0.3]) {
            mesh.box('metalPaint', [x - 0.02, 0, -0.7], [x + 0.02, 0.04, 0.7]);
            for (const z of [-0.35, 0.35]) mesh.box('metalPaint', [x - 0.02, 0, z - 0.02], [x + 0.02, 0.72, z + 0.02]);
            for (const side of [-1, 1] as const)
                mesh.box('metalPaint', [x - 0.02, 0.04, side * 0.55 - 0.02], [x + 0.02, 0.42, side * 0.55 + 0.02]);
        }
        context.addBoxCollider({ x0: -half, z0: -0.7, x1: half, z1: 0.7 }, { top: 0.8 });
        context.addSurface({ x0: -half + 0.1, z0: -0.35, x1: half - 0.1, z1: 0.35 }, 0.76, 'table');
    });

/**
 * A serving line `length` along the wall, its back on it, facing +z: a kitchen hatch with its steel shutter part
 * down, a stainless counter of hot cabinets with lidded wells and a glass sneeze guard over them, a tray rail
 * along the front, a stack of trays and a bin of cutlery at its start, and a till at its end.
 */
export const addServingCounter = (context: ChunkContext, placement: PropPlacement, length = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('darkPaint', [-half + 0.2, 0.95, 0], [half - 0.2, 2.05, 0.02]);
        const shutter = random.range(0.2, 1);
        mesh.box('shutterSteel', [-half + 0.2, 2.05 - shutter, 0.02], [half - 0.2, 2.05, 0.06]);
        mesh.box('chrome', [-half + 0.15, 2.05, 0], [half - 0.15, 2.09, 0.08]);
        mesh.box('chrome', [-half + 0.15, 0.91, 0], [half - 0.15, 0.95, 0.08]);
        mesh.box('metalPaint', [-half, 0, 0.04], [half, 0.86, 0.7], ['bottom']);
        mesh.roundedBox('chrome', [-half - 0.02, 0.86, 0.02], [half + 0.02, 0.9, 0.74], 0.01, 1);
        const cabinets = Math.max(2, Math.floor((length - 1.2) / 0.8));
        for (let cabinet = 0; cabinet < cabinets; cabinet++) {
            const x = -half + 0.7 + cabinet * ((length - 1.4) / cabinets);
            mesh.box('chrome', [x, 0.9, 0.12], [x + (length - 1.4) / cabinets - 0.06, 0.96, 0.62]);
            if (random.chance(0.6))
                mesh.box('metalDark', [x + 0.04, 0.96, 0.18], [x + (length - 1.4) / cabinets - 0.1, 0.99, 0.56]);
        }
        mesh.box('chrome', [-half, 0.7, 0.7], [half, 0.72, 0.9]);
        mesh.box('chrome', [-half, 0.42, 0.7], [half, 0.44, 0.9]);
        for (const x of [-half + 0.1, 0, half - 0.1]) mesh.tube('chrome', [x, 0.72, 0.9], [x, 0.0, 0.9], 0.015, 4);
        mesh.orientedBox('glass', [0.0, 1.22, 0.5], [length - 1.3, 0.012, 0.5], [0.5, 0, 0]);
        for (const x of [-half + 0.65, half - 0.65]) mesh.tube('chrome', [x, 0.96, 0.3], [x, 1.4, 0.3], 0.012, 4);
        for (let stack = 0; stack < 2; stack++) {
            const x = -half + 0.3 + stack * 0.5;
            for (let tray = 0; tray < random.integer(3, 9); tray++)
                mesh.box('plasticBeige', [x - 0.2, 0.9 + tray * 0.02, 0.15], [x + 0.2, 0.92 + tray * 0.02, 0.45]);
        }
        mesh.box('metalPaint', [half - 0.5, 0.9, 0.2], [half - 0.15, 1.1, 0.5]);
        mesh.box('ledGreen', [half - 0.45, 1.0, 0.495], [half - 0.3, 1.04, 0.5]);
        context.withDetail('serving-line', () => {
            for (let bin = 0; bin < 3; bin++)
                mesh.box('chrome', [-half + 0.05 + bin * 0.14, 0.9, 0.55], [-half + 0.17 + bin * 0.14, 0.99, 0.65]);
            for (let pan = 0; pan < cabinets; pan++)
                mesh.box(
                    random.pick(['paintYellow', 'paintRed', 'plasticBeige'] as const),
                    [-half + 0.8 + pan * ((length - 1.4) / cabinets), 0.97, 0.3],
                    [-half + 1.1 + pan * ((length - 1.4) / cabinets), 0.99, 0.5],
                );
        });
        context.addBoxCollider({ x0: -half - 0.02, z0: 0, x1: half + 0.02, z1: 0.92 });
        context.addSurface({ x0: -half, z0: 0.1, x1: half, z1: 0.7 }, 0.9, 'counter');
    });

/**
 * Curtains for the stage in `stage` (chunk coordinates), hung from a pelmet under the ceiling along the
 * wall at `backSide`: folds of velvet across the back and a wing at each end, with a gap between them.
 */
export const addStageCurtains = (context: ChunkContext, stage: Rect, backSide: Side, floor: number): void => {
    const { mesh, random } = context;
    const velvet = random.pick(['plumVelvet', 'tealVelvet', 'grandVelvetBlue', 'velvet'] as const);
    const alongZ = backSide === 'w' || backSide === 'e';
    const [start, end] = alongZ ? [stage.z0, stage.z1] : [stage.x0, stage.x1];
    const wall = { n: stage.z0, s: stage.z1, w: stage.x0, e: stage.x1 }[backSide];
    const inward = backSide === 'n' || backSide === 'w' ? 1 : -1;
    // The stage may reach the wall's middle, so the curtains start at its face.
    const flush = worldConfig.wallHalfThickness;
    const top = Math.min(context.ceilingHeight - 0.5, 4.4);
    const fold = (along: number, depth: number, drop: number) => {
        const [near, far] = [wall + inward * (flush + 0.05), wall + inward * (flush + 0.05 + depth)].sort(
            (a, b) => a - b,
        );
        const [a0, a1] = [along, along + 0.22];
        const [low, high] = [floor + drop, top];
        if (alongZ) mesh.box(velvet, [near, low, a0], [far, high, a1], ['bottom']);
        else mesh.box(velvet, [a0, low, near], [a1, high, far], ['bottom']);
    };
    for (let along = start + 0.1; along < end - 0.3; along += 0.3) {
        const edge = along < start + 1.3 || along > end - 1.6;
        fold(along, edge ? 0.35 + random.range(0, 0.1) : 0.12 + random.range(0, 0.08), 0);
    }
    const [near, far] = [wall + inward * (flush + 0.02), wall + inward * (flush + 0.42)].sort((a, b) => a - b);
    if (alongZ) mesh.box('velvet', [near, top, start], [far, top + 0.4, end]);
    else mesh.box('velvet', [start, top, near], [end, top + 0.4, far]);
};

/** A school's wheeled fume cupboard against the wall, facing +z: a white hood with its glass sash raised part-way. */
export const addFumeCupboard = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('plasticWhite', [-0.8, 0, 0], [0.8, 0.85, 0.7], ['bottom']);
        mesh.box('metalDark', [-0.8, 0.85, 0], [0.8, 0.9, 0.7]);
        mesh.box('plasticWhite', [-0.8, 0.9, 0], [0.8, 2.2, 0.06]);
        for (const x of [-0.8, 0.76]) mesh.box('plasticWhite', [x, 0.9, 0.06], [x + 0.04, 2.2, 0.7]);
        mesh.box('plasticWhite', [-0.8, 2.1, 0.06], [0.8, 2.3, 0.7]);
        const sash = random.range(0.9, 1.5);
        mesh.box('glass', [-0.74, sash, 0.68], [0.74, sash + 0.9 > 2.1 ? 2.1 : sash + 0.9, 0.69]);
        mesh.box('chrome', [-0.2, 0.9, 0.3], [0.2, 0.93, 0.6]);
        context.addBoxCollider({ x0: -0.8, z0: 0, x1: 0.8, z1: 0.72 });
        context.addSurface({ x0: -0.7, z0: 0.05, x1: 0.7, z1: 0.65 }, 0.9, 'counter');
    });

/** A lab bench `length` along x with a sink and a brass gas tap at each end, a stool by every pair of taps. */
export const addLabBench = (context: ChunkContext, placement: PropPlacement, length = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('woodPanel', [-half, 0, -0.4], [half, 0.84, 0.4], ['bottom']);
        mesh.roundedBox('metalDark', [-half - 0.03, 0.84, -0.44], [half + 0.03, 0.89, 0.44], 0.01, 1);
        for (const side of [-1, 1] as const) {
            const x = side * (half - 0.4);
            mesh.box('chrome', [x - 0.2, 0.885, -0.15], [x + 0.2, 0.89, 0.15]);
            mesh.tube('chrome', [x, 0.89, -0.2], [x, 1.1, -0.2], 0.012, 5);
            mesh.tube('chrome', [x, 1.1, -0.2], [x, 1.1, -0.02], 0.012, 5);
            mesh.tube(
                'plasticYellow',
                [x + 0.35 * side * -1, 0.89, 0.25],
                [x + 0.35 * side * -1, 0.97, 0.25],
                0.012,
                5,
            );
            mesh.sphere('metalDark', [x + 0.35 * side * -1, 0.98, 0.25], 0.02, 5);
        }
        for (let stool = 0; stool < Math.floor(length / 1.2); stool++) {
            const [x, z] = [-half + 0.7 + stool * 1.2, random.pick([-0.75, 0.75])];
            mesh.cylinder('plasticBeige', [x + random.range(-0.1, 0.1), z], 0.17, [0.58, 0.62], { segments: 8 });
            mesh.tube('metalPaint', [x, 0, z], [x, 0.58, z], 0.015, 4);
            mesh.torus('metalPaint', [x, 0.25, z], 0.15, 0.008, { axis: 'y' });
        }
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.44, x1: half + 0.03, z1: 0.44 }, { top: 0.9 });
        context.addSurface({ x0: -half + 0.5, z0: -0.4, x1: half - 0.5, z1: 0.4 }, 0.89, 'table');
    });

/** A teaching model of a human skeleton hung from a stand on castors: skull, ribs, spine, pelvis and limbs of cream plastic. */
export const addModelSkeleton = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const bone = 'grandIvory';
        for (const angle of [0.6, 2.2, 3.8, 5.4])
            mesh.tube('metalDark', [0, 0.08, 0], [Math.cos(angle) * 0.3, 0.04, Math.sin(angle) * 0.3], 0.015, 4);
        mesh.tube('metalDark', [0, 0.08, 0], [0, 1.8, -0.1], 0.012, 5);
        mesh.tube('metalDark', [0, 1.8, -0.1], [0, 1.8, 0], 0.01, 4);
        mesh.tube(bone, [0, 0.95, 0], [0, 1.5, 0], 0.02, 5);
        for (let rib = 0; rib < 5; rib++)
            mesh.torus(bone, [0, 1.52 - rib * 0.06, 0.02], 0.1 - Math.abs(rib - 1.5) * 0.008, 0.007, { axis: 'y' });
        mesh.ellipsoid(bone, [0, 0.9, 0], [0.11, 0.06, 0.07]);
        mesh.sphere(bone, [0, 1.68, 0.01], 0.09, 8);
        mesh.box(bone, [-0.05, 1.58, 0.03], [0.05, 1.62, 0.09]);
        for (const side of [-1, 1] as const) {
            mesh.tube(bone, [side * 0.14, 1.5, 0], [side * 0.2, 1.05, 0.04], 0.014, 4);
            mesh.tube(bone, [side * 0.2, 1.05, 0.04], [side * 0.16, 0.8, 0.1], 0.012, 4);
            mesh.tube(bone, [side * 0.07, 0.88, 0], [side * 0.09, 0.45, 0.02], 0.02, 5);
            mesh.tube(bone, [side * 0.09, 0.45, 0.02], [side * 0.09, 0.1, 0.0], 0.016, 5);
        }
        context.addCircleCollider([0, 0], 0.32, { top: 1.9 });
    });

/** A low children's bookshelf `length` wide and chest-high, books face-out in bright covers and a box of picture books on top. */
export const addLowShelf = (context: ChunkContext, placement: PropPlacement, length = 1.4): void =>
    context.withFrame(placement, () =>
        context.withFrame({ position: [0, 0.15], turns: 0 }, () => {
            const { mesh, random } = context;
            const half = length / 2;
            mesh.box('birch', [-half, 0, -0.15], [half, 1.0, -0.13]);
            for (const x of [-half, half - 0.02]) mesh.box('birch', [x, 0, -0.15], [x + 0.02, 1.0, 0.15]);
            for (const y of [0, 0.32, 0.66, 0.98]) mesh.box('birch', [-half, y, -0.15], [half, y + 0.02, 0.15]);
            for (const y of [0.02, 0.34, 0.68]) {
                let x = -half + 0.04;
                while (x < half - 0.1) {
                    const thick = random.range(0.15, 0.26);
                    if (random.chance(0.15)) {
                        x += thick;
                        continue;
                    }
                    mesh.box(random.pick(primaries), [x, y, -0.05], [x + thick * 0.4, y + 0.26, 0.13]);
                    x += thick * 0.4 + 0.01;
                }
            }
            context.addBoxCollider({ x0: -half, z0: -0.15, x1: half, z1: 0.15 }, { top: 1 });
            context.addSurface({ x0: -half + 0.05, z0: -0.13, x1: half - 0.05, z1: 0.13 }, 1.0, 'shelf');
        }),
    );

/** A study carrel: a desk with a lamp, hemmed in at both sides and the back by a screen of grey fabric panel. */
export const addStudyCarrel = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox('laminate', [-0.45, 0.72, -0.3], [0.45, 0.76, 0.3], 0.01, 1);
        for (const x of [-0.43, 0.43]) mesh.box('metalPaint', [x - 0.015, 0, -0.28], [x + 0.015, 0.72, 0.28]);
        for (const x of [-0.47, 0.45]) mesh.box('officeFabricPanel', [x, 0.72, -0.32], [x + 0.02, 1.4, 0.3]);
        mesh.box('officeFabricPanel', [-0.47, 0.72, -0.34], [0.47, 1.4, -0.31]);
        if (random.chance(0.7)) {
            mesh.tube('metalDark', [0.3, 0.76, -0.2], [0.3, 1.0, -0.15], 0.008, 4);
            mesh.cylinder('brass', [0.3, -0.12], 0.07, [0.98, 1.04], { segments: 6, topRadius: 0.02 });
        }
        context.addBoxCollider({ x0: -0.47, z0: -0.34, x1: 0.47, z1: 0.32 });
        context.addSurface({ x0: -0.4, z0: -0.25, x1: 0.4, z1: 0.25 }, 0.76, 'desk');
    });

/** A big projection screen rolled down over a wall's middle, facing +z, its case above and a pull-cord to one side. */
export const addProjectionScreen = (context: ChunkContext, placement: PropPlacement, width = 3.4): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        mesh.roundedBox('metalPaint', [-half - 0.05, 2.9, 0], [half + 0.05, 3.05, 0.14], 0.03, 1);
        mesh.box('plasticWhite', [-half, 1.0, 0.1], [half, 2.9, 0.105]);
        mesh.box('metalDark', [-half, 0.96, 0.095], [half, 1.0, 0.11]);
        mesh.tube('rope', [half - 0.1, 1.0, 0.1], [half - 0.1, 0.7, 0.1], 0.004, 3);
    });

/** A tree of the quad, `height` tall: a grey trunk under a rounded crown, its roots in a ring of mown lawn. */
export const addCampusTree = (context: ChunkContext, placement: PropPlacement, height = 5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const leaves: Foliage = random.pick(['foliageDark', 'foliageOlive'] as const);
        mesh.taperedTube('deadwood', [0, 0, 0], [random.range(-0.1, 0.1), height * 0.55, 0], [0.22, 0.12], 7);
        const crown = height * 0.32;
        for (const [dx, dz, lift] of [
            [0, 0, 0],
            [crown * 0.5, crown * 0.2, -0.3],
            [-crown * 0.4, -crown * 0.3, -0.2],
        ] as const)
            addLeafClump(context, leaves, [dx, height * 0.7 + lift, dz], {
                radii: [crown, crown * 0.8, crown],
                roughness: 0.3,
                detail: 1,
            });
        context.addCircleCollider([0, 0], 0.3);
    });
