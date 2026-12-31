import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { glowColorOf } from './lighting';

/**
 * How a plume stands: how wide its mouth is, how many times wider it opens towards the top, how tall it is and how
 * far the wind has pushed its top over, along x and z.
 */
export type PlumeShape = { mouth: number; opens: number; height: number; lean: Vec2 };

/** The tube a plume is drawn on, from `base` up: see `materials/plumeMaterial.ts`, which makes it billow. */
export const drawPlume = (
    mesh: MeshBatcher,
    slot: { material: MaterialKey; animation?: LightBehavior },
    base: Vec3,
    { mouth, opens, height, lean }: PlumeShape,
): void => {
    const [around, up] = [mesh.segments(12, 8), mesh.segments(9, 5)];
    const ring = (level: number) => {
        const t = level / up;
        const radius = mouth * lerp(1, opens, t ** 0.8);
        // The wind bends it over more the higher it has got.
        const middle: Vec3 = [base[0] + lean[0] * t ** 1.6, base[1] + height * t, base[2] + lean[1] * t ** 1.6];
        return { t, radius, middle };
    };
    for (let level = 0; level < up; level++) {
        const [low, high] = [ring(level), ring(level + 1)];
        for (let index = 0; index < around; index++) {
            const [a, b] = [index, index + 1].map((step) => (step / around) * Math.PI * 2);
            const outward = (angle: number): Vec3 => [Math.cos(angle), 0, Math.sin(angle)];
            const at = ({ radius, middle }: typeof low, angle: number): Vec3 => [
                middle[0] + Math.cos(angle) * radius,
                middle[1],
                middle[2] + Math.sin(angle) * radius,
            ];
            mesh.smoothQuad(
                slot,
                [at(low, a), at(low, b), at(high, b), at(high, a)],
                [outward(a), outward(b), outward(b), outward(a)],
                [
                    [mouth, low.t],
                    [mouth, low.t],
                    [mouth, high.t],
                    [mouth, high.t],
                ],
            );
        }
    }
};

/** Smoke pouring from a mouth at `base`: soot, ash or something yellow no one should breathe. */
export const addSmoke = (
    context: ChunkContext,
    base: Vec3,
    shape: PlumeShape,
    smoke: 'sootSmoke' | 'ashSmoke' | 'acidSmoke' = 'sootSmoke',
): void => drawPlume(context.mesh, { material: smoke }, base, shape);

/**
 * Fire roaring from a mouth at `base`, and the light it throws, `candela` strong, both as `behavior` has them: a
 * flare that `burst`s leaps up and lights the whole yard, then dies back.
 */
export const addFire = (
    context: ChunkContext,
    base: Vec3,
    shape: PlumeShape,
    { behavior, candela }: { behavior: LightBehavior; candela: number },
): void => {
    drawPlume(context.mesh, { material: 'flareFire', animation: behavior }, base, shape);
    context.addLight([base[0], base[1] + shape.height * 0.3, base[2]], {
        color: glowColorOf('flareFire'),
        candela,
        behavior,
    });
};
