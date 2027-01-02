import type { ChunkContext } from '../../construction/ChunkContext';
import {
    borderPoint,
    edgeLength,
    openSpanOf,
    otherAxis,
    wallFaceNormal,
    wallFacePoint,
} from '../../construction/edgeFrame';
import type { RoomDoorway } from '../../construction/elements/doors';
import { ceilingFixture, type FixtureState } from '../../construction/elements/lighting';
import { offsetPath } from '../../construction/elements/organic';
import { addColumn, type ColumnOptions } from '../../construction/elements/structure';
import type { PlacementOptions } from '../../construction/Placement';
import { addPalm } from '../../construction/props/desertProps';
import { buildInteriorWall, edgeOpeningTop, type WallOpening } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween, headingTo, onAxis, polar } from '../../shared/geometry';
import { lerp, middleOfSpan } from '../../shared/math';
import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCenter, rectOf, rectsOverlap } from '../../shared/rect';
import type { Axis, PropPlacement, PropPose, QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides, type ZoneId } from '../../types/world';
import { edgeKey } from '../../world/chunkKeys';
import { moodOf, tintedTraits } from '../moods';
import { worldConfig } from '../worldConfig';

/**
 * Coordinates along and across an axis, so one layout serves both orientations.
 * `startSide` and `endSide` are the chunk sides the axis runs from and to.
 */
export type AxisFrame = {
    axis: Axis;
    point: (along: number, across: number) => Vec2;
    rect: (alongRange: Vec2, acrossRange: Vec2) => Rect;
    startSide: Side;
    endSide: Side;
    acrossSides: [Side, Side];
    /** Turns that face a prop's front along the axis, towards its end (`1`) or its start (`-1`). */
    facingAlong: (sign: 1 | -1) => QuarterTurns;
    /** Turns that face a prop's front across the axis, towards higher (`1`) or lower (`-1`) coordinates. */
    facingAcross: (sign: 1 | -1) => QuarterTurns;
};

export const axisFrame = (axis: Axis): AxisFrame => {
    const point = (along: number, across: number): Vec2 => onAxis(axis, along, across);
    return {
        axis,
        point,
        rect: ([a0, a1], [c0, c1]) => {
            const [x0, z0] = point(a0, c0);
            const [x1, z1] = point(a1, c1);
            return rectOf(x0, z0, x1, z1);
        },
        startSide: axis === 'x' ? 'w' : 'n',
        endSide: axis === 'x' ? 'e' : 's',
        acrossSides: axis === 'x' ? ['n', 's'] : ['w', 'e'],
        facingAlong: (sign) => turnsToward(point(sign, 0)),
        facingAcross: (sign) => turnsToward(point(0, sign)),
    };
};

/**
 * Draws one thing over and over, each exactly like the first: whatever a prop makes up as it goes, its colour or the
 * board it has lost, it makes up the same every time. Things that stand in ranks by the dozen are drawn no finer than
 * at detail `most`.
 */
export const twinsIn = (context: ChunkContext, most?: number): ((draw: () => void) => void) => {
    const seed = context.random.integer(1, 2 ** 30);
    const twin = (draw: () => void) => context.withRandom(new SeededRandom(seed), draw);
    return most === undefined ? twin : (draw) => context.mesh.withoutRefinement(() => twin(draw), most);
};

/** The frame along the axis that ends at `side`: its `along` grows towards that side. */
export const axisFrameTowards = (side: Side): AxisFrame => {
    const frame = axisFrame(side === 'e' || side === 'w' ? 'x' : 'z');
    if (side === frame.endSide) return frame;

    const size = worldConfig.chunkSize;
    return {
        ...frame,
        point: (along, across) => frame.point(size - along, across),
        rect: ([a0, a1], across) => frame.rect([size - a1, size - a0], across),
        startSide: frame.endSide,
        endSide: frame.startSide,
        facingAlong: (sign) => frame.facingAlong(sign === 1 ? -1 : 1),
    };
};

/**
 * The frame that runs towards a way into one of `zones`, the widest such way first, for a room that turns into the
 * place next door along its length. Where none of them lies beside it, it runs down the preferred axis, either way.
 */
export const frameTowards = (context: ChunkContext, zones: readonly ZoneId[]): AxisFrame => {
    const { edges } = context.info;
    const [beside] = sides
        .filter((side) => edges[side].shape.kind !== 'wall' && zones.includes(edges[side].neighbor.zone))
        .sort((a, b) => openness(context, b) - openness(context, a));
    if (beside) return axisFrameTowards(beside);

    const { startSide, endSide } = axisFrame(preferredAxis(context));
    return axisFrameTowards(context.random.chance(0.5) ? startSide : endSide);
};

/** How far along `frame` a point of the chunk lies, in metres. */
export const alongIn = (frame: AxisFrame, [x, z]: Vec2): number => {
    const [from, to] = [frame.point(0, 0), frame.point(1, 0)];
    return (x - from[0]) * (to[0] - from[0]) + (z - from[1]) * (to[1] - from[1]);
};

/** The floor kept dry off the ends of a pool where a stair stands, along its sides there, and beside a wall. */
const poolWalk = { ends: 0.9, sides: 0.3, wall: 1.7 };

/** Where a long pool lies: `along` its frame, its middle at `across`. */
type PoolSite = { frame: AxisFrame; along: Vec2; across: number; rect: Rect };

/** The longest stretch of `along`, across `banks`, clear of every stair and the floor at its foot. */
const alongClearOfStairs = (context: ChunkContext, frame: AxisFrame, along: Vec2, banks: Vec2): Vec2 => {
    const reach = frame.rect([0, context.size], [banks[0] - poolWalk.sides, banks[1] + poolWalk.sides]);
    let clear = [along];
    for (const stair of context.stairwells.filter((each) => rectsOverlap(each, reach))) {
        const ends = [alongIn(frame, [stair.x0, stair.z0]), alongIn(frame, [stair.x1, stair.z1])];
        const [from, to] = [Math.min(...ends) - poolWalk.ends, Math.max(...ends) + poolWalk.ends];
        clear = clear
            .flatMap(([start, end]): Vec2[] => [
                [start, Math.min(end, from)],
                [Math.max(start, to), end],
            ])
            .filter(([start, end]) => end > start);
    }
    return clear.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0] ?? [along[0], along[0]];
};

/**
 * Where a pool `length` by `width` goes so nobody steps off a stair into the water: down the middle of the room
 * along `preferred`, or `shift` metres off it, unless a stair stands there. Then it turns along the other axis,
 * moves over towards a wall where it `slides`, or stops short of the stair, whichever leaves it longest.
 */
export const poolSite = (
    context: ChunkContext,
    preferred: Axis,
    [length, width]: Vec2,
    { slides = true, shift: asked = 0 }: { slides?: boolean; shift?: number } = {},
): PoolSite => {
    const middle = context.size / 2;
    const furthest = slides ? Math.max(0, middle - width / 2 - poolWalk.wall) : 0;
    const shifts = [asked];
    for (let shift = 0.5; shift <= furthest; shift += 0.5) shifts.push(shift, -shift);
    const sites = [preferred, otherAxis(preferred)].flatMap((axis) =>
        shifts.map((shift) => {
            const frame = axisFrame(axis);
            const across = middle + shift;
            const banks: Vec2 = [across - width / 2, across + width / 2];
            const along = alongClearOfStairs(context, frame, [middle - length / 2, middle + length / 2], banks);
            // Out of the middle, or turned from the way the room runs, only for a pool that much longer.
            const worth = along[1] - along[0] - Math.abs(shift - asked) * 0.4 - (axis === preferred ? 0 : 1);
            return { frame, along, across, rect: frame.rect(along, banks), worth };
        }),
    );
    return sites.reduce((best, site) => (site.worth > best.worth ? site : best));
};

/** The way `along` grows in a frame, as an angle on the floor plane. */
export const alongHeading = (frame: AxisFrame): number => {
    const [a, b] = [frame.point(0, 0), frame.point(1, 0)];
    return headingTo(a, b);
};

const openness = (context: ChunkContext, side: Side) =>
    ({ open: 3, wide: 2, door: 1, wall: 0 })[context.edgeKind(side)];

/** The axis whose two ends open up more, so long rooms run towards the neighbours they connect to. */
export const preferredAxis = (context: ChunkContext): Axis => {
    const alongX = openness(context, 'w') + openness(context, 'e');
    const alongZ = openness(context, 'n') + openness(context, 's');
    if (alongX === alongZ) return context.random.chance(0.5) ? 'x' : 'z';
    return alongX > alongZ ? 'x' : 'z';
};

export const solidSides = (context: ChunkContext): Side[] => sides.filter((side) => context.edgeKind(side) === 'wall');

/** Centres of a regular grid across the chunk, `spacing` apart and half a spacing in from the border. */
export const gridCenters = (size: number, spacing: number): number[] =>
    Array.from({ length: Math.floor(size / spacing) }, (_, index) => spacing / 2 + index * spacing);

export const columnGrid = (
    context: ChunkContext,
    options: ColumnOptions & { spacing: number; avoid?: Rect[]; clearance?: number },
): void => {
    const centers = gridCenters(context.size, options.spacing);
    const avoid = (options.avoid ?? []).map((rect) => expandRect(rect, options.clearance ?? 0.9));
    for (const x of centers) {
        for (const z of centers) {
            const footprint = rectAround([x, z], 0.5);
            if (!avoid.some((rect) => rectsOverlap(rect, footprint))) addColumn(context, [x, z], options);
        }
    }
};

/**
 * Whether a fixture is lit, flickering or dead. In a `blackout`, from 0 to 1, where the power is failing
 * across a whole wing, most fixtures are dead and the rest flicker.
 */
export const fixtureState = (
    random: SeededRandom,
    odds: { flickering: number; dead: number },
    blackout = 0,
): FixtureState => {
    const dead = odds.dead + (1 - odds.dead) * blackout * 0.92;
    const flickering = Math.min(1 - dead, odds.flickering * (1 + blackout * 3));
    const roll = random.next();
    if (roll < dead) return 'dead';
    return roll < dead + flickering ? 'flickering' : 'lit';
};

export type CeilingLightOptions = {
    kind: 'troffer' | 'tube';
    spacing: number;
    axis: Axis;
    odds: { flickering: number; dead: number };
};

/**
 * A regular grid of ceiling fixtures, some flickering or dead, and most left off where daylight already
 * lights the room (see {@link ChunkContext.lampsOffAt}): put the daylight in first.
 */
export const ceilingLightGrid = (context: ChunkContext, options: CeilingLightOptions, region?: Rect): void => {
    const add = ceilingFixture(options.kind);
    for (const x of gridCenters(context.size, options.spacing)) {
        for (const z of gridCenters(context.size, options.spacing)) {
            const inside = !region || (x > region.x0 && x < region.x1 && z > region.z0 && z < region.z1);
            if (!inside) continue;
            const state = fixtureState(context.random, options.odds, context.blackoutAt([x, z]));
            add(context, [x, z], options.axis, context.lampsOffAt([x, z]) ? 'dead' : state);
        }
    }
};

/** Splits `[from, to]` into pieces between `minimum` and `maximum` long. */
export const partition = (random: SeededRandom, [from, to]: Vec2, minimum: number, maximum: number): Vec2[] => {
    const pieces: Vec2[] = [];
    let cursor = from;
    while (to - cursor > maximum) {
        const length = random.range(minimum, Math.min(maximum, to - cursor - minimum));
        pieces.push([cursor, cursor + length]);
        cursor += length;
    }
    pieces.push([cursor, to]);
    return pieces;
};

/** Half the thickness of the walls {@link cellularPlan} puts up between rooms. */
export const interiorWallHalfThickness = 0.07;

/**
 * Where a wall `half` thick meeting the edge walls at `sides` square on, `along` them, may stand clear of
 * their doors and the casings round them: `along` itself, or else the nearer place just past the door
 * that leaves `room` metres either way within `bounds`; null where there is none.
 */
export const clearOfEdgeDoors = (
    context: ChunkContext,
    sides: readonly Side[],
    along: number,
    half: number,
    bounds: Vec2,
    room: number,
): number | null => {
    const doors = sides.flatMap((side): Vec2[] => {
        const { shape } = context.info.edges[side];
        const span = shape.kind === 'door' ? openSpanOf(shape) : null;
        return span ? [[span[0] - half - 0.2, span[1] + half + 0.2]] : [];
    });
    const inDoor = (at: number) => doors.some(([a, b]) => at > a && at < b);
    if (!inDoor(along)) return along;
    const places = doors.flatMap(([a, b]) => [a, b]).filter((at) => !inDoor(at));
    const fitting = places.filter((at) => at - bounds[0] >= room && bounds[1] - at >= room);
    fitting.sort((a, b) => Math.abs(a - along) - Math.abs(b - along));
    return fitting[0] ?? null;
};

/** The edge wall a wall from `end` towards `other` leaves square, and where along it; null inside the chunk. */
const edgeLeft = (size: number, [x, z]: Vec2, [ox, oz]: Vec2): [Side, number] | null => {
    if (x <= 1e-6 && ox > x) return ['w', z];
    if (x >= size - 1e-6 && ox < x) return ['e', z];
    if (z <= 1e-6 && oz > z) return ['n', x];
    if (z >= size - 1e-6 && oz < z) return ['s', x];
    return null;
};

/** Whether a wall `half` thick from `from` to `to` runs square into a door in an edge wall at either end. */
export const meetsEdgeDoor = (context: ChunkContext, from: Vec2, to: Vec2, half: number): boolean =>
    [edgeLeft(context.size, from, to), edgeLeft(context.size, to, from)].some(
        (met) => met !== null && clearOfEdgeDoors(context, [met[0]], met[1], half, [0, context.size], 0) !== met[1],
    );

/** `pieces` of a row of rooms, their walls moved clear of the doors in the edge wall at `side`, or left out. */
const clearRoomsOfEdgeDoors = (context: ChunkContext, pieces: Vec2[], side: Side, room: number): Vec2[] => {
    const finish = pieces[pieces.length - 1][1];
    const rooms: Vec2[] = [];
    let start = pieces[0][0];
    for (const [, end] of pieces.slice(0, -1)) {
        const wall = clearOfEdgeDoors(context, [side], end, interiorWallHalfThickness, [start, finish], room);
        if (wall === null) continue;
        rooms.push([start, wall]);
        start = wall;
    }
    rooms.push([start, finish]);
    return rooms;
};

/**
 * A room of a corridor plan, the side its door opens onto the corridor, and that doorway in the wall
 * between them, unless the room is entered another way.
 */
export type CellularRoom = { rect: Rect; doorSide: Side; doorway?: RoomDoorway };

export type CellularOptions = {
    corridorWidth: number;
    roomLength: Vec2;
    /**
     * How far the corridor's middle lies from the nearer long wall, on a side drawn at random: a shallow row of
     * rooms one side, a deep one the other. Down the middle of the chunk, by default.
     */
    corridorAt?: number;
    /** Which way the corridor runs: the way more openings lie, by default. */
    axis?: Axis;
    /** How far from its room's start along the corridor a door may begin, from and to; anywhere, by default. */
    doorBand?: Vec2;
    /** Ceiling fixtures down the corridor and one per room; left out, the archetype lights its own. */
    lights?: Omit<CeilingLightOptions, 'axis' | 'spacing'>;
};

/** The rooms of a corridor plan, the frame it runs along and the corridor's span across it. */
export type CellularPlan = { rooms: CellularRoom[]; frame: AxisFrame; corridor: Vec2 };

/** A corridor down the middle with a row of rooms either side, each with a door onto it. */
export const cellularPlan = (context: ChunkContext, options: CellularOptions): CellularPlan => {
    const frame = axisFrame(options.axis ?? preferredAxis(context));
    const { size, random } = context;
    const half = options.corridorWidth / 2;
    const middle =
        options.corridorAt === undefined || random.chance(0.5) ? options.corridorAt : size - options.corridorAt;
    const corridorMiddle = middle ?? size / 2;
    const corridor: Vec2 = [corridorMiddle - half, corridorMiddle + half];
    const rows: { across: Vec2; wallAt: number; doorSide: Side; edge: Side; into: 1 | -1 }[] = [
        {
            across: [0, corridor[0]],
            wallAt: corridor[0],
            doorSide: frame.acrossSides[1],
            edge: frame.acrossSides[0],
            into: -1,
        },
        {
            across: [corridor[1], size],
            wallAt: corridor[1],
            doorSide: frame.acrossSides[0],
            edge: frame.acrossSides[1],
            into: 1,
        },
    ];
    const rooms: CellularRoom[] = [];
    for (const row of rows) {
        // The walls between rooms run out to the edge wall: never into one of its doors.
        const pieces = partition(random, [0, size], options.roomLength[0], options.roomLength[1]);
        const spans = clearRoomsOfEdgeDoors(context, pieces, row.edge, 2.2);
        const doors = spans.map(([start, end]) => {
            const [first, last] = options.doorBand ?? [0.5, Number.POSITIVE_INFINITY];
            const door = random.range(start + first, Math.min(end - 1.5, start + last));
            return { start: door, end: door + 1, height: 2.1 };
        });
        // Where a door in an end wall meets this wall, it opens on both sides of it: the wall gives way there.
        const above = (side: Side) => Math.max(2.1, edgeOpeningTop(context, side) + 0.2);
        const ends = [
            { side: frame.startSide, opening: { start: 0, end: 1.3, height: above(frame.startSide) } },
            { side: frame.endSide, opening: { start: size - 1.3, end: size, height: above(frame.endSide) } },
        ]
            .filter(
                ({ side }) =>
                    clearOfEdgeDoors(context, [side], row.wallAt, interiorWallHalfThickness, [0, size], 0) !==
                    row.wallAt,
            )
            .map(({ opening }) => opening);
        const apart = (a: WallOpening, b: WallOpening) => a.end + 0.3 < b.start || b.end + 0.3 < a.start;
        const openings = [...doors.filter((door) => ends.every((end) => apart(door, end))), ...ends].sort(
            (a, b) => a.start - b.start,
        );
        buildInteriorWall(context, frame.point(0, row.wallAt), frame.point(size, row.wallAt), { openings });
        // Keep the floor either side of each door clear, so nothing put against a wall can shut a room off.
        for (const { start, end } of openings)
            context.placement.reserve(frame.rect([start - 0.15, end + 0.15], [row.wallAt - 1.1, row.wallAt + 1.1]));
        spans.forEach(([start, end], index) => {
            if (end < size - 0.01)
                buildInteriorWall(context, frame.point(end, row.across[0]), frame.point(end, row.across[1]));
            const door = doors[index];
            const doorway: RoomDoorway | undefined = openings.includes(door)
                ? {
                      axis: frame.axis,
                      at: row.wallAt,
                      span: [door.start, door.end],
                      height: door.height,
                      half: interiorWallHalfThickness,
                      into: row.into,
                  }
                : undefined;
            rooms.push({ rect: frame.rect([start, end], row.across), doorSide: row.doorSide, doorway });
        });
    }
    const { lights } = options;
    if (lights) {
        const addFixture = ceilingFixture(lights.kind);
        const corridorLights = gridCenters(size, 4).map((along) => frame.point(along, corridorMiddle));
        for (const center of [...corridorLights, ...rooms.map((room) => rectCenter(room.rect))]) {
            addFixture(context, center, frame.axis, fixtureState(random, lights.odds, context.blackoutAt(center)));
        }
    }
    context.placement.reserve(frame.rect([0, size], corridor));
    return { rooms, frame, corridor };
};

/** Quarter turns that point a prop's front (+z) towards `direction`. */
export const turnsToward = ([dx, dz]: Vec2): QuarterTurns => {
    if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? 1 : 3;
    return dz >= 0 ? 0 : 2;
};

/** The direction a prop's front (+z) points in after `turns` quarter turns, the inverse of {@link turnsToward}. */
export const forwardOf = (turns: QuarterTurns): Vec2 =>
    [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
    ][turns] as Vec2;

/** A spot `depth` metres off the wall of `room` at `side`, shifted `offset` along it, facing into the room. */
export const againstRoomWall = (room: Rect, side: Side, depth: number, offset = 0): PropPlacement => {
    const [x, z] = rectCenter(room);
    const [nx, , nz] = wallFaceNormal(side);
    const positions: Record<Side, Vec2> = {
        n: [x + offset, room.z0 + depth],
        s: [x + offset, room.z1 - depth],
        w: [room.x0 + depth, z + offset],
        e: [room.x1 - depth, z + offset],
    };
    return { position: positions[side], turns: turnsToward([nx, nz]) };
};

export const randomTurns = (random: SeededRandom): QuarterTurns => random.pick([0, 1, 2, 3] as const);

/**
 * A pose a little off true, as things set down by hand stand: turned up to `yaw` radians either way and, with
 * `tilt`, leaning up to that much forwards or sideways. Nothing is tipped when `tilt` is 0.
 */
export const askew = (random: SeededRandom, yaw = 0.12, tilt = 0): PropPose => {
    const pose: PropPose = { yaw: random.range(-yaw, yaw) };
    if (tilt > 0) {
        pose.pitch = random.range(-tilt, tilt);
        pose.roll = random.range(-tilt, tilt);
    }
    return pose;
};

/**
 * `placement` knocked a little out of true: turned up to `yaw` more either way on top of its own pose, and
 * moved up to `shift` metres in any direction. Keep both small where its footprint was claimed square.
 */
export const nudged = (random: SeededRandom, placement: PropPlacement, yaw = 0.1, shift = 0): PropPlacement => {
    const angle = random.range(0, Math.PI * 2);
    const distance = shift > 0 ? random.range(0, shift) : 0;
    return {
        ...placement,
        position: polar(placement.position, angle, distance),
        pose: { ...placement.pose, yaw: (placement.pose?.yaw ?? 0) + random.range(-yaw, yaw) },
    };
};

/** `placement` turned to face the other way, as a chair set facing the wall it was claimed against. */
export const turnedAround = (placement: PropPlacement): PropPlacement => ({
    ...placement,
    turns: ((placement.turns + 2) % 4) as QuarterTurns,
});
/** A placement facing any way at all: random quarter turns and a free turn between them. */
export const anyWay = (random: SeededRandom, position: Vec2, elevation?: number): PropPlacement => ({
    position,
    turns: randomTurns(random),
    pose: { yaw: random.range(-Math.PI / 4, Math.PI / 4) },
    ...(elevation === undefined ? {} : { elevation }),
});

/** The floor a prop `size` (width along its x, depth along its z) covers once placed and turned. */
export const footprintOf = ({ position, turns }: PropPlacement, [width, depth]: Vec2): Rect =>
    turns % 2 ? rectAround(position, depth / 2, width / 2) : rectAround(position, width / 2, depth / 2);

/**
 * Like {@link againstRoomWall}, `depth` measured from the wall's face rather than its middle, but claims the prop's footprint first and returns nothing when the floor
 * is taken, such as by a doorway. A prop whose origin stands nearer the wall than half its depth is taken to start at the wall. The offset shrinks so the prop stays inside the room.
 */
export const claimAgainstRoomWall = (
    context: ChunkContext,
    room: Rect,
    side: Side,
    size: Vec2,
    depth = size[1] / 2,
    offset = 0,
    avoid: readonly Rect[] = [],
): PropPlacement | null => {
    const wallLength = edgeLength(room, side);
    const reach = Math.max(0, wallLength / 2 - size[0] / 2 - 0.1);
    const atBorder = {
        n: room.z0 <= 0.01,
        s: room.z1 >= context.size - 0.01,
        w: room.x0 <= 0.01,
        e: room.x1 >= context.size - 0.01,
    }[side];
    const wallFace = atBorder ? worldConfig.wallHalfThickness : interiorWallHalfThickness;
    const along = Math.max(-reach, Math.min(reach, offset));
    const placement = againstRoomWall(room, side, depth + wallFace, along);
    // A prop drawn from its back, as a shower stall or a changing cabin is, still reaches its whole depth into
    // the room: the footprint is centred on the origin but never runs back behind the wall's face.
    const footprint = footprintOf(againstRoomWall(room, side, Math.max(depth, size[1] / 2) + wallFace, along), size);
    // A room too shallow for it would push it through the far wall into the next.
    const inside = expandRect(room, -interiorWallHalfThickness + 0.01);
    const fits =
        footprint.x0 >= inside.x0 &&
        footprint.x1 <= inside.x1 &&
        footprint.z0 >= inside.z0 &&
        footprint.z1 <= inside.z1;
    if (!fits || avoid.some((rect) => rectsOverlap(rect, footprint))) return null;
    return context.placement.claim(footprint, { borderMargin: 0.05 }) ? placement : null;
};

/**
 * Props spaced along the inner face of a wall, facing into the room, each placed only where its `footprint`
 * (width along the wall, depth into the room) is free. `originDepth` is how far the prop's origin stands off
 * the wall: the middle of its depth unless its origin is elsewhere, such as at a locker's front. `inset` is
 * how far a block built out from the wall stands in front of it.
 */
export const alongWall = (
    context: ChunkContext,
    side: Side,
    spacing: number,
    footprint: Vec2,
    place: (position: Vec2, turns: ReturnType<typeof turnsToward>) => void,
    originDepth = footprint[1] / 2,
    inset = 0,
): void => {
    const [nx, , nz] = wallFaceNormal(side);
    const turns = turnsToward([nx, nz]);
    for (let along = 1.2 + spacing / 2; along < context.size - 1.2; along += spacing) {
        const [cx, , cz] = wallFacePoint(side, along, 0, inset + footprint[1] / 2);
        const [halfX, halfZ] = nx ? [footprint[1] / 2, footprint[0] / 2] : [footprint[0] / 2, footprint[1] / 2];
        if (!context.placement.claim(rectAround([cx, cz], halfX, halfZ), { borderMargin: 0.1 })) continue;

        const [x, , z] = wallFacePoint(side, along, 0, inset + originDepth);
        place([x, z], turns);
    }
};

/** Whether the edge wall at `side` is solid at `along`, at least `margin` metres clear of its opening. */
export const isSolidAt = (context: ChunkContext, side: Side, along: number, margin = 0.5): boolean => {
    const span = openSpanOf(context.info.edges[side].shape);
    return !span || along < span[0] - margin || along > span[1] + margin;
};

/** Turns a point a number of quarter turns about the middle of the chunk. */
export const quarterTurns =
    (size: number, turns: number) =>
    (point: Vec2): Vec2 => {
        const middle = size / 2;
        let [x, z] = [point[0] - middle, point[1] - middle];
        for (let turn = 0; turn < turns; turn++) [x, z] = [-z, x];
        return [middle + x, middle + z];
    };

/** How many quarter turns carry the east side of the chunk round to `side`. */
export const turnsToSide = (side: Side): number => ({ e: 0, s: 1, w: 2, n: 3 })[side];

/** How much floor a free spot keeps clear round it and from the walls, in metres, and how hard it looks. */
export type FreeSpotOptions = {
    clearance?: number;
    margin?: number;
    attempts?: number;
    /** Stand under an opening in the ceiling too, as something on the floor may. */
    underOpenings?: true;
};

/**
 * A free spot for something `half` wide each way, at least `margin` in from the chunk's border, with
 * `clearance` all round clear of structure, furniture and doorways: a walk round it stays open. Reserves
 * that much and returns the spot's middle, or nothing when none turns up.
 */
export const claimFreeSpot = (
    context: ChunkContext,
    random: SeededRandom,
    half: Vec2,
    options: FreeSpotOptions = {},
): Vec2 | undefined => {
    const { size } = context;
    const clearance = options.clearance ?? 0.9;
    const margin = (options.margin ?? 1.2) + clearance;
    if (half[0] * 2 + margin * 2 > size || half[1] * 2 + margin * 2 > size) return undefined;

    for (let attempt = 0; attempt < (options.attempts ?? 30); attempt++) {
        const position: Vec2 = [
            random.range(margin + half[0], size - margin - half[0]),
            random.range(margin + half[1], size - margin - half[1]),
        ];
        const around = expandRect(rectAround(position, half[0], half[1]), clearance);
        const clear = options.underOpenings ? context.isUnoccupied(around) : context.isClear(around);
        if (!clear || !context.placement.isFree(around)) continue;

        context.placement.reserve(around);
        return position;
    }
    return undefined;
};

/**
 * Claims `rect` for what the room is named for, even where a way through crosses it, and keeps a walk `round` wide free
 * all about it for the way to go round by. Claims nothing where something built stands in that walk.
 */
export const claimAcrossWays = (
    context: ChunkContext,
    rect: Rect,
    { round = 0.9, ...options }: PlacementOptions & { round?: number } = {},
): boolean => {
    const walk = expandRect(rect, round);
    if (!context.isUnoccupied(walk) || !context.placement.claim(rect, { ...options, ignoreWays: true })) return false;

    context.placement.reserve(walk);
    return true;
};

/**
 * Claims a square of floor `half` wide each way for the one thing a room is about, in the middle of the room or as near
 * it as the room's stairs leave a walk of `round` all about it. Returns where, or `undefined` where there is no such place.
 */
export const claimNearMiddle = (context: ChunkContext, half: number, round?: number): Vec2 | undefined => {
    const middle = context.size / 2;
    const steps = Array.from({ length: 9 }, (_, index) => index - 4);
    return steps
        .flatMap((x) => steps.map((z): Vec2 => [x, z]))
        .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
        .map(([x, z]): Vec2 => [middle + x, middle + z])
        .find((spot) => claimAcrossWays(context, rectAround(spot, half), { round }));
};

/**
 * Tells things apart on a floor the room's own claims know nothing of, such as a crypt below it or the bed of a pool:
 * takes a spot, unless it overlaps one taken before or one of `taken`.
 */
export const spotsApart = (taken: Rect[] = []): ((spot: Rect) => boolean) => {
    const all = [...taken];
    return (spot) => {
        if (all.some((rect) => rectsOverlap(rect, spot))) return false;

        all.push(spot);
        return true;
    };
};

/** A trail: points from where it enters the chunk to where it ends, about `step` metres apart. */
export type Trail = { side: Side; points: Vec2[] };

/**
 * Where along an open side a way crosses it, the same from the chunks either side of it, so ways laid by
 * both meet at the border and run on as one.
 */
export const crossingOf = (context: Pick<ChunkContext, 'info'>, side: Side): number =>
    crossingAlong(context.info.worldSeed, edgeKey(context.info.coordinates, side));

/** Where along the open edge `key` a way crosses it. */
export const crossingAlong = (worldSeed: number, key: string): number =>
    3 + hashUnit(hash(worldSeed, 'crossing', key), 1) * 10;

/**
 * The stretch of an open side a street between walls crosses it by, the same from the chunks either side of it,
 * so streets that fill the rest of the edge with building still meet.
 */
export const mouthAcross = (context: ChunkContext, side: Side): Vec2 => {
    const seed = hash(context.info.worldSeed, 'sweepMouth', edgeKey(context.info.coordinates, side));
    const middle = 4.5 + hashUnit(seed, 1) * 7;
    const half = 1.8 + hashUnit(seed, 2) * 1.4;
    return [middle - half, middle + half];
};

/** A point no more than `wander` metres from the middle of the room, either way. */
export const nearMiddle = ({ random, size }: ChunkContext, wander: number): Vec2 => [
    size / 2 + random.range(-wander, wander),
    size / 2 + random.range(-wander, wander),
];

/** How often a lamp in the service passages fails. */
export const serviceLightOdds = { flickering: 0.14, dead: 0.14 };

/** A point in the chunk at least `inset` from its edges. */
export const anywhere = ({ random, size }: ChunkContext, inset: number): Vec2 => [
    random.range(inset, size - inset),
    random.range(inset, size - inset),
];

/** Every point along the trails. */
export const pointsOf = (trails: readonly Trail[]): Vec2[] => trails.flatMap((trail) => trail.points);

/**
 * Trails `half` either side of their middle, from every way into the chunk to where they meet within `wander` metres of
 * its middle, with `clear` metres round that kept free.
 */
export const waysMeeting = (
    context: ChunkContext,
    { wander, half, clear }: { wander: number; half: number; clear: number },
): { hub: Vec2; trails: Trail[] } => {
    const hub = nearMiddle(context, wander);
    const trails = layTrails(context, hub, half);
    context.placement.reserve(rectAround(hub, clear));
    return { hub, trails };
};

/**
 * A trail winding in a smooth curve from every opening of the chunk to `hub`, `halfWidth` either side of it kept clear of
 * anything placed later, so trees, stalls or rubble never cut one opening off from another. A trail enters
 * a doorway at its middle and an open side anywhere along it, or starts where the stair cut up to it does.
 * `joined` trails cross an open side where the next chunk's do (see {@link crossingOf}), or wherever along it `joined`
 * says. Where the room has two hubs, on two banks of a stream say, `hub` says which a side's trail makes for.
 */
export const layTrails = (
    context: ChunkContext,
    hub: Vec2 | ((entry: Vec2) => Vec2),
    halfWidth: number,
    step = 0.4,
    joined: boolean | ((side: Side) => number) = false,
): Trail[] => {
    const { random, size } = context;
    return sides.flatMap((side) => {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) return [];

        const along =
            context.edgeKind(side) === 'open'
                ? joined
                    ? joined === true
                        ? crossingOf(context, side)
                        : joined(side)
                    : random.range(Math.max(span[0], 3), Math.min(span[1], size - 3))
                : middleOfSpan(span);
        const [nx, , nz] = wallFaceNormal(side);
        const foot = context.stairFeet[side];
        const entry: Vec2 = foot ?? borderPoint(size, side, along);
        const goal = typeof hub === 'function' ? hub(entry) : hub;
        const inside: Vec2 = foot
            ? [lerp(foot[0], goal[0], 0.2), lerp(foot[1], goal[1], 0.2)]
            : [entry[0] + nx * 2.4, entry[1] + nz * 2.4];
        const wander = random.range(-3, 3);
        const middle: Vec2 = [(inside[0] + goal[0]) / 2 + nz * wander, (inside[1] + goal[1]) / 2 + nx * wander];
        const points: Vec2[] = [];
        // A smooth curve through the corners, so the trail swings rather than turning on a point.
        const corners = [entry, inside, middle, goal];
        for (let leg = 0; leg < corners.length - 1; leg++) {
            const [before, from, to, after] = [-1, 0, 1, 2].map(
                (offset) => corners[Math.min(corners.length - 1, Math.max(0, leg + offset))],
            );
            const steps = Math.max(1, Math.ceil(distanceBetween(from, to) / step));
            for (let index = 0; index < steps; index++) {
                const t = index / steps;
                const along = (axis: 0 | 1) =>
                    0.5 *
                    (2 * from[axis] +
                        (to[axis] - before[axis]) * t +
                        (2 * before[axis] - 5 * from[axis] + 4 * to[axis] - after[axis]) * t * t +
                        (3 * from[axis] - before[axis] - 3 * to[axis] + after[axis]) * t * t * t);
                points.push([along(0), along(1)]);
            }
        }
        points.push(goal);
        for (const point of points) context.placement.reserveWay(rectAround(point, halfWidth));
        return [{ side, points }];
    });
};

/** A path of `material` along `points`, `half` metres either side of them, lying on the open ground. */
export const layEarth = (context: ChunkContext, material: MaterialKey, points: readonly Vec2[], half: number): void => {
    const lifted = ([x, z]: Vec2): Vec3 => [x, context.groundHeight([x, z]) + 0.06, z];
    // In four strips, so that the ground never comes up through the middle of one.
    const lines = [1, 0.5, 0, -0.5, -1].map((share) => offsetPath([...points], half * share).map(lifted));
    for (const [strip, line] of lines.slice(1).entries()) context.mesh.strip(material, lines[strip], line, [0, 1, 0]);
};

/** The share of a room's trees that stand bare, dead or dying back, as its mood has it (`blight`). */
export const blightOf = (context: ChunkContext): number =>
    tintedTraits(moodOf(context.info.record), context.info.record.tint).blight;

/**
 * Whether the tree at `position` has died back to bare limbs, as often as the room's mood lets its trees
 * die. Seeded by where it stands, so the room's own random stream is left alone.
 */
export const standsBare = (context: ChunkContext, position: Vec2): boolean => {
    const { coordinates, worldSeed } = context.info;
    const [x, , z] = context.mesh.toChunk([position[0], 0, position[1]]);
    const roll = hashUnit(
        hash(worldSeed, coordinates.x, coordinates.z, 'bare'),
        Math.round(x * 100),
        Math.round(z * 100),
    );
    return roll < blightOf(context);
};

/** A palm in a terracotta tub at `at`, where the floor there is free. */
export const palmInTub = (context: ChunkContext, at: Vec2): void => {
    const { mesh, random } = context;
    if (!context.placement.claim(rectAround(at, 0.8))) return;

    mesh.cylinder('terracotta', at, 0.55, [0, 0.7], { topRadius: 0.72, segments: 10 });
    context.addCircleCollider(at, 0.7);
    addPalm(context, { position: at, turns: randomTurns(random), elevation: 0.65 }, random.range(3.5, 5.5));
};

/** The whole chunk as a room, for props that stand against its walls. */
export const wholeRoom = ({ size }: ChunkContext): Rect => rectOf(0, 0, size, size);

/** A prop `size` (width, depth) standing against the chunk's wall at `side`, its origin `depth` off the wall. */
export const hugWall = (
    context: ChunkContext,
    side: Side,
    size: Vec2,
    depth: number,
    offset = 0,
): PropPlacement | null => claimAgainstRoomWall(context, wholeRoom(context), side, size, depth, offset);

/** A point `offset` metres to one side of a trail at `index`, off its line. */
export const besideTrail = (trail: Trail, index: number, offset: number): Vec2 | undefined => {
    const [a, b] = [trail.points[index], trail.points[Math.min(index + 1, trail.points.length - 1)]];
    const length = distanceBetween(a, b);
    if (length < 1e-6) return undefined;

    return [a[0] - ((b[1] - a[1]) / length) * offset, a[1] + ((b[0] - a[0]) / length) * offset];
};

/** Whether nothing hangs from or opens in the ceiling over `rect`, and no gallery runs beneath it. */
export const isCeilingClear = (context: ChunkContext, rect: Rect): boolean =>
    context.liningCrown === undefined &&
    !context.ceilingHoles.some((hole) => rectsOverlap(hole, rect)) &&
    !context.raisedFloors.some((floor) => floor.height > 0.3 && rectsOverlap(floor, rect));
