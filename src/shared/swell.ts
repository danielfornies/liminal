import type { Vec2 } from '../types/geometry';
import type { Swell } from '../types/world';
import { clamp } from './math';

/**
 * How far a swell lifts a point, in the coordinates its corner is given in: nothing without one, and at its edge past it.
 * Each of its squares is two flat triangles, so whatever is cut along its {@link swellCreases} lies flush on it.
 */
export const swellAt = (swell: Swell | undefined, [x, z]: Vec2): number => {
    if (!swell) return 0;

    const { corner, cell, cells, heights } = swell;
    const [across, down] = [x - corner[0], z - corner[1]].map((metres) => clamp(metres / cell, 0, cells));
    const [i, j] = [across, down].map((at) => Math.min(Math.floor(at), cells - 1));
    const [u, v] = [across - i, down - j];
    const at = (column: number, line: number) => heights[(j + line) * (cells + 1) + i + column];
    if (u + v <= 1) return at(0, 0) + u * (at(1, 0) - at(0, 0)) + v * (at(0, 1) - at(0, 0));

    return at(1, 1) + (1 - u) * (at(0, 1) - at(1, 1)) + (1 - v) * (at(1, 0) - at(1, 1));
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
        (swellAt(swell, [x + half, z]) - swellAt(swell, [x - half, z])) / swell.cell,
        (swellAt(swell, [x, z + half]) - swellAt(swell, [x, z - half])) / swell.cell,
    ];
};

/** A swell moved by `offset` on the floor plane. */
export const offsetSwell = (swell: Swell, [x, z]: Vec2): Swell => ({
    ...swell,
    corner: [swell.corner[0] + x, swell.corner[1] + z],
});
