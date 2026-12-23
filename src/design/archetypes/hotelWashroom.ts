import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { hangRoomDoor, type RoomDoorway } from '../../construction/elements/doors';
import { addArmchair, addFlushLight, addLampTable } from '../../construction/props/grandProps';
import { addBasin, addBathtub, addToilet } from '../../construction/props/guestProps';
import { addPlant } from '../../construction/props/spaProps';
import { buildInteriorWall } from '../../construction/walls';
import { clamp } from '../../shared/math';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { skinWalls, stayFrame } from './hotelStayKit';
import { type AxisFrame, axisFrameTowards, claimAgainstRoomWall } from './recipes';

const half = 0.07;
const doorHeight = 2.1;
/** The tiled room, in metres: across, and from the wall its front door is in to the one its glass hangs on. */
const [across, deep] = [3.8, 4.6];
/**
 * How far to one side of the glass the front door is, in metres: the glass shows the room as far as the wall it faces
 * (`rendering/MirrorProbe.ts`), and would look on out through a doorway straight across from it.
 */
const doorAside = 1.05;
/** The front door's width, and where the way out begins and ends, in metres in from the front wall. */
const frontDoor = 0.92;
const wayOut: Vec2 = [3.25, 4.15];
/** How far from the front of the chunk the tiled room begins. */
const lobbyDepth = 5.8;

/** The side one comes in by: the first with a way through it, looked for in this order. */
const wayInOf = (context: ChunkContext): Side =>
    (['s', 'n', 'w', 'e'] as const).find((side) => context.info.edges[side].shape.kind !== 'wall') ?? 's';

/** A wall of the washroom with a doorway in it, from one `[along, across]` of `frame` to another, its door swinging out. */
const wallWithDoor = (
    context: ChunkContext,
    frame: AxisFrame,
    [from, to]: [Vec2, Vec2],
    [start, end]: [Vec2, Vec2],
    outward: Vec2,
): (() => void) => {
    const points = [frame.point(...from), frame.point(...to)] as const;
    const jambs = [frame.point(...start), frame.point(...end)];
    const runsAlongX = Math.abs(points[0][0] - points[1][0]) > Math.abs(points[0][1] - points[1][1]);
    const [alongIndex, acrossIndex] = runsAlongX ? [0, 1] : [1, 0];
    const ends = jambs.map((jamb) => jamb[alongIndex]).sort((a, b) => a - b);
    const span: Vec2 = [ends[0], ends[1]];
    buildInteriorWall(context, points[0], points[1], {
        openings: [{ start: span[0], end: span[1], height: doorHeight }],
    });
    const [origin, out] = [frame.point(0, 0), frame.point(...outward)];
    const doorway: RoomDoorway = {
        axis: runsAlongX ? 'x' : 'z',
        at: points[0][acrossIndex],
        span,
        height: doorHeight,
        half,
        into: out[acrossIndex] > origin[acrossIndex] ? 1 : -1,
    };
    return () => {
        hangRoomDoor(context, doorway, { style: 'panel', initial: 0, hingeAtStart: true });
    };
};

/** Somewhere to wait either side of the washroom: an armchair or two, a lamp on a table and a plant along the walls. */
const furnishLobby = (context: ChunkContext, room: Rect, walls: readonly Side[]): void => {
    const { random } = context;
    for (const side of walls) {
        const seat = claimAgainstRoomWall(context, room, side, [0.95, 0.95], 0.48, random.range(-1, 1));
        if (seat) addArmchair(context, seat);
        const table = claimAgainstRoomWall(context, room, side, [0.6, 0.6], 0.32, random.range(-3, 3));
        if (table) addLampTable(context, table);
        const plant = claimAgainstRoomWall(context, room, side, [0.7, 0.7], 0.36, random.range(-5, 5));
        if (plant) addPlant(context, plant);
    }
};

/** Where the washroom stands in its chunk, in metres along and across a frame that ends at the side one comes in by. */
type WashroomPlan = {
    frame: AxisFrame;
    wayIn: Side;
    /** The walls the front door and the glass are in, by how far along they run. */
    front: number;
    back: number;
    /** The walls either side, by how far across they run, and the middle of the front door. */
    left: number;
    right: number;
    door: number;
    /** Which way across the way out lies, and the jambs of its doorway, by how far along they stand. */
    outSide: 1 | -1;
    outJambs: Vec2;
};

const planWashroom = (context: ChunkContext): WashroomPlan => {
    const { size } = context;
    const wayIn = wayInOf(context);
    const [open, shut] = openSpanOf(context.info.edges[wayIn].shape) ?? [0, size];
    // Its door is straight ahead as they come in, where there is room to walk round it either side.
    const outSide = open + shut > size ? -1 : 1;
    const middle = clamp((open + shut) / 2 + outSide * doorAside, 4.2, size - 4.2);
    const front = size - lobbyDepth;
    return {
        frame: axisFrameTowards(wayIn),
        wayIn,
        front,
        back: front - deep - 2 * half,
        left: middle - across / 2 - half,
        right: middle + across / 2 + half,
        door: middle - outSide * doorAside,
        outSide,
        outJambs: [front - half - wayOut[1], front - half - wayOut[0]],
    };
};

/** Puts up the washroom's walls, and shuts the lobby off either side of it. Returns what hangs its two doors. */
const raiseWalls = (context: ChunkContext, plan: WashroomPlan): (() => void)[] => {
    const { size } = context;
    const { frame, front, back, left, right, door, outSide, outJambs } = plan;
    const [outWall, bathWall] = outSide > 0 ? [right, left] : [left, right];
    context.placement.reserve(frame.rect([back - half, front + 1.2], [left - half, right + half]));
    context.placement.reserve(frame.rect([outJambs[0] - 0.2, outJambs[1] + 0.2], [outWall, outWall + outSide * 1.2]));
    buildInteriorWall(context, frame.point(back, left - half), frame.point(back, right + half));
    buildInteriorWall(context, frame.point(back - half, bathWall), frame.point(front + half, bathWall));
    const frontWall: [Vec2, Vec2] = [
        [front, left - half],
        [front, right + half],
    ];
    const frontJambs: [Vec2, Vec2] = [
        [front, door - frontDoor / 2],
        [front, door + frontDoor / 2],
    ];
    const hangFront = wallWithDoor(context, frame, frontWall, frontJambs, [1, 0]);
    const sideWall: [Vec2, Vec2] = [
        [back - half, outWall],
        [front + half, outWall],
    ];
    const sideJambs: [Vec2, Vec2] = [
        [outJambs[0], outWall],
        [outJambs[1], outWall],
    ];
    const hangOut = wallWithDoor(context, frame, sideWall, sideJambs, [0, outSide]);
    // From side to side, so the way on is through the washroom, but for a side with a way of its own.
    const [lowSide, highSide] = frame.acrossSides;
    if (context.info.edges[lowSide].shape.kind === 'wall')
        buildInteriorWall(context, frame.point(front, 0), frame.point(front, left));
    if (context.info.edges[highSide].shape.kind === 'wall')
        buildInteriorWall(context, frame.point(front, right), frame.point(front, size));
    return [hangFront, hangOut];
};

/** The washroom itself: black marble, a bath, a toilet, a basin under a wide glass, and where someone may stand in it. */
const fitWashroom = (context: ChunkContext, plan: WashroomPlan): void => {
    const { frame, wayIn, front, back, left, right, door, outSide } = plan;
    const clear = frame.rect([back + half, front - half], [left + half, right - half]);
    // `u` runs from the wall the bath is on to the one with the way out, `v` from the front door to the glass.
    const room = stayFrame(clear, wayIn, outSide < 0);
    const [from, to] = [room.point(across, wayOut[0]), room.point(across, wayOut[1])];
    const index = room.side('end') === 'n' || room.side('end') === 's' ? 0 : 1;
    context.mesh.level('spaFloor', clear, 0.006);
    skinWalls(context, clear, 'marbleBlack', 2.2, [
        { side: wayIn, span: [door - frontDoor / 2, door + frontDoor / 2] },
        { side: room.side('end'), span: [Math.min(from[index], to[index]), Math.max(from[index], to[index])] },
    ]);
    addBathtub(context, { position: room.point(0, 3.3), turns: room.turns(1, 0) }, 1.6, true);
    addToilet(context, { position: room.point(across, 1.6), turns: room.turns(-1, 0) });
    const glass = { width: 1.7, from: 1.12, to: 2.05 };
    addBasin(context, { position: room.point(across / 2, deep), turns: room.turns(0, -1) }, glass);
    addFlushLight(context, room.point(across / 2, 2.1), 6);
    // Beside the door they came in by, pale against the marble, where their own likeness would be.
    context.setInGlass({
        stands: room.point(across / 2 + 0.1, 0.6),
        glass: room.point(across / 2, deep),
        height: (glass.from + glass.to) / 2,
        halfWidth: glass.width / 2,
    });
};

/** The hotel lobby either side of the washroom, lit and furnished along its walls. */
const fitLobbies = (context: ChunkContext, plan: WashroomPlan): void => {
    const { size } = context;
    const { frame, wayIn, front, back, left, right, outSide } = plan;
    for (const at of [size * 0.25, size * 0.75]) {
        addFlushLight(context, frame.point(size - lobbyDepth / 2, at), 8);
        addFlushLight(context, frame.point(back / 2, at), 8);
    }
    // Beside the washroom, the far lobby reaches on to the wall that shuts the near one off.
    const beside: Vec2 = outSide > 0 ? [right + half, size] : [0, left - half];
    addFlushLight(context, frame.point((back + front) / 2, (beside[0] + beside[1]) / 2), 8);
    furnishLobby(context, frame.rect([front + half, size], [0, size]), frame.acrossSides);
    const farSide = frame.acrossSides[outSide > 0 ? 1 : 0];
    furnishLobby(context, frame.rect([0, front - half], beside), [frame.startSide, farSide, wayIn]);
};

/**
 * A washroom one has to walk through: a hotel lobby closed off by a wall, one door in it, and behind the door a
 * small room in black marble with a bath, a toilet and a wide glass over the basin, facing whoever comes in. The
 * way on is a second door beside the glass. Someone may stand in that glass who is not in the room
 * (`world/InTheGlass.ts`).
 */
const hotelWashroom: Archetype = {
    zone: 'hotel',
    label: 'Washroom',
    weight: 0,
    takesStairs: false,
    build: (context) => {
        const plan = planWashroom(context);
        const doors = raiseWalls(context, plan);
        fitWashroom(context, plan);
        fitLobbies(context, plan);
        // Hung last, once the lobby is furnished, so each leaf knows how far it can swing.
        for (const hang of doors) hang();
    },
};

export const hotelWashroomArchetypes = { hotelWashroom } satisfies Record<string, Archetype>;
