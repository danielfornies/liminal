import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import { rectCenter, rectOf } from '../../shared/rect';
import type { DoorStyle } from '../../types/doors';
import type { Axis, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { hangRoomDoor, leftDoor, type RoomDoorLook } from '../elements/doors';
import { mouldWallRun } from '../elements/mouldings';
import { buildWallRun, type WallFinish } from '../walls';
import { type CellRect, cellsToRect, planCell, planCells, spaces } from './grid';
import { type FloorPlan, planWallHalf } from './plan';
import type { PlanDoor } from './rooms';

/** How a plan is built: its walls' finish and height, and its doors' leaves and casings. */
export type PlanFinish = {
    /** The zone's walls unless given. */
    finish?: WallFinish;
    /** Up to the ceiling unless given; lower walls are partitions, capped on top. */
    height?: number;
    /** Caps the wall tops even at full height, for walls seen from above, as down a stairwell. */
    caps?: boolean;
    /** The doors hung in its doorways; they stay empty without. */
    leaf?: PlanLeaf;
    /** What its leaves are of, where that is not as their style is. */
    paint?: MaterialKey;
    casing?: MaterialKey;
    /** Odds that a doorway to a room that is not locked keeps its door, where the room has floor for it to open onto. */
    leafOpen?: number;
    /** Odds that a locked room's door asks not to be disturbed. */
    signs?: number;
    /** Fire doors across long corridors, about this many metres apart. */
    fireDoors?: number;
};

/** The kinds of door a plan hangs, and what the leaves of its fire screens are made of beside them. */
const planLeaves = {
    panel: 'woodPanel',
    flush: 'teak',
    metal: 'metalPaint',
    sauna: 'saunaWood',
    porthole: 'teak',
} as const satisfies Partial<Record<DoorStyle, MaterialKey>>;

type PlanLeaf = keyof typeof planLeaves;

const glass: WallFinish = { lower: 'glass', upper: 'glass', wainscotHeight: 0 };
const leafThickness = 0.045;

type WallKind = 'none' | 'wall' | 'glass';

type Run = { axis: Axis; line: number; from: number; to: number; kind: Exclude<WallKind, 'none'> };

const isVisible = (locked: Set<number>, space: number) =>
    space === spaces.corridor || space === spaces.lightwell || (space > 0 && !locked.has(space));

/** What stands between cells `a` and `b`; `edge` says which side of the chunk, and where along it, for border lines. */
const wallBetween = (
    plan: FloorPlan,
    locked: Set<number>,
    a: number,
    b: number,
    edge?: { side: Side; along: number },
): WallKind => {
    if (a === b) return 'none';
    if (a === spaces.outside || b === spaces.outside) {
        const mouth = edge && plan.closedSides[edge.side];
        const inside = a === spaces.outside ? b : a;
        if (!mouth || !edge || !isVisible(locked, inside)) return 'none';
        return edge.along >= mouth[0] && edge.along < mouth[1] ? 'none' : 'wall';
    }
    if (a === spaces.stair || b === spaces.stair) return a > 0 || b > 0 ? 'wall' : 'none';
    if (!isVisible(locked, a) && !isVisible(locked, b)) return 'none';
    return a === spaces.lightwell || b === spaces.lightwell ? 'glass' : 'wall';
};

/** The chunk side a grid line lies on, if it lies on one. */
const borderOf = (axis: Axis, line: number): Side | undefined => {
    if (line === 0) return axis === 'x' ? 'n' : 'w';
    if (line === planCells) return axis === 'x' ? 's' : 'e';
    return undefined;
};

/** What stands on grid line `line` (running along `axis`) at cell `along`. */
const wallAt = (plan: FloorPlan, locked: Set<number>, axis: Axis, line: number, along: number): WallKind => {
    if (along >= planCells) return 'none';
    const { grid } = plan;
    const [a, b] =
        axis === 'x'
            ? [grid.at(along, line - 1), grid.at(along, line)]
            : [grid.at(line - 1, along), grid.at(line, along)];
    const border = borderOf(axis, line);
    return wallBetween(plan, locked, a, b, border && { side: border, along });
};

/** Every run of wall the plan needs, along grid lines, merged where nothing changes. */
const wallRuns = (plan: FloorPlan, locked: Set<number>): Run[] => {
    const runs: Run[] = [];
    for (const axis of ['x', 'z'] as const) {
        for (let line = 0; line <= planCells; line++) {
            let current: Run | undefined;
            for (let along = 0; along <= planCells; along++) {
                const kind = wallAt(plan, locked, axis, line, along);
                if (current && current.kind === kind) {
                    current.to = along + 1;
                    continue;
                }
                if (current) runs.push(current);
                current = kind === 'none' ? undefined : { axis, line, from: along, to: along + 1, kind };
            }
        }
    }
    return runs;
};

/** A point `along` and `across` a wall running along `axis`, at `height`. */
const wallPoint = (axis: Axis, along: number, height: number, across: number): Vec3 =>
    axis === 'x' ? [along, height, across] : [across, height, along];

const buildRun = (context: ChunkContext, run: Run, doors: PlanDoor[], options: PlanFinish): void => {
    const { size } = context;
    const thickness = run.kind === 'glass' ? 0.06 : planWallHalf * 2;
    const half = thickness / 2;
    const line = run.line * planCell;
    const across: Vec2 =
        run.line === 0
            ? [0, thickness]
            : run.line === planCells
              ? [size - thickness, size]
              : [line - half, line + half];
    const along: Vec2 = [Math.max(0, run.from * planCell - half), Math.min(size, run.to * planCell + half)];
    const openings = doors
        .filter((door) => door.axis === run.axis && Math.abs(door.at - line) < 1e-6)
        .filter((door) => door.span[0] >= along[0] && door.span[1] <= along[1])
        .map((door) => ({ start: door.span[0], end: door.span[1], height: door.height }));
    const height = options.height ?? context.ceilingHeight;
    const finish =
        run.kind === 'glass'
            ? glass
            : (options.finish ?? {
                  lower: context.info.zone.materials.wallLower,
                  upper: context.info.zone.materials.wallUpper,
                  wainscotHeight: context.info.zone.wainscotHeight,
              });
    const wall = { axis: run.axis, along, across, openings, height, finish };
    buildWallRun(context, wall);
    // A run along the chunk's edge lines the edge wall, whose mouldings the shell runs.
    const isInner = run.line !== 0 && run.line !== planCells;
    if (isInner && run.kind !== 'glass' && !options.finish && height >= context.ceilingHeight - 0.01)
        mouldWallRun(context, wall, 0.08);
    if (options.caps || height < context.ceilingHeight - 0.01) {
        const [a, b] = [wallPoint(run.axis, along[0], 0, across[0]), wallPoint(run.axis, along[1], 0, across[1])];
        context.mesh.level(finish.upper, { x0: a[0], z0: a[2], x1: b[0], z1: b[2] }, height);
    }
};

/** Casing round both faces of a doorway in a wall `thickness` thick. */
const addCasing = (context: ChunkContext, door: PlanDoor, thickness: number, material: MaterialKey): void => {
    const { axis, at, height } = door;
    const [start, end] = door.span;
    const trim = 0.065;
    for (const sign of [-1, 1]) {
        const face = at + (sign * thickness) / 2;
        const proud = face + sign * 0.02;
        const piece = (a: Vec2, b: Vec2) =>
            context.mesh.box(material, wallPoint(axis, a[0], a[1], face), wallPoint(axis, b[0], b[1], proud));
        piece([start - trim, 0], [start, height + trim]);
        piece([end, 0], [end + trim, height + trim]);
        piece([start, height], [end, height + trim]);
    }
};

/**
 * A leaf of a fire screen, held back open, hung at `hinge` (metres along the wall at `at`) and turned `angle` from shut into the
 * `into` side, `width` long; it collides as a thin line.
 */
const addLeaf = (
    context: ChunkContext,
    door: PlanDoor,
    material: MaterialKey,
    { hinge, width, angle, toward }: { hinge: number; width: number; angle: number; toward: 1 | -1 },
): void => {
    const { axis, at, into } = door;
    // A hair off the wall's face, where the hinge end would lie in the plane of the casing's back.
    const face = at + into * (planWallHalf + 0.001);
    const [alongDirection, acrossDirection] = [Math.cos(angle) * toward, Math.sin(angle) * into];
    const tipAlong = hinge + alongDirection * width;
    const tipAcross = face + acrossDirection * width;
    const height = door.height - 0.015;
    const centre = wallPoint(axis, (hinge + tipAlong) / 2, height / 2 + 0.008, (face + tipAcross) / 2);
    const [dx, dz] = axis === 'x' ? [alongDirection, acrossDirection] : [acrossDirection, alongDirection];
    context.mesh.orientedBox(material, centre, [width, height, leafThickness], [0, Math.atan2(-dz, dx), 0]);
    const handle = wallPoint(
        axis,
        hinge + alongDirection * (width - 0.08),
        1.02,
        face + acrossDirection * (width - 0.08),
    );
    context.mesh.orientedBox('chrome', handle, [0.03, 0.03, 0.16], [0, Math.atan2(-dz, dx), 0]);
    const [hx, , hz] = wallPoint(axis, hinge, 0, face);
    const [tx, , tz] = wallPoint(axis, tipAlong, 0, tipAcross);
    context.addSegmentCollider([hx, hz], [tx, tz], 0.03);
};

/**
 * The door of a room no one enters: it hangs like any other, and never opens. Whatever glass it has is blind,
 * as nothing is built behind it.
 */
const hangLockedDoor = (
    context: ChunkContext,
    door: PlanDoor,
    look: Omit<RoomDoorLook, 'initial' | 'sealed'>,
    lockedSide: 1 | -1,
): void => {
    const { axis, at, span, height, into } = door;
    const [near, far] = [planWallHalf + 0.021, planWallHalf + 0.03].map((depth) => at + lockedSide * depth);
    context.mesh.box(
        'inkBlack',
        wallPoint(axis, span[0] - 0.05, 0.002, near),
        wallPoint(axis, span[1] + 0.05, height + 0.05, far),
    );
    hangRoomDoor(context, { axis, at, span, height, half: planWallHalf, into }, { ...look, initial: 0, sealed: true });
    const [a, b] = [wallPoint(axis, span[0], 0, at - 0.02), wallPoint(axis, span[1], 0, at + 0.02)];
    context.addBoxCollider({ x0: a[0], z0: a[2], x1: b[0], z1: b[2] });
};

/** What decides how a door of the plan is hung and found, apart from the stream its room is built from. */
const doorRandom = ({ info }: ChunkContext, { axis, at, span }: PlanDoor): SeededRandom => {
    const { x, z } = info.coordinates;
    return new SeededRandom(hash(info.worldSeed, x, z, 'plan door', axis, at.toFixed(2), span[0].toFixed(2)));
};

/** Floor kept clear past an open leaf's tip, so one can walk round it. */
const pastLeaf = 0.8;

/** How far the floor runs from `door` towards `into` before a wall, across the whole doorway, up to `reach`. */
const depthBeyond = (plan: FloorPlan, door: PlanDoor, into: 1 | -1, reach: number): number => {
    const { axis, at, span } = door;
    const spaceAt = (along: number, depth: number) => {
        const [x, , z] = wallPoint(axis, along, 0, at + into * depth);
        return plan.grid.spaceAt([x, z]);
    };
    const lines = [span[0] + 0.05, (span[0] + span[1]) / 2, span[1] - 0.05];
    const space = spaceAt(lines[1], 0.1);
    for (let depth = 0.1; depth < reach; depth += 0.1)
        if (lines.some((along) => spaceAt(along, depth) !== space)) return depth;
    return reach;
};

const doorFittings = (
    context: ChunkContext,
    plan: FloorPlan,
    random: SeededRandom,
    door: PlanDoor,
    locked: Set<number>,
    options: PlanFinish,
): void => {
    addCasing(context, door, planWallHalf * 2, options.casing ?? 'doorFrame');
    const { leaf } = options;
    if (!leaf) return;
    const own = doorRandom(context, door);
    const lockedAt = door.spaces.findIndex((space) => locked.has(space));
    if (lockedAt >= 0) {
        const sign = own.chance(options.signs ?? 0) ? ('doNotDisturb' as const) : undefined;
        hangLockedDoor(
            context,
            door,
            { style: leaf, hingeAtStart: own.chance(0.5), sign, paint: options.paint },
            lockedAt === 1 ? 1 : -1,
        );
        return;
    }
    if (!random.chance(options.leafOpen ?? 0.7)) return;

    const width = door.span[1] - door.span[0] - 0.02;
    // Left off where the floor it opens onto is too shallow for it and a way round it.
    const reach = width + pastLeaf;
    const { axis, at, span, height, into } = door;
    if (depthBeyond(plan, door, into, reach) < reach) return;

    hangRoomDoor(
        context,
        { axis, at, span, height, half: planWallHalf, into },
        leftDoor(own, leaf, { shut: 4, ajar: 2.5, open: 5 }),
    );
    const [a, b] = [wallPoint(axis, span[0] - 0.25, 0, at), wallPoint(axis, span[1] + 0.25, 0, at + into * reach)];
    context.placement.reserve(rectOf(a[0], a[2], b[0], b[2]));
};

/** Whether the line `along` cells down a corridor piece crosses it cleanly between two walls. */
const crossesCleanly = (plan: FloorPlan, cells: CellRect, axis: Axis, along: number): boolean => {
    const [c0, c1] = axis === 'x' ? [cells.j0, cells.j1] : [cells.i0, cells.i1];
    const at = (a: number, c: number) => (axis === 'x' ? plan.grid.at(a, c) : plan.grid.at(c, a));
    for (const a of [along - 1, along]) {
        for (let c = c0; c < c1; c++) if (at(a, c) !== spaces.corridor) return false;
        if (at(a, c0 - 1) === spaces.corridor || at(a, c1) === spaces.corridor) return false;
    }
    const metres = along * planCell;
    const flanks = [c0 * planCell, c1 * planCell];
    return !plan.doors.some(
        (door) =>
            door.axis === axis &&
            flanks.some((line) => Math.abs(door.at - line) < 1e-6) &&
            door.span[0] < metres + 0.8 &&
            door.span[1] > metres - 0.8,
    );
};

/** A fire screen across a corridor: a wall with a wide doorway, both leaves held back against the walls. */
const addFireScreen = (context: ChunkContext, axis: Axis, along: number, across: Vec2, options: PlanFinish) => {
    const screenAxis: Axis = axis === 'x' ? 'z' : 'x';
    const at = along * planCell;
    const [c0, c1] = [across[0] * planCell, across[1] * planCell];
    const height = Math.min(2.35, (options.height ?? context.ceilingHeight) - 0.3);
    const opening = { start: c0 + 0.12, end: c1 - 0.12, height };
    const finish = options.finish ?? {
        lower: context.info.zone.materials.wallLower,
        upper: context.info.zone.materials.wallUpper,
        wainscotHeight: context.info.zone.wainscotHeight,
    };
    buildWallRun(context, {
        axis: screenAxis,
        along: [c0 - planWallHalf, c1 + planWallHalf],
        across: [at - 0.06, at + 0.06],
        openings: [opening],
        height: options.height ?? context.ceilingHeight,
        finish,
    });
    const door: PlanDoor = {
        axis: screenAxis,
        at,
        span: [opening.start, opening.end],
        height,
        spaces: [0, 0],
        into: 1,
    };
    addCasing(context, door, 0.12, options.casing ?? 'doorFrame');
    const width = (opening.end - opening.start) / 2 - 0.02;
    const into = context.random.chance(0.5) ? 1 : -1;
    for (const [hinge, toward] of [
        [opening.start + 0.01, 1],
        [opening.end - 0.01, -1],
    ] as const) {
        addLeaf(context, { ...door, into }, options.paint ?? (options.leaf ? planLeaves[options.leaf] : 'doorFrame'), {
            hinge,
            width,
            angle: Math.PI / 2,
            toward,
        });
    }
};

const addFireScreens = (context: ChunkContext, plan: FloorPlan, spacing: number, options: PlanFinish): void => {
    for (const { rect, axis } of plan.corridors) {
        const cells = {
            i0: Math.round(rect.x0 / planCell),
            j0: Math.round(rect.z0 / planCell),
            i1: Math.round(rect.x1 / planCell),
            j1: Math.round(rect.z1 / planCell),
        };
        const [a0, a1] = axis === 'x' ? [cells.i0, cells.i1] : [cells.j0, cells.j1];
        const across = axis === 'x' ? cells.j1 - cells.j0 : cells.i1 - cells.i0;
        if (across < 4) continue;
        const step = Math.round(spacing / planCell);
        for (let along = a0 + step; along <= a1 - 5; along += step) {
            if (!crossesCleanly(plan, cells, axis, along)) continue;
            addFireScreen(context, axis, along, axis === 'x' ? [cells.j0, cells.j1] : [cells.i0, cells.i1], options);
        }
    }
};

/** Whether cell `(i, j)` lies in one of the plan's halls. */
const inHall = (plan: FloorPlan, i: number, j: number): boolean => {
    const [x, z] = [(i + 0.5) * planCell, (j + 0.5) * planCell];
    return plan.halls.some((hall) => x > hall.x0 && x < hall.x1 && z > hall.z0 && z < hall.z1);
};

/** Keeps furniture and oddities out of the corridors (not the halls), the doorways and the rooms nobody enters. */
const reservePlan = (context: ChunkContext, plan: FloorPlan, locked: Set<number>): void => {
    const { grid } = plan;
    for (let j = 0; j < planCells; j++) {
        let start = -1;
        for (let i = 0; i <= planCells; i++) {
            const space = i < planCells ? grid.at(i, j) : spaces.free;
            const corridor = space === spaces.corridor && !inHall(plan, i, j);
            const kept = corridor || space === spaces.sealed || space === spaces.lightwell;
            const blocked = kept || locked.has(space);
            if (blocked && start < 0) start = i;
            if (!blocked && start >= 0) {
                context.placement.reserve(cellsToRect({ i0: start, i1: i, j0: j, j1: j + 1 }));
                start = -1;
            }
        }
    }
    for (const door of plan.doors) {
        const [a, b] = [
            wallPoint(door.axis, door.span[0] - 0.1, 0, door.at - 1),
            wallPoint(door.axis, door.span[1] + 0.1, 0, door.at + 1),
        ];
        context.placement.reserve({ x0: a[0], z0: a[2], x1: b[0], z1: b[2] });
    }
};

/**
 * Builds a laid-out plan: its walls on the grid lines (glass round a court of light), casings and doors
 * in its doorways, fire doors across long corridors, and keeps the corridors clear of furniture.
 */
export const buildFloorPlan = (context: ChunkContext, plan: FloorPlan, options: PlanFinish = {}): void => {
    const locked = new Set(plan.rooms.filter((room) => room.locked).map((room) => room.id));
    for (const run of wallRuns(plan, locked)) buildRun(context, run, plan.doors, options);
    for (const door of plan.doors) doorFittings(context, plan, context.random, door, locked, options);
    if (options.fireDoors) addFireScreens(context, plan, options.fireDoors, options);
    reservePlan(context, plan, locked);
};

/**
 * Points down the middle of the corridors about `spacing` apart, for ceiling fixtures running `reach` either way
 * along them.
 */
export const corridorLightPoints = (plan: FloorPlan, spacing: number, reach = 0): { point: Vec2; axis: Axis }[] => {
    const points: { point: Vec2; axis: Axis }[] = [];
    for (const { rect, axis } of plan.corridors) {
        const [a0, a1] = axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        const across = axis === 'x' ? (rect.z0 + rect.z1) / 2 : (rect.x0 + rect.x1) / 2;
        // A fixture keeps clear of the walls at the corridor's ends; a stub too short to hold one gets none.
        const [first, last] = [a0 + worldConfig.wallHalfThickness + reach, a1 - worldConfig.wallHalfThickness - reach];
        if (first > last) continue;
        const count = Math.max(1, Math.round((a1 - a0) / spacing));
        for (let k = 0; k < count; k++) {
            const along = Math.min(last, Math.max(first, a0 + ((k + 0.5) * (a1 - a0)) / count));
            const point: Vec2 = axis === 'x' ? [along, across] : [across, along];
            if (plan.grid.spaceAt(point) !== spaces.corridor) continue;
            if (
                points.some((other) => Math.hypot(other.point[0] - point[0], other.point[1] - point[1]) < spacing * 0.6)
            )
                continue;
            points.push({ point, axis });
        }
    }
    return points;
};

/** The rooms someone can walk into. */
export const openRooms = (plan: FloorPlan) => plan.rooms.filter((room) => !room.locked);

/** The middle of a room's floor. */
export const roomCentre = (room: { interior: Rect }): Vec2 => rectCenter(room.interior);

/**
 * Real doors in the doorways of `plan`'s rooms, each swinging into the space the plan has it open into,
 * as `look` has it hung and left. Hung once the rooms are furnished, so each knows what stands in its
 * way; built with `leafOpen: 0`, so no other door hangs there already. A locked room keeps its own.
 */
export const hangPlanDoors = (context: ChunkContext, plan: FloorPlan, look: (door: PlanDoor) => RoomDoorLook): void => {
    const locked = new Set(plan.rooms.filter((room) => room.locked).map((room) => room.id));
    for (const door of plan.doors) {
        if (door.spaces.some((space) => locked.has(space))) continue;
        const { axis, at, span, height, into } = door;
        hangRoomDoor(context, { axis, at, span, height, half: planWallHalf, into }, look(door));
    }
};
