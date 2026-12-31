import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeLength } from '../../construction/edgeFrame';
import { addGlow, behaviorOf, type FixtureState } from '../../construction/elements/lighting';
import { addPaintedDoor } from '../../construction/elements/paintedDoors';
import { addSkylight } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    corridorLightPoints,
    type FloorPlan,
    openRooms,
    type PlanRoom,
    planCell,
    planCells,
    planWallHalf,
    roomCentre,
    spaces,
} from '../../construction/floorPlan';
import { addPlant } from '../../construction/props/spaProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import { expandRect, rectAround, rectCenter, rectsOverlap } from '../../shared/rect';
import type { Axis, PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { type AxisFrame, axisFrame, claimAgainstRoomWall, fixtureState, preferredAxis } from './recipes';

/** Recipes for rooms laid out on a floor plan: lighting it within a budget, and dressing its walls. */

/** The sides of a room its doors are in. */
export const doorSidesOf = (room: PlanRoom): Side[] =>
    room.doors.map((door) => {
        if (door.axis === 'x') return Math.abs(door.at - room.rect.z0) < 1e-6 ? 'n' : 's';
        return Math.abs(door.at - room.rect.x0) < 1e-6 ? 'w' : 'e';
    });

/** The wall facing the room's main door: where a desk or a bed goes. */
export const backWallOf = (room: PlanRoom): Side => {
    const [first] = doorSidesOf(room);
    return oppositeSide[first ?? room.front ?? 'n'];
};

/** The floor in front of each of a room's doors, to keep clear. */
export const doorApproaches = (room: PlanRoom): Rect[] =>
    room.doors.map((door) => {
        const [a, b] = [door.span[0] - 0.15, door.span[1] + 0.15];
        return door.axis === 'x'
            ? { x0: a, x1: b, z0: door.at - 1.1, z1: door.at + 1.1 }
            : { x0: door.at - 1.1, x1: door.at + 1.1, z0: a, z1: b };
    });

export type PlanLighting = {
    /** Metres between corridor fixtures. */
    spacing: number;
    odds: { flickering: number; dead: number };
    /** The most lights the plan may give; dead fixtures do not count. */
    budget: number;
    corridor: (point: Vec2, axis: Axis, state: FixtureState) => void;
    /** Hangs the corridors' fixtures from the soffit that `lowerCorridors` lowered. */
    soffit?: boolean;
    /**
     * How far a corridor fixture runs either way along its corridor, so that it keeps clear of the walls at the
     * corridor's ends: 0 for a fixture hanging at a point.
     */
    reach: number;
    room?: (room: PlanRoom, state: FixtureState) => void;
    /** Odds that a room has a fixture at all. */
    roomOdds?: number;
};

/**
 * Lights the corridors, then the rooms, until the budget runs out. Each fixture is lit, flickering or
 * dead as the power holds out where it hangs. Returns how many lights it gave.
 */
export const lightPlan = (context: ChunkContext, plan: FloorPlan, lighting: PlanLighting): number => {
    const { random } = context;
    let used = 0;
    const state = (point: Vec2): FixtureState => {
        const chosen = fixtureState(random, lighting.odds, context.blackoutAt(point));
        return used >= lighting.budget || context.lampsOffAt(point) ? 'dead' : chosen;
    };
    for (const { point, axis } of corridorLightPoints(plan, lighting.spacing, lighting.reach)) {
        const chosen = state(point);
        if (lighting.soffit) context.underSoffit(corridorSoffit, () => lighting.corridor(point, axis, chosen));
        else lighting.corridor(point, axis, chosen);
        if (chosen !== 'dead') used++;
    }
    if (!lighting.room) return used;
    for (const room of random.shuffle(openRooms(plan))) {
        if (!random.chance(lighting.roomOdds ?? 0.85)) continue;
        const chosen = state(roomCentre(room));
        lighting.room(room, chosen);
        if (chosen !== 'dead') used++;
    }
    return used;
};

/** A wall of the plan, standing on a grid line, and which of its faces looks out. */
export type PlanWallFace = { axis: Axis; at: number; facing: 1 | -1 };

/** A framed panel on a face of a plan wall: a mirror, a lift door, a notice board. */
export const addFacePanel = (
    context: ChunkContext,
    wall: PlanWallFace,
    [start, end]: Vec2,
    [bottom, top]: Vec2,
    material: MaterialKey,
    frame?: MaterialKey,
): void => {
    const { point, normal } = faceFrame(wall);
    context.mesh.quad(
        material,
        [point(start, bottom), point(end, bottom), point(end, top), point(start, top)],
        normal,
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );
    if (frame) addPanelFrame(context, wall, [start, end], [bottom, top], frame);
};

/** Places on a face of a plan wall, `along` it, up it and `out` from it, and the way it looks. */
const faceFrame = (wall: PlanWallFace) => {
    const face = wall.at + wall.facing * (planWallHalf + 0.006);
    const point = (along: number, height: number, out = 0): Vec3 =>
        wall.axis === 'x' ? [along, height, face + wall.facing * out] : [face + wall.facing * out, height, along];
    const normal: Vec3 = wall.axis === 'x' ? [0, 0, wall.facing] : [wall.facing, 0, 0];
    return { point, normal };
};

/** The frame round a panel on a face of a plan wall. */
const addPanelFrame = (
    context: ChunkContext,
    wall: PlanWallFace,
    [start, end]: Vec2,
    [bottom, top]: Vec2,
    frame: MaterialKey,
): void => {
    const { point } = faceFrame(wall);
    const trim = 0.06;
    const piece = (along: Vec2, heights: Vec2) =>
        context.mesh.box(frame, point(along[0], heights[0], -0.006), point(along[1], heights[1], 0.04));
    piece([start - trim, start], [bottom - trim, top + trim]);
    piece([end, end + trim], [bottom - trim, top + trim]);
    piece([start, end], [top, top + trim]);
    // A hair above the foot, so a panel standing on the floor never lays its sill's top in the floor.
    piece([start, end], [bottom - trim, bottom + 0.002]);
};

/** The faces a ring's core shows to the corridor round it. */
const coreFaces = (core: Rect): { wall: PlanWallFace; span: Vec2 }[] => [
    { wall: { axis: 'x', at: core.z0, facing: -1 }, span: [core.x0, core.x1] },
    { wall: { axis: 'x', at: core.z1, facing: 1 }, span: [core.x0, core.x1] },
    { wall: { axis: 'z', at: core.x0, facing: -1 }, span: [core.z0, core.z1] },
    { wall: { axis: 'z', at: core.x1, facing: 1 }, span: [core.z0, core.z1] },
];

/** The doors of a lift on a face of a core, `centre` along it: called for, they shudder in their track and stay shut. */
const addLiftDoors = (context: ChunkContext, wall: PlanWallFace, centre: number, material: MaterialKey): void => {
    const { point, normal } = faceFrame(wall);
    const span: Vec2 = [centre - 0.55, centre + 0.55];
    const heights: Vec2 = [0, 2.15];
    const doorway = { from: point(span[0], 0), to: point(span[1], 0), height: heights[1], out: normal };
    addPaintedDoor(context, doorway, { style: 'metal', manner: 'lift', motion: 'slide' }, () => {
        addFacePanel(context, wall, span, heights, material);
        // The joint where the two leaves meet.
        context.mesh.withoutHolding(() =>
            context.mesh.box('metalDark', point(centre - 0.006, 0.01), point(centre + 0.006, heights[1], 0.004)),
        );
    });
    addPanelFrame(context, wall, span, heights, 'metalDark');
};

/**
 * Dresses a ring's core: a sealed core gets lift doors that never open, a court of light its skylight,
 * gravel and a tree nobody can reach. Returns how many lights it gave.
 */
export const dressCore = (context: ChunkContext, plan: FloorPlan, door: MaterialKey = 'chrome'): number => {
    const { core } = plan;
    if (!core || core.kind === 'rooms') return 0;
    if (core.kind === 'sealed') {
        for (const { wall, span } of coreFaces(core.rect)) {
            const middle = middleOfSpan(span);
            const pairs = span[1] - span[0] > 4.4 ? [middle - 1.2, middle + 1.2] : [middle];
            for (const centre of pairs) {
                addLiftDoors(context, wall, centre, door);
                addFacePanel(context, wall, [centre + 0.75, centre + 0.85], [1.05, 1.25], 'signalAmber', 'metalDark');
            }
        }
        return 0;
    }
    const court = expandRect(core.rect, -0.04);
    context.mesh.level('gravel', court, 0.01);
    addSkylight(context, court, { shaftHeight: 3, mullionSpacing: 1.6 });
    addPlant(context, { position: rectCenter(court), turns: 0 }, 2.8);
    const [wide, deep] = [court.x1 - court.x0, court.z1 - court.z0];
    return Math.max(1, Math.round(wide / 2.5)) * Math.max(1, Math.round(deep / 2.5));
};

/** The spots of the room's floor left after keeping its door approaches clear, for a prop of `half` each way. */
export const freeInRoom = (room: PlanRoom, at: Vec2, half: Vec2): boolean => {
    const footprint = rectAround(at, half[0], half[1]);
    const { interior } = room;
    if (footprint.x0 < interior.x0 || footprint.z0 < interior.z0) return false;
    if (footprint.x1 > interior.x1 || footprint.z1 > interior.z1) return false;
    return !doorApproaches(room).some((approach) => rectsOverlap(approach, footprint));
};

/** The wall of `room` on `side`, as a plan wall's face; undefined where it is the chunk's own edge wall. */
const roomWallFace = (context: ChunkContext, room: PlanRoom, side: Side): PlanWallFace | undefined => {
    const { rect } = room;
    const { size } = context;
    const atBorder = { n: rect.z0 <= 0.01, s: rect.z1 >= size - 0.01, w: rect.x0 <= 0.01, e: rect.x1 >= size - 0.01 }[
        side
    ];
    if (atBorder && context.edgeKind(side) !== 'open') return undefined;
    const inset = atBorder ? planWallHalf : 0;
    return {
        n: { axis: 'x', at: rect.z0 + inset, facing: 1 },
        s: { axis: 'x', at: rect.z1 - inset, facing: -1 },
        w: { axis: 'z', at: rect.x0 + inset, facing: 1 },
        e: { axis: 'z', at: rect.x1 - inset, facing: -1 },
    }[side] as PlanWallFace;
};

/**
 * A framed panel centred on the inside of `room`'s wall on `side`, `width` wide: a mirror, a painting, a
 * notice board. Nothing where a doorway is in the way. Returns whether it went up.
 */
export const addRoomWallPanel = (
    context: ChunkContext,
    room: PlanRoom,
    side: Side,
    width: number,
    heights: Vec2,
    material: MaterialKey,
    frame: MaterialKey,
): boolean => {
    const alongX = side === 'n' || side === 's';
    const middle = alongX ? (room.interior.x0 + room.interior.x1) / 2 : (room.interior.z0 + room.interior.z1) / 2;
    const span: Vec2 = [middle - width / 2, middle + width / 2];
    const sideDoors = room.doors.filter((_, index) => doorSidesOf(room)[index] === side);
    if (sideDoors.some((door) => door.span[0] < span[1] + 0.3 && door.span[1] > span[0] - 0.3)) return false;
    const face = roomWallFace(context, room, side);
    if (face) {
        addFacePanel(context, face, span, heights, material, frame);
        return true;
    }
    const edge = context.info.edges[side].shape;
    if (edge.kind !== 'wall' && 'start' in edge && edge.start < span[1] + 0.3 && edge.end > span[0] - 0.3) return false;
    addWallPanel(context, side, span, heights, material, frame);
    return true;
};

/** A room's clear floor by its proportions: its short and long sides in metres, and the axis its length runs along. */
export const roomShape = (room: PlanRoom): { short: number; long: number; axis: Axis } => {
    const { interior } = room;
    const [wide, deep] = [interior.x1 - interior.x0, interior.z1 - interior.z0];
    return { short: Math.min(wide, deep), long: Math.max(wide, deep), axis: wide >= deep ? 'x' : 'z' };
};

/** The sides of `room` whose walls run along its length, and those across its ends. */
export const roomSides = (room: PlanRoom): { long: [Side, Side]; ends: [Side, Side] } =>
    roomShape(room).axis === 'x' ? { long: ['n', 's'], ends: ['w', 'e'] } : { long: ['w', 'e'], ends: ['n', 's'] };

/**
 * Props `size` (width along the wall, depth into the room) in a row down the inside of `room`'s wall at
 * `side`, `spacing` apart and centred on it, each standing `depth` off the wall's face and only where its
 * floor is free, as a doorway's is not. Returns how many went in.
 */
export const alongRoomWall = (
    context: ChunkContext,
    room: PlanRoom,
    side: Side,
    spacing: number,
    size: Vec2,
    place: (placement: PropPlacement) => void,
    depth = size[1] / 2,
): number => {
    const { interior } = room;
    const length = edgeLength(interior, side);
    const count = Math.floor((length - 0.2 - size[0]) / spacing) + 1;
    let placed = 0;
    for (let k = 0; k < count; k++) {
        const offset = (k - (count - 1) / 2) * spacing;
        // Nothing stands in the way into the room, nor against a doorway's casing.
        const placement = claimAgainstRoomWall(context, room.rect, side, size, depth, offset, doorApproaches(room));
        if (!placement) continue;
        place(placement);
        placed++;
    }
    return placed;
};

/**
 * A ceiling lowered over `room` to `height`, as small rooms off a tall hall have: the walls run on up
 * behind it, unseen. Keep it clear of any stair, which climbs past it.
 */
export const lowerRoomCeiling = (context: ChunkContext, room: PlanRoom, height: number, material?: MaterialKey) =>
    context.mesh.level(material ?? context.info.zone.materials.ceiling, room.interior, height, 'down');

/** An opal globe close under a ceiling at `ceiling`, as under a lowered one. Dead, it is a dull white ball. */
export const addCeilingGlobe = (context: ChunkContext, [x, z]: Vec2, ceiling: number, state: FixtureState): void => {
    context.mesh.cylinder('metalDark', [x, z], 0.09, [ceiling - 0.05, ceiling - 0.003], { segments: 12 });
    const draw = (slot: Parameters<ChunkContext['mesh']['sphere']>[0]) =>
        context.mesh.sphere(slot, [x, ceiling - 0.22, z], 0.19, 16);
    if (state === 'dead') {
        draw('plasticWhite');
        return;
    }
    addGlow(context, 'globe', { behavior: behaviorOf(state), lightPosition: [x, ceiling - 0.45, z], candela: 8 }, draw);
};

/**
 * Lowers the ceiling to `height` over every cell of the plan whose space passes `test`, as solid bulkheads
 * down from the real ceiling: where such a cell meets an opening, the bulkhead closes the gap above it.
 * Neighbouring cells merge into as few blocks as they make up.
 */
export const lowerCeilingOver = (
    context: ChunkContext,
    plan: FloorPlan,
    test: (space: number) => boolean,
    height: number,
    material?: MaterialKey,
): void => {
    const open = new Map<string, { i0: number; i1: number; j0: number }>();
    const close = (key: string, j1: number) => {
        const block = open.get(key);
        if (!block) return;
        open.delete(key);
        addDropCeiling(
            context,
            { x0: block.i0 * planCell, z0: block.j0 * planCell, x1: block.i1 * planCell, z1: j1 * planCell },
            height,
            material,
        );
    };
    for (let j = 0; j <= planCells; j++) {
        const runs = new Set<string>();
        let start = -1;
        for (let i = 0; i <= planCells; i++) {
            const passes = j < planCells && i < planCells && test(plan.grid.at(i, j));
            if (passes && start < 0) start = i;
            if (!passes && start >= 0) {
                const key = `${start},${i}`;
                runs.add(key);
                if (!open.has(key)) open.set(key, { i0: start, i1: i, j0: j });
                start = -1;
            }
        }
        for (const key of [...open.keys()]) if (!runs.has(key)) close(key, j);
    }
};

/** How low a corridor's suspended soffit hangs, the rooms off it keeping their height: clear of a 2.4 m door. */
export const corridorSoffit = 2.55;

/** Lowers the corridors' ceiling to the soffit, as the services run above it in a real building. */
export const lowerCorridors = (context: ChunkContext, plan: FloorPlan): void =>
    lowerCeilingOver(context, plan, (space) => space === spaces.corridor, corridorSoffit);

/** A metre value drawn from `range`, rounded to the half metre the plan grid can draw. */
export const halfMetres = (context: ChunkContext, [from, to]: Vec2): number =>
    Math.round(context.random.range(from, to) * 2) / 2;

/** A hall down the chunk: `along` and `across` its frame, and its floor. */
export type HallPlacement = { frame: AxisFrame; along: Vec2; across: Vec2; rect: Rect };

/**
 * Where a hall goes in a chunk it shares with a band of rooms: down the chunk's preferred axis, `width`
 * across (in half metres), against one side or with rooms on both, and with odds `endRooms` stopping short
 * of one end for a row of rooms across it too. Lay the plan round `rect` with `halls`.
 */
export const placeHall = (context: ChunkContext, width: Vec2, endRooms = 0.4): HallPlacement => {
    const { random, size } = context;
    const frame = axisFrame(preferredAxis(context));
    const wide = halfMetres(context, width);
    const placing = random.weighted({ middle: 2, start: 1, end: 1 });
    const left = placing === 'start' ? 0 : placing === 'end' ? size - wide : halfMetres(context, [3, size - wide - 3]);
    const across: Vec2 = [left, left + wide];
    const end = random.chance(endRooms) ? halfMetres(context, [3.5, 4.5]) : 0;
    const along: Vec2 = end && random.chance(0.5) ? [end, size] : [0, size - end];
    return { frame, along, across, rect: frame.rect(along, across) };
};
