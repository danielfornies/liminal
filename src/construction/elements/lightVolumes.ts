import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';

const faceUvs: [Vec2, Vec2, Vec2, Vec2] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
];

const normalOf = ([a, b, , d]: Quad): Vec3 => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n: Vec3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const length = Math.hypot(...n) || 1;
    return [n[0] / length, n[1] / length, n[2] / length];
};

/**
 * A beam of sunlight slanting down from `rect` at height `top` to the floor, along the sun's direction.
 * It brightens and dims with the daylight of the zone the player is in.
 */
export const addSunShaft = (
    context: ChunkContext,
    rect: Rect,
    top: number,
    material: MaterialKey = 'sunShaft',
): void => {
    const [sx, sy, sz] = worldConfig.sunDirection;
    const [dx, dz] = [(-sx * top) / sy, (-sz * top) / sy];
    const upper = (x: number, z: number): Vec3 => [x, top, z];
    const lower = (x: number, z: number): Vec3 => [x + dx, 0, z + dz];
    const { x0, z0, x1, z1 } = rect;
    const edges: [Vec2, Vec2][] = [
        [
            [x0, z0],
            [x1, z0],
        ],
        [
            [x1, z0],
            [x1, z1],
        ],
        [
            [x1, z1],
            [x0, z1],
        ],
        [
            [x0, z1],
            [x0, z0],
        ],
    ];
    for (const [[ax, az], [bx, bz]] of edges) {
        const quad: Quad = [lower(ax, az), lower(bx, bz), upper(bx, bz), upper(ax, az)];
        context.mesh.quad(material, quad, normalOf(quad), faceUvs);
    }
};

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
    const segments = 14;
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
        const middle = (angles[0] + angles[1]) / 2;
        context.mesh.quad(
            slot,
            quad,
            [Math.cos(middle), 0, Math.sin(middle)],
            [
                [0.5, 0],
                [0.5, 0],
                [0.5, 1],
                [0.5, 1],
            ],
        );
    }
};
