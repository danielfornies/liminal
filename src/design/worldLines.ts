import { valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';

/**
 * Lines that wander over the whole world, such as a brook, a path or a road: each is where a slow noise is 0, so a chunk
 * works out its own stretch of one from where it lies, and its neighbours carry it on.
 */

/** The least a line's noise changes over a metre, so that a brook which hardly bends spreads into a pool and no further. */
const leastSlope = 0.0016;

/** Beyond this many metres from a line nothing asks how far off it is. */
const farOff = 40;

/**
 * How far a point lies from the line where `field` is 0, in metres, negative on one side of it. It is only right near
 * the line: where the field is over `near` it is taken to be far off.
 */
export const offLine = (field: (point: Vec2) => number, [x, z]: Vec2, near: number): number => {
    const value = field([x, z]);
    if (Math.abs(value) > near) return Math.sign(value) * farOff;

    const [dx, dz] = [field([x + 1, z]) - field([x - 1, z]), field([x, z + 1]) - field([x, z - 1])];
    const off = value / Math.max(leastSlope, Math.hypot(dx, dz) / 2);
    return Math.max(-farOff, Math.min(farOff, off));
};

/** A line that turns about once every `wavelength` metres: the noise it is the 0 of, from a stream of its own. */
export const wanderingLine =
    (stream: number, wavelength: number) =>
    ([x, z]: Vec2): number =>
        valueNoise(x / wavelength, z / wavelength, stream) +
        // A shorter length turned against the first, so that the line never lies in a flat of both and spreads.
        0.3 *
            valueNoise((x * 0.8 - z * 0.6) / (wavelength * 0.4), (x * 0.6 + z * 0.8) / (wavelength * 0.4), stream + 1);

/** The point of the line where `field` is 0 nearest to `point`, if one passes within `reach` metres of it. */
export const nearestOnLine = (field: (point: Vec2) => number, point: Vec2, reach: number): Vec2 | undefined => {
    let [x, z] = point;
    for (let step = 0; step < 4; step++) {
        const [dx, dz] = [(field([x + 1, z]) - field([x - 1, z])) / 2, (field([x, z + 1]) - field([x, z - 1])) / 2];
        const slope = dx * dx + dz * dz;
        if (slope < leastSlope ** 2) return undefined;

        const share = field([x, z]) / slope;
        [x, z] = [x - dx * share, z - dz * share];
        if (Math.hypot(x - point[0], z - point[1]) > reach) return undefined;
    }
    return [x, z];
};
