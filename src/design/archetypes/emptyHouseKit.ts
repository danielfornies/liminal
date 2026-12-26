import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { addBladeTuft } from '../../construction/props/groundCover';
import { edgeOpeningLevel, edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Axis, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { zones } from '../zones';
import { type AxisFrame, preferredAxis } from './recipes';

/** The papers of the terrace, from the first household to the last. */
export const housePapers = ['bedroomWallpaperWorn', 'paperRose', 'paperOchre', 'paperBlue', 'paperOlive'] as const;

/** Half the thickness of a wall inside a house. */
export const houseWallHalf = 0.09;

/** The sides of a room that look on a garden: every side, where none of them does. */
export const gardenSides = ({ info }: ChunkContext): readonly Side[] => {
    const outside = sides.filter((side) => zones[info.edges[side].neighbor.zone].enclosure === 'outdoor');
    return outside.length ? outside : sides;
};

/** The way its houses run through a room, from one garden to the next. */
export const throughAxis = (context: ChunkContext): Axis => {
    const gardens = gardenSides(context);
    const hasBoth = (a: Side, b: Side) => gardens.includes(a) && gardens.includes(b);
    if (hasBoth('n', 's') === hasBoth('w', 'e')) return preferredAxis(context);

    return hasBoth('n', 's') ? 'z' : 'x';
};

/** The stretch of the edge at `side` that is a way in, with `margin` either side of it, or nothing. */
const wayAt = ({ info }: ChunkContext, side: Side, margin: number): Vec2 | undefined => {
    const span = openSpanOf(info.edges[side].shape);
    return span ? [span[0] - margin, span[1] + margin] : undefined;
};

/** Whether anything `margin` either side of `at` along the edge at `side` stands clear of the way in there. */
export const isBesideWay = (context: ChunkContext, side: Side, at: number, margin: number): boolean => {
    const way = wayAt(context, side, margin);
    return !way || at < way[0] || at > way[1];
};

/** A way through a wall inside a house: a doorway in its frame, or a hole somebody knocked through with a hammer. */
export type HouseWay = { kind: 'door' | 'hole'; span: Vec2 };

type HouseWall = {
    /** The line it stands on, across the frame it is built in, and its two ends along it. */
    at: number;
    span: Vec2;
    /** What its lower and its higher face across are papered in. */
    papers: readonly [MaterialKey, MaterialKey];
    ways?: readonly HouseWay[];
    top?: number;
};

const doorHead = 2.08;
const holeHead = 2.12;
/** How far round a hole the paper came away with the bricks. */
const tornBack = 0.5;

/**
 * The broken edge of a hole, `towards` it from `from`: bricks left in teeth, and the paper of both faces torn off further
 * back, a course at a time.
 */
const tornEdge = (context: ChunkContext, frame: AxisFrame, wall: HouseWall, from: number, towards: 1 | -1): void => {
    const { mesh, random } = context;
    const course = holeHead / 14;
    const point = (along: number, across: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, wall.at + across);
        return [x, y, z];
    };
    for (let index = 0; index < 14; index++) {
        const [y0, y1] = [index * course, (index + 1) * course];
        const brick = from + towards * (tornBack + random.range(-0.02, 0.16));
        const paper = from + towards * random.range(0.05, 0.42);
        mesh.box('brickRed', point(from, -houseWallHalf * 0.86, y0), point(brick, houseWallHalf * 0.86, y1), [
            'bottom',
        ]);
        for (const [face, material] of wall.papers.entries())
            mesh.box(material, point(from, 0, y0), point(paper, face ? houseWallHalf : -houseWallHalf, y1), [
                'bottom',
                'top',
            ]);
    }
};

/** The frame of a doorway, painted long ago, standing a little proud of the paper on both faces. */
const frameDoorway = (context: ChunkContext, frame: AxisFrame, at: number, [from, to]: Vec2): void => {
    const proud = houseWallHalf + 0.02;
    const piece = ([a0, a1]: Vec2, [y0, y1]: Vec2) => {
        const { x0, z0, x1, z1 } = frame.rect([a0, a1], [at - proud, at + proud]);
        context.mesh.box('creamPaint', [x0, y0, z0], [x1, y1, z1], ['bottom']);
    };
    piece([from - 0.07, from + 0.02], [0, doorHead + 0.07]);
    piece([to - 0.02, to + 0.07], [0, doorHead + 0.07]);
    piece([from + 0.02, to - 0.02], [doorHead - 0.01, doorHead + 0.07]);
};

/** A wall inside a house, along `frame` from the floor to the ceiling, papered on both faces, with the ways through it. */
export const buildHouseWall = (context: ChunkContext, frame: AxisFrame, wall: HouseWall): void => {
    const { mesh } = context;
    const { at, papers, ways = [] } = wall;
    const top = wall.top ?? context.ceilingHeight;
    const plain = ([from, to]: Vec2, [y0, y1]: Vec2, isHeader: boolean) => {
        for (const [face, material] of papers.entries()) {
            const { x0, z0, x1, z1 } = frame.rect(
                [from, to],
                face ? [at, at + houseWallHalf] : [at - houseWallHalf, at],
            );
            mesh.box(material, [x0, y0, z0], [x1, y1, z1], isHeader ? ['top'] : ['top', 'bottom']);
        }
        if (isHeader) return;

        const board = frame.rect([from, to], [at - houseWallHalf - 0.012, at + houseWallHalf + 0.012]);
        mesh.box('creamPaint', [board.x0, 0, board.z0], [board.x1, 0.13, board.z1], ['bottom']);
    };
    const stands = ([from, to]: Vec2, bottom?: number) => {
        const rect = frame.rect([from, to], [at - houseWallHalf, at + houseWallHalf]);
        if (bottom === undefined) context.addWallCollider(rect);
        else context.addBoxCollider(rect, { bottom, top });
    };
    let from = wall.span[0];
    for (const { kind, span } of [...ways].sort((a, b) => a.span[0] - b.span[0])) {
        const torn = kind === 'hole' ? tornBack : 0;
        const head = kind === 'hole' ? holeHead : doorHead;
        plain([from, span[0] - torn], [0, top], false);
        stands([from, span[0]]);
        plain([span[0] - torn, span[1] + torn], [head, top], true);
        stands(span, head);
        if (kind === 'door') frameDoorway(context, frame, at, span);
        else {
            tornEdge(context, frame, wall, span[0] - torn, 1);
            tornEdge(context, frame, wall, span[1] + torn, -1);
        }
        from = span[1] + torn;
        stands([span[1], from]);
    }
    if (wall.span[1] - from < 0.01) return;

    plain([from, wall.span[1]], [0, top], false);
    stands([from, wall.span[1]]);
};

/** Papers the wall of the chunk at `side` over `[from, to]` along it, between two heights, but for a way through it there. */
export const paperEdge = (
    context: ChunkContext,
    side: Side,
    [from, to]: Vec2,
    material: MaterialKey,
    [bottom, top]: Vec2,
): void => {
    if (context.info.edges[side].shape.kind === 'open') return;

    const isBeside = bottom < edgeOpeningTop(context, side) && top > edgeOpeningLevel(context, side);
    const way = isBeside ? wayAt(context, side, 0.12) : undefined;
    const stretches: Vec2[] = way
        ? [
              [from, Math.min(to, way[0])],
              [Math.max(from, way[1]), to],
          ]
        : [[from, to]];
    for (const [a, b] of stretches)
        if (b - a > 0.05)
            context.mesh.box(material, wallFacePoint(side, a, bottom, -0.01), wallFacePoint(side, b, top, 0.008), [
                'bottom',
            ]);
};

/** The sawn ends of the joists of a floor that is gone, its boards once `level` metres up, along the edge wall at `side`. */
export const addJoistEnds = (context: ChunkContext, side: Side, level: number): void => {
    const { mesh, size, random } = context;
    for (let along = 0.6; along < size - 0.4; along += 0.55) {
        const reach = random.chance(0.15) ? 0.7 : 0.16;
        mesh.box(
            'plankOld',
            wallFacePoint(side, along, level - 0.16, -0.01),
            wallFacePoint(side, along + 0.07, level, reach),
        );
    }
};

/** A window on the garden with its middle at `along`, `wide` across, on the floor `level` metres up, so grimed that only the day comes in through it. */
export const addGardenWindow = (context: ChunkContext, side: Side, along: number, wide = 1.5, level = 0): boolean =>
    gardenSides(context).includes(side) &&
    addBacklitWindow(context, side, [along - wide / 2, along + wide / 2], [level + 0.95, level + 2.2], {
        glass: 'backlitMilk',
        frame: 'plasticWhite',
        sill: 0.16,
        strength: 1.2,
    });

/** What a blade of grass must find free over the floor. */
const bladeSpan = { bottom: 0.05, top: 0.6 };

/** Long grass come up through the floor of `area`, `thickness` of what the gardens grow (0 to 1), off the way through. */
export const letGrassIn = (context: ChunkContext, area: Rect, thickness: number): void => {
    const { random } = context;
    const spacing = 0.27;
    for (let x = area.x0; x < area.x1; x += spacing)
        for (let z = area.z0; z < area.z1; z += spacing) {
            const point: Vec2 = [x + random.next() * spacing, z + random.next() * spacing];
            const isSheltered = !context.isFloorClear(point, 0.6, bladeSpan);
            if (!random.chance(isSheltered ? thickness : thickness * 0.45)) continue;
            if (!context.isFloorClear(point, 0.06, bladeSpan)) continue;

            addBladeTuft(context, random, point, random.range(0.3, isSheltered ? 0.95 : 0.55), random.chance(0.25));
        }
};
