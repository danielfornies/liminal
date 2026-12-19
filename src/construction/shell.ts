import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { recordOf } from '../shared/objects';
import { rectsOverlap, subtractRects } from '../shared/rect';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import { sides } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { addEdgeDoors } from './elements/doors';
import type { MeshBatcher } from './MeshBatcher';
import type { Quad } from './quads';
import { planCorners, softenRoom } from './softening';
import { groundHeight, isFlat, type TerrainShape } from './terrain';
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

/**
 * Rolling ground as a smooth grid of cells about `cellMeters` across, with level pieces where holes cut
 * it, and skirts round its border.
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
    const heights = Array.from({ length: (count + 1) ** 2 }, (_, index) =>
        groundHeight(terrain, [(index % (count + 1)) * step, Math.floor(index / (count + 1)) * step]),
    );
    const heightAt = (i: number, j: number) => heights[j * (count + 1) + i];
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            const cell: Rect = { x0: i * step, z0: j * step, x1: (i + 1) * step, z1: (j + 1) * step };
            if (holes.some((hole) => rectsOverlap(hole, cell))) {
                for (const piece of subtractRects(cell, holes)) mesh.level(floor, piece, 0);
                continue;
            }
            const points: Vec2[] = [
                [cell.x0, cell.z0],
                [cell.x1, cell.z0],
                [cell.x1, cell.z1],
                [cell.x0, cell.z1],
            ];
            const corners: Quad = [
                [cell.x0, heightAt(i, j), cell.z0],
                [cell.x1, heightAt(i + 1, j), cell.z0],
                [cell.x1, heightAt(i + 1, j + 1), cell.z1],
                [cell.x0, heightAt(i, j + 1), cell.z1],
            ];
            const [na, nb, nc, nd] = points.map((point) => groundNormal(terrain, point));
            mesh.smoothQuad(floor, corners, [na, nb, nc, nd]);
        }
    }
    buildSkirts(mesh, terrain, floor, count);
};

/**
 * Floor (or ground) and ceiling, minus the holes elements cut into them, a roof over it all indoors, and the
 * chunk's four edge walls, their corners rounded and their joints coved as the zone's form asks.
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
    for (const side of sides) buildEdgeWall(context, side);
    softenRoom(context, corners);
    addEdgeDoors(
        context,
        recordOf(sides, (side) => ({
            level: edgeOpeningLevel(context, side),
            opening: edgeOpeningHeight(context, side),
            wall: edgeWallHeight(context, side),
        })),
    );
};
