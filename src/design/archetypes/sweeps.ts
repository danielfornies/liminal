import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addBulb, addPendant, ceilingFixture, type FixtureState } from '../../construction/elements/lighting';
import {
    buildSweep,
    rememberedField,
    type Swept,
    type WayField,
    wallNormal,
    windowsAlong,
} from '../../construction/elements/sweep';
import { type LiningRun, runAlong, squareLining } from '../../construction/elements/tunnelFittings';
import { addBoneStack, addCandleLedge, addSkullShelf } from '../../construction/props/catacombProps';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addFlushLight } from '../../construction/props/grandProps';
import { addLockerBank } from '../../construction/props/officeProps';
import { drawPainting } from '../../construction/props/sculptureProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { abstractPaintingSubjects, classicPaintingSubjects } from '../../materials/textures/paintingTexture';
import { boundsOf } from '../../shared/geometry';
import { clamp, smoothstep } from '../../shared/math';
import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { edgeKey } from '../../world/chunkKeys';
import { markPainting } from '../artworks';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { candleBurns } from './catacombKit';
import { fixtureState } from './recipes';

/**
 * Rooms that break the grid: the chunk is solid but for a way swept through it, a corridor that curves
 * from one opening to the next, runs across on the slant, or winds round a core. Several in a row make one
 * long way that bends on through them (see `design/winding.ts`). They are walled in their zone's finish;
 * out of doors the mass is blocks of buildings, so the street itself bends or slants between them.
 */

/** How the way runs: in curves, straight on the slant with mitred bends, or round a core. */
export type WayForm = 'curve' | 'angled' | 'round';

/**
 * The lamps along the way: fittings on the ceiling over its middle, street lamps or bulbs fixed on its walls,
 * or none where daylight comes in.
 */
export type Lamp = 'tube' | 'troffer' | 'pendant' | 'flush' | 'bulb' | 'street' | 'wallBulb' | 'none';

/**
 * What lines the way's walls besides its lamps: paintings hung along a gallery, banks of lockers down a school
 * corridor, or bones stacked and shelved in a catacomb between ledges of candles, its only light.
 */
export type WallDressing = 'paintings' | 'lockers' | 'bones';

/** How a zone sweeps its ways: their forms and odds, how wide they run, and how they are lit. */
type SweepStyle = {
    forms: Partial<Record<WayForm, number>>;
    width: Vec2;
    lamp: Lamp;
    /** Metres between lamps along the way. */
    spacing: number;
    odds: { flickering: number; dead: number };
    /** Out of doors, rows of windows up the mass: how far apart, and how many lit. */
    windows?: { firstFloor: number; storey: number; spacing: number; lit: number };
    /** The bulbs' glow, where the lamp is a bulb. */
    bulb?: MaterialKey;
    dressing?: WallDressing;
    /** Pipes and cables bending with the way along its walls and ceiling, which stands `height` metres up. */
    runs?: (random: SeededRandom, height: number) => readonly LiningRun[];
};

/** An opening the way leads to: where it meets the border, the way in, and how far either side it reaches. */
export type Mouth = { side: Side; entry: Vec2; inward: Vec2; half: number; span: Vec2 };

/**
 * A way laid out: its field, and lines along its middle that join every opening to every other, kept clear
 * and hung with lamps.
 */
export type Plan = { field: WayField; spines: Vec2[][] };

const size = 16;

const inwardOf: Record<Side, Vec2> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };

const pointOn = (side: Side, along: number): Vec2 =>
    ({ n: [along, 0], s: [along, size], w: [0, along], e: [size, along] })[side] as Vec2;

export const add = ([ax, az]: Vec2, [bx, bz]: Vec2, scale = 1): Vec2 => [ax + bx * scale, az + bz * scale];
export const unit = ([x, z]: Vec2): Vec2 => {
    const length = Math.hypot(x, z) || 1;
    return [x / length, z / length];
};
const dot = ([ax, az]: Vec2, [bx, bz]: Vec2) => ax * bx + az * bz;
export const perpendicular = ([x, z]: Vec2): Vec2 => [-z, x];

/** Distance outside `rect`, or less than 0 inside it. */
const boxField =
    (rect: Rect): WayField =>
    ([x, z]) => {
        const [dx, dz] = [Math.max(rect.x0 - x, x - rect.x1), Math.max(rect.z0 - z, z - rect.z1)];
        return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
    };

export const discField =
    (centre: Vec2, radius: number): WayField =>
    ([x, z]) =>
        Math.hypot(x - centre[0], z - centre[1]) - radius;

/** A way along `points`, `halves[i]` either side of each: round at its ends and wherever it bends. */
export const tubeField = (points: readonly Vec2[], halves: readonly number[]): WayField => {
    const reach = expandRect(boundsOf(points), Math.max(...halves) + 1.5);
    const outside = boxField(reach);
    return (point) => {
        const beyond = outside(point);
        if (beyond > 0) return beyond;

        let best = Number.POSITIVE_INFINITY;
        for (let i = 0; i + 1 < points.length; i++) {
            const [a, b] = [points[i], points[i + 1]];
            const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
            const [x, z] = [point[0] - a[0], point[1] - a[1]];
            const t = clamp((x * dx + z * dz) / (dx * dx + dz * dz || 1), 0, 1);
            const distance = Math.hypot(x - dx * t, z - dz * t);
            best = Math.min(best, distance - (halves[i] + (halves[i + 1] - halves[i]) * t));
        }
        return best;
    };
};

/**
 * A way along `points`, `half` either side, straight between them and mitred where it turns. With `gauged`,
 * distances inside it are true to its middle even at the bends, as a tunnel's section needs.
 */
export const mitredField = (points: readonly Vec2[], half: number, gauged = false): WayField => {
    const directions = points.slice(1).map((point, i) => unit([point[0] - points[i][0], point[1] - points[i][1]]));
    const runs = directions.map((direction, i) => ({
        from: points[i],
        to: points[i + 1],
        across: perpendicular(direction),
        start: i === 0 ? direction : unit(add(directions[i - 1], direction)),
        end: i === directions.length - 1 ? direction : unit(add(direction, directions[i + 1])),
    }));
    return (point) => {
        let best = Number.POSITIVE_INFINITY;
        for (const { from, to, across, start, end } of runs) {
            const fromHere: Vec2 = [point[0] - from[0], point[1] - from[1]];
            const toHere: Vec2 = [point[0] - to[0], point[1] - to[1]];
            const aside = Math.abs(dot(fromHere, across)) - half;
            const past = Math.max(-dot(fromHere, start), dot(toHere, end));
            best = Math.min(best, gauged && past <= 0 ? aside : Math.max(aside, past));
        }
        return best;
    };
};

/** A hall of `count` equal sides round `centre`, its corners `radius` out, turned by `turn`. */
const polygonField = (centre: Vec2, radius: number, count: number, turn: number): WayField => {
    const apothem = radius * Math.cos(Math.PI / count);
    const normals = Array.from({ length: count }, (_, k): Vec2 => {
        const angle = turn + (k / count) * Math.PI * 2;
        return [Math.cos(angle), Math.sin(angle)];
    });
    return ([x, z]) => {
        let farthest = Number.NEGATIVE_INFINITY;
        for (const [nx, nz] of normals) farthest = Math.max(farthest, (x - centre[0]) * nx + (z - centre[1]) * nz);
        return farthest - apothem;
    };
};

/** A hall `halves` across and along, its length running along `direction`. */
export const slabField =
    (centre: Vec2, direction: Vec2, [halfLength, halfWidth]: Vec2): WayField =>
    ([x, z]) => {
        const offset: Vec2 = [x - centre[0], z - centre[1]];
        return Math.max(
            Math.abs(dot(offset, direction)) - halfLength,
            Math.abs(dot(offset, perpendicular(direction))) - halfWidth,
        );
    };

/** Every part joined, blended over `blend` metres where they meet so the corners between them round off. */
export const unionOf =
    (parts: readonly WayField[], blend = 0): WayField =>
    (point) => {
        let value = Number.POSITIVE_INFINITY;
        for (const part of parts) {
            const next = part(point);
            if (blend <= 0 || !Number.isFinite(value)) {
                value = Math.min(value, next);
                continue;
            }
            const h = Math.max(blend - Math.abs(value - next), 0) / blend;
            value = Math.min(value, next) - (h * h * blend) / 4;
        }
        return value;
    };

/** `field` with `solid` left standing in it. */
const leaving =
    (field: WayField, solid: WayField): WayField =>
    (point) =>
        Math.max(field(point), -solid(point));

/** Points round a circle, closed. */
const circle = (centre: Vec2, radius: number): Vec2[] =>
    Array.from({ length: 33 }, (_, index): Vec2 => {
        const angle = (index / 32) * Math.PI * 2;
        return [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius];
    });

/** Points along a cubic curve from `a` to `d`, about `step` apart. */
export const curve = (a: Vec2, b: Vec2, c: Vec2, d: Vec2, step = 0.45): Vec2[] => {
    const rough = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]);
    const count = Math.max(4, Math.ceil((rough + Math.hypot(d[0] - c[0], d[1] - c[1])) / step));
    return Array.from({ length: count + 1 }, (_, index) => {
        const t = index / count;
        const s = 1 - t;
        const [wa, wb, wc, wd] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
        return [
            a[0] * wa + b[0] * wb + c[0] * wc + d[0] * wd,
            a[1] * wa + b[1] * wb + c[1] * wc + d[1] * wd,
        ] satisfies Vec2;
    });
};

/**
 * The openings the way must reach. An open edge has no doorway of its own, so the way meets it where the
 * edge itself says, the same from either side, so two such rooms side by side meet in one street.
 */
export const mouthsOf = (context: ChunkContext): Mouth[] => {
    const { coordinates, worldSeed } = context.info;
    return sides.flatMap((side) => {
        const { shape } = context.info.edges[side];
        const span = openSpanOf(shape);
        if (!span) return [];

        let [from, to] = span;
        if (shape.kind === 'open') {
            const key = edgeKey(coordinates, side);
            const middle = 4.5 + hashUnit(hash(worldSeed, 'sweepMouth', key), 1) * 7;
            const half = 1.8 + hashUnit(hash(worldSeed, 'sweepMouth', key), 2) * 1.4;
            [from, to] = [middle - half, middle + half];
        }
        const middle = (from + to) / 2;
        return [
            {
                side,
                entry: pointOn(side, middle),
                inward: inwardOf[side],
                half: (to - from) / 2 + 0.35,
                span: [from, to],
            },
        ];
    });
};

/** The flat-sided bay inside each opening, so the way meets the border square and its jambs stay whole. */
export const bays = (mouths: readonly Mouth[]): WayField[] =>
    mouths.map(({ side, span }) => {
        const along: Vec2 = [Math.max(0, span[0] - 0.35), Math.min(size, span[1] + 0.35)];
        const rect: Rect =
            side === 'n' || side === 's'
                ? { x0: along[0], x1: along[1], z0: side === 'n' ? -1 : size - 0.9, z1: side === 'n' ? 0.9 : size + 1 }
                : { z0: along[0], z1: along[1], x0: side === 'w' ? -1 : size - 0.9, x1: side === 'w' ? 0.9 : size + 1 };
        return boxField(rect);
    });

/** Keeps `point` far enough in that a way `half` wide round it stays clear of the border. */
export const keptIn = ([x, z]: Vec2, half: number): Vec2 => {
    const margin = half + 0.7;
    return [clamp(x, margin, size - margin), clamp(z, margin, size - margin)];
};

/**
 * How a way is laid through a chunk: `half` metres either side of its middle. A `bored` way keeps that width from
 * end to end and well clear of the borders, for a tunnel's lining to go round it; its porches are built apart.
 */
type Gauge = { half: number; bored?: boolean };

/** Metres a bored way keeps from the border besides what any way does. */
const boredClearance = 0.7;

/** Half-widths along a curved way: wide as its mouths at either end, swelling and pinching between. */
const swellingHalves = (context: ChunkContext, count: number, half: number, ends: [number?, number?]): number[] => {
    const { random } = context;
    const swell = random.range(0, 0.3);
    const [waves, phase] = [random.range(1, 2.5), random.range(0, Math.PI * 2)];
    return Array.from({ length: count }, (_, index) => {
        const t = index / Math.max(1, count - 1);
        let width = half * (1 + swell * Math.sin(Math.PI * t * waves + phase));
        if (ends[0] !== undefined) width += Math.max(0, ends[0] - width) * (1 - smoothstep(0, 0.2, t));
        if (ends[1] !== undefined) width += Math.max(0, ends[1] - width) * smoothstep(0.8, 1, t);
        return width;
    });
};

/**
 * Curved ways: between two openings a single sweep, a bow or an S; to three or four, each curls into a
 * round hall from the same hand, like the arms of a pinwheel; from one, it curls away to a round end.
 */
const curvedPlan = (context: ChunkContext, mouths: readonly Mouth[], { half, bored }: Gauge): Plan => {
    const { random } = context;
    const clear = half + (bored ? boredClearance : 0);
    const halvesOf = (count: number, ends: [number?, number?]) =>
        bored ? Array<number>(count).fill(half) : swellingHalves(context, count, half, ends);
    const squared = bored ? [] : bays(mouths);
    const outside = (mouth: Mouth) => add(mouth.entry, mouth.inward, -0.4);
    if (mouths.length === 2) {
        const [a, b] = mouths;
        let [pa, pb] = [add(a.entry, a.inward, random.range(4, 7)), add(b.entry, b.inward, random.range(4, 7))];
        if (dot(a.inward, b.inward) < -0.5) {
            const swing = perpendicular(a.inward);
            const shift = random.range(2.2, 4.5) * (random.chance(0.5) ? 1 : -1);
            [pa, pb] = [add(pa, swing, shift), add(pb, swing, random.chance(0.5) ? shift : -shift)];
        }
        const points = curve(outside(a), keptIn(pa, clear), keptIn(pb, clear), outside(b));
        const halves = halvesOf(points.length, [a.half, b.half]);
        return { field: unionOf([tubeField(points, halves), ...squared], 1.2), spines: [points] };
    }
    const hubRadius = clamp(half * random.range(1.4, 2.2), 2.2, 4.6);
    const hub = keptIn([random.range(5, 11), random.range(5, 11)], hubRadius - 0.4 + (bored ? boredClearance : 0));
    const hand = random.chance(0.5) ? 1 : -1;
    const spines = mouths.map((mouth) => {
        const reach = add(mouth.entry, mouth.inward, random.range(3, 5.5));
        const towards = unit([reach[0] - hub[0], reach[1] - hub[1]]);
        const swirl = add(add(hub, towards, hubRadius * 0.6), perpendicular(towards), hubRadius * 1.1 * hand);
        return curve(outside(mouth), keptIn(reach, clear), keptIn(swirl, clear), add(hub, towards, hubRadius * 0.4));
    });
    const ways = spines.map((points, index) =>
        tubeField(points, halvesOf(points.length, [mouths[index].half, undefined])),
    );
    const field = unionOf([discField(hub, hubRadius), ...ways, ...squared], 1.2);
    // A wide hall keeps a round pier in its middle, which the ways wind round.
    if (hubRadius > 3.2 && random.chance(0.5)) {
        const pier = hubRadius * random.range(0.3, 0.42);
        return {
            field: leaving(field, discField(hub, pier)),
            spines: [...spines, circle(hub, (hubRadius + pier) / 2)],
        };
    }
    return { field, spines: spines.map((points) => [...points, hub]) };
};

/** The sharpest a mitred bend may turn, beyond which its outer corner would run out too far. */
export const sharpestTurn = 1.85;

export const turnsOf = (points: readonly Vec2[]): number[] =>
    points.slice(1, -1).map((point, i) => {
        const [a, b] = [
            unit([point[0] - points[i][0], point[1] - points[i][1]]),
            unit([points[i + 2][0] - point[0], points[i + 2][1] - point[1]]),
        ];
        return Math.acos(clamp(dot(a, b), -1, 1));
    });

/**
 * Angled ways: straight in from each opening, then on the slant, mitred at every bend. Two openings facing
 * each other zigzag between them, perhaps through a hall set askew; three or four meet in a hall of five,
 * six or eight sides turned off the grid. Undefined where a bend would turn back on itself.
 */
const angledPlan = (context: ChunkContext, mouths: readonly Mouth[], { half, bored }: Gauge): Plan | undefined => {
    const { random } = context;
    const clear = half + (bored ? boredClearance : 0);
    const squared = bored ? [] : bays(mouths);
    const outside = (mouth: Mouth) => add(mouth.entry, mouth.inward, -0.6);
    const knee = (mouth: Mouth) => add(mouth.entry, mouth.inward, Math.max(clear + 0.6, random.range(1.2, 3.2)));
    if (mouths.length === 2) {
        const [a, b] = mouths;
        const [ka, kb] = [knee(a), knee(b)];
        const middle: Vec2 = [(ka[0] + kb[0]) / 2, (ka[1] + kb[1]) / 2];
        const run = unit([kb[0] - ka[0], kb[1] - ka[1]]);
        // Square to the grid, the run between them is given a kink so it slants.
        const square = Math.abs(run[0]) > 0.97 || Math.abs(run[1]) > 0.97;
        const kink = square
            ? [keptIn(add(middle, perpendicular(run), random.range(2.4, 4.4) * (random.chance(0.5) ? 1 : -1)), clear)]
            : [];
        const points = [outside(a), ka, ...kink, kb, outside(b)];
        if (turnsOf(points).some((turn) => turn > sharpestTurn)) return undefined;

        const parts = [mitredField(points, half, bored), ...squared];
        const leg = kink.length ? [ka, kink[0]] : [ka, kb];
        const direction = unit([leg[1][0] - leg[0][0], leg[1][1] - leg[0][1]]);
        const hallCentre: Vec2 = [(leg[0][0] + leg[1][0]) / 2, (leg[0][1] + leg[1][1]) / 2];
        const hallHalves: Vec2 = [random.range(2.6, 4.2), half + random.range(1, 2.2)];
        const hall = slabField(hallCentre, direction, hallHalves);
        const fits = [-1, 1].every((u) =>
            [-1, 1].every((v) => {
                const corner = add(
                    add(hallCentre, direction, u * hallHalves[0]),
                    perpendicular(direction),
                    v * hallHalves[1],
                );
                return corner.every((value) => value > 0.8 + clear - half && value < size - 0.8 - clear + half);
            }),
        );
        if (random.chance(0.45) && fits) parts.push(hall);
        return { field: unionOf(parts), spines: [points.slice(1, -1)] };
    }
    const count = random.pick([5, 6, 8] as const);
    const radius = clamp(half * random.range(1.5, 2.3), 2.4, 4.8);
    const hub = keptIn([random.range(5.5, 10.5), random.range(5.5, 10.5)], radius - 0.6 + (bored ? boredClearance : 0));
    const legs = mouths.map((mouth) => [outside(mouth), knee(mouth), hub]);
    if (legs.some((points) => turnsOf(points).some((turn) => turn > sharpestTurn))) return undefined;

    const turn = random.range(0, Math.PI * 2);
    const parts = [
        polygonField(hub, radius, count, turn),
        ...legs.map((points) => mitredField(points, half, bored)),
        ...squared,
    ];
    return { field: unionOf(parts), spines: legs.map((points) => points.slice(1)) };
};

/**
 * A round hall with a solid core: a ring of corridor round a great drum, or a rotunda round a pier, the
 * ways coming in to it straight from every opening.
 */
const roundPlan = (context: ChunkContext, mouths: readonly Mouth[], { half, bored }: Gauge): Plan => {
    const { random } = context;
    const margin = bored ? 0.7 + boredClearance : 0.7;
    const centre: Vec2 = [8 + random.range(-1, 1), 8 + random.range(-1, 1)];
    const radius = Math.min(random.range(4.6, 6.4), ...centre.map((value) => Math.min(value, size - value) - margin));
    const core = random.chance(0.5) ? Math.max(1.2, radius - half * 2) : radius * random.range(0.28, 0.42);
    const ways = mouths.map((mouth) =>
        tubeField([add(mouth.entry, mouth.inward, -0.4), centre], [bored ? half : mouth.half, half]),
    );
    const field = leaving(
        unionOf([discField(centre, radius), ...ways, ...(bored ? [] : bays(mouths))], 1),
        discField(centre, core),
    );
    const spines = [circle(centre, (radius + core) / 2), ...mouths.map((mouth) => [mouth.entry, centre])];
    return { field, spines };
};

/** The way for the chunk, in a form drawn from the zone's odds, curving where an angled way will not fit. */
export const planWay = (context: ChunkContext, forms: SweepStyle['forms'], gauge: Gauge): Plan => {
    const mouths = mouthsOf(context);
    const form = context.random.weighted(forms);
    const { field, spines } =
        form === 'round'
            ? roundPlan(context, mouths, gauge)
            : (form === 'angled' && angledPlan(context, mouths, gauge)) || curvedPlan(context, mouths, gauge);
    return { field: rememberedField(field), spines };
};

/** Where to stand: points `spacing` apart along each line, starting half that in, where `fits` them. */
export const spotsAlong = (
    lines: readonly (readonly Vec2[])[],
    spacing: number,
    fits: (point: Vec2) => boolean,
    offset = 0,
): { at: Vec2; heading: Vec2 }[] => {
    const spots: { at: Vec2; heading: Vec2 }[] = [];
    for (const line of lines) {
        let next = spacing * 0.5;
        let travelled = 0;
        for (let i = 0; i + 1 < line.length; i++) {
            const [a, b] = [line[i], line[i + 1]];
            const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const heading = unit([b[0] - a[0], b[1] - a[1]]);
            for (; next <= travelled + length; next += spacing) {
                const on = add(a, heading, next - travelled);
                const at = add(on, wallNormal(a, b), offset);
                const apart = spots.every((spot) => Math.hypot(spot.at[0] - at[0], spot.at[1] - at[1]) > spacing * 0.6);
                if (apart && fits(at)) spots.push({ at, heading });
            }
            travelled += length;
        }
    }
    return spots;
};

/** The most lamps a way hangs, leaving the rest of a chunk's lights for what dresses it. */
export const mostLamps = 14;

/** One lamp over the way at `at`, turned along its `heading` and hung from the ceiling over it. */
const hangLamp = (
    context: ChunkContext,
    { lamp, bulb }: WayLighting,
    at: Vec2,
    heading: Vec2,
    state: FixtureState,
): void => {
    const { ceilingHeight } = context;
    if (lamp === 'tube' || lamp === 'troffer') {
        const yaw = Math.atan2(heading[0], heading[1]);
        context.mesh.withFrame({ position: at, turns: 0, pose: { yaw } }, () =>
            ceilingFixture(lamp)(context, [0, 0], 'z', state),
        );
    } else if (lamp === 'flush') addFlushLight(context, at, state === 'dead' ? 0 : 7);
    else if (lamp === 'pendant') {
        if (state !== 'dead') addPendant(context, at, Math.min(ceilingHeight - 1, 3.4));
    } else {
        const height = Math.min(ceilingHeight - 0.6, 3.2);
        addBulb(context, [at[0], height, at[1]], { state, cableTop: ceilingHeight, material: bulb });
    }
};

/** How a way is lit: by which lamps, how far apart, and how many of them fail. */
export type WayLighting = Pick<SweepStyle, 'lamp' | 'spacing' | 'odds' | 'bulb'>;

/**
 * Lamps along the way in the zone's fitting: over its middle, under the roof as `roofOver` gives it, or fixed on
 * its walls.
 */
export const lightWay = (
    context: ChunkContext,
    style: WayLighting,
    plan: Plan,
    swept: Swept,
    roofOver: (point: Vec2) => number = () => context.ceilingHeight,
): void => {
    const { random, ceilingHeight } = context;
    const { lamp, spacing, odds } = style;
    if (lamp === 'none') return;

    const stateAt = (at: Vec2): FixtureState => fixtureState(random, odds, context.blackoutAt(at));
    const inside = ([x, z]: Vec2) => x > 0.5 && x < size - 0.5 && z > 0.5 && z < size - 0.5;
    if (lamp === 'street' || lamp === 'wallBulb') {
        const offset = lamp === 'street' ? 0.75 : 0.14;
        const fits = (at: Vec2) =>
            inside(at) && swept.isOpen(at) && (lamp === 'wallBulb' || context.placement.claim(rectAround(at, 0.3)));
        for (const { at, heading } of spotsAlong(swept.walls, spacing, fits, offset).slice(0, mostLamps)) {
            const state = stateAt(at);
            const [nx, nz] = perpendicular(heading);
            if (lamp === 'street')
                addStreetLamp(context, { position: at, turns: 0, pose: { yaw: Math.atan2(nx, nz) } }, { state });
            else addBulb(context, [at[0], Math.min(3, ceilingHeight - 0.5), at[1]], { state, material: style.bulb });
        }
        return;
    }
    const open = (at: Vec2) => inside(at) && plan.field(at) < -0.5;
    for (const { at, heading } of spotsAlong(plan.spines, spacing, open).slice(0, mostLamps))
        context.underSoffit(roofOver(at), () => hangLamp(context, style, at, heading, stateAt(at)));
};

/** Keeps a strip along every line of the way clear of whatever is placed later, so no way in is cut off. */
export const keepWayClear = (context: ChunkContext, plan: Plan): void => {
    for (const line of plan.spines) {
        for (let i = 0; i + 1 < line.length; i++) {
            const [a, b] = [line[i], line[i + 1]];
            const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4));
            for (let step = 0; step <= steps; step++) {
                const point = add(a, [b[0] - a[0], b[1] - a[1]], step / steps);
                const rect = rectAround(point, 0.55);
                context.placement.reserve(rect);
                context.keptClear.push(rect);
            }
        }
    }
};

/** A stretch of wall straight enough to stand something flat against: its middle, its heading, and the way's side. */
export type WallSpot = { at: Vec2; heading: Vec2; normal: Vec2 };

/** How far a wall may stray from the line between the ends of a piece set flat against it, in metres. */
const flatEnough = 0.05;

/**
 * Spots about `spacing` apart along the way's walls where a piece `length` long stands flat against the wall,
 * well inside the chunk, so nothing hangs out over a bend or into a doorway's bay.
 */
export const flatSpots = (swept: Swept, length: number, spacing: number): WallSpot[] => {
    const spots: WallSpot[] = [];
    const half = length / 2;
    for (const wall of swept.walls) {
        const distances = [0];
        for (let i = 1; i < wall.length; i++)
            distances.push(distances[i - 1] + Math.hypot(wall[i][0] - wall[i - 1][0], wall[i][1] - wall[i - 1][1]));
        const total = distances[distances.length - 1];
        const pointAt = (distance: number): Vec2 => {
            let i = 1;
            while (i < wall.length - 1 && distances[i] < distance) i++;
            const t = clamp((distance - distances[i - 1]) / (distances[i] - distances[i - 1] || 1), 0, 1);
            return add(wall[i - 1], [wall[i][0] - wall[i - 1][0], wall[i][1] - wall[i - 1][1]], t);
        };
        for (let middle = half + 0.4; middle <= total - half - 0.4; ) {
            const [from, to] = [pointAt(middle - half), pointAt(middle + half)];
            const chord: Vec2 = [to[0] - from[0], to[1] - from[1]];
            const heading = unit(chord);
            const normal = perpendicular(heading);
            const at: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
            const straight =
                Math.hypot(...chord) > length * 0.97 &&
                [0.25, 0.5, 0.75].every((share) => {
                    const point = pointAt(middle - half + share * length);
                    return Math.abs(dot([point[0] - from[0], point[1] - from[1]], normal)) < flatEnough;
                });
            const inside = at.every((value) => value > 1 && value < size - 1);
            if (straight && inside && swept.isOpen(add(at, normal, 0.3))) {
                spots.push({ at, heading, normal });
                middle += spacing;
            } else middle += 0.4;
        }
    }
    return spots;
};

/**
 * Claims the floor a piece `[length, depth]` covers, standing at `at` with its back to the wall, in short
 * bands so a slanting wall's square cells give a fair answer. The strip along the wall is the mass's own
 * (`buildSweep` reserves it), so the bands start beyond it and reach at least that far out into the way.
 */
export const claimAgainst = (context: ChunkContext, { heading, normal }: WallSpot, at: Vec2, [length, depth]: Vec2) => {
    const { placement } = context;
    const [near, far] = [0.3, Math.max(depth, 0.45)];
    const count = Math.max(1, Math.ceil(length / 0.4));
    const bands = Array.from({ length: count }, (_, index) =>
        boundsOf(
            [index, index + 1].flatMap((step) => {
                const along = add(at, heading, (step / count - 0.5) * length);
                return [add(along, normal, near), add(along, normal, far)];
            }),
        ),
    );
    if (!bands.every((band) => placement.isFree(band))) return false;

    for (const band of bands) placement.claim(band);
    return true;
};

export const wayDressings: Record<WallDressing, (context: ChunkContext, swept: Swept) => void> = {
    paintings: (context, swept) => {
        const { random } = context;
        const subjects = random.chance(0.5) ? classicPaintingSubjects : abstractPaintingSubjects;
        const frame = random.pick(['gold', 'galleryWhite'] as const);
        for (const spot of flatSpots(swept, 1.3, 2.8)) {
            if (!random.chance(0.8)) continue;

            const width = random.range(0.7, 1.1);
            const position = add(spot.at, spot.normal, 0.02);
            const subject = random.pick(subjects);
            context.withFrame({ position, ...facingAlong(spot.normal), elevation: 0 }, () =>
                drawPainting(context.mesh, subject, width, random.range(1.15, 1.35), frame),
            );
            markPainting(context, position, width / 2, subject);
        }
    },
    lockers: (context, swept) => {
        const { random } = context;
        for (const spot of flatSpots(swept, 1.7, 2)) {
            const position = add(spot.at, spot.normal, 0.27);
            if (!random.chance(0.75) || !claimAgainst(context, spot, spot.at, [1.6, 0.52])) continue;

            addLockerBank(context, { position, ...facingAlong(spot.normal) }, 4);
        }
    },
    bones: (context, swept) => {
        const { random } = context;
        flatSpots(swept, 1.9, 2.3).forEach((spot, index) => {
            const placement = { position: add(spot.at, spot.normal, 0.01), ...facingAlong(spot.normal) };
            if (index % 2 === 0) {
                addCandleLedge(context, placement, candleBurns(context, spot.at, 0.6), random.range(1.3, 1.6));
                return;
            }
            const kind = random.weighted({ stack: 2, shelf: 1.5, bare: 1 });
            if (kind === 'stack' && claimAgainst(context, spot, spot.at, [1.7, 0.5]))
                addBoneStack(context, placement, random.range(1.3, 1.7), random.range(0.8, 1.4), 0.45);
            else if (kind === 'shelf' && claimAgainst(context, spot, spot.at, [1.5, 0.28]))
                addSkullShelf(context, placement, random.range(1.1, 1.5), random.range(1, 1.3));
        });
    },
};

/** Runs a way's services along it, drawn from a stream of their own. */
const runServices = (context: ChunkContext, { field }: Plan, runs: NonNullable<SweepStyle['runs']>): void => {
    const { coordinates, worldSeed, record } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'way services'));
    const lining = squareLining((point) => -field(point), context.ceilingHeight);
    context.fitsItsCeiling = true;
    context.withRandom(random, () => {
        for (const run of runs(random, context.ceilingHeight)) runAlong(context, lining, run);
    });
};

/** Sweeps the way in `style` through a chunk of the zone's mass, keeps it clear and lights it. */
const sweepRoom =
    (style: SweepStyle) =>
    (context: ChunkContext): void => {
        const { materials, wainscotHeight } = context.info.zone;
        const plan = planWay(context, style.forms, { half: context.random.range(...style.width) / 2 });
        const finish = { lower: materials.wallLower, upper: materials.wallUpper, wainscot: wainscotHeight };
        const swept = buildSweep(context, plan.field, finish, context.ceilingHeight);
        keepWayClear(context, plan);
        if (style.windows && context.isOutdoor)
            windowsAlong(context, swept.walls, { ...style.windows, top: context.ceilingHeight });
        lightWay(context, style, plan, swept);
        if (style.dressing) wayDressings[style.dressing](context, swept);
        if (style.runs) runServices(context, plan, style.runs);
    };

const failing = { flickering: 0.12, dead: 0.15 };
const neglected = { flickering: 0.25, dead: 0.4 };

/** A way through the mass in its zone's finish, with its zone's odds of turning up. */
const sweep = (zone: Archetype['zone'], label: string, style: SweepStyle, weight = 1.2): Archetype => ({
    zone,
    label,
    weight,
    takesStairs: false,
    winds: true,
    build: sweepRoom(style),
});

export const sweepArchetypes = {
    spaSweep: sweep('spa', 'Winding tiled passage', {
        forms: { curve: 3, round: 1.5 },
        width: [2.6, 4],
        lamp: 'pendant',
        spacing: 5,
        odds: failing,
    }),
    serviceSweep: sweep('service', 'Slanting service corridor', {
        forms: { angled: 3, curve: 1 },
        width: [1.8, 2.6],
        lamp: 'tube',
        spacing: 3.6,
        odds: failing,
        runs: (random, height) => [
            {
                kind: 'pipe',
                material: random.pick(['copper', 'metalPaint', 'paintGreen']),
                radius: 0.07,
                at: { inset: 0.18 },
            },
            { kind: 'pipe', material: 'metalRust', radius: 0.04, at: { height: height - 0.35 }, sides: 'one' },
            { kind: 'tray', at: { inset: 0.5 }, sides: 'one' },
        ],
    }),
    nightPoolSweep: {
        ...sweep('nightPools', 'Curving pool corridor', {
            forms: { curve: 3, round: 1 },
            width: [3, 4.4],
            lamp: 'bulb',
            spacing: 6,
            odds: neglected,
            bulb: 'coldLight',
        }),
        holdsOddities: false,
    },
    saunaSweep: sweep('sauna', 'Bent timber passage', {
        forms: { curve: 3, angled: 1 },
        width: [1.6, 2.2],
        lamp: 'wallBulb',
        spacing: 4,
        odds: failing,
    }),
    officeSweep: sweep('office', 'Angled corridor', {
        forms: { angled: 3, curve: 1, round: 0.5 },
        width: [2.2, 3.2],
        lamp: 'troffer',
        spacing: 3.6,
        odds: failing,
    }),
    hotelSweep: sweep('hotel', 'Curved hotel corridor', {
        forms: { curve: 3, angled: 1, round: 1 },
        width: [2, 2.8],
        lamp: 'flush',
        spacing: 3.6,
        odds: failing,
    }),
    palaceSweep: sweep('palace', 'Bending gallery', {
        forms: { curve: 2, round: 2, angled: 1 },
        width: [3.6, 5.4],
        lamp: 'pendant',
        spacing: 5,
        odds: failing,
    }),
    brutalistSweep: sweep('brutalist', 'Slanted concourse', {
        forms: { angled: 3, round: 1, curve: 1 },
        width: [3.4, 6],
        lamp: 'tube',
        spacing: 4.5,
        odds: neglected,
        runs: (_, height) => [
            { kind: 'tray', at: { inset: 0.45 }, sides: 'one' },
            { kind: 'cables', count: 3, at: { height: height - 0.3 }, sides: 'one' },
        ],
    }),
    parkingSweep: sweep('parking', 'Curving lane', {
        forms: { curve: 2, angled: 1 },
        width: [5, 6.4],
        lamp: 'tube',
        spacing: 4.5,
        odds: neglected,
        runs: () => [
            { kind: 'pipe', material: 'paintRed', radius: 0.05, at: { inset: 0.9 }, sides: 'one' },
            { kind: 'tray', at: { inset: 0.5 } },
        ],
    }),
    arcadeSweep: sweep('arcade', 'Curving mall', {
        forms: { curve: 2, round: 1, angled: 1 },
        width: [4, 6],
        lamp: 'troffer',
        spacing: 4,
        odds: neglected,
    }),
    sewerSweep: {
        ...sweep('sewer', 'Bending tunnel', {
            forms: { curve: 3, angled: 1 },
            width: [2.4, 3.4],
            lamp: 'wallBulb',
            spacing: 7,
            odds: neglected,
            runs: (_, height) => [
                { kind: 'pipe', material: 'metalRust', radius: 0.09, at: { inset: 0.2 }, sides: 'one' },
                { kind: 'cables', count: 3, at: { height: height - 0.3 }, sides: 'one' },
            ],
            bulb: 'sewerLamp',
        }),
        holdsOddities: false,
    },
    amberSweep: sweep('amberHalls', 'Curving stone passage', {
        forms: { curve: 2, angled: 1, round: 1 },
        width: [3, 5],
        lamp: 'bulb',
        spacing: 7,
        odds: neglected,
        bulb: 'amberGlow',
    }),
    poolroomSweep: sweep('poolrooms', 'Winding white passage', {
        forms: { curve: 3, round: 1 },
        width: [2.6, 4],
        lamp: 'flush',
        spacing: 4,
        odds: { flickering: 0, dead: 0 },
    }),
    megastructureSweep: sweep('megastructure', 'Slanting chasm', {
        forms: { angled: 3, curve: 1 },
        width: [4, 7],
        lamp: 'bulb',
        spacing: 6,
        odds: neglected,
        runs: () => [
            { kind: 'pipe', material: 'metalDark', radius: 0.14, at: { height: 3.4 }, sides: 'one' },
            { kind: 'pipe', material: 'metalRust', radius: 0.07, at: { height: 3.05 }, sides: 'one' },
            { kind: 'cables', count: 5, at: { height: 3.8 } },
        ],
        bulb: 'coldLight',
    }),
    furnitureStoreSweep: sweep('furnitureStore', 'Winding showroom path', {
        forms: { curve: 3, round: 1 },
        width: [3, 4.2],
        lamp: 'troffer',
        spacing: 4,
        odds: failing,
    }),
    streetSweep: sweep('street', 'Bending street', {
        forms: { curve: 2, angled: 2 },
        width: [6, 9],
        lamp: 'street',
        spacing: 7,
        odds: failing,
        windows: { firstFloor: 4.2, storey: 3.2, spacing: 2.8, lit: 0.15 },
    }),
    alleySweep: sweep('alley', 'Crooked alley', {
        forms: { angled: 2, curve: 2 },
        width: [2.6, 4],
        lamp: 'wallBulb',
        spacing: 6,
        odds: neglected,
        windows: { firstFloor: 3, storey: 3, spacing: 2.6, lit: 0.1 },
    }),
    megablockSweep: sweep('megablock', 'Slanting canyon street', {
        forms: { angled: 3, curve: 1 },
        width: [6, 9],
        lamp: 'street',
        spacing: 7,
        odds: failing,
        windows: { firstFloor: 5, storey: 3.2, spacing: 2.4, lit: 0.25 },
    }),
    desertSweep: sweep('desert', 'Winding lane', {
        forms: { curve: 3, angled: 1 },
        width: [2.6, 4],
        lamp: 'none',
        spacing: 8,
        odds: failing,
    }),
    gallerySweep: {
        ...sweep('gallery', 'Curving gallery', {
            forms: { curve: 2, round: 2, angled: 1 },
            width: [3.4, 5],
            lamp: 'flush',
            spacing: 4,
            odds: failing,
            dressing: 'paintings',
        }),
        holdsOddities: false,
    },
    schoolSweep: {
        ...sweep('school', 'Bending school corridor', {
            forms: { angled: 3, curve: 1 },
            width: [2.6, 3.4],
            lamp: 'tube',
            spacing: 3.6,
            odds: failing,
            dressing: 'lockers',
        }),
        holdsOddities: false,
    },
    cathedralSweep: sweep('cathedral', 'Ambulatory', {
        forms: { round: 3, angled: 1, curve: 1 },
        width: [3, 4.4],
        lamp: 'pendant',
        spacing: 6,
        odds: neglected,
    }),
    celestialSweep: sweep('celestial', 'Winding gilt passage', {
        forms: { curve: 3, round: 2 },
        width: [3.6, 5.4],
        lamp: 'pendant',
        spacing: 5,
        odds: { flickering: 0, dead: 0 },
    }),
    catacombSweep: {
        ...sweep(
            'catacombs',
            'Winding burial passage',
            {
                forms: { curve: 3, angled: 2 },
                width: [1.5, 2.2],
                lamp: 'none',
                spacing: 4,
                odds: neglected,
                dressing: 'bones',
            },
            2,
        ),
        holdsOddities: false,
    },
    clubSweep: {
        ...sweep('club', 'Curving black corridor', {
            forms: { curve: 3, round: 2 },
            width: [2, 3],
            lamp: 'bulb',
            spacing: 3,
            odds: failing,
            runs: () => [
                { kind: 'cables', count: 4, at: { inset: 0.25 } },
                { kind: 'pipe', material: 'metalDark', radius: 0.06, at: { inset: 0.5 }, sides: 'one' },
            ],
            bulb: 'neonRed',
        }),
        holdsOddities: false,
    },
} satisfies Record<string, Archetype>;
