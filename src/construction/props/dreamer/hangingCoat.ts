import type { MaterialKey } from '../../../materials/materialCatalog';
import type { Vec3 } from '../../../types/geometry';
import type { MeshBatcher } from '../../MeshBatcher';
import { stud } from './clothes';
import { bar, slab } from './frames';
import { meshStones, type Stone, stoneOf } from './stone';

/**
 * The statue's coat with nobody in it, hanging by its collar from a hook: the lapels, studs, flaps, straps and half belt
 * of `coat.ts` in the same great planes, fallen in on themselves.
 */

/** The cloth of the coat, wherever it is met as a coat and not as stone. */
export const dreamerCloth: MaterialKey = 'fabricDark';

/** Its folds from the hook at the origin, its front towards +z. */
const folds: readonly (readonly Vec3[])[] = [
    // The collar, standing at the back where the hook holds it, and its leaves falling open.
    [
        [-0.07, -0.05, 0.03],
        [0.07, -0.055, 0.03],
        [0.004, 0.006, 0],
        [0, 0, 0.026],
        [-0.085, -0.13, 0],
        [0.085, -0.13, 0],
        [0, -0.12, 0.05],
    ],
    [
        [-0.03, -0.022, 0.03],
        [-0.082, -0.075, 0.04],
        [-0.12, -0.165, 0.075],
        [-0.07, -0.18, 0.112],
        [-0.034, -0.12, 0.092],
        [-0.08, -0.12, 0.022],
    ],
    [
        [0.03, -0.022, 0.03],
        [0.08, -0.085, 0.036],
        [0.114, -0.18, 0.068],
        [0.07, -0.19, 0.1],
        [0.034, -0.125, 0.084],
        [0.08, -0.13, 0.02],
    ],
    // The lapels, the fronts and the back they hang against.
    [
        [-0.036, -0.135, 0.09],
        [-0.108, -0.19, 0.1],
        [-0.12, -0.25, 0.112],
        [-0.036, -0.42, 0.132],
        [-0.03, -0.38, 0.098],
        [-0.1, -0.24, 0.07],
    ],
    [
        [0.036, -0.14, 0.082],
        [0.104, -0.2, 0.092],
        [0.12, -0.26, 0.1],
        [0.044, -0.37, 0.12],
        [0.034, -0.34, 0.085],
        [0.1, -0.24, 0.06],
    ],
    [
        [-0.05, -0.15, 0.07],
        [-0.13, -0.24, 0.05],
        [-0.022, -0.5, 0.108],
        [-0.15, -0.55, 0.07],
        [-0.024, -1.06, 0.122],
        [-0.116, -1.1, 0.128],
        [-0.19, -1.085, 0.06],
        [-0.09, -1.07, 0.03],
        [-0.1, -0.3, 0.015],
    ],
    [
        [0.05, -0.15, 0.062],
        [0.128, -0.25, 0.045],
        [0.03, -0.5, 0.095],
        [0.15, -0.55, 0.062],
        [0.012, -1.1, 0.104],
        [0.112, -1.12, 0.138],
        [0.178, -1.08, 0.05],
        [0.09, -1.07, 0.02],
        [0.1, -0.3, 0.012],
    ],
    [
        [-0.09, -0.12, 0],
        [0.09, -0.12, 0],
        [-0.13, -0.26, 0.05],
        [0.13, -0.27, 0.045],
        [-0.17, -0.6, 0.045],
        [0.16, -0.6, 0.04],
        [-0.06, -0.5, -0.03],
        [-0.05, -1.09, -0.052],
        [-0.18, -1.07, 0.03],
        [0.006, -1.07, 0.03],
    ],
    [
        [0.08, -0.13, 0],
        [0.02, -0.3, 0.05],
        [0.14, -0.4, 0.04],
        [0.05, -0.5, -0.035],
        [0.062, -1.06, -0.06],
        [0.17, -1.09, 0.02],
        [0.012, -1.075, 0],
        [0.02, -0.5, 0],
    ],
    // The half belt.
    [
        [-0.075, -0.46, -0.02],
        [0.075, -0.468, -0.022],
        [-0.075, -0.505, -0.02],
        [0.075, -0.513, -0.022],
        [-0.07, -0.465, -0.05],
        [0.07, -0.473, -0.053],
        [-0.07, -0.5, -0.05],
        [0.07, -0.508, -0.053],
    ],
];

/** An empty sleeve: slid down off the shoulder, folded once at the elbow and hanging to its cuff. */
const sleeveStones = (side: -1 | 1): Stone[] => {
    const elbow: Vec3 = [side * 0.196, -0.52, 0.05];
    const wrist: Vec3 = [side * 0.19, -0.775, 0.085 + side * 0.008];
    return [
        stoneOf('arms', [
            [side * 0.06, -0.09, 0.012],
            [side * 0.07, -0.16, 0.07],
            [side * 0.15, -0.2, 0.02],
            [side * 0.176, -0.27, 0.062],
            [side * 0.19, -0.3, 0.012],
            [side * 0.1, -0.33, 0],
            [side * 0.11, -0.33, 0.07],
        ]),
        bar(
            'arms',
            { at: [side * 0.15, -0.24, 0.036], wide: 0.044, deep: 0.05, turn: 0.4 },
            { at: elbow, wide: 0.036, deep: 0.056, turn: 0.4 + side * 0.3 },
            5,
        ),
        bar(
            'forearm',
            { at: [elbow[0] - side * 0.004, elbow[1] + 0.03, elbow[2] + 0.004], wide: 0.039, deep: 0.058, turn: 0.2 },
            { at: wrist, wide: 0.034, deep: 0.055, turn: 0.2 + side * 0.4 },
            4,
        ),
        bar(
            'forearm',
            { at: [wrist[0], wrist[1] + 0.066, wrist[2] - 0.009], wide: 0.045, deep: 0.067, turn: 0.2 + side * 0.35 },
            { at: [wrist[0], wrist[1] - 0.004, wrist[2]], wide: 0.042, deep: 0.063, turn: 0.2 + side * 0.4 },
            4,
        ),
        slab('forearm', [side * 0.226, wrist[1] + 0.03, wrist[2] + 0.02], [0, 0, 1], [0, 1, 0], [0.06, 0.024, 0.02]),
    ];
};

const stones = (): Stone[] => [
    ...folds.map((points) => stoneOf('trunk', points)),
    ...sleeveStones(-1),
    ...sleeveStones(1),
    ...[-0.055, 0.055].map((x) => stud('trunk', [x, -0.487, -0.052], [0, 0, -1])),
    stud('trunk', [0.072, -0.44, 0.1], [0.2, 0, 1]),
    stud('trunk', [0.074, -0.545, 0.106], [0.2, 0, 1]),
    slab('skirts', [-0.1, -0.66, 0.114], [1, -0.1, 0.12], [0, 1, 0.03], [0.095, 0.05, 0.034]),
    slab('skirts', [0.1, -0.7, 0.112], [1, 0.1, -0.02], [0, 1, 0.04], [0.095, 0.05, 0.034]),
];

/** The empty coat hanging from a hook whose end is `hook`, its front towards +z of the frame it is drawn in. */
export const drawHangingCoat = (mesh: MeshBatcher, hook: Vec3): void =>
    mesh.withFrame(
        { position: [hook[0], hook[2]], turns: 0 },
        () => mesh.faceted(dreamerCloth, 'dreamer:hangingCoat', () => meshStones(stones())),
        hook[1],
    );
