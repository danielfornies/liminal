import type { Vec2 } from '../types/geometry';
import type { Swell } from '../types/world';
import { clamp } from './math';

/**
 * How far a swell lifts a point, in the coordinates its corner is given in: nothing without one, and at its edge past it.
 * Each of its squares is two flat triangles, so whatever is cut along its {@link swellCreases} lies flush on it.
 */
export const swellAt = (swell: Swell | undefined, [x, z]: Vec2): number => (swell ? heightOn(swell, x, z) : 0);

/** The same by numbers alone: it is asked for several times at every corner of a room. */
const heightOn = ({ corner, cell, cells, heights }: Swell, x: number, z: number): number => {
    const across = clamp((x - corner[0]) / cell, 0, cells);
    const down = clamp((z - corner[1]) / cell, 0, cells);
    const i = Math.min(Math.floor(across), cells - 1);
    const j = Math.min(Math.floor(down), cells - 1);
    const [u, v] = [across - i, down - j];
    const first = j * (cells + 1) + i;
    const beside = heights[first + 1];
    const below = heights[first + cells + 1];
    if (u + v <= 1) return heights[first] + u * (beside - heights[first]) + v * (below - heights[first]);

    const last = heights[first + cells + 2];
    return last + (1 - u) * (below - last) + (1 - v) * (beside - last);
};

/** Which lines a swell bends along: a point lies on one wherever any of these is a whole number. */
export const swellCreases = ({ corner, cell }: Swell, [x, z]: Vec2): readonly [number, number, number] => {
    const [across, down] = [(x - corner[0]) / cell, (z - corner[1]) / cell];
    return [across, down, across + down];
};

/** How steeply a swell climbs at a point along x and along z, in metres for each metre. */
export const swellSlope = (swell: Swell, [x, z]: Vec2): Vec2 => {
    const half = swell.cell / 2;
    return [
        (heightOn(swell, x + half, z) - heightOn(swell, x - half, z)) / swell.cell,
        (heightOn(swell, x, z + half) - heightOn(swell, x, z - half)) / swell.cell,
    ];
};

/** A swell moved by `offset` on the floor plane. */
export const offsetSwell = (swell: Swell, [x, z]: Vec2): Swell => ({
    ...swell,
    corner: [swell.corner[0] + x, swell.corner[1] + z],
});
