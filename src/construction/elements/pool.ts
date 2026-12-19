import { worldConfig } from '../../design/worldConfig';
import { type MaterialKey, materialCatalog } from '../../materials/materialCatalog';
import { expandRect, rectOf, subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeSpan } from '../edgeFrame';
import { glowColorOf } from './lighting';

export type PoolOptions = {
    depth: number;
    copingWidth?: number;
    /** The pool wall that entry steps descend from. */
    stepsFrom?: Side;
    /** Lanes along the pool's long axis; lines are drawn between them. */
    laneCount?: number;
    ladders?: { side: Side; along: number }[];
    underwaterLights?: boolean;
    finish?: Partial<PoolFinish>;
};

/** What a pool is made of. The default is the spa's pale tile and clear water. */
export type PoolFinish = {
    coping: MaterialKey;
    tile: MaterialKey;
    lane: MaterialKey;
    water: MaterialKey;
    light: MaterialKey;
};

const spaFinish: PoolFinish = {
    coping: 'coping',
    tile: 'poolTile',
    lane: 'poolLane',
    water: 'water',
    light: 'poolLight',
};

/** The other ways a bath is tiled and filled, as options for `addPool` and `addRoundPool`. */
export const bathPoolFinishes = {
    hammam: { tile: 'zelligePool', coping: 'marbleWhite', water: 'tealWater' },
    roman: { tile: 'hexPool', coping: 'hexFloor', water: 'tealWater' },
    onsen: { tile: 'pebblePool', coping: 'stonePath', water: 'onsenWater', light: 'poolLightDim' },
    cold: { tile: 'poolLane', water: 'coldWater' },
} as const satisfies Record<string, Partial<PoolFinish>>;

const copingTop = 0.03;

/** A point `inward` metres into the pool from its wall at `side`, `along` that wall's axis. */
const poolPoint = (rect: Rect, side: Side, along: number, inward: number): Vec2 => {
    switch (side) {
        case 'n':
            return [along, rect.z0 + inward];
        case 's':
            return [along, rect.z1 - inward];
        case 'w':
            return [rect.x0 + inward, along];
        case 'e':
            return [rect.x1 - inward, along];
    }
};

/** The band from `inward[0]` to `inward[1]` metres off the wall at `side`, spanning `span` along it. */
const bandOffWall = (rect: Rect, side: Side, inward: Vec2, span: Vec2): Rect => {
    const [ax, az] = poolPoint(rect, side, span[0], inward[0]);
    const [bx, bz] = poolPoint(rect, side, span[1], inward[1]);
    return rectOf(ax, az, bx, bz);
};

const intoPool: Record<Side, Vec3> = { n: [0, 0, 1], s: [0, 0, -1], w: [1, 0, 0], e: [-1, 0, 0] };

const addCoping = (context: ChunkContext, rect: Rect, width: number, finish: PoolFinish) => {
    const outer = expandRect(rect, width);
    for (const strip of subtractRects(outer, [rect])) context.mesh.level(finish.coping, strip, copingTop);
    context.mesh.box(finish.coping, [outer.x0, 0, outer.z0], [outer.x1, copingTop, outer.z1], ['top', 'bottom']);
};

const addBasin = (context: ChunkContext, rect: Rect, depth: number, finish: PoolFinish) => {
    for (const side of sides) {
        const [start, end] = edgeSpan(rect, side);
        const [ax, az] = poolPoint(rect, side, start, 0);
        const [bx, bz] = poolPoint(rect, side, end, 0);
        const corners: [Vec3, Vec3, Vec3, Vec3] = [
            [ax, copingTop, az],
            [bx, copingTop, bz],
            [bx, -depth, bz],
            [ax, -depth, az],
        ];
        context.mesh.quad(finish.tile, corners, intoPool[side]);
    }
    context.mesh.level(finish.tile, rect, -depth);
    context.mesh.level(finish.water, rect, worldConfig.waterLevel);
    context.addFloorRegion(rect, -depth, true);
};

const addSteps = (context: ChunkContext, rect: Rect, depth: number, side: Side, finish: PoolFinish) => {
    const count = Math.max(2, Math.round(depth / 0.3));
    const rise = depth / (count + 1);
    const tread = 0.36;
    const [start, end] = edgeSpan(rect, side);
    const middle = (start + end) / 2;
    const half = Math.min(1.3, (end - start) / 2 - 0.3);
    for (let step = 0; step < count; step++) {
        const top = -depth + (step + 1) * rise;
        const band = bandOffWall(rect, side, [0, (count - step) * tread], [middle - half, middle + half]);
        context.mesh.box(finish.tile, [band.x0, -depth, band.z0], [band.x1, top, band.z1], ['bottom']);
        context.addFloorRegion(band, top, true);
    }
};

const addLaneLines = (context: ChunkContext, rect: Rect, depth: number, laneCount: number, finish: PoolFinish) => {
    const alongX = rect.x1 - rect.x0 >= rect.z1 - rect.z0;
    const [acrossStart, acrossEnd] = alongX ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
    const [alongStart, alongEnd] = alongX ? [rect.x0 + 1.2, rect.x1 - 1.2] : [rect.z0 + 1.2, rect.z1 - 1.2];
    const y = -depth + 0.004;
    const stripe = (a0: number, a1: number, c0: number, c1: number) => {
        const [x0, z0, x1, z1] = alongX ? [a0, c0, a1, c1] : [c0, a0, c1, a1];
        context.mesh.quad(
            finish.lane,
            [
                [x0, y, z0],
                [x1, y, z0],
                [x1, y, z1],
                [x0, y, z1],
            ],
            [0, 1, 0],
        );
    };
    for (let lane = 0; lane < laneCount; lane++) {
        const center = acrossStart + ((lane + 0.5) * (acrossEnd - acrossStart)) / laneCount;
        stripe(alongStart, alongEnd, center - 0.12, center + 0.12);
        stripe(alongStart - 0.12, alongStart + 0.12, center - 0.5, center + 0.5);
        stripe(alongEnd - 0.12, alongEnd + 0.12, center - 0.5, center + 0.5);
    }
};

const addLadder = (context: ChunkContext, rect: Rect, side: Side, along: number) => {
    const radius = 0.022;
    for (const offset of [-0.25, 0.25]) {
        const [ix, iz] = poolPoint(rect, side, along + offset, 0.16);
        const [ox, oz] = poolPoint(rect, side, along + offset, -0.32);
        const top = 0.85;
        context.mesh.tube('chrome', [ix, -1, iz], [ix, top, iz], radius);
        context.mesh.tube('chrome', [ix, top, iz], [ox, top, oz], radius);
        context.mesh.tube('chrome', [ox, copingTop, oz], [ox, top, oz], radius);
        context.mesh.sphere('chrome', [ix, top, iz], radius, 8);
        context.mesh.sphere('chrome', [ox, top, oz], radius, 8);
    }
    for (const height of [-0.75, -0.45, -0.15]) {
        const [ax, az] = poolPoint(rect, side, along - 0.25, 0.16);
        const [bx, bz] = poolPoint(rect, side, along + 0.25, 0.16);
        context.mesh.tube('chrome', [ax, height, az], [bx, height, bz], 0.018);
    }
};

/** How strongly each lamp under the water shines, per unit of its glowing lens's luminance. */
const lampCandelaPerLuminance = 0.8;

const addUnderwaterLights = (context: ChunkContext, rect: Rect, depth: number, finish: PoolFinish) => {
    const height = -Math.min(0.6, depth * 0.45);
    const lens = materialCatalog[finish.light];
    const luminance = lens.kind === 'emissive' ? lens.luminance : 4;
    context.addPoolLamps(rect, height, {
        color: glowColorOf(finish.light),
        candela: luminance * lampCandelaPerLuminance,
        behavior: steadyLight,
    });
    for (const side of sides) {
        const [start, end] = edgeSpan(rect, side);
        const count = Math.floor((end - start) / 3);
        for (let light = 1; light <= count; light++) {
            const along = start + ((end - start) * light) / (count + 1);
            const [ax, az] = poolPoint(rect, side, along - 0.13, 0.004);
            const [bx, bz] = poolPoint(rect, side, along + 0.13, 0.004);
            const corners: [Vec3, Vec3, Vec3, Vec3] = [
                [ax, height - 0.13, az],
                [bx, height - 0.13, bz],
                [bx, height + 0.13, bz],
                [ax, height + 0.13, az],
            ];
            context.mesh.quad(finish.light, corners, intoPool[side]);
        }
    }
};

/** A sunken tiled pool with coping, water, optional steps, lane lines, ladders and underwater lights. */
export const addPool = (context: ChunkContext, rect: Rect, options: PoolOptions): void => {
    const copingWidth = options.copingWidth ?? 0.4;
    context.floorHoles.push(expandRect(rect, copingWidth));
    context.flatten(expandRect(rect, copingWidth + 0.5));
    context.placement.reserve(expandRect(rect, copingWidth + 0.3));
    const finish = { ...spaFinish, ...options.finish };
    addCoping(context, rect, copingWidth, finish);
    addBasin(context, rect, options.depth, finish);
    if (options.stepsFrom) addSteps(context, rect, options.depth, options.stepsFrom, finish);
    if (options.laneCount) addLaneLines(context, rect, options.depth, options.laneCount, finish);
    for (const ladder of options.ladders ?? []) addLadder(context, rect, ladder.side, ladder.along);
    if (options.underwaterLights ?? true) addUnderwaterLights(context, rect, options.depth, finish);
    // Dark under water, it still throws the room's light up off its surface.
    else context.addPoolLamps(rect, -0.5, { color: 0, candela: 0, behavior: steadyLight });
};

const sectorCount = 12;

/** The ring between `radii` around `center` as sector outlines, so each is a simple polygon. */
const ringSectors = (center: Vec2, [inner, outer]: Vec2): Vec2[][] =>
    Array.from({ length: sectorCount }, (_, sector) => {
        const [a0, a1] = [sector, sector + 1].map((step) => (step / sectorCount) * Math.PI * 2);
        const at = (radius: number, angle: number): Vec2 => [
            center[0] + Math.cos(angle) * radius,
            center[1] + Math.sin(angle) * radius,
        ];
        const middle = (a0 + a1) / 2;
        return [at(inner, a0), at(outer, a0), at(outer, middle), at(outer, a1), at(inner, a1)];
    });

export type RoundPoolOptions = { depth: number; steps?: number; finish?: Partial<PoolFinish> };

/**
 * A round pool sunk in the floor, stepping down in concentric rings from its coping to a floor in the
 * middle, all of it wading depth or deeper.
 */
export const addRoundPool = (context: ChunkContext, center: Vec2, radius: number, options: RoundPoolOptions): void => {
    const finish = { ...spaFinish, ...options.finish };
    const coping = 0.4;
    const outer = radius + coping;
    const square = { x0: center[0] - outer, z0: center[1] - outer, x1: center[0] + outer, z1: center[1] + outer };
    context.floorHoles.push(square);
    context.flatten(expandRect(square, 0.5));
    context.placement.reserve(expandRect(square, 0.3));
    const { mesh } = context;
    const rim = Array.from({ length: 48 }, (_, step): Vec2 => {
        const angle = (step / 48) * Math.PI * 2;
        return [center[0] + Math.cos(angle) * outer, center[1] + Math.sin(angle) * outer];
    });
    const corners: Vec2[] = [
        [square.x0, square.z0],
        [square.x1, square.z0],
        [square.x1, square.z1],
        [square.x0, square.z1],
    ];
    mesh.polygon(context.info.zone.materials.floor, corners, 0, 'up', [rim]);
    mesh.disc(finish.coping, center, [radius, outer], copingTop);
    mesh.ring(finish.coping, center, outer, [0, copingTop], 'outward');
    const steps = options.steps ?? 3;
    const tread = 0.42;
    const rise = options.depth / (steps + 1);
    mesh.ring(finish.tile, center, radius, [-rise, copingTop], 'inward');
    context.addFloorPolygon(
        rim.map(([x, z]): Vec3 => [x, -options.depth, z]),
        true,
    );
    for (let step = 1; step <= steps; step++) {
        const [inner, top] = [radius - step * tread, -step * rise];
        mesh.disc(finish.tile, center, [inner, inner + tread], top);
        mesh.ring(finish.tile, center, inner, [top - rise, top], 'inward');
        for (const sector of ringSectors(center, [inner, inner + tread])) {
            context.addFloorPolygon(
                sector.map(([x, z]): Vec3 => [x, top, z]),
                true,
            );
        }
    }
    mesh.disc(finish.tile, center, [0, radius - steps * tread], -options.depth);
    mesh.disc(finish.water, center, [0, radius], worldConfig.waterLevel);
    context.addLight([center[0], -options.depth + 0.3, center[1]], {
        color: 0x9ff0ff,
        candela: 6,
        behavior: { kind: 'steady' },
    });
};
