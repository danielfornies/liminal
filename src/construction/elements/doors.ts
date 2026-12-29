import { doorConfig, planDoor } from '../../design/doors';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { leafPose, leafSegment, swingToward } from '../../shared/doorMath';
import { distanceToSegment } from '../../shared/geometry';
import { hashUnit, type SeededRandom } from '../../shared/random';
import { rectContains } from '../../shared/rect';
import { toPlan } from '../../shared/vectors';
import type { Door, DoorHandle, DoorLeaf, DoorMotion, DoorStyle } from '../../types/doors';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { chunksOfEdge } from '../../world/chunkKeys';
import { regionContains, regionHeight } from '../../world/WorldPhysics';
import type { ChunkContext } from '../ChunkContext';
import { edgeAxis, openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { buildWalkGraph, flood, isEntered, openingCells } from '../walkGraph';

/** How thick each kind of leaf is, in metres. */
const thicknesses: Record<DoorStyle, number> = {
    panel: 0.045,
    grand: 0.055,
    flush: 0.045,
    glass: 0.04,
    metal: 0.05,
    sauna: 0.045,
    gate: 0.04,
    dream: 0.045,
    blast: 0.07,
    boarded: 0.05,
    bronze: 0.06,
    plank: 0.05,
    paling: 0.04,
    security: 0.055,
    porthole: 0.045,
    padded: 0.06,
    oak: 0.07,
};

const doorLayout = {
    /** How far the leaf's room-side face sits behind the wall face, in the depth of the wall. */
    recess: 0.012,
    /** The sill under a door, and the strip where two floors meet in a wide opening. */
    sillHeight: 0.01,
    sillLip: 0.02,
    stripWidth: 0.03,
    /** Gaps round a leaf: under it, over it, at the latch and between a pair. */
    underGap: 0.015,
    overGap: 0.006,
    latchGap: 0.008,
    /** The stops the shut leaf rests against, round the opening on its far side. */
    stopWidth: 0.03,
    /**
     * A leaf that slides or sinks runs this far behind the wall face, inside this chunk's half of the
     * wall; shut, it stays this far into its pocket, and open it stands this far proud of the jamb, to be
     * caught by its edge.
     */
    pocketDepth: 0.035,
    pocketOverlap: 0.03,
    pull: 0.025,
} as const;

/**
 * What lies across the floor of an opening between two chunks. Under a door, a sill through the depth of
 * the wall; where a wide opening joins two different floors, a thin metal strip on the line where they
 * meet. Each chunk lays its own half, both in the same finish.
 */
export const addThreshold = (context: ChunkContext, side: Side): void => {
    const { shape, neighbor, level } = context.info.edges[side];
    const span = openSpanOf(shape);
    if (!span || shape.kind === 'open') return;

    const { sillHeight, sillLip, stripWidth } = doorLayout;
    const point = (along: number, height: number, depth: number) => wallFacePoint(side, along, level + height, depth);
    const back = -worldConfig.wallHalfThickness;
    if (shape.kind === 'door') {
        const outdoors = context.isOutdoor || zones[neighbor.zone].enclosure === 'outdoor';
        const material: MaterialKey = outdoors ? 'concrete' : 'marbleWhite';
        context.mesh.box(material, point(span[0], 0, back), point(span[1], sillHeight, sillLip), ['bottom']);
        return;
    }
    if (neighbor.zone === context.info.record.zone) return;
    context.mesh.box('metalPaint', point(span[0], 0, back), point(span[1], 0.006, back + stripWidth), ['bottom']);
};

/** Whether this chunk is the first of the two an edge separates, in the edge's own order. */
const isFirstOf = (context: ChunkContext, edgeKey: string): boolean => {
    const [first] = chunksOfEdge(edgeKey);
    const { x, z } = context.info.coordinates;
    return first.x === x && first.z === z;
};

const along2 = (side: Side): Vec2 => (edgeAxis(side) === 'x' ? [1, 0] : [0, 1]);

/** Where the leaves of doors already hung rest, shut and fully open, as segments a new leaf must miss. */
const restingLeaves = (context: ChunkContext): [Vec2, Vec2][] =>
    context.hungDoors.flatMap((door) =>
        // A painted door takes no floor.
        (door.painted ? [] : door.leaves).flatMap((leaf) =>
            [0, 1].map((openness) => leafPose(door, leaf, openness).segment),
        ),
    );

/** How far a leaf may swing before it meets anything in the room, from shut; 0 if it cannot open at all. */
const freeSwing = (context: ChunkContext, door: Door, leaf: DoorLeaf): number => {
    const radius = door.thickness / 2 + 0.03;
    const span = { bottom: door.bottom + 0.05, top: door.bottom + door.height };
    const floor = door.bottom - doorLayout.underGap;
    const others = restingLeaves(context);
    const clearOf = (point: Vec2) =>
        context.isFloorClear(point, radius, span, floor) &&
        others.every(([from, to]) => distanceToSegment(point, from, to) > radius + 0.05);
    const clearAt = (angle: number) => {
        const [from, to] = leafSegment(leaf, door.thickness, angle);
        return [0.3, 0.55, 0.8, 1].every((t) =>
            clearOf([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]),
        );
    };
    let reached = 0;
    for (let angle = 0.26; angle <= doorConfig.widestSwing + 1e-6; angle += 0.08) {
        if (!clearAt(angle)) break;
        reached = angle;
    }
    return reached;
};

/**
 * The room someone needs to walk past the end of a leaf, how finely the floor there is tried, and how much more than the
 * width of a body the way round a leaf must leave, so that nobody has to edge past it, in metres.
 */
const passing = { room: 0.42, body: 0.31, step: 0.3, ease: 0.12 } as const;

/** Whether the floor past the ends of a door's open leaves is clear from one side of the doorway to the other. */
const isRoomyBefore = (context: ChunkContext, { side, span: [start, end], level }: Doorway, door: Door): boolean => {
    const span = { bottom: level + 0.05, top: level + worldConfig.bodyHeight };
    const depth = Math.max(...door.leaves.map(({ width }) => width)) + passing.room;
    for (let along = start - passing.room; along <= end + passing.room + 1e-6; along += passing.step)
        if (!context.isFloorClear(toPlan(wallFacePoint(side, along, 0, depth)), passing.body, span, level))
            return false;
    return true;
};

/**
 * Whether whoever comes in by `side` still gets from there to every other way out they could, with this door and all
 * hung before it standing open. On a landing no deeper than its leaves, they would stand penned between them.
 */
const letsPast = (context: ChunkContext, doorway: Doorway, door: Door): boolean => {
    if (isRoomyBefore(context, doorway, door)) return true;

    const graph = buildWalkGraph(context);
    const openings = openingCells(context, graph);
    const own = openings.find(({ side }) => side === doorway.side);
    if (!own) return true;

    const reachedFrom = () => {
        const reached = flood(graph, own.cells);
        return openings.filter(({ side, cells }) => side !== doorway.side && isEntered(graph, reached, cells));
    };
    const ways = reachedFrom();
    const [ox, oz] = context.origin;
    for (const hung of [...context.hungDoors, door]) {
        if (hung.painted || hung.motion !== 'swing') continue;

        for (const leaf of hung.leaves) {
            const { segment, bottom: lifted } = leafPose(hung, leaf, 1);
            const bottom = lifted + context.info.elevation;
            const [from, to] = segment.map(([x, z]): Vec2 => [x + ox, z + oz]);
            const radius = hung.thickness / 2 + 0.005 + passing.ease;
            graph.block({ shape: 'segment', from, to, radius, bottom, top: bottom + hung.height });
        }
    }
    return reachedFrom().length === ways.length;
};

/** The stops round the opening, on the far side of the shut leaf, so no light shows round it. */
const addStops = (context: ChunkContext, side: Side, [start, end]: Vec2, [level, top]: Vec2, behind: number) => {
    const { stopWidth } = doorLayout;
    const back = -worldConfig.wallHalfThickness;
    const box = (alongRange: Vec2, heights: Vec2) =>
        context.mesh.box(
            'doorFrame',
            wallFacePoint(side, alongRange[0], level + heights[0], back),
            wallFacePoint(side, alongRange[1], level + heights[1], behind),
        );
    box([start, start + stopWidth * 2], [0, top]);
    box([end - stopWidth * 2, end], [0, top]);
    box([start, end], [top - stopWidth, top]);
};

/** A doorway that hangs a door, and what the plan says of it: everything each way of hanging one needs. */
type Doorway = {
    side: Side;
    key: string;
    style: DoorStyle;
    initial: number;
    hingeAtStart: boolean;
    /** Where the opening runs along the wall, the height of its floor, and how high it is above that. */
    span: Vec2;
    level: number;
    height: number;
    /** How high this chunk's half of the wall stands over it. */
    wallHeight: number;
    thickness: number;
};

/** A door in `doorway` with these leaves, before anything checks they fit. */
const doorIn = (doorway: Doorway, motion: DoorMotion, leaves: DoorLeaf[]): Door => {
    const [start, end] = doorway.span;
    const { underGap, overGap } = doorLayout;
    return {
        key: doorway.key,
        style: doorway.style,
        motion,
        leaves,
        height: doorway.height - underGap - overGap,
        thickness: doorway.thickness,
        bottom: doorway.level + underGap,
        center: toPlan(wallFacePoint(doorway.side, (start + end) / 2, 0, -worldConfig.wallHalfThickness)),
        normal: toPlan(wallFaceNormal(doorway.side)),
        halfWidth: (end - start) / 2,
        initial: doorway.initial,
    };
};

/** A leaf `width` long, its hinge (or pocket edge) `position` along the wall and `depth` behind its face. */
const leafAt = (
    doorway: Doorway,
    position: number,
    depth: number,
    closed: Vec2,
    width: number,
    travel = 0,
): DoorLeaf => ({
    hinge: toPlan(wallFacePoint(doorway.side, position, 0, -depth)),
    closed,
    width,
    swing: swingToward(closed, toPlan(wallFaceNormal(doorway.side))),
    maxAngle: 0,
    travel,
});

/**
 * Hinged leaves, one or a pair, each swinging as far as the room lets it; none if one cannot swing far enough, or if
 * nobody would get past it open.
 */
const swingingDoor = (context: ChunkContext, doorway: Doorway): Door | undefined => {
    const { side, span, thickness } = doorway;
    const [start, end] = span;
    const along = along2(side);
    const back: Vec2 = [-along[0], -along[1]];
    const inset = thickness + 0.006;
    const { recess, latchGap } = doorLayout;
    const clear = end - start;
    const leaves =
        clear > doorConfig.pairFrom
            ? [
                  leafAt(doorway, start + inset, recess, along, (clear - 2 * inset - latchGap) / 2),
                  leafAt(doorway, end - inset, recess, back, (clear - 2 * inset - latchGap) / 2),
              ]
            : doorway.hingeAtStart
              ? [leafAt(doorway, start + inset, recess, along, clear - inset - latchGap)]
              : [leafAt(doorway, end - inset, recess, back, clear - inset - latchGap)];
    const door = doorIn(doorway, 'swing', leaves);
    for (const each of leaves) each.maxAngle = freeSwing(context, door, each);
    if (leaves.some((each) => each.maxAngle < doorConfig.narrowestSwing) || !letsPast(context, doorway, door))
        return undefined;

    addStops(context, side, span, [doorway.level, doorway.height], -recess - thickness - 0.004);
    return door;
};

/** The slot each sliding leaf runs in: a strip of jamb on each face of it at the mouth of its pocket. */
const addPocketMouth = (context: ChunkContext, doorway: Doorway, mouth: number, inward: 1 | -1) => {
    const { pocketDepth } = doorLayout;
    const [bottom, top] = [doorway.level, doorway.level + doorway.height];
    const lip: Vec2 = [mouth, mouth + inward * 0.014];
    for (const depth of [
        [-pocketDepth + 0.005, 0.012],
        [-worldConfig.wallHalfThickness, -pocketDepth - doorway.thickness - 0.005],
    ] as Vec2[])
        context.mesh.box(
            'doorFrame',
            wallFacePoint(doorway.side, Math.min(...lip), bottom, depth[0]),
            wallFacePoint(doorway.side, Math.max(...lip), top, depth[1]),
        );
};

/**
 * Leaves that slide into pockets in the wall beside the opening: one, or a pair parting from the middle.
 * Each pocket is the solid wall beyond its jamb, so the room in front of the door can be as tight as it
 * likes; none where the wall is too short or too low to take the leaf.
 */
const slidingDoor = (context: ChunkContext, doorway: Doorway): Door | undefined => {
    const { side, span, height } = doorway;
    const [start, end] = span;
    const { pocketDepth, pocketOverlap, latchGap, pull, overGap } = doorLayout;
    if (doorway.wallHeight < doorway.level + height + 0.05) return undefined;

    const along = along2(side);
    const back: Vec2 = [-along[0], -along[1]];
    const clear = end - start;
    const margin = worldConfig.wallHalfThickness;
    // A pocket from the start of the opening runs back towards 0; one from its end, on towards the corner.
    const pocketAtStart = (width: number, travel: number) =>
        start - pocketOverlap - travel >= margin
            ? leafAt(doorway, start - pocketOverlap, pocketDepth, along, width, travel)
            : undefined;
    const pocketAtEnd = (width: number, travel: number) =>
        end + pocketOverlap + travel <= worldConfig.chunkSize - margin
            ? leafAt(doorway, end + pocketOverlap, pocketDepth, back, width, travel)
            : undefined;

    let leaves: (DoorLeaf | undefined)[];
    if (clear > doorConfig.pairFrom) {
        const width = clear / 2 + pocketOverlap - latchGap / 2;
        const travel = clear / 2 - latchGap / 2 - pull;
        leaves = [pocketAtStart(width, travel), pocketAtEnd(width, travel)];
    } else {
        const width = clear + pocketOverlap - latchGap;
        const travel = clear - latchGap - pull;
        const [first, second] = doorway.hingeAtStart ? [pocketAtStart, pocketAtEnd] : [pocketAtEnd, pocketAtStart];
        leaves = [first(width, travel) ?? second(width, travel)];
    }
    if (!leaves.every((leaf) => leaf !== undefined)) return undefined;

    for (const leaf of leaves) {
        const atStart = leaf.closed[0] === along[0] && leaf.closed[1] === along[1];
        addPocketMouth(context, doorway, atStart ? start : end, atStart ? 1 : -1);
    }
    const door = doorIn(doorway, 'slide', leaves);
    // The head of a sliding leaf runs in a track hidden in the wall, so it reaches up to the lintel.
    return { ...door, height: door.height + overGap - 0.002 };
};

/**
 * One leaf across the whole doorway, its ends lost in the jambs, that sinks into the floor through a slot
 * in the sill until only its top edge is left flush with it. None where anything below the floor would
 * show it: a basement, a pit, a basin.
 */
const sinkingDoor = (context: ChunkContext, doorway: Doorway): Door | undefined => {
    const { side, span } = doorway;
    const [start, end] = span;
    const { pocketDepth, sillHeight } = doorLayout;
    if (Math.abs(doorway.level) > 0.04) return undefined;
    const below = (point: Vec2) =>
        context.floorHoles.some((hole) => rectContains(hole, point)) ||
        context.raisedFloors.some((region) => regionContains(region, point) && regionHeight(region, point) < -0.04);
    for (let position = start - 0.3; position <= end + 0.3; position += 0.2)
        for (const depth of [0.1, 0.5]) if (below(toPlan(wallFacePoint(side, position, 0, depth)))) return undefined;

    const overlap = 0.02;
    const door = doorIn(doorway, 'sink', []);
    const travel = door.bottom + door.height - sillHeight * 0.4;
    door.leaves.push(leafAt(doorway, start - overlap, pocketDepth, along2(side), end - start + 2 * overlap, travel));
    return door;
};

const hangers: Record<DoorMotion, (context: ChunkContext, doorway: Doorway) => Door | undefined> = {
    swing: swingingDoor,
    slide: slidingDoor,
    sink: sinkingDoor,
};

/** The ways to hang a door, the plan's wish first: a swing that has no room slides, and a slide swings. */
const motionOrder: Record<DoorMotion, DoorMotion[]> = {
    swing: ['swing', 'slide'],
    slide: ['slide', 'swing'],
    sink: ['sink', 'slide', 'swing'],
};

/**
 * The door in the doorway at `side`, if the plan hangs one there and this chunk owns it, opening the way
 * the plan would like if that fits and otherwise any way that does. Run once the room and its shell are
 * built, so the leaves know what stands in their way.
 */
const addEdgeDoor = (context: ChunkContext, side: Side, heights: EdgeHeights): void => {
    const { key, shape, neighbor, opensInto } = context.info.edges[side];
    if (shape.kind !== 'door') return;

    const first = isFirstOf(context, key);
    const own = context.info.record.zone;
    const [a, b] = first ? [own, neighbor.zone] : [neighbor.zone, own];
    const plan = planDoor(context.info.worldSeed, key, a, b, opensInto);
    if (!plan || plan.owner !== (first ? 0 : 1)) return;

    const doorway: Doorway = {
        side,
        key,
        style: plan.style,
        initial: plan.initial,
        hingeAtStart: plan.hingeAtStart,
        span: [shape.start, shape.end],
        level: heights.level,
        height: heights.opening,
        wallHeight: heights.wall,
        thickness: thicknesses[plan.style],
    };
    for (const motion of motionOrder[plan.motion]) {
        const door = hangers[motion](context, doorway);
        if (door) {
            // Now and then a hotel door asks not to be disturbed, whoever might be behind it.
            if (own === 'hotel' && door.style === 'panel' && hashUnit(context.info.worldSeed, key, 'sign') < 0.14)
                door.sign = 'doNotDisturb';
            context.addDoor(door);
            return;
        }
    }
};

/**
 * Where an edge's opening starts (its floor, above this chunk's floor plane), how high it reaches above
 * that, and how high this chunk's half of the wall round it stands.
 */
export type EdgeHeights = { level: number; opening: number; wall: number };

/** Hangs the doors this chunk owns in its edge doorways. */
export const addEdgeDoors = (context: ChunkContext, heights: Record<Side, EdgeHeights>): void => {
    for (const side of sides) addEdgeDoor(context, side, heights[side]);
};

/** What a false door opens onto: bricks laid in its frame, a painted sky, the light of a morning too bright to see into, or a flat black nothing. */
export type FalseDoorBehind = 'brick' | 'sky' | 'morning' | 'dark';

/** The casing and architraves round a door standing proud of the wall face at `side` by `proudBy`. */
const addFalseCasing = (context: ChunkContext, side: Side, [a0, a1]: Vec2, height: number, proudBy: number) => {
    const { mesh } = context;
    const point = (position: number, y: number, depth: number) => wallFacePoint(side, position, y, depth);
    const casing = 0.07;
    const outer = casing + 0.06;
    mesh.box('doorFrame', point(a0 - casing, 0, 0), point(a0, height + casing, proudBy));
    mesh.box('doorFrame', point(a1, 0, 0), point(a1 + casing, height + casing, proudBy));
    mesh.box('doorFrame', point(a0, height, 0), point(a1, height + casing, proudBy));
    mesh.box('doorFrame', point(a0 - outer, 0, 0), point(a0 - casing, height + outer, 0.02));
    mesh.box('doorFrame', point(a1 + casing, 0, 0), point(a1 + outer, height + outer, 0.02));
    mesh.box('doorFrame', point(a0 - outer, height + casing, 0), point(a1 + outer, height + outer, 0.02));
    for (const [from, to] of [
        [a0 - outer, a0 - casing],
        [a1 + casing, a1 + outer],
    ])
        mesh.box('doorFrame', point(from - 0.01, 0, 0), point(to + 0.01, 0.16, 0.034));
    mesh.box('doorFrame', point(a0 - outer, height + outer, 0), point(a1 + outer, height + outer + 0.03, 0.045));
};

const falseFills: Record<FalseDoorBehind, MaterialKey> = {
    brick: 'brickRed',
    sky: 'paintedSky',
    morning: 'morningLight',
    dark: 'screen',
};

/** What fills the frame behind the leaf, flat on the wall. */
const addFalseFill = (context: ChunkContext, side: Side, [a0, a1]: Vec2, height: number, behind: FalseDoorBehind) => {
    const point = (position: number, y: number) => wallFacePoint(side, position, y, 0.004);
    const [u, v] = [(a1 - a0) / 9, height / 9];
    context.mesh.quad(
        falseFills[behind],
        [point(a0, 0), point(a1, 0), point(a1, height), point(a0, height)],
        wallFaceNormal(side),
        [
            [0.2, 0.25],
            [0.2 + u, 0.25],
            [0.2 + u, 0.25 + v],
            [0.2, 0.25 + v],
        ],
    );
};

/** How a false door is made, and how it stands: `elevation` metres up the wall, `inset` metres out from it. */
type FalseDoorOptions = Pick<Door, 'style' | 'paint' | 'sealed'> & {
    behind: FalseDoorBehind;
    /** Which end of its doorway it is hinged at, along the wall: the start, unless told otherwise. */
    hingeAtStart?: boolean;
    width?: number;
    height?: number;
    elevation?: number;
    inset?: number;
};

/**
 * A real door, cased and hung on a solid wall at `side`, `along` metres down it. It opens like any other,
 * into the room, and behind it there is only what `behind` says; a `sealed` one never opens. The caller keeps
 * clear the floor its leaf sweeps.
 */
export const addFalseDoor = (context: ChunkContext, side: Side, along: number, options: FalseDoorOptions): void => {
    const { style, paint, sealed, hingeAtStart = true, width = 0.92, height = 2.1, elevation = 0 } = options;
    const { inset: out = 0 } = options;
    const thickness = thicknesses[style];
    const span: Vec2 = [along - width / 2, along + width / 2];
    const proudBy = thickness + 0.03;
    const normal = toPlan(wallFaceNormal(side));
    const inset = thickness + 0.006;
    /** From the hinge towards the latch, along the wall. */
    const inward = hingeAtStart ? 1 : -1;
    const hinged = hingeAtStart ? span[0] : span[1];
    const [alongX, alongZ] = along2(side);
    const closed: Vec2 = [alongX * inward, alongZ * inward];
    // The stop on the hinge side, behind the leaf, so the fill never shows through the gap there.
    const behindLeaf = proudBy - 0.012 - thickness - 0.003;
    const { mesh } = context;
    const draw = () => {
        addFalseCasing(context, side, span, height, proudBy);
        addFalseFill(context, side, span, height, options.behind);
        mesh.box(
            'doorFrame',
            wallFacePoint(side, hinged, 0, 0),
            wallFacePoint(side, hinged + (inset + 0.02) * inward, height, behindLeaf),
        );
    };
    if (elevation || out) mesh.withFrame({ position: [normal[0] * out, normal[1] * out], turns: 0 }, draw, elevation);
    else draw();
    const { x, z } = context.info.coordinates;
    const storey = elevation ? `:${elevation.toFixed(2)}` : '';
    context.addDoor({
        key: `${x},${z}:${side}:${along.toFixed(2)}${storey}:false`,
        style,
        motion: 'swing',
        leaves: [
            {
                hinge: toPlan(wallFacePoint(side, hinged + inset * inward, 0, out + proudBy - 0.012)),
                closed,
                width: width - inset - doorLayout.latchGap,
                swing: swingToward(closed, normal),
                maxAngle: sealed ? 0 : doorConfig.widestSwing - 0.1,
                travel: 0,
            },
        ],
        height: height - 0.02,
        thickness,
        bottom: elevation + 0.01,
        center: toPlan(wallFacePoint(side, along, 0, out)),
        normal,
        halfWidth: width / 2,
        initial: 0,
        ...(paint ? { paint } : {}),
        ...(sealed ? { sealed } : {}),
    });
};

/**
 * A locked door on the edge wall at `side`, `along` metres down it, `elevation` up, as off a gallery: it looks
 * like a way on, and only rattles when tried. None where something already hangs on that stretch of wall.
 */
export const addLockedDoor = (
    context: ChunkContext,
    side: Side,
    along: number,
    options: Omit<FalseDoorOptions, 'behind' | 'sealed'>,
): void => {
    const { width = 0.92, height = 2.1, elevation = 0, inset = 0 } = options;
    const reach = width / 2 + 0.15;
    const heights: Vec2 = [elevation, elevation + height + 0.17];
    if (inset === 0 && !context.mountOnWall(side, [along - reach, along + reach], heights)) return;

    addFalseDoor(context, side, along, { ...options, behind: 'dark', sealed: true });
};

// ── the leaves ────────────────────────────────────────────────────────────────

/**
 * A leaf in its own frame: `x` from the hinge (0) to the latch edge (`width`), `y` up from its bottom
 * edge, its body between `z0` and `z1`. A `flush` leaf slides or sinks out of sight, so nothing on it may
 * stand proud enough to catch: it has flush pulls for handles, and no hinges. `moving` gives the drawing of a
 * part that gives to the hand, in a frame whose origin is its pivot.
 */
type LeafFrame = {
    width: number;
    height: number;
    z0: number;
    z1: number;
    flush: boolean;
    paint?: MaterialKey;
    moving: MovingParts;
};

/** The drawing of the part of a leaf that moves as `handle` says, the same for every part that moves alike. */
export type MovingParts = (handle: DoorHandle) => MeshBatcher;

/** One face of the leaf: where it is and which way it looks. */
type Face = { z: number; out: 1 | -1 };

const facesOf = ({ z0, z1 }: LeafFrame): Face[] => [
    { z: z1, out: 1 },
    { z: z0, out: -1 },
];

const slab = (mesh: MeshBatcher, material: MaterialKey, [x0, x1]: Vec2, [y0, y1]: Vec2, [z0, z1]: Vec2) => {
    if (x1 - x0 > 0.002 && y1 - y0 > 0.002) mesh.box(material, [x0, y0, z0], [x1, y1, z1]);
};

/** Something standing proud of a face by `depth`. */
const proud = (mesh: MeshBatcher, material: MaterialKey, face: Face, xs: Vec2, ys: Vec2, depth: number) =>
    slab(mesh, material, xs, ys, face.out > 0 ? [face.z, face.z + depth] : [face.z - depth, face.z]);

/** The body of the leaf with a window cut through it, glazed. */
const glazedBody = (
    mesh: MeshBatcher,
    leaf: LeafFrame,
    material: MaterialKey,
    [wx0, wx1]: Vec2,
    [wy0, wy1]: Vec2,
    bead?: MaterialKey,
): void => {
    const { width, height, z0, z1 } = leaf;
    const depth: Vec2 = [z0, z1];
    slab(mesh, material, [0, wx0], [0, height], depth);
    slab(mesh, material, [wx1, width], [0, height], depth);
    slab(mesh, material, [wx0, wx1], [0, wy0], depth);
    slab(mesh, material, [wx0, wx1], [wy1, height], depth);
    const middle = (z0 + z1) / 2;
    mesh.box('glass', [wx0, wy0, middle - 0.005], [wx1, wy1, middle + 0.005]);
    if (bead) beadWindow(mesh, leaf, bead, [wx0, wx1], [wy0, wy1]);
};

/** A bead of `material` laid round a window on each face of the leaf, with the glass seen set back inside it. */
const beadWindow = (mesh: MeshBatcher, leaf: LeafFrame, material: MaterialKey, [x0, x1]: Vec2, [y0, y1]: Vec2) => {
    const width = 0.022;
    for (const face of facesOf(leaf)) {
        proud(mesh, material, face, [x0 - width, x1 + width], [y0 - width, y0], 0.012);
        proud(mesh, material, face, [x0 - width, x1 + width], [y1, y1 + width], 0.012);
        proud(mesh, material, face, [x0 - width, x0], [y0, y1], 0.012);
        proud(mesh, material, face, [x1, x1 + width], [y0, y1], 0.012);
    }
};

/** From how many metres to its chunk a door shows its screws: any farther, one is less than a pixel across. */
const fittingsWithin = 8;

/** A screw head on a face, a flat disc of `material`. */
const screw = (mesh: MeshBatcher, material: MaterialKey, face: Face, x: number, y: number): void => {
    if (!mesh.showsFineParts) return;

    mesh.within(fittingsWithin, () =>
        mesh.tube(material, [x, y, face.z], [x, y, face.z + face.out * 0.006], 0.004, 5, true),
    );
};

/** The knuckles of three hinges down the hinge edge, a leaf of each screwed to both faces and a pin capping it. */
const hinges = (mesh: MeshBatcher, leaf: LeafFrame, material: MaterialKey): void => {
    if (leaf.flush) return;
    for (const y of [0.22, leaf.height / 2, leaf.height - 0.28]) {
        mesh.tube(material, [0, y, 0], [0, y + 0.11, 0], 0.011, 8, true);
        mesh.tube(material, [0, y + 0.11, 0], [0, y + 0.118, 0], 0.007, 6, true);
        for (const face of facesOf(leaf)) {
            proud(mesh, material, face, [0.002, 0.04], [y + 0.005, y + 0.105], 0.003);
            screw(mesh, 'metalDark', face, 0.028, y + 0.02);
            screw(mesh, 'metalDark', face, 0.028, y + 0.09);
        }
    }
};

/** A plate screwed to a face along the foot of a leaf, its screws at the corners. */
const kickPlate = (mesh: MeshBatcher, material: MaterialKey, face: Face, [x0, x1]: Vec2, top: number): void => {
    proud(mesh, material, face, [x0, x1], [0.02, top], 0.004);
    for (const [x, y] of [
        [x0 + 0.015, 0.035],
        [x1 - 0.015, 0.035],
        [x0 + 0.015, top - 0.015],
        [x1 - 0.015, top - 0.015],
    ])
        screw(mesh, 'metalDark', { z: face.z + face.out * 0.004, out: face.out }, x, y);
};

/** The round rose a handle turns in, behind its spindle. */
const rose = (mesh: MeshBatcher, material: MaterialKey, face: Face, x: number, y: number, radius: number): void =>
    mesh.tube(material, [x, y, face.z], [x, y, face.z + face.out * 0.014], radius, 10, true);

/** The lock below a handle: a plate, its keyhole, and the face plate of the latch in the leaf's edge. */
const keyLock = (mesh: MeshBatcher, leaf: LeafFrame, material: MaterialKey, face: Face, x: number, y: number): void => {
    if (leaf.flush) return;

    proud(mesh, material, face, [x - 0.02, x + 0.02], [y - 0.16, y - 0.07], 0.004);
    proud(mesh, 'metalDark', face, [x - 0.003, x + 0.003], [y - 0.13, y - 0.1], 0.0055);
    proud(mesh, 'metalDark', face, [x - 0.006, x + 0.006], [y - 0.1, y - 0.095], 0.0055);
    screw(mesh, 'metalDark', { z: face.z + face.out * 0.004, out: face.out }, x, y - 0.08);
    screw(mesh, 'metalDark', { z: face.z + face.out * 0.004, out: face.out }, x, y - 0.15);
    if (face.out < 0) return;

    const middle = (leaf.z0 + leaf.z1) / 2;
    mesh.box(material, [leaf.width - 0.003, y - 0.07, middle - 0.011], [leaf.width + 0.001, y + 0.07, middle + 0.011]);
};

/** A closer on the head of a leaf: its body, and the arm running out to the latch side. */
const doorCloser = (mesh: MeshBatcher, leaf: LeafFrame, material: MaterialKey, face: Face): void => {
    if (leaf.flush) return;

    const [y, x] = [leaf.height - 0.07, leaf.width];
    proud(mesh, material, face, [x - 0.34, x - 0.14], [y - 0.035, y + 0.035], 0.05);
    const elbow: Vec3 = [x - 0.08, y, face.z + face.out * 0.085];
    mesh.tube(material, [x - 0.14, y, face.z + face.out * 0.04], elbow, 0.007, 5, true);
    mesh.tube(material, elbow, [x - 0.02, y, face.z + face.out * 0.03], 0.006, 5, true);
};

/** A pull let into the face of a sliding leaf: a rim, and the dark cup inside it. */
const flushPull = (mesh: MeshBatcher, material: MaterialKey, face: Face, x: number, y: number): void => {
    proud(mesh, material, face, [x - 0.03, x + 0.03], [y - 0.09, y + 0.09], 0.003);
    proud(mesh, 'metalDark', face, [x - 0.018, x + 0.018], [y - 0.07, y + 0.07], 0.004);
};

/** A grip let into the latch edge of a sliding leaf, so it can be drawn out of its pocket. */
const edgePull = (mesh: MeshBatcher, leaf: LeafFrame, material: MaterialKey): void => {
    const middle = (leaf.z0 + leaf.z1) / 2;
    const half = Math.min(0.012, (leaf.z1 - leaf.z0) / 2 - 0.006);
    mesh.box(material, [leaf.width - 0.002, 0.92, middle - half], [leaf.width + 0.002, 1.12, middle + half]);
};

/** A handle on one face of a leaf: what holds still is drawn in `mesh`, what gives to the hand in `moving`. */
type HandleKind = (
    mesh: MeshBatcher,
    moving: MovingParts,
    material: MaterialKey,
    face: Face,
    x: number,
    y: number,
) => void;

/** A handle drawn as `kind`, or flush with the face on a leaf that slides or sinks. */
const handle =
    (leaf: LeafFrame, kind: HandleKind) =>
    (mesh: MeshBatcher, material: MaterialKey, face: Face, x: number, y: number): void =>
        leaf.flush ? flushPull(mesh, material, face, x, y) : kind(mesh, leaf.moving, material, face, x, y);

/** How far each kind of handle goes when it is worked, in radians, and a push bar, in metres. */
const handleTravel = { knob: 0.95, lever: 0.62, ring: 0.5, latch: 0.4, bar: 0.024 } as const;

/** A push bar, or on a leaf that slides or sinks a flush pull near its latch edge. */
const bar =
    (leaf: LeafFrame): typeof pushBar =>
    (mesh, material, face, xs, y) =>
        leaf.flush ? flushPull(mesh, material, face, xs[1] - 0.04, y) : pushBar(mesh, material, face, xs, y);

/** A push bar that gives as it is leant on, letting go the latch: a flush pull on a leaf that slides or sinks. */
const panicBar =
    (leaf: LeafFrame): typeof pushBar =>
    (mesh, material, face, xs, y) => {
        if (leaf.flush) {
            bar(leaf)(mesh, material, face, xs, y);
            return;
        }
        const press = -face.out * handleTravel.bar;
        pushBar(mesh, material, face, xs, y, leaf.moving({ pivot: [0, 0], turn: 0, press }));
    };

const knob: HandleKind = (mesh, moving, material, face, x, y) => {
    proud(mesh, material, face, [x - 0.03, x + 0.03], [y - 0.03, y + 0.03], 0.008);
    rose(mesh, material, face, x, y, 0.024);
    const part = moving({ pivot: [x, y], turn: handleTravel.knob, press: 0 });
    const reach = face.z + face.out * 0.06;
    part.tube(material, [0, 0, face.z], [0, 0, reach], 0.011, 8);
    part.sphere(material, [0, 0, reach + face.out * 0.012], 0.028, 10);
    // A grip across the face of the knob, so its turning shows.
    proud(part, material, { z: reach + face.out * 0.034, out: face.out }, [-0.019, 0.019], [-0.005, 0.005], 0.01);
};

const lever: HandleKind = (mesh, moving, material, face, x, y) => {
    proud(mesh, material, face, [x - 0.025, x + 0.025], [y - 0.08, y + 0.08], 0.008);
    rose(mesh, material, face, x, y, 0.022);
    const part = moving({ pivot: [x, y], turn: handleTravel.lever, press: 0 });
    const reach = face.z + face.out * 0.055;
    part.tube(material, [0, 0, face.z], [0, 0, reach], 0.01, 8);
    part.tube(material, [0.01, 0, reach], [-0.12, 0, reach], 0.011, 8, true);
};

/** A bar across the leaf, standing off it on two brackets; the bar itself is drawn in `part`, if it gives. */
const pushBar = (
    mesh: MeshBatcher,
    material: MaterialKey,
    face: Face,
    [x0, x1]: Vec2,
    y: number,
    part: MeshBatcher = mesh,
): void => {
    const reach = face.z + face.out * 0.065;
    part.tube(material, [x0, y, reach], [x1, y, reach], 0.017, 10, true);
    for (const x of [x0 + 0.03, x1 - 0.03])
        proud(mesh, material, face, [x - 0.02, x + 0.02], [y - 0.03, y + 0.03], part === mesh ? 0.065 : 0.045);
};

/** The latch of a gate: a bar on a pivot, reaching over the edge into its keeper, that lifts out of it. */
const gateLatch = (leaf: LeafFrame, material: MaterialKey, face: Face): void => {
    const part = leaf.moving({ pivot: [leaf.width - 0.1, 1.04], turn: handleTravel.latch, press: 0 });
    proud(part, material, face, [0, 0.1], [-0.04, 0.04], 0.03);
};

/** A bar pull standing off the face, upright from `ys[0]` to `ys[1]`. */
const uprightPull = (mesh: MeshBatcher, material: MaterialKey, face: Face, x: number, [y0, y1]: Vec2): void => {
    const reach = face.z + face.out * 0.055;
    mesh.tube(material, [x, y0, reach], [x, y1, reach], 0.014, 10, true);
    for (const y of [y0 + 0.04, y1 - 0.04])
        proud(mesh, material, face, [x - 0.012, x + 0.012], [y - 0.012, y + 0.012], 0.055);
};

/** A ring hanging from a boss, to pull the door by. */
const ringPull: HandleKind = (mesh, moving, material, face, x, y) => {
    proud(mesh, material, face, [x - 0.025, x + 0.025], [y + 0.05, y + 0.1], 0.03);
    const part = moving({ pivot: [x, y + 0.07], turn: handleTravel.ring, press: 0 });
    part.torus(material, [0, -0.07, face.z + face.out * 0.035], 0.07, 0.012, { axis: 'z' });
};

/** The dark joints between boards, about `spacing` apart, run from foot to head. */
const boardJoints = (mesh: MeshBatcher, leaf: LeafFrame, face: Face, spacing: number): void => {
    const boards = Math.max(2, Math.round(leaf.width / spacing));
    for (let board = 1; board < boards; board++) {
        const x = (leaf.width * board) / boards;
        proud(mesh, 'darkPaint', face, [x - 0.004, x + 0.004], [0.02, leaf.height - 0.02], 0.002);
    }
};

/** A narrow bead laid round the edge of a raised field, standing `depth` off the face. */
const moulding = (
    mesh: MeshBatcher,
    material: MaterialKey,
    face: Face,
    [x0, x1]: Vec2,
    [y0, y1]: Vec2,
    depth: number,
) => {
    const bead = 0.012;
    proud(mesh, material, face, [x0, x1], [y0, y0 + bead], depth);
    proud(mesh, material, face, [x0, x1], [y1 - bead, y1], depth);
    proud(mesh, material, face, [x0, x0 + bead], [y0 + bead, y1 - bead], depth);
    proud(mesh, material, face, [x1 - bead, x1], [y0 + bead, y1 - bead], depth);
};

/** Raised fields in two rows, two abreast on a wide enough leaf, as on a panelled door. */
const fields = (leaf: LeafFrame): [Vec2, Vec2][] => {
    const { width, height } = leaf;
    const margin = Math.min(0.11, width * 0.14);
    const columns: Vec2[] =
        width > 0.75
            ? [
                  [margin, width / 2 - 0.045],
                  [width / 2 + 0.045, width - margin],
              ]
            : [[margin, width - margin]];
    const rows: Vec2[] = [
        [0.14, height * 0.43],
        [height * 0.5, height - 0.13],
    ];
    return columns.flatMap((column) => rows.map((row): [Vec2, Vec2] => [column, row]));
};

const leafStyles: Record<DoorStyle, (mesh: MeshBatcher, leaf: LeafFrame) => void> = {
    /** Dark wood, raised and fielded panels, a brass knob. */
    panel: (mesh, leaf) => {
        const wood = leaf.paint ?? 'woodPanel';
        slab(mesh, wood, [0, leaf.width], [0, leaf.height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            for (const [xs, ys] of fields(leaf)) {
                proud(mesh, wood, face, xs, ys, 0.009);
                moulding(mesh, wood, face, xs, ys, 0.011);
            }
            handle(leaf, knob)(mesh, 'brass', face, leaf.width - 0.075, 1);
            keyLock(mesh, leaf, 'brass', face, leaf.width - 0.075, 1);
            if (!leaf.flush) kickPlate(mesh, 'brass', face, [0.1, leaf.width - 0.1], 0.2);
        }
        hinges(mesh, leaf, 'brass');
    },
    /** Cream paint with gilded beads round its panels, a gilt lever. */
    grand: (mesh, leaf) => {
        slab(mesh, 'doorFrame', [0, leaf.width], [0, leaf.height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            for (const [[x0, x1], [y0, y1]] of fields(leaf)) {
                proud(mesh, 'doorFrame', face, [x0, x1], [y0, y1], 0.01);
                const bead = 0.012;
                proud(mesh, 'gold', face, [x0 - bead, x1 + bead], [y0 - bead, y0], 0.014);
                proud(mesh, 'gold', face, [x0 - bead, x1 + bead], [y1, y1 + bead], 0.014);
                proud(mesh, 'gold', face, [x0 - bead, x0], [y0, y1], 0.014);
                proud(mesh, 'gold', face, [x1, x1 + bead], [y0, y1], 0.014);
            }
            handle(leaf, lever)(mesh, 'gold', face, leaf.width - 0.08, 1.02);
            keyLock(mesh, leaf, 'gold', face, leaf.width - 0.08, 1.02);
            proud(mesh, 'gold', face, [0.04, leaf.width - 0.04], [0.02, 0.06], 0.012);
        }
        hinges(mesh, leaf, 'gold');
    },
    /** A veneered office door with a slit of glass, a steel lever and a kick plate. */
    flush: (mesh, leaf) => {
        const middle = leaf.width * 0.42;
        glazedBody(
            mesh,
            leaf,
            'laminate',
            [middle - 0.07, middle + 0.07],
            [1.2, Math.min(1.95, leaf.height - 0.2)],
            'chrome',
        );
        for (const face of facesOf(leaf)) {
            kickPlate(mesh, 'metalPaint', face, [0.03, leaf.width - 0.03], 0.24);
            handle(leaf, lever)(mesh, 'chrome', face, leaf.width - 0.08, 1);
            keyLock(mesh, leaf, 'chrome', face, leaf.width - 0.08, 1);
            if (leaf.flush) continue;
            const plate: Vec2 = [middle + 0.11, middle + 0.27];
            proud(mesh, 'chrome', face, plate, [1.5, 1.6], 0.003);
            proud(mesh, 'plasticWhite', face, [plate[0] + 0.008, plate[1] - 0.008], [1.508, 1.592], 0.0045);
            proud(mesh, 'inkBlack', face, [plate[0] + 0.02, plate[1] - 0.02], [1.55, 1.56], 0.005);
        }
        hinges(mesh, leaf, 'chrome');
    },
    /** A pane of glass in a slim dark frame, a chrome bar across it. */
    glass: (mesh, leaf) => {
        const { width, height, z0, z1 } = leaf;
        const stile = 0.07;
        const depth: Vec2 = [z0, z1];
        slab(mesh, 'frame', [0, stile], [0, height], depth);
        slab(mesh, 'frame', [width - stile, width], [0, height], depth);
        slab(mesh, 'frame', [stile, width - stile], [0, 0.22], depth);
        slab(mesh, 'frame', [stile, width - stile], [height - 0.09, height], depth);
        const middle = (z0 + z1) / 2;
        mesh.box('glass', [stile, 0.22, middle - 0.006], [width - stile, height - 0.09, middle + 0.006]);
        for (const face of facesOf(leaf)) {
            bar(leaf)(mesh, 'chrome', face, [0.16, width - 0.1], 1.02);
            proud(mesh, 'chrome', face, [0, 0.16], [0.03, 0.2], 0.006);
            proud(mesh, 'chrome', face, [0, 0.16], [height - 0.16, height - 0.03], 0.006);
            proud(mesh, 'chrome', face, [width - 0.06, width], [0.03, 0.2], 0.006);
            proud(mesh, 'metalDark', face, [stile, width - stile], [0.2, 0.22], 0.008);
        }
        hinges(mesh, leaf, 'frame');
    },
    /** A painted steel fire door: wired glass, a push bar and a kick plate. */
    metal: (mesh, leaf) => {
        const middle = leaf.width * 0.45;
        glazedBody(mesh, leaf, leaf.paint ?? 'metalPaint', [middle - 0.12, middle + 0.12], [1.35, 1.75], 'metalDark');
        for (const [index, face] of facesOf(leaf).entries()) {
            kickPlate(mesh, 'metalDark', face, [0.02, leaf.width - 0.02], 0.3);
            panicBar(leaf)(mesh, 'metalDark', face, [0.12, leaf.width - 0.06], 0.98);
            if (leaf.flush) continue;
            proud(mesh, 'metalDark', face, [leaf.width - 0.07, leaf.width - 0.02], [1.2, 1.3], 0.004);
            proud(mesh, 'plasticWhite', face, [leaf.width - 0.065, leaf.width - 0.025], [1.22, 1.28], 0.006);
            if (index === 0) doorCloser(mesh, leaf, 'metalDark', face);
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** Pine boards round a big window, a wooden grip. */
    sauna: (mesh, leaf) => {
        const top = leaf.height - 0.16;
        glazedBody(mesh, leaf, 'saunaWood', [0.13, leaf.width - 0.13], [leaf.height * 0.42, top]);
        for (const face of facesOf(leaf)) {
            const x = leaf.width - 0.065;
            if (leaf.flush) {
                flushPull(mesh, 'saunaBench', face, x, 1.02);
                continue;
            }
            proud(mesh, 'saunaBench', face, [x - 0.02, x + 0.02], [0.78, 0.82], 0.05);
            proud(mesh, 'saunaBench', face, [x - 0.02, x + 0.02], [1.24, 1.28], 0.05);
            proud(mesh, 'saunaBench', face, [x - 0.022, x + 0.022], [0.76, 1.3], 0.075);
            proud(mesh, 'saunaBench', face, [0.04, 0.13], [0.02, leaf.height - 0.02], 0.006);
            proud(mesh, 'saunaBench', face, [leaf.width - 0.13, leaf.width - 0.1], [0.02, leaf.height - 0.02], 0.006);
            mesh.tube('metalDark', [0.2, 0.5, face.z], [0.2, 0.5, face.z + face.out * 0.003], 0.012, 6, true);
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** A steel gate of upright bars between rails, a latch at its edge. */
    gate: (mesh, leaf) => {
        const { width, height, z0, z1 } = leaf;
        const depth: Vec2 = [z0, z1];
        slab(mesh, 'metalDark', [0, 0.05], [0, height], depth);
        slab(mesh, 'metalDark', [width - 0.05, width], [0, height], depth);
        for (const y of [0.08, height * 0.5, height - 0.05])
            slab(mesh, 'metalDark', [0.05, width - 0.05], [y - 0.025, y + 0.025], depth);
        const bars = Math.max(2, Math.round((width - 0.1) / 0.12));
        const middle = (z0 + z1) / 2;
        for (let bar = 1; bar < bars; bar++) {
            const x = 0.05 + ((width - 0.1) * bar) / bars;
            slab(mesh, 'metalDark', [x - 0.011, x + 0.011], [0.08, height - 0.05], [middle - 0.011, middle + 0.011]);
        }
        for (const face of facesOf(leaf)) {
            gateLatch(leaf, 'metalRust', face);
            proud(mesh, 'metalRust', face, [width - 0.14, width - 0.04], [0.96, 1.12], 0.012);
            proud(mesh, 'metalDark', face, [0.05, 0.06], [0.08, height - 0.05], 0.004);
            for (const y of [0.08, height * 0.5, height - 0.05])
                for (const x of [0.025, width - 0.025]) screw(mesh, 'metalRust', face, x, y);
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** A slab of cast panel under heavy ribs, a seam of cold light down its latch edge and a grip let in. */
    blast: (mesh, leaf) => {
        const { width, height } = leaf;
        slab(mesh, 'megaPanel', [0, width], [0, height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            for (let y = 0.35; y < height - 0.25; y += 0.42) {
                proud(mesh, 'metalDark', face, [0.06, width - 0.12], [y, y + 0.08], 0.018);
                for (const x of [0.1, width * 0.5, width - 0.16])
                    mesh.sphere('metalDark', [x, y + 0.04, face.z + face.out * 0.018], 0.014, 5);
            }
            proud(mesh, 'lightSeam', face, [width - 0.07, width - 0.045], [0.08, height - 0.08], 0.006);
            flushPull(mesh, 'metalDark', face, width - 0.2, 1.02);
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** Teak boards from foot to head, a long bar pull standing off them. */
    boarded: (mesh, leaf) => {
        slab(mesh, 'teak', [0, leaf.width], [0, leaf.height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            boardJoints(mesh, leaf, face, 0.15);
            for (const y of [0.15, leaf.height - 0.15]) {
                proud(mesh, 'metalDark', face, [0.02, leaf.width - 0.02], [y - 0.02, y + 0.02], 0.006);
                for (const x of [0.05, leaf.width * 0.5, leaf.width - 0.05]) screw(mesh, 'metalDark', face, x, y);
            }
            if (leaf.flush) flushPull(mesh, 'metalDark', face, leaf.width - 0.08, 1.02);
            else {
                uprightPull(mesh, 'metalDark', face, leaf.width - 0.12, [0.45, 1.75]);
                keyLock(mesh, leaf, 'metalDark', face, leaf.width - 0.05, 1.0);
            }
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** Cast bronze studded with square bosses in rows, a ring to pull it by. */
    bronze: (mesh, leaf) => {
        const { width, height } = leaf;
        slab(mesh, 'amberBronze', [0, width], [0, height], [leaf.z0, leaf.z1]);
        const [columns, rows] = [Math.max(2, Math.round(width / 0.3)), Math.max(4, Math.round(height / 0.36))];
        for (const face of facesOf(leaf)) {
            for (let column = 0; column < columns; column++)
                for (let row = 0; row < rows; row++) {
                    const [x, y] = [(width * (column + 0.5)) / columns, (height * (row + 0.5)) / rows];
                    proud(mesh, 'amberBronze', face, [x - 0.035, x + 0.035], [y - 0.035, y + 0.035], 0.02);
                    if (mesh.showsFineParts) mesh.sphere('amberBronze', [x, y, face.z + face.out * 0.02], 0.022, 5);
                }
            proud(mesh, 'amberBronze', face, [0, width], [0.02, 0.08], 0.012);
            proud(mesh, 'amberBronze', face, [0, width], [height - 0.08, height - 0.02], 0.012);
            handle(leaf, ringPull)(mesh, 'amberBronze', face, width - 0.12, 1);
        }
        hinges(mesh, leaf, 'amberBronze');
    },
    /** Old planks on three ledges, strap hinges of rusted iron across them, a ring to lift the latch. */
    plank: (mesh, leaf) => {
        const { width, height } = leaf;
        slab(mesh, 'plankOld', [0, width], [0, height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            boardJoints(mesh, leaf, face, 0.18);
            for (const y of [0.25, height / 2, height - 0.3]) {
                proud(mesh, 'plankOld', face, [0.04, width - 0.04], [y - 0.07, y + 0.07], 0.025);
                for (let nail = 0; nail < 4; nail++)
                    mesh.sphere('metalRust', [0.1 + ((width - 0.2) * nail) / 3, y, face.z + face.out * 0.025], 0.01, 4);
            }
            if (!leaf.flush)
                for (const y of [0.25, height - 0.3])
                    proud(mesh, 'metalRust', face, [0, width * 0.62], [y - 0.025, y + 0.025], 0.03);
            handle(leaf, ringPull)(mesh, 'metalRust', face, width - 0.1, 0.95);
        }
        hinges(mesh, leaf, 'metalRust');
    },
    /** A gate of weathered pales between two rails, the light coming through between them. */
    paling: (mesh, leaf) => {
        const { width, height, z0, z1 } = leaf;
        const depth: Vec2 = [z0, z1];
        slab(mesh, 'plankOld', [0, 0.07], [0, height], depth);
        slab(mesh, 'plankOld', [width - 0.07, width], [0, height], depth);
        for (const y of [0.3, height - 0.35])
            slab(mesh, 'plankOld', [0.07, width - 0.07], [y - 0.045, y + 0.045], depth);
        const pales = Math.max(2, Math.round((width - 0.14) / 0.12));
        for (let pale = 0; pale < pales; pale++) {
            const x = 0.07 + ((width - 0.14) * (pale + 0.5)) / pales;
            slab(mesh, 'plankOld', [x - 0.036, x + 0.036], [0.06, height - 0.04], depth);
        }
        for (const face of facesOf(leaf)) {
            gateLatch(leaf, 'metalRust', face);
            proud(mesh, 'metalRust', face, [0, width * 0.6], [0.3 - 0.02, 0.3 + 0.02], 0.03);
            proud(mesh, 'metalRust', face, [0, width * 0.6], [height - 0.37, height - 0.33], 0.03);
        }
        hinges(mesh, leaf, 'metalRust');
    },
    /** Dark steel pressed in ribs, a barred hatch at eye height, a keypad glowing by the lever. */
    security: (mesh, leaf) => {
        const { width } = leaf;
        const middle = width * 0.45;
        const hatch: Vec2 = [middle - 0.13, middle + 0.13];
        glazedBody(mesh, leaf, 'metalDark', hatch, [1.45, 1.65], 'metalPaint');
        for (const face of facesOf(leaf)) {
            for (const y of [0.3, 0.55, 0.8])
                proud(mesh, 'metalPaint', face, [0.08, width - 0.08], [y, y + 0.05], 0.006);
            for (let bar = 1; bar < 4; bar++) {
                const x = hatch[0] + ((hatch[1] - hatch[0]) * bar) / 4;
                proud(mesh, 'metalPaint', face, [x - 0.008, x + 0.008], [1.45, 1.65], 0.012);
            }
            proud(mesh, 'metalPaint', face, [width - 0.115, width - 0.025], [1.1, 1.36], 0.008);
            for (const row of [0, 1, 2])
                for (const column of [0, 1])
                    proud(
                        mesh,
                        'plasticWhite',
                        face,
                        [width - 0.105 + column * 0.04, width - 0.075 + column * 0.04],
                        [1.12 + row * 0.03, 1.135 + row * 0.03],
                        0.012,
                    );
            proud(mesh, 'neonCyan', face, [width - 0.1, width - 0.04], [1.22, 1.32], 0.012);
            handle(leaf, lever)(mesh, 'chrome', face, width - 0.08, 1);
            keyLock(mesh, leaf, 'chrome', face, width - 0.08, 0.96);
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** Black padded leather in tufted pillows, a round window ringed in chrome, a chrome kick plate and pull. */
    padded: (mesh, leaf) => {
        const { width, height } = leaf;
        const [x, y, half] = [width / 2, 1.5, 0.13];
        glazedBody(mesh, leaf, 'rubber', [x - half, x + half], [y - half, y + half]);
        for (const face of facesOf(leaf)) {
            for (let column = 0; column < 3; column++) {
                const x0 = 0.05 + (column * (width - 0.1)) / 3;
                const x1 = 0.05 + ((column + 1) * (width - 0.1)) / 3;
                proud(mesh, 'rubber', face, [x0 + 0.01, x1 - 0.01], [0.3, height - 0.1], 0.03);
                for (const row of [0.5, 0.9, 1.9])
                    proud(
                        mesh,
                        'chrome',
                        face,
                        [(x0 + x1) / 2 - 0.012, (x0 + x1) / 2 + 0.012],
                        [row - 0.012, row + 0.012],
                        0.036,
                    );
            }
            proud(mesh, 'chrome', face, [0.03, width - 0.03], [0, 0.26], 0.008);
            mesh.torus('chrome', [x, y, face.z + face.out * 0.012], 0.16, 0.025, { axis: 'z' });
            handle(leaf, lever)(mesh, 'chrome', face, width - 0.08, 1);
        }
        hinges(mesh, leaf, 'chrome');
    },
    /** Teak with a round window ringed in chrome, a chrome bar pull. */
    porthole: (mesh, leaf) => {
        const [x, y, half] = [leaf.width / 2, 1.5, 0.15];
        glazedBody(mesh, leaf, 'teak', [x - half, x + half], [y - half, y + half]);
        for (const face of facesOf(leaf)) {
            // The ring covers the corners of the square cut behind it.
            mesh.torus('chrome', [x, y, face.z + face.out * 0.012], 0.19, 0.03, { axis: 'z' });
            if (mesh.showsFineParts)
                for (let bolt = 0; bolt < 8; bolt++) {
                    const angle = (bolt / 8) * Math.PI * 2;
                    const at: Vec3 = [
                        x + Math.cos(angle) * 0.19,
                        y + Math.sin(angle) * 0.19,
                        face.z + face.out * 0.042,
                    ];
                    mesh.sphere('metalDark', at, 0.009, 4);
                }
            keyLock(mesh, leaf, 'chrome', face, leaf.width - 0.09, 1.1);
            if (leaf.flush) flushPull(mesh, 'chrome', face, leaf.width - 0.08, 1.02);
            else uprightPull(mesh, 'chrome', face, leaf.width - 0.09, [0.8, 1.25]);
        }
        hinges(mesh, leaf, 'chrome');
    },
    /** Dark oak boards under iron straps and studs, a ring to lift the latch. */
    oak: (mesh, leaf) => {
        const { width, height } = leaf;
        slab(mesh, 'oakDoor', [0, width], [0, height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            boardJoints(mesh, leaf, face, 0.22);
            for (const y of [0.35, height * 0.5, height - 0.4]) {
                proud(mesh, 'wroughtIron', face, [0, width], [y - 0.05, y + 0.05], 0.012);
                for (let x = 0.2; x < width - 0.1; x += 0.28)
                    proud(mesh, 'wroughtIron', face, [x - 0.025, x + 0.025], [y - 0.025, y + 0.025], 0.028);
            }
            handle(leaf, ringPull)(mesh, 'wroughtIron', face, width - 0.1, 1);
        }
        hinges(mesh, leaf, 'wroughtIron');
    },
    /** A door tiled like the walls round it, with a small brass knob. */
    dream: (mesh, leaf) => {
        slab(mesh, 'dreamWall', [0, leaf.width], [0, leaf.height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            handle(leaf, knob)(mesh, 'brass', face, leaf.width - 0.07, 1);
            keyLock(mesh, leaf, 'brass', face, leaf.width - 0.07, 1);
            proud(mesh, 'brass', face, [0.05, leaf.width - 0.05], [0.02, 0.05], 0.004);
        }
        hinges(mesh, leaf, 'chrome');
    },
};

/**
 * A "do not disturb" card in the current frame, hung by its slot from the origin and facing +z: white
 * card, a red band and two dark lines of type on both faces, its foot leaning back against the door.
 */
const drawCard = (mesh: MeshBatcher): void => {
    mesh.box('plasticWhite', [-0.045, -0.23, -0.0015], [0.045, 0, 0.0015]);
    mesh.box('metalDark', [-0.012, -0.045, 0.0015], [0.012, -0.02, 0.002]);
    for (const z of [0.0015, -0.002]) {
        mesh.box('plasticRed', [-0.045, -0.11, z], [0.045, -0.075, z + 0.0005]);
        mesh.box('metalDark', [-0.032, -0.142, z], [0.032, -0.132, z + 0.0005]);
        mesh.box('metalDark', [-0.026, -0.165, z], [0.026, -0.155, z + 0.0005]);
    }
};

/** How far a card's slot hangs out from the face of the door, on the neck of the knob. */
const cardStandoff = 0.035;

/** A card on the knob of `leaf`, on its `face`, turned a little on the knob. */
const doNotDisturb = (mesh: MeshBatcher, leaf: LeafFrame, face: Face, key: string): void => {
    const placement = {
        position: [leaf.width - 0.075, face.z + face.out * cardStandoff] as Vec2,
        turns: face.out > 0 ? (0 as const) : (2 as const),
        pose: { pitch: 0.12, roll: (hashUnit(key, 'sign') - 0.5) * 0.3 },
    };
    mesh.withFrame(placement, () => drawCard(mesh), 1.03);
};

/**
 * A doorway in a wall inside the room: the wall runs along `axis` at `at` metres across, `half` thick
 * each side of that line, and the opening fills `span` along it, `height` tall from the floor. The door
 * swings towards `into` (+1 the higher side), the room it opens into.
 */
export type RoomDoorway = { axis: 'x' | 'z'; at: number; span: Vec2; height: number; half: number; into: 1 | -1 };

/** How a room's door is hung and how it is found: its style, how open, which jamb its hinges are on. */
export type RoomDoorLook = Pick<Door, 'style' | 'initial' | 'sign' | 'sealed' | 'paint'> & {
    hingeAtStart: boolean;
    /** What the stops it shuts against are cut from; painted wood unless said. */
    stops?: MaterialKey;
};

/**
 * A room's door as it was left: shut, ajar or standing open, by the weights in `odds`, hinged on either
 * jamb.
 */
export const leftDoor = (
    random: SeededRandom,
    style: DoorStyle,
    odds: { shut: number; ajar: number; open: number } = { shut: 4.5, ajar: 2.5, open: 3 },
): RoomDoorLook => {
    const state = random.weighted(odds);
    const initial = state === 'shut' ? 0 : state === 'ajar' ? random.range(0.08, 0.3) : random.range(0.6, 1);
    return { style, initial, hingeAtStart: random.chance(0.5) };
};

/**
 * A real door in a doorway of a wall inside the room, as one between chunks: one leaf, hinged at the
 * start of the opening or its end, swinging into the room as far as the room lets it, with stops round
 * the opening behind it. Hung once the room is furnished, so it knows what stands in its way; returns
 * whether it went up, which it does not where it could not open far enough. A `sealed` one never needs to. Hung inside a frame, the
 * frame may lift it, as onto a basement's floor, but not move or turn it.
 */
export const hangRoomDoor = (context: ChunkContext, doorway: RoomDoorway, options: RoomDoorLook): boolean => {
    const { axis, at, height, half, into } = doorway;
    const [start, end] = doorway.span;
    const { style, initial, hingeAtStart, sign, sealed, paint, stops = 'doorFrame' } = options;
    const thickness = thicknesses[style];
    const { recess, latchGap, underGap, overGap, stopWidth } = doorLayout;
    const point = (along: number, across: number): Vec2 => (axis === 'x' ? [along, across] : [across, along]);
    const forward: Vec2 = axis === 'x' ? [1, 0] : [0, 1];
    const normal: Vec2 = axis === 'x' ? [0, into] : [into, 0];
    const face = at + into * half;
    const inset = thickness + 0.006;
    const closed: Vec2 = hingeAtStart ? forward : [-forward[0], -forward[1]];
    const leaf: DoorLeaf = {
        hinge: point(hingeAtStart ? start + inset : end - inset, face - into * recess),
        closed,
        width: end - start - inset - latchGap,
        swing: swingToward(closed, normal),
        maxAngle: 0,
        travel: 0,
    };
    const { x, z } = context.info.coordinates;
    // Inside a frame that only lifts, as a basement's: the door stands on that frame's floor.
    const lift = context.mesh.toChunk([0, 0, 0])[1];
    const storey = lift === 0 ? '' : `:${lift.toFixed(2)}`;
    const door: Door = {
        key: `${x},${z}:room:${axis}:${at.toFixed(2)}:${start.toFixed(2)}${storey}`,
        style,
        motion: 'swing',
        leaves: [leaf],
        height: height - underGap - overGap,
        thickness,
        bottom: lift + underGap,
        center: point((start + end) / 2, at),
        normal,
        halfWidth: (end - start) / 2,
        initial,
        ...(sign ? { sign } : {}),
        ...(sealed ? { sealed } : {}),
        ...(paint ? { paint } : {}),
    };
    if (!sealed) {
        leaf.maxAngle = freeSwing(context, door, leaf);
        if (leaf.maxAngle < doorConfig.narrowestSwing) return false;
    }

    // The stops, from the back of the shut leaf to the far face of the wall, where the wall is deep enough.
    const behind = face - into * (recess + thickness + 0.004);
    const far = at - into * half;
    if ((behind - far) * into > 0.01) {
        const stop = (alongRange: Vec2, heights: Vec2) => {
            const [a, b] = [point(alongRange[0], behind), point(alongRange[1], far)];
            context.mesh.box(stops, [a[0], heights[0], a[1]], [b[0], heights[1], b[1]]);
        };
        stop([start, start + stopWidth * 2], [0, height]);
        stop([end - stopWidth * 2, end], [0, height]);
        stop([start, end], [height - stopWidth, height]);
    }
    context.addDoor(door);
    return true;
};

/**
 * Draws one leaf of `door` in its own frame, its hinge (or pocket edge) at the origin and +x along the
 * leaf, ready to turn about +y or slide along x. Its body lies away from the room that owns it. The parts of it
 * that give to the hand are drawn apart, in `moving`.
 */
export const drawLeaf = (mesh: MeshBatcher, door: Door, leaf: DoorLeaf, moving: MovingParts): void => {
    const far = leaf.swing * door.thickness;
    const frame: LeafFrame = {
        width: leaf.width,
        height: door.height,
        z0: Math.min(0, far),
        z1: Math.max(0, far),
        flush: door.motion !== 'swing',
        paint: door.paint,
        moving,
    };
    leafStyles[door.style](mesh, frame);
    if (door.motion === 'slide') edgePull(mesh, frame, 'metalDark');
    // On the face away from the room the leaf swings into: the corridor side of a guest room's door.
    if (door.sign === 'doNotDisturb' && door.motion === 'swing' && leaf === door.leaves[0])
        doNotDisturb(mesh, frame, leaf.swing > 0 ? { z: frame.z1, out: 1 } : { z: frame.z0, out: -1 }, door.key);
};
