import { Color } from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { finished } from '../../shared/steps';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { LightFixture } from '../../types/world';
import { isBlocked, type Occupancy } from './occupancy';
import { facingOf, surfaceConfig } from './surfaces';

/**
 * The light field: a coarse grid of the light every fixture spreads around it, a metre per cell, kept for
 * the chunks around the player. Rows of chunks wrap around a texture `slots` chunks wide.
 */
export const lightFieldConfig = {
    cellsPerChunk: 16,
    /** Height of the lowest layer's bottom over a chunk's floor, in metres; one layer per metre above it. */
    bottom: -12,
    layers: 36,
    /** Chunks along each side of the wrapping texture: more than the loaded area is wide. */
    slots: 10,
    /** Light values are stored as the square root of their fraction of this. */
    lightRange: 4,
    /** Ambient factors are stored as their fraction of this. */
    ambientRange: 2,
    /** Layers the texture keeps for each of its two halves: one more than it has, the lowest again over the highest, as it wraps. */
    heldLayers: 37,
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
 * Light bouncing once off what it falls on (see `surfaces.ts`): each patch of floor, wall, table top or
 * ceiling takes in the fixtures' light it faces and sends a share of it on in its own colour, from just in
 * front of it and only to the side it faces. So light turns corners and spills through doorways into darker
 * rooms beside lit ones, a red carpet warms the walls above it and a lit wall brightens the room before it.
 */
export const bounceConfig = {
    /**
     * Share of the light a patch takes in that it sends on, over its albedo and area: more than one surface
     * would send, standing in for the light bounced again and again round a room.
     */
    gain: 2.7,
    reach: 8,
    /** How far in front of its surface a patch sends its light from, in metres. */
    offset: 0.4,
    /** How far round past side-on a patch still sends light, as a cosine, so its light softens into the air. */
    wrap: 0.25,
    /**
     * Share of a fixture's light that reaches surfaces above it. Most hang from ceilings or shine down
     * through shades, so a ceiling right over a lamp takes in little of it.
     */
    upward: 0.25,
    /** Patches sending less than this are left out. */
    minimum: 0.02,
    /**
     * How much stronger the bounced light grows in a place of no `darkness` (see {@link bouncesAgain}): in a bright, pale hall it
     * goes on from wall to wall, and fills the corners in the colour of its lamps.
     */
    again: 1.9,
    /** Patches of a square facing the same way within this many metres of height send their light as one. */
    band: 4,
} as const;

/**
 * A fixture as the field sees it: a world position, a linear colour scaled by its power, and how far it
 * reaches. A lit surface sending light on shines only to the side it `faces`; a lamp shines all round.
 */
export type FieldFixture = {
    x: number;
    y: number;
    z: number;
    r: number;
    g: number;
    b: number;
    reach: number;
    faces?: Vec3;
};

/** What one chunk's bake needs: its fixtures and walls and those of its neighbours. */
export type BakeSource = {
    /** The chunk's world corner. */
    origin: Vec2;
    /** World height of the chunk's floor plane: its layers start `bottom` metres from it. */
    floor: number;
    fixtures: FieldFixture[];
    /** The surface patches of the chunk and its neighbours near enough to light it (see `surfaces.ts`). */
    surfaces: Float32Array;
    occupancy: Occupancy;
    outdoor: boolean;
    /** The height above the floor where the sky opens, for a place sunk between walls: see {@link skyShare}. */
    skyRim?: number;
    /**
     * How dark the place goes where no fixture reaches, at the centre of each column of cells, row by row:
     * its zone's `darkness`, blended across open borders like the rest of the air, so a dark wood thins
     * into the open land beside it.
     */
    darkness: Float32Array;
    seed: number;
};

/** How bright a light is on average over time, as a fraction of full. */
const averageLevel = (behavior: LightBehavior): number => {
    switch (behavior.kind) {
        case 'steady':
        case 'cycle':
            return 1;
        // The field is baked once for every hour, and by day such a lamp would light a street in the sun.
        case 'dusk':
            return 0;
        case 'flicker':
            return 0.8;
        case 'buzz':
            return 0.95;
        case 'fire':
            return 0.75;
        case 'burst':
            return 0.35;
        case 'arc':
            return 0.12;
        case 'pulse':
            return (1 + behavior.minimum) / 2;
        case 'blink':
            return behavior.duty;
    }
};

const scratchColor = new Color();

/** How far a fixture's light spreads through the field, in metres. */
export const spreadOf = ({ candela }: Pick<LightFixture, 'candela'>): number => clamp(Math.sqrt(candela) * 4.2, 7, 18);

export const toFieldFixture = (fixture: LightFixture): FieldFixture => {
    const color = scratchColor.setHex(fixture.color);
    const power = fixture.candela * averageLevel(fixture.behavior) * lightFieldConfig.gain;
    const [x, y, z] = fixture.position;
    const reach = spreadOf(fixture);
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

/** The weights of linear red, green and blue in how bright a light looks. */
export const luminanceWeights = [0.2126, 0.7152, 0.0722] as const;

export const luminanceOf = (r: number, g: number, b: number): number =>
    luminanceWeights[0] * r + luminanceWeights[1] * g + luminanceWeights[2] * b;

/** What the bounced light of a place this dark is multiplied by: a cave's goes no further than its first wall. */
export const bouncesAgain = (outdoor: boolean, darkness: number): number =>
    outdoor ? 1 : 1 + bounceConfig.again * (1 - darkness) ** 1.5;

/**
 * How a cell's fixture light lifts its ambient fill: not at all below `dark` luminance, fully from `lit`.
 * The fill never sinks below `least`. **No lamp makes this fill**, so it is little beside what they shed.
 */
export const ambientConfig = { dark: 0.05, lit: 1.5, least: 0.025 } as const;

/**
 * The factor on the zone's ambient fill at a place, as `[unlit, lit]`: what it is where no fixture
 * shines, and what working lights add to it (see {@link ambientFactor}). No lamp lights the sky, so in the open they add nothing.
 */
export const ambientTerms = (outdoor: boolean, shade: number, mood: number, darkness: number): [number, number] =>
    outdoor
        ? [(1 + 0.3 * shade) * lerp(0.8, 0.1, darkness) * lerp(0.85 + 0.15 * mood, mood, darkness), 0]
        : [(0.95 + 0.6 * shade) * lerp(0.36, 0.03, darkness) * mood, (0.95 + 0.6 * shade) * 0.15];

/**
 * The factor on the zone's ambient fill: a little more under working lights and, the more `darkness` the zone has,
 * dark where no fixture shines (darker still in a brooding `mood`). What lights a room is its lamps and what they bounce off
 * (see {@link bouncesAgain}). Outdoors a daylit sky fills everywhere, while a night sky leaves the streets between
 * their lamps nearly black.
 */
export const ambientFactor = (
    outdoor: boolean,
    shade: number,
    luminance: number,
    mood = 1,
    darkness = defaultDarkness(outdoor),
): number => {
    const [unlit, lit] = ambientTerms(outdoor, shade, mood, darkness);
    const { dark, lit: full, least } = ambientConfig;
    return clamp(unlit + lit * smoothstep(dark, full, luminance), least, lightFieldConfig.ambientRange);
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

/**
 * The height of the centres of a chunk's lowest layer of cells, over a floor plane at `floor`. The layers of every chunk
 * lie at the same heights of the world, whatever its floor, so the light runs on from one to the next.
 */
export const lowestCell = (floor: number): number => Math.floor(floor) + lightFieldConfig.bottom + 0.5;

/** The layer of the texture that holds the lowest cells of a chunk whose floor is at `floor`: the layers wrap round it by height. */
export const lowestLayer = (floor: number): number => {
    const { layers } = lightFieldConfig;
    return (((lowestCell(floor) - 0.5) % layers) + layers) % layers;
};

/**
 * Bytes of a cell in a chunk's block: its light in red, green and blue, the factor on the ambient fill, then the way the
 * light comes from (see {@link encodeWay}) and a byte to spare.
 */
export const cellBytes = 8;

/** Index of a cell's first byte in a chunk's block, `x` fastest, then the layer, then `z`. */
export const blockIndex = (x: number, layer: number, z: number): number =>
    (x + lightFieldConfig.cellsPerChunk * (layer + lightFieldConfig.layers * z)) * cellBytes;

export const blockLength = () => lightFieldConfig.cellsPerChunk ** 2 * lightFieldConfig.layers * cellBytes;

const encodeLight = (value: number): number =>
    Math.round(Math.sqrt(clamp(value / lightFieldConfig.lightRange, 0, 1)) * 255);

/**
 * How the way light comes from is stored along an axis: from -1, all from that side of the cell, over 0, as much from either,
 * to 1. 0 is a byte of its own, or a cell in the dark would lean one way.
 */
export const wayBytes = { middle: 128, span: 127 } as const;
const encodeWay = (value: number): number => Math.round(clamp(value, -1, 1) * wayBytes.span) + wayBytes.middle;

/** A cell's light, the factor on its ambient fill, and the way its light comes from, each way as long as the light agrees on it. */
type Cell = { light: Vec3; ambient: number; way: Vec3 };

const writeCell = (out: Uint8Array, index: number, { light, ambient, way }: Cell): void => {
    for (let axis = 0; axis < 3; axis++) {
        out[index + axis] = encodeLight(light[axis]);
        out[index + 4 + axis] = encodeWay(way[axis]);
    }
    out[index + 3] = Math.round(clamp(ambient / lightFieldConfig.ambientRange, 0, 1) * 255);
};

/** Fills a block with no fixture light and the plain ambient fill, for a chunk not baked yet. */
export const fillNeutral = (out: Uint8Array): void => {
    const neutral: Cell = { light: [0, 0, 0], ambient: 1, way: [0, 0, 0] };
    for (let index = 0; index < out.length; index += cellBytes) writeCell(out, index, neutral);
};

/** The lights of `lights` that reach `(x, z)` with no wall in the way, added to `into`. */
const addVisible = (source: BakeSource, lights: FieldFixture[], x: number, z: number, into: FieldFixture[]): void => {
    for (const light of lights) {
        if (Math.hypot(light.x - x, light.z - z) >= light.reach) continue;
        if (isBlocked(source.occupancy, [x, z], [light.x, light.z], lightFieldConfig.margin)) continue;

        into.push(light);
    }
};

/**
 * Which of the patches of a square send their light as one: those facing the same way within a `band` of
 * height, for a patch at height `y` facing `(nx, ny, nz)`.
 */
export const sendingKey = (y: number, nx: number, ny: number, nz: number): number =>
    Math.floor(y / bounceConfig.band) * 8 + facingOf(nx, ny, nz);

/** How much of its light a patch sends out at a cosine of `cosine` from the way it faces. */
const lobe = (cosine: number): number => Math.max(0, (cosine + bounceConfig.wrap) / (1 + bounceConfig.wrap));

/** How much of a light's power reaches `distanceSquared` metres² from it, out to `reach`. */
export const falloff = (distanceSquared: number, reach: number): number => {
    const ratio = distanceSquared / (reach * reach);
    return ratio >= 1 ? 0 : (1 - ratio * ratio) ** 2 / (distanceSquared + 1);
};

/**
 * The light sent on by the surfaces standing in one `surfaceConfig.cell` square of the world, at every
 * height. Walls are tested once for all of it, from the square's centre `(x, z)`: the way each surface
 * faces keeps its light on its own side of a wall within the square.
 */
export type BounceColumn = { x: number; z: number; lights: FieldFixture[] };

/** The light falling on patch `i` of `patches` from the fixtures in `visible`, scaled by `share` and its albedo. */
const lightOnPatch = (patches: Float32Array, i: number, visible: readonly FieldFixture[], share: number): Vec3 => {
    const [px, py, pz, nx, ny, nz] = patches.subarray(i, i + 6);
    let [r, g, b] = [0, 0, 0];
    for (const light of visible) {
        const [dx, dy, dz] = [light.x - px, light.y - py, light.z - pz];
        const distanceSquared = dx * dx + dy * dy + dz * dz;
        const cosine = (dx * nx + dy * ny + dz * nz) / Math.sqrt(distanceSquared + 1e-6);
        const above = clamp(-dy / 0.5, 0, 1);
        const weight =
            falloff(distanceSquared, light.reach) * Math.max(0, cosine) * lerp(1, bounceConfig.upward, above);
        r += light.r * weight;
        g += light.g * weight;
        b += light.b * weight;
    }
    return [r * share * patches[i + 7], g * share * patches[i + 8], b * share * patches[i + 9]];
};

/**
 * What the patches of one square send on, those facing the same way within a `band` of height as one
 * light: sent from their power-weighted centre, `offset` in front of them.
 */
const sendFrom = (patches: Float32Array, square: readonly number[], visible: readonly FieldFixture[]) => {
    const { gain, reach, offset, minimum } = bounceConfig;
    const sums = new Map<number, number[]>();
    for (const i of square) {
        const [px, py, pz, nx, ny, nz, area] = patches.subarray(i, i + 7);
        const [r, g, b] = lightOnPatch(patches, i, visible, (gain * area) / Math.PI);
        const power = luminanceOf(r, g, b);
        if (power < minimum / 4) continue;

        const key = sendingKey(py, nx, ny, nz);
        const sum = sums.get(key) ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        sums.set(key, sum);
        const sent = [px + nx * offset, py + ny * offset, pz + nz * offset, nx, ny, nz];
        for (let k = 0; k < 6; k++) sum[k] += sent[k] * power;
        [sum[6], sum[7], sum[8], sum[9]] = [sum[6] + power, sum[7] + r, sum[8] + g, sum[9] + b];
    }
    const lights: FieldFixture[] = [];
    for (const [sx, sy, sz, nx, ny, nz, power, r, g, b] of sums.values()) {
        if (power < minimum) continue;

        const length = Math.hypot(nx, ny, nz) || 1;
        const faces: Vec3 = [nx / length, ny / length, nz / length];
        lights.push({ x: sx / power, y: sy / power, z: sz / power, r, g, b, reach, faces });
    }
    return lights;
};

/** The patches of `patches` by the `surfaceConfig.cell` square of the world they stand in, as their first index. */
const bySquare = (patches: Float32Array): Map<number, number[]> => {
    const { stride, cell } = surfaceConfig;
    const squares = new Map<number, number[]>();
    for (let i = 0; i < patches.length; i += stride) {
        const key = (Math.floor(patches[i] / cell) + 32768) * 65536 + Math.floor(patches[i + 2] / cell) + 32768;
        const square = squares.get(key) ?? [];
        squares.set(key, square);
        square.push(i);
    }
    return squares;
};

/**
 * Lights every patch of `source.surfaces` by the fixtures it faces and, where it is lit, has it send its
 * albedo's share of that light on, grouped by the square of the world it stands in: a square a step.
 */
export function* gatherBounce(source: BakeSource): Generator<undefined, BounceColumn[]> {
    const { cell } = surfaceConfig;
    const patches = source.surfaces;
    const columns: BounceColumn[] = [];
    const visible: FieldFixture[] = [];
    for (const square of bySquare(patches).values()) {
        yield;
        const x = (Math.floor(patches[square[0]] / cell) + 0.5) * cell;
        const z = (Math.floor(patches[square[0] + 2] / cell) + 0.5) * cell;
        visible.length = 0;
        addVisible(source, source.fixtures, x, z, visible);
        if (!visible.length) continue;

        const lights = sendFrom(patches, square, visible);
        if (lights.length) columns.push({ x, z, lights });
    }
    return columns;
}

/** Picks the patches of `patches` that can light a chunk at `origin` whose field starts at `floor`. */
export const patchesNear = (patches: Float32Array, origin: Vec2, floor: number): Float32Array => {
    const { stride } = surfaceConfig;
    const { cellsPerChunk, bottom, layers } = lightFieldConfig;
    const { reach } = bounceConfig;
    const kept: number[] = [];
    for (let i = 0; i < patches.length; i += stride) {
        const dx = Math.max(origin[0] - patches[i], 0, patches[i] - origin[0] - cellsPerChunk);
        const dz = Math.max(origin[1] - patches[i + 2], 0, patches[i + 2] - origin[1] - cellsPerChunk);
        const dy = Math.max(floor + bottom - patches[i + 1], 0, patches[i + 1] - floor - bottom - layers);
        if (dx * dx + dy * dy + dz * dz < reach * reach) kept.push(i);
    }
    const out = new Float32Array(kept.length * stride);
    kept.forEach((start, index) => {
        out.set(patches.subarray(start, start + stride), index * stride);
    });
    return out;
};

const scratchVisible: FieldFixture[] = [];
/** Floats of a cell as its light is gathered: red, green and blue, then the way it comes from, as long as it is bright. */
const gathered = 6;
const scratchLight = new Float32Array(lightFieldConfig.layers * gathered);
const scratchBounced = new Float32Array(lightFieldConfig.layers * gathered);

/**
 * Adds a light's share to every layer of a column of cells at `(x, z)` that it reaches, the column's
 * bottom layer centred at `base`.
 */
const addToColumn = (light: FieldFixture, x: number, z: number, base: number, out: Float32Array): void => {
    const across = (light.x - x) ** 2 + (light.z - z) ** 2;
    const reachSquared = light.reach * light.reach;
    if (across >= reachSquared) return;

    const span = Math.sqrt(reachSquared - across);
    const first = Math.max(0, Math.ceil(light.y - span - base));
    const last = Math.min(lightFieldConfig.layers - 1, Math.floor(light.y + span - base));
    const faces = light.faces;
    for (let layer = first; layer <= last; layer++) {
        const dy = base + layer - light.y;
        const distanceSquared = across + dy * dy;
        let weight = falloff(distanceSquared, light.reach);
        if (faces) {
            const toward = faces[0] * (x - light.x) + faces[1] * dy + faces[2] * (z - light.z);
            weight *= lobe(toward / Math.sqrt(distanceSquared + 1e-6));
        }
        if (weight === 0) continue;

        const at = layer * gathered;
        out[at] += light.r * weight;
        out[at + 1] += light.g * weight;
        out[at + 2] += light.b * weight;
        const pull = (luminanceOf(light.r, light.g, light.b) * weight) / Math.sqrt(distanceSquared + 1e-6);
        out[at + 3] += (light.x - x) * pull;
        out[at + 4] -= dy * pull;
        out[at + 5] += (light.z - z) * pull;
    }
};

/** Light fainter than this comes from nowhere in particular. */
export const leastLight = 1e-3;

/** Bakes the column of cells, a metre square, at `column` along x and `row` along z of the chunk, into `out`. */
const bakeColumn = (
    source: BakeSource,
    bounce: readonly BounceColumn[],
    column: number,
    row: number,
    out: Uint8Array,
): void => {
    const x = source.origin[0] + column + 0.5;
    const z = source.origin[1] + row + 0.5;
    const base = lowestCell(source.floor);
    const light = scratchLight;
    light.fill(0);
    const visible = scratchVisible;
    visible.length = 0;
    addVisible(source, source.fixtures, x, z, visible);
    for (const fixture of visible) addToColumn(fixture, x, z, base, light);

    const darkness = source.darkness[row * lightFieldConfig.cellsPerChunk + column];
    const bounced = scratchBounced;
    bounced.fill(0);
    const squareRadius = surfaceConfig.cell * Math.SQRT1_2;
    for (const square of bounce) {
        if (Math.hypot(square.x - x, square.z - z) >= bounceConfig.reach + squareRadius) continue;
        if (isBlocked(source.occupancy, [x, z], [square.x, square.z], lightFieldConfig.margin)) continue;

        for (const sent of square.lights) addToColumn(sent, x, z, base, bounced);
    }
    const again = bouncesAgain(source.outdoor, darkness);
    for (let i = 0; i < light.length; i++) light[i] += bounced[i] * again;

    const shade = shadeAt(source.seed, x, z);
    const mood = moodAt(source.seed, x, z);
    for (let layer = 0; layer < lightFieldConfig.layers; layer++) {
        const [r, g, b, wayX, wayY, wayZ] = light.subarray(layer * gathered, (layer + 1) * gathered);
        const luminance = luminanceOf(r, g, b);
        const ambient = ambientFactor(source.outdoor, shade, luminance, mood, darkness);
        const sky = skyShare(source.skyRim, base + layer - source.floor);
        const agreed = 1 / Math.max(luminance, leastLight);
        writeCell(out, blockIndex(column, layer, row), {
            light: [r, g, b],
            ambient: ambient * sky,
            way: [wayX * agreed, wayY * agreed, wayZ * agreed],
        });
    }
};

/**
 * Bakes a chunk's block of cells: the light bouncing off the surfaces around first, then every column, a step each.
 * `ComputeBake.ts` bakes the same on the GPU, byte for byte, so a change here is made there too.
 */
export function* bakeSteps(source: BakeSource): Generator<undefined, Uint8Array> {
    const bounce = yield* gatherBounce(source);
    const out = new Uint8Array(blockLength());
    for (let row = 0; row < lightFieldConfig.cellsPerChunk; row++)
        for (let column = 0; column < lightFieldConfig.cellsPerChunk; column++) {
            yield;
            bakeColumn(source, bounce, column, row, out);
        }
    return out;
}

/** Bakes a chunk's block of cells at once (see {@link bakeSteps}). */
export const bakeChunk = (source: BakeSource): Uint8Array => finished(bakeSteps(source));
