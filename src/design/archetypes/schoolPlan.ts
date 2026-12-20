import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import type { RoomDoorway } from '../../construction/elements/doors';
import { ceilingFixture, type FixtureState } from '../../construction/elements/lighting';
import { buildInteriorWall, edgeOpeningTop, type WallOpening } from '../../construction/walls';
import { rectAround } from '../../shared/rect';
import type { Axis, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import {
    type AxisFrame,
    axisFrame,
    clearOfEdgeDoors,
    fixtureState,
    interiorWallHalfThickness,
    partition,
    preferredAxis,
    turnsToward,
} from './recipes';

/** How wide a school corridor runs between the walls of its classrooms. */
export const corridorWidth = 2.8;

/** One classroom of a school plan: its floor, the side its door is on, and that doorway. */
export type SchoolRoom = {
    rect: Rect;
    /** The side of the room that opens onto the main corridor. */
    doorSide: Side;
    doorway?: RoomDoorway;
    /** Whether a way from the chunk's edge runs through the room, so it has no space for desks. */
    passage: boolean;
};

/**
 * A stretch of corridor wall that a classroom's side makes, with the corridor in front of it: it runs along
 * `axis` at `at` across it, `face` is the way into the corridor (1 towards higher coordinates), and `doors` are
 * the doorways in it.
 */
export type CorridorWall = { axis: Axis; at: number; face: 1 | -1; span: Vec2; doors: Vec2[] };

/** The corridors of a chunk and the classrooms off them. */
export type SchoolPlan = {
    frame: AxisFrame;
    rooms: SchoolRoom[];
    walls: CorridorWall[];
    /** The corridor's span across the frame's axis, and the sides of the chunk a cross corridor reaches. */
    band: Vec2;
    arms: Side[];
    /** The floor of the corridors, to keep clear once their walls are dressed. */
    corridors: Rect[];
};

/** Where the middle of every corridor is: the middle of the chunk, where a door between school chunks opens. */
const middle = (context: ChunkContext): number => context.size / 2;

/**
 * Whether the opening at `side` is one a cross corridor can run to: it lies within the corridor's own width
 * and a little more.
 */
const meetsCorridor = (context: ChunkContext, side: Side, band: Vec2): boolean => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return false;

    return context.info.edges[side].shape.kind === 'open' || (span[0] > band[0] - 0.6 && span[1] < band[1] + 0.6);
};

/** Whether an opening in the chunk's edge walls gives into `room`, so a way runs through it to the corridor. */
export const isPassage = (context: ChunkContext, room: Rect): boolean =>
    sides.some((side) => {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) return false;

        const { size } = context;
        const onEdge = { n: room.z0 <= 0.01, s: room.z1 >= size - 0.01, w: room.x0 <= 0.01, e: room.x1 >= size - 0.01 };
        const [from, to] = side === 'n' || side === 's' ? [room.x0, room.x1] : [room.z0, room.z1];
        return onEdge[side] && span[0] < to && span[1] > from;
    });

/**
 * A corridor down the middle of the chunk with a classroom either side, and a cross corridor to the middle from
 * each side whose opening lies on the corridor's line, so corridors meet corridors in the next chunks. Each
 * room has a door onto the main corridor. Returns the plan, with the corridors still free for dressing.
 */
export const planSchool = (
    context: ChunkContext,
    options: {
        roomLength?: Vec2;
        lights?: { kind: 'troffer' | 'tube'; odds: { flickering: number; dead: number } };
    } = {},
): SchoolPlan => {
    const { size, random } = context;
    const frame = axisFrame(preferredAxis(context));
    const half = corridorWidth / 2;
    const band: Vec2 = [middle(context) - half, middle(context) + half];
    const [low, high] = frame.acrossSides;
    const arms = frame.acrossSides.filter((side) => meetsCorridor(context, side, band));
    const wallHalf = interiorWallHalfThickness;
    const rooms: SchoolRoom[] = [];
    const walls: CorridorWall[] = [];
    const rows = [
        {
            edge: low,
            across: [0, band[0]] as Vec2,
            wallAt: band[0],
            doorSide: high,
            into: -1 as const,
            face: 1 as const,
        },
        {
            edge: high,
            across: [band[1], size] as Vec2,
            wallAt: band[1],
            doorSide: low,
            into: 1 as const,
            face: -1 as const,
        },
    ];
    const above = (side: Side) => Math.max(2.1, edgeOpeningTop(context, side) + 0.2);
    for (const row of rows) {
        const hasArm = arms.includes(row.edge);
        const length = options.roomLength ?? [7, 9];
        let spans: Vec2[];
        if (hasArm)
            spans = [
                [0, band[0]],
                [band[1], size],
            ];
        else {
            const pieces = partition(random, [0, size], length[0], length[1]);
            const cut =
                pieces.length > 1
                    ? clearOfEdgeDoors(context, [row.edge], pieces[0][1], wallHalf, [0, size], 2.2)
                    : null;
            spans =
                cut === null
                    ? [[0, size]]
                    : [
                          [0, cut],
                          [cut, size],
                      ];
        }
        const doors: Vec2[] = spans.map(([start, end]) => {
            const door = random.range(start + 0.7, end - 1.8);
            return [door, door + 1.1];
        });
        // Where a door in an end wall meets this wall, it opens on both sides of it: the wall gives way there.
        const endOpening = (side: Side, edgeOpening: WallOpening): WallOpening[] =>
            clearOfEdgeDoors(context, [side], row.wallAt, wallHalf, [0, size], 0) !== row.wallAt ? [edgeOpening] : [];
        const ends = [
            ...endOpening(frame.startSide, { start: 0, end: 1.3, height: above(frame.startSide) }),
            ...endOpening(frame.endSide, { start: size - 1.3, end: size, height: above(frame.endSide) }),
        ];
        const pieces: Vec2[] = hasArm
            ? [
                  [0, band[0]],
                  [band[1], size],
              ]
            : [[0, size]];
        for (const [from, to] of pieces) {
            const here = doors.filter(([start, end]) => start >= from - 0.01 && end <= to + 0.01);
            const openings: WallOpening[] = [
                ...here.map(([start, end]) => ({ start, end, height: 2.1 })),
                ...ends.filter(({ start }) => start >= from - 0.01 && start <= to),
            ].sort((a, b) => a.start - b.start);
            buildInteriorWall(context, frame.point(from, row.wallAt), frame.point(to, row.wallAt), { openings });
            for (const { start, end } of openings)
                context.placement.reserve(frame.rect([start - 0.15, end + 0.15], [row.wallAt - 1.1, row.wallAt + 1.1]));
            walls.push({
                axis: frame.axis,
                at: row.wallAt,
                face: row.face,
                span: [from, to],
                doors: openings.map(({ start, end }): Vec2 => [start, end]),
            });
        }
        spans.forEach(([start, end], index) => {
            if (!hasArm && end < size - 0.01)
                buildInteriorWall(context, frame.point(end, row.across[0]), frame.point(end, row.across[1]));
            const door = doors[index];
            const doorway: RoomDoorway | undefined = {
                axis: frame.axis,
                at: row.wallAt,
                span: door,
                height: 2.1,
                half: wallHalf,
                into: row.into,
            };
            const rect = frame.rect([start, end], row.across);
            rooms.push({ rect, doorSide: row.doorSide, doorway, passage: isPassage(context, rect) });
        });
    }
    const corridors: Rect[] = [frame.rect([0, size], band)];
    for (const side of arms) {
        const [near, far] = side === low ? [0, band[0]] : [band[1], size];
        corridors.push(frame.rect(band, [near, far]));
        // The wall either side of a cross corridor, from the chunk's edge to the main corridor's wall.
        const across: Vec2 = side === low ? [0, band[0]] : [band[1], size];
        for (const [at, face] of [
            [band[0], 1],
            [band[1], -1],
        ] as const) {
            buildInteriorWall(context, frame.point(at, across[0]), frame.point(at, across[1]));
            walls.push({
                axis: frame.axis === 'x' ? 'z' : 'x',
                at,
                face,
                span: side === low ? [across[0] + 1.2, across[1]] : [across[0], across[1] - 1.2],
                doors: [],
            });
        }
    }
    const { lights } = options;
    if (lights) {
        const addFixture = ceilingFixture(lights.kind);
        const state = (at: Vec2): FixtureState => fixtureState(random, lights.odds, context.blackoutAt(at));
        const along = [2, 6, 10, 14];
        for (const at of along)
            addFixture(context, frame.point(at, middle(context)), frame.axis, state(frame.point(at, middle(context))));
        for (const side of arms) {
            const stretch = side === low ? [2.5, 5.5] : [size - 5.5, size - 2.5];
            for (const across of stretch) {
                const at = frame.point(middle(context), across);
                addFixture(context, at, frame.axis === 'x' ? 'z' : 'x', state(at));
            }
        }
        for (const room of rooms) {
            const centre: Vec2 = [(room.rect.x0 + room.rect.x1) / 2, (room.rect.z0 + room.rect.z1) / 2];
            const lengthways = room.rect.x1 - room.rect.x0 >= room.rect.z1 - room.rect.z0;
            const offset = lengthways ? 1.9 : 1.9;
            for (const sign of [-1, 1]) {
                const at: Vec2 = lengthways
                    ? [centre[0] + sign * offset, centre[1]]
                    : [centre[0], centre[1] + sign * offset];
                addFixture(context, at, lengthways ? 'z' : 'x', state(at));
            }
        }
    }
    return { frame, rooms, walls, band, arms, corridors };
};

/** Keeps the floor of the corridors clear of anything placed after the plan's dressing. */
export const keepCorridorsClear = (context: ChunkContext, plan: SchoolPlan): void => {
    for (const corridor of plan.corridors) context.placement.reserve(corridor);
};

/**
 * Where something of `width` along a corridor wall and `depth` out from it goes at `along` the wall, as a
 * prop's placement and its footprint on the floor: its back on the wall's face and its front to the corridor.
 */
export const onCorridorWall = (
    wall: CorridorWall,
    along: number,
    width: number,
    depth: number,
    origin = depth / 2,
): { position: Vec2; turns: QuarterTurns; footprint: Rect } => {
    const off = wall.at + wall.face * (interiorWallHalfThickness + origin);
    const position: Vec2 = wall.axis === 'x' ? [along, off] : [off, along];
    const centre = wall.at + wall.face * (interiorWallHalfThickness + depth / 2);
    const middle: Vec2 = wall.axis === 'x' ? [along, centre] : [centre, along];
    const turns = turnsToward(wall.axis === 'x' ? [0, wall.face] : [wall.face, 0]);
    const footprint =
        wall.axis === 'x' ? rectAround(middle, width / 2, depth / 2) : rectAround(middle, depth / 2, width / 2);
    return { position, turns, footprint };
};
