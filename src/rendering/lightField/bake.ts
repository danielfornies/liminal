import { Color } from 'three';
import { clamp, smoothstep } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { LightFixture } from '../../types/world';
import { isBlocked, type Occupancy } from './occupancy';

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
    occupancy: Occupancy;
    outdoor: boolean;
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
 * The factor on the zone's ambient fill: indoors, dark where no fixture shines and bright under working
 * lights; outdoors the sky fills everywhere, so it varies far less.
 */
export const ambientFactor = (outdoor: boolean, shade: number, luminance: number): number => {
    const lit = smoothstep(0.05, 1.5, luminance);
    const factor = outdoor ? (1 + 0.3 * shade) * (0.8 + 0.3 * lit) : (0.95 + 0.6 * shade) * (0.28 + 0.9 * lit);
    return clamp(factor, 0.08, lightFieldConfig.ambientRange);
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

/** The fixtures that reach `(x, z)` with no wall in the way. */
const visibleFixtures = (source: BakeSource, x: number, z: number, into: FieldFixture[]): void => {
    into.length = 0;
    for (const fixture of source.fixtures) {
        if (Math.hypot(fixture.x - x, fixture.z - z) >= fixture.reach) continue;
        if (isBlocked(source.occupancy, [x, z], [fixture.x, fixture.z], lightFieldConfig.margin)) continue;

        into.push(fixture);
    }
};

/** Bakes one column of cells, a metre square, into `out`. */
const bakeColumn = (source: BakeSource, column: number, row: number, visible: FieldFixture[], out: Uint8Array) => {
    const x = source.origin[0] + column + 0.5;
    const z = source.origin[1] + row + 0.5;
    visibleFixtures(source, x, z, visible);
    const shade = shadeAt(source.seed, x, z);
    for (let layer = 0; layer < lightFieldConfig.layers; layer++) {
        const y = source.floor + lightFieldConfig.bottom + layer + 0.5;
        let [r, g, b] = [0, 0, 0];
        for (const fixture of visible) {
            const distanceSquared = (fixture.x - x) ** 2 + (fixture.y - y) ** 2 + (fixture.z - z) ** 2;
            const ratio = distanceSquared / (fixture.reach * fixture.reach);
            if (ratio >= 1) continue;

            const weight = (1 - ratio * ratio) ** 2 / (distanceSquared + 1);
            r += fixture.r * weight;
            g += fixture.g * weight;
            b += fixture.b * weight;
        }
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        writeCell(out, blockIndex(column, layer, row), r, g, b, ambientFactor(source.outdoor, shade, luminance));
    }
};

/** Bakes row `row` of a chunk (sixteen columns along x) into its block `out`. */
export const bakeRow = (source: BakeSource, row: number, out: Uint8Array): void => {
    const visible: FieldFixture[] = [];
    for (let column = 0; column < lightFieldConfig.cellsPerChunk; column++)
        bakeColumn(source, column, row, visible, out);
};
