import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectOf, rectsOverlap, subtractRects, unionRect } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeAxis, openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { Solid } from '../sculpt/sdf';
import { airOverFlight, airOverFloor, boxOfRock, hewRock, prismOfRock, type RockStop, slabOfRock } from './hewn';
import { addEdgeGuard, addSlab, type GuardOptions } from './organic';
import { addStairs, stairsFootprint } from './platforms';
import { addFlight, addSwitchback, type StairFinish, type Switchback } from './stairs';

/**
 * Rooms that climb between levels. Where a chunk stands below a neighbour, the layout opens the edge
 * between them high in this room's wall, at the neighbour's floor; these pieces reach such openings: a
 * balcony along the wall under the opening, a stair tower doubling back up to it, galleries stacked round a
 * hall, and outdoors, terraces against a retaining wall with steps down. Heights are from the floor plane.
 */

/** An opening above the room's floor: on `side`, `span` along it, its floor `level` metres up. */
export type RaisedOpening = { side: Side; level: number; span: Vec2 };

/** The openings of a chunk that stand above its floor, highest first. */
export const raisedOpenings = (context: ChunkContext): RaisedOpening[] =>
    sides
        .flatMap((side) => {
            const edge = context.info.edges[side];
            const span = openSpanOf(edge.shape);
            return span && edge.level > 0.05 ? [{ side, level: edge.level, span }] : [];
        })
        .sort((a, b) => b.level - a.level);

/** How a room's balconies and stairs are finished. */
export type LevelStyle = {
    floor: MaterialKey;
    fascia: MaterialKey;
    underside: MaterialKey;
    guard: GuardOptions;
    /** The stairs' treads and mass, their sides where they differ from the fascia, and their form. */
    stair: { width: number; material: MaterialKey; sideMaterial?: MaterialKey; finish?: StairFinish };
    /** How far balconies reach out from their wall. */
    depth: number;
    thickness: number;
    /**
     * Its wall towers and balconies are hewn from the rock of a cave carved round them, the flights running
     * in tunnels through a buttress of it, rather than built (see `hewn.ts`).
     */
    hewn?: boolean;
};

/** The most a stair tower climbs in one switchback, so its flights stay short and stack with headroom. */
const switchbackRise = 4.5;
const laneGap = 0.3;
const tread = 0.3;
const maximumRise = 0.18;

/** Points on the floor plane measured from the inner face of the wall at `side`: `along` it, `depth` into the room. */
export const wallFrame = (side: Side) => {
    const point = (along: number, depth: number): Vec2 => {
        const [x, , z] = wallFacePoint(side, along, 0, depth);
        return [x, z];
    };
    const [nx, , nz] = wallFaceNormal(side);
    return {
        side,
        point,
        /** The way into the room, as an angle on the floor plane. */
        heading: Math.atan2(nz, nx),
        /** The way along the wall, towards growing `along`. */
        alongAngle: edgeAxis(side) === 'x' ? 0 : Math.PI / 2,
        rect: ([u0, u1]: Vec2, [d0, d1]: Vec2): Rect => {
            const [a, b] = [point(u0, d0), point(u1, d1)];
            return {
                x0: Math.min(a[0], b[0]),
                z0: Math.min(a[1], b[1]),
                x1: Math.max(a[0], b[0]),
                z1: Math.max(a[1], b[1]),
            };
        },
        outline: ([u0, u1]: Vec2, [d0, d1]: Vec2): Vec2[] => [
            point(u0, d0),
            point(u1, d0),
            point(u1, d1),
            point(u0, d1),
        ],
    };
};

/** The pieces of `[from, to]` outside every gap. */
const outside = ([from, to]: Vec2, gaps: readonly Vec2[]): Vec2[] => {
    const pieces: Vec2[] = [];
    let cursor = from;
    for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
        if (b <= cursor || a >= to) continue;
        if (a > cursor) pieces.push([cursor, a]);
        cursor = Math.max(cursor, b);
    }
    if (cursor < to) pieces.push([cursor, to]);
    return pieces.filter(([a, b]) => b - a > 0.05);
};

export type BalconyOptions = {
    /** Stretches of its front edge left unguarded, where stairs arrive or leave, as ranges along the wall. */
    gaps?: readonly Vec2[];
    /** The front edge's own extent, where it borders the well; the whole balcony by default. */
    front?: Vec2;
    /** Whether each end, at the low and the high `along`, meets something walkable and stays unguarded. */
    openEnds?: [boolean, boolean];
};

/** How far a hewn balcony's rock reaches down under its floor, a ledge left in the wall. */
const corbelDepth = 1.3;

/**
 * A balcony along the wall at `side`, `along` it and `style.depth` deep, its floor at `height`: a slab,
 * walkable on top and solid at its own height, guarded along its front and its ends.
 */
export const addBalcony = (
    context: ChunkContext,
    side: Side,
    along: Vec2,
    height: number,
    style: LevelStyle,
    options: BalconyOptions = {},
): void => {
    const frame = wallFrame(side);
    const depth: Vec2 = [0, style.depth];
    const rect = frame.rect(along, depth);
    const { thickness } = style;
    const outline = frame.outline(along, depth);
    const build = () => {
        context.mesh.prism(style.fascia, outline, [height - thickness, height], { hidden: ['top', 'bottom'] });
        context.mesh.level(style.underside, rect, height - thickness, 'down');
    };
    if (style.hewn) {
        hewRock(context, [prismOfRock(outline, [height - corbelDepth, height - 0.03])], build);
        context.hewn.air.push(airOverFloor(outline, height));
    } else build();
    context.mesh.level(style.floor, rect, height);
    context.addFloorRegion(rect, height);
    context.addBoxCollider(rect, { bottom: height - thickness, top: height - 0.02 });
    for (const [a, b] of outside(options.front ?? along, options.gaps ?? []))
        addEdgeGuard(context, frame.point(a, style.depth), frame.point(b, style.depth), height, style.guard);
    const [openLow, openHigh] = options.openEnds ?? [false, false];
    if (!openLow)
        addEdgeGuard(context, frame.point(along[0], 0), frame.point(along[0], style.depth), height, style.guard);
    if (!openHigh)
        addEdgeGuard(context, frame.point(along[1], 0), frame.point(along[1], style.depth), height, style.guard);
};

/** Where a stair tower stands and how it meets the floors it serves. */
export type StairTower = {
    footprint: Rect;
    /** The lane its flights arrive by and the lane they leave by, as ranges along the wall. */
    arriving: Vec2;
    leaving: Vec2;
};

export type StairTowerOptions = {
    side: Side;
    /** Middle of the lane the first flight climbs, along the wall. */
    along: number;
    /** 1 puts the lane the flights arrive by at greater `along`, -1 at less. */
    hand: 1 | -1;
    /** How far from the wall the flights start: the front edge of what they meet. */
    depth: number;
    /** Floor heights it climbs through, from the bottom: a switchback between each pair. */
    heights: readonly number[];
    /** For each height, whether the tower lays its own landing there instead of meeting a balcony. */
    landings: readonly boolean[];
    style: LevelStyle;
};

/** Floor heights from `from` to `to` in switchbacks of no more than {@link switchbackRise}. */
export const towerHeights = (from: number, to: number): number[] => {
    const count = Math.max(1, Math.ceil((to - from) / switchbackRise - 1e-6));
    return Array.from({ length: count + 1 }, (_, index) => from + ((to - from) * index) / count);
};

/** How far into the room a tower reaches beyond `depth`, climbing through `heights`. */
const towerReach = (heights: readonly number[], width: number): number => {
    const halves = heights.slice(1).map((height, index) => (height - heights[index]) / 2);
    const steps = Math.ceil(Math.max(...halves, 0.2) / maximumRise);
    return steps * tread + width + 0.6;
};

/** The lanes of a tower: the first flight's and, `hand` beside it, the returning flight's. */
const towerLanes = (along: number, hand: 1 | -1, width: number): { leaving: Vec2; arriving: Vec2 } => {
    const other = along + hand * (width + laneGap);
    return { leaving: [along - width / 2, along + width / 2], arriving: [other - width / 2, other + width / 2] };
};

/** The ground a tower would take, before it is built. */
export const towerFootprint = (options: Omit<StairTowerOptions, 'landings' | 'style'>, width: number): Rect => {
    const lanes = towerLanes(options.along, options.hand, width);
    const low = Math.min(lanes.leaving[0], lanes.arriving[0]) - 0.15;
    const high = Math.max(lanes.leaving[1], lanes.arriving[1]) + 0.15;
    return wallFrame(options.side).rect(
        [low, high],
        [options.depth - width - 0.2, options.depth + towerReach(options.heights, width)],
    );
};

/** Both lanes of a stair tower, as one range along its wall. */
const lanesSpan = ({ leaving, arriving }: { leaving: Vec2; arriving: Vec2 }): Vec2 => [
    Math.min(leaving[0], arriving[0]),
    Math.max(leaving[1], arriving[1]),
];

/**
 * The landings a stair tower lays at the front edge where no balcony meets it, guarded across the well
 * between its lanes. Returns the rock they are ledges of, where the tower is hewn.
 */
const addTowerLandings = (
    context: ChunkContext,
    { side, depth, heights, landings, style }: StairTowerOptions,
    lanes: { leaving: Vec2; arriving: Vec2 },
): Solid[] => {
    const width = style.stair.width;
    const frame = wallFrame(side);
    const [low, high] = lanesSpan(lanes);
    const rock: Solid[] = [];
    const between: Vec2 = [
        Math.min(lanes.leaving[1], lanes.arriving[1]),
        Math.max(lanes.leaving[0], lanes.arriving[0]),
    ];
    for (let index = 1; index < heights.length - 1; index++) {
        if (!landings[index]) continue;
        const outline = frame.outline([low, high], [depth - width, depth]);
        addSlab(context, outline, heights[index], {
            thickness: 0.4,
            hewn: style.hewn,
            material: style.stair.finish?.tread ?? style.stair.material,
            sideMaterial: style.stair.sideMaterial ?? style.fascia,
            guard: style.guard,
            openEdges: [2],
        });
        // Hewn, over the floor before the first step, the landing is a ledge of the rock.
        if (style.hewn) rock.push(prismOfRock(outline, [heights[index] - corbelDepth, heights[index] - 0.03]));
        addEdgeGuard(
            context,
            frame.point(between[0], depth),
            frame.point(between[1], depth),
            heights[index],
            style.guard,
        );
    }
    return rock;
};

/**
 * A stair tower against the front edge of a balcony (or the floor beneath one): switchbacks stacked
 * one over another, each climbing between two of `heights`, leaving the front edge by one lane and
 * coming back to it by the other. Where no balcony meets it at a height, it lays its own landing there.
 */
export const addStairTower = (context: ChunkContext, options: StairTowerOptions): StairTower => {
    const { side, depth, heights, style } = options;
    const width = style.stair.width;
    const frame = wallFrame(side);
    const lanes = towerLanes(options.along, options.hand, width);
    // A switchback lays its second flight a quarter turn from its heading, by its own `hand`: pick the
    // hand that puts it at greater `along` when ours is 1.
    const quarter = Math.cos(frame.heading + Math.PI / 2 - frame.alongAngle);
    const turn: 1 | -1 = quarter * options.hand > 0 ? 1 : -1;
    // Hewn, the rock under every flight, turn and landing, and the first flights, which stand on it.
    const rock: Solid[] = [];
    const firstFlights: Rect[] = [];
    for (let index = 0; index < heights.length - 1; index++) {
        const [from, to] = [heights[index], heights[index + 1]];
        const laid = addSwitchback(context, {
            start: frame.point(options.along, depth),
            heading: frame.heading,
            width,
            heights: [from, (from + to) / 2, to],
            gap: laneGap,
            hand: turn,
            material: style.stair.material,
            sideMaterial: style.stair.sideMaterial ?? style.fascia,
            guard: style.guard,
            finish: style.stair.finish,
            grounded: style.hewn && index === 0,
        });
        if (!style.hewn) continue;

        rock.push(...hewSwitchback(context, laid, width, (from + to) / 2));
        const [first] = laid.flights;
        if (index === 0) firstFlights.push(expandRect(rectOf(...first.start, ...first.end), width / 2));
    }
    rock.push(...addTowerLandings(context, options, lanes));
    const footprint = towerFootprint(options, width);
    if (style.hewn)
        hewTower(context, { rock, footprint, ways: towerWays(context, options, lanes), heights, open: firstFlights });
    context.placement.reserve(footprint);
    return { footprint, ...lanes };
};

/** The gaps a tower leaves in the front edge of the balcony it meets at step `index` of its heights. */
export const towerGaps = (tower: StairTower, index: number, count: number): Vec2[] => {
    const gaps: Vec2[] = [];
    if (index > 0) gaps.push(tower.arriving);
    if (index < count - 1) gaps.push(tower.leaving);
    if (gaps.length === 2) {
        const [a, b] = [...gaps].sort((p, q) => p[0] - q[0]);
        return [[a[0], b[1]]];
    }
    return gaps;
};

export type WallTowerOptions = {
    side: Side;
    arrive: number;
    direction: 1 | -1;
    /** Floor heights it climbs through, from the bottom: a switchback between each pair. */
    heights: readonly number[];
    style: LevelStyle;
};

/** How deep from its wall a wall tower reaches: two lanes and the well between them. */
export const wallTowerDepth = (width: number): number => width * 2 + laneGap;

/** How far along its wall a wall tower runs from where it arrives: a flight and the half landing. */
const wallTowerLength = (heights: readonly number[], width: number): number => {
    const halves = heights.slice(1).map((height, index) => (height - heights[index]) / 2);
    return Math.ceil(Math.max(...halves, 0.2) / maximumRise) * tread + width + 0.4;
};

/** The ground a wall tower would take, before it is built, its landings between storeys included. */
export const wallTowerFootprint = (options: Omit<WallTowerOptions, 'style'>, width: number): Rect => {
    const { arrive, direction, heights } = options;
    const behind = heights.length > 2 ? width + 0.4 : 0;
    const ends = [arrive - direction * behind, arrive + direction * wallTowerLength(heights, width)];
    return wallFrame(options.side).rect([Math.min(...ends), Math.max(...ends)], [0, wallTowerDepth(width) + 0.15]);
};

/**
 * The floor before a wall tower's first step, where its outer lane leaves `arrive`: the way onto it,
 * which a room built round the tower must leave open.
 */
const wallTowerFoot = (options: Omit<WallTowerOptions, 'style'>, width: number): Rect => {
    const { arrive, direction } = options;
    const ends = [arrive - direction * 1.4, arrive + direction * 0.3];
    return wallFrame(options.side).rect(
        [Math.min(...ends), Math.max(...ends)],
        [width + laneGap - 0.2, wallTowerDepth(width) + 0.8],
    );
};

/**
 * The guards of a wall tower's flight heading `heading`: always on the hand facing the room, and on the
 * other unless the flight runs in the lane against the wall.
 */
const towerGuards = (
    frame: ReturnType<typeof wallFrame>,
    guard: GuardOptions,
    heading: number,
    wallSide: boolean,
): { left: GuardOptions | false; right: GuardOptions | false } => {
    const roomward = Math.cos(heading - Math.PI / 2 - frame.heading) > 0;
    const left = roomward ? guard : wallSide ? false : guard;
    const right = roomward ? (wallSide ? false : guard) : guard;
    return { left, right };
};

/**
 * A wall tower's landing across both lanes from `from` to `to` along its wall, `height` up: open against
 * the wall and at `openAt`, where the flights meet it, with a guard across the well between them there.
 */
const towerLanding = (
    context: ChunkContext,
    frame: ReturnType<typeof wallFrame>,
    style: LevelStyle,
    [from, to, height, openAt]: [number, number, number, number],
    thickness = 0.4,
): Vec2[] => {
    const [u0, u1] = from < to ? [from, to] : [to, from];
    const width = style.stair.width;
    const outline = frame.outline([u0, u1], [0, wallTowerDepth(width)]);
    // Edge 0 lies against the wall; the edge at `openAt` meets the flights.
    addSlab(context, outline, height, {
        thickness,
        hewn: style.hewn,
        material: style.stair.finish?.tread ?? style.stair.material,
        sideMaterial: style.stair.sideMaterial ?? style.fascia,
        guard: style.guard,
        openEdges: [0, Math.abs(openAt - u1) < 1e-6 ? 1 : 3],
    });
    addEdgeGuard(context, frame.point(openAt, width), frame.point(openAt, width + laneGap), height, style.guard);
    return outline;
};

/**
 * A stair tower hugging the wall at `side`: switchbacks running along the wall in two lanes, the outer
 * one leaving `arrive` in `direction`, a half landing at the far end, the lane against the wall coming
 * back to `arrive` a storey up, stacked storey over storey. It keeps to a strip `wallTowerDepth` deep,
 * out of the way of the room. Between storeys it lays a landing beyond `arrive`; at the top, whatever it
 * arrives at (a balcony) meets it there.
 */
export const addWallTower = (context: ChunkContext, options: WallTowerOptions): void => {
    const { side, arrive, direction, heights, style } = options;
    const width = style.stair.width;
    const frame = wallFrame(side);
    const [inner, outer] = [width / 2, width + laneGap + width / 2];
    const run = wallTowerLength(heights, width) - width - 0.4;
    const away = Math.atan2(
        frame.point(arrive + direction, 0)[1] - frame.point(arrive, 0)[1],
        frame.point(arrive + direction, 0)[0] - frame.point(arrive, 0)[0],
    );
    // Hewn, the rock under every flight and landing, down to the floor.
    const rock: Solid[] = [];
    const flight = (start: Vec2, heading: number, [from, to]: Vec2, wallSide: boolean): Rect => {
        // Hewn, the first flight stands on the rock it is cut from, which stops bodies under it.
        const grounded = style.hewn && from === 0;
        const { end, steps } = addFlight(context, {
            start,
            heading,
            width,
            from,
            to,
            material: style.stair.material,
            sideMaterial: style.stair.sideMaterial ?? style.fascia,
            support: grounded ? { kind: 'solid', base: 0 } : { kind: 'floating', thickness: 0.4 },
            finish: style.stair.finish,
            ...towerGuards(frame, style.guard, heading, wallSide),
        });
        if (style.hewn) {
            rock.push(rockUnderFlight(start, end, width, [from, to]));
            context.hewn.air.push(airOverFlight(start, end, width, [from, to], (to - from) / steps));
        }
        return expandRect(rectOf(start[0], start[1], end[0], end[1]), width / 2);
    };
    const landing = (along: Vec2, height: number, openAt: number, thickness?: number) => {
        const outline = towerLanding(context, frame, style, [along[0], along[1], height, openAt], thickness);
        if (style.hewn) rock.push(prismOfRock(outline, [-0.4, height - 0.03]));
    };
    const footprint = wallTowerFootprint(options, width);
    const foot = wallTowerFoot(options, width);
    const firstFlights: Rect[] = [];
    for (let index = 0; index < heights.length - 1; index++) {
        const [from, to] = [heights[index], heights[index + 1]];
        const half = (from + to) / 2;
        const turn = arrive + direction * run;
        const climbing = flight(frame.point(arrive, outer), away, [from, half], false);
        if (index === 0) firstFlights.push(climbing);
        // Hewn, the first half landing is rock down to the floor.
        const thickness = style.hewn && index === 0 ? half : 0.4;
        landing([turn, turn + direction * (width + 0.4)], half, turn, thickness);
        flight(frame.point(turn, inner), away + Math.PI, [half, to], true);
        if (index < heights.length - 2) landing([arrive - direction * (width + 0.4), arrive], to, arrive);
    }
    if (style.hewn) hewTower(context, { rock, footprint, ways: [foot], heights, open: firstFlights });
    context.placement.reserve(footprint);
    context.stairwells.push(foot, footprint);
};

/** The rock a hewn flight is cut from, down to the floor and out under its guards. */
const rockUnderFlight = (start: Vec2, end: Vec2, width: number, [from, to]: Vec2): Solid =>
    slabOfRock(start, end, width / 2 + laneGap / 2, [-0.4, -0.4], [from - 0.03, to - 0.03]);

/** How wide the aisles are that lead past a hewn stair tower to its foot. */
const aisle = 1.4;

/**
 * The ways onto a hewn stair tower: the floor before its first step, under the floor it climbs to, and
 * aisles along both its sides out into the room, which the rock would otherwise close.
 */
const towerWays = (
    context: ChunkContext,
    options: StairTowerOptions,
    lanes: { leaving: Vec2; arriving: Vec2 },
): Rect[] => {
    const { side, depth, heights, style } = options;
    const width = style.stair.width;
    const frame = wallFrame(side);
    const [low, high] = lanesSpan(lanes);
    const skin = worldConfig.wallHalfThickness;
    const [first, last] = [Math.max(skin, low - aisle), Math.min(context.size - skin, high + aisle)];
    const far = depth + towerReach(heights, width);
    return [
        frame.rect([first, last], [depth - width - 0.2, depth]),
        frame.rect([first, low - 0.15], [depth, far]),
        frame.rect([high + 0.15, last], [depth, far]),
    ].filter((rect) => rect.x1 - rect.x0 > 0.3 && rect.z1 - rect.z0 > 0.3);
};

/** The rock a hewn switchback is cut from, its turn at `half`, with the air over its steps kept open. */
const hewSwitchback = (context: ChunkContext, laid: Switchback, width: number, half: number): Solid[] => {
    for (const { start, end, heights, rise } of laid.flights)
        context.hewn.air.push(airOverFlight(start, end, width, heights, rise));
    context.hewn.air.push(airOverFloor(laid.turn, half));
    return [
        ...laid.flights.map(({ start, end, heights }) => rockUnderFlight(start, end, width, heights)),
        prismOfRock(laid.turn, [-0.4, half - 0.03]),
    ];
};

/**
 * Leaves a stair tower standing in the rock: its flights cut as ledges into the `rock` under them, each
 * roofed by the flight a storey up, with the `ways` onto it kept open and clear. The rock stops bodies on
 * the floor over the tower's `footprint` everywhere but there and the `open` flights, which stop them
 * themselves.
 */
const hewTower = (
    context: ChunkContext,
    {
        rock,
        footprint,
        ways,
        heights,
        open,
    }: {
        rock: readonly Solid[];
        footprint: Rect;
        ways: readonly Rect[];
        heights: readonly number[];
        open: readonly Rect[];
    },
): void => {
    const under = Math.min(2, (heights[0] + heights[1]) / 2 - 0.05);
    const stops = subtractRects(footprint, [...ways, ...open]).map((rect): RockStop => ({ rect, top: under }));
    hewRock(context, rock, () => {}, stops);
    context.hewn.air.push(...ways.map((way) => boxOfRock(way, [-0.6, 2.4])));
    context.hewn.ground.push(footprint, ...ways);
    context.hewn.stairwells.push(footprint, ...ways);
    for (const way of ways) context.placement.reserve(way);
};

/** The end of a wall run at `along` 0 or the chunk's size: the side of the chunk it meets there. */
export const cornerSide = (side: Side, atStart: boolean): Side =>
    edgeAxis(side) === 'x' ? (atStart ? 'w' : 'e') : atStart ? 'n' : 's';

export type ReachOptions = {
    /** Leaves out openings something else reaches. */
    skip?: (opening: RaisedOpening) => boolean;
    /** Walls that already carry balconies, whose corners the new ones keep clear of. */
    crowded?: readonly Side[];
    /**
     * Climbs by stair towers hugging the walls where one fits, and balconies as deep as they are, so the
     * climb keeps to the walls of a room built round it.
     */
    hug?: boolean;
    /** Ground the room keeps for something of its own, which the stairs and balconies stay out of. */
    avoid?: readonly Rect[];
};

/**
 * A way up to a raised opening along the walls: a wall tower, and the balcony along the opening's wall it
 * arrives at, `depth` deep over `along`, left open at `gaps` in its front and at its `openEnds`; `endGuard`
 * guards the end the tower arrives at beyond its inner lane.
 */
type WallClimb = {
    tower: Omit<WallTowerOptions, 'style'>;
    balcony: { along: Vec2; depth: number; gaps: Vec2[]; openEnds: [boolean, boolean]; endGuard?: number };
};

/**
 * The ways to climb to `opening` by a wall tower: on its own wall beside it, arriving at the end of a
 * balcony as deep as the tower; or on a neighbouring wall, arriving at the corner where the balcony starts.
 */
const wallClimbs = (
    context: ChunkContext,
    opening: RaisedOpening,
    style: LevelStyle,
    bounds: Vec2,
    raisedSides: ReadonlySet<Side>,
): WallClimb[] => {
    const { size, random } = context;
    const { side, level, span } = opening;
    const width = style.stair.width;
    const heights = towerHeights(0, level);
    const edge = worldConfig.wallHalfThickness;
    const besides = random.shuffle([1, -1] as const).flatMap((direction): WallClimb[] => {
        const arrive = direction === 1 ? span[1] + 0.6 : span[0] - 0.6;
        const far = arrive + direction * wallTowerLength(heights, width);
        if (far > bounds[1] + 1e-6 || far < bounds[0] - 1e-6) return [];
        const along: Vec2 =
            direction === 1
                ? [Math.max(bounds[0], span[0] - 0.6), arrive]
                : [arrive, Math.min(bounds[1], span[1] + 0.6)];
        const openEnds: [boolean, boolean] = direction === 1 ? [false, true] : [true, false];
        const depth = Math.max(style.depth, wallTowerDepth(width));
        return [
            {
                tower: { side, arrive, direction, heights },
                balcony: { along, depth, gaps: [], openEnds, endGuard: arrive },
            },
        ];
    });
    const around = random.shuffle([true, false]).flatMap((atStart): WallClimb[] => {
        const wall = cornerSide(side, atStart);
        const { shape, level: wallLevel } = context.info.edges[wall];
        if (raisedSides.has(wall) || shape.kind === 'open' || (shape.kind !== 'wall' && wallLevel > 0.05)) return [];
        const corner = cornerSide(wall, true) === side;
        const tower = {
            side: wall,
            arrive: corner ? edge + style.depth : size - edge - style.depth,
            direction: corner ? (1 as const) : (-1 as const),
            heights,
        };
        const along: Vec2 = atStart
            ? [edge, Math.min(bounds[1], span[1] + 0.6)]
            : [Math.max(bounds[0], span[0] - 0.6), size - edge];
        const gaps: Vec2[] = [atStart ? [edge, edge + width] : [size - edge - width, size - edge]];
        const openEnds: [boolean, boolean] = atStart ? [true, false] : [false, true];
        return [{ tower, balcony: { along, depth: style.depth, gaps, openEnds } }];
    });
    return [...besides, ...around];
};

/** Whether a wall climb stands inside the chunk, clear of what is built and kept, `avoid` included. */
const fitsWallClimb = (context: ChunkContext, climb: WallClimb, side: Side, width: number, avoid: readonly Rect[]) => {
    const { size } = context;
    const edge = worldConfig.wallHalfThickness;
    const footprint = wallTowerFootprint(climb.tower, width);
    const balcony = wallFrame(side).rect(climb.balcony.along, [0, climb.balcony.depth]);
    const inside =
        footprint.x0 > edge - 0.01 &&
        footprint.z0 > edge - 0.01 &&
        footprint.x1 < size - edge + 0.01 &&
        footprint.z1 < size - edge + 0.01;
    const kept = (rect: Rect) => !avoid.some((other) => rectsOverlap(other, rect));
    return (
        inside &&
        kept(footprint) &&
        kept(balcony) &&
        context.placement.isFree(footprint, { borderMargin: 0 }) &&
        context.isClear(footprint)
    );
};

const buildWallClimb = (context: ChunkContext, opening: RaisedOpening, climb: WallClimb, style: LevelStyle) => {
    const { side, level } = opening;
    const frame = wallFrame(side);
    const { along, depth, gaps, openEnds, endGuard } = climb.balcony;
    addWallTower(context, { ...climb.tower, style });
    addBalcony(context, side, along, level, { ...style, depth }, { gaps, openEnds });
    if (endGuard !== undefined)
        addEdgeGuard(
            context,
            frame.point(endGuard, style.stair.width),
            frame.point(endGuard, depth),
            level,
            style.guard,
        );
    // Nothing tall may stand under the balcony and pierce its floor.
    context.placement.reserve(frame.rect(along, [0, depth + 0.3]));
    const stairwell = frame.rect(along, [0, depth]);
    context.stairwells.push(stairwell);
    // Hewn, the balcony is a ledge of the rock, which no clearing squares off round it.
    if (style.hewn) context.hewn.stairwells.push(stairwell);
};

/**
 * Reaches `opening` by a balcony and a wall tower, the first way that fits between `bounds` along its
 * wall (see {@link wallClimbs}). Returns false, having built nothing, where none does.
 */
const hugWalls = (
    context: ChunkContext,
    opening: RaisedOpening,
    style: LevelStyle,
    bounds: Vec2,
    raisedSides: ReadonlySet<Side>,
    avoid: readonly Rect[],
): boolean => {
    const climb = wallClimbs(context, opening, style, bounds, raisedSides).find((each) =>
        fitsWallClimb(context, each, opening.side, style.stair.width, avoid),
    );
    if (climb) buildWallClimb(context, opening, climb, style);
    return climb !== undefined;
};

/** The stretch of `opening`'s wall its balcony may take, clear of the corners where another raised one runs. */
export const wallStretch = (
    context: ChunkContext,
    opening: RaisedOpening,
    style: LevelStyle,
    raisedSides: ReadonlySet<Side>,
): Vec2 => {
    const margin = (atStart: boolean) =>
        raisedSides.has(cornerSide(opening.side, atStart)) ? style.depth + 0.2 : worldConfig.wallHalfThickness + 0.05;
    return [margin(true), context.size - margin(false)];
};

/** Where along its wall a stair tower up to `opening` stands, `offset` from the opening's middle. */
const towerAlong = (opening: RaisedOpening, stretch: Vec2, width: number, offset: number, hand: 1 | -1): number => {
    const pair = width * 2 + laneGap;
    const middle = (opening.span[0] + opening.span[1]) / 2;
    const center = Math.min(stretch[1] - pair / 2 - 0.2, Math.max(stretch[0] + pair / 2 + 0.2, middle + offset));
    return center - (hand * (width + laneGap)) / 2;
};

/**
 * The floor a stair tower up to `opening` stands on before its middle, by either hand: what other climbs
 * keep off, so the tower still fits where nothing else reaches the opening.
 */
export const towerGround = (context: ChunkContext, opening: RaisedOpening, style: LevelStyle): Rect => {
    const raisedSides = new Set(raisedOpenings(context).map((each) => each.side));
    const stretch = wallStretch(context, opening, style, raisedSides);
    const width = style.stair.width;
    const heights = towerHeights(0, opening.level);
    const [a, b] = ([1, -1] as const).map((hand) =>
        towerFootprint(
            {
                side: opening.side,
                along: towerAlong(opening, stretch, width, 0, hand),
                hand,
                depth: style.depth,
                heights,
            },
            width,
        ),
    );
    return unionRect(a, b);
};

/**
 * Reaches each raised opening of the room on foot, highest first: a balcony along the wall beneath it,
 * and a stair tower doubling back up to the balcony from the floor, wherever one fits clear of what is
 * already built.
 */
export const reachRaisedOpenings = (
    context: ChunkContext,
    style: LevelStyle,
    options: ReachOptions = {},
): RaisedOpening[] => {
    const { size, random } = context;
    const skip = options.skip ?? (() => false);
    const openings = raisedOpenings(context);
    const raisedSides = new Set([...openings.map((opening) => opening.side), ...(options.crowded ?? [])]);
    const width = style.stair.width;
    const reached: RaisedOpening[] = [];
    for (const opening of openings) {
        if (skip(opening)) continue;

        const { side, level, span } = opening;
        const stretch = wallStretch(context, opening, style, raisedSides);
        const [lowest, highest] = stretch;
        if (options.hug && hugWalls(context, opening, style, stretch, raisedSides, options.avoid ?? [])) {
            reached.push(opening);
            continue;
        }
        const heights = towerHeights(0, level);
        const hands: (1 | -1)[] = random.chance(0.5) ? [1, -1] : [-1, 1];
        const placements = [0, -1.5, 1.5, -3, 3, -4.5, 4.5, -6, 6].flatMap((offset) =>
            hands.map((hand) => ({ along: towerAlong(opening, stretch, width, offset, hand), hand })),
        );
        const fits = (along: number, hand: 1 | -1) => {
            const footprint = towerFootprint({ side, along, hand, depth: style.depth, heights }, width);
            const inside =
                footprint.x0 > 0.2 && footprint.z0 > 0.2 && footprint.x1 < size - 0.2 && footprint.z1 < size - 0.2;
            return inside && context.placement.isFree(footprint, { borderMargin: 0.1 }) && context.isClear(footprint);
        };
        const chosen = placements.find(({ along, hand }) => fits(along, hand)) ?? placements[0];
        const tower = addStairTower(context, {
            side,
            along: chosen.along,
            hand: chosen.hand,
            depth: style.depth,
            heights,
            landings: heights.map(() => true),
            style,
        });
        const along: Vec2 = [
            Math.max(lowest, Math.min(span[0] - 0.6, tower.arriving[0] - 0.4, tower.leaving[0] - 0.4)),
            Math.min(highest, Math.max(span[1] + 0.6, tower.arriving[1] + 0.4, tower.leaving[1] + 0.4)),
        ];
        addBalcony(context, side, along, level, style, { gaps: [tower.arriving] });
        // Nothing tall may stand under it and pierce its floor.
        context.placement.reserve(wallFrame(side).rect(along, [0, style.depth + 0.3]));
        const stairwell = wallFrame(side).rect(along, [0, style.depth]);
        context.stairwells.push(stairwell, tower.footprint);
        if (style.hewn) context.hewn.stairwells.push(stairwell);
        reached.push(opening);
    }
    return reached;
};

export type RingOptions = {
    /** The walls the galleries run along: neighbours round the hall, so every tier is one walk. */
    sides: Side[];
    /** Floor heights of the tiers, from the lowest. */
    tiers: number[];
    /** The wall the stair tower climbs against. */
    towerSide: Side;
    style: LevelStyle;
};

/** The well a ring of galleries leaves open in the middle of the hall. */
export const ringWell = (context: ChunkContext, ringSides: readonly Side[], depth: number): Rect => {
    const edge = worldConfig.wallHalfThickness;
    const reach = (side: Side) => (ringSides.includes(side) ? edge + depth : edge);
    return { x0: reach('w'), z0: reach('n'), x1: context.size - reach('e'), z1: context.size - reach('s') };
};

/**
 * Galleries stacked round a tall hall, a tier at each of `tiers` along each of `sides`, joined at the
 * corners, with one stair tower climbing through all of them. Returns the open well, or nothing when
 * the tower finds no room, having built nothing.
 */
export const addRingTiers = (context: ChunkContext, options: RingOptions): Rect | undefined => {
    const { size, random } = context;
    const { style, towerSide, tiers } = options;
    const has = (side: Side) => options.sides.includes(side);
    const edge = worldConfig.wallHalfThickness;
    const width = style.stair.width;
    const pair = width * 2 + laneGap;
    const well = ringWell(context, options.sides, style.depth);
    const heights = [0, ...tiers];
    // Each wall's run, and where its front edge borders the well.
    const run = (side: Side): { along: Vec2; front: Vec2; ends: [boolean, boolean] } => {
        const [low, high] = [cornerSide(side, true), cornerSide(side, false)];
        const end = (corner: Side) => (context.info.edges[corner].shape.kind === 'open' ? 0.6 : edge);
        if (edgeAxis(side) === 'x')
            return {
                along: [end(low), size - end(high)],
                front: [
                    has(low) ? edge + style.depth : end(low),
                    has(high) ? size - edge - style.depth : size - end(high),
                ],
                ends: [end(low) === edge, end(high) === edge],
            };
        const along: Vec2 = [
            has(low) ? edge + style.depth : end(low),
            has(high) ? size - edge - style.depth : size - end(high),
        ];
        return { along, front: along, ends: [has(low) || end(low) === edge, has(high) || end(high) === edge] };
    };
    const towerRun = run(towerSide);
    const [first, last] = [towerRun.front[0] + 0.4, towerRun.front[1] - pair - 0.4];
    if (last < first) return undefined;
    let tower: { along: number; hand: 1 | -1 } | undefined;
    for (let attempt = 0; attempt < 16 && !tower; attempt++) {
        const hand: 1 | -1 = random.chance(0.5) ? 1 : -1;
        const low = random.range(first, last);
        const along = hand === 1 ? low + width / 2 : low + pair - width / 2;
        const footprint = towerFootprint({ side: towerSide, along, hand, depth: style.depth, heights }, width);
        if (context.placement.isFree(footprint, { borderMargin: 0.1 }) && context.isClear(footprint))
            tower = { along, hand };
    }
    if (!tower) return undefined;

    const built = addStairTower(context, {
        side: towerSide,
        ...tower,
        depth: style.depth,
        heights,
        landings: heights.map(() => false),
        style,
    });
    tiers.forEach((height, tier) => {
        for (const side of options.sides) {
            const { along, front, ends } = run(side);
            const gaps = side === towerSide ? towerGaps(built, tier + 1, heights.length) : [];
            addBalcony(context, side, along, height, style, { gaps, front, openEnds: ends });
        }
    });
    return well;
};

export type TerraceStyle = {
    top: MaterialKey;
    wall: MaterialKey;
    guard: GuardOptions;
    depth: number;
    stairWidth: number;
};

/** A terrace against the edge at `side`, `along` it, its top at `level`. */
type Terrace = { side: Side; level: number; along: Vec2; rect: Rect };

/** Ground kept clear round a terrace's stair, so that no two stairs meet. */
const stairClearance = 0.6;
/** Open ground kept in front of the foot of a terrace's flight, to step off it and turn. */
const footRoom = 1.5;

/** Where along `[from, to]` a stair `width` wide may stand: its middle first, then outwards from it. */
const stairCentres = ([from, to]: Vec2, width: number): number[] => {
    const middle = (from + to) / 2;
    const [low, high] = [from + width / 2 + 0.1, to - width / 2 - 0.1];
    const count = Math.floor((high - low) / 0.25);
    const along = Array.from({ length: Math.max(0, count + 1) }, (_, index) => low + index * 0.25);
    return [middle, ...along.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))];
};

/**
 * A terrace and a way down from it: the ground the stair takes and its foot needs, the ground it keeps
 * clear, the recess it needs in the terrace's front, and how to build the stair, returning the stretch of
 * the terrace's front it leaves open.
 */
type TerraceStair = { terrace: Terrace; ground: Rect; kept: Rect; recess?: Rect; build: () => Vec2 };

/** The flights of steps straight off `terrace`'s front, each place along it from the middle outwards. */
const terraceFlights = (context: ChunkContext, terrace: Terrace, style: TerraceStyle): TerraceStair[] => {
    const { side, rect, along, level } = terrace;
    if (Math.ceil(level / 0.17) * tread + style.depth > context.size - 3) return [];

    return stairCentres(along, style.stairWidth).map((centre): TerraceStair => {
        const stairs = { side: oppositeSide[side], width: style.stairWidth, along: centre };
        const ground = stairsFootprint(rect, level, stairs, footRoom);
        return {
            terrace,
            ground,
            kept: expandRect(ground, stairClearance),
            build: () => {
                addStairs(context, rect, level, { ...stairs, material: style.top, guard: style.guard });
                return [centre - style.stairWidth / 2, centre + style.stairWidth / 2];
            },
        };
    });
};

/**
 * The stair towers against `terrace`'s front, each place along it from the middle outwards. Its landings
 * between the ground and the top stand in a recess in the front, under the terrace's top.
 */
const terraceTowers = (context: ChunkContext, terrace: Terrace, style: TerraceStyle): TerraceStair[] => {
    const { side, along, level } = terrace;
    const heights = towerHeights(0, level);
    const towerStyle: LevelStyle = {
        floor: style.top,
        fascia: style.wall,
        underside: style.wall,
        guard: style.guard,
        stair: { width: Math.min(style.stairWidth, 1.6), material: style.top },
        depth: style.depth,
        thickness: 0.4,
    };
    const width = towerStyle.stair.width;
    return stairCentres(along, width * 2 + laneGap).map((centre): TerraceStair => {
        const options = { side, along: centre - (width + laneGap) / 2, hand: 1 as const, depth: style.depth, heights };
        const ground = towerFootprint(options, width);
        const lanes: Vec2 = [centre - width - laneGap / 2, centre + width + laneGap / 2];
        return {
            terrace,
            ground,
            kept: expandRect(ground, stairClearance),
            recess: heights.length > 2 ? wallFrame(side).rect(lanes, [style.depth - width, style.depth]) : undefined,
            build: () =>
                addStairTower(context, { ...options, landings: heights.map(() => true), style: towerStyle }).arriving,
        };
    });
};

/**
 * The ways up to `opening`, best first: by a flight, then by a stair tower, from a terrace as long as the
 * opening and a little more, then, before a door, from one as long as its wall allows. Only those that
 * stay inside the chunk, unless none does.
 */
const waysUp = (
    context: ChunkContext,
    opening: RaisedOpening,
    style: TerraceStyle,
    raisedSides: ReadonlySet<Side>,
): TerraceStair[] => {
    const { size } = context;
    const { side, level, span } = opening;
    const margin = (atStart: boolean) => (raisedSides.has(cornerSide(side, atStart)) ? style.depth + 0.3 : 0.12);
    const whole: Vec2 = [margin(true), size - margin(false)];
    const fronts: Vec2[] =
        context.info.edges[side].shape.kind === 'open'
            ? [whole]
            : [[Math.max(whole[0], span[0] - 1.6), Math.min(whole[1], span[1] + 1.6)], whole];
    const terraces = fronts.map(
        (along): Terrace => ({
            side,
            level,
            along,
            rect: wallFrame(side).rect(along, [0, style.depth]),
        }),
    );
    const ways = [
        ...terraces.flatMap((terrace) => terraceFlights(context, terrace, style)),
        ...terraces.flatMap((terrace) => terraceTowers(context, terrace, style)),
    ];
    const inside = ways.filter(
        ({ ground }) => ground.x0 > 0.2 && ground.z0 > 0.2 && ground.x1 < size - 0.2 && ground.z1 < size - 0.2,
    );
    return inside.length ? inside : ways.slice(0, 1);
};

/** How many choices the search for terrace stairs weighs before it settles for a nearly clear set. */
const stairSearchLimit = 20000;

/**
 * Whether neither of two terraces' stairs stands within the ground the other, or its terrace, keeps: with
 * room all round them, or, `close`, only the ground they take and their feet need.
 */
const keepClear = (a: TerraceStair, b: TerraceStair, close: boolean): boolean => {
    const [roomA, roomB] = close ? [a.ground, b.ground] : [a.kept, b.kept];
    return !rectsOverlap(roomA, roomB) && !rectsOverlap(roomA, b.terrace.rect) && !rectsOverlap(a.terrace.rect, roomB);
};

/**
 * One way up to each raised opening, from its `ways`, all keeping clear of one another: the first such
 * set, searching each opening's best ways first, with room round every stair and else without. Where there
 * is none, each takes its best way clear of those taken before it, or its best way.
 */
const chooseTerraceStairs = (ways: readonly TerraceStair[][]): TerraceStair[] => {
    const clear = (way: TerraceStair, chosen: readonly TerraceStair[], close: boolean) =>
        chosen.every((other) => keepClear(way, other, close));
    const search = (close: boolean): TerraceStair[] | undefined => {
        let tried = 0;
        const deeper = (chosen: TerraceStair[]): TerraceStair[] | undefined => {
            if (chosen.length === ways.length) return chosen;

            for (const way of ways[chosen.length]) {
                if (++tried > stairSearchLimit) return undefined;

                if (!clear(way, chosen, close)) continue;

                const found = deeper([...chosen, way]);
                if (found) return found;
            }
            return undefined;
        };
        return deeper([]);
    };
    return (
        search(false) ??
        search(true) ??
        ways.reduce<TerraceStair[]>(
            (chosen, each) => [...chosen, each.find((way) => clear(way, chosen, true)) ?? each[0]],
            [],
        )
    );
};

/** How thick the wall is that holds up the ground beyond a raised opening. */
const retaining = 0.25;

/**
 * Holds up the ground beyond a raised opening, and guards it wherever the floor laid `along` its wall stops short of
 * it. The corner between two raised sides has no way out, so nobody may walk off the street above into it. Where the
 * floor laid is no solid mass, `hollow` is how thick it is, and the wall goes on under it.
 */
export const guardPastFloor = (
    context: ChunkContext,
    { side, level, along }: Pick<Terrace, 'side' | 'level' | 'along'>,
    { wall, guard }: Pick<TerraceStyle, 'wall' | 'guard'>,
    hollow?: number,
): void => {
    const { shape } = context.info.edges[side];
    const span = openSpanOf(shape);
    if (!span) return;

    const frame = wallFrame(side);
    const raise = (stretch: Vec2, top: number) => {
        const { x0, z0, x1, z1 } = frame.rect(stretch, [0, retaining]);
        context.mesh.box(wall, [x0, 0, z0], [x1, top, z1], ['bottom', side]);
        context.addBoxCollider({ x0, z0, x1, z1 }, { top: top - 0.02 });
    };
    if (shape.kind === 'open' && hollow !== undefined) raise(along, level - hollow);
    for (const [start, end] of outside(span, [along])) {
        // The hand's breadth a terrace leaves at the end of its wall is too narrow to fall into.
        if (end - start < 0.2) continue;

        raise([start, end], level);
        context.addFloorRegion(frame.rect([start, end], [0, retaining]), level);
        addEdgeGuard(context, frame.point(start, retaining / 2), frame.point(end, retaining / 2), level, guard);
    }
};

/**
 * Outdoors, raised openings are reached from terraces: a solid platform against the edge at the
 * opening's level, its face a retaining wall, guarded where it drops, with a railed flight of steps down to
 * the ground, or a stair tower where the climb is too long for one flight. The stairs go where they keep
 * clear of one another and of the other terraces, with room to step off each foot.
 */
export const addTerraces = (context: ChunkContext, style: TerraceStyle): void => {
    const openings = raisedOpenings(context);
    const raisedSides = new Set(openings.map((opening) => opening.side));
    const chosen = chooseTerraceStairs(openings.map((opening) => waysUp(context, opening, style, raisedSides)));
    for (const way of chosen) {
        const { side, level, along, rect } = way.terrace;
        const frame = wallFrame(side);
        context.mesh.level(style.top, rect, level);
        // Its back stands against the edge wall, where nothing sees it. It stops those on the ground below
        // its top, who would otherwise walk under its floor as under a gallery.
        for (const mass of subtractRects(rect, way.recess ? [way.recess] : [])) {
            context.mesh.box(style.wall, [mass.x0, 0, mass.z0], [mass.x1, level, mass.z1], ['top', 'bottom', side]);
            context.addBoxCollider(mass, { top: level });
        }
        if (way.recess) {
            const { x0, z0, x1, z1 } = way.recess;
            context.mesh.box(style.wall, [x0, level - 0.4, z0], [x1, level, z1], ['top', side]);
            context.addBoxCollider(way.recess, { bottom: level - 0.4, top: level });
        }
        context.addFloorRegion(rect, level);
        context.flatten(rect);
        context.placement.reserve(rect);
        guardPastFloor(context, way.terrace, style);
        const gap = way.build();
        for (const [a, b] of outside(along, [gap]))
            addEdgeGuard(
                context,
                frame.point(a, style.depth - 0.06),
                frame.point(b, style.depth - 0.06),
                level,
                style.guard,
            );
        for (const end of [0, 1] as const) {
            const u = along[end] + (end === 0 ? 0.06 : -0.06);
            addEdgeGuard(context, frame.point(u, 0), frame.point(u, style.depth), level, style.guard);
        }
    }
};
