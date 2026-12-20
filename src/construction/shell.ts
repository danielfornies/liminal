import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { recordOf } from '../shared/objects';
import { rectsOverlap, subtractRects } from '../shared/rect';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import { sides } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { addEdgeDoors } from './elements/doors';
import { buildFacade } from './elements/facades';
import { runWallMouldings } from './elements/wallOrders';
import type { MeshBatcher } from './MeshBatcher';
import { planCorners, softenRoom, wallHeadOf } from './softening';
import { groundHeight, isFlat, soilAt, type TerrainShape } from './terrain';
import { buildEdgeWall, edgeOpeningHeight, edgeOpeningLevel, edgeWallHeight } from './walls';

const terrainCellMeters = 0.5;
const normalStepMeters = 0.25;

const groundNormal = (terrain: TerrainShape, [x, z]: Vec2): Vec3 => {
    const step = normalStepMeters;
    const dx = groundHeight(terrain, [x + step, z]) - groundHeight(terrain, [x - step, z]);
    const dz = groundHeight(terrain, [x, z + step]) - groundHeight(terrain, [x, z - step]);
    const length = Math.hypot(dx, step * 2, dz);
    return [-dx / length, (step * 2) / length, -dz / length];
};

/** Vertical strips along the chunk border, down from the ground, so seams with a neighbour never gape. */
const buildSkirts = (mesh: MeshBatcher, terrain: TerrainShape, floor: MaterialKey, count: number): void => {
    const size = worldConfig.chunkSize;
    const step = size / count;
    const skirt = (from: Vec2, to: Vec2, normal: Vec3) => {
        const [h0, h1] = [groundHeight(terrain, from), groundHeight(terrain, to)];
        const foot = Math.min(h0, h1) - 0.8;
        mesh.quad(
            floor,
            [
                [from[0], foot, from[1]],
                [to[0], foot, to[1]],
                [to[0], h1, to[1]],
                [from[0], h0, from[1]],
            ],
            normal,
        );
    };
    for (let i = 0; i < count; i++) {
        const [a, b] = [i * step, (i + 1) * step];
        skirt([a, 0], [b, 0], [0, 0, -1]);
        skirt([a, size], [b, size], [0, 0, 1]);
        skirt([0, a], [0, b], [-1, 0, 0]);
        skirt([size, a], [size, b], [1, 0, 0]);
    }
};

/** Halvings that find where one ground gives way to another along a cell edge: to within a centimetre. */
const soilSearchSteps = 6;

/**
 * Where the ground changes between two points of a cell edge, found from the lower end, so the cells on
 * either side of the edge cut it at the same point.
 */
const soilCrossing = (soilOf: (point: Vec2) => MaterialKey, p: Vec2, q: Vec2): Vec2 => {
    const [from, to] = p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]) ? [p, q] : [q, p];
    const start = soilOf(from);
    let [low, high] = [0, 1];
    for (let step = 0; step < soilSearchSteps; step++) {
        const middle = (low + high) / 2;
        const point: Vec2 = [from[0] + (to[0] - from[0]) * middle, from[1] + (to[1] - from[1]) * middle];
        if (soilOf(point) === start) low = middle;
        else high = middle;
    }
    const t = (low + high) / 2;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
};

/**
 * The pieces of a cell whose corners stand on different grounds, cut along where each gives way to the
 * next, as `[ground, outline]` pairs. Corners run round the cell in order.
 */
const splitCell = (
    soilOf: (point: Vec2) => MaterialKey,
    corners: readonly Vec2[],
    soils: readonly MaterialKey[],
): [MaterialKey, Vec2[]][] => {
    const kinds = [...new Set(soils)];
    if (kinds.length > 2) {
        // Three grounds meeting in half a metre: each corner keeps the quarter of the cell round it.
        const [cx, cz] = [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2];
        return corners.map((corner, index) => {
            const next = corners[(index + 1) % 4];
            const previous = corners[(index + 3) % 4];
            const half = (other: Vec2): Vec2 => [(corner[0] + other[0]) / 2, (corner[1] + other[1]) / 2];
            return [soils[index], [corner, half(next), [cx, cz], half(previous)]];
        });
    }
    const crossings = corners.map((corner, index) => {
        const next = (index + 1) % 4;
        return soils[index] === soils[next] ? undefined : soilCrossing(soilOf, corner, corners[next]);
    });
    const outline = (kind: MaterialKey): Vec2[] =>
        corners.flatMap((corner, index) => {
            const crossing = crossings[index];
            return [...(soils[index] === kind ? [corner] : []), ...(crossing ? [crossing] : [])];
        });
    const [first, second] = kinds;
    const saddle = soils[0] === soils[2] && soils[1] === soils[3];
    if (!saddle)
        return [
            [first, outline(first)],
            [second, outline(second)],
        ];

    // Grounds meeting corner to corner: the first (at corners 0 and 2) runs through the middle, the second
    // keeps a corner each side of it.
    const corner = (index: number): Vec2[] => {
        const before = crossings[(index + 3) % 4];
        const after = crossings[index];
        return before && after ? [before, corners[index], after] : [];
    };
    return [
        [first, outline(first)],
        [second, corner(1)],
        [second, corner(3)],
    ];
};

/**
 * Rolling ground as a smooth grid of cells about `cellMeters` across, with level pieces where holes cut
 * it, and skirts round its border. Where the ground runs into a neighbour's (`soilAt`), cells are cut
 * along the line where one gives way to the other.
 */
export const buildGround = (
    mesh: MeshBatcher,
    terrain: TerrainShape,
    floor: MaterialKey,
    cellMeters: number,
    holes: readonly Rect[] = [],
): void => {
    const size = worldConfig.chunkSize;
    const count = Math.round(size / cellMeters);
    const step = size / count;
    const vertices = (count + 1) ** 2;
    const pointOf = (index: number): Vec2 => [(index % (count + 1)) * step, Math.floor(index / (count + 1)) * step];
    const heights = Array.from({ length: vertices }, (_, index) => groundHeight(terrain, pointOf(index)));
    const soilOf = (point: Vec2): MaterialKey => soilAt(terrain, point) ?? floor;
    const soils = Array.from({ length: vertices }, (_, index) => soilOf(pointOf(index)));
    const at = (i: number, j: number) => j * (count + 1) + i;
    const vertex = (point: Vec2): Vec3 => [point[0], groundHeight(terrain, point), point[1]];
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            const cell: Rect = { x0: i * step, z0: j * step, x1: (i + 1) * step, z1: (j + 1) * step };
            const indices = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
            const cornerSoils = indices.map((index) => soils[index]);
            if (holes.some((hole) => rectsOverlap(hole, cell))) {
                for (const piece of subtractRects(cell, holes)) mesh.level(cornerSoils[0], piece, 0);
                continue;
            }
            const points = indices.map(pointOf);
            if (cornerSoils.every((soil) => soil === cornerSoils[0])) {
                const [a, b, c, d] = indices.map(
                    (index, corner): Vec3 => [points[corner][0], heights[index], points[corner][1]],
                );
                const [na, nb, nc, nd] = points.map((point) => groundNormal(terrain, point));
                mesh.smoothQuad(cornerSoils[0], [a, b, c, d], [na, nb, nc, nd]);
                continue;
            }
            for (const [soil, outline] of splitCell(soilOf, points, cornerSoils)) {
                if (outline.length < 3) continue;

                const normals = outline.map((point) => groundNormal(terrain, point));
                const corners = outline.map(vertex);
                for (let k = 1; k + 1 < outline.length; k++)
                    mesh.smoothTriangle(
                        soil,
                        [corners[0], corners[k], corners[k + 1]],
                        [normals[0], normals[k], normals[k + 1]],
                    );
            }
        }
    }
    buildSkirts(mesh, terrain, floor, count);
};

/**
 * Floor (or ground) and ceiling, minus the holes elements cut into them, a roof over it all indoors, and the
 * chunk's four edge walls, their corners rounded and their joints coved as the zone's form asks. In a
 * hall they lean in; indoors they take the mouldings of the zone's order; outdoors they are dressed as the
 * fronts of buildings.
 */
export const buildShell = (context: ChunkContext): void => {
    const { size, ceilingHeight, mesh } = context;
    const { floor, ceiling } = context.info.zone.materials;
    const area = { x0: 0, z0: 0, x1: size, z1: size };
    if (isFlat(context.terrain)) {
        for (const rect of subtractRects(area, context.floorHoles)) mesh.level(floor, rect, 0);
    } else {
        buildGround(mesh, context.terrain, floor, terrainCellMeters, context.floorHoles);
    }
    if (!context.isOutdoor) {
        for (const rect of subtractRects(area, context.ceilingHoles)) mesh.level(ceiling, rect, ceilingHeight, 'down');
        // A roof over the whole room, domes and skylights included, for anyone looking down on it from
        // outdoors. Facing up, it never shows from inside, even up a shaft through the ceiling.
        mesh.level(context.info.zone.materials.wallUpper, area, ceilingHeight);
    }
    const corners = planCorners(context);
    const head = wallHeadOf(context);
    for (const side of sides) buildEdgeWall(context, side);
    softenRoom(context, corners, head);
    runWallMouldings(context, corners, head);
    addEdgeDoors(
        context,
        recordOf(sides, (side) => ({
            level: edgeOpeningLevel(context, side),
            opening: edgeOpeningHeight(context, side),
            wall: edgeWallHeight(context, side),
        })),
    );
    for (const side of sides) buildFacade(context, side, corners);
};
