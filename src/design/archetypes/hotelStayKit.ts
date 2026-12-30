import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { hangRoomDoor, leftDoor, type RoomDoorLook, type RoomDoorway } from '../../construction/elements/doors';
import { addCurtains } from '../../construction/elements/fittings';
import { addBulb } from '../../construction/elements/lighting';
import { type FloorPlan, type PlanRoom, planWallHalf, roomCentre } from '../../construction/floorPlan';
import { addBed, addChandelier, addFlushLight, addGiltChair, addLampTable } from '../../construction/props/grandProps';
import { addBasin, addBathtub, addMinibar, addToilet, type BathFittings } from '../../construction/props/guestProps';
import { addDesk } from '../../construction/props/homeFurniture';
import { addDiningTable, addSuitcases, addTelevision, addWardrobe } from '../../construction/props/homeProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp2 } from '../../shared/geometry';
import { expandRect, rectAround, rectCenter, rectOf, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { hotelHorrorConfig } from '../hotelHorrors';
import { worldConfig } from '../worldConfig';
import { stageRoom } from './hotelHorrorKit';
import { bathLookOf, starDoor, starLookOf, starRandom } from './hotelStarKit';
import { doorApproaches, doorSidesOf, roomShape } from './planRecipes';
import { askew, nudged, turnsToward } from './recipes';

/**
 * Rooms people stay in. A room is drawn in a frame of its own: `u` runs along the wall its door is in from
 * one corner, `v` runs into the room from that wall. Furniture is claimed against the room's four walls by
 * where along them it stands, so one recipe furnishes a room however the floor plan turned it.
 */

/** The walls of a room, named from the door: the door's own, the one facing it, and the two beside. */
export type StayWall = 'front' | 'back' | 'start' | 'end';

export type StayFrame = {
    /** Along the door's wall, in metres, between the faces of the walls. */
    width: number;
    /** From the door's wall to the one facing it. */
    depth: number;
    point: (u: number, v: number) => Vec2;
    rect: (u0: number, u1: number, v0: number, v1: number) => Rect;
    /** Quarter turns that face a prop's front towards `(u, v)` from where it stands. */
    turns: (u: number, v: number) => QuarterTurns;
    side: (wall: StayWall) => Side;
    /**
     * Claims floor for a prop against `wall`, `at` metres along it, `size` (along the wall, out from it) and
     * with its origin `originDepth` out from the wall's face. Null where it does not fit or `avoid` is in the way.
     */
    against: (
        context: ChunkContext,
        wall: StayWall,
        at: number,
        size: Vec2,
        originDepth: number,
        avoid?: readonly Rect[],
    ) => PropPlacement | null;
};

const sideOfDirection = ([x, z]: Vec2): Side => (x < 0 ? 'w' : x > 0 ? 'e' : z < 0 ? 'n' : 's');

/** The frame of the clear floor `clear` whose door is in its wall on `doorSide`, the start of `u` at the other end if `mirrored`. */
export const stayFrame = (clear: Rect, doorSide: Side, mirrored = false): StayFrame => {
    const along: Record<Side, { origin: Vec2; u: Vec2; v: Vec2 }> = {
        n: { origin: [clear.x0, clear.z0], u: [1, 0], v: [0, 1] },
        s: { origin: [clear.x0, clear.z1], u: [1, 0], v: [0, -1] },
        w: { origin: [clear.x0, clear.z0], u: [0, 1], v: [1, 0] },
        e: { origin: [clear.x1, clear.z0], u: [0, 1], v: [-1, 0] },
    };
    const { origin, v } = along[doorSide];
    const sideways = doorSide === 'n' || doorSide === 's';
    const [width, depth] = sideways
        ? [clear.x1 - clear.x0, clear.z1 - clear.z0]
        : [clear.z1 - clear.z0, clear.x1 - clear.x0];
    const sign = mirrored ? -1 : 1;
    const u: Vec2 = [along[doorSide].u[0] * sign, along[doorSide].u[1] * sign];
    const start: Vec2 = mirrored
        ? [origin[0] + along[doorSide].u[0] * width, origin[1] + along[doorSide].u[1] * width]
        : origin;
    const point = (across: number, into: number): Vec2 => [
        start[0] + u[0] * across + v[0] * into,
        start[1] + u[1] * across + v[1] * into,
    ];
    const rect = (u0: number, u1: number, v0: number, v1: number): Rect => {
        const [a, b] = [point(u0, v0), point(u1, v1)];
        return rectOf(a[0], a[1], b[0], b[1]);
    };
    const turns = (across: number, into: number): QuarterTurns =>
        turnsToward([u[0] * across + v[0] * into, u[1] * across + v[1] * into]);
    const sides: Record<StayWall, Side> = {
        front: doorSide,
        back: oppositeSide[doorSide],
        start: sideOfDirection([-u[0], -u[1]]),
        end: sideOfDirection(u),
    };
    return {
        width,
        depth,
        point,
        rect,
        turns,
        side: (wall) => sides[wall],
        against: (context, wall, at, size, originDepth, avoid = []) => {
            const [length, out] = size;
            const half = length / 2;
            const footprint = {
                front: () => rect(at - half, at + half, 0, out),
                back: () => rect(at - half, at + half, depth - out, depth),
                start: () => rect(0, out, at - half, at + half),
                end: () => rect(width - out, width, at - half, at + half),
            }[wall]();
            const position = {
                front: () => point(at, originDepth),
                back: () => point(at, depth - originDepth),
                start: () => point(originDepth, at),
                end: () => point(width - originDepth, at),
            }[wall]();
            const facing = { front: turns(0, 1), back: turns(0, -1), start: turns(1, 0), end: turns(-1, 0) }[wall];
            const alongWall =
                wall === 'front' || wall === 'back' ? [at - half, at + half, width] : [at - half, at + half, depth];
            if (alongWall[0] < -0.01 || alongWall[1] > alongWall[2] + 0.01) return null;
            if (avoid.some((rectangle) => rectsOverlap(rectangle, footprint))) return null;

            return context.placement.claim(footprint, { borderMargin: 0.05 }) ? { position, turns: facing } : null;
        },
    };
};

/** Where a guest room stands: its clear floor, the side its door is on, and the floor its doors keep clear. */
export type StaySite = { clear: Rect; doorSide: Side; avoid: readonly Rect[] };

/** Half the width of the walk kept free from one door of a flat's room to the next. */
const walkHalf = 0.42;

/** The floor somebody crosses from the first door of a room straight to each of its others, in squares along the way. */
const waysThrough = (room: PlanRoom): Rect[] => {
    const [first, ...others] = doorApproaches(room).map(rectCenter);
    return others.flatMap((to) => {
        const count = Math.ceil(Math.hypot(to[0] - first[0], to[1] - first[1]) / walkHalf);
        return Array.from({ length: count + 1 }, (_, index) =>
            rectAround(lerp2(first, to, count ? index / count : 0), walkHalf),
        );
    });
};

/** A room of a flat as a site: what stands in it leaves a way from its front door to the rooms behind it. */
export const siteOfFlatRoom = (room: PlanRoom): StaySite => {
    const site = siteOfPlanRoom(room);
    return { ...site, avoid: [...site.avoid, ...waysThrough(room)] };
};

/** A floor plan's room as a site: its first door is the room's front. */
export const siteOfPlanRoom = (room: PlanRoom): StaySite => ({
    clear: room.interior,
    doorSide: doorSidesOf(room)[0] ?? room.front ?? 'n',
    avoid: doorApproaches(room),
});

/** The clear floor inside a room cut between wall middles, as `cellularPlan` cuts them. */
export const clearFloorOf = (context: ChunkContext, rect: Rect): Rect => {
    const inset = (coordinate: number, limit: number) =>
        coordinate <= 0.01 || coordinate >= limit - 0.01 ? worldConfig.wallHalfThickness : planWallHalf;
    return {
        x0: rect.x0 + inset(rect.x0, context.size),
        z0: rect.z0 + inset(rect.z0, context.size),
        x1: rect.x1 - inset(rect.x1, context.size),
        z1: rect.z1 - inset(rect.z1, context.size),
    };
};

/** A door left open, ajar or shut: mostly standing open, as a guest left it. */
export const guestRoomLook = (context: ChunkContext): RoomDoorLook => {
    const { door, horror } = starLookOf(context);
    if (horror) return starDoor(context, context.random);

    return { ...leftDoor(context.random, 'panel', { shut: 1, ajar: 3, open: 6 }), paint: door.paint };
};

/**
 * Skins the faces of `clear`'s walls up to `top` in `material`, leaving a gap where each of `gaps` is: a
 * doorway, with a hand either side of it for its casing.
 */
export const skinWalls = (
    context: ChunkContext,
    clear: Rect,
    material: MaterialKey,
    top: number,
    gaps: readonly { side: Side; span: Vec2 }[],
): void => {
    const thickness = 0.012;
    const casing = 0.08;
    const faces: Record<Side, { along: Vec2; box: (from: number, to: number) => [Vec3, Vec3] }> = {
        n: {
            along: [clear.x0, clear.x1],
            box: (a, b) => [
                [a, 0, clear.z0],
                [b, top, clear.z0 + thickness],
            ],
        },
        s: {
            along: [clear.x0, clear.x1],
            box: (a, b) => [
                [a, 0, clear.z1 - thickness],
                [b, top, clear.z1],
            ],
        },
        w: {
            along: [clear.z0, clear.z1],
            box: (a, b) => [
                [clear.x0, 0, a],
                [clear.x0 + thickness, top, b],
            ],
        },
        e: {
            along: [clear.z0, clear.z1],
            box: (a, b) => [
                [clear.x1 - thickness, 0, a],
                [clear.x1, top, b],
            ],
        },
    };
    for (const side of ['n', 's', 'w', 'e'] as const) {
        const { along, box } = faces[side];
        const cuts = gaps
            .filter((gap) => gap.side === side)
            .map((gap): Vec2 => [gap.span[0] - casing, gap.span[1] + casing])
            .sort((a, b) => a[0] - b[0]);
        let from = along[0];
        for (const [start, end] of [...cuts, [along[1], along[1]] as Vec2]) {
            if (start - from > 0.05) context.mesh.box(material, ...box(from, Math.min(start, along[1])), ['bottom']);
            from = Math.max(from, end);
        }
    }
};

/**
 * Tiles a bathroom's floor and its walls, but for `gaps`, as the hotel's stars run to (`bathLookOf`). Returns its fittings:
 * in the worst the glass is as often broken as not, and in the wings where something is wrong it may be covered, the
 * curtain drawn, and the bath full of black water.
 */
export const tileBathroom = (
    context: ChunkContext,
    clear: Rect,
    gaps: readonly { side: Side; span: Vec2 }[],
): BathFittings => {
    const { floor, wall, top, fittings } = bathLookOf(context);
    context.mesh.level(floor, clear, 0.006);
    skinWalls(context, clear, wall, top, gaps);
    const { stars, horror } = starLookOf(context);
    if (stars !== 1) return fittings;

    const random = starRandom(context, `glass ${clear.x0.toFixed(1)},${clear.z0.toFixed(1)}`);
    if (!horror) return random.chance(0.5) ? { ...fittings, glass: 'broken' } : fittings;

    const glass = random.pick(['broken', 'broken', 'covered', 'covered', undefined] as const);
    return {
        ...fittings,
        ...(glass ? { glass } : {}),
        isCurtainDrawn: random.chance(hotelHorrorConfig.drawnCurtains),
        ...(random.chance(hotelHorrorConfig.blackBaths) ? { bathWater: 'puddle' as const } : {}),
    };
};

/** The bath of a room: a tiled bathroom walled off in a front corner, the door hung once the room is furnished. */
type Ensuite = { frame: StayFrame; doorway: RoomDoorway; wall: number; middle: Vec2; isStaged: boolean };

/** Clear floor of the bathroom, across and in from the front corner, in metres. */
const bathSize: Vec2 = [1.78, 2.28];

/**
 * Walls a bathroom off in a corner of the room beside the door's wall, with a bath, a toilet, a basin under
 * a mirror and tiles, and a doorway out into the room. Null where the room is too small, or a door's
 * approach is in the way at both corners.
 */
const addEnsuite = (context: ChunkContext, site: StaySite): Ensuite | null => {
    const { random } = context;
    const probe = stayFrame(site.clear, site.doorSide);
    if (probe.width < 3.7 || probe.depth < 4.8) return null;

    const half = planWallHalf;
    const [across, into] = bathSize;
    for (const mirrored of random.shuffle([false, true])) {
        const frame = stayFrame(site.clear, site.doorSide, mirrored);
        const claimed = frame.rect(0, across + 2 * half, 0, into + 2 * half);
        if (site.avoid.some((rectangle) => rectsOverlap(rectangle, expandRect(claimed, 0.2)))) continue;
        if (!context.placement.claim(claimed, { borderMargin: 0.05 })) continue;

        const wall = { across: across + half, into: into + half };
        // The wall facing into the room runs along u; the one beside the passage runs along v, with the doorway.
        buildInteriorWall(context, frame.point(-half, wall.into), frame.point(wall.across + half, wall.into));
        const [from, to] = [1.1, 2.0];
        const [a, b] = [frame.point(wall.across, from), frame.point(wall.across, to)];
        // The doorway's wall runs along v, which is x where the room's door is in a west or east wall.
        const runsAlongX = site.doorSide === 'w' || site.doorSide === 'e';
        const [low, high] = runsAlongX
            ? [Math.min(a[0], b[0]), Math.max(a[0], b[0])]
            : [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
        buildInteriorWall(context, frame.point(wall.across, -half), frame.point(wall.across, wall.into + half), {
            openings: [{ start: low, end: high, height: 2.1 }],
        });
        const acrossIndex = runsAlongX ? 1 : 0;
        const intoPassage = frame.point(1, 0)[acrossIndex] > frame.point(0, 0)[acrossIndex] ? 1 : -1;
        const doorway: RoomDoorway = {
            axis: runsAlongX ? 'x' : 'z',
            at: a[acrossIndex],
            span: [low, high],
            height: 2.1,
            half,
            into: intoPassage,
        };
        context.placement.reserve(frame.rect(wall.across + half, wall.across + 1.1, from - 0.15, to + 0.15));

        const bathroom = frame.rect(0, across, 0, into);
        const bath = stayFrame(bathroom, site.doorSide, mirrored);
        const fittings = tileBathroom(context, bathroom, [{ side: frame.side('end'), span: [low, high] }]);
        const against = { position: bath.point(0.08 + 0.8, 0), turns: bath.turns(0, 1) };
        addBathtub(context, against, 1.6, random.chance(0.5), fittings);
        addToilet(context, { position: bath.point(0, 1.35), turns: bath.turns(1, 0) }, fittings);
        addBasin(context, { position: bath.point(1.2, into), turns: bath.turns(0, -1) }, undefined, fittings);
        return {
            frame,
            doorway,
            wall: wall.into + half,
            middle: rectCenter(bathroom),
            isStaged: Boolean(fittings.isCurtainDrawn || fittings.bathWater),
        };
    }
    return null;
};

/** What a furnished room asks of the archetype that built it: the lights it put up, and its doors to hang last. */
export type Stay = { lights: number; hangDoors: () => void };

export type StayOptions = {
    /** Whether the room must have a bathroom of its own, or may; the room is left alone if it must and cannot. */
    ensuite: 'required' | 'wanted' | 'none';
    /** Lights the room may still give. */
    lights: number;
    /** Whether the room may have a window and curtains. */
    windows: boolean;
};

/** A window in the back wall, if that wall is the chunk's own, with curtains: returns whether it lit the room. */
const addGuestWindow = (context: ChunkContext, frame: StayFrame, at: number): boolean => {
    const { random } = context;
    const side = frame.side('back');
    const [first, second] = [frame.point(at - 0.65, frame.depth), frame.point(at + 0.65, frame.depth)];
    const index = side === 'n' || side === 's' ? 0 : 1;
    const along: Vec2 = [Math.min(first[index], second[index]), Math.max(first[index], second[index])];
    const edge = {
        n: first[1] < 0.3,
        s: first[1] > context.size - 0.3,
        w: first[0] < 0.3,
        e: first[0] > context.size - 0.3,
    }[side];
    if (!edge) return false;

    const wood = random.pick(['woodPanel', 'woodPanel', 'brass'] as const);
    if (
        !addBacklitWindow(context, side, along, [0.85, 2.2], {
            glass: random.pick(['backlitPanesWarm', 'backlitLeaded', 'backlitPanes'] as const),
            frame: wood,
            sill: 0.12,
        })
    )
        return false;

    addCurtains(context, side, along, [0.85, 2.2], {
        material: random.pick(['velvet', 'damask', 'plumVelvet', 'tealVelvet', 'chintz'] as const),
        drawn: random.range(0.3, 0.9),
        atWindow: true,
    });
    return true;
};

/** A bed with its head against `wall`, `centre` metres along it, and a lamp table at the side with room: returns the lights lit. */
const makeBed = (
    context: ChunkContext,
    frame: StayFrame,
    wall: StayWall,
    centre: number,
    avoid: readonly Rect[],
    lampsLeft: number,
): number => {
    const { random } = context;
    const bed = frame.against(context, wall, centre, [1.7, 2.2], 1.15, avoid);
    if (!bed) return 0;

    addBed(context, bed);
    let lit = 0;
    for (const sign of random.shuffle([-1, 1])) {
        if (sign > 0 && !random.chance(0.7)) continue;
        const stand = frame.against(context, wall, centre + sign * 1.17, [0.6, 0.6], 0.35, avoid);
        const on = lit < lampsLeft && random.chance(0.55);
        if (stand) addLampTable(context, nudged(random, stand, 0.1), true, on);
        if (stand && on) lit++;
    }
    return lit;
};

/** A desk at the window with a chair pulled out from it, `at` metres along the back wall. */
const makeDesk = (context: ChunkContext, frame: StayFrame, at: number, avoid: readonly Rect[]): void => {
    const { random } = context;
    const desk = frame.against(context, 'back', at, [1.3, 0.7], 0.33, avoid);
    if (!desk) return;

    addDesk(context, desk);
    const chair = frame.point(at + random.range(-0.15, 0.15), frame.depth - 1.0);
    if (context.placement.claim(rectAround(chair, 0.3), { borderMargin: 0.05 }))
        addGiltChair(context, { position: chair, turns: frame.turns(0, -1), pose: askew(random, 0.6) });
};

/**
 * A room to stay in: a wardrobe by the door, a bathroom of its own off the entrance, a bed in the far
 * corner with a lamp table, a television and minibar facing it, a desk and chair at the window, a
 * suitcase. The way from the door to the window is left clear down one side of the bed.
 */
export const furnishStay = (context: ChunkContext, site: StaySite, options: StayOptions): Stay | null => {
    const { random } = context;
    const ensuite = options.ensuite === 'none' ? null : addEnsuite(context, site);
    if (!ensuite && options.ensuite === 'required') return null;

    const frame = ensuite?.frame ?? stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const { avoid } = site;
    const bedWall: StayWall = ensuite ? 'end' : random.pick(['start', 'end'] as const);
    const facingBed: StayWall = bedWall === 'end' ? 'start' : 'end';
    const centre = frame.depth - 1.3;
    const deskAt = Math.max(0.75, Math.min(frame.width / 2, frame.width - 2.95));
    let lights = 0;
    // The best hotels leave a lamp on in the bathroom; the rest have what falls in at its door.
    if (ensuite && options.lights > 0 && starLookOf(context).stars === 5) {
        addFlushLight(context, ensuite.middle, 6);
        lights++;
    }
    // Something has been left in the bath, and the light on over it.
    if (ensuite?.isStaged && options.lights > 0) {
        const [x, z] = ensuite.middle;
        const top = context.ceilingHeight;
        const material = starLookOf(context).horror === 'redLit' ? 'signalRed' : 'bulbWarm';
        addBulb(context, [x, top - 0.55, z], { material, state: 'flickering', candela: 3, cableTop: top });
        lights++;
    }
    if (options.windows && addGuestWindow(context, frame, deskAt)) lights++;
    lights += makeBed(context, frame, bedWall, centre, avoid, options.lights - lights);
    const { horror } = starLookOf(context);
    const stage = starRandom(context, `room ${site.clear.x0.toFixed(1)},${site.clear.z0.toFixed(1)}`);
    if (horror && stage.chance(hotelHorrorConfig.stagedRooms))
        lights += stageRoom(context, stage, horror, { frame, avoid, lights: options.lights - lights });
    const wardrobe = ensuite
        ? frame.against(context, 'end', ensuite.wall - 0.85, [1.2, 0.62], 0.3, avoid)
        : frame.against(context, facingBed, 1.7, [1.2, 0.62], 0.3, avoid);
    if (wardrobe) addWardrobe(context, wardrobe, 'grandOak');
    const television = frame.against(context, facingBed, centre, [0.7, 0.5], 0.25, avoid);
    if (television && random.chance(0.7)) addTelevision(context, television, random.chance(0.12));
    const minibar = frame.against(context, facingBed, centre - 0.95, [0.65, 0.5], 0.23, avoid);
    if (minibar && random.chance(0.8)) addMinibar(context, minibar);
    makeDesk(context, frame, deskAt, avoid);
    const luggage = frame.against(context, 'front', random.range(0.5, frame.width - 0.5), [0.9, 0.5], 0.3, avoid);
    if (luggage && random.chance(0.6)) addSuitcases(context, luggage);
    if (lights < options.lights && random.chance(0.4)) {
        addFlushLight(context, frame.point(frame.width / 2, frame.depth * 0.6), 5);
        lights++;
    }
    return {
        lights,
        hangDoors: () => {
            if (ensuite)
                hangRoomDoor(context, ensuite.doorway, {
                    ...leftDoor(random, 'panel', { shut: 2, ajar: 3, open: 4 }),
                    paint: starLookOf(context).door.paint,
                });
        },
    };
};

/** The floor kept clear in front of a doorway in a wall inside the room. */
export const doorwayApproach = ({ axis, at, span }: RoomDoorway): Rect =>
    axis === 'x'
        ? { x0: span[0] - 0.15, x1: span[1] + 0.15, z0: at - 1.1, z1: at + 1.1 }
        : { x0: at - 1.1, x1: at + 1.1, z0: span[0] - 0.15, z1: span[1] + 0.15 };

/** The doorways of a plan room as gaps to leave in what skins its walls. */
export const doorGaps = (room: PlanRoom): { side: Side; span: Vec2 }[] =>
    doorSidesOf(room).map((side, index) => ({ side, span: room.doors[index].span }));

/**
 * Claims a prop against the first of `walls` where it fits, trying the middle of each wall and then a
 * quarter of the way along either way. Null where it fits nowhere.
 */
export const againstAnyWall = (
    context: ChunkContext,
    frame: StayFrame,
    walls: readonly StayWall[],
    size: Vec2,
    originDepth: number,
    avoid: readonly Rect[],
): PropPlacement | null => {
    for (const wall of walls) {
        const length = wall === 'front' || wall === 'back' ? frame.width : frame.depth;
        for (const fraction of context.random.shuffle([0.5, 0.25, 0.75])) {
            const placement = frame.against(context, wall, length * fraction, size, originDepth, avoid);
            if (placement) return placement;
        }
    }
    return null;
};

/** A runner down every corridor, a little in from its walls. */
export const layRunners = (context: ChunkContext, plan: FloorPlan, material: MaterialKey = 'velvet'): void => {
    for (const { rect, axis } of plan.corridors) {
        const inset = Math.max(0.35, (axis === 'x' ? rect.z1 - rect.z0 : rect.x1 - rect.x0) / 2 - 0.55);
        const runner: Rect =
            axis === 'x'
                ? { x0: rect.x0 + 0.1, x1: rect.x1 - 0.1, z0: rect.z0 + inset, z1: rect.z1 - inset }
                : { x0: rect.x0 + inset, x1: rect.x1 - inset, z0: rect.z0 + 0.1, z1: rect.z1 - 0.1 };
        if (runner.x1 - runner.x0 > 0.4 && runner.z1 - runner.z0 > 0.4) context.mesh.level(material, runner, 0.006);
    }
};

/** One table laid for a party that never came, under a chandelier. */
export const privateDining = (context: ChunkContext, room: PlanRoom): boolean => {
    const { axis, short, long } = roomShape(room);
    const seats = long >= 5 ? 8 : 6;
    const half = (seats / 2) * 0.32;
    const centre = roomCentre(room);
    const extent: Vec2 = axis === 'x' ? [half + 0.3, 1.25] : [1.25, half + 0.3];
    if (short < 3 || !context.placement.claim(rectAround(centre, extent[0], extent[1]))) return false;
    addDiningTable(context, { position: centre, turns: axis === 'x' ? 0 : 1 }, { seats, material: 'woodPanel' });
    addChandelier(context, centre, context.ceilingHeight - 0.8, 0.5);
    return true;
};

/** Claims the floor `half` (along u, along v) round the point `(u, v)` of `frame`, unless a door's approach is on it. */
export const claimStanding = (
    context: ChunkContext,
    frame: StayFrame,
    [u, v]: Vec2,
    half: Vec2,
    avoid: readonly Rect[],
): boolean => {
    const footprint = frame.rect(u - half[0], u + half[0], v - half[1], v + half[1]);
    return (
        !avoid.some((rectangle) => rectsOverlap(rectangle, footprint)) &&
        context.placement.claim(footprint, { borderMargin: 0.05 })
    );
};
