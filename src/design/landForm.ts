import { distanceBetween } from '../shared/geometry';
import { clamp, lerp, smoothstep } from '../shared/math';
import { hash } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { type Bays, landsEndOf, seawardWidthAt, standoffAt } from './coastBays';
import { backshoreOf, coastConfig } from './coastLand';
import { bandHalfWidthAt, bandHeading, bandOffsetAt, shapeKeyOf } from './journey';
import { bedroomConfig, worldConfig } from './worldConfig';

/**
 * How the land lies in a dream with one sea: it comes down to the water from wherever it stands, so that going to the
 * sea is going down, going inland is climbing, and no open ground lies under the water. Metres.
 */
const landFormConfig = {
    /**
     * The level of the sea in every bay, by how the first of them is met: from the height of a bank or a cliff, which stands
     * level with home, or by coming down to a beach a few rooms from it. A storey lies level with the back of the beach.
     */
    sea: { fromAbove: -15.9, onFoot: -6.9 },
    /** How far inland of the shore's line the land leaves the coast's own height, and has all of its hills. */
    inland: [10, 125],
    /** How high over the back of a beach the hills stand in the middle, and how softly they come down to it at the least. */
    hills: { middle: 13.5, softness: 3 },
    /** Round home the land is lifted or sunk to meet its floor, over this far. */
    home: 170,
    /**
     * Where the streets of home are laid level: how far from the middle of them the land lies as they do and where it is its own
     * again, and how soon it comes up to their level from the line of a shore.
     */
    streets: { level: 195, released: 340, shore: [8, 48] },
    /** Chunks between the points of the walk the line of the shore is kept at, and how far past its last bay. */
    step: 0.5,
    past: 80,
    /**
     * Behind the convent's cliff, where the land climbs away from the brink, so that the sea is in sight between whatever stands
     * there: how `high` it has climbed, how far inland that is `reached` and where the hills have it back, how far past either
     * end of the bay it `fades`, in chunks, and how softly it meets land that is higher.
     */
    climb: { high: 3.2, reached: [-4, 38], released: 112, fades: [0.5, 2.5], softness: 0.8 },
} as const;

/**
 * What the land of a dream with one sea is worked out from: small enough to go to the workers with every chunk. Whether it
 * `climbs` behind the convent's cliff is the edition's to say, and so is where the `streets` of home lie on its way out and on its
 * way back, by the middle of them in metres, where the land round them is level with them.
 */
export type LandForm = { bays: Bays; climbs?: true; streets?: readonly Vec2[] };

/** The line of the shore along the walk, as how far out it runs and how high the land stands over the sea there. */
export type LaidForm = {
    /** Names the world and its land, for caches. */
    key: string;
    sea: number;
    side: number;
    heading: Vec2;
    /** In chunks across the walk's heading, and metres over the sea, every `step` from `past` before its start. */
    shore: Float64Array;
    top: Float64Array;
    /** How much of its climb behind a cliff the land has, from 0 to 1, by the same steps; none in walks laid without. */
    climbs?: Float64Array;
    /** The middles of the streets of home, and the height the land lies at round each. */
    streets: { middle: Vec2; level: number }[];
    /** What brings the hills to the height of home round it. */
    lift: number;
};

/** The level of the sea in a walk with `bays`. */
export const seaLevelOf = ({ kinds }: Bays): number => {
    const { fromAbove, onFoot } = landFormConfig.sea;
    return kinds.length && landsEndOf[kinds[0]] === 'beach' ? onFoot : fromAbove;
};

/** How high the land stands at the shore `along` the walk: as its bay has it, and between two bays from one to the other. */
const topAt = ({ bays, kinds }: Bays, along: number): number => {
    const tops = kinds.map((kind) => backshoreOf(landsEndOf[kind]));
    const next = bays.findIndex(({ to }) => along < to);
    if (next < 0) return tops[tops.length - 1] ?? coastConfig.backshore;
    if (!next) return tops[0];
    return lerp(tops[next - 1], tops[next], smoothstep(bays[next - 1].to, bays[next].from, along));
};

/** How far the land `along` the walk climbs behind the shore, from 0 to 1: wherever the convent's cliff is. */
const climbAlong = ({ bays, kinds }: Bays, along: number): number => {
    const [whole, gone] = landFormConfig.climb.fades;
    return bays.reduce((most, { from, to }, bay) => {
        const past = Math.max(from - along, along - to);
        return kinds[bay] === 'hanging' ? Math.max(most, 1 - smoothstep(whole, gone, past)) : most;
    }, 0);
};

/** `height`, and never under 0, with no corner where it comes up from there. */
const softened = (height: number, softness: number = landFormConfig.hills.softness): number =>
    softness * Math.log1p(Math.exp(height / softness));

/** The height {@link softened} makes `height`. */
const hardened = (height: number): number => {
    const { softness } = landFormConfig.hills;
    return softness * Math.log(Math.expm1(Math.max(height, 0.1) / softness));
};

/** Where a world point lies, in chunks along the walk's heading and across it towards the sea. */
const placed = ({ heading: [hx, hz], side }: LaidForm, [x, z]: Vec2): Vec2 => {
    const { chunkSize } = worldConfig;
    const [u, v] = [x / chunkSize - bedroomConfig.chunk.x - 0.5, z / chunkSize - bedroomConfig.chunk.z - 0.5];
    return [u * hx + v * hz, (v * hx - u * hz) * side];
};

/** What `values` along the walk come to at `along`. */
const alongWalk = (values: Float64Array, along: number): number => {
    const { step, past } = landFormConfig;
    const at = clamp((along + past) / step, 0, values.length - 1);
    const index = Math.min(Math.floor(at), values.length - 2);
    return lerp(values[index], values[index + 1], at - index);
};

const homeMiddle: Vec2 = [worldConfig.chunkSize / 2, worldConfig.chunkSize / 2];

/**
 * How far `off` the line of the shore a world point lies, how much of the hills it has, from 0 at the shore to 1 well inland, how high the shore stands there, and how high
 * the land has climbed behind a cliff, with how much of a `hold` that has over the hills.
 */
const inlandAt = (
    laid: LaidForm,
    point: Vec2,
): { off: number; inland: number; top: number; climb: number; hold: number } => {
    const [along, out] = placed(laid, point);
    const off = (alongWalk(laid.shore, along) - out) * worldConfig.chunkSize;
    const { high, reached, released } = landFormConfig.climb;
    return {
        off,
        inland: smoothstep(...landFormConfig.inland, off),
        top: alongWalk(laid.top, along),
        climb: high * smoothstep(...reached, off),
        hold: laid.climbs ? alongWalk(laid.climbs, along) * (1 - smoothstep(reached[1], released, off)) : 0,
    };
};

const layForm = (seed: number, { bays, climbs }: LandForm, key: string, reliefAtHome: number): LaidForm => {
    const { step, past, hills } = landFormConfig;
    const count = Math.ceil(((bays.bays[bays.bays.length - 1]?.to ?? 0) + 2 * past) / step) + 1;
    const everyStep = (at: (along: number) => number) =>
        Float64Array.from({ length: count }, (_, index) => at(index * step - past));
    const sea = seaLevelOf(bays);
    const laid: LaidForm = {
        key,
        sea,
        side: bays.side,
        heading: bandHeading(seed),
        shore: everyStep(
            (along) =>
                bandOffsetAt(seed, along) * bays.side +
                seawardWidthAt(bays, along, bandHalfWidthAt(seed, along)) +
                standoffAt(seed, bays, along),
        ),
        top: everyStep((along) => topAt(bays, along)),
        ...(climbs ? { climbs: everyStep((along) => climbAlong(bays, along)) } : {}),
        streets: [],
        lift: 0,
    };
    const { inland, top } = inlandAt(laid, homeMiddle);
    const wanted = (-sea - top * (1 - inland)) / Math.max(inland, 0.2) - coastConfig.backshore;
    return { ...laid, lift: hardened(wanted) - hills.middle - reliefAtHome };
};

/** The land as it lies of itself, which one sea and the streets of home then shape: its hills, its small swells, and a `storey`. */
export type Lie = { relief: (point: Vec2) => number; ripples: (point: Vec2) => number; storey: number };

/** How much of its small swells the land keeps where it is laid level. */
const swellsLeft = 0.5;

/** Lays the land level round the streets of home: on the way out with the floor of home, and on the way back with the storey nearest it. */
const layStreets = (laid: LaidForm, streets: readonly Vec2[], { relief, ripples, storey }: Lie): void => {
    const levels = streets.map((middle, index) => {
        const height = formedLand(laid, middle, relief(middle), ripples(middle));
        // At the front door the land meets the floor of home, whichever way its small swells go there.
        return { middle, level: index ? Math.round(height / storey) * storey : -ripples(homeMiddle) * swellsLeft };
    });
    laid.streets.push(...levels);
};

const forms = new Map<number, LaidForm>();

/**
 * Lays the land of the world of `seed` down to one sea, or as it lies by itself where `form` is undefined. One world is walked at a time, so the seed alone says which.
 */
export const layLandForm = (seed: number, form: LandForm | undefined, lie: Lie): void => {
    if (!form) {
        forms.delete(seed);
        return;
    }
    const key = `${shapeKeyOf(seed)}/${hash(JSON.stringify(form.bays))}${form.climbs ? '/climbs' : ''}${form.streets ? '/streets' : ''}`;
    if (forms.get(seed)?.key === key) return;

    const laid = layForm(seed, form, key, lie.relief(homeMiddle));
    layStreets(laid, form.streets ?? [], lie);
    forms.set(seed, laid);
};

/** The land of a world as it was laid; undefined where it lies by itself. */
export const landFormOf = (seed: number): LaidForm | undefined => forms.get(seed);

/** A key for caches of anything worked out from the land of a world. */
export const landKey = (seed: number): string => forms.get(seed)?.key ?? String(seed);

/** The height at a world point of land laid down to one sea, where its hills stand `relief` high and its small swells `ripples`. */
export const formedLand = (laid: LaidForm, point: Vec2, relief: number, ripples: number): number => {
    const { hills, home, climb: climbing } = landFormConfig;
    const { off, inland, top, climb, hold } = inlandAt(laid, point);
    const near = 1 - smoothstep(0, home, distanceBetween(homeMiddle, point));
    const over = coastConfig.backshore + softened(hills.middle + relief + laid.lift * near);
    const lies = lerp(top + ripples, over, inland);
    // The floor of home is where it is, whatever stands by it.
    const held = hold * (1 - near);
    const height = laid.sea + (held ? lies + held * softened(top + climb - lies, climbing.softness) : lies);
    const { level: levelWithin, released, shore } = landFormConfig.streets;
    return laid.streets.reduce(
        (land, { middle, level }) =>
            lerp(
                land,
                level + ripples * swellsLeft,
                smoothstep(...shore, off) * (1 - smoothstep(levelWithin, released, distanceBetween(middle, point))),
            ),
        height,
    );
};
