import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, smoothstep } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { cross, minus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { awayFromEnds, landWallConfig, worldAlong } from '../landCrest';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeCrest, edgeOpeningHeight, edgeOpeningLevel, edgeWallBottom, ownStoneOn } from '../walls';

/**
 * How finely the face of such a wall is drawn: the metres to a column of it, and to a row, and how far it stands at the least
 * before the face of the chunk's straight wall. Its back goes down to the top of that wall, or all the way where it `isHollow`,
 * the wall there having no back of its own.
 */
export type FaceGrain = { column: number; row: number; proud: number; isHollow?: boolean };

const { chunkSize, wallHalfThickness } = worldConfig;

/** From how high over the ground the face hangs out, clear of whoever walks by, and over how many metres more it comes to. */
const overhead: Vec2 = [2.3, 2.7];

/**
 * The face and the crest of a wall that is the land itself (`landCrest.ts`), before and over the straight wall that stands on
 * `side`: hollows and bulges over head height, and a top that rises and falls. `isKept` says where something hangs on the
 * wall, or it is walked through, and the face stays straight.
 */
export const drawLandWall = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    { column, row, proud, isHollow }: FaceGrain,
    isKept: (along: Vec2) => boolean = () => false,
): void => {
    const wall = edgeCrest(owner, side);
    if (!wall) return;

    const { bulges, long, short } = landWallConfig[wall.land];
    const seed = hash(owner.info.worldSeed, 'land face');
    const columns = Math.round(chunkSize / column);
    const span = openSpanOf(owner.info.edges[side].shape);
    const head = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side) + 0.35;
    const rows = clamp(Math.round((wall.lowest - overhead[0]) / row), 1, 9);
    /** Where the face starts: over the head of whoever stands there, and over the way through. */
    const footAt = (along: number): number => {
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        const isOver = span && along > span[0] - column && along < span[1] + column;
        return Math.max(overhead[0] + owner.groundHeight([x, z]), isOver ? head : 0);
    };
    const grid: Vec3[][] = [];
    for (let at = 0; at <= columns; at++) {
        const along = (at / columns) * chunkSize;
        const [x, z] = worldAlong(owner, side, along);
        const crest = wall.crest(along);
        const foot = Math.min(footAt(along), crest);
        const beside = span ? smoothstep(0.4, 2, Math.max(span[0] - along, along - span[1])) : 1;
        const free = isKept([along - column, along + column]) ? 0 : beside * awayFromEnds(owner, side, along);
        const points: Vec3[] = [];
        for (let level = 0; level <= rows; level++) {
            const up = foot + ((crest - foot) * level) / rows;
            const out =
                0.5 +
                0.4 * valueNoise((x + z) / long + 9, up / (long * 0.6), seed) +
                0.35 * valueNoise((x + z) / short, up / short, seed + 1);
            // The crest itself lies back from the bulge under it.
            const share = clamp(out, 0, 1) * smoothstep(foot, foot + overhead[1], up) * (level === rows ? 0.4 : 1);
            points.push(wallFacePoint(side, along, up, proud + bulges * free * share));
        }
        points.push(wallFacePoint(side, along, crest, -wallHalfThickness));
        grid.push(points);
    }
    const material = ownStoneOn(owner, side) ?? owner.info.zone.materials.wallUpper;
    drawFace(mesh, material, side, grid);
    drawBack(mesh, material, side, grid, isHollow ? edgeWallBottom(owner, side) : wall.lowest);
};

/** The face from its foot to the crest, and the crest back to the edge, `grid` columns of points of it. */
const drawFace = (mesh: MeshBatcher, material: MaterialKey, side: Side, grid: readonly Vec3[][]): void => {
    const [nx, , nz] = wallFaceNormal(side);
    const last = grid[0].length - 1;
    const normalAt = (at: number, level: number): Vec3 => {
        const [left, right] = [grid[Math.max(0, at - 1)][level], grid[Math.min(grid.length - 1, at + 1)][level]];
        const [low, high] = [grid[at][Math.max(0, level - 1)], grid[at][Math.min(last, level + 1)]];
        const normal = unit(cross(minus(right, left), minus(high, low)));
        const facing = normal[0] * nx + normal[2] * nz + normal[1] * 0.2;
        return facing < 0 ? times(normal, -1) : normal;
    };
    for (let at = 0; at + 1 < grid.length; at++)
        for (let level = 0; level < last; level++) {
            const corners = [
                [at, level],
                [at + 1, level],
                [at + 1, level + 1],
                [at, level + 1],
            ] as const;
            const [a, b, c, d] = corners.map(([column, row]) => grid[column][row]);
            const normals = corners.map(([column, row]) => normalAt(column, row)) as [Vec3, Vec3, Vec3, Vec3];
            const uvs = corners.map(([column, row]) =>
                mesh.planarUvOf(material, grid[column][row], level === last - 1 ? [0, 1, 0] : [nx, 0, nz]),
            ) as [Vec2, Vec2, Vec2, Vec2];
            mesh.smoothQuad(material, [a, b, c, d], normals, uvs);
        }
};

/** The back of what stands over the straight wall, seen over a lower one beyond, and its ends. */
const drawBack = (
    mesh: MeshBatcher,
    material: MaterialKey,
    side: Side,
    grid: readonly Vec3[][],
    from: number,
): void => {
    const [nx, , nz] = wallFaceNormal(side);
    const down = ([x, , z]: Vec3): Vec3 => [x, from, z];
    const tops = grid.map((points) => points[points.length - 1]);
    for (let at = 0; at + 1 < tops.length; at++) {
        const [a, b] = [tops[at], tops[at + 1]];
        if (Math.max(a[1], b[1]) - from < 0.02) continue;

        mesh.quad(material, [down(a), down(b), b, a], [-nx, 0, -nz]);
    }
    for (const [points, towards] of [
        [grid[0], -1],
        [grid[grid.length - 1], 1],
    ] as const) {
        const [front, back] = [points[points.length - 2], points[points.length - 1]];
        if (back[1] - from < 0.02) continue;

        mesh.quad(
            material,
            [down(front), down(back), back, front],
            [Math.abs(nz) * towards, 0, Math.abs(nx) * towards],
        );
    }
};

/** Of a wall that is built. It stands proud of the straight wall so the two never flicker. */
const builtGrain: FaceGrain = { column: 0.8, row: 1, proud: 0.03 };

/** The face of the land along the wall on `side`, where the land is what stands there. */
export const drawLandFace = (context: ChunkContext, side: Side): void => {
    if (context.frontStyle || context.builtOver.has(side)) return;

    drawLandWall(
        context,
        context.mesh,
        side,
        builtGrain,
        (along) => !context.isWallFree(side, along, [overhead[0], Number.POSITIVE_INFINITY]),
    );
};
