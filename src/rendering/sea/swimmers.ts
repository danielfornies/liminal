import { BufferAttribute, BufferGeometry } from 'three';
import type { Vec2, Vec3 } from '../../types/geometry';

/**
 * The shapes of what swims far off, a metre long and nose to +z: seen only as a darkness in the water, so they are all
 * outline. Each is a body drawn through rounds, and fins cut flat.
 */

/** A round of a body: how far along it lies, from -0.5 at the tail to 0.5 at the nose, and its half width and height. */
type Round = readonly [along: number, half: Vec2, lift?: number];

const sidesAround = 8;

const geometryOf = (positions: number[]): BufferGeometry => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    return geometry;
};

const bodyThrough = (rounds: readonly Round[]): number[] => {
    const corner = ([along, [wide, high], lift = 0]: Round, step: number): Vec3 => {
        const angle = (step / sidesAround) * Math.PI * 2;
        return [Math.cos(angle) * wide, Math.sin(angle) * high + lift, along];
    };
    return rounds.slice(1).flatMap((round, index) =>
        Array.from({ length: sidesAround }, (_, step) => {
            const [a, b] = [corner(rounds[index], step), corner(rounds[index], step + 1)];
            const [c, d] = [corner(round, step + 1), corner(round, step)];
            return [...a, ...b, ...c, ...a, ...c, ...d];
        }).flat(),
    );
};

/** A flat fin through its corners. */
const fin = (...corners: readonly Vec3[]): number[] =>
    corners.slice(2).flatMap((corner, index) => [...corners[0], ...corners[index + 1], ...corner]);

/** The same fin on either side. */
const fins = (...corners: readonly Vec3[]): number[] => [
    ...fin(...corners),
    ...fin(...corners.map(([x, y, z]): Vec3 => [-x, y, z])),
];

/** A shark: a blunt nose, a high fin and a tail like a sickle. */
export const sharkGeometry = (): BufferGeometry =>
    geometryOf([
        ...bodyThrough([
            [0.5, [0.004, 0.004], 0.008],
            [0.46, [0.03, 0.02], 0.006],
            [0.36, [0.058, 0.05]],
            [0.2, [0.078, 0.08]],
            [0.02, [0.075, 0.08]],
            [-0.18, [0.048, 0.054], 0.004],
            [-0.32, [0.022, 0.026], 0.008],
            [-0.4, [0.012, 0.018], 0.01],
        ]),
        ...fin([0, 0.07, 0.12], [0, 0.19, -0.02], [0, 0.165, -0.035], [0, 0.07, -0.05]),
        ...fin([0, 0.03, -0.24], [0, 0.065, -0.29], [0, 0.028, -0.3]),
        ...fins([0.06, -0.03, 0.19], [0.24, -0.09, 0.03], [0.2, -0.085, 0.02], [0.06, -0.035, 0.08]),
        ...fins([0.035, -0.04, -0.14], [0.09, -0.07, -0.21], [0.03, -0.04, -0.2]),
        ...fin([0, 0.025, -0.38], [0, 0.19, -0.5], [0, 0.17, -0.505], [0, 0.02, -0.435], [0, 0, -0.39]),
        ...fin([0, 0.02, -0.38], [0, 0.015, -0.43], [0, -0.09, -0.465], [0, -0.075, -0.45]),
    ]);

/** A small fish, all body and fork. */
export const fishGeometry = (): BufferGeometry =>
    geometryOf([
        ...fin(
            [0, 0, 0.5],
            [0, 0.15, 0.16],
            [0, 0.12, -0.1],
            [0, 0.02, -0.32],
            [0, -0.02, -0.32],
            [0, -0.12, -0.08],
            [0, -0.14, 0.16],
        ),
        ...fin([0.05, 0, 0.14], [0, 0.14, 0.1], [-0.05, 0, 0.14], [0, -0.14, 0.1]),
        ...fin([0, 0, -0.28], [0, 0.13, -0.5], [0, 0, -0.42], [0, -0.13, -0.5]),
    ]);

/** What passes in the abyss: a long head, four paddles, and a tail that goes on after the rest of it has gone by. */
export const leviathanGeometry = (): BufferGeometry =>
    geometryOf([
        ...bodyThrough([
            [0.5, [0.006, 0.004]],
            [0.47, [0.018, 0.011]],
            [0.4, [0.028, 0.02], 0.002],
            [0.355, [0.036, 0.03], 0.004],
            [0.3, [0.028, 0.028], 0.002],
            [0.22, [0.05, 0.05]],
            [0.1, [0.066, 0.068]],
            [-0.03, [0.058, 0.06]],
            [-0.15, [0.034, 0.04]],
            [-0.28, [0.018, 0.026]],
            [-0.4, [0.01, 0.018]],
            [-0.5, [0.003, 0.01]],
        ]),
        ...fins([0.045, -0.02, 0.21], [0.2, -0.07, 0.08], [0.18, -0.068, 0.055], [0.05, -0.03, 0.13]),
        ...fins([0.035, -0.02, -0.02], [0.13, -0.05, -0.12], [0.11, -0.05, -0.135], [0.034, -0.025, -0.08]),
        ...fin([0, 0.012, -0.34], [0, 0.07, -0.47], [0, 0.05, -0.5], [0, 0, -0.5]),
        ...fin([0, -0.012, -0.36], [0, -0.045, -0.47], [0, 0, -0.5]),
    ]);
