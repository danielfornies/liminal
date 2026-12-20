import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeSpan } from '../edgeFrame';
import type { Quad } from '../quads';
import { addRailing, type RailingOptions } from './fittings';
import { addEdgeGuard, type GuardOptions } from './organic';

/** The tallest rise the player climbs without stairs, in metres. */
export const maximumStepMeters = worldConfig.maximumStep;

const riseMeters = 0.17;
/** Half the thickness of the invisible guard along a raised edge. */
const guardMeters = 0.04;
const treadMeters = 0.3;

/**
 * The band between `distances[0]` and `distances[1]` metres from `rect`'s `side`, outside the rect for
 * positive distances and inside it for negative ones, spanning `along` on that side.
 */
const bandOffSide = (rect: Rect, side: Side, [near, far]: Vec2, along: Vec2): Rect => {
    switch (side) {
        case 'n':
            return rectOf(along[0], rect.z0 - near, along[1], rect.z0 - far);
        case 's':
            return rectOf(along[0], rect.z1 + near, along[1], rect.z1 + far);
        case 'w':
            return rectOf(rect.x0 - near, along[0], rect.x0 - far, along[1]);
        case 'e':
            return rectOf(rect.x1 + near, along[0], rect.x1 + far, along[1]);
    }
};

/** The point `distance` metres out from `rect`'s `side`, at `along` on that side. */
const pointOffSide = (rect: Rect, side: Side, distance: number, along: number): Vec2 => {
    const { x0, z0 } = bandOffSide(rect, side, [distance, distance], [along, along]);
    return [x0, z0];
};

/** The span of a flight `width` wide centred on `along` (or the side's middle), within the side. */
const flightSpan = (rect: Rect, side: Side, width: number, along?: number): Vec2 => {
    const [start, end] = edgeSpan(rect, side);
    const half = Math.min(width, end - start) / 2;
    const middle = along ?? (start + end) / 2;
    return [middle - half, middle + half];
};

export type StairsOptions = {
    /** The side of the platform the stairs leave from. */
    side: Side;
    width?: number;
    /** Centre of the flight along that side; its middle by default. */
    along?: number;
    material?: MaterialKey;
    /** A guard shown down both sides, falling with the steps; the sides stop bodies either way. */
    guard?: GuardOptions;
};

/** The ground a flight of {@link addStairs} takes, and `beyond` metres more in front of its foot. */
export const stairsFootprint = (rect: Rect, height: number, options: StairsOptions, beyond = 0): Rect => {
    const span = flightSpan(rect, options.side, options.width ?? 1.6, options.along);
    const count = Math.max(1, Math.ceil(height / riseMeters));
    return bandOffSide(rect, options.side, [0, (count - 1) * treadMeters + beyond], span);
};

/**
 * A straight flight of walkable steps climbing from the floor to `height` against `rect`'s `side`, built
 * outside the rect. Returns the flight's footprint.
 */
export const addStairs = (context: ChunkContext, rect: Rect, height: number, options: StairsOptions): Rect => {
    const span = flightSpan(rect, options.side, options.width ?? 1.6, options.along);
    const count = Math.max(1, Math.ceil(height / riseMeters));
    const rise = height / count;
    const material = options.material ?? 'concrete';
    for (let step = 1; step < count; step++) {
        const band = bandOffSide(rect, options.side, [(step - 1) * treadMeters, step * treadMeters], span);
        const top = height - step * rise;
        context.mesh.box(material, [band.x0, 0, band.z0], [band.x1, top, band.z1], ['bottom']);
        context.addFloorRegion(band, top);
    }
    const footprint = stairsFootprint(rect, height, options);
    context.placement.reserve(expandRect(footprint, 0.4));
    if (height > maximumStepMeters) {
        const vertical = options.side === 'n' || options.side === 's';
        const length = (count - 1) * treadMeters;
        for (const edge of span) {
            context.addBoxCollider(
                vertical
                    ? rectOf(edge - guardMeters, footprint.z0, edge + guardMeters, footprint.z1)
                    : rectOf(footprint.x0, edge - guardMeters, footprint.x1, edge + guardMeters),
            );
            if (!options.guard) continue;

            // Along the nosings, from the platform's edge down to the lowest step.
            const line = edge + (edge === span[0] ? 0.06 : -0.06);
            addEdgeGuard(
                context,
                pointOffSide(rect, options.side, 0, line),
                pointOffSide(rect, options.side, length, line),
                [height, rise],
                options.guard,
            );
        }
    }
    return footprint;
};

export type PlatformOptions = {
    height: number;
    material?: MaterialKey;
    sideMaterial?: MaterialKey;
    stairs?: Omit<StairsOptions, 'material'>[];
    /** The railing along edges without stairs; `false` for none. Edges stay guarded either way. */
    railing?: RailingOptions | false;
};

/** The pieces of `[start, end]` left once `gaps` are cut out. */
const withoutGaps = ([start, end]: Vec2, gaps: Vec2[]): Vec2[] => {
    const pieces: Vec2[] = [];
    let cursor = start;
    for (const [from, to] of [...gaps].sort((a, b) => a[0] - b[0])) {
        if (from > cursor) pieces.push([cursor, Math.min(from, end)]);
        cursor = Math.max(cursor, to);
    }
    if (cursor < end) pieces.push([cursor, end]);
    return pieces.filter(([from, to]) => to - from > 0.05);
};

/**
 * Edges of a raised rect, minus where stairs land: the player would otherwise float up onto it, as the
 * controller climbs any rise. Guards collide on the edge line and carry a railing unless told otherwise.
 */
const guardEdges = (context: ChunkContext, rect: Rect, options: PlatformOptions) => {
    const inset = 0.06;
    for (const side of sides) {
        const gaps = (options.stairs ?? [])
            .filter((stairs) => stairs.side === side)
            .map((stairs) => flightSpan(rect, side, stairs.width ?? 1.6, stairs.along));
        const line = { n: rect.z0, s: rect.z1, w: rect.x0, e: rect.x1 }[side];
        const railLine = line + (side === 'n' || side === 'w' ? inset : -inset);
        for (const [from, to] of withoutGaps(edgeSpan(rect, side), gaps)) {
            const horizontal = side === 'n' || side === 's';
            context.addBoxCollider(
                horizontal
                    ? rectOf(from, line - guardMeters, to, line + guardMeters)
                    : rectOf(line - guardMeters, from, line + guardMeters, to),
            );
            if (options.railing === false) continue;

            const [a, b]: [Vec2, Vec2] = horizontal
                ? [
                      [from, railLine],
                      [to, railLine],
                  ]
                : [
                      [railLine, from],
                      [railLine, to],
                  ];
            addRailing(context, a, b, options.height, { ...options.railing, collides: false });
        }
    }
};

/**
 * A raised dais you can walk on, reached by stairs. Props stand on it with `elevation: height`. Above a
 * step's height its edges are guarded, with a railing unless `railing` is false.
 */
export const addPlatform = (context: ChunkContext, rect: Rect, options: PlatformOptions): void => {
    const { height } = options;
    const top = options.material ?? 'concrete';
    context.mesh.level(top, rect, height);
    context.mesh.box(options.sideMaterial ?? top, [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['top', 'bottom']);
    context.addFloorRegion(rect, height);
    context.flatten(expandRect(rect, 1));
    context.placement.reserve(rect);
    for (const stairs of options.stairs ?? []) addStairs(context, rect, height, { ...stairs, material: top });
    if (height > maximumStepMeters) guardEdges(context, rect, options);
};

export type SunkenOptions = {
    depth: number;
    floor?: MaterialKey;
    wall?: MaterialKey;
    /** Sides that get a flight of steps down. */
    stairs?: Side[];
};

const addPitWalls = (context: ChunkContext, { x0, z0, x1, z1 }: Rect, depth: number, wall: MaterialKey) => {
    const walls: [Quad, Vec3][] = [
        [
            [
                [x0, 0, z0],
                [x1, 0, z0],
                [x1, -depth, z0],
                [x0, -depth, z0],
            ],
            [0, 0, 1],
        ],
        [
            [
                [x0, 0, z1],
                [x1, 0, z1],
                [x1, -depth, z1],
                [x0, -depth, z1],
            ],
            [0, 0, -1],
        ],
        [
            [
                [x0, 0, z0],
                [x0, 0, z1],
                [x0, -depth, z1],
                [x0, -depth, z0],
            ],
            [1, 0, 0],
        ],
        [
            [
                [x1, 0, z0],
                [x1, 0, z1],
                [x1, -depth, z1],
                [x1, -depth, z0],
            ],
            [-1, 0, 0],
        ],
    ];
    for (const [quad, normal] of walls) context.mesh.quad(wall, quad, normal);
};

/** A sunken floor, such as a conversation pit or a drained pool, with walls and steps down. */
export const addSunkenFloor = (context: ChunkContext, rect: Rect, options: SunkenOptions): void => {
    const { depth } = options;
    const floor = options.floor ?? context.info.zone.materials.floor;
    context.floorHoles.push(rect);
    context.flatten(expandRect(rect, 1));
    context.mesh.level(floor, rect, -depth);
    addPitWalls(context, rect, depth, options.wall ?? 'concrete');
    context.addFloorRegion(rect, -depth);
    const count = Math.max(1, Math.ceil(depth / riseMeters));
    const rise = depth / count;
    for (const side of options.stairs ?? []) {
        const span = flightSpan(rect, side, 1.6);
        for (let step = 1; step < count; step++) {
            const band = bandOffSide(rect, side, [-(step - 1) * treadMeters, -step * treadMeters], span);
            const top = -step * rise;
            context.mesh.box(floor, [band.x0, -depth, band.z0], [band.x1, top, band.z1], ['bottom']);
            context.addFloorRegion(band, top);
        }
    }
    context.placement.reserve(expandRect(rect, 0.3));
};
