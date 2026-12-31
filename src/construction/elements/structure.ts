import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { compass } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { axisQuad, type Quad } from '../quads';
import { addSunShaft } from './lightVolumes';

/**
 * A column's style: `round` and `square` stand on a moulded base under a plaster capital and abacus, as
 * built by people who dressed their halls; `bare` is a square cast shaft straight from floor to slab, as
 * the concrete halls, the car park and the offices have them, and `shaft` a round one; `pylon` is a
 * colossal shaft on a stepped footing, slit with seams of cold light and widening into the ceiling, as the
 * megastructure raises them.
 */
export type ColumnOptions = {
    style: 'round' | 'square' | 'bare' | 'shaft' | 'pylon';
    radius?: number;
    material?: MaterialKey;
    /** The floor it stands on and what it carries, where they are not the room's own floor and ceiling. */
    between?: Vec2;
};

/** Where a column stands and how high it reaches from there. */
type Shaft = { center: Vec2; radius: number; material: MaterialKey; top: number };

/** A turned base and flared capital for a round column at `center`, between `bottom` and `top`. */
const addRoundColumn = (context: ChunkContext, { center, radius, material, top }: Shaft): void => {
    const { mesh } = context;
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
const addSquareColumn = (context: ChunkContext, { center, radius, material, top }: Shaft): void => {
    const { mesh } = context;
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

/** A round cast shaft from floor to slab, its foot set in a dark shadow gap. */
const addShaft = (context: ChunkContext, { center, radius, material, top }: Shaft): void => {
    context.mesh.cylinder('darkPaint', center, radius - 0.03, [0, 0.05], { segments: 24 });
    context.mesh.cylinder(material, center, radius, [0.05, top], { segments: 32, capped: false });
    context.addCircleCollider(center, radius, { top });
};

/** A cast shaft from floor to slab, its foot set in a dark shadow gap. */
const addBareColumn = (context: ChunkContext, { center, radius, material, top }: Shaft): void => {
    context.mesh.box(
        'darkPaint',
        [center[0] - radius + 0.03, 0, center[1] - radius + 0.03],
        [center[0] + radius - 0.03, 0.05, center[1] + radius - 0.03],
    );
    context.mesh.roundedPillar(
        material,
        rectAround(center, radius),
        [0.05, top],
        Math.min(context.edgeRadius, radius * 0.4),
        ['top', 'bottom'],
    );
    context.addBoxCollider(rectAround(center, radius), { top });
};

/**
 * A haunch spreading a square shaft of `radius` out to `spread` against the ceiling: a frustum from `from`
 * up to a broad cap under the slab.
 */
const addHaunch = (
    context: ChunkContext,
    [x, z]: Vec2,
    { radius, spread, from, top, material }: Omit<Shaft, 'center'> & { spread: number; from: number },
): void => {
    const ring = (half: number): Vec2[] => [
        [x - half, z - half],
        [x + half, z - half],
        [x + half, z + half],
        [x - half, z + half],
    ];
    const [low, high] = [ring(radius), ring(spread)];
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        context.mesh.strip(
            material,
            [
                [low[i][0], from, low[i][1]],
                [low[j][0], from, low[j][1]],
            ],
            [
                [high[i][0], top - 0.4, high[i][1]],
                [high[j][0], top - 0.4, high[j][1]],
            ],
            [(low[i][0] + low[j][0]) / 2 - x, 0, (low[i][1] + low[j][1]) / 2 - z],
        );
    }
    context.mesh.box(material, [x - spread, top - 0.4, z - spread], [x + spread, top, z + spread], ['top']);
};

/**
 * A pylon of the megastructure: a stepped footing, a shaft slit on every face by a seam of cold light, and a
 * haunch spreading into the slab overhead.
 */
const addPylon = (context: ChunkContext, { center, radius, material, top }: Shaft): void => {
    const { mesh } = context;
    const [x, z] = center;
    const block = (half: number, [bottom, height]: Vec2) =>
        mesh.box(material, [x - half, bottom, z - half], [x + half, height, z + half], ['bottom']);
    block(radius + 0.35, [0, 0.3]);
    block(radius + 0.16, [0.3, 0.9]);
    const haunch = Math.min(3, top * 0.12);
    mesh.roundedPillar(
        material,
        rectAround(center, radius),
        [0.9, top - haunch],
        Math.min(context.edgeRadius, radius * 0.4),
        ['top', 'bottom'],
    );
    addHaunch(context, center, {
        radius,
        spread: radius + Math.min(1.2, haunch * 0.5),
        from: top - haunch,
        top,
        material,
    });
    // A seam of light up the middle of each face, from above head height to the haunch.
    const seam = 0.035;
    for (const [dx, dz] of compass) {
        const [fx, fz] = [x + dx * (radius + 0.005), z + dz * (radius + 0.005)];
        const [ax, az] = [Math.abs(dz) * seam, Math.abs(dx) * seam];
        mesh.box(
            'lightSeam',
            [fx - ax - Math.abs(dx) * 0.01, 2.2, fz - az - Math.abs(dz) * 0.01],
            [fx + ax + Math.abs(dx) * 0.01, top - haunch - 0.6, fz + az + Math.abs(dz) * 0.01],
        );
    }
    context.addBoxCollider(rectAround(center, radius + 0.35), { top });
};

/**
 * A full-height column in its style. Columns may stand in doorways, so they skip placement,
 * but never in a stairwell.
 */
export const addColumn = (context: ChunkContext, center: Vec2, options: ColumnOptions): void => {
    const radius = options.radius ?? 0.38;
    // A column falls short of a stair climbing past it: the room stands round its stairs.
    if (!context.clearOfStairs(rectAround(center, radius + 0.35))) return;
    const material = options.material ?? 'columnTile';
    const [base, head] = options.between ?? [0, context.ceilingHeight];
    const shaft: Shaft = { center, radius, material, top: head - base };
    const dressed = options.style === 'round' || options.style === 'square';
    const draw = {
        round: addRoundColumn,
        square: addSquareColumn,
        bare: addBareColumn,
        shaft: addShaft,
        pylon: addPylon,
    }[options.style];
    const raise = () => {
        draw(context, shaft);
        if (!dressed) return;

        const abacus = radius + 0.4;
        context.mesh.box(
            'plaster',
            [center[0] - abacus, shaft.top - 0.17, center[1] - abacus],
            [center[0] + abacus, shaft.top, center[1] + abacus],
            ['top'],
        );
    };
    if (base === 0) raise();
    else context.mesh.withFrame({ position: [0, 0], turns: 0 }, raise, base);
    context.placement.reserve(rectAround(center, radius + (options.style === 'pylon' ? 0.65 : 0.3)));
};

export type SkylightOptions = {
    shaftHeight?: number;
    mullionSpacing?: number;
    sunbeam?: boolean;
    /** The beam's material: sunlight unless given, such as moonlight. */
    beam?: MaterialKey;
    /** Nothing over the shaft, so whatever stands above it shows through rather than the sky's glow. */
    open?: boolean;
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
    if (!options.open) mesh.level('sky', rect, top, 'down');
    const barHeight = lerp(bottom, top, 0.55);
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
    context.addEmitter('fountain', [center[0], 1.2, center[1]]);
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
