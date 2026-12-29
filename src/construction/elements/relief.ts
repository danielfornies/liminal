import { worldConfig } from '../../design/worldConfig';
import { clamp, smoothstep } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { distanceToRect } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { reliefSteps } from '../terrain';
import { distanceToPath } from './caveHollow';

/**
 * The lie of the ground within one chunk: knolls and hollows, banks, lanes worn down between their sides. It
 * settles back to the land at the border, so it needs nothing of the chunks beside it.
 */

/** How far a shape of the ground lifts it at a point, in metres; negative where it sinks. */
export type Landform = (point: Vec2) => number;

/** Metres in from the border over which the ground comes back to the land. */
const settleMeters: Vec2 = [0.6, 4.6];

/** Room left across a mound for its slopes, for every metre it rises: gentle enough to walk straight up. */
const moundSlope = 2.6;

/** A mound `height` high, or a hollow as deep where it is negative, `radius` metres across to its foot. */
export const mound =
    (center: Vec2, radius: number, height: number): Landform =>
    ([x, z]) =>
        height * (1 - smoothstep(0, radius, Math.hypot(x - center[0], z - center[1])));

/** A bank: the ground stands `height` higher on the far side of a line through `center`, facing `angle`, over `run` metres. */
const bank =
    (center: Vec2, angle: number, height: number, run: number): Landform =>
    ([x, z]) =>
        height * smoothstep(-run / 2, run / 2, (x - center[0]) * Math.cos(angle) + (z - center[1]) * Math.sin(angle));

/**
 * Banks `height` high either side of ways, beginning `half` metres from the middle of the way and rising over
 * `run`: a lane worn down by feet.
 */
export const banksAlong =
    (paths: readonly (readonly Vec2[])[], half: number, height: number, run: number): Landform =>
    ([x, z]) =>
        height * smoothstep(half, half + run, Math.min(20, ...paths.map((points) => distanceToPath(points, x, z))));

/** Ground sunk `depth` metres along `paths`, level for `half` metres either side and back up at `radius`. */
export const sunkAlong =
    (paths: readonly (readonly Vec2[])[], half: number, depth: number, radius: number): Landform =>
    ([x, z]) =>
        -depth *
        (1 - smoothstep(half, radius, Math.min(radius, ...paths.map((points) => distanceToPath(points, x, z)))));

/** The land's own roll brought level with the floor plane under `footprint`, and let go again round it. */
export const levelUnder = (context: ChunkContext, footprint: Rect): Landform => {
    const land = context.groundHeight.bind(context);
    return (point) => -land(point) * (1 - smoothstep(0.8, 3.6, distanceToRect(point, footprint)));
};

/** Shapes the chunk's ground by `forms` on top of one another, settling at its border over `settle` metres. */
export const shapeGround = (context: ChunkContext, forms: readonly Landform[], settle: Vec2 = settleMeters): void => {
    const { chunkSize: size } = worldConfig;
    const step = size / reliefSteps;
    const row = reliefSteps + 1;
    context.shapeGround(
        Array.from({ length: row * row }, (_, index) => {
            const point: Vec2 = [(index % row) * step, Math.floor(index / row) * step];
            const inset = Math.min(point[0], point[1], size - point[0], size - point[1]);
            const lift = forms.reduce((sum, form) => sum + form(point), 0);
            return lift * smoothstep(settle[0], settle[1], inset);
        }),
    );
};

/**
 * Ground as a wood grows over it, never level for long: a few knolls and hollows, now and then a bank from one
 * terrace to the next. `strength` scales it, from none at 0. It draws from a stream of its own.
 */
export const rollGround = (context: ChunkContext, strength: number): void => {
    if (strength <= 0) return;

    const { size, info } = context;
    const { coordinates, record, worldSeed } = info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'relief'));
    const forms: Landform[] = Array.from({ length: random.integer(3, 6) }, () => {
        const height = random.range(0.5, 1.7) * strength * (random.chance(0.42) ? -1 : 1);
        const radius = Math.max(random.range(2.6, 5), Math.abs(height) * moundSlope);
        return mound([random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)], radius, clamp(height, -1.3, 1.8));
    });
    if (random.chance(0.4)) {
        const height = random.range(0.8, 1.6) * strength;
        const middle: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        forms.push(bank(middle, random.range(0, Math.PI * 2), height, height * 2.4));
    }
    shapeGround(context, forms);
};
