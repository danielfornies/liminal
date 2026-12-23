import { worldConfig } from '../../design/worldConfig';
import type { SeededRandom } from '../../shared/random';
import { expandRect } from '../../shared/rect';
import type { Axis, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import {
    type Carver,
    type CoreKind,
    carveRing,
    carveSpine,
    carveWarren,
    connectArea,
    connectEntrance,
    entrancesOf,
    joinCorridors,
    type PlanLayout,
} from './corridors';
import { type CellRect, cellSize, cellsToRect, PlanGrid, planCell, planCells, spaces } from './grid';
import {
    contactLength,
    type DraftRoom,
    doorOnRun,
    longestContact,
    type PlanDoor,
    type RoomRules,
    subdivideBlock,
} from './rooms';

/** How a building type plans a floor: its corridors, its rooms and their doors. */
export type PlanStyle = RoomRules & {
    layouts: Partial<Record<PlanLayout, number>>;
    /** Corridor width, in metres. */
    corridorWidth: Vec2;
    /** What fills the middle of a ring. */
    core?: Partial<Record<CoreKind, number>>;
};

export type PlanRoom = {
    id: number;
    cells: CellRect;
    /** Between the middles of its walls. */
    rect: Rect;
    /** The clear floor inside its walls. */
    interior: Rect;
    front?: Side;
    inner: boolean;
    locked: boolean;
    doors: PlanDoor[];
};

export type FloorPlan = {
    grid: PlanGrid;
    layout: PlanLayout;
    rooms: PlanRoom[];
    doors: PlanDoor[];
    /** The straight pieces the corridors were laid out as, in metres. Halls are not among them. */
    corridors: { rect: Rect; axis: Axis }[];
    /** The open halls the plan was laid out round, in metres, as {@link PlanOptions.halls} gave them. */
    halls: Rect[];
    /** Recesses off the corridors, too narrow for a room. */
    alcoves: Rect[];
    core?: { rect: Rect; kind: CoreKind };
    /** Open sides of the chunk the plan walls off itself, but for the mouth it comes in through (cells along). */
    closedSides: Partial<Record<Side, Vec2>>;
    corridorWidth: number;
};

export type PlanOptions = {
    /** Come in through the chunk's openings. True unless the plan is on another floor, as a basement is. */
    entrances?: boolean;
    /** Areas that must stay corridor and join the rest, such as the foot of a stair, besides the stairwells. */
    anchors?: Rect[];
    /**
     * Open floor laid down before any corridor, as a hall is: rooms are cut from what is left round it and
     * open onto it as onto a corridor. Unlike a corridor it is not kept clear, so a pool or benches may
     * stand in it, away from its doors.
     */
    halls?: Rect[];
};

/** Half the thickness of the walls a plan puts up between its spaces. */
export const planWallHalf = 0.07;

const toCells = (rect: Rect): CellRect => ({
    i0: Math.max(0, Math.floor(rect.x0 / planCell)),
    j0: Math.max(0, Math.floor(rect.z0 / planCell)),
    i1: Math.min(planCells, Math.ceil(rect.x1 / planCell)),
    j1: Math.min(planCells, Math.ceil(rect.z1 / planCell)),
});

/**
 * Settles what the corridors left: blocks big enough for rooms are returned; slivers beside a corridor
 * open onto it as alcoves, and the rest are walled up.
 */
const settleLeftovers = (grid: PlanGrid): { blocks: CellRect[]; alcoves: CellRect[] } => {
    const blocks: CellRect[] = [];
    const alcoves: CellRect[] = [];
    for (let guard = 0; guard < 400; guard++) {
        const rect = grid.largestFree(3);
        if (!rect) break;

        const [wide, deep] = cellSize(rect);
        if (Math.min(wide, deep) >= 3) {
            blocks.push(rect);
            grid.fill(rect, spaces.sealed);
            continue;
        }
        const long: Side[] = wide >= deep ? ['n', 's'] : ['w', 'e'];
        const touching = Math.max(...long.map((side) => contactLength(grid, rect, side)));
        const alcove = touching * 2 >= Math.max(wide, deep) && wide * deep >= 2 && Math.max(wide, deep) <= 6;
        grid.fill(rect, alcove ? spaces.corridor : spaces.sealed);
        if (alcove) alcoves.push(rect);
    }
    return { blocks, alcoves };
};

/** Spaces bordering `room` that pass `test`. */
const neighboursOf = (grid: PlanGrid, room: DraftRoom, test: (space: number) => boolean): number[] => {
    const found = new Set<number>();
    const { i0, j0, i1, j1 } = room.cells;
    for (let i = i0; i < i1; i++) for (const j of [j0 - 1, j1]) found.add(grid.at(i, j));
    for (let j = j0; j < j1; j++) for (const i of [i0 - 1, i1]) found.add(grid.at(i, j));
    return [...found].filter(test);
};

/** A door between `room` and the neighbouring space `other` on their longest shared run, if one fits. */
const doorBetween = (
    grid: PlanGrid,
    random: SeededRandom,
    rules: RoomRules,
    room: DraftRoom,
    other: number,
    centred = false,
): PlanDoor | undefined => {
    const contact = longestContact(grid, room, (space) => space === other, room.front);
    return contact && doorOnRun(random, rules, room, contact.side, contact.run, other, centred);
};

/** Records a door on the plan and on each room it serves. */
const hang = (doors: PlanDoor[], door: PlanDoor | undefined, ...owners: DraftRoom[]): boolean => {
    if (!door) return false;
    doors.push(door);
    for (const owner of owners) owner.doors.push(door);
    return true;
};

/**
 * Gives every room a way in: from a corridor where it touches one, otherwise through a neighbour already
 * entered. Returns the rooms reached.
 */
const reachRooms = (
    grid: PlanGrid,
    random: SeededRandom,
    rules: RoomRules,
    rooms: DraftRoom[],
    doors: PlanDoor[],
): Set<number> => {
    const byId = new Map(rooms.map((room) => [room.id, room]));
    const reached = new Set<number>();
    for (const room of rooms) {
        if (room.inner) continue;
        if (hang(doors, doorBetween(grid, random, rules, room, spaces.corridor), room)) reached.add(room.id);
    }
    const enterThroughNeighbour = (room: DraftRoom) => {
        for (const other of neighboursOf(grid, room, (space) => reached.has(space))) {
            const via = byId.get(other) as DraftRoom;
            if (!hang(doors, doorBetween(grid, random, rules, room, other, rules.alignConnecting), room, via)) continue;
            room.via = other;
            room.inner = true;
            reached.add(room.id);
            return true;
        }
        return false;
    };
    for (let progress = true; progress; ) {
        progress = false;
        for (const room of rooms) if (!reached.has(room.id) && enterThroughNeighbour(room)) progress = true;
    }
    return reached;
};

/** Joins some neighbouring open rooms with a door, never into a locked room or back along the way in. */
const connectRooms = (
    grid: PlanGrid,
    random: SeededRandom,
    rules: RoomRules,
    open: DraftRoom[],
    doors: PlanDoor[],
): void => {
    const byId = new Map(open.map((room) => [room.id, room]));
    for (const room of open) {
        if (room.locked) continue;
        for (const other of neighboursOf(grid, room, (space) => space > room.id)) {
            const neighbour = byId.get(other);
            if (!neighbour || neighbour.locked || neighbour.via === room.id || room.via === other) continue;
            if (!random.chance(rules.connecting)) continue;
            hang(doors, doorBetween(grid, random, rules, room, other, rules.alignConnecting), room, neighbour);
        }
    }
};

/**
 * Walls up some of the rooms nobody passes through, on the odds `solid`, and takes away their doors. `rooms` come
 * as they were reached, so going back through them meets a room behind another before the one in front.
 */
const wallUpRooms = (
    grid: PlanGrid,
    random: SeededRandom,
    solid: number,
    rooms: DraftRoom[],
    doors: PlanDoor[],
): DraftRoom[] => {
    const kept = new Set(rooms);
    for (const room of rooms.toReversed()) {
        if ([...kept].some((other) => other.via === room.id) || !random.chance(solid)) continue;

        kept.delete(room);
        grid.fill(room.cells, spaces.sealed);
        const elsewhere = (door: PlanDoor) => !door.spaces.includes(room.id);
        doors.splice(0, doors.length, ...doors.filter(elsewhere));
        for (const other of kept) other.doors = other.doors.filter(elsewhere);
    }
    return rooms.filter((room) => kept.has(room));
};

/**
 * Hangs the plan's doors. Rooms nobody can reach are walled up, and some others with them. Then some rooms are locked, and some
 * neighbours get a door between them.
 */
const hangDoors = (grid: PlanGrid, random: SeededRandom, rules: RoomRules, rooms: DraftRoom[]): PlanDoor[] => {
    const doors: PlanDoor[] = [];
    const reached = reachRooms(grid, random, rules, rooms, doors);
    for (const room of rooms) if (!reached.has(room.id)) grid.fill(room.cells, spaces.sealed);
    const byId = new Map(rooms.map((room) => [room.id, room]));
    const inOrder = [...reached].flatMap((id) => byId.get(id) ?? []);
    const open = rules.solid
        ? wallUpRooms(grid, random, rules.solid, inOrder, doors)
        : rooms.filter((room) => reached.has(room.id));
    const passedThrough = new Set(open.map((room) => room.via));
    for (const room of open) room.locked = !passedThrough.has(room.id) && random.chance(rules.locked);
    connectRooms(grid, random, rules, open, doors);
    rooms.splice(0, rooms.length, ...open);
    return doors;
};

/** The clear floor of a room: inside its walls, which are the chunk's own along the border. */
const interiorOf = (cells: CellRect, edgeInset: number): Rect => {
    const rect = cellsToRect(cells);
    const inset = (index: number, limit: number) => (index === 0 || index === limit ? edgeInset : planWallHalf);
    return {
        x0: rect.x0 + inset(cells.i0, -1),
        z0: rect.z0 + inset(cells.j0, -1),
        x1: rect.x1 - inset(cells.i1, planCells),
        z1: rect.z1 - inset(cells.j1, planCells),
    };
};

/**
 * The core of a ring, set aside before anything else is laid out, unless it holds rooms: as it must where
 * an anchor would cut into it, such as the foot of a stair.
 */
const layRing = (carver: Carver, style: PlanStyle, anchors: readonly CellRect[]): FloorPlan['core'] => {
    const cells = carveRing(carver);
    const drawn = carver.random.weighted(style.core ?? { rooms: 1 });
    const cut = anchors.some((a) => a.i0 < cells.i1 && cells.i0 < a.i1 && a.j0 < cells.j1 && cells.j0 < a.j1);
    const kind = cut ? 'rooms' : drawn;
    if (kind !== 'rooms') carver.grid.fill(cells, kind === 'sealed' ? spaces.sealed : spaces.lightwell);
    return { rect: cellsToRect(cells), kind };
};

/**
 * On the chunk's own floor, the stairs to its raised openings stand in corridor, never cut off by a room:
 * returns the stairwells that must join the rest. A margin round each keeps the plan's walls clear of the
 * stair, never flush with a landing's end. A stair solid to the floor, margin and all, is no way through.
 */
const layStairs = (context: ChunkContext, grid: PlanGrid, options: PlanOptions): CellRect[] => {
    if (options.entrances === false) return [];

    const margins = context.stairwells.map((rect) => toCells(expandRect(rect, 0.25)));
    const solid = context.stairwells.map((rect) => context.solidStairs.includes(rect));
    for (const [index, margin] of margins.entries()) if (solid[index]) grid.fill(margin, spaces.stair);
    return margins.filter((_, index) => !solid[index]);
};

/**
 * Lays out a floor on the plan grid: a corridor network reaching every opening (and every anchor), rooms
 * cut from the blocks between the corridors, and the doors between them. Nothing is built yet; see
 * `buildFloorPlan`.
 */
export const layFloorPlan = (context: ChunkContext, style: PlanStyle, options: PlanOptions = {}): FloorPlan => {
    const { random } = context;
    const grid = new PlanGrid();
    const width = Math.max(3, Math.round(random.range(style.corridorWidth[0], style.corridorWidth[1]) / planCell));
    const carver: Carver = { grid, pieces: [], width, random };
    const entrances = options.entrances === false ? [] : entrancesOf(context, random, width);
    const layout = random.weighted(style.layouts);
    const anchors = [...(options.anchors ?? []).map(toCells), ...layStairs(context, grid, options)];
    const halls = (options.halls ?? []).map(toCells);
    for (const hall of halls) grid.fill(hall, spaces.corridor);
    let core: FloorPlan['core'];
    if (layout === 'spine') carveSpine(carver, entrances);
    else if (layout === 'warren') carveWarren(carver);
    else if (layout === 'ring') core = layRing(carver, style, anchors);
    // A ring's sealed core may have covered part of a hall: the hall wins.
    for (const hall of halls) grid.fill(hall, spaces.corridor);
    for (const anchor of anchors) connectArea(carver, anchor);
    for (const entrance of entrances) connectEntrance(carver, entrance);
    joinCorridors(carver);

    const { blocks, alcoves } = settleLeftovers(grid);
    const drafts: DraftRoom[] = blocks
        .flatMap((block) => subdivideBlock(grid, block, random, style))
        .map((draft, index) => ({ ...draft, id: index + 1, doors: [], locked: false }));
    for (const room of drafts) grid.fill(room.cells, room.id);
    const doors = hangDoors(grid, random, style, drafts);
    const closedSides: FloorPlan['closedSides'] = {};
    for (const entrance of entrances) {
        if (context.info.edges[entrance.side].shape.kind === 'open') closedSides[entrance.side] = entrance.mouth;
    }
    for (const side of sides) {
        if (options.entrances !== false && context.info.edges[side].shape.kind === 'open') closedSides[side] ??= [0, 0];
    }
    return {
        grid,
        layout,
        rooms: drafts.map((room) => ({
            ...room,
            rect: cellsToRect(room.cells),
            interior: interiorOf(room.cells, worldConfig.wallHalfThickness + 0.02),
        })),
        doors,
        corridors: carver.pieces.map((piece) => ({ rect: cellsToRect(piece.cells), axis: piece.axis })),
        halls: halls.map(cellsToRect),
        alcoves: alcoves.map(cellsToRect),
        core,
        closedSides,
        corridorWidth: width * planCell,
    };
};
