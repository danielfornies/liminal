import { type OpeningStyle, openingsOf } from '../../design/openingLooks';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeAxis, openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { glowColorOf } from './lighting';

/**
 * Glass lit from behind by a sun nobody sees: frosted windows on a wall, a band of glass block, a paper
 * screen, a luminous ceiling. They light the room in front of them as daylight does, and mark it daylit,
 * so lamps put up after them mostly stay off (see `ChunkContext.lampsOffAt`): put them up first.
 */

/** The kinds of glass the day shines through. */
export const backlitGlasses = [
    'backlitPanes',
    'backlitPanesWarm',
    'backlitGlassBlock',
    'backlitReeded',
    'backlitPaper',
    'backlitDappled',
    'backlitLeaded',
    'backlitLouvre',
    'backlitMilk',
] as const satisfies readonly MaterialKey[];

export type BacklitGlass = (typeof backlitGlasses)[number] | 'backlitLaylight';

export type BacklitOptions = {
    glass: BacklitGlass;
    /** What its frame and sill are made of; no frame without one. */
    frame?: MaterialKey;
    /** A sill under it, as deep as this; none when left out. */
    sill?: number;
    /** How much light it lets in, 1 for an ordinary sunny day. */
    strength?: number;
};

/**
 * A pane of backlit glass `length` long over `heights`, in a frame whose origin lies at the foot of the
 * pane's start on the face of a wall, +x along the pane and +z out into the room. Draws inside whatever frame
 * the caller set up, so the same pane serves an edge wall, a partition or a screen standing on its own.
 */
const drawBacklitPane = (context: ChunkContext, length: number, [bottom, top]: Vec2, options: BacklitOptions): void => {
    const { mesh } = context;
    const [repeatU, repeatV] = [length, top - bottom];
    const z = options.frame ? 0.025 : 0.012;
    mesh.quad(
        options.glass,
        [
            [0, bottom, z],
            [length, bottom, z],
            [length, top, z],
            [0, top, z],
        ],
        [0, 0, 1],
        [
            [0, 0],
            [repeatU, 0],
            [repeatU, repeatV],
            [0, repeatV],
        ].map(([u, v]) => [u / scaleOf(options.glass)[0], v / scaleOf(options.glass)[1]]) as [Vec2, Vec2, Vec2, Vec2],
    );
    if (options.frame) {
        const style = openingsOf(context.info.record).style;
        const pane: FramedPane = { length, bottom, top, frame: options.frame, ceiling: context.headroom };
        windowSurrounds[style](mesh, pane);
        drawBeads(mesh, pane);
        if (!barredStyles.has(style)) drawMullions(mesh, pane);
        if (bottom > 0.3 && top - bottom < 2.8) drawHandle(mesh, pane);
        if (options.sill && bottom > 0.3 && !deepSurrounds.has(style))
            mesh.box(options.frame, [-0.1, bottom - 0.08, 0], [length + 0.1, bottom - 0.02, options.sill]);
    } else if (options.sill && bottom > 0.3)
        mesh.box('concrete', [-0.1, bottom - 0.08, 0], [length + 0.1, bottom - 0.02, options.sill]);
    // The day it lets in: soft fill along it, and the room in front marked daylit.
    const area = length * (top - bottom);
    const count = Math.max(1, Math.round(length / 2.2));
    const candela = (area * 1.5 * (options.strength ?? 1)) / count;
    const color = glowColorOf(options.glass);
    const height = Math.min(top - 0.2, Math.max(bottom + 0.4, (bottom + top) / 2));
    for (let index = 0; index < count; index++)
        context.addLight([((index + 0.5) / count) * length, height, 1.2], {
            color,
            candela,
            behavior: steadyLight,
            fill: true,
        });
    context.addNaturalLight(rectOf(0, 0, length, 2.5), 3 + Math.min(4, length * 0.4) + (top - bottom) * 0.4);
};

/** A framed pane in its own frame, as `drawBacklitPane` draws it, under a ceiling at `ceiling`. */
type FramedPane = { length: number; bottom: number; top: number; frame: MaterialKey; ceiling: number };

/**
 * A frame `width` wide round the pane, `gap` out from its glass, standing `depth` out of the wall, its edges
 * rounded by `rounding`.
 */
const rimOf = (mesh: MeshBatcher, pane: FramedPane, [width, depth, gap = 0]: number[], rounding = 0): void => {
    const { length, bottom, top, frame } = pane;
    const piece = (min: Vec3, max: Vec3) =>
        rounding > 0 ? mesh.roundedBox(frame, min, max, rounding) : mesh.box(frame, min, max);
    const [left, right, low, high] = [-gap, length + gap, bottom - gap, top + gap];
    piece([left - width, low - width, 0], [right + width, low, depth]);
    piece([left - width, high, 0], [right + width, high + width, depth]);
    piece([left - width, low, 0], [left, high, depth]);
    piece([right, low, 0], [right + width, high, depth]);
};

/** Glazing bars across the glass: upright ones about `across` apart, dividing it into `rows` one above another. */
const barsOf = (mesh: MeshBatcher, pane: FramedPane, across: number, rows: number, [width, depth]: Vec2): void => {
    const { length, bottom, top, frame } = pane;
    const columns = Math.max(1, Math.round(length / across));
    for (let column = 1; column < columns; column++) {
        const x = (length * column) / columns;
        mesh.box(frame, [x - width / 2, bottom, 0], [x + width / 2, top, depth]);
    }
    for (let row = 1; row < rows; row++) {
        const y = bottom + ((top - bottom) * row) / rows;
        mesh.box(frame, [0, y - width / 2, 0], [length, y + width / 2, depth]);
    }
};

/** Two rows, split by a transom, on a pane taller than `from`; otherwise one. */
const transomOver = (pane: FramedPane, from: number): number => (pane.top - pane.bottom > from ? 2 : 1);

/** A block over the window running `overhang` past it each side, `rise` tall, clear of the ceiling. */
const headOf = (mesh: MeshBatcher, pane: FramedPane, [overhang, rise, depth]: Vec3): void => {
    const { length, top, frame, ceiling } = pane;
    const high = Math.min(top + rise, ceiling - 0.02);
    if (high > top + 0.02) mesh.box(frame, [-overhang, top, 0], [length + overhang, high, depth]);
};

/** The surrounds that draw their own glazing bars. */
const barredStyles: ReadonlySet<OpeningStyle> = new Set(['architrave', 'steel', 'timber']);

/** The glazing beads: a slim fillet holding the glass in against its frame, all the way round. */
const drawBeads = (mesh: MeshBatcher, { length, bottom, top, frame }: FramedPane): void => {
    const [bead, depth] = [0.022, 0.045];
    mesh.box(frame, [0, bottom, 0.02], [length, bottom + bead, depth], ['top']);
    mesh.box(frame, [0, top - bead, 0.02], [length, top, depth], ['bottom']);
    mesh.box(frame, [0, bottom + bead, 0.02], [bead, top - bead, depth], ['top', 'bottom']);
    mesh.box(frame, [length - bead, bottom + bead, 0.02], [length, top - bead, depth], ['top', 'bottom']);
};

/** Upright mullions every metre and a half or so across a long pane, each with a slim stop on its glass. */
const drawMullions = (mesh: MeshBatcher, { length, bottom, top, frame }: FramedPane): void => {
    const columns = Math.round(length / 1.5);
    for (let column = 1; column < columns; column++) {
        const x = (length * column) / columns;
        mesh.box(frame, [x - 0.03, bottom, 0], [x + 0.03, top, 0.07]);
        mesh.box(frame, [x - 0.05, bottom, 0.05], [x + 0.05, top, 0.06], ['n']);
    }
};

/** A casement catch on the frame's closing edge, halfway up the pane: a backplate and a lever. */
const drawHandle = (mesh: MeshBatcher, { length, bottom, top, frame }: FramedPane): void => {
    const [x, y] = [length - 0.1, (bottom + top) / 2];
    mesh.box(frame, [x - 0.02, y - 0.06, 0.04], [x + 0.02, y + 0.06, 0.055], ['n']);
    mesh.box(frame, [x - 0.012, y - 0.01, 0.055], [x + 0.012, y + 0.01, 0.1], ['n']);
    mesh.box(frame, [x - 0.012, y - 0.01, 0.09], [x + 0.012, y - 0.1, 0.1], ['n']);
};

/** The surrounds that stand deep out of the wall, with a sill of their own. */
const deepSurrounds: ReadonlySet<OpeningStyle> = new Set(['reveal', 'lintel', 'stone', 'seam']);

const windowSurrounds = {
    architrave: (mesh, pane) => {
        rimOf(mesh, pane, [0.06, 0.06]);
        rimOf(mesh, pane, [0.1, 0.035, 0.06]);
        barsOf(mesh, pane, 0.5, Math.max(1, Math.round((pane.top - pane.bottom) / 0.62)), [0.025, 0.045]);
    },
    steel: (mesh, pane) => {
        rimOf(mesh, pane, [0.05, 0.06]);
        barsOf(mesh, pane, 1.4, transomOver(pane, 1.6), [0.045, 0.07]);
    },
    reveal: (mesh, pane) => rimOf(mesh, pane, [0.16, 0.32]),
    lintel: (mesh, pane) => {
        rimOf(mesh, pane, [0.12, 0.2]);
        headOf(mesh, pane, [0.5, 0.34, 0.26]);
    },
    stone: (mesh, pane) => {
        rimOf(mesh, pane, [0.2, 0.05]);
        headOf(mesh, pane, [0.28, 0.26, 0.09]);
        if (pane.bottom > 0.2)
            mesh.box(pane.frame, [-0.28, pane.bottom - 0.12, 0], [pane.length + 0.28, pane.bottom, 0.15]);
    },
    tiled: (mesh, pane) => rimOf(mesh, pane, [0.12, 0.035], 0.02),
    timber: (mesh, pane) => {
        rimOf(mesh, pane, [0.08, 0.05]);
        barsOf(mesh, pane, 1.6, transomOver(pane, 1.2), [0.06, 0.05]);
    },
    seam: (mesh, pane) => {
        const { length, bottom, top } = pane;
        rimOf(mesh, pane, [0.14, 0.26]);
        mesh.box('lightSeam', [0, top - 0.014, 0.17], [length, top, 0.21]);
        mesh.box('lightSeam', [0, bottom, 0.17], [length, bottom + 0.014, 0.21]);
    },
} as const satisfies Record<OpeningStyle, (mesh: MeshBatcher, pane: FramedPane) => void>;

/** How many metres one repeat of a glass's texture covers along and up it. */
const scaleOf = (glass: BacklitGlass): Vec2 =>
    (
        ({
            backlitPanes: [1.2, 1.8],
            backlitPanesWarm: [1.8, 1.2],
            backlitLaylight: [2, 2],
            backlitGlassBlock: [0.8, 0.8],
            backlitReeded: [0.6, 1],
            backlitPaper: [0.9, 1.2],
            backlitDappled: [2.4, 2.4],
            backlitLeaded: [0.8, 0.8],
            backlitLouvre: [1, 0.6],
            backlitMilk: [1.5, 1.5],
        }) satisfies Record<BacklitGlass, Vec2>
    )[glass];

/**
 * Draws `draw` in a frame standing on the floor at `[x, z]`, its +x along `direction` and +z along the
 * normal turned a quarter from it, into the room. Elements, not props: the dream leaves them alone.
 */
const inPaneFrame = (context: ChunkContext, [x, z]: Vec2, yaw: number, draw: () => void): void =>
    context.mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw } }, draw);

/** The yaw that turns +z to `normal` on the floor plane. */
const yawOf = ([nx, nz]: Vec2): number => Math.atan2(nx, nz);

/** Whether a stretch of the wall at `side` is clear of its opening and of the corners of the room. */
export const isOnSolidWall = (context: ChunkContext, side: Side, [from, to]: Vec2): boolean => {
    const span = openSpanOf(context.info.edges[side].shape);
    const margin = 0.4;
    if (span && to > span[0] - margin && from < span[1] + margin) return false;

    return from >= 0.6 && to <= context.size - 0.6;
};

/**
 * Backlit glass on the room's own side of the edge wall at `side`, from `along[0]` to `along[1]` metres along
 * it over `heights`. Only on solid wall, clear of the edge's opening, and nowhere something already hangs
 * there. Returns whether it went up.
 */
export const addBacklitWindow = (
    context: ChunkContext,
    side: Side,
    along: Vec2,
    heights: Vec2,
    options: BacklitOptions,
): boolean => {
    if (!isOnSolidWall(context, side, along)) return false;
    if (context.stairwells.some((well) => meetsStretch(side, along, 0.8, well))) return false;
    if (!context.mountOnWall(side, along, [heights[0] - 0.1, heights[1] + 0.1])) return false;

    const [nx, , nz] = wallFaceNormal(side);
    const yaw = yawOf([nx, nz]);
    // +x of the frame runs along the edge the way the yaw turns it, so it starts at whichever end that makes.
    const forward = edgeAxis(side) === 'x' ? Math.cos(yaw) : -Math.sin(yaw);
    const start = forward > 0 ? along[0] : along[1];
    const [x, , z] = wallFacePoint(side, start, 0, 0);
    inPaneFrame(context, [x, z], yaw, () => drawBacklitPane(context, along[1] - along[0], heights, options));
    return true;
};

/** Whether the stretch of floor `depth` deep in front of `along` on the wall at `side` meets `rect`. */
const meetsStretch = (side: Side, [a, b]: Vec2, depth: number, rect: Rect): boolean => {
    const [x0, , z0] = wallFacePoint(side, a, 0, 0);
    const [x1, , z1] = wallFacePoint(side, b, 0, depth);
    const near = rectOf(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
    return near.x0 < rect.x1 && rect.x0 < near.x1 && near.z0 < rect.z1 && rect.z0 < near.z1;
};

/**
 * Backlit glass on a free stretch of wall from `from` to `to` (in the current frame), lit towards the side
 * `facing` turns to: for partitions and walls an archetype builds itself.
 */
export const addBacklitPanel = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    heights: Vec2,
    options: BacklitOptions,
): void => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    if (length < 0.2) return;
    // The room lies to the left of the way from `from` to `to`, seen from above with +z towards the viewer.
    const normal: Vec2 = [dz / length, -dx / length];
    // Turned to face `normal`, the pane's +x runs from `to` back towards `from`, so it starts at `to`.
    inPaneFrame(context, to, yawOf(normal), () => drawBacklitPane(context, length, heights, options));
};

/**
 * A luminous ceiling over `rect` at `height`: frosted glass in a grid of bars, lit from above as if the
 * roof over it were glass. Lights the room under it and marks it daylit.
 */
export const addBacklitCeiling = (
    context: ChunkContext,
    rect: Rect,
    height: number,
    options: { glass?: BacklitGlass; frame?: MaterialKey; strength?: number } = {},
): void => {
    const glass = options.glass ?? 'backlitLaylight';
    const { mesh } = context;
    const [ru, rv] = scaleOf(glass);
    const y = height - 0.012;
    mesh.quad(
        glass,
        [
            [rect.x0, y, rect.z0],
            [rect.x1, y, rect.z0],
            [rect.x1, y, rect.z1],
            [rect.x0, y, rect.z1],
        ],
        [0, -1, 0],
        [
            [rect.x0 / ru, rect.z0 / rv],
            [rect.x1 / ru, rect.z0 / rv],
            [rect.x1 / ru, rect.z1 / rv],
            [rect.x0 / ru, rect.z1 / rv],
        ],
    );
    const frame = options.frame ?? 'metalPaint';
    const rim = 0.07;
    mesh.box(frame, [rect.x0 - rim, y - 0.05, rect.z0 - rim], [rect.x1 + rim, height, rect.z0], ['top']);
    mesh.box(frame, [rect.x0 - rim, y - 0.05, rect.z1], [rect.x1 + rim, height, rect.z1 + rim], ['top']);
    mesh.box(frame, [rect.x0 - rim, y - 0.05, rect.z0], [rect.x0, height, rect.z1], ['top']);
    mesh.box(frame, [rect.x1, y - 0.05, rect.z0], [rect.x1 + rim, height, rect.z1], ['top']);
    const color = glowColorOf(glass);
    const columns = Math.max(1, Math.round((rect.x1 - rect.x0) / 2.5));
    const rows = Math.max(1, Math.round((rect.z1 - rect.z0) / 2.5));
    for (let column = 1; column < columns; column++) {
        const x = rect.x0 + ((rect.x1 - rect.x0) * column) / columns;
        mesh.box(frame, [x - 0.03, y - 0.05, rect.z0], [x + 0.03, height, rect.z1], ['top']);
    }
    for (let row = 1; row < rows; row++) {
        const z = rect.z0 + ((rect.z1 - rect.z0) * row) / rows;
        mesh.box(frame, [rect.x0, y - 0.05, z - 0.03], [rect.x1, height, z + 0.03], ['top']);
    }
    const candela = (((rect.x1 - rect.x0) * (rect.z1 - rect.z0)) / (columns * rows)) * 1.1 * (options.strength ?? 1);
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++)
            context.addLight(
                [
                    lerp(rect.x0, rect.x1, (column + 0.5) / columns),
                    height - 0.5,
                    lerp(rect.z0, rect.z1, (row + 0.5) / rows),
                ],
                { color, candela, behavior: steadyLight, fill: true },
            );
    context.addNaturalLight(rect, 2.5 + Math.sqrt((rect.x1 - rect.x0) * (rect.z1 - rect.z0)) * 0.8);
};

/** How a wall lets the day in. */
export type DaylightLayout = 'ribbon' | 'tall' | 'clerestory' | 'wall' | 'squares';

/**
 * Lets the day in through the room's solid edge walls: on up to `walls` of them, glass of one kind laid out
 * as a `layout` (a ribbon at eye height, tall windows between piers, a clerestory under the ceiling, a whole
 * wall of glass, or a row of small squares), drawn from `random` when not given. Call it before the room's
 * lamps go up. Returns how many panes went in.
 */
export const letDaylightIn = (
    context: ChunkContext,
    random: SeededRandom,
    options: {
        walls?: number;
        glass?: BacklitGlass;
        layout?: DaylightLayout;
        frame?: MaterialKey;
        /** Odds of each layout, when none is given. */
        layouts?: Partial<Record<DaylightLayout, number>>;
        /** The walls to glaze, when a room needs its light from one side; open sides are skipped. */
        sides?: readonly Side[];
        top?: number;
        strength?: number;
    } = {},
): number => {
    const top = options.top ?? context.headroom;
    if (top < 2.3) return 0;
    const glass = options.glass ?? random.pick(backlitGlasses);
    const layout =
        options.layout ??
        random.weighted(options.layouts ?? { ribbon: 2, tall: 3, clerestory: 2, wall: 1, squares: 1.2 });
    const frame = options.frame ?? random.pick(openingsOf(context.info.record).frames);
    const style = { glass, frame, strength: options.strength };
    const notOpen = (side: Side) => context.edgeKind(side) !== 'open';
    const solid = options.sides
        ? options.sides.filter(notOpen)
        : random.shuffle((['n', 'e', 's', 'w'] as const).filter(notOpen));
    let panes = 0;
    for (const side of solid.slice(0, options.walls ?? random.integer(1, 2))) {
        const put = (along: Vec2, heights: Vec2, sill?: number) => {
            if (addBacklitWindow(context, side, along, heights, { ...style, sill })) panes++;
        };
        const size = context.size;
        switch (layout) {
            case 'ribbon':
                for (let start = 1; start + 2.6 < size - 1; start += 3.6)
                    put([start, start + 3.2], [1.1, Math.min(top - 0.5, 2.2)], 0.12);
                break;
            case 'tall': {
                const width = random.range(1, 1.6);
                const pier = random.range(0.8, 1.6);
                for (let start = 1.2; start + width < size - 1.2; start += width + pier)
                    put([start, start + width], [0.5, top - 0.45], 0.1);
                break;
            }
            case 'clerestory':
                for (let start = 0.9; start + 3 < size - 0.9; start += 3.5)
                    put([start, start + 3.2], [top - 1, top - 0.25]);
                break;
            case 'wall':
                put([1, size / 2 - 0.3], [0.3, top - 0.3]);
                put([size / 2 + 0.3, size - 1], [0.3, top - 0.3]);
                break;
            case 'squares': {
                const side = random.range(0.6, 0.9);
                for (let start = 1.2; start + side < size - 1.2; start += side + random.range(1, 1.8))
                    put([start, start + side], [1.5, 1.5 + side], 0.08);
                break;
            }
        }
    }
    return panes;
};
