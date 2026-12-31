import { smoothstep } from '../shared/math';
import { valueNoise } from '../shared/random';

/** The noise the bed of the sea is shaped by, a function of the place in the world alone. */

/**
 * A place on the bed: its world point, how far `out` from the waterline it lies and how far `along` the shore, and how
 * `deep` before any relief.
 */
export type BedPoint = { x: number; z: number; out: number; along: number; deep: number };

/** Noise from -1 to 1, about `meters` across; each `layer` is another, and turned another way. */
export const noise = ({ x, z }: Pick<BedPoint, 'x' | 'z'>, meters: number, layer: number): number => {
    const [cos, sin] = [Math.cos(layer * 1.9), Math.sin(layer * 1.9)];
    return valueNoise((x * cos - z * sin) / meters, (x * sin + z * cos) / meters, 4100 + layer);
};

/** Sharp, winding crests in `[0, 1]`, about `meters` apart. */
export const crests = (at: Pick<BedPoint, 'x' | 'z'>, meters: number, layer: number): number =>
    1 - Math.abs(noise(at, meters, layer) * 0.68 + noise(at, meters * 0.55, layer + 0.5) * 0.42);

/** Mud settles over whatever is there: more of it, and closer together, the deeper it lies. */
export const silted = (at: BedPoint, layer: number, share = 0): boolean =>
    noise(at, 11, layer) * 0.7 + noise(at, 3.1, layer + 1) * 0.3 > 0.42 - share - smoothstep(20, 85, at.out) * 0.5;
