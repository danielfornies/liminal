import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { expandRect } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addEdgeGuard, addSlab, type GuardOptions, orientedRect, polar } from './organic';

/** The steepest rise of one step, in metres: every flight splits its climb into steps no taller. */
const maximumRise = 0.18;

export type FlightOptions = {
    /** The middle of the flight's first edge, on the floor it leaves. */
    start: Vec2;
    /** Direction the flight runs in, in radians on the floor plane (0 along +x, π/2 along +z). */
    heading: number;
    width: number;
    /** Floor height at `start` and at the far end: a flight climbs or descends between them. */
    from: number;
    to: number;
    tread?: number;
    material?: MaterialKey;
    sideMaterial?: MaterialKey;
    /**
     * Where the steps' mass ends below: `solid` to the floor at `base`, as a stair built up from the
     * ground; `floating` a slab of `thickness` with a stepped soffit that taller bodies walk under.
     */
    support?: { kind: 'solid'; base: number } | { kind: 'floating'; thickness?: number };
    /** Guards along the left and right sides (facing up the heading). `false` leaves a side open. */
    left?: GuardOptions | false;
    right?: GuardOptions | false;
    /** Steps under the water level are wading or swimming depth, not dry floor. */
    wet?: boolean;
};

export type Flight = { end: Vec2; length: number; steps: number };

/** The corners of the step between `near` and `far` metres along a flight. */
const stepOutline = (options: FlightOptions, near: number, far: number): Vec2[] => {
    const { start, heading, width } = options;
    const left = heading - Math.PI / 2;
    const [a, b] = [polar(start, heading, near), polar(start, heading, far)];
    return [
        polar(a, left, width / 2),
        polar(b, left, width / 2),
        polar(b, left, -width / 2),
        polar(a, left, -width / 2),
    ];
};

/**
 * A straight flight of steps in any direction, climbing or descending from `from` to `to`. Each step is
 * walkable and solid to those beside or below it. Returns where it ends, to put a landing.
 */
export const addFlight = (context: ChunkContext, options: FlightOptions): Flight => {
    const tread = options.tread ?? 0.3;
    const steps = Math.max(1, Math.ceil(Math.abs(options.to - options.from) / maximumRise));
    const rise = (options.to - options.from) / steps;
    const material = options.material ?? 'concrete';
    const support = options.support ?? { kind: 'solid', base: Math.min(options.from, options.to) };
    const descends = options.to < options.from;
    for (let step = 1; step <= steps; step++) {
        const top = options.from + step * rise;
        const outline = stepOutline(options, (step - 1) * tread, step * tread);
        const bottom = support.kind === 'solid' ? support.base : top - (support.thickness ?? 0.32);
        // Going down, the last step is drawn a hair above the floor it lands on, rather than in its plane;
        // a solid one with no height is that floor, and is not drawn at all.
        const drawnTop = top + (descends && step === steps ? 0.002 : 0);
        if (top - bottom > 1e-6)
            context.mesh.prism(material, outline, [bottom, drawnTop], {
                sides: options.sideMaterial ?? material,
                hidden: ['bottom'],
            });
        if (support.kind === 'floating')
            context.mesh.polygon(options.sideMaterial ?? material, outline, bottom, 'down');
        const wet = options.wet === true && top < worldConfig.waterLevel;
        context.addFloorPolygon(
            outline.map(([x, z]): Vec3 => [x, top, z]),
            wet,
        );
        context.addPolygonCollider(outline, { bottom, top: top - 0.02 });
    }
    const length = steps * tread;
    const lowest = Math.min(options.from, options.to);
    if (lowest + 0.1 < 2.3 || support.kind === 'solid')
        context.placement.reserve(expandRect(boundsOf(stepOutline(options, -0.6, length + 0.6)), 0.2));
    const [low, high] = [options.from + rise, options.to];
    const sides: [GuardOptions | false | undefined, number][] = [
        [options.left, 1],
        [options.right, -1],
    ];
    for (const [guard, sign] of sides) {
        if (guard === false) continue;
        const edge = (distance: number) =>
            polar(
                polar(options.start, options.heading, distance),
                options.heading - (sign * Math.PI) / 2,
                options.width / 2 - 0.05,
            );
        addEdgeGuard(context, edge(0), edge(length), [low, high], guard ?? {});
    }
    return { end: polar(options.start, options.heading, length), length, steps };
};

export type SpiralOptions = {
    center: Vec2;
    /** Radius of the central post, or of the open well the stair winds around. */
    inner: number;
    outer: number;
    /** Angle of the first step's leading edge, and how far the stair turns (its sign sets the direction). */
    startAngle: number;
    sweep: number;
    from: number;
    to: number;
    material?: MaterialKey;
    thickness?: number;
    /** A post filling the middle, of this material; without it the middle is an open well, guarded. */
    post?: MaterialKey;
    guard?: GuardOptions;
};

const wedge = (center: Vec2, [inner, outer]: Vec2, [a0, a1]: Vec2): Vec2[] => {
    const outerSteps = 3;
    const arc = Array.from({ length: outerSteps + 1 }, (_, index) =>
        polar(center, a0 + ((a1 - a0) * index) / outerSteps, outer),
    );
    return [polar(center, a0, inner), ...arc, polar(center, a1, inner)];
};

/**
 * A spiral stair winding round a post or an open well, from `from` up (or down) to `to`. It may turn
 * more than once, as long as each turn clears a head. Returns the angle its last step ends at.
 */
export const addSpiralStair = (context: ChunkContext, options: SpiralOptions): number => {
    const { center, inner, outer, startAngle, sweep } = options;
    const middle = (inner + outer) / 2;
    const byTread = Math.ceil(Math.abs(sweep * middle) / 0.32);
    const byRise = Math.ceil(Math.abs(options.to - options.from) / maximumRise);
    const steps = Math.max(byTread, byRise);
    const turn = sweep / steps;
    const rise = (options.to - options.from) / steps;
    const material = options.material ?? 'concrete';
    const thickness = options.thickness ?? 0.28;
    for (let step = 1; step <= steps; step++) {
        const top = options.from + step * rise;
        // Each step reaches a little under the next; the last stops where the stair does, at its landing.
        const overlap = step < steps ? turn * 0.04 : 0;
        const angles: Vec2 = [startAngle + (step - 1) * turn, startAngle + step * turn + overlap];
        const outline = wedge(center, [inner, outer], angles);
        context.mesh.prism(material, outline, [top - thickness, top]);
        context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, top, z]));
        context.addPolygonCollider(outline, { bottom: top - thickness, top: top - 0.02 });
        const [a, b] = [polar(center, angles[0], outer - 0.04), polar(center, angles[0] + turn, outer - 0.04)];
        addEdgeGuard(context, a, b, [top, top + rise], options.guard ?? {});
        if (!options.post) {
            const [c, d] = [polar(center, angles[0], inner + 0.04), polar(center, angles[0] + turn, inner + 0.04)];
            addEdgeGuard(context, c, d, [top, top + rise], options.guard ?? {});
        }
    }
    if (options.post) {
        const bottom = Math.min(options.from, options.to);
        context.mesh.cylinder(options.post, center, inner, [bottom, Math.max(options.from, options.to) + 1.1], {
            segments: 20,
        });
        context.addCircleCollider(center, inner);
    }
    return startAngle + sweep;
};

export type WellStairOptions = {
    width: number;
    from: number;
    to: number;
    material?: MaterialKey;
    sideMaterial?: MaterialKey;
    guard?: GuardOptions;
    /** Floating flights show a stepped soffit; solid ones fill down to `to`. */
    floating?: boolean;
    /** The wall the first flight runs along: 0 north (the default), 1 east, 2 south, 3 west. */
    firstWall?: number;
};

/** Distance along each wall of `rect` and inward from it, as a point, going round north, east, south, west. */
const wallFrame = (rect: Rect, side: number) => {
    const lengths = [rect.x1 - rect.x0, rect.z1 - rect.z0];
    const point = (along: number, inward: number): Vec2 =>
        [
            [rect.x0 + along, rect.z0 + inward],
            [rect.x1 - inward, rect.z0 + along],
            [rect.x1 - along, rect.z1 - inward],
            [rect.x0 + inward, rect.z1 - along],
        ][side] as Vec2;
    return { point, length: lengths[side % 2], heading: (side * Math.PI) / 2 };
};

/** The landing in the corner where a well stair's flight along `wall` turns, guarded on its open side. */
const addCornerLanding = (
    context: ChunkContext,
    wall: ReturnType<typeof wallFrame>,
    arrived: number,
    height: number,
    options: WellStairOptions,
): void => {
    const { width } = options;
    const landing = [
        wall.point(arrived, 0),
        wall.point(wall.length, 0),
        wall.point(wall.length, width),
        wall.point(arrived, width),
    ];
    addSlab(context, landing, height, { material: options.material, sideMaterial: options.sideMaterial, guard: false });
    if (arrived < wall.length - width - 0.05)
        addEdgeGuard(
            context,
            wall.point(arrived, width - 0.05),
            wall.point(wall.length - width, width - 0.05),
            height,
            options.guard ?? {},
        );
};

type WellFlight = { wall: number; startAlong: number; from: number; to: number; last: boolean };

/** The flights of a well stair, as {@link addWellStair} builds them, each on the wall it runs along. */
const planWellStair = (rect: Rect, options: WellStairOptions): WellFlight[] => {
    const { width } = options;
    const direction = Math.sign(options.to - options.from);
    const flights: WellFlight[] = [];
    let height = options.from;
    for (let turn = 0; Math.abs(options.to - height) > 1e-6 && turn < 12; turn++) {
        const wall = ((options.firstWall ?? 0) + turn) % 4;
        const startAlong = turn === 0 ? 0 : width;
        const room = Math.floor((wallFrame(rect, wall).length - width - startAlong) / 0.3);
        const needed = Math.ceil(Math.abs(options.to - height) / maximumRise);
        const last = Math.min(room, needed) >= needed;
        const next = last ? options.to : height + direction * Math.min(room, needed) * maximumRise * 0.95;
        flights.push({ wall, startAlong, from: height, to: next, last });
        height = next;
    }
    return flights;
};

/**
 * The wall (0 north, 1 east, 2 south, 3 west) a well stair in `rect` must start along for its last
 * flight to end against the wall `before`: the wall at its foot then has no flight low down.
 */
export const wellStairStartFor = (rect: Rect, options: WellStairOptions, before: number): number =>
    [0, 1, 2, 3].find((firstWall) => {
        const flights = planWellStair(rect, { ...options, firstWall });
        return (flights[flights.length - 1].wall + 1) % 4 === before;
    }) ?? (before + 2) % 4;

/**
 * Where along the closed outline of `rect` from its north-west corner (north, east, south, west) a well
 * stair starting along `firstWall` is stepped onto from the floor: the last `width` before that wall.
 */
export const wellStairEntry = (rect: Rect, firstWall: number, width: number): Vec2 => {
    const lengths = [rect.x1 - rect.x0, rect.z1 - rect.z0, rect.x1 - rect.x0, rect.z1 - rect.z0];
    const start =
        lengths.slice(0, firstWall).reduce((sum, length) => sum + length, 0) || lengths[0] * 2 + lengths[1] * 2;
    return [start - width, start];
};

/**
 * A stair winding round the inside walls of the well `rect`, from `from` at the start of one wall (the
 * north wall's west end unless `firstWall` says another), along the walls in turn clockwise from above,
 * with a landing at each corner, until it reaches `to`. Its open side is guarded. Returns where it ends.
 */
export const addWellStair = (context: ChunkContext, rect: Rect, options: WellStairOptions): Vec2 => {
    const { width } = options;
    let end: Vec2 = [rect.x0, rect.z0];
    for (const { wall: side, startAlong, from, to, last } of planWellStair(rect, options)) {
        const wall = wallFrame(rect, side);
        const flight = addFlight(context, {
            start: wall.point(startAlong, width / 2),
            heading: wall.heading,
            width,
            from,
            to,
            material: options.material,
            sideMaterial: options.sideMaterial,
            support:
                options.floating === false
                    ? { kind: 'solid', base: Math.min(options.from, options.to) }
                    : { kind: 'floating' },
            left: false,
            right: options.guard ?? {},
        });
        end = flight.end;
        if (!last) addCornerLanding(context, wall, startAlong + flight.length, to, options);
    }
    return end;
};

export type SwitchbackOptions = {
    /** The middle of the first flight's foot, and the way it climbs. */
    start: Vec2;
    heading: number;
    width: number;
    /** Floor heights at the foot, at the half landing and at the head of the second flight. */
    heights: Vec3;
    /** The well between the two flights. */
    gap?: number;
    /** 1 puts the second flight on the first one's right, -1 on its left. */
    hand?: 1 | -1;
    material?: MaterialKey;
    sideMaterial?: MaterialKey;
    guard?: GuardOptions;
};

/**
 * Two floating flights doubling back over a half landing, the second beside the first across a narrow
 * well, both guarded on every open side. Returns the head of the second flight and the way it faces.
 */
export const addSwitchback = (context: ChunkContext, options: SwitchbackOptions): { end: Vec2; heading: number } => {
    const { width, heading } = options;
    const gap = options.gap ?? 0.5;
    const side = heading + (options.hand ?? 1) * (Math.PI / 2);
    const [foot, half, head] = options.heights;
    const guard = options.guard ?? {};
    const flight = (start: Vec2, towards: number, from: number, to: number) =>
        addFlight(context, {
            start,
            heading: towards,
            width,
            from,
            to,
            material: options.material,
            sideMaterial: options.sideMaterial,
            support: { kind: 'floating', thickness: 0.4 },
            left: guard,
            right: guard,
        });
    const first = flight(options.start, heading, foot, half);
    const landing = orientedRect(polar(first.end, side, (width + gap) / 2), heading, width + 0.4, width * 2 + gap);
    addSlab(context, landing, half, {
        thickness: 0.4,
        material: options.material,
        sideMaterial: options.sideMaterial,
        guard,
        openEdges: [3],
    });
    addEdgeGuard(context, polar(first.end, side, width / 2), polar(first.end, side, width / 2 + gap), half, guard);
    const second = flight(polar(first.end, side, width + gap), heading + Math.PI, half, head);
    return { end: second.end, heading: heading + Math.PI };
};
