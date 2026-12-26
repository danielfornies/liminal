import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { expandRect } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addEdgeGuard, addSlab, type GuardOptions, orientedRect, polar } from './organic';
import { addSpiralGuard, addWallHandrail } from './spiralGuards';
import type { FormFrame, StepPlace } from './stairFormKit';
import { isSignatureForm, type SignatureForm, signatureForms } from './stairForms';

/** The steepest rise of one step, in metres: every flight splits its climb into steps no taller. */
const maximumRise = 0.18;

/** How many steps a flight climbing `rise` metres takes. */
export const stepCount = (rise: number): number => Math.max(1, Math.ceil(Math.abs(rise) / maximumRise));

/** How far a straight flight climbing `rise` metres runs, on treads `tread` deep. */
export const flightLength = (rise: number, tread = 0.3): number => stepCount(rise) * tread;

/**
 * How a stair is made, beyond its outline: `block` steps of solid mass; `nosed` the same with a strip of
 * `trim` along each nosing; `runner` with a carpet of `trim` down the middle of treads and risers; `boxed`
 * solid steps held between two closed strings of `trim` standing proud of the nosings; `hewn` solid steps
 * cut by hand, their nosings never quite square or in line; `open` thin treads between two stringers of
 * `trim`, the risers left open; `sawtooth` thin treads laid on two stringers of `trim` cut to the steps'
 * profile; `spine` thin treads on one beam of `trim` down the middle; `cantilever` thick slabs with
 * nothing under them, as if held by the wall. The forms with open risers float above the floor whatever
 * their support, and the space under them shows.
 *
 * Some forms belong to one kind of place:
 * - `monolith`: solid steps sunk between massive cheeks, a seam of `trim` light along each cheek and at
 *   the foot of every riser (the megastructure);
 * - `bullnose`: solid steps whose nosings round over like a pool's edge, in `trim` (the baths);
 * - `slatted`: treads of spaced slats like a sauna bench, between stringers of `trim` (the sauna, timber);
 * - `curtail`: nosed steps on a bottom step that sweeps out round both ends (the grand halls);
 * - and every {@link SignatureForm}, each drawn in `stairFormsBuilt.ts` or `stairFormsOutdoors.ts`.
 */
export type StairForm =
    | 'block'
    | 'nosed'
    | 'runner'
    | 'boxed'
    | 'hewn'
    | 'open'
    | 'sawtooth'
    | 'spine'
    | 'cantilever'
    | 'monolith'
    | 'bullnose'
    | 'slatted'
    | 'curtail'
    | SignatureForm;

/**
 * How a stair that doubles back or rounds a corner turns: on a flat `landing`, on a fan of `winders`
 * round a newel post, or (where it turns in the open) on a landing `rounded` at its far end.
 */
export type StairTurn = 'landing' | 'winders' | 'rounded';

export type StairFinish = {
    form?: StairForm;
    /** The treads' walking surface, when it differs from the stair's material. */
    tread?: MaterialKey;
    /** Nosings, the runner, stringers or the spine. */
    trim?: MaterialKey;
    /** Under a floating block stair: following each step (`stepped`, the default), or one smooth slope. */
    soffit?: 'stepped' | 'raked';
    turn?: StairTurn;
};

/** Whether a form's risers are open, so it is drawn as treads in the air rather than as mass. */
const isSkeletal = (form: StairForm): boolean =>
    isSignatureForm(form)
        ? signatureForms[form].body === 'skeletal'
        : form === 'open' || form === 'sawtooth' || form === 'spine' || form === 'cantilever' || form === 'slatted';

/** Whether a form marks each nosing with a strip of its trim. */
const isNosed = (form: StairForm): boolean =>
    form === 'nosed' || form === 'curtail' || (isSignatureForm(form) && signatureForms[form].nosed === true);

/** The thickness of a skeletal form's treads. */
const slabOf = (form: StairForm): number => (form === 'cantilever' ? 0.09 : form === 'slatted' ? 0.045 : 0.055);

const isCarpeted = (form: StairForm | undefined): boolean =>
    form === 'runner' || (form !== undefined && isSignatureForm(form) && signatureForms[form].carpeted === true);

/** How a finish turns, given the form it turns in: a runner is not carpeted round winders, so it lands. */
const turnOf = (finish: StairFinish | undefined): StairTurn =>
    finish?.turn === 'winders' && isCarpeted(finish.form) ? 'landing' : (finish?.turn ?? 'landing');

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
    /** How many steps it takes, for a flight that is part of a longer one; else as many as its climb asks. */
    steps?: number;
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
 * A flight's lines and sizes in its own frame, where z runs up the flight from its start and x to its
 * left. Lines along it run through its nosings (`c` 1 climbing, 0 descending) or its throats (the other
 * way round), as `from + rise * (along / tread + c)`.
 */
const flightFrame = (options: FlightOptions, tread: number, steps: number, rise: number) => {
    const { from, to } = options;
    const climbs = to > from;
    const length = steps * tread;
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    const line = (along: number, c: number) => from + rise * (along / tread + c);
    const material = options.material ?? 'concrete';
    return {
        tread,
        steps,
        rise,
        climbs,
        length,
        low,
        high,
        half: options.width / 2,
        material,
        trim: options.finish?.trim ?? options.sideMaterial ?? material,
        nosing: (along: number) => line(along, climbs ? 1 : 0),
        throat: (along: number) => line(along, climbs ? 0 : 1),
        /** A band below `upper` and above `lower`, the whole flight long, clipped to the floors at its ends. */
        band: (upper: (along: number) => number, lower: (along: number) => number, top: number): Vec2[] =>
            clipHeights(
                [
                    [0, lower(0)],
                    [0, upper(0)],
                    [length, upper(length)],
                    [length, lower(length)],
                ],
                low,
                top,
            ),
    };
};

type FlightFrame = ReturnType<typeof flightFrame>;

/** One step's piece of runner: down the middle of its tread and, unless it is the floor, its riser. */
const addRunnerStep = (
    context: ChunkContext,
    frame: FlightFrame,
    { top, near, edge, marked }: { top: number; near: number; edge: number; marked: boolean },
): void => {
    const { half, trim, tread, rise, climbs } = frame;
    const runner = Math.min(half - 0.12, Math.max(0.4, half * 0.7));
    context.mesh.box(trim, [-runner, top - 0.01, near], [runner, top + 0.008, near + tread], ['bottom']);
    if (Math.abs(rise) < 1e-6 || !marked) return;
    const [riserLow, riserHigh] = climbs ? [top - rise, top] : [top + rise, top];
    const z = edge - (climbs ? 1 : -1) * 0.008;
    context.mesh.box(trim, [-runner, riserLow, Math.min(z, edge)], [runner, riserHigh, Math.max(z, edge)]);
};

/** What each step carries: a nosing, its piece of runner, or its saddle on the spine. */
const addStepDetail = (context: ChunkContext, options: FlightOptions, frame: FlightFrame, form: StairForm): void => {
    const { half, trim, tread, steps, rise, climbs } = frame;
    for (let step = 1; step <= steps; step++) {
        const top = options.from + step * rise;
        const near = (step - 1) * tread;
        // The edge the step drops from: its near edge climbing, its far edge going down.
        const edge = climbs ? near : near + tread;
        // Going down, the last tread is the floor it lands on, with no edge to mark.
        const marked = climbs || step < steps;
        // The way off the edge, out over the step below.
        const out = climbs ? -1 : 1;
        if (isNosed(form) && marked) {
            const [z0, z1] = climbs ? [edge - 0.01, edge + 0.05] : [edge - 0.05, edge + 0.01];
            context.mesh.box(trim, [-half + 0.02, top - 0.035, z0], [half - 0.02, top + 0.006, z1], ['bottom']);
        } else if (form === 'bullnose' && marked) {
            // A round lip standing a little proud of the riser, its crown flush with the tread.
            const radius = 0.035;
            const z = edge + out * (0.025 - radius);
            context.mesh.tube(trim, [-half, top - radius + 0.003, z], [half, top - radius + 0.003, z], radius, 8, true);
        } else if (form === 'monolith' && marked) {
            // A line of light where the riser meets the tread below, as if the step hovered over it.
            const foot = top - Math.abs(rise);
            const [z0, z1] = [edge, edge + out * 0.012].sort((a, b) => a - b);
            context.mesh.box(trim, [-half + 0.08, foot, z0], [half - 0.08, foot + 0.022, z1], ['bottom']);
        } else if (form === 'runner') {
            addRunnerStep(context, frame, { top, near, edge, marked });
        } else if (form === 'spine') {
            const under = top - slabOf(form);
            context.mesh.box(trim, [-0.13, under - 0.08, near + 0.05], [0.13, under, near + tread - 0.05], ['top']);
        }
    }
};

/** A pair of stringers with the side outline `outline`, one `across` from the middle each way. */
const addStringers = (context: ChunkContext, trim: MaterialKey, outline: readonly Vec2[], [a, b]: Vec2): void => {
    context.mesh.extrudeSide(trim, outline, [a, b]);
    context.mesh.extrudeSide(trim, outline, [-b, -a]);
};

/** Twice the signed area of an outline. */
const doubledArea = (outline: readonly Vec2[]): number =>
    outline.reduce((sum, [x, y], index) => {
        const [nx, ny] = outline[(index + 1) % outline.length];
        return sum + x * ny - nx * y;
    }, 0);

/**
 * Stringers cut to the steps: a straight band under the throats, and on it a tooth under each tread
 * reaching up to its underside, so each stringer's top follows the steps.
 */
const addSawtoothStringers = (context: ChunkContext, options: FlightOptions, frame: FlightFrame): void => {
    const { steps, tread, rise, low, high, half, throat, band, climbs } = frame;
    const slab = slabOf('sawtooth');
    const range: Vec2 = [half - 0.22, half - 0.12];
    addStringers(
        context,
        frame.trim,
        band(
            (along) => throat(along) - slab,
            (along) => throat(along) - slab - 0.22,
            high,
        ),
        range,
    );
    for (let step = 1; step <= steps; step++) {
        const top = options.from + step * rise - slab;
        const [near, far] = [(step - 1) * tread, step * tread];
        // The tooth's third corner is where the band's top meets the riser below the tread.
        const corner: Vec2 = climbs ? [near, top - rise] : [far, top + rise];
        const tooth = clipHeights([[near, top], [far, top], corner], low, high);
        if (tooth.length >= 3 && Math.abs(doubledArea(tooth)) > 1e-5) addStringers(context, frame.trim, tooth, range);
    }
};

/**
 * Under a floating flight of mass: a raked soffit, if it has one, and closed strings, if it is boxed, or
 * massive cheeks with a seam of light, if it is a monolith.
 */
const addSoffitAndStrings = (
    context: ChunkContext,
    options: FlightOptions,
    frame: FlightFrame,
    { form, raked }: { form: StairForm; raked: boolean },
): void => {
    const { half, high, low, nosing, throat, band } = frame;
    const support = options.support;
    const thickness = support?.kind === 'floating' ? (support.thickness ?? 0.32) : 0.32;
    const waist = Math.max(0.16, thickness - Math.abs(frame.rise) / 2);
    if (raked) {
        const outline = band(throat, (along) => throat(along) - waist, high);
        context.mesh.extrudeSide(options.sideMaterial ?? frame.material, outline, [-half, half]);
    }
    if (form !== 'boxed' && form !== 'monolith') return;
    const below = raked ? waist : thickness;
    const floating = support?.kind === 'floating';
    const underside = (along: number) => (floating ? throat(along) - below - 0.05 : low - 1);
    if (form === 'boxed') {
        // Closed strings standing a hand above the nosings and hiding the soffit's edge below.
        const outline = band((along) => nosing(along) + 0.2, underside, high + 0.2);
        addStringers(context, frame.trim, outline, [half - 0.05, half + 0.03]);
        return;
    }
    // Cheeks of cast mass a knee above the nosings and deep below the soffit, outside the way up.
    const cheek = band(
        (along) => nosing(along) + 0.32,
        (along) => (floating ? throat(along) - below - 0.4 : low - 1),
        high + 0.32,
    );
    addStringers(context, options.sideMaterial ?? frame.material, cheek, [half - 0.03, half + 0.3]);
    const seam = band(
        (along) => nosing(along) + 0.12,
        (along) => nosing(along) + 0.09,
        high + 0.12,
    );
    addStringers(context, frame.trim, seam, [half - 0.04, half - 0.03]);
};

/** What a signature form draws on each step of a flight and along it. */
const addSignature = (context: ChunkContext, options: FlightOptions, frame: FlightFrame, form: SignatureForm): void => {
    const { tread, steps, rise, climbs, low, throat } = frame;
    const { support, start } = options;
    const thickness = support?.kind === 'floating' ? (support.thickness ?? 0.32) : 0.32;
    const floating = support?.kind === 'floating';
    const drawn: FormFrame = {
        ...frame,
        side: options.sideMaterial ?? frame.material,
        under: (along) => (floating ? throat(along) - thickness : low - 0.02),
    };
    const { step: drawStep, flight } = signatureForms[form];
    flight?.(context, drawn);
    if (!drawStep) return;

    for (let index = 1; index <= steps; index++) {
        const top = options.from + index * rise;
        const near = (index - 1) * tread;
        const place: StepPlace = {
            index,
            top,
            foot: top - Math.abs(rise),
            near,
            edge: climbs ? near : near + tread,
            out: climbs ? -1 : 1,
            marked: climbs || index < steps,
            roll: (salt) =>
                hashUnit(Math.round(start[0] * 100), Math.round(start[1] * 100), Math.round(top * 100), index, salt),
        };
        drawStep(context, drawn, place);
    }
};

/**
 * What a flight carries beyond its steps, drawn along it: nosings, a runner, stringers, a spine, a raked
 * soffit.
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
    const frame = flightFrame(options, tread, steps, rise);
    const { half, trim, high, nosing, throat, band } = frame;
    const placement = { position: options.start, turns: 0 as const, pose: { yaw: Math.PI / 2 - options.heading } };
    context.mesh.withFrame(placement, () => {
        if (isSignatureForm(form)) {
            context.mesh.withoutHolding(() =>
                context.mesh.withoutRefinement(() => addSignature(context, options, frame, form)),
            );
            if (raked) addSoffitAndStrings(context, options, frame, { form, raked });
            return;
        }
        addStepDetail(context, options, frame, form);
        if (form === 'open' || form === 'slatted') {
            const outline = band(
                (along) => nosing(along) + 0.05,
                (along) => throat(along) - 0.12,
                high + 0.05,
            );
            addStringers(context, trim, outline, [half - 0.06, half]);
        } else if (form === 'spine') {
            const outline = band(
                (along) => throat(along) - 0.055,
                (along) => throat(along) - 0.33,
                high - 0.055,
            );
            context.mesh.extrudeSide(trim, outline, [-0.1, 0.1]);
        } else if (form === 'sawtooth') {
            addSawtoothStringers(context, options, frame);
        } else {
            addSoffitAndStrings(context, options, frame, { form, raked });
        }
    });
};

/**
 * The outline a hewn step is drawn with: its nosing skewed a little out of square and out of line with
 * the others, and its back reaching under the next step so no gap opens between them. Walking and
 * collision keep to the true outline.
 */
const hewnOutline = (options: FlightOptions, step: number, steps: number, tread: number): Vec2[] => {
    const random = new SeededRandom(
        hash(
            Math.round(options.start[0] * 100),
            Math.round(options.start[1] * 100),
            Math.round(options.heading * 1000),
            Math.round(options.from * 100),
            step,
            'hewn',
        ),
    );
    const skew = () => random.range(-0.07, 0.07);
    const [near, far] = [(step - 1) * tread, step * tread];
    // The edge it drops from; the other reaches under its neighbour, unless that is the landing it meets.
    const climbs = options.to > options.from;
    const tuck = (last: boolean) => (last ? 0 : 0.09);
    const [nearLeft, nearRight] = climbs ? [skew(), skew()] : [-tuck(step === 1), -tuck(step === 1)];
    const [farLeft, farRight] = climbs ? [tuck(step === steps), tuck(step === steps)] : [skew(), skew()];
    const left = options.heading - Math.PI / 2;
    const half = options.width / 2;
    const at = (along: number, side: number) => polar(polar(options.start, options.heading, along), left, side);
    return [at(near + nearLeft, half), at(far + farLeft, half), at(far + farRight, -half), at(near + nearRight, -half)];
};

/** The tread of a step with open risers, `near` metres up the flight: one thin slab, or spaced slats. */
const addOpenTread = (
    context: ChunkContext,
    options: FlightOptions,
    {
        form,
        near,
        tread,
        top,
        material,
    }: { form: StairForm; near: number; tread: number; top: number; material: MaterialKey },
): void => {
    const inset = form === 'open' || form === 'slatted' ? 0.06 : 0;
    const narrowed = inset ? { ...options, width: options.width - inset * 2 } : options;
    const heights: Vec2 = [top - slabOf(form), top];
    if (form !== 'slatted') {
        context.mesh.prism(material, stepOutline(narrowed, near, near + tread), heights);
        return;
    }
    // Slats across the tread with a finger's gap between them, as on a sauna bench.
    const slats = 4;
    const pitch = tread / slats;
    for (let slat = 0; slat < slats; slat++) {
        const from = near + slat * pitch;
        context.mesh.prism(material, stepOutline(narrowed, from + 0.008, from + pitch - 0.008), heights);
    }
};

type StepDrawing = {
    form: StairForm;
    raked: boolean;
    tread: number;
    rise: number;
    steps: number;
    support: NonNullable<FlightOptions['support']>;
};

/** The mass or tread of step `step` of a flight, and its floor and collider. */
const addStep = (context: ChunkContext, options: FlightOptions, step: number, drawing: StepDrawing): void => {
    const { form, raked, tread, rise, steps, support } = drawing;
    const material = options.material ?? 'concrete';
    const body = options.sideMaterial ?? material;
    const treadTop = options.finish?.tread ?? material;
    const skeletal = isSkeletal(form);
    const top = options.from + step * rise;
    const outline = stepOutline(options, (step - 1) * tread, step * tread);
    const thickness = support.kind === 'floating' ? (support.thickness ?? 0.32) : 0.32;
    const bottom = support.kind === 'solid' && !skeletal ? support.base : top - thickness;
    // Going down, the last step is drawn a hair above the floor it lands on, rather than in its plane;
    // a solid one with no height is that floor, and is not drawn at all.
    const drawnTop = top + (options.to < options.from && step === steps ? 0.002 : 0);
    const drawn = form === 'hewn' ? hewnOutline(options, step, steps, tread) : outline;
    if (skeletal) {
        // A signature form with treads of its own draws them with the rest of it (`addSignature`).
        if (!isSignatureForm(form) || !signatureForms[form].ownTreads)
            addOpenTread(context, options, {
                form,
                near: (step - 1) * tread,
                tread,
                top: drawnTop,
                material: treadTop,
            });
    } else if (raked) {
        context.mesh.prism(treadTop, drawn, [top - Math.abs(rise), drawnTop], { sides: body, hidden: ['bottom'] });
    } else {
        if (top - bottom > 1e-6)
            context.mesh.prism(treadTop, drawn, [bottom, drawnTop], { sides: body, hidden: ['bottom'] });
        if (support.kind === 'floating') context.mesh.polygon(body, drawn, bottom, 'down');
    }
    const wet = options.wet === true && top < worldConfig.waterLevel;
    context.addFloorPolygon(
        outline.map(([x, z]): Vec3 => [x, top, z]),
        wet,
    );
    context.addPolygonCollider(outline, { bottom, top: top - 0.02 });
};

/** The guards along a flight's sides, from its first step to its head. */
const addFlightGuards = (context: ChunkContext, options: FlightOptions, length: number, rise: number): void => {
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
        addEdgeGuard(context, edge(0), edge(length), [options.from + rise, options.to], guard ?? {});
    }
};

/**
 * A straight flight of steps in any direction, climbing or descending from `from` to `to`. Each step is
 * walkable and solid to those beside or below it. Returns where it ends, to put a landing.
 */
export const addFlight = (context: ChunkContext, options: FlightOptions): Flight => {
    const tread = options.tread ?? 0.3;
    const steps = options.steps ?? stepCount(options.to - options.from);
    const rise = (options.to - options.from) / steps;
    const support = options.support ?? { kind: 'solid', base: Math.min(options.from, options.to) };
    const form = options.finish?.form ?? 'block';
    const raked = !isSkeletal(form) && support.kind === 'floating' && options.finish?.soffit === 'raked';
    for (let step = 1; step <= steps; step++)
        addStep(context, options, step, { form, raked, tread, rise, steps, support });
    if (form !== 'block' || raked) addFlightDetail(context, options, { tread, steps, rise, form, raked });
    const length = steps * tread;
    const lowest = Math.min(options.from, options.to);
    if (lowest + 0.1 < 2.3 || support.kind === 'solid')
        context.placement.reserve(expandRect(boundsOf(stepOutline(options, -0.6, length + 0.6)), 0.2));
    if (form === 'curtail' && support.kind === 'solid') addCurtail(context, options, { tread, steps, rise, support });
    addFlightGuards(context, options, length, rise);
    return { end: polar(options.start, options.heading, length), length, steps };
};

/**
 * The ears of a curtail step: the lowest step of a grand stair swept out past the flight on both sides in
 * half an ellipse, walkable like the step itself.
 */
const addCurtail = (
    context: ChunkContext,
    options: FlightOptions,
    { tread, steps, rise, support }: { tread: number; steps: number; rise: number; support: { base: number } },
): void => {
    const climbs = options.to > options.from;
    if (!climbs && steps < 2) return;

    // The lowest step standing off the floor: the first climbing, the last but one going down.
    const near = climbs ? 0 : (steps - 2) * tread;
    const top = climbs ? options.from + rise : options.to - rise;
    const left = options.heading - Math.PI / 2;
    const half = options.width / 2;
    const reach = Math.min(0.4, half * 0.4);
    const at = (along: number, side: number) => polar(polar(options.start, options.heading, along), left, side);
    const points = 7;
    for (const sign of [1, -1]) {
        const outline = Array.from({ length: points + 1 }, (_, index): Vec2 => {
            const angle = (index / points) * Math.PI;
            return at(near + tread / 2 - (Math.cos(angle) * tread) / 2, sign * (half + Math.sin(angle) * reach));
        });
        const material = options.material ?? 'concrete';
        context.mesh.prism(options.finish?.tread ?? material, outline, [support.base, top], {
            sides: options.sideMaterial ?? material,
            hidden: ['bottom'],
        });
        context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, top, z]));
        context.addPolygonCollider(outline, { bottom: support.base, top: top - 0.02 });
    }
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
    /**
     * A round wall the stair winds up against, its inner face `radius` from the middle. It stops a body by itself, so
     * the steps' outer edge has no guard: only a handrail of `rail` on brackets from the wall, or nothing.
     */
    wall?: { radius: number; rail?: MaterialKey };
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

/** Points spaced evenly along the open path `path`, `count` + 1 of them from its start to its end, with
 * the path's own corners between them: each run of points from one spaced point to the next. */
const splitPath = (path: readonly Vec2[], count: number): Vec2[][] => {
    const lengths = path
        .slice(1)
        .map((point, index) => Math.hypot(point[0] - path[index][0], point[1] - path[index][1]));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const pointAt = (distance: number): { point: Vec2; segment: number } => {
        let left = distance;
        for (let segment = 0; segment < lengths.length; segment++) {
            if (left <= lengths[segment] + 1e-9 || segment === lengths.length - 1) {
                const t = lengths[segment] > 0 ? Math.min(1, left / lengths[segment]) : 0;
                const [a, b] = [path[segment], path[segment + 1]];
                return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], segment };
            }
            left -= lengths[segment];
        }
        return { point: path[path.length - 1], segment: lengths.length - 1 };
    };
    return Array.from({ length: count }, (_, index) => {
        const start = pointAt((total * index) / count);
        const end = pointAt((total * (index + 1)) / count);
        const corners = path.slice(start.segment + 1, end.segment + 1);
        return [start.point, ...corners, end.point];
    });
};

type WinderOptions = {
    /** The newel the winders fan round. */
    pivot: Vec2;
    /** Their outer edge, from where the flight before them meets it to where the flight after leaves. */
    outer: readonly Vec2[];
    /** Each winder's floor height, in the order they are climbed or descended from the flight before. */
    tops: readonly number[];
    /** The rise of each, signed: positive where they climb. */
    rise: number;
    material?: MaterialKey;
    sideMaterial?: MaterialKey;
    finish?: StairFinish;
    support: { kind: 'solid'; base: number } | { kind: 'floating'; thickness: number };
    /** Guards along the outer edge, or `false` where it is against a wall. */
    guard: GuardOptions | false;
    newel: { radius: number; material?: MaterialKey };
};

/** A strip of `trim` along the radial edge of a winder from its newel out to `ray`, on the side of `other`. */
const addWinderNosing = (
    context: ChunkContext,
    options: WinderOptions,
    { ray, other, top }: { ray: Vec2; other: Vec2; top: number },
): void => {
    const { pivot } = options;
    const length = Math.hypot(ray[0] - pivot[0], ray[1] - pivot[1]);
    const direction = Math.atan2(ray[1] - pivot[1], ray[0] - pivot[0]);
    const normal = direction + Math.PI / 2;
    const facing = Math.sign(Math.cos(normal) * (other[0] - pivot[0]) + Math.sin(normal) * (other[1] - pivot[1]));
    const from = options.newel.radius + 0.02;
    const at = (distance: number, across: number) => polar(polar(pivot, direction, distance), normal, across * facing);
    const strip = [at(from, -0.01), at(length - 0.02, -0.01), at(length - 0.02, 0.05), at(from, 0.05)];
    const trim = options.finish?.trim ?? options.material ?? 'concrete';
    context.mesh.prism(trim, strip, [top - 0.035, top + 0.006], { hidden: ['bottom'] });
};

/** The guard along a winder's outer edge, a little in from it, rising across it as far as the winder does. */
const addWinderGuard = (
    context: ChunkContext,
    { pivot, rise }: WinderOptions,
    edge: readonly Vec2[],
    top: number,
    guard: GuardOptions,
): void => {
    const lengths = edge.slice(1).map((point, i) => Math.hypot(point[0] - edge[i][0], point[1] - edge[i][1]));
    const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
    const inset = (point: Vec2): Vec2 =>
        polar(
            point,
            Math.atan2(pivot[1] - point[1], pivot[0] - point[0]),
            Math.min(0.04, Math.hypot(point[0] - pivot[0], point[1] - pivot[1])),
        );
    let walked = 0;
    for (let i = 0; i < lengths.length; i++) {
        const heights: Vec2 = [top + (rise * walked) / total, top + (rise * (walked + lengths[i])) / total];
        if (lengths[i] >= 0.02) addEdgeGuard(context, inset(edge[i]), inset(edge[i + 1]), heights, guard);
        walked += lengths[i];
    }
};

/** One winder: the wedge from the newel to `edge`, at `top`. */
const addWinder = (context: ChunkContext, options: WinderOptions, edge: readonly Vec2[], top: number): void => {
    const { pivot, support } = options;
    const material = options.material ?? 'concrete';
    const form = options.finish?.form ?? 'block';
    const skeletal = isSkeletal(form);
    const treadTop = options.finish?.tread ?? material;
    const body = skeletal ? treadTop : (options.sideMaterial ?? material);
    const outline = [pivot, ...edge];
    const solidBase = support.kind === 'solid' ? support.base : top - support.thickness;
    const bottom = skeletal ? top - slabOf(form) : solidBase;
    if (top - bottom > 1e-6) context.mesh.prism(treadTop, outline, [bottom, top], { sides: body, hidden: ['bottom'] });
    context.mesh.polygon(body, outline, bottom, 'down');
    if (isNosed(form)) {
        // Along the edge it is stepped onto climbing, or dropped from going down.
        const [first, last] = [edge[0], edge[edge.length - 1]];
        const [ray, other] = options.rise > 0 ? [first, last] : [last, first];
        addWinderNosing(context, options, { ray, other, top });
    }
    context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, top, z]));
    context.addPolygonCollider(outline, { bottom, top: top - 0.02 });
    if (options.guard !== false) addWinderGuard(context, options, edge, top, options.guard);
};

/**
 * Winders: a turn taken in wedge-shaped steps fanning round a newel, rather than on a landing. Each is
 * walkable and solid like a flight's steps, in the flight's form as far as a wedge can take it.
 */
const addWinders = (context: ChunkContext, options: WinderOptions): void => {
    const { pivot, tops, support, newel } = options;
    splitPath(options.outer, tops.length).forEach((edge, index) => {
        addWinder(context, options, edge, tops[index]);
    });
    const base = support.kind === 'solid' ? support.base : Math.min(...tops) - support.thickness;
    const head = Math.max(...tops) + 1.05;
    const material = newel.material ?? options.sideMaterial ?? options.material ?? 'concrete';
    context.mesh.cylinder(material, pivot, newel.radius, [base, head], { segments: 12 });
    context.addCircleCollider(pivot, newel.radius, { bottom: base, top: head });
};

/** A strip of trim along the edge a spiral's step drops from, the step turning from `a0` to `a1`. */
const addSpiralNosing = (context: ChunkContext, options: SpiralOptions, [a0, a1]: Vec2, top: number): void => {
    const { center, inner, outer, material = 'concrete' } = options;
    const climbs = options.to > options.from;
    const edge = climbs ? a0 : a1;
    const strip = (Math.sign(a1 - a0) * (climbs ? 1 : -1) * 0.05) / ((inner + outer) / 2);
    const outline = wedge(center, [inner + 0.02, outer - 0.02], [edge, edge + strip]);
    context.mesh.prism(options.finish?.trim ?? material, outline, [top - 0.035, top + 0.006], { hidden: ['bottom'] });
};

/** A spiral's open edges, as the radius of each: its outer one unless a wall stands there, and round an open well. */
const openEdgesOf = ({ inner, outer, wall, post }: SpiralOptions) => [
    ...(wall ? [] : [{ radius: outer, inset: -0.04 }]),
    ...(post ? [] : [{ radius: inner, inset: 0.04 }]),
];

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
    for (let step = 1; step <= steps; step++) {
        const top = options.from + step * rise;
        // Each step reaches a little under the next; the last stops where the stair does, at its landing.
        const overlap = step < steps ? turn * 0.04 : 0;
        const angles: Vec2 = [startAngle + (step - 1) * turn, startAngle + step * turn + overlap];
        const outline = wedge(center, [inner, outer], angles);
        context.mesh.prism(finish.tread ?? material, outline, [top - thickness, top], { sides: material });
        if (isNosed(form)) addSpiralNosing(context, options, [angles[0], angles[0] + turn], top);
        context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, top, z]));
        context.addPolygonCollider(outline, { bottom: top - thickness, top: top - 0.02 });
        for (const { radius, inset } of openEdgesOf(options)) {
            const [a, b] = [angles[0], angles[0] + turn].map((angle) => polar(center, angle, radius + inset));
            addEdgeGuard(context, a, b, [top, top + rise], { style: 'none' });
        }
    }
    const curve = { center, startAngle, sweep, from: options.from, to: options.to };
    for (const { radius } of openEdgesOf(options))
        addSpiralGuard(context, { ...curve, radius }, steps, options.guard ?? {});
    if (options.wall?.rail) addWallHandrail(context, { ...curve, radius: options.wall.radius }, options.wall.rail);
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

/**
 * The landing in the corner where a well stair's flight along `wall` turns, guarded on its open side:
 * from where the flight arrives to the wall's end, or to `until` where winders take the corner itself.
 */
const addCornerLanding = (
    context: ChunkContext,
    wall: ReturnType<typeof wallFrame>,
    arrived: number,
    height: number,
    options: WellStairOptions,
    until = wall.length,
): void => {
    const { width } = options;
    const landing = [
        wall.point(arrived, 0),
        wall.point(until, 0),
        wall.point(until, width),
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

type WellFlight = {
    wall: number;
    startAlong: number;
    from: number;
    to: number;
    last: boolean;
    /** The winders in the corner after it, each rising `rise` (signed); none where it turns on a landing. */
    winders: number;
    rise: number;
};

/** The flights of a well stair, as {@link addWellStair} builds them, each on the wall it runs along. */
const planWellStair = (rect: Rect, options: WellStairOptions): WellFlight[] => {
    const { width } = options;
    const direction = Math.sign(options.to - options.from);
    const winding = turnOf(options.finish) === 'winders';
    const flights: WellFlight[] = [];
    let height = options.from;
    for (let turn = 0; Math.abs(options.to - height) > 1e-6 && turn < 12; turn++) {
        const wall = ((options.firstWall ?? 0) + turn) % 4;
        const startAlong = turn === 0 ? 0 : width;
        const room = Math.floor((wallFrame(rect, wall).length - width - startAlong) / 0.3);
        const needed = Math.ceil(Math.abs(options.to - height) / maximumRise);
        const last = Math.min(room, needed) >= needed;
        const next = last ? options.to : height + direction * Math.min(room, needed) * maximumRise * 0.95;
        // Winders climb on as the flight did, leaving at least a step for the flight after them.
        const steps = Math.max(1, Math.ceil(Math.abs(next - height) / maximumRise));
        const rise = (next - height) / steps;
        const after = Math.ceil(Math.abs(options.to - next) / maximumRise);
        const fit = Math.min(3, after - 1);
        const winders = winding && !last && Math.abs(rise) > 0.1 && fit >= 2 ? fit : 0;
        flights.push({ wall, startAlong, from: height, to: next, last, winders, rise });
        height = next + winders * rise;
    }
    return flights;
};

/**
 * Where a well stair turns on a landing: the wall (0 north, 1 east, 2 south, 3 west) met there, its first `width` before the
 * landing, and the landing's height. A stair that winds round its corners has none.
 */
export const wellStairTurns = (rect: Rect, options: WellStairOptions): { wall: number; height: number }[] =>
    planWellStair(rect, options)
        .filter(({ last, winders }) => !last && !winders)
        .map(({ wall, to }) => ({ wall: (wall + 1) % 4, height: to }));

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
    for (const { wall: side, startAlong, from, to, last, winders, rise } of planWellStair(rect, options)) {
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
        if (last) continue;
        const arrived = startAlong + flight.length;
        if (!winders) {
            addCornerLanding(context, wall, arrived, to, options);
            continue;
        }
        // Whatever the flight leaves short of the corner is landing; the corner itself winds.
        const corner = wall.length - width;
        if (arrived < corner - 0.001) addCornerLanding(context, wall, arrived, to, options, corner);
        addWinders(context, {
            pivot: wall.point(corner, width),
            outer: [wall.point(corner, 0), wall.point(wall.length, 0), wall.point(wall.length, width)],
            tops: Array.from({ length: winders }, (_, index) => to + rise * (index + 1)),
            rise,
            material: options.material,
            sideMaterial: options.sideMaterial,
            finish: options.finish,
            support:
                options.floating === false
                    ? { kind: 'solid', base: Math.min(options.from, options.to) }
                    : { kind: 'floating', thickness: 0.32 },
            guard: false,
            newel: { radius: 0.09, material: options.finish?.trim ?? options.guard?.material },
        });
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
    /** Its first flight stands solid on the floor under its foot, as one cut from rock does, rather than floating. */
    grounded?: boolean;
};

/** A flight laid from `start` to `end`, climbing through `heights` in steps of `rise`. */
export type FlightRun = { start: Vec2; end: Vec2; heights: Vec2; rise: number };

/** Where a switchback ends and faces, its two flights, and the ground its turn takes. */
export type Switchback = { end: Vec2; heading: number; flights: FlightRun[]; turn: Vec2[] };

/**
 * Where a switchback turns: the middle of the well between its flights where the first one ends, and
 * the ground beyond it that the turn may take, `reach` on along the first flight's heading and `across`
 * to either side.
 */
type SwitchbackTurn = { pivot: Vec2; heading: number; side: number; reach: number; across: number };

/** A point `beyond` the end of the first flight and `aside` towards the second (negative: the first). */
const turnPoint = ({ pivot, heading, side }: SwitchbackTurn, beyond: number, aside: number): Vec2 =>
    polar(polar(pivot, heading, beyond), side, aside);

/** A half landing whose far end is rounded off, its open edge (towards the flights) last. */
const roundedLanding = (turn: SwitchbackTurn): Vec2[] => {
    const { reach, across } = turn;
    const radius = Math.min(reach, across);
    const arc = ([beyond, aside]: Vec2, from: number) =>
        Array.from({ length: 7 }, (_, index) => {
            const angle = from + (index / 6) * (Math.PI / 2);
            return turnPoint(turn, beyond + Math.cos(angle) * radius, aside + Math.sin(angle) * radius);
        });
    const points = [
        turnPoint(turn, 0, -across),
        ...arc([reach - radius, -across + radius], -Math.PI / 2),
        ...arc([reach - radius, across - radius], 0),
        turnPoint(turn, 0, across),
    ];
    return points.filter(
        (point, index) =>
            index === 0 || Math.hypot(point[0] - points[index - 1][0], point[1] - points[index - 1][1]) > 0.01,
    );
};

/**
 * A switchback's turn at `half`: winders at `tops` where it has any, else a half landing, square or
 * rounded at its far end, guarded across the well between the flights.
 */
const addSwitchbackTurn = (
    context: ChunkContext,
    options: SwitchbackOptions & { guard: GuardOptions; gap: number },
    turn: SwitchbackTurn,
    { half, tops, rise }: { half: number; tops: readonly number[]; rise: number },
): Vec2[] => {
    const { finish, guard, gap } = options;
    const common = { material: options.material, sideMaterial: options.sideMaterial, guard };
    if (tops.length) {
        const { reach, across } = turn;
        const outer = [
            turnPoint(turn, 0, -across),
            turnPoint(turn, reach, -across),
            turnPoint(turn, reach, across),
            turnPoint(turn, 0, across),
        ];
        addWinders(context, {
            ...common,
            pivot: turn.pivot,
            outer,
            tops,
            rise,
            finish,
            support: { kind: 'floating', thickness: 0.4 },
            newel: { radius: Math.max(0.1, gap / 2 + 0.02), material: finish?.trim ?? guard.material },
        });
        return outer;
    }
    const outline =
        turnOf(finish) === 'rounded'
            ? roundedLanding(turn)
            : orientedRect(turn.pivot, turn.heading, turn.reach, turn.across * 2);
    addSlab(context, outline, half, {
        ...common,
        thickness: 0.4,
        material: finish?.tread ?? options.material,
        openEdges: [outline.length - 1],
    });
    // Across the end of the well between the flights.
    const [a, b] = [turnPoint(turn, 0, -gap / 2), turnPoint(turn, 0, gap / 2)];
    addEdgeGuard(context, a, b, half, guard);
    return outline;
};

/**
 * Two floating flights doubling back over a half landing, the second beside the first across a narrow
 * well, both guarded on every open side.
 */
export const addSwitchback = (context: ChunkContext, options: SwitchbackOptions): Switchback => {
    const { width, heading } = options;
    const gap = options.gap ?? 0.5;
    const side = heading + (options.hand ?? 1) * (Math.PI / 2);
    const [foot, half, head] = options.heights;
    const guard = options.guard ?? {};
    // Free-standing, its flights have no wall to hang cantilevered treads from: they sit on a spine instead.
    const finish: StairFinish | undefined =
        options.finish?.form === 'cantilever' ? { ...options.finish, form: 'spine' } : options.finish;
    const flights: FlightRun[] = [];
    const flight = (start: Vec2, towards: number, from: number, to: number, grounded = false) => {
        const laid = addFlight(context, {
            start,
            heading: towards,
            width,
            from,
            to,
            material: options.material,
            sideMaterial: options.sideMaterial,
            support: grounded ? { kind: 'solid', base: 0 } : { kind: 'floating', thickness: 0.4 },
            left: guard,
            right: guard,
            finish,
        });
        flights.push({ start, end: laid.end, heights: [from, to], rise: (to - from) / laid.steps });
        return laid;
    };
    // Winders take some steps from the end of each flight and wind them round the turn instead, in the
    // ground the landing would have had and the flights have given up; the head stays where it was.
    const [below, above] = [half - foot, head - half].map((climb) =>
        Math.max(1, Math.ceil(Math.abs(climb) / maximumRise)),
    );
    const fewest = Math.min(below, above);
    const taken = turnOf(finish) !== 'winders' ? 0 : fewest >= 6 ? 3 : fewest >= 4 ? 2 : 0;
    const [riseBelow, riseAbove] = [(half - foot) / below, (head - half) / above];
    const [arrive, leave] = [half - taken * riseBelow, half + taken * riseAbove];
    const first = flight(options.start, heading, foot, arrive, options.grounded);
    const ground = addSwitchbackTurn(
        context,
        { ...options, finish, guard, gap },
        {
            pivot: polar(first.end, side, (width + gap) / 2),
            heading,
            side,
            reach: width + 0.4 + taken * 0.3,
            across: width + gap / 2,
        },
        {
            half,
            tops: [
                ...Array.from({ length: taken }, (_, index) => arrive + riseBelow * (index + 1)),
                ...Array.from({ length: taken }, (_, index) => half + riseAbove * (index + 1)),
            ],
            rise: riseBelow,
        },
    );
    const second = flight(polar(first.end, side, width + gap), heading + Math.PI, leave, head);
    return { end: second.end, heading: heading + Math.PI, flights, turn: ground };
};
