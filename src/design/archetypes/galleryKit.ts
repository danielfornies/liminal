import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addGalleryBench, addWallLabel } from '../../construction/props/galleryProps';
import { drawPainting, type PaintingFrame } from '../../construction/props/sculptureProps';
import { edgeOpeningTop } from '../../construction/walls';
import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import type { PaintingSubject } from '../../materials/textures/paintingTexture';
import { polar } from '../../shared/geometry';
import { rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { hangPainting, markPainting } from '../artworks';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { type AxisFrame, footprintOf, gridCenters, turnsToward } from './recipes';

/** The canvases big enough to fill a wall. */
export const vastSubjects = [
    'shore',
    'crowd',
    'horse',
    'house',
    'corridor',
    'table',
] as const satisfies PaintingSubject[];

/** The stretches of the edge wall at `side` that its opening leaves solid, `margin` clear of the opening and the corners. */
export const solidSpans = (context: ChunkContext, side: Side, margin = 0.12): Vec2[] => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return [[margin, context.size - margin]];
    return [
        [margin, span[0] - margin],
        [span[1] + margin, context.size - margin],
    ];
};

/**
 * Covers the edge walls with `material` from the floor to `top`, over their solid stretches and above their
 * wide openings, laid a hair off the plaster so paintings hang on it as on the wall itself. This is how one
 * room of a wing is silk, brick or raw concrete while its neighbour is white.
 */
export const dressWalls = (
    context: ChunkContext,
    material: MaterialKey,
    top = context.ceilingHeight,
    dado?: { material: MaterialKey; height: number },
): void => {
    const cover = (side: Side, [from, to]: Vec2, [bottom, up]: Vec2, key: MaterialKey): void => {
        if (to - from < 0.3 || up - bottom < 0.1) return;

        const [repeatAlong, repeatUp] = repeatMetersOf(key);
        const point = (along: number, height: number) => wallFacePoint(side, along, height, 0.002);
        context.mesh.quad(
            key,
            [point(from, bottom), point(to, bottom), point(to, up), point(from, up)],
            wallFaceNormal(side),
            [
                [from / repeatAlong, bottom / repeatUp],
                [to / repeatAlong, bottom / repeatUp],
                [to / repeatAlong, up / repeatUp],
                [from / repeatAlong, up / repeatUp],
            ],
        );
    };
    const foot = dado?.height ?? 0;
    for (const side of sides) {
        const { shape, level } = context.info.edges[side];
        for (const span of solidSpans(context, side)) {
            cover(side, span, [foot, top], material);
            if (!dado) continue;

            cover(side, span, [0, foot], dado.material);
            for (let along = span[0] + 1.5; along < span[1] - 1; along += 4) addGrille(context, side, along);
        }
        const open = openSpanOf(shape);
        if (open && shape.kind !== 'door' && Math.abs(level) < 0.05)
            cover(
                side,
                [Math.max(open[0], 0.12), Math.min(open[1], context.size - 0.12)],
                [edgeOpeningTop(context, side), top],
                material,
            );
    }
};

/** A ventilation grille in the foot of the edge wall at `side`, `along` it: a dark plate of slats. */
const addGrille = (context: ChunkContext, side: Side, along: number): void => {
    const { mesh } = context;
    mesh.box('metalDark', wallFacePoint(side, along - 0.5, 0.25, 0.004), wallFacePoint(side, along + 0.5, 0.6, 0.02), [
        side,
    ]);
    for (let slat = 0; slat < 5; slat++)
        mesh.box(
            'metalPaint',
            wallFacePoint(side, along - 0.46, 0.29 + slat * 0.065, 0.02),
            wallFacePoint(side, along + 0.46, 0.31 + slat * 0.065, 0.03),
            [side],
        );
};

/**
 * A recipe for a room of one thing and nothing beside it: nothing is dressed or left lying in it, and once it is built every
 * bare metre of its walls is taken, so that no band, poster, window or lamp goes up there either.
 */
export const undisturbed =
    (build: Archetype['build']): Archetype['build'] =>
    (context) => {
        context.standAlone();
        context.keepItsLight();
        build(context);
        const { size, ceilingHeight } = context;
        for (const side of sides)
            for (let along = 0; along < size; along++) {
                if (context.mountOnWall(side, [along, along + 1], [0, ceilingHeight])) continue;

                for (let up = 0; up < ceilingHeight; up++) context.mountOnWall(side, [along, along + 1], [up, up + 1]);
            }
    };

/** The even light of a museum's laylight over the whole room. */
export const evenLight = (
    context: ChunkContext,
    strength: number,
    frame: MaterialKey = 'galleryWhite',
    inset = 1.2,
): void =>
    addBacklitCeiling(
        context,
        rectOf(inset, inset, context.size - inset, context.size - inset),
        context.ceilingHeight,
        {
            glass: 'backlitLaylight',
            frame,
            strength,
        },
    );

/** The longest bare stretch of any edge wall, at least `length` metres of it. */
export const longestWall = (context: ChunkContext, length: number): { side: Side; span: Vec2 } | undefined =>
    sides
        .flatMap((side) => solidSpans(context, side, 0.5).map((span) => ({ side, span })))
        .filter(({ span }) => span[1] - span[0] >= length)
        .sort((a, b) => b.span[1] - b.span[0] - (a.span[1] - a.span[0]))[0];

/** A low light all over a room, without a lamp to be seen that gives it. */
export const lightFromNowhere = (context: ChunkContext, candela: number): void => {
    for (const x of [0.25, 0.75])
        for (const z of [0.25, 0.75])
            context.addLight([context.size * x, context.ceilingHeight - 1, context.size * z], {
                color: 0xf4f1ea,
                candela,
                behavior: steadyLight,
            });
};

/** Everything of an edge wall that is wall: its bare stretches, and what is over its opening, up to `top`. */
export const wallPieces = (
    context: ChunkContext,
    side: Side,
    top: number,
    margin = 0.12,
): { span: Vec2; heights: Vec2 }[] => {
    const pieces = solidSpans(context, side, margin)
        .filter(([from, to]) => to - from > 0.3)
        .map((span): { span: Vec2; heights: Vec2 } => ({ span, heights: [0, top] }));
    const open = openSpanOf(context.info.edges[side].shape);
    const over = edgeOpeningTop(context, side) + margin;
    if (open && top - over > 0.3)
        pieces.push({
            span: [Math.max(margin, open[0] - margin), Math.min(context.size - margin, open[1] + margin)],
            heights: [over, top],
        });
    return pieces;
};

/** Black all round, on a floor of black glass, for a room that brings its own light. */
export const blackOut = (context: ChunkContext): void =>
    context.finishIn({
        floor: 'galleryBlackGlass',
        wallLower: 'galleryBlack',
        wallUpper: 'galleryBlack',
        ceiling: 'galleryBlack',
    });

/** Covers the bare walls of the room in `material`, a hair off them, up to `top`, its picture coming round every 5 m. */
export const paperWalls = (context: ChunkContext, material: MaterialKey, top: number): void => {
    const repeat = 5;
    for (const side of sides)
        for (const { span, heights } of wallPieces(context, side, top)) {
            const at = (along: number, height: number) => wallFacePoint(side, along, height, 0.004);
            context.mesh.quad(
                material,
                [at(span[0], heights[0]), at(span[1], heights[0]), at(span[1], heights[1]), at(span[0], heights[1])],
                wallFaceNormal(side),
                [
                    [span[0] / repeat, heights[0] / repeat],
                    [span[1] / repeat, heights[0] / repeat],
                    [span[1] / repeat, heights[1] / repeat],
                    [span[0] / repeat, heights[1] / repeat],
                ],
            );
        }
};

/** Lays `material` over the floor of `rect` (the whole chunk by default), a hair above the boards. */
export const dressFloor = (
    context: ChunkContext,
    material: MaterialKey,
    rect: Rect = { x0: 0, z0: 0, x1: context.size, z1: context.size },
): void => context.mesh.level(material, rect, 0.006);

/** A gallery bench `depth` off the edge wall at `side`, `along` it, facing the wall; returns whether the floor was free. */
export const benchBeforeWall = (
    context: ChunkContext,
    side: Side,
    along: number,
    depth: number,
    length = 2,
): boolean => {
    const [x, , z] = wallFacePoint(side, along, 0, depth);
    const [nx, , nz] = wallFaceNormal(side);
    const placement = { position: [x, z] as Vec2, turns: turnsToward([-nx, -nz]) };
    if (!context.placement.claim(footprintOf(placement, [length, 0.8]))) return false;

    addGalleryBench(context, placement, length);
    return true;
};

/** A painting and a label beside it on the edge wall at `side`; returns whether it went up. */
export const hangLabelled = (
    context: ChunkContext,
    side: Side,
    along: number,
    options: { subject: PaintingSubject; width: number; frame: MaterialKey; centre: number; variant?: number },
): boolean => {
    if (!hangPainting(context, side, along, options)) return false;

    addWallLabel(context, side, along + options.width / 2 + 0.4);
    return true;
};

/**
 * One small picture after another in a single unbroken line round the room at eye level, `pitch` apart, all of
 * the same subject, size and frame, wherever there is wall. Returns how many went up.
 */
export const hangInLine = (
    context: ChunkContext,
    pitch: number,
    picture: { subject: PaintingSubject; width: number; frame: PaintingFrame },
): number => {
    let hung = 0;
    for (const side of sides) {
        if (context.edgeKind(side) === 'open') continue;

        for (const along of gridCenters(context.size, pitch))
            if (hangPainting(context, side, along, { ...picture, variant: hung % 3, centre: 1.55 })) hung++;
    }
    return hung;
};

/**
 * A painting on a round wall: its middle at `angle` round `centre`, with the wall's face `radius` out, facing in.
 * The canvas hangs flat, so a wall much tighter than its width allows would show daylight behind its ends.
 */
export const hangOnCurve = (
    context: ChunkContext,
    centre: Vec2,
    radius: number,
    angle: number,
    options: { subject: PaintingSubject; width: number; frame: MaterialKey; bottom: number },
): void => {
    const position = polar(centre, angle, radius);
    const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
    context.withFrame({ position, ...facing, elevation: 0 }, () =>
        drawPainting(context.mesh, options.subject, options.width, options.bottom, options.frame),
    );
    markPainting(context, position, options.width / 2, options.subject);
};

/**
 * A steel roof truss across the chunk at `along`, between the walls on either side of `frame`: a top and a
 * bottom chord `depth` apart under `top`, braced with diagonals, and a steel column down to the floor at each wall.
 */
export const addRoofTruss = (
    context: ChunkContext,
    frame: AxisFrame,
    along: number,
    top: number,
    depth: number,
    columns = true,
): void => {
    const { mesh, size } = context;
    const chord = (height: number, thickness: number) => {
        const a = frame.point(along - 0.14, 0.1);
        const b = frame.point(along + 0.14, size - 0.1);
        mesh.box(
            'metalDark',
            [Math.min(a[0], b[0]), height, Math.min(a[1], b[1])],
            [Math.max(a[0], b[0]), height + thickness, Math.max(a[1], b[1])],
        );
    };
    chord(top - 0.3, 0.3);
    chord(top - depth, 0.2);
    const panels = 8;
    for (let panel = 0; panel < panels; panel++) {
        const [from, to] = [0.1 + ((size - 0.2) * panel) / panels, 0.1 + ((size - 0.2) * (panel + 1)) / panels];
        const [ax, az] = frame.point(along, panel % 2 ? from : to);
        const [bx, bz] = frame.point(along, panel % 2 ? to : from);
        mesh.tube('metalDark', [ax, top - depth + 0.1, az], [bx, top - 0.15, bz], 0.05, 6);
        const [vx, vz] = frame.point(along, from);
        mesh.tube('metalDark', [vx, top - depth + 0.1, vz], [vx, top - 0.15, vz], 0.04, 6);
    }
    if (!columns) return;

    for (const across of [0.5, size - 0.5]) {
        const at = frame.point(along, across);
        if (!context.placement.claim(rectAround(at, 0.3), { borderMargin: 0.1, ignoreCorners: true })) continue;

        mesh.box('metalDark', [at[0] - 0.25, 0, at[1] - 0.25], [at[0] + 0.25, top - depth, at[1] + 0.25]);
        mesh.box('metalPaint', [at[0] - 0.3, 0, at[1] - 0.3], [at[0] + 0.3, 0.3, at[1] + 0.3]);
        context.addBoxCollider(rectAround(at, 0.3));
    }
};
