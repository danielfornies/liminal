import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { axisQuad, type Quad } from '../quads';
import { addSunShaft } from './lightVolumes';

export type ColumnOptions = { style: 'round' | 'square'; radius?: number; material?: MaterialKey };

/** A turned base and flared capital for a round column at `center`, between `bottom` and `top`. */
const addRoundColumn = (context: ChunkContext, center: Vec2, radius: number, material: MaterialKey): void => {
    const { mesh } = context;
    const top = context.ceilingHeight;
    const [x, z] = center;
    mesh.roundedBox(
        'coping',
        [x - radius - 0.09, 0, z - radius - 0.09],
        [x + radius + 0.09, 0.16, z + radius + 0.09],
        0.02,
    );
    mesh.lathe(
        'coping',
        [x, 0.16, z],
        [
            [radius + 0.08, 0],
            [radius + 0.08, 0.03],
            [radius + 0.06, 0.08],
            [radius + 0.03, 0.1],
            [radius + 0.05, 0.13],
            [radius + 0.02, 0.18],
            [radius, 0.2],
            [0, 0.2],
        ],
        32,
    );
    mesh.cylinder(material, center, radius, [0.36, top - 0.5], { segments: 32, capped: false });
    mesh.torus('plaster', [x, top - 0.5, z], radius + 0.005, 0.025, { axis: 'y' });
    mesh.lathe(
        'plaster',
        [x, top - 0.48, z],
        [
            [radius, 0],
            [radius + 0.01, 0.06],
            [radius + 0.03, 0.1],
            [radius + 0.12, 0.2],
            [radius + 0.24, 0.27],
            [radius + 0.3, 0.3],
            [0, 0.3],
        ],
        32,
    );
    // Up to the ceiling, so it casts the lamps' shadows as a wall does.
    context.addCircleCollider(center, radius + 0.08, { top });
};

/**
 * A square column with a stepped plinth, a moulded base and a corniced capital, its shaft's arrises
 * rounded as the zone's are.
 */
const addSquareColumn = (context: ChunkContext, center: Vec2, radius: number, material: MaterialKey): void => {
    const { mesh } = context;
    const top = context.ceilingHeight;
    const box = (half: number, bottom: number, height: number, key: MaterialKey, rounding = 0) => {
        const a: Vec3 = [center[0] - half, bottom, center[1] - half];
        const b: Vec3 = [center[0] + half, height, center[1] + half];
        if (rounding > 0) mesh.roundedBox(key, a, b, rounding);
        else mesh.box(key, a, b, ['bottom']);
    };
    box(radius + 0.06, 0, 0.12, 'coping', 0.015);
    box(radius + 0.04, 0.12, 0.18, 'coping', 0.012);
    box(radius + 0.02, 0.18, 0.22, 'coping', 0.012);
    mesh.roundedPillar(
        material,
        rectAround(center, radius),
        [0.22, top - 0.42],
        Math.min(context.edgeRadius, radius * 0.4),
        ['top', 'bottom'],
    );
    box(radius + 0.025, top - 0.42, top - 0.38, 'plaster', 0.012);
    box(radius + 0.01, top - 0.38, top - 0.3, 'plaster');
    box(radius + 0.06, top - 0.3, top - 0.24, 'plaster', 0.015);
    box(radius + 0.12, top - 0.24, top - 0.17, 'plaster', 0.02);
    context.addBoxCollider(rectAround(center, radius + 0.06), { top });
};

/**
 * A full-height column with plinth and capital. Columns may stand in doorways, so they skip placement,
 * but never in a stairwell.
 */
export const addColumn = (context: ChunkContext, center: Vec2, options: ColumnOptions): void => {
    const radius = options.radius ?? 0.38;
    // A column falls short of a stair climbing past it: the room stands round its stairs.
    if (!context.clearOfStairs(rectAround(center, radius + 0.35))) return;
    const material = options.material ?? 'columnTile';
    const top = context.ceilingHeight;
    if (options.style === 'round') addRoundColumn(context, center, radius, material);
    else addSquareColumn(context, center, radius, material);
    const abacus = radius + 0.4;
    context.mesh.box(
        'plaster',
        [center[0] - abacus, top - 0.17, center[1] - abacus],
        [center[0] + abacus, top, center[1] + abacus],
        ['top'],
    );
    context.placement.reserve(rectAround(center, radius + 0.3));
};

export type SkylightOptions = {
    shaftHeight?: number;
    mullionSpacing?: number;
    sunbeam?: boolean;
    /** The beam's material: sunlight unless given, such as moonlight. */
    beam?: MaterialKey;
};

/**
 * A hole through the ceiling to a glowing lightwell. Its mullions cast the sun's grid onto the floor, and a
 * dusty beam of light slants down through it unless `sunbeam` is false.
 */
export const addSkylight = (context: ChunkContext, rect: Rect, options: SkylightOptions = {}): void => {
    const { x0, z0, x1, z1 } = rect;
    const bottom = context.ceilingHeight;
    const top = bottom + (options.shaftHeight ?? 1.4);
    const spacing = options.mullionSpacing ?? 1;
    const { mesh } = context;
    context.ceilingHoles.push(rect);
    context.addDaylight(rect, bottom);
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
    if (options.sunbeam ?? true)
        addSunShaft(context, rect, bottom, options.beam, { spacing, barHeight: barHeight + 0.07 });
};

/** `[radius, height]` profiles of a fountain's turned pedestal, its bowl and the finial in it. */
const fountainProfiles = {
    pedestal: [
        [0, 0],
        [0.5, 0],
        [0.5, 0.08],
        [0.42, 0.14],
        [0.36, 0.2],
        [0.3, 0.5],
        [0.24, 1.1],
        [0.3, 1.25],
        [0.26, 1.35],
        [0.3, 1.45],
        [0, 1.45],
    ],
    bowl: [
        [0, 0],
        [0.3, 0],
        [0.6, 0.08],
        [0.88, 0.2],
        [0.97, 0.26],
        [0.95, 0.3],
        [0.85, 0.27],
        [0, 0.2],
    ],
    finial: [
        [0, 0],
        [0.12, 0],
        [0.08, 0.06],
        [0.06, 0.2],
        [0.12, 0.27],
        [0.17, 0.36],
        [0.12, 0.46],
        [0.03, 0.52],
        [0, 0.53],
    ],
} satisfies Record<string, Vec2[]>;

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
    const [x, z] = center;
    mesh.torus('coping', [x, rimHeight, z], radius - wall / 2, wall / 2 + 0.01, { axis: 'y' });
    mesh.lathe('coping', [x, 0.05, z], fountainProfiles.pedestal, 28);
    mesh.lathe('fountainTile', [x, 1.45, z], fountainProfiles.bowl, 36);
    mesh.disc('water', center, [0, 0.86], 1.69);
    mesh.lathe('coping', [x, 1.65, z], fountainProfiles.finial, 20);
    context.addCircleCollider(center, radius);
    context.placement.reserve(rectAround(center, radius + 0.6));
};
