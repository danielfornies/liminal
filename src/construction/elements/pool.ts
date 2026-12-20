import { worldConfig } from '../../design/worldConfig';
import { type MaterialKey, materialCatalog } from '../../materials/materialCatalog';
import { pointInPolygon } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import { expandRect, rectOf, subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeSpan } from '../edgeFrame';
import { signedArea } from '../MeshBatcher';
import { glowColorOf } from './lighting';
import {
    clipToBand,
    deckOf,
    distanceFromWall,
    drawPoolShape,
    isShaped,
    type PoolShape,
    poolCorners,
    roundedOutline,
} from './poolShapes';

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
    /**
     * Its outline and floor, inside `rect`: a box without it, or a shape drawn from a stream of its own
     * where it is `varied` (see `poolShapes.ts`).
     */
    shape?: PoolShape | 'varied';
    /** The floor round its water inside the hole cut for it, where a shape leaves deck: the zone's floor unless given. */
    surround?: MaterialKey;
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
    addWaterlineBand(context, rect, finish);
    addCopingJoints(context, rect, finish);
    addOverflowGrilles(context, rect, finish);
};

/** A band of the lane colour round the tiled walls just under the water, as pools are tiled. */
const addWaterlineBand = (context: ChunkContext, rect: Rect, finish: PoolFinish) => {
    const top = worldConfig.waterLevel - 0.05;
    for (const side of sides) {
        const [start, end] = edgeSpan(rect, side);
        const [ax, az] = poolPoint(rect, side, start, 0.003);
        const [bx, bz] = poolPoint(rect, side, end, 0.003);
        context.mesh.quad(
            finish.lane,
            [
                [ax, top, az],
                [bx, top, bz],
                [bx, top - 0.14, bz],
                [ax, top - 0.14, az],
            ],
            intoPool[side],
        );
    }
};

/** The joints between the coping stones, a fine line across the strip every 80 cm. */
const addCopingJoints = (context: ChunkContext, rect: Rect, finish: PoolFinish) => {
    const width = 0.4;
    const y = copingTop + 0.002;
    const joint = (x0: number, z0: number, x1: number, z1: number) =>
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
    for (let x = rect.x0 + 0.4; x < rect.x1; x += 0.8)
        for (const [z0, z1] of [
            [rect.z0 - width, rect.z0],
            [rect.z1, rect.z1 + width],
        ] as Vec2[])
            joint(x - 0.005, z0, x + 0.005, z1);
    for (let z = rect.z0 + 0.4; z < rect.z1; z += 0.8)
        for (const [x0, x1] of [
            [rect.x0 - width, rect.x0],
            [rect.x1, rect.x1 + width],
        ] as Vec2[])
            joint(x0, z - 0.005, x1, z + 0.005);
};

/** A slotted grille along the lip of the coping, where the water spills into the gutter. */
const addOverflowGrilles = (context: ChunkContext, rect: Rect, finish: PoolFinish) => {
    const y = copingTop + 0.003;
    for (const side of sides) {
        const [start, end] = edgeSpan(rect, side);
        const band = bandOffWall(rect, side, [-0.1, -0.02], [start + 0.3, end - 0.3]);
        context.mesh.box('chrome', [band.x0, copingTop - 0.01, band.z0], [band.x1, y, band.z1], ['bottom']);
        const alongX = side === 'n' || side === 's';
        const [from, to] = alongX ? [band.x0, band.x1] : [band.z0, band.z1];
        for (let slot = from + 0.05; slot < to - 0.05; slot += 0.1) {
            const [x0, z0, x1, z1] = alongX
                ? [slot, band.z0 + 0.015, slot + 0.05, band.z1 - 0.015]
                : [band.x0 + 0.015, slot, band.x1 - 0.015, slot + 0.05];
            context.mesh.box(finish.lane, [x0, y, z0], [x1, y + 0.002, z1], ['bottom']);
        }
    }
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
        const nosing = bandOffWall(
            rect,
            side,
            [(count - step) * tread - 0.06, (count - step) * tread],
            [middle - half, middle + half],
        );
        context.mesh.box(finish.lane, [nosing.x0, top, nosing.z0], [nosing.x1, top + 0.003, nosing.z1], ['bottom']);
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
    addLaneRopes(context, [alongX, acrossStart, acrossEnd, alongStart - 1.2, alongEnd + 1.2], laneCount, finish);
    for (let lane = 0; lane < laneCount; lane++) {
        const center = acrossStart + ((lane + 0.5) * (acrossEnd - acrossStart)) / laneCount;
        stripe(alongStart, alongEnd, center - 0.12, center + 0.12);
        stripe(alongStart - 0.12, alongStart + 0.12, center - 0.5, center + 0.5);
        stripe(alongEnd - 0.12, alongEnd + 0.12, center - 0.5, center + 0.5);
    }
};

/** The ropes strung between lanes at the water's surface, floats along them and an anchor at each end on the coping. */
const addLaneRopes = (
    context: ChunkContext,
    [alongX, acrossStart, acrossEnd, alongStart, alongEnd]: [boolean, number, number, number, number],
    laneCount: number,
    finish: PoolFinish,
) => {
    const y = worldConfig.waterLevel + 0.02;
    const at = (along: number, across: number): Vec3 => (alongX ? [along, y, across] : [across, y, along]);
    for (let line = 1; line < laneCount; line++) {
        const across = acrossStart + (line * (acrossEnd - acrossStart)) / laneCount;
        context.mesh.tube('chrome', at(alongStart, across), at(alongEnd, across), 0.004, 4);
        for (let along = alongStart + 0.4; along < alongEnd - 0.2; along += 0.5)
            context.mesh.tube(finish.lane, at(along, across), at(along + 0.28, across), 0.028, 5, true);
        for (const end of [alongStart, alongEnd]) {
            const [x, , z] = at(end + (end === alongStart ? -0.06 : 0.06), across);
            context.mesh.cylinder('chrome', [x, z], 0.03, [copingTop, copingTop + 0.04], { segments: 6 });
            context.mesh.cylinder('chrome', [x, z], 0.045, [y - 0.02, y + 0.01], { segments: 6 });
        }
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
        // The escutcheon where the rail meets the deck, and the bracket holding it to the wall.
        context.mesh.cylinder('chrome', [ox, oz], 0.05, [copingTop, copingTop + 0.012], { segments: 10 });
        context.mesh.cylinder('chrome', [ox, oz], 0.035, [copingTop + 0.012, copingTop + 0.05], {
            segments: 8,
            topRadius: radius * 1.1,
        });
        context.mesh.cylinder('chrome', [ix, iz], 0.032, [-0.002, 0.05], { segments: 8 });
    }
    for (const height of [-0.75, -0.45, -0.15]) {
        const [ax, az] = poolPoint(rect, side, along - 0.25, 0.16);
        const [bx, bz] = poolPoint(rect, side, along + 0.25, 0.16);
        context.mesh.tube('chrome', [ax, height, az], [bx, height, bz], 0.018);
    }
    for (const height of [-0.75, -0.45, -0.15]) addLadderTread(context, rect, side, along, height);
};

/** The slotted plate of a ladder's tread, laid on its rung. */
const addLadderTread = (context: ChunkContext, rect: Rect, side: Side, along: number, height: number) => {
    const band = bandOffWall(rect, side, [0.12, 0.28], [along - 0.23, along + 0.23]);
    context.mesh.box('chrome', [band.x0, height + 0.012, band.z0], [band.x1, height + 0.02, band.z1], ['bottom']);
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
            const plate = bandOffWall(rect, side, [0, 0.003], [along - 0.16, along + 0.16]);
            context.mesh.box('chrome', [plate.x0, height - 0.16, plate.z0], [plate.x1, height + 0.16, plate.z1]);
        }
    }
};

/** The shape a pool is built to: as asked, or drawn by where it lies, so no room's own stream shifts. */
const shapeOf = (context: ChunkContext, rect: Rect, options: PoolOptions): PoolShape | undefined => {
    if (options.shape !== 'varied') return options.shape;

    const { worldSeed, coordinates, record } = context.info;
    const [x, z] = [Math.round(rect.x0 * 10), Math.round(rect.z0 * 10)];
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'poolShape', x, z));
    return drawPoolShape(random, rect, {
        depth: options.depth,
        stepsFrom: options.stepsFrom,
        laneCount: options.laneCount,
        ladders: !!options.ladders?.length,
    });
};

/** The heights of a shaped pool's floor: its shallow end, the slope down and the deep, or one depth. */
const addShapedFloor = (
    context: ChunkContext,
    rect: Rect,
    inner: readonly Vec2[],
    depth: number,
    { shape, finish }: { shape: PoolShape; finish: PoolFinish },
): void => {
    const { mesh } = context;
    const floor = (outline: readonly Vec2[], height: number) => {
        if (outline.length < 3) return;

        mesh.polygon(finish.tile, outline, height, 'up');
        context.addFloorPolygon(
            outline.map(([x, z]): Vec3 => [x, height, z]),
            true,
        );
    };
    const { shallow } = shape;
    if (!shallow) {
        floor(inner, -depth);
        return;
    }
    const far = Math.max(rect.x1 - rect.x0, rect.z1 - rect.z0) + 1;
    floor(clipToBand(inner, rect, shallow.side, [-1, shallow.reach]), -shallow.depth);
    floor(clipToBand(inner, rect, shallow.side, [shallow.slope, far]), -depth);
    const ramp = clipToBand(inner, rect, shallow.side, [shallow.reach, shallow.slope]);
    if (ramp.length < 3) return;

    const fall = (depth - shallow.depth) / (shallow.slope - shallow.reach);
    const heightAt = (point: Vec2) =>
        -shallow.depth - fall * (distanceFromWall(rect, shallow.side, point) - shallow.reach);
    const corners = ramp.map(([x, z]): Vec3 => [x, heightAt([x, z]), z]);
    // The ramp's band crosses the pool where it is full width, so it is convex and fans from one corner.
    // Deeper the further into the pool, so the floor's normal leans back the way it came in.
    const [dx, , dz] = intoPool[shallow.side];
    const length = Math.hypot(fall, 1);
    const normal: Vec3 = [(dx * fall) / length, 1 / length, (dz * fall) / length];
    for (let index = 1; index < corners.length - 1; index++)
        mesh.triangle(finish.tile, [corners[0], corners[index], corners[index + 1]], normal);
    context.addFloorPolygon(corners, true);
};

/**
 * The basin of a shaped pool: the floor mended round its rounded outline, coping along it, tiled walls
 * down to its floor, and water over it. Everything inside the hole cut for it can be walked on.
 */
const addShapedBasin = (
    context: ChunkContext,
    rect: Rect,
    {
        depth,
        coping,
        shape,
        finish,
        surround,
    }: { depth: number; coping: number; shape: PoolShape; finish: PoolFinish; surround: MaterialKey },
): Vec2[] => {
    const { mesh } = context;
    const corners = poolCorners(rect, shape.notch);
    const radii: Vec2 = [shape.corner, coping];
    const inner = roundedOutline(corners, radii, 0).points;
    const outer = roundedOutline(corners, radii, coping);
    const hole = expandRect(rect, coping);
    const holeCorners: Vec2[] = [
        [hole.x0, hole.z0],
        [hole.x1, hole.z0],
        [hole.x1, hole.z1],
        [hole.x0, hole.z1],
    ];
    mesh.polygon(surround, holeCorners, 0, 'up', [outer.points]);
    const ground = (outline: readonly Vec2[], height: number) =>
        context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, height, z]));
    if (shape.notch) {
        const deck = deckOf(rect, shape.notch, coping);
        context.addFloorRegion(deck, 0);
    }
    for (const { sharp, arc, convex } of outer.corners) if (convex) ground([sharp, ...arc], 0);

    const inward = signedArea(inner) > 0 ? 1 : -1;
    mesh.polygon(finish.coping, outer.points, copingTop, 'up', [inner]);
    mesh.wall(finish.coping, outer.points, [0, copingTop], inward === 1 ? -1 : 1, { closed: true });
    inner.forEach((point, index) => {
        const next = (index + 1) % inner.length;
        const band = [point, inner[next], outer.points[next], outer.points[index]];
        if (Math.abs(signedArea(band)) > 1e-4) ground(band, copingTop);
    });
    mesh.wall(finish.tile, inner, [-depth, copingTop], inward, { closed: true });
    addShapedFloor(context, rect, inner, depth, { shape, finish });
    mesh.polygon(finish.water, inner, worldConfig.waterLevel, 'up');
    return inner;
};

/** Lamps behind lenses in the straight runs of a shaped pool's wall, `height` down, facing the water. */
const addShapedLights = (
    context: ChunkContext,
    rect: Rect,
    inner: readonly Vec2[],
    height: number,
    finish: PoolFinish,
) => {
    const lens = materialCatalog[finish.light];
    const luminance = lens.kind === 'emissive' ? lens.luminance : 4;
    context.addPoolLamps(rect, height, {
        color: glowColorOf(finish.light),
        candela: luminance * lampCandelaPerLuminance,
        behavior: steadyLight,
    });
    inner.forEach((a, index) => {
        const b = inner[(index + 1) % inner.length];
        const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (run < 2.2) return;

        const along: Vec2 = [(b[0] - a[0]) / run, (b[1] - a[1]) / run];
        const middle: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const facing: Vec2 = pointInPolygon([middle[0] - along[1] * 0.05, middle[1] + along[0] * 0.05], inner)
            ? [-along[1], along[0]]
            : [along[1], -along[0]];
        const count = Math.max(1, Math.floor(run / 3));
        for (let light = 1; light <= count; light++) {
            const at = (run * light) / (count + 1);
            const point = (offset: number, y: number): Vec3 => [
                a[0] + along[0] * (at + offset) + facing[0] * 0.004,
                y,
                a[1] + along[1] * (at + offset) + facing[1] * 0.004,
            ];
            const [centerX, , centerZ] = point(0, height);
            context.mesh.orientedBox(
                'chrome',
                [centerX - facing[0] * 0.001, height, centerZ - facing[1] * 0.001],
                [0.32, 0.32, 0.004],
                [0, Math.atan2(facing[0], facing[1]), 0],
            );
            context.mesh.quad(
                finish.light,
                [
                    point(-0.13, height - 0.13),
                    point(0.13, height - 0.13),
                    point(0.13, height + 0.13),
                    point(-0.13, height + 0.13),
                ],
                [facing[0], 0, facing[1]],
            );
        }
    });
};

/**
 * A sunken tiled pool with coping, water, optional steps, lane lines, ladders and underwater lights. Its
 * `shape` may round its corners, turn it an L and give it a shallow end, all inside `rect`.
 */
export const addPool = (context: ChunkContext, rect: Rect, options: PoolOptions): void => {
    const copingWidth = options.copingWidth ?? 0.4;
    context.floorHoles.push(expandRect(rect, copingWidth));
    context.flatten(expandRect(rect, copingWidth + 0.5));
    context.placement.reserve(expandRect(rect, copingWidth + 0.3));
    const finish = { ...spaFinish, ...options.finish };
    const shape = shapeOf(context, rect, options);
    const shaped = shape && isShaped(shape) ? shape : undefined;
    const inner = shaped
        ? addShapedBasin(context, rect, {
              depth: options.depth,
              coping: copingWidth,
              shape: shaped,
              finish,
              surround: options.surround ?? context.info.zone.materials.floor,
          })
        : undefined;
    if (!inner) {
        addCoping(context, rect, copingWidth, finish);
        addBasin(context, rect, options.depth, finish);
        if (options.laneCount) addLaneLines(context, rect, options.depth, options.laneCount, finish);
    }
    const shallow = shaped?.shallow;
    const stepsFrom = shallow?.side ?? options.stepsFrom;
    if (stepsFrom) addSteps(context, rect, shallow?.depth ?? options.depth, stepsFrom, finish);
    for (const ladder of options.ladders ?? []) addLadder(context, rect, ladder.side, ladder.along);
    const lit = options.underwaterLights ?? true;
    const lampHeight = -Math.min(0.6, (shallow?.depth ?? options.depth) * 0.45);
    if (lit && inner) addShapedLights(context, rect, inner, lampHeight, finish);
    else if (lit) addUnderwaterLights(context, rect, options.depth, finish);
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

/** The joints between the stones of a round pool's coping, a fine line along each radius. */
const addRadialJoints = (context: ChunkContext, center: Vec2, [radius, outer]: Vec2, finish: PoolFinish) => {
    const { mesh } = context;
    for (let joint = 0; joint < 24; joint++) {
        const angle = ((joint + 0.5) / 24) * Math.PI * 2;
        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
        const [px, pz] = [-dz * 0.005, dx * 0.005];
        mesh.quad(
            finish.lane,
            [
                [center[0] + dx * radius + px, copingTop + 0.002, center[1] + dz * radius + pz],
                [center[0] + dx * outer + px, copingTop + 0.002, center[1] + dz * outer + pz],
                [center[0] + dx * outer - px, copingTop + 0.002, center[1] + dz * outer - pz],
                [center[0] + dx * radius - px, copingTop + 0.002, center[1] + dz * radius - pz],
            ],
            [0, 1, 0],
        );
    }
};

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
    mesh.disc('chrome', center, [0.04, 0.16], -options.depth + 0.004);
    addRadialJoints(context, center, [radius, outer], finish);
    mesh.disc(finish.water, center, [0, radius], worldConfig.waterLevel);
    context.addLight([center[0], -options.depth + 0.3, center[1]], {
        color: 0x9ff0ff,
        candela: 6,
        behavior: { kind: 'steady' },
    });
};
