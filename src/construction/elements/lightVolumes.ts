import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';
import { insideEdgeWalls } from '../walls';
import { glowColorOf } from './lighting';

/**
 * A beam of sunlight slanting down from `rect` at height `top` to the floor, along the sun's direction,
 * landing in a bright patch. It brightens and dims with the daylight of the zone the player is in.
 * `glazing` is the opening's bars, `spacing` apart at `barHeight`, whose shadows cross the patch.
 */
export const addSunShaft = (
    context: ChunkContext,
    rect: Rect,
    top: number,
    material: MaterialKey = 'sunShaft',
    glazing?: { spacing: number; barHeight: number },
): void => context.addBeam(rect, top, material, glazing);

/**
 * Sunlight slanting down along the sun through the point `through`, from `top` to `bottom`, `half` metres
 * either side. It glows only where the sun's own shadows let it through, so rock, roofs and overhangs cut
 * it to their shape, and the sun itself lights the ground where it lands.
 */
export const addShadowedSunShaft = (
    context: ChunkContext,
    through: Vec3,
    { top, bottom }: { top: number; bottom: number },
    half: number,
    material: MaterialKey = 'sunShaft',
): void => {
    const [sx, sy, sz] = worldConfig.sunDirection;
    const [x, y, z] = through;
    const rise = top - y;
    context.addShadowedBeam(rectAround([x + (sx / sy) * rise, z + (sz / sy) * rise], half), top, bottom, material);
};

/**
 * A cone of glowing air under a lamp: from `apex` down to the ground, `radius` wide at the bottom, and
 * the pool of light it throws there, `candela` strong. With a behaviour, both flicker along with the lamp.
 */
export const addLightCone = (
    context: ChunkContext,
    apex: Vec3,
    radius: number,
    options: {
        material?: MaterialKey;
        behavior?: LightBehavior;
        topRadius?: number;
        bottom?: number;
        candela?: number;
    } = {},
): void => {
    const segments = 24;
    const [x, top, z] = apex;
    const bottom = options.bottom ?? 0;
    const material = options.material ?? 'lampCone';
    context.addDownlight(apex, radius * 1.25, bottom, {
        color: glowColorOf(material),
        candela: options.candela ?? 6,
        behavior: options.behavior ?? steadyLight,
    });
    const topRadius = options.topRadius ?? 0.08;
    const slot = { material, animation: options.behavior };
    for (let i = 0; i < segments; i++) {
        const angles = [i, i + 1].map((step) => (step / segments) * Math.PI * 2);
        // The cone spreads no further than the chunk's walls, flattening against them where it would pass through.
        const ring = (r: number, y: number, angle: number): Vec3 =>
            insideEdgeWalls(context, [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r]);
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
