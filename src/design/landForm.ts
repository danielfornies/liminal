import { distanceBetween } from '../shared/geometry';
import { clamp, lerp, smoothstep } from '../shared/math';
import { hash } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { type Bays, landsEndOf, seawardWidthAt, standoffAt } from './coastBays';
import { backshoreOf, coastConfig } from './coastLand';
import { bandHalfWidthAt, bandHeading, bandOffsetAt } from './journey';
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
    /** Chunks between the points of the walk the line of the shore is kept at, and how far past its last bay. */
    step: 0.5,
    past: 80,
} as const;

/** What the land of a dream with one sea is worked out from: small enough to go to the workers with every chunk. */
export type LandForm = { bays: Bays };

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

const softened = (height: number): number => {
    const { softness } = landFormConfig.hills;
    return softness * Math.log1p(Math.exp(height / softness));
};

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

/** How much of the hills a world point has, from 0 at the shore to 1 well inland, and how high the shore stands there. */
const inlandAt = (laid: LaidForm, point: Vec2): { inland: number; top: number } => {
    const [along, out] = placed(laid, point);
    const off = (alongWalk(laid.shore, along) - out) * worldConfig.chunkSize;
    return { inland: smoothstep(...landFormConfig.inland, off), top: alongWalk(laid.top, along) };
};

const layForm = (seed: number, { bays }: LandForm, key: string, reliefAtHome: number): LaidForm => {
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
        lift: 0,
    };
    const { inland, top } = inlandAt(laid, homeMiddle);
    const wanted = (-sea - top * (1 - inland)) / Math.max(inland, 0.2) - coastConfig.backshore;
    return { ...laid, lift: hardened(wanted) - hills.middle - reliefAtHome };
};

const forms = new Map<number, LaidForm>();

/**
 * Lays the land of the world of `seed` down to one sea, or as it lies by itself where `form` is undefined. `relief` is the
 * height of its hills at a world point. One world is walked at a time, so the seed alone says which.
 */
export const layLandForm = (seed: number, form: LandForm | undefined, relief: (point: Vec2) => number): void => {
    if (!form) {
        forms.delete(seed);
        return;
    }
    const key = `${seed}/${hash(JSON.stringify(form.bays))}`;
    if (forms.get(seed)?.key !== key) forms.set(seed, layForm(seed, form, key, relief(homeMiddle)));
};

/** The land of a world as it was laid; undefined where it lies by itself. */
export const landFormOf = (seed: number): LaidForm | undefined => forms.get(seed);

/** A key for caches of anything worked out from the land of a world. */
export const landKey = (seed: number): string => forms.get(seed)?.key ?? String(seed);

/** The height at a world point of land laid down to one sea, where its hills stand `relief` high and its small swells `ripples`. */
export const formedLand = (laid: LaidForm, point: Vec2, relief: number, ripples: number): number => {
    const { hills, home } = landFormConfig;
    const { inland, top } = inlandAt(laid, point);
    const near = 1 - smoothstep(0, home, distanceBetween(homeMiddle, point));
    const over = coastConfig.backshore + softened(hills.middle + relief + laid.lift * near);
    return laid.sea + lerp(top + ripples, over, inland);
};
