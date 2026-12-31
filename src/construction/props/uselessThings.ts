import type { MaterialKey } from '../../materials/materialCatalog';
import { typedKeys } from '../../shared/objects';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { windThrough } from '../elements/bentShafts';
import type { MeshBatcher } from '../MeshBatcher';
import { capsule, ellipsoid, roundCone, smoothUnion, subtract } from '../sculpt/sdf';
import { simplified } from '../sculpt/simplify';

/**
 * Household things made with great care so that they cannot be used. Each stands on whatever is under its frame, facing
 * +z, half a metre across at most, and none has a collider: the plinth it is shown on has.
 */

/** A bar bent through `points`, as thick as `girth`, in as many pieces as it has bends to show. */
const bar = (mesh: MeshBatcher, material: MaterialKey, points: readonly Vec3[], girth: number, sides = 8): void =>
    windThrough(mesh, material, points, girth, { sides, pieces: points.length * 5 });

/** A shoe with a toe at both ends, so that it can only be walked in by staying where it is. */
const twoToedShoe = () =>
    subtract(
        smoothUnion(
            0.05,
            roundCone([0, 0.055, 0.06], [0, 0.045, 0.24], 0.055, 0.045),
            roundCone([0, 0.055, -0.06], [0, 0.045, -0.24], 0.055, 0.045),
            ellipsoid([0, 0.1, 0], [0.06, 0.08, 0.1]),
        ),
        ellipsoid([0, 0.19, 0], [0.042, 0.09, 0.075]),
        0.01,
    );

const drawings = {
    /** A teapot whose spout comes round and pours into its own lid. */
    teapot: ({ mesh }) => {
        const glaze = 'celadon';
        mesh.lathe(
            glaze,
            [0, 0, 0],
            [
                [0.09, 0],
                [0.1, 0.015],
                [0.17, 0.09],
                [0.18, 0.15],
                [0.14, 0.23],
                [0.075, 0.265],
                [0.06, 0.262],
            ],
            28,
        );
        bar(
            mesh,
            glaze,
            [
                [0.14, 0.1, 0],
                [0.25, 0.14, 0],
                [0.3, 0.27, 0],
                [0.24, 0.41, 0],
                [0.11, 0.46, 0],
                [0.02, 0.4, 0],
                [0, 0.3, 0],
            ],
            0.024,
            12,
        );
        bar(
            mesh,
            glaze,
            [
                [-0.14, 0.2, 0],
                [-0.26, 0.22, 0],
                [-0.27, 0.12, 0],
                [-0.16, 0.08, 0],
            ],
            0.014,
        );
    },
    /** A hammer whose handle has been tied in a knot. */
    hammer: ({ mesh }) => {
        bar(
            mesh,
            'pineWood',
            [
                [0, 0.02, 0],
                [0.02, 0.1, 0.02],
                [0.1, 0.19, 0.05],
                [0.06, 0.29, 0],
                [-0.07, 0.27, -0.045],
                [-0.08, 0.17, 0.0],
                [0.02, 0.14, 0.055],
                [0.09, 0.24, -0.02],
                [0.03, 0.34, -0.03],
                [0, 0.42, 0],
                [0, 0.5, 0],
            ],
            0.017,
            10,
        );
        mesh.cylinder('pineWood', [0, 0], 0.03, [0, 0.03], { segments: 12 });
        mesh.roundedBox('metalDark', [-0.055, 0.47, -0.026], [0.05, 0.53, 0.026], 0.006, 1);
        mesh.tube('metalDark', [0.05, 0.5, 0], [0.1, 0.5, 0], 0.031, 12, true);
        for (const z of [-0.013, 0.013])
            mesh.taperedTube('metalDark', [-0.05, 0.505, z], [-0.13, 0.475, z * 1.6], [0.014, 0.004], 6);
    },
    /** A mug with its handle on the inside. */
    mug: ({ mesh }) => {
        mesh.lathe(
            'enamelCream',
            [0, 0, 0],
            [
                [0, 0],
                [0.15, 0],
                [0.16, 0.012],
                [0.16, 0.34],
                [0.153, 0.35],
                [0.146, 0.34],
                [0.146, 0.02],
                [0, 0.02],
            ],
            28,
        );
        mesh.torus('lacquerRed', [0, 0.345, 0], 0.153, 0.006, { axis: 'y' });
        bar(
            mesh,
            'enamelCream',
            [
                [0.146, 0.31, 0],
                [0.05, 0.36, 0],
                [-0.02, 0.25, 0],
                [0.05, 0.12, 0],
                [0.146, 0.13, 0],
            ],
            0.016,
        );
    },
    /** Spectacles for three eyes in a row, on a little stand. */
    spectacles: ({ mesh }) => {
        const at = 0.3;
        for (const x of [-0.17, 0, 0.17]) {
            mesh.torus('bakelite', [x, at, 0.06], 0.068, 0.009, { axis: 'z' });
            mesh.tube('glass', [x, at, 0.058], [x, at, 0.062], 0.066, 18, true);
        }
        for (const x of [-0.085, 0.085])
            bar(
                mesh,
                'bakelite',
                [
                    [x - 0.018, at + 0.012, 0.062],
                    [x, at + 0.028, 0.066],
                    [x + 0.018, at + 0.012, 0.062],
                ],
                0.006,
                6,
            );
        for (const side of [-1, 1])
            bar(
                mesh,
                'bakelite',
                [
                    [side * 0.24, at + 0.02, 0.06],
                    [side * 0.25, at + 0.02, -0.08],
                    [side * 0.25, at + 0.01, -0.2],
                    [side * 0.245, at - 0.06, -0.25],
                ],
                0.006,
                6,
            );
        mesh.cylinder('brass', [0, 0], 0.09, [0, 0.016], { segments: 20 });
        mesh.tube('brass', [0, 0.016, 0], [0, at + 0.02, 0.03], 0.007, 8);
        mesh.tube('brass', [-0.1, at + 0.026, 0.05], [0.1, at + 0.026, 0.05], 0.006, 6, true);
    },
    /** A ladder with every one of its rungs at the top, where they are wanted. */
    ladder: ({ mesh }) => {
        const [half, tall] = [0.13, 0.95];
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { pitch: -0.04 } }, () => {
            for (const side of [-1, 1])
                mesh.box('pineWood', [side * half - 0.014, 0, -0.022], [side * half + 0.014, tall, 0.022]);
            for (let rung = 0; rung < 9; rung++)
                mesh.tube('pineWood', [-half, 0.92 - rung * 0.034, 0], [half, 0.92 - rung * 0.034, 0], 0.011, 7);
        });
        mesh.box('metalDark', [-half - 0.04, 0, -0.05], [half + 0.04, 0.012, 0.05]);
    },
    /** A fork whose tines have come into leaf, and curl. */
    fork: ({ mesh }) => {
        mesh.cylinder('marbleBlack', [0, 0], 0.09, [0, 0.03], { segments: 20 });
        mesh.taperedTube('chrome', [0, 0.03, 0], [0, 0.42, 0], [0.018, 0.01], 10);
        mesh.ellipsoid('chrome', [0, 0.46, 0], [0.055, 0.05, 0.012]);
        for (const [tine, x] of [-0.045, -0.015, 0.015, 0.045].entries()) {
            const lean = tine < 2 ? -1 : 1;
            const [high, curl] = [0.62 + (tine % 3) * 0.06, 0.045 + (tine === 0 || tine === 3 ? 0.02 : 0)];
            const spiral = Array.from({ length: 9 }, (_, index): Vec3 => {
                const angle = (index / 8) * Math.PI * 3;
                const reach = curl * (1 - index / 11);
                return [
                    x * 1.4 + lean * (curl - Math.cos(angle) * reach),
                    high + Math.sin(angle) * reach,
                    0.002 * index,
                ];
            });
            bar(mesh, 'chrome', [[x, 0.48, 0], [x * 1.3, 0.55, 0], ...spiral], 0.0065, 6);
        }
    },
    /** A candle lying on two stands, lit in the middle. */
    candle: ({ mesh }) => {
        for (const x of [-0.17, 0.17]) {
            mesh.cylinder('brass', [x, 0], 0.05, [0, 0.012], { segments: 16 });
            mesh.tube('brass', [x, 0.012, 0], [x, 0.17, 0], 0.007, 8);
            mesh.torus('brass', [x, 0.196, 0], 0.03, 0.006, { axis: 'x' });
        }
        mesh.tube('candleWax', [-0.27, 0.196, 0], [0.27, 0.196, 0], 0.024, 14, true);
        mesh.ellipsoid('candleWax', [0, 0.2, 0], [0.045, 0.026, 0.028]);
        for (const [x, length] of [
            [-0.02, 0.09],
            [0.012, 0.13],
            [0.035, 0.06],
        ])
            mesh.taperedTube('candleWax', [x, 0.18, 0.02], [x, 0.18 - length, 0.022], [0.008, 0.005], 6);
        mesh.tube('inkBlack', [0, 0.22, 0], [0, 0.245, 0], 0.0025, 4);
        mesh.ellipsoid('candleFlame', [0, 0.285, 0], [0.013, 0.042, 0.013]);
        for (const side of [-1, 1]) mesh.tube('inkBlack', [side * 0.27, 0.196, 0], [side * 0.3, 0.2, 0], 0.0025, 4);
    },
    /** Two saucepans made mouth to mouth, with no way in. */
    saucepans: ({ mesh }) => {
        mesh.lathe(
            'copper',
            [0, 0, 0],
            [
                [0, 0],
                [0.15, 0],
                [0.16, 0.015],
                [0.16, 0.13],
                [0.168, 0.14],
                [0.16, 0.15],
                [0.16, 0.265],
                [0.15, 0.28],
                [0, 0.28],
            ],
            30,
        );
        for (const [side, y] of [
            [1, 0.1],
            [-1, 0.18],
        ]) {
            mesh.taperedTube('metalDark', [side * 0.155, y, 0], [side * 0.42, y + 0.03, 0], [0.012, 0.015], 8);
            mesh.torus('metalDark', [side * 0.435, y + 0.032, 0], 0.016, 0.005, { axis: 'z' });
        }
    },
    /** Scissors with a handle at each end, and so no blades. */
    scissors: ({ mesh }) => {
        mesh.cylinder('marbleWhite', [0, 0], 0.1, [0, 0.03], { segments: 20 });
        mesh.tube('chrome', [0, 0.03, 0], [0, 0.32, -0.012], 0.006, 8);
        for (const side of [-1, 1]) {
            const [low, high]: [Vec3, Vec3] = [
                [side * -0.075, 0.18, side * 0.006],
                [side * 0.075, 0.46, side * 0.006],
            ];
            mesh.taperedTube('chrome', low, high, [0.011, 0.011], 8);
            mesh.torus('lacquerRed', [low[0] * 1.35, low[1] - 0.04, low[2]], 0.045, 0.01, { axis: 'z' });
            mesh.torus('lacquerRed', [high[0] * 1.35, high[1] + 0.04, high[2]], 0.045, 0.01, { axis: 'z' });
        }
        mesh.tube('brass', [0, 0.32, -0.018], [0, 0.32, 0.018], 0.014, 10, true);
    },
    /** A shoe with a toe at both ends. */
    shoe: ({ mesh }) => {
        mesh.withFrame({ position: [0, 0], turns: 1, pose: { scale: 1.25 } }, () => {
            mesh.sculpture('bootLeather', 'twoToedShoe', 0.012, twoToedShoe);
            for (const side of [-1, 1])
                for (let lace = 0; lace < 3; lace++)
                    mesh.tube(
                        'linen',
                        [-0.025, 0.137 - lace * 0.012, side * (0.082 + lace * 0.022)],
                        [0.025, 0.137 - lace * 0.012, side * (0.082 + lace * 0.022)],
                        0.0028,
                        4,
                    );
        });
    },
    /** An hourglass laid on its side, where it is always the same time. */
    hourglass: ({ mesh }) => {
        const y = 0.13;
        for (const side of [-1, 1]) {
            mesh.tube('mahogany', [side * 0.21, y, 0], [side * 0.235, y, 0], 0.125, 24, true);
            mesh.taperedTube('glass', [side * 0.2, y, 0], [side * 0.08, y, 0], [0.095, 0.075], 18, true);
            mesh.taperedTube('glass', [side * 0.08, y, 0], [0, y, 0], [0.075, 0.008], 18, true);
            mesh.ellipsoid('sand', [side * 0.13, y - 0.058, 0], [0.07, 0.026, 0.06]);
        }
        for (const angle of [0.6, 2.54, 4.71]) {
            const [up, out] = [Math.sin(angle) * 0.108, Math.cos(angle) * 0.108];
            mesh.tube('mahogany', [-0.21, y + up, out], [0.21, y + up, out], 0.008, 7);
        }
    },
    /** A watering can that waters itself. */
    wateringCan: ({ mesh }) => {
        mesh.cylinder('enamelGreen', [0, 0], 0.13, [0, 0.24], { segments: 24, topRadius: 0.115, capped: false });
        mesh.disc('enamelGreen', [0, 0], [0.06, 0.115], 0.24);
        mesh.disc('stillBlackWater', [0, 0], [0, 0.115], 0.19);
        bar(
            mesh,
            'enamelGreen',
            [
                [0.12, 0.06, 0],
                [0.24, 0.12, 0],
                [0.31, 0.29, 0],
                [0.27, 0.45, 0],
                [0.14, 0.5, 0],
                [0.04, 0.45, 0],
            ],
            0.017,
            10,
        );
        mesh.taperedTube('brass', [0.05, 0.46, 0], [0.005, 0.4, 0], [0.018, 0.048], 14);
        for (const [x, z] of [
            [0, 0],
            [0.022, 0.018],
            [-0.02, 0.016],
            [0.004, -0.024],
        ])
            mesh.tube('glass', [x, 0.4, z], [x, 0.19, z], 0.0022, 4);
        bar(
            mesh,
            'enamelGreen',
            [
                [-0.12, 0.2, 0],
                [-0.24, 0.24, 0],
                [-0.24, 0.1, 0],
                [-0.13, 0.06, 0],
            ],
            0.01,
        );
    },
} as const satisfies Record<string, (context: ChunkContext) => void>;

/** A thing made so that it cannot be used. */
export type UselessThing = keyof typeof drawings;
export const uselessThings: readonly UselessThing[] = typedKeys(drawings);

/** One useless thing, `scale` times the size it would be if it were any use. */
export const addUselessThing = (
    context: ChunkContext,
    placement: PropPlacement,
    thing: UselessThing,
    scale = 1,
): void =>
    context.withFrame({ ...placement, decay: 'whole', pose: { ...placement.pose, scale } }, () =>
        drawings[thing](context),
    );

/** The shoe of somebody who is not in it: +z is its toe. `shaft` is how far it comes up the leg. */
const shoeSolid = (shaft: number) => () =>
    subtract(
        smoothUnion(
            0.04,
            roundCone([0, 0.05, 0.02], [0, 0.035, 0.17], 0.045, 0.036),
            ellipsoid([0, 0.045, -0.07], [0.042, 0.05, 0.06]),
            capsule([0, 0.07, -0.05], [0, 0.07 + shaft, -0.055], 0.045),
        ),
        capsule([0, 0.12, -0.05], [0, 0.25 + shaft, -0.055], 0.032),
        0.008,
    );

/** A pair of shoes set down side by side as if somebody stood in them, facing +z. */
export const addEmptyShoes = (
    context: ChunkContext,
    placement: PropPlacement,
    { material, boots, scale = 1 }: { material: MaterialKey; boots: boolean; scale?: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const shaft = boots ? 0.17 : 0.02;
        for (const side of [-1, 1])
            mesh.withFrame({ position: [side * 0.085, 0], turns: 0, pose: { scale, yaw: side * 0.09 } }, () => {
                mesh.withoutRefinement(() =>
                    mesh.sculpture(material, `emptyShoe:${shaft}`, 0.012, shoeSolid(shaft), (shoe) =>
                        simplified(shoe, 0.3),
                    ),
                );
                mesh.box('rubber', [-0.036, 0, -0.115], [0.036, 0.014, -0.03]);
            });
    });
