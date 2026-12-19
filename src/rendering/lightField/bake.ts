import { Color } from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { LightFixture } from '../../types/world';
import { isBlocked, isOccupied, type Occupancy } from './occupancy';

/**
 * The light field: a coarse grid of the light every fixture spreads around it, a metre per cell, kept for
 * the chunks around the player. Rows of chunks wrap around a texture `slots` chunks wide.
 */
export const lightFieldConfig = {
    cellsPerChunk: 16,
    /** World height of the lowest layer's bottom, in metres; one layer per metre above it. */
    bottom: -12,
    layers: 36,
    /** Chunks along each side of the wrapping texture: more than the loaded area is wide. */
    slots: 10,
    /** Light values are stored as the square root of their fraction of this. */
    lightRange: 4,
    /** Ambient factors are stored as their fraction of this. */
    ambientRange: 2,
    /** Share of a fixture's direct light that reaches a cell as soft fill. */
    gain: 0.28,
    /** Ends of a ray to a fixture that walls do not block, so lights on walls and cells inside walls still count. */
    margin: 0.7,
    /**
     * Share of the open sky's fill in a place sunk between walls (see `ChunkContents.skyRim`): on its floor,
     * and at its rim, where the sun glancing off the walls adds to it.
     */
    sunkenFill: { floor: 0.45, rim: 1.25 },
} as const;

/**
 * Light bouncing once off the floors: the fixtures' light where it lands becomes soft light of its own,
 * sampled every `spacing` metres over a chunk and its neighbours, so it turns corners and spills through
 * doorways into darker rooms beside lit ones, tinted by the light that fell there.
 */
export const bounceConfig = {
    spacing: 2,
    /** Samples along each side of the three chunks across: rows, and columns in a row. */
    samples: 24,
    /** Height of the samples above the floor, where the light is read. */
    height: 0.9,
    /** Share of the light landing on a sample's patch of floor that it sends on. */
    gain: 0.16,
    reach: 10,
    /** Samples darker than this send nothing. */
    minimum: 0.01,
} as const;

/** A fixture as the field sees it: a world position, a linear colour scaled by its power, and how far it reaches. */
export type FieldFixture = { x: number; y: number; z: number; r: number; g: number; b: number; reach: number };

/** What one chunk's bake needs: its fixtures and walls and those of its neighbours. */
export type BakeSource = {
    /** The chunk's world corner. */
    origin: Vec2;
    /** World height of the chunk's floor plane: its layers start `bottom` metres from it. */
    floor: number;
    fixtures: FieldFixture[];
    /** The light bouncing off the floors around, gathered by {@link gatherBounceRow} before the cells are baked. */
    bounce: FieldFixture[];
    occupancy: Occupancy;
    outdoor: boolean;
    /** The height above the floor where the sky opens, for a place sunk between walls: see {@link skyShare}. */
    skyRim?: number;
    /**
     * How dark the place goes where no fixture reaches, at a world point: its zone's `darkness`, blended
     * across open borders like the rest of the air, so a dark wood thins into the open land beside it.
     */
    darkness: (x: number, z: number) => number;
    seed: number;
};

/** How bright a light is on average over time, as a fraction of full. */
export const averageLevel = (behavior: LightBehavior): number => {
    switch (behavior.kind) {
        case 'steady':
        case 'cycle':
            return 1;
        case 'flicker':
            return 0.8;
        case 'buzz':
            return 0.95;
        case 'fire':
            return 0.75;
        case 'pulse':
            return (1 + behavior.minimum) / 2;
        case 'blink':
            return behavior.duty;
    }
};

const scratchColor = new Color();

export const toFieldFixture = (fixture: LightFixture): FieldFixture => {
    const color = scratchColor.setHex(fixture.color);
    const power = fixture.candela * averageLevel(fixture.behavior) * lightFieldConfig.gain;
    const [x, y, z] = fixture.position;
    const reach = clamp(Math.sqrt(fixture.candela) * 4.2, 7, 18);
    return { x, y, z, r: color.r * power, g: color.g * power, b: color.b * power, reach };
};

/**
 * Slow organic variation of the ambient fill, around 1: whole wings a little darker or brighter, with
 * smaller blotches inside them.
 */
export const shadeAt = (seed: number, x: number, z: number): number =>
    0.55 * valueNoise(x / 26, z / 26, hash(seed, 'shade', 1)) +
    0.3 * valueNoise(x / 11, z / 11, hash(seed, 'shade', 2)) +
    0.15 * valueNoise(x / 4.5, z / 4.5, hash(seed, 'shade', 3));

/**
 * The mood of a wing, around 1: broad stretches of the world where the dark between lamps runs deeper
 * (down to about 0.25), and others where it is gentler, so some places brood and others merely rest.
 */
export const moodAt = (seed: number, x: number, z: number): number => {
    const noise =
        0.75 * valueNoise(x / 58, z / 58, hash(seed, 'mood', 1)) +
        0.25 * valueNoise(x / 19, z / 19, hash(seed, 'mood', 2));
    return 0.25 + 0.9 * smoothstep(0.2, 0.75, noise);
};

/** How dark a place goes where no fixture reaches when its zone does not say: rooms need their lamps, the open sky does not. */
export const defaultDarkness = (outdoor: boolean): number => (outdoor ? 0 : 0.6);

/**
 * The factor on the zone's ambient fill: bright under working lights and, the more `darkness` the zone has,
 * dark where no fixture shines (darker still in a brooding `mood`). Indoors only openings to the sky
 * (`shade`) lift it; outdoors a daylit sky fills everywhere, while a night sky leaves the streets between
 * their lamps nearly black.
 */
export const ambientFactor = (
    outdoor: boolean,
    shade: number,
    luminance: number,
    mood = 1,
    darkness = defaultDarkness(outdoor),
): number => {
    const lit = smoothstep(0.05, 1.5, luminance);
    const factor = outdoor
        ? (1 + 0.3 * shade) *
          (lerp(0.8, 0.1, darkness) * lerp(0.85 + 0.15 * mood, mood, darkness) + lerp(0.3, 0.9, darkness) * lit)
        : (0.95 + 0.6 * shade) * (lerp(0.36, 0.03, darkness) * mood + 0.95 * lit);
    return clamp(factor, 0.025, lightFieldConfig.ambientRange);
};

/**
 * The share of the sky's fill at `height` metres above the floor of a place sunk between walls that open
 * to the sky at `rim`: faint on the floor, growing up the walls to more than the open sky gives at the
 * rim, where the sun glancing off the rock adds its glow. A place open to the sky gets all of it everywhere.
 */
export const skyShare = (rim: number | undefined, height: number): number => {
    if (rim === undefined) return 1;

    const { floor, rim: atRim } = lightFieldConfig.sunkenFill;
    return lerp(floor, atRim, clamp(height / rim, 0, 1));
};

/** Index of a cell's first byte in a chunk's block, `x` fastest, then the layer, then `z`. */
export const blockIndex = (x: number, layer: number, z: number): number =>
    (x + lightFieldConfig.cellsPerChunk * (layer + lightFieldConfig.layers * z)) * 4;

export const blockLength = () => lightFieldConfig.cellsPerChunk ** 2 * lightFieldConfig.layers * 4;

const encodeLight = (value: number): number =>
    Math.round(Math.sqrt(clamp(value / lightFieldConfig.lightRange, 0, 1)) * 255);

const writeCell = (out: Uint8Array, index: number, r: number, g: number, b: number, ambient: number): void => {
    out[index] = encodeLight(r);
    out[index + 1] = encodeLight(g);
    out[index + 2] = encodeLight(b);
    out[index + 3] = Math.round((ambient / lightFieldConfig.ambientRange) * 255);
};

/** Fills a block with no fixture light and the plain ambient fill, for a chunk not baked yet. */
export const fillNeutral = (out: Uint8Array): void => {
    for (let index = 0; index < out.length; index += 4) writeCell(out, index, 0, 0, 0, 1);
};

/** The lights of `lights` that reach `(x, z)` with no wall in the way, added to `into`. */
const addVisible = (source: BakeSource, lights: FieldFixture[], x: number, z: number, into: FieldFixture[]): void => {
    for (const light of lights) {
        if (Math.hypot(light.x - x, light.z - z) >= light.reach) continue;
        if (isBlocked(source.occupancy, [x, z], [light.x, light.z], lightFieldConfig.margin)) continue;

        into.push(light);
    }
};

/** The fixtures and floor bounce that reach `(x, z)` with no wall in the way. */
const visibleFixtures = (source: BakeSource, x: number, z: number, into: FieldFixture[]): void => {
    into.length = 0;
    addVisible(source, source.fixtures, x, z, into);
    addVisible(source, source.bounce, x, z, into);
};

/** Light from `lights` at a point, as the cells add it up. */
const lightAt = (lights: FieldFixture[], x: number, y: number, z: number): [number, number, number] => {
    let [r, g, b] = [0, 0, 0];
    for (const light of lights) {
        const distanceSquared = (light.x - x) ** 2 + (light.y - y) ** 2 + (light.z - z) ** 2;
        const ratio = distanceSquared / (light.reach * light.reach);
        if (ratio >= 1) continue;

        const weight = (1 - ratio * ratio) ** 2 / (distanceSquared + 1);
        r += light.r * weight;
        g += light.g * weight;
        b += light.b * weight;
    }
    return [r, g, b];
};

/**
 * Gathers row `row` of the floor bounce over the chunk and its neighbours into `source.bounce`: each
 * sample not inside a wall reads the fixtures' light there and, if lit, sends a share of it on.
 */
export const gatherBounceRow = (source: BakeSource, row: number): void => {
    const { spacing, height, gain, reach, minimum } = bounceConfig;
    const size = lightFieldConfig.cellsPerChunk;
    const visible: FieldFixture[] = [];
    const z = source.origin[1] - size + (row + 0.5) * spacing;
    for (let column = 0; column < bounceConfig.samples; column++) {
        const x = source.origin[0] - size + (column + 0.5) * spacing;
        if (isOccupied(source.occupancy, [x, z])) continue;

        visible.length = 0;
        addVisible(source, source.fixtures, x, z, visible);
        const y = source.floor + height;
        const [r, g, b] = lightAt(visible, x, y, z);
        if (0.2126 * r + 0.7152 * g + 0.0722 * b < minimum) continue;

        const share = gain * spacing * spacing;
        source.bounce.push({ x, y, z, r: r * share, g: g * share, b: b * share, reach });
    }
};

/** Bakes one column of cells, a metre square, into `out`. */
const bakeColumn = (source: BakeSource, column: number, row: number, visible: FieldFixture[], out: Uint8Array) => {
    const x = source.origin[0] + column + 0.5;
    const z = source.origin[1] + row + 0.5;
    visibleFixtures(source, x, z, visible);
    const shade = shadeAt(source.seed, x, z);
    const mood = moodAt(source.seed, x, z);
    const darkness = source.darkness(x, z);
    for (let layer = 0; layer < lightFieldConfig.layers; layer++) {
        const y = source.floor + lightFieldConfig.bottom + layer + 0.5;
        const [r, g, b] = lightAt(visible, x, y, z);
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const ambient = ambientFactor(source.outdoor, shade, luminance, mood, darkness);
        const sky = skyShare(source.skyRim, y - source.floor);
        writeCell(out, blockIndex(column, layer, row), r, g, b, ambient * sky);
    }
};

/** Bakes row `row` of a chunk (sixteen columns along x) into its block `out`. */
export const bakeRow = (source: BakeSource, row: number, out: Uint8Array): void => {
    const visible: FieldFixture[] = [];
    for (let column = 0; column < lightFieldConfig.cellsPerChunk; column++)
        bakeColumn(source, column, row, visible, out);
};
