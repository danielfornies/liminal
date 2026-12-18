import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from './lighting';

export type RailingOptions = { height?: number; material?: MaterialKey; postSpacing?: number; collides?: boolean };

/** Posts and rails between two floor points at `base` height. Collides unless told otherwise. */
export const addRailing = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    base: number,
    options: RailingOptions = {},
): void => {
    const height = options.height ?? 1;
    const material = options.material ?? 'metalDark';
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const posts = Math.max(1, Math.round(length / (options.postSpacing ?? 1.2)));
    const at = (t: number, y: number): Vec3 => [from[0] + (to[0] - from[0]) * t, y, from[1] + (to[1] - from[1]) * t];
    for (let post = 0; post <= posts; post++) {
        const [x, , z] = at(post / posts, base);
        context.mesh.tube(material, [x, base, z], [x, base + height, z], 0.022, 8);
        context.mesh.cylinder(material, [x, z], 0.045, [base, base + 0.015], { segments: 10 });
        if (post === 0 || post === posts) context.mesh.sphere(material, [x, base + height + 0.01, z], 0.035, 10);
    }
    for (const rail of [height, height * 0.5])
        context.mesh.tube(material, at(0, base + rail), at(1, base + rail), rail === height ? 0.028 : 0.015, 8);
    context.addRail(from, to, base, height);
    if (options.collides ?? true) {
        const steps = Math.max(1, Math.ceil(length / 0.4));
        for (let step = 0; step <= steps; step++) {
            const [x, , z] = at(step / steps, 0);
            context.addCircleCollider([x, z], 0.08);
        }
    }
};

export type NeonOptions = {
    material: MaterialKey;
    radius?: number;
    behavior?: LightBehavior;
    /** Strength of the light the tube casts; none when left out. */
    candela?: number;
    closed?: boolean;
};

/**
 * A bent neon tube through `points`, glowing and, optionally, lighting its surroundings in its own colour.
 * The light sits at the middle of the tube, nudged off it by `lightOffset`.
 */
export const addNeonTube = (
    context: ChunkContext,
    points: readonly Vec3[],
    options: NeonOptions,
    lightOffset: Vec3 = [0, 0, 0],
): void => {
    if (points.length < 2) return;

    const radius = options.radius ?? 0.022;
    const path = options.closed ? [...points, points[0]] : points;
    const center = points.reduce<Vec3>(
        (sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length, sum[2] + p[2] / points.length],
        [0, 0, 0],
    );
    const lightPosition: Vec3 = [center[0] + lightOffset[0], center[1] + lightOffset[1], center[2] + lightOffset[2]];
    addGlow(
        context,
        options.material,
        { behavior: options.behavior, lightPosition, candela: options.candela },
        (slot) => {
            for (let i = 0; i < path.length - 1; i++) context.mesh.tube(slot, path[i], path[i + 1], radius, 6);
            for (const point of path) context.mesh.sphere(slot, point, radius, 6);
        },
    );
};
