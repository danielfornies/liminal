import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { expandRect } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addEdgeGuard, addSlab, type GuardOptions, orientedRect, polar } from './organic';

/** The steepest rise of one step, in metres: every flight splits its climb into steps no taller. */
const maximumRise = 0.18;

/**
 * How a stair is made, beyond its outline: `block` steps of solid mass; `nosed` the same with a strip of
 * `trim` along each nosing; `runner` with a carpet of `trim` down the middle of treads and risers; `open`
 * thin treads between two stringers of `trim`, the risers left open; `spine` thin treads on one beam of
 * `trim` down the middle; `cantilever` thick slabs with nothing under them, as if held by the wall. The
 * forms with open risers float above the floor whatever their support, and the space under them shows.
 */
export type StairForm = 'block' | 'nosed' | 'runner' | 'open' | 'spine' | 'cantilever';

export type StairFinish = {
    form?: StairForm;
    /** The treads' walking surface, when it differs from the stair's material. */
    tread?: MaterialKey;
    /** Nosings, the runner, stringers or the spine. */
    trim?: MaterialKey;
    /** Under a floating block stair: following each step (`stepped`, the default), or one smooth slope. */
    soffit?: 'stepped' | 'raked';
};

/** Whether a form's risers are open, so it is drawn as treads in the air rather than as mass. */
const isSkeletal = (form: StairForm): boolean => form === 'open' || form === 'spine' || form === 'cantilever';

/** Keeps the part of a polygon in the (along, height) plane between heights `low` and `high`. */
const clipHeights = (polygon: readonly Vec2[], low: number, high: number): Vec2[] => {
    const clip = (points: readonly Vec2[], keep: (y: number) => boolean, bound: number): Vec2[] =>
        points.flatMap((point, index) => {
            const next = points[(index + 1) % points.length];
            const out: Vec2[] = keep(point[1]) ? [point] : [];
            if (keep(point[1]) !== keep(next[1])) {
                const t = (bound - point[1]) / (next[1] - point[1]);
                out.push([point[0] + (next[0] - point[0]) * t, bound]);
            }
            return out;
        });
    return clip(
        clip(polygon, (y) => y >= low, low),
        (y) => y <= high,
        high,
    );
};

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
    finish?: StairFinish;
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
 * What a flight carries beyond its steps, drawn along it: nosings, a runner, stringers, a spine, a raked
 * soffit. Lines along the flight run through its nosings (`c` 1 climbing, 0 descending) or its throats
 * (the other way round), as `from + rise * (along / tread + c)`.
 */
const addFlightDetail = (
    context: ChunkContext,
    options: FlightOptions,
    {
        tread,
        steps,
        rise,
        form,
        raked,
    }: { tread: number; steps: number; rise: number; form: StairForm; raked: boolean },
): void => {
    const { width, from, to } = options;
    const finish = options.finish ?? {};
    const material = options.material ?? 'concrete';
    const trim = finish.trim ?? options.sideMaterial ?? material;
    const climbs = to > from;
    const length = steps * tread;
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    const line = (along: number, c: number) => from + rise * (along / tread + c);
    const nosing = (along: number) => line(along, climbs ? 1 : 0);
    const throat = (along: number) => line(along, climbs ? 0 : 1);
    /** A band below `upper` and above `lower`, the whole flight long, clipped to the floors at its ends. */
    const band = (upper: (along: number) => number, lower: (along: number) => number, top: number): Vec2[] =>
        clipHeights(
            [
                [0, lower(0)],
                [0, upper(0)],
                [length, upper(length)],
                [length, lower(length)],
            ],
            low,
            top,
        );
    // Local frame: z runs up the flight from its start, x to its left.
    const placement = { position: options.start, turns: 0 as const, pose: { yaw: Math.PI / 2 - options.heading } };
    context.mesh.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        for (let step = 1; step <= steps; step++) {
            const top = from + step * rise;
            const near = (step - 1) * tread;
            // The edge the step drops from: its near edge climbing, its far edge going down.
            const edge = climbs ? near : near + tread;
            const toward = climbs ? 1 : -1;
            // Going down, the last tread is the floor it lands on, with no edge to mark.
            if (form === 'nosed' && (climbs || step < steps)) {
                const [z0, z1] = climbs ? [edge - 0.01, edge + 0.05] : [edge - 0.05, edge + 0.01];
                mesh.box(trim, [-half + 0.02, top - 0.035, z0], [half - 0.02, top + 0.006, z1], ['bottom']);
            } else if (form === 'runner') {
                const runner = Math.min(half - 0.12, Math.max(0.4, half * 0.7));
                mesh.box(trim, [-runner, top - 0.01, near], [runner, top + 0.008, near + tread], ['bottom']);
                if (Math.abs(rise) > 1e-6 && (climbs || step < steps)) {
                    const [riserLow, riserHigh] = climbs ? [top - rise, top] : [top + rise, top];
                    const z = edge - toward * 0.008;
                    mesh.box(trim, [-runner, riserLow, Math.min(z, edge)], [runner, riserHigh, Math.max(z, edge)]);
                }
            } else if (form === 'spine') {
                const under = top - 0.055;
                mesh.box(trim, [-0.13, under - 0.08, near + 0.05], [0.13, under, near + tread - 0.05], ['top']);
            }
        }
        if (form === 'open') {
            const outline = band(
                (along) => nosing(along) + 0.05,
                (along) => throat(along) - 0.12,
                high + 0.05,
            );
            for (const range of [
                [half - 0.06, half],
                [-half, -half + 0.06],
            ] satisfies Vec2[])
                mesh.extrudeSide(trim, outline, range);
        } else if (form === 'spine') {
            const outline = band(
                (along) => throat(along) - 0.055,
                (along) => throat(along) - 0.33,
                high - 0.055,
            );
            mesh.extrudeSide(trim, outline, [-0.1, 0.1]);
        } else if (raked) {
            const support = options.support;
            const thickness = support?.kind === 'floating' ? (support.thickness ?? 0.32) : 0.32;
            const waist = Math.max(0.16, thickness - Math.abs(rise) / 2);
            const outline = band(
                (along) => throat(along),
                (along) => throat(along) - waist,
                high,
            );
            mesh.extrudeSide(options.sideMaterial ?? material, outline, [-half, half]);
        }
    });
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
    const body = options.sideMaterial ?? material;
    const support = options.support ?? { kind: 'solid', base: Math.min(options.from, options.to) };
    const descends = options.to < options.from;
    const finish = options.finish ?? {};
    const form = finish.form ?? 'block';
    const skeletal = isSkeletal(form);
    const treadTop = finish.tread ?? material;
    const raked = !skeletal && support.kind === 'floating' && finish.soffit === 'raked';
    for (let step = 1; step <= steps; step++) {
        const top = options.from + step * rise;
        const outline = stepOutline(options, (step - 1) * tread, step * tread);
        const thickness = support.kind === 'floating' ? (support.thickness ?? 0.32) : 0.32;
        const bottom = support.kind === 'solid' && !skeletal ? support.base : top - thickness;
        // Going down, the last step is drawn a hair above the floor it lands on, rather than in its plane;
        // a solid one with no height is that floor, and is not drawn at all.
        const drawnTop = top + (descends && step === steps ? 0.002 : 0);
        if (skeletal) {
            const slab = form === 'cantilever' ? 0.09 : 0.055;
            const inset = form === 'open' ? 0.06 : 0;
            const narrowed = inset ? { ...options, width: options.width - inset * 2 } : options;
            context.mesh.prism(treadTop, stepOutline(narrowed, (step - 1) * tread, step * tread), [
                drawnTop - slab,
                drawnTop,
            ]);
        } else if (raked) {
            context.mesh.prism(treadTop, outline, [top - Math.abs(rise), drawnTop], {
                sides: body,
                hidden: ['bottom'],
            });
        } else {
            if (top - bottom > 1e-6)
                context.mesh.prism(treadTop, outline, [bottom, drawnTop], { sides: body, hidden: ['bottom'] });
            if (support.kind === 'floating') context.mesh.polygon(body, outline, bottom, 'down');
        }
        const wet = options.wet === true && top < worldConfig.waterLevel;
        context.addFloorPolygon(
            outline.map(([x, z]): Vec3 => [x, top, z]),
            wet,
        );
        context.addPolygonCollider(outline, { bottom, top: top - 0.02 });
    }
    if (form !== 'block' || raked) addFlightDetail(context, options, { tread, steps, rise, form, raked });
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
    /** Thin treads for the open forms, a nosing strip for `nosed`; other forms are drawn as blocks. */
    finish?: StairFinish;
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
    const finish = options.finish ?? {};
    const form = finish.form ?? 'block';
    const skeletal = isSkeletal(form);
    const thickness = options.thickness ?? (skeletal ? (form === 'cantilever' ? 0.1 : 0.06) : 0.28);
    const climbs = options.to > options.from;
    for (let step = 1; step <= steps; step++) {
        const top = options.from + step * rise;
        // Each step reaches a little under the next; the last stops where the stair does, at its landing.
        const overlap = step < steps ? turn * 0.04 : 0;
        const angles: Vec2 = [startAngle + (step - 1) * turn, startAngle + step * turn + overlap];
        const outline = wedge(center, [inner, outer], angles);
        context.mesh.prism(finish.tread ?? material, outline, [top - thickness, top], { sides: material });
        if (form === 'nosed') {
            const edge = climbs ? angles[0] : startAngle + step * turn;
            const strip = (Math.sign(turn) * (climbs ? 1 : -1) * 0.05) / middle;
            const outlineOfNosing = wedge(center, [inner + 0.02, outer - 0.02], [edge, edge + strip]);
            context.mesh.prism(finish.trim ?? material, outlineOfNosing, [top - 0.035, top + 0.006], {
                hidden: ['bottom'],
            });
        }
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
    finish?: StairFinish;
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
    addSlab(context, landing, height, {
        material: options.finish?.tread ?? options.material,
        sideMaterial: options.sideMaterial,
        guard: false,
    });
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
            finish: options.finish,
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
    finish?: StairFinish;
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
    // Free-standing, its flights have no wall to hang cantilevered treads from: they sit on a spine instead.
    const finish: StairFinish | undefined =
        options.finish?.form === 'cantilever' ? { ...options.finish, form: 'spine' } : options.finish;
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
            finish,
        });
    const first = flight(options.start, heading, foot, half);
    const landing = orientedRect(polar(first.end, side, (width + gap) / 2), heading, width + 0.4, width * 2 + gap);
    addSlab(context, landing, half, {
        thickness: 0.4,
        material: options.finish?.tread ?? options.material,
        sideMaterial: options.sideMaterial,
        guard,
        openEdges: [3],
    });
    addEdgeGuard(context, polar(first.end, side, width / 2), polar(first.end, side, width / 2 + gap), half, guard);
    const second = flight(polar(first.end, side, width + gap), heading + Math.PI, half, head);
    return { end: second.end, heading: heading + Math.PI };
};
