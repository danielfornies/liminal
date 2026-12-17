import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { axisQuad, type Quad } from '../quads';

export type ColumnOptions = { style: 'round' | 'square'; radius?: number; material?: MaterialKey };

/** A full-height column with plinth and capital. Columns may stand in doorways, so they skip placement. */
export const addColumn = (context: ChunkContext, center: Vec2, options: ColumnOptions): void => {
    const radius = options.radius ?? 0.38;
    const material = options.material ?? 'columnTile';
    const top = context.ceilingHeight;
    const { mesh } = context;
    if (options.style === 'round') {
        mesh.cylinder('coping', center, radius + 0.08, [0, 0.3], { segments: 24 });
        mesh.cylinder(material, center, radius, [0.3, top - 0.45], { segments: 24, capped: false });
        mesh.cylinder('plaster', center, radius + 0.02, [top - 0.45, top - 0.12], {
            segments: 24,
            topRadius: radius + 0.32,
        });
        context.addCircleCollider(center, radius + 0.08);
    } else {
        const box = (half: number, bottom: number, height: number, key: MaterialKey) =>
            mesh.box(
                key,
                [center[0] - half, bottom, center[1] - half],
                [center[0] + half, height, center[1] + half],
                ['bottom'],
            );
        box(radius + 0.06, 0, 0.18, 'coping');
        box(radius, 0.18, top - 0.3, material);
        context.addBoxCollider(rectAround(center, radius + 0.06));
    }
    const abacus = radius + 0.4;
    mesh.box(
        'plaster',
        [center[0] - abacus, top - 0.12, center[1] - abacus],
        [center[0] + abacus, top, center[1] + abacus],
        ['top'],
    );
    context.placement.reserve(rectAround(center, radius + 0.3));
};

export type SkylightOptions = { shaftHeight?: number; mullionSpacing?: number };

/** A hole through the ceiling to a glowing lightwell. Its mullions cast the sun's grid onto the floor. */
export const addSkylight = (context: ChunkContext, rect: Rect, options: SkylightOptions = {}): void => {
    const { x0, z0, x1, z1 } = rect;
    const bottom = context.ceilingHeight;
    const top = bottom + (options.shaftHeight ?? 1.4);
    const spacing = options.mullionSpacing ?? 1;
    const { mesh } = context;
    context.ceilingHoles.push(rect);
    const min: Vec3 = [x0, bottom, z0];
    const max: Vec3 = [x1, top, z1];
    const shaftWalls: [Quad, Vec3][] = [
        [axisQuad('z', z0, min, max), [0, 0, 1]],
        [axisQuad('z', z1, min, max), [0, 0, -1]],
        [axisQuad('x', x0, min, max), [1, 0, 0]],
        [axisQuad('x', x1, min, max), [-1, 0, 0]],
    ];
    for (const [corners, normal] of shaftWalls) mesh.quad('plaster', corners, normal);
    mesh.level('sky', rect, top, 'down');
    const barHeight = bottom + (top - bottom) * 0.55;
    const columns = Math.max(1, Math.round((x1 - x0) / spacing));
    const rows = Math.max(1, Math.round((z1 - z0) / spacing));
    for (let i = 1; i < columns; i++) {
        const x = x0 + ((x1 - x0) * i) / columns;
        mesh.box('frame', [x - 0.04, barHeight, z0], [x + 0.04, barHeight + 0.14, z1]);
    }
    for (let j = 1; j < rows; j++) {
        const z = z0 + ((z1 - z0) * j) / rows;
        mesh.box('frame', [x0, barHeight, z - 0.04], [x1, barHeight + 0.14, z + 0.04]);
    }
};

/** A raised round basin with a pedestal bowl in the middle. */
export const addFountain = (context: ChunkContext, center: Vec2, radius: number): void => {
    const { rimHeight, waterLevel } = worldConfig.fountain;
    const wall = 0.28;
    const { mesh } = context;
    mesh.ring('coping', center, radius, [0, rimHeight], 'outward');
    mesh.ring('fountainTile', center, radius - wall, [0.05, rimHeight], 'inward');
    mesh.disc('coping', center, [radius - wall, radius], rimHeight);
    mesh.disc('fountainTile', center, [0, radius - wall], 0.05);
    mesh.disc('water', center, [0, radius - wall], waterLevel);
    mesh.cylinder('coping', center, 0.32, [0.05, 1.5], { segments: 24 });
    mesh.cylinder('fountainTile', center, 0.6, [1.5, 1.68], { segments: 32, topRadius: 0.95 });
    mesh.sphere('coping', [center[0], 1.85, center[1]], 0.18);
    context.addCircleCollider(center, radius);
    context.placement.reserve(rectAround(center, radius + 0.6));
};
