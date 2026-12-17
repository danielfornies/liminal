import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal } from '../../construction/edgeFrame';
import { ceilingFixture, type FixtureState } from '../../construction/elements/lighting';
import { addColumn, addSkylight, type ColumnOptions } from '../../construction/elements/structure';
import { buildInteriorWall } from '../../construction/walls';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCenter, rectOf, rectsOverlap } from '../../shared/rect';
import type { Axis, PropPlacement, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';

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
    const point = (along: number, across: number): Vec2 => (axis === 'x' ? [along, across] : [across, along]);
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

const openness = (context: ChunkContext, side: Side) =>
    ({ open: 3, wide: 2, door: 1, wall: 0 })[context.info.edges[side].shape.kind];

/** The axis whose two ends open up more, so long rooms run towards the neighbours they connect to. */
export const preferredAxis = (context: ChunkContext): Axis => {
    const alongX = openness(context, 'w') + openness(context, 'e');
    const alongZ = openness(context, 'n') + openness(context, 's');
    if (alongX === alongZ) return context.random.chance(0.5) ? 'x' : 'z';
    return alongX > alongZ ? 'x' : 'z';
};

export const solidSides = (context: ChunkContext): Side[] =>
    sides.filter((side) => context.info.edges[side].shape.kind === 'wall');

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

/** Square skylights on a grid, skipping cells that would cut through anything in `avoid`. */
export const skylightGrid = (context: ChunkContext, spacing: number, halfSize: number, avoid: Rect[] = []): void => {
    for (const x of gridCenters(context.size, spacing)) {
        for (const z of gridCenters(context.size, spacing)) {
            const rect = rectAround([x, z], halfSize);
            if (!avoid.some((other) => rectsOverlap(other, rect))) addSkylight(context, rect);
        }
    }
};

export const fixtureState = (random: SeededRandom, odds: { flickering: number; dead: number }): FixtureState => {
    const roll = random.next();
    if (roll < odds.dead) return 'dead';
    return roll < odds.dead + odds.flickering ? 'flickering' : 'lit';
};

export type CeilingLightOptions = {
    kind: 'troffer' | 'tube';
    spacing: number;
    axis: Axis;
    odds: { flickering: number; dead: number };
};

/** A regular grid of ceiling fixtures, some flickering or dead. */
export const ceilingLightGrid = (context: ChunkContext, options: CeilingLightOptions, region?: Rect): void => {
    const add = ceilingFixture(options.kind);
    for (const x of gridCenters(context.size, options.spacing)) {
        for (const z of gridCenters(context.size, options.spacing)) {
            const inside = !region || (x > region.x0 && x < region.x1 && z > region.z0 && z < region.z1);
            if (inside) add(context, [x, z], options.axis, fixtureState(context.random, options.odds));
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

/** A room of a corridor plan, and the side its door opens onto the corridor. */
export type CellularRoom = { rect: Rect; doorSide: Side };

export type CellularOptions = {
    corridorWidth: number;
    roomLength: Vec2;
    lights: Omit<CeilingLightOptions, 'axis' | 'spacing'>;
};

/** A corridor down the middle with a row of rooms either side, each with a door onto it. */
export const cellularPlan = (context: ChunkContext, options: CellularOptions): CellularRoom[] => {
    const frame = axisFrame(preferredAxis(context));
    const { size, random } = context;
    const half = options.corridorWidth / 2;
    const corridor: Vec2 = [size / 2 - half, size / 2 + half];
    const rows: { across: Vec2; wallAt: number; doorSide: Side }[] = [
        { across: [0, corridor[0]], wallAt: corridor[0], doorSide: frame.acrossSides[1] },
        { across: [corridor[1], size], wallAt: corridor[1], doorSide: frame.acrossSides[0] },
    ];
    const rooms: CellularRoom[] = [];
    for (const row of rows) {
        const spans = partition(random, [0, size], options.roomLength[0], options.roomLength[1]);
        const openings = spans.map(([start, end]) => {
            const door = random.range(start + 0.5, end - 1.5);
            return { start: door, end: door + 1, height: 2.1 };
        });
        buildInteriorWall(context, frame.point(0, row.wallAt), frame.point(size, row.wallAt), { openings });
        for (const [start, end] of spans) {
            if (end < size - 0.01)
                buildInteriorWall(context, frame.point(end, row.across[0]), frame.point(end, row.across[1]));
            rooms.push({ rect: frame.rect([start, end], row.across), doorSide: row.doorSide });
        }
    }
    const addFixture = ceilingFixture(options.lights.kind);
    const corridorLights = gridCenters(size, 4).map((along) => frame.point(along, size / 2));
    for (const center of [...corridorLights, ...rooms.map((room) => rectCenter(room.rect))]) {
        addFixture(context, center, frame.axis, fixtureState(random, options.lights.odds));
    }
    context.placement.reserve(frame.rect([0, size], corridor));
    return rooms;
};

/** Quarter turns that point a prop's front (+z) towards `direction`. */
export const turnsToward = ([dx, dz]: Vec2): QuarterTurns => {
    if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? 1 : 3;
    return dz >= 0 ? 0 : 2;
};

/** Camera yaw that looks towards `direction`; yaw 0 looks down -z. */
export const yawToward = ([dx, dz]: Vec2): number => Math.atan2(-dx, -dz);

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
