import { worldConfig } from '../design/worldConfig';
import { compass } from '../shared/geometry';
import { swellAt } from '../shared/swell';
import type { Vec2 } from '../types/geometry';
import { type Collider, type Side, sides } from '../types/world';
import { blocksBodyAt, chooseFloorRegion, pushOut, regionContains, regionHeight } from '../world/WorldPhysics';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf } from './edgeFrame';
import { maximumStepMeters } from './elements/platforms';

/** Every floor of a built chunk a player can stand on, and which of them can be reached on foot. */

const playerRadius = 0.3;
export const cellMeters = 0.2;
/** How far the points tried stand off the grid, so none lies on the seam of two floors and falls between them. */
const seamMeters = 1e-6;

/** Everything a collider could touch, widened by the player's radius. */
const reachOf = (collider: Collider): [number, number, number, number] => {
    const points: Vec2[] =
        collider.shape === 'box'
            ? [
                  [collider.x0, collider.z0],
                  [collider.x1, collider.z1],
              ]
            : collider.shape === 'circle'
              ? [
                    [collider.center[0] - collider.radius, collider.center[1] - collider.radius],
                    [collider.center[0] + collider.radius, collider.center[1] + collider.radius],
                ]
              : collider.shape === 'segment'
                ? [collider.from, collider.to].flatMap(([x, z]): Vec2[] => [
                      [x - collider.radius, z - collider.radius],
                      [x + collider.radius, z + collider.radius],
                  ])
                : collider.points;
    const xs = points.map(([x]) => x);
    const zs = points.map(([, z]) => z);
    return [
        Math.min(...xs) - playerRadius,
        Math.min(...zs) - playerRadius,
        Math.max(...xs) + playerRadius,
        Math.max(...zs) + playerRadius,
    ];
};

/** `bare` is the open ground itself, not a floor built on it. */
export type Surface = { height: number; water: boolean; free: boolean; bare: boolean };

/**
 * Where a player can stand: every floor over each grid cell (a bridge and the pit beneath it are two),
 * each free unless a collider spanning that height is in the way. Anything stood there after, in world coordinates, is
 * put in the way with `block`. A body is `bodyHeight` tall: crouched, unless told otherwise.
 */
export const buildWalkGraph = (context: ChunkContext, bodyHeight: number = worldConfig.crouch.bodyHeight) => {
    const { colliders, floorRegions, ground } = context.contents();
    const [ox, oz] = context.origin;
    const count = Math.round(context.size / cellMeters);
    const points = Array.from(
        { length: count * count },
        (_, index): Vec2 => [
            ((index % count) + 0.5) * cellMeters + ox + seamMeters,
            (Math.floor(index / count) + 0.5) * cellMeters + oz + seamMeters,
        ],
    );
    const holes = context.floorHoles;
    const onGround = ([x, z]: Vec2) =>
        !holes.some((hole) => x - ox > hole.x0 && x - ox < hole.x1 && z - oz > hole.z0 && z - oz < hole.z1);
    const coverings = points.map((point) => floorRegions.filter((region) => regionContains(region, point)));
    const grounds = points.map((point) => ground(point));
    const surfaces = points.map((point, index): Surface[] => {
        const regionSurfaces = coverings[index].map((region) => ({
            height: regionHeight(region, point),
            water: region.water,
            bare: false,
            // Nobody swims over a crack in the ground: they fall in, and are brought back.
            free: region.surface === undefined,
        }));
        const height = grounds[index];
        const bare = onGround(point) && !regionSurfaces.some((surface) => Math.abs(surface.height - height) < 1e-6);
        return bare || !regionSurfaces.length
            ? [{ height, water: false, free: true, bare: true }, ...regionSurfaces]
            : regionSurfaces;
    });
    const cell = (value: number) => Math.min(count - 1, Math.max(0, Math.floor(value / cellMeters)));
    const block = (collider: Collider): void => {
        const [x0, z0, x1, z1] = reachOf(collider);
        for (let i = cell(x0 - ox); i <= cell(x1 - ox); i++) {
            for (let j = cell(z0 - oz); j <= cell(z1 - oz); j++) {
                const index = j * count + i;
                if (!pushOut(points[index], playerRadius, collider)) continue;
                // A ceiling counts only where it stops a body that tall, and the player can crouch.
                for (const surface of surfaces[index])
                    if (blocksBodyAt(collider, surface.height, bodyHeight)) surface.free = false;
            }
        }
    };
    for (const collider of colliders) block(collider);
    /** The surface the player lands on stepping into cell `index` with feet at `feet`, as physics decides. */
    const landing = (index: number, feet: number): Surface => {
        const point = points[index];
        const region = chooseFloorRegion(coverings[index], point, feet, grounds[index]);
        if (!region) return surfaces[index][0];
        const height = regionHeight(region, point);
        return surfaces[index].find((surface) => Math.abs(surface.height - height) < 1e-6) ?? surfaces[index][0];
    };
    return { count, surfaces, landing, grounds, block };
};

export type WalkGraph = ReturnType<typeof buildWalkGraph>;

/** Surfaces reachable from the cells `starts`, each entered with the feet at its given height. */
export const flood = (graph: WalkGraph, starts: [number, number][]): Set<Surface> => {
    const { count, landing } = graph;
    const seen = new Set<Surface>();
    const queue: [number, Surface][] = [];
    for (const [index, feet] of starts) {
        const surface = landing(index, feet);
        if (surface.free && !seen.has(surface)) {
            seen.add(surface);
            queue.push([index, surface]);
        }
    }
    while (queue.length) {
        const [index, from] = queue.pop() as [number, Surface];
        const [i, j] = [index % count, Math.floor(index / count)];
        for (const [di, dj] of compass) {
            const [ni, nj] = [i + di, j + dj];
            if (ni < 0 || nj < 0 || ni >= count || nj >= count) continue;
            const next = nj * count + ni;
            const to = landing(next, from.height);
            if (seen.has(to) || !to.free) continue;
            if (!from.water && !to.water && Math.abs(from.height - to.height) > maximumStepMeters + 1e-6) continue;
            seen.add(to);
            queue.push([next, to]);
        }
    }
    return seen;
};

type OpeningCells = { side: Side; cells: [number, number][]; passesOver?: true };

const doorwayCells = (context: ChunkContext, graph: WalkGraph): OpeningCells[] =>
    sides.flatMap((side) => {
        const edge = context.info.edges[side];
        const span = openSpanOf(edge.shape);
        if (!span || edge.isFenced) return [];
        const { count, grounds } = graph;
        const cells: [number, number][] = [];
        const depth = Math.ceil(0.6 / cellMeters);
        for (let k = Math.ceil(span[0] / cellMeters); k < Math.floor(span[1] / cellMeters); k++) {
            for (let d = 0; d < depth; d++) {
                const [i, j] = { n: [k, d], s: [k, count - 1 - d], w: [d, k], e: [count - 1 - d, k] }[side];
                const index = j * count + i;
                const lift = swellAt(context.info.swell, [(i + 0.5) * cellMeters, (j + 0.5) * cellMeters]);
                const isOnGround = context.info.ground || (context.isUneven && Math.abs(edge.level) < 0.05);
                const feet = isOnGround ? grounds[index] : context.info.elevation + edge.level + lift;
                cells.push([index, feet]);
            }
        }
        return [{ side, cells }];
    });

/** Cells just inside each way on over the ground (`ChunkContext.addRaisedWay`), as {@link openingCells} has them. */
const raisedCells = ({ raisedWays, size, info }: ChunkContext, { count }: WalkGraph): OpeningCells[] =>
    raisedWays.map(({ from, to, height, passesOver }) => {
        const isAlongX = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]);
        const isFar = (isAlongX ? from[1] : from[0]) > size / 2;
        const [start, end] = isAlongX ? [from[0], to[0]] : [from[1], to[1]];
        const cells: [number, number][] = [];
        for (let at = Math.min(start, end) + 0.4; at < Math.max(start, end) - 0.4; at += cellMeters)
            for (let deep = 0; deep < 3; deep++) {
                const [along, across] = [Math.floor(at / cellMeters), isFar ? count - 1 - deep : deep];
                cells.push([isAlongX ? across * count + along : along * count + across, info.elevation + height]);
            }
        const side = isAlongX ? (isFar ? 's' : 'n') : isFar ? 'e' : 'w';
        return { side, cells, ...(passesOver ? { passesOver } : {}) };
    });

/**
 * Cells just inside each opening of the chunk, by side, each with the height the feet arrive at: the
 * opening's floor, or on open land and in a flooded room, the ground there; and then those of its ways on over the ground.
 */
export const openingCells = (context: ChunkContext, graph: WalkGraph): OpeningCells[] => [
    ...doorwayCells(context, graph),
    ...raisedCells(context, graph),
];

/** The openings that must lead to one another: all the room's own together, and those of what only passes over it. */
export const openingGroups = (context: ChunkContext, graph: WalkGraph): OpeningCells[][] => {
    const openings = openingCells(context, graph);
    return [openings.filter((each) => !each.passesOver), openings.filter((each) => each.passesOver)];
};

/** Whether a body at any of an opening's `cells` stands on one of the `reached` surfaces, at the opening's own height. */
export const isEntered = (
    graph: WalkGraph,
    reached: ReadonlySet<Surface>,
    cells: readonly [number, number][],
): boolean =>
    cells.some(([cell, feet]) => {
        const surface = graph.landing(cell, feet);
        return reached.has(surface) && Math.abs(surface.height - feet) <= maximumStepMeters + 1e-6;
    });
