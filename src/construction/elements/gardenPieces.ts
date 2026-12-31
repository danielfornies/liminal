import { polarOffset } from '../../shared/geometry';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { extrudeOutline } from './facadeSite';

/** Marble for gardens in heaven: a round temple, beds and a basin to quarter a court, a niche for its corners. */

/** How far a garden temple's lowest step reaches from its middle. */
export const templeReach = 3.3;

/** A round temple on two low steps about `center`: eight columns, an entablature and a ribbed dome with a gilt ball. */
export const addGardenTemple = (context: ChunkContext, center: Vec2): void =>
    context.withFrame({ position: center, turns: 0, elevation: 0, decay: 'whole' }, () => {
        const { mesh } = context;
        const steps: Vec2[] = [
            [templeReach, 0.14],
            [templeReach - 0.4, 0.28],
        ];
        for (const [radius, top] of steps) {
            mesh.cylinder('heavenWhite', [0, 0], radius, [top - 0.5, top], { segments: 40 });
            const outline = Array.from({ length: 24 }, (_, corner): [number, number, number] => {
                const angle = (corner / 24) * Math.PI * 2;
                return onCircle(angle, radius, top);
            });
            context.addFloorPolygon(outline);
        }
        mesh.disc('spireGold', [0, 0], [1.3, 1.38], 0.285);
        const [ring, foot, springing] = [2.35, 0.28, 3.5];
        for (let column = 0; column < 8; column++) {
            const angle = ((column + 0.5) / 8) * Math.PI * 2;
            const [x, z] = polarOffset(angle, ring);
            mesh.lathe(
                'heavenWhite',
                [x, foot, z],
                [
                    [0.28, 0],
                    [0.28, 0.08],
                    [0.23, 0.16],
                    [0.2, 0.24],
                    [0.205, 1],
                    [0.165, springing - foot - 0.3],
                    [0.2, springing - foot - 0.26],
                    [0.18, springing - foot - 0.2],
                    [0.3, springing - foot - 0.06],
                    [0.3, springing - foot],
                ],
                14,
            );
            context.addCircleCollider([x, z], 0.24);
        }
        // The entablature, the drum's cornice and the dome, in one turning; its underside is the ceiling.
        const [inside, outside] = [ring - 0.27, ring + 0.27];
        mesh.lathe(
            'heavenWhite',
            [0, springing, 0],
            [
                [inside, 0],
                [outside, 0],
                [outside, 0.3],
                [outside + 0.22, 0.42],
                [outside + 0.22, 0.52],
                [outside - 0.12, 0.6],
                [outside - 0.2, 0.95],
                [outside * 0.86, 1.4],
                [outside * 0.64, 1.85],
                [outside * 0.34, 2.16],
                [0.12, 2.28],
                [0, 2.29],
            ],
            32,
        );
        mesh.lathe(
            'spireVault',
            [0, springing, 0],
            [
                [0, 1.95],
                [inside * 0.4, 1.86],
                [inside * 0.75, 1.42],
                [inside * 0.95, 0.75],
                [inside, 0],
            ],
            32,
        );
        mesh.sphere('spireGold', [0, springing + 2.45, 0], 0.2, 12);
        context.addSight([0, 0], 2.6);
    });

/** A square bed raised in a marble kerb, `half` from its middle to its edge, planted with low white flowers. */
export const addMarbleBed = (context: ChunkContext, [x, z]: Vec2, half: number): void => {
    const { mesh } = context;
    const thickness = 0.2;
    for (const [x0, z0, x1, z1] of [
        [-half, -half, half, -half + thickness],
        [-half, half - thickness, half, half],
        [-half, -half + thickness, -half + thickness, half - thickness],
        [half - thickness, -half + thickness, half, half - thickness],
    ]) {
        mesh.box('spireMarble', [x + x0, 0, z + z0], [x + x1, 0.42, z + z1], ['bottom']);
        mesh.box('spireGold', [x + x0, 0.42, z + z0], [x + x1, 0.45, z + z1], ['bottom']);
    }
    mesh.level('heavenLawn', { x0: x - half + 0.1, z0: z - half + 0.1, x1: x + half - 0.1, z1: z + half - 0.1 }, 0.36);
    context.addBoxCollider({ x0: x - half, z0: z - half, x1: x + half, z1: z + half });
};

/** A round basin on a foot, its water level with the rim. */
export const addGardenBasin = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    mesh.lathe(
        'spireMarble',
        [x, 0, z],
        [
            [0.7, 0],
            [0.7, 0.1],
            [0.3, 0.2],
            [0.24, 0.55],
            [0.4, 0.66],
            [1, 0.84],
            [1.06, 0.95],
            [0.96, 0.95],
            [0.9, 0.88],
        ],
        28,
    );
    mesh.disc('spireWater', [x, z], [0, 0.94], 0.9);
    mesh.disc('spireGold', [x, z], [1.02, 1.07], 0.955);
    context.addCircleCollider([x, z], 1.05);
    context.addSight([x, z], 1);
};

/** A tabernacle: a gabled canopy of marble on two slim shafts before a gilt niche, facing +z. */
export const addTabernacle = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, deep, springing] = [0.6, 0.38, 2.5];
        mesh.box('spireMarble', [-half - 0.1, 0, -deep], [half + 0.1, 0.5, deep + 0.08]);
        mesh.box('spireMarble', [-half, 0.5, -deep], [half, springing, -deep + 0.2]);
        mesh.box('spireGold', [-half + 0.14, 0.62, -deep + 0.2], [half - 0.14, springing - 0.1, -deep + 0.215], ['n']);
        for (const x of [-half + 0.07, half - 0.07]) {
            mesh.cylinder('spireMarble', [x, deep - 0.08], 0.055, [0.5, springing], { segments: 10 });
            for (const y of [0.5, springing - 0.12])
                mesh.cylinder('spireGold', [x, deep - 0.08], 0.09, [y, y + 0.12], { segments: 10 });
            mesh.cylinder('spireMarble', [x, deep - 0.08], 0.09, [springing + 0.15, springing + 1], {
                segments: 4,
                topRadius: 0.01,
            });
        }
        mesh.box('spireMarble', [-half - 0.05, springing, -deep], [half + 0.05, springing + 0.15, deep + 0.05]);
        extrudeOutline(
            mesh,
            'spireMarble',
            [
                [-half, springing + 0.15],
                [half, springing + 0.15],
                [0, springing + 1.35],
            ],
            [-deep, deep],
        );
        mesh.sphere('spireGold', [0, springing + 0.55, deep], 0.13, 10);
        // The candle in the niche, long burnt down to its dish.
        mesh.cylinder('spireGold', [0, 0.05], 0.13, [0.5, 0.54], { segments: 12 });
        mesh.cylinder('ivory', [0, 0.05], 0.05, [0.54, 0.95], { segments: 8 });
        context.addBoxCollider({ x0: -half - 0.1, z0: -deep, x1: half + 0.1, z1: deep + 0.08 });
    });
