import type { MaterialKey } from '../../materials/materialCatalog';
import type { Rect, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';

/**
 * A beam of sunlight slanting down from `rect` at height `top` to the floor, along the sun's direction.
 * It brightens and dims with the daylight of the zone the player is in.
 */
export const addSunShaft = (context: ChunkContext, rect: Rect, top: number, material: MaterialKey = 'sunShaft'): void =>
    context.addBeam(rect, top, material);

/**
 * A cone of glowing air under a lamp: from `apex` down to the ground, `radius` wide at the bottom.
 * With a behaviour, it flickers along with its lamp.
 */
export const addLightCone = (
    context: ChunkContext,
    apex: Vec3,
    radius: number,
    options: { material?: MaterialKey; behavior?: LightBehavior; topRadius?: number; bottom?: number } = {},
): void => {
    const segments = 24;
    const [x, top, z] = apex;
    const bottom = options.bottom ?? 0;
    const topRadius = options.topRadius ?? 0.08;
    const slot = { material: options.material ?? 'lampCone', animation: options.behavior };
    for (let i = 0; i < segments; i++) {
        const angles = [i, i + 1].map((step) => (step / segments) * Math.PI * 2);
        const ring = (r: number, y: number, angle: number): Vec3 => [
            x + Math.cos(angle) * r,
            y,
            z + Math.sin(angle) * r,
        ];
        const quad: Quad = [
            ring(radius, bottom, angles[0]),
            ring(radius, bottom, angles[1]),
            ring(topRadius, top, angles[1]),
            ring(topRadius, top, angles[0]),
        ];
        const outward = (angle: number): Vec3 => [Math.cos(angle), 0, Math.sin(angle)];
        const normals: Quad = [outward(angles[0]), outward(angles[1]), outward(angles[1]), outward(angles[0])];
        context.mesh.smoothQuad(slot, quad, normals, [
            [0.5, 0],
            [0.5, 0],
            [0.5, 1],
            [0.5, 1],
        ]);
    }
};
