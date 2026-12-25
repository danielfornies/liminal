import type { BufferGeometry } from 'three';
import { lerp, smoothstep } from '../../shared/math';
import { bodyThrough, eyes, finsThrough, finThrough, geometryOf } from './swimmerParts';

/** The whales of the sea, drawn as the rest of what swims there is (`swimmerParts.ts`), their flukes lying flat. */

/** How many pleats would run round a humpback, were its throat all the way round. */
const pleats = 24;

/** A humpback: knobs on its head, a pleated white throat, and pale flippers a third as long as itself. */
export const humpbackGeometry = (): BufferGeometry => {
    const back = 0.4;
    const pleatAt = (along: number, up: number) =>
        Math.cos(Math.asin(up) * pleats) *
        smoothstep(-0.05, -0.2, up) *
        smoothstep(-0.02, 0.08, along) *
        smoothstep(0.5, 0.47, along);
    const flipper = { pale: 0.85, beats: true, spans: 30, knobs: 9 };
    return geometryOf([
        bodyThrough(
            [
                [0.5, 0, 0, 0, -0.005],
                [0.496, 0.018, 0.008, 0.012, -0.005],
                [0.475, 0.042, 0.018, 0.03, -0.004],
                [0.43, 0.063, 0.031, 0.06, -0.002],
                [0.36, 0.08, 0.046, 0.09],
                [0.27, 0.095, 0.067, 0.11],
                [0.15, 0.104, 0.085, 0.116],
                [0.03, 0.098, 0.088, 0.1],
                [-0.1, 0.075, 0.073, 0.072],
                [-0.22, 0.046, 0.05, 0.044],
                [-0.33, 0.026, 0.034, 0.028],
                [-0.41, 0.014, 0.022, 0.018],
                [-0.46, 0.008, 0.012, 0.01],
                [-0.48, 0, 0, 0],
            ],
            {
                sides: pleats * 4,
                steps: 6,
                pale: (along, up) => {
                    const mouth = 0.02 - smoothstep(0.46, 0.33, along) * 0.3;
                    if (along > 0.33 && Math.abs(up - mouth) < 0.05) return 0.05;

                    const white = lerp(1, back, smoothstep(-0.42, -0.14, up + Math.sin(along * 31) * 0.08));
                    return white * (0.68 + 0.32 * pleatAt(along, up));
                },
                swells: (along, up) => {
                    const knob = Math.max(0, Math.sin(along * 157)) * smoothstep(0.35, 0.38, along);
                    const isRowed = Math.abs(up - 0.45) < 0.09 || up > 0.99;
                    return 0.03 * pleatAt(along, up) + (isRowed ? knob * 0.07 : 0);
                },
            },
        ),
        ...eyes([0.0835, -0.018, 0.328], 0.005),
        ...finsThrough(
            [
                [[0.07, -0.03, 0.27], [0.066, -0.035, 0.19], 0.012],
                [[0.145, -0.095, 0.24], [0.135, -0.095, 0.155], 0.01],
                [[0.205, -0.16, 0.17], [0.19, -0.16, 0.1], 0.007],
                [[0.245, -0.22, 0.07], [0.236, -0.217, 0.042], 0.001],
            ],
            flipper,
        ),
        finThrough(
            [
                [[0, 0.058, -0.09], [0, 0.05, -0.2], 0.008],
                [[0, 0.08, -0.15], [0, 0.074, -0.188], 0.005],
                [[0, 0.092, -0.182], [0, 0.09, -0.192], 0.001],
            ],
            { pale: back * 0.9 },
        ),
        ...finsThrough(
            [
                [[0, 0, -0.4], [0, 0, -0.475], 0.009],
                [[0.055, 0, -0.44], [0.05, 0, -0.5], 0.006],
                [[0.115, 0, -0.485], [0.108, 0, -0.513], 0.003],
                [[0.158, 0, -0.525], [0.153, 0, -0.533], 0.001],
            ],
            { pale: back },
        ),
    ]);
};

/** A sperm whale: a third of it one great blunt head, a thin white jaw hung under it, and knuckles down its tail. */
export const spermWhaleGeometry = (): BufferGeometry => {
    const hide = 0.42;
    return geometryOf([
        bodyThrough(
            [
                [0.5, 0, 0, 0, 0.018],
                [0.4985, 0.03, 0.03, 0.028, 0.016],
                [0.49, 0.047, 0.05, 0.045, 0.014],
                [0.47, 0.055, 0.061, 0.053, 0.012],
                [0.42, 0.062, 0.068, 0.058, 0.01],
                [0.32, 0.07, 0.074, 0.066, 0.006],
                [0.22, 0.08, 0.08, 0.08],
                [0.1, 0.088, 0.084, 0.09],
                [-0.03, 0.082, 0.078, 0.082],
                [-0.15, 0.062, 0.062, 0.06],
                [-0.27, 0.038, 0.044, 0.038],
                [-0.37, 0.02, 0.028, 0.022],
                [-0.44, 0.01, 0.015, 0.012],
                [-0.48, 0, 0, 0],
            ],
            {
                sides: 48,
                steps: 8,
                pale: (along, up) => lerp(hide * 1.5, hide, smoothstep(-0.95, -0.6, up)) * (along > 0.49 ? 1.15 : 1),
                swells: (along, up) =>
                    up > 0.98
                        ? Math.abs(Math.sin(along * 95)) *
                          0.16 *
                          smoothstep(-0.44, -0.38, along) *
                          smoothstep(-0.18, -0.24, along)
                        : 0,
            },
        ),
        bodyThrough(
            [
                [0.442, 0, 0, 0, -0.066],
                [0.437, 0.006, 0.003, 0.004, -0.066],
                [0.4, 0.0085, 0.0045, 0.006, -0.0665],
                [0.32, 0.013, 0.007, 0.008, -0.067],
                [0.25, 0.026, 0.012, 0.014, -0.066],
                [0.17, 0, 0, 0, -0.06],
            ],
            { sides: 20, steps: 5, pale: () => 0.9 },
        ),
        ...eyes([0.0735, -0.031, 0.218], 0.004),
        ...finsThrough(
            [
                [[0.072, -0.045, 0.17], [0.068, -0.05, 0.1], 0.01],
                [[0.115, -0.075, 0.14], [0.102, -0.075, 0.075], 0.007],
                [[0.142, -0.095, 0.095], [0.134, -0.094, 0.076], 0.001],
            ],
            { pale: hide, beats: true },
        ),
        finThrough(
            [
                [[0, 0.06, -0.1], [0, 0.045, -0.25], 0.013],
                [[0, 0.08, -0.17], [0, 0.066, -0.22], 0.009],
                [[0, 0.087, -0.195], [0, 0.083, -0.208], 0.002],
            ],
            { pale: hide },
        ),
        ...finsThrough(
            [
                [[0, 0, -0.41], [0, 0, -0.49], 0.01],
                [[0.07, 0, -0.455], [0.062, 0, -0.518], 0.007],
                [[0.138, 0, -0.51], [0.132, 0, -0.526], 0.001],
            ],
            { pale: hide },
        ),
    ]);
};
