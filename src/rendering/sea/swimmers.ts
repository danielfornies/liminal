import type { BufferGeometry } from 'three';
import { lerp, smoothstep } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { bodyThrough, eyes, finsThrough, finThrough, geometryOf, type Part, type SkinAt, spike } from './swimmerParts';

/** A shark: a blunt nose, a high fin and a tail like a sickle, dark over a white belly. */
export const sharkGeometry = (): BufferGeometry => {
    const back = 0.5;
    const gills = [0.268, 0.256, 0.244, 0.232, 0.221];
    const body = bodyThrough(
        [
            [0.5, 0, 0, 0, 0.008],
            [0.496, 0.01, 0.008, 0.007, 0.008],
            [0.478, 0.025, 0.021, 0.015, 0.007],
            [0.44, 0.043, 0.037, 0.028, 0.004],
            [0.38, 0.06, 0.053, 0.048],
            [0.3, 0.072, 0.069, 0.067],
            // Closer together along the gills, for each slit to be told from the next.
            [0.276, 0.0747, 0.0717, 0.0705],
            [0.263, 0.0758, 0.0732, 0.0726],
            [0.25, 0.0768, 0.0745, 0.0744],
            [0.237, 0.0777, 0.0757, 0.0759],
            [0.224, 0.0784, 0.0766, 0.0771],
            [0.211, 0.0789, 0.0774, 0.0782],
            [0.1, 0.079, 0.08, 0.081],
            [-0.02, 0.071, 0.073, 0.072],
            [-0.14, 0.053, 0.055, 0.053],
            [-0.26, 0.032, 0.034, 0.031, 0.002],
            [-0.36, 0.018, 0.017, 0.016, 0.004],
            [-0.41, 0.019, 0.011, 0.011, 0.005],
            [-0.45, 0.007, 0.009, 0.008, 0.005],
            [-0.465, 0, 0, 0, 0.005],
        ],
        {
            sides: 36,
            steps: 8,
            pale: (along, up) => {
                const slit = gills.some((gill) => Math.abs(along - gill + up * 0.012) < 0.0021);
                if (slit && up > -0.5 && up < 0.42) return 0.05;

                const mouth = -0.42 - smoothstep(0.385, 0.45, along) * 0.42;
                if (along > 0.385 && along < 0.452 && Math.abs(up - mouth) < 0.1) return 0.04;

                const line = -0.2 + Math.sin(along * 23) * 0.06 + Math.sin(along * 61) * 0.03;
                return lerp(1, back, smoothstep(line - 0.09, line + 0.09, up));
            },
        },
    );
    const fin = { pale: back * 0.9 };
    return geometryOf([
        body,
        ...eyes([0.05, 0.014, 0.418], 0.0075),
        finThrough(
            [
                [[0, 0.055, 0.15], [0, 0.06, 0], 0.009],
                [[0, 0.105, 0.1], [0, 0.098, 0.006], 0.007],
                [[0, 0.155, 0.045], [0, 0.146, 0], 0.004],
                [[0, 0.188, -0.008], [0, 0.183, -0.018], 0.001],
            ],
            fin,
        ),
        finThrough(
            [
                [[0, 0.022, -0.25], [0, 0.022, -0.292], 0.003],
                [[0, 0.054, -0.287], [0, 0.052, -0.297], 0.001],
            ],
            { ...fin, spans: 4 },
        ),
        finThrough(
            [
                [[0, -0.02, -0.262], [0, -0.02, -0.3], 0.003],
                [[0, -0.05, -0.297], [0, -0.048, -0.306], 0.001],
            ],
            { ...fin, spans: 4 },
        ),
        ...finsThrough(
            [
                [[0.05, -0.034, 0.215], [0.045, -0.042, 0.1], 0.01],
                [[0.12, -0.062, 0.168], [0.11, -0.063, 0.075], 0.007],
                [[0.185, -0.088, 0.1], [0.175, -0.087, 0.045], 0.004],
                [[0.232, -0.107, 0.022], [0.226, -0.106, 0.012], 0.001],
            ],
            { ...fin, beats: true },
        ),
        ...finsThrough(
            [
                [[0.028, -0.038, -0.13], [0.022, -0.04, -0.19], 0.004],
                [[0.075, -0.062, -0.18], [0.068, -0.061, -0.208], 0.001],
            ],
            { ...fin, spans: 4 },
        ),
        finThrough(
            [
                [[0, 0.004, -0.385], [0, 0.002, -0.468], 0.008],
                [[0, 0.055, -0.432], [0, 0.046, -0.487], 0.006],
                [[0, 0.11, -0.475], [0, 0.102, -0.511], 0.004],
                [[0, 0.16, -0.525], [0, 0.157, -0.538], 0.001],
            ],
            fin,
        ),
        finThrough(
            [
                [[0, 0.006, -0.385], [0, 0.008, -0.468], 0.008],
                [[0, -0.05, -0.436], [0, -0.04, -0.482], 0.005],
                [[0, -0.115, -0.492], [0, -0.112, -0.504], 0.001],
            ],
            fin,
        ),
    ]);
};

/** A small fish: a deep body, dark along the back and silver under it, and a fork of a tail. */
export const fishGeometry = (): BufferGeometry =>
    geometryOf([
        bodyThrough(
            [
                [0.5, 0, 0, 0],
                [0.44, 0.028, 0.045, 0.045],
                [0.3, 0.056, 0.105, 0.11],
                [0.12, 0.064, 0.14, 0.145],
                [-0.08, 0.046, 0.11, 0.105],
                [-0.24, 0.02, 0.045, 0.045],
                [-0.36, 0, 0.026, 0.026],
            ],
            { sides: 8, steps: 1, pale: (_, up) => (up > 0.4 ? 0.35 : 1) },
        ),
        ...[1, -1].map((side) =>
            finThrough(
                [
                    [[0, 0.02 * side, -0.29], [0, 0, -0.38], 0.008],
                    [[0, 0.15 * side, -0.47], [0, 0.145 * side, -0.5], 0.002],
                ],
                { pale: 0.5, spans: 1, chords: 2 },
            ),
        ),
        finThrough(
            [
                [[0, 0.1, 0.2], [0, 0.07, -0.12], 0.006],
                [[0, 0.185, 0.02], [0, 0.15, -0.1], 0.002],
            ],
            { pale: 0.4, spans: 1, chords: 2 },
        ),
    ]);

/** How a point of the great creature's jaws runs from their hinge to their tip: its half width, and its height. */
export const jaws = {
    hinge: 0.385,
    tip: 0.482,
    wide: [0.026, 0.0105],
    upper: [-0.003, 0.0015],
    lower: [-0.0045, -0.0185],
};

/** A part of the lower jaw, which drops as the mouth opens, the more the further it lies from the hinge. */
const gaping = (part: Part): Part => ({
    ...part,
    skins: part.skins.map(([pale], index): Vec2 => [pale, Math.min(0, jaws.hinge - part.points[index][2])]),
});

const teeth = (): Part[] =>
    ([-1, 1] as const).flatMap((side) =>
        (['upper', 'lower'] as const).flatMap((jaw) =>
            Array.from({ length: 14 }, (_, index) => {
                const t = (index + (jaw === 'upper' ? 0.2 : 0.7)) / 14;
                const own = Math.sin(index * 12.9 + side * 4.1 + (jaw === 'upper' ? 0 : 7.7)) * 0.5 + 0.5;
                const long = (0.006 + 0.008 * own) * (jaw === 'upper' ? -1 : 1);
                const foot: Vec3 = [
                    side * lerp(jaws.wide[0], jaws.wide[1], t) * 0.86,
                    lerp(jaws[jaw][0], jaws[jaw][1], t) - long * 0.25,
                    lerp(jaws.hinge, jaws.tip, t),
                ];
                const tooth = spike(foot, [foot[0] * 1.06, foot[1] + long * 1.25, foot[2] - 0.002], 0.0021, 0.95);
                return jaw === 'lower' ? gaping(tooth) : tooth;
            }),
        ),
    );

/**
 * What lives in the abyss: a long head with its jaws a little open, for its material to open further, a ridge down its back, four paddles, and a tail
 * that goes on after the rest of it has gone by.
 */
export const leviathanGeometry = (): BufferGeometry => {
    const pale: SkinAt = (_, up) => lerp(0.85, 0.45, smoothstep(-0.6, 0.05, up));
    // Its mouth is black, from the roof of it down to its throat.
    const head: SkinAt = (along, up) => (along > 0.33 && up < -0.3 ? 0 : pale(along, up));
    const jaw: SkinAt = (along, up) => (up > 0.3 ? 0 : pale(along, up));
    const look = { sides: 44, steps: 8, pale };
    const fin = { pale: 0.42, spans: 14, chords: 8 };
    return geometryOf([
        bodyThrough(
            [
                [0.5, 0, 0, 0, 0.004],
                [0.497, 0.006, 0.004, 0.002, 0.004],
                [0.485, 0.0115, 0.0075, 0.003, 0.0045],
                [0.46, 0.0165, 0.0105, 0.004, 0.005],
                [0.425, 0.0215, 0.0145, 0.006, 0.005],
                [0.39, 0.028, 0.022, 0.0095, 0.004],
                [0.36, 0.034, 0.0285, 0.022, 0.003],
                [0.335, 0.0335, 0.0285, 0.028, 0.001],
                [0.3, 0.032, 0.029, 0.031],
                [0.25, 0.041, 0.041, 0.044],
                [0.17, 0.06, 0.06, 0.064],
                [0.08, 0.067, 0.067, 0.072],
                [-0.02, 0.06, 0.061, 0.063],
                [-0.13, 0.04, 0.044, 0.043],
                [-0.25, 0.022, 0.03, 0.026],
                [-0.37, 0.0125, 0.0215, 0.018],
                [-0.45, 0.006, 0.013, 0.012],
                [-0.5, 0, 0, 0],
            ],
            {
                ...look,
                pale: head,
                swells: (along, up) =>
                    up > 0.995
                        ? Math.abs(Math.sin(along * 71)) *
                          0.17 *
                          smoothstep(-0.46, -0.3, along) *
                          (1 - smoothstep(0.22, 0.33, along))
                        : 0,
            },
        ),
        gaping(
            bodyThrough(
                [
                    [0.488, 0, 0, 0, -0.0225],
                    [0.484, 0.006, 0.0025, 0.003, -0.0222],
                    [0.465, 0.0115, 0.0035, 0.005, -0.02],
                    [0.43, 0.017, 0.005, 0.0075, -0.0165],
                    [0.395, 0.024, 0.008, 0.011, -0.012],
                    [0.36, 0.027, 0.012, 0.014, -0.008],
                    [0.32, 0, 0, 0, -0.006],
                ],
                { ...look, sides: 28, pale: jaw },
            ),
        ),
        ...teeth(),
        ...eyes([0.0268, 0.015, 0.374], 0.004),
        ...finsThrough(
            [
                [[0.04, -0.03, 0.225], [0.04, -0.035, 0.115], 0.012],
                [[0.115, -0.055, 0.182], [0.105, -0.055, 0.083], 0.01],
                [[0.18, -0.075, 0.112], [0.165, -0.074, 0.044], 0.006],
                [[0.226, -0.088, 0.042], [0.215, -0.087, 0.024], 0.001],
            ],
            { ...fin, beats: true },
        ),
        ...finsThrough(
            [
                [[0.03, -0.022, -0.03], [0.025, -0.025, -0.115], 0.009],
                [[0.09, -0.045, -0.07], [0.08, -0.045, -0.142], 0.006],
                [[0.145, -0.06, -0.142], [0.138, -0.06, -0.16], 0.001],
            ],
            { ...fin, beats: true },
        ),
        finThrough(
            [
                [[0, 0.012, -0.33], [0, 0.004, -0.5], 0.005],
                [[0, 0.046, -0.405], [0, 0.04, -0.494], 0.004],
                [[0, 0.09, -0.49], [0, 0.087, -0.508], 0.001],
            ],
            fin,
        ),
        finThrough(
            [
                [[0, -0.01, -0.34], [0, -0.002, -0.51], 0.005],
                [[0, -0.05, -0.43], [0, -0.043, -0.512], 0.004],
                [[0, -0.112, -0.53], [0, -0.109, -0.546], 0.001],
            ],
            fin,
        ),
    ]);
};
