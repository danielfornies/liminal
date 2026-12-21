import { worldConfig } from '../design/worldConfig';
import type { ChunkInfo } from '../types/chunk';
import type { Rect } from '../types/geometry';
import { type Side, sides } from '../types/world';
import { openSpanOf, wallFaceNormal, wallFacePoint } from './edgeFrame';
import type { MeshBatcher } from './MeshBatcher';
import { buildGround, buildLandBelow } from './shell';
import { groundHeight, isFlat, type TerrainShape } from './terrain';
import {
    type EdgeOwner,
    edgeOpeningHeight,
    edgeOpeningLevel,
    edgeWallBottom,
    edgeWallHeight,
    isAloftEdge,
    type WallOpening,
    wallSegments,
} from './walls';

/**
 * How a stand-in is drawn. Its ground is a grid of `groundCellMeters` cells, and the land far below a chunk
 * in the air one of `landCellMeters`. Its walls stand `wallInset`
 * metres behind the faces of the chunk's real walls, so the two never flicker into each other while one
 * gives way to the other.
 */
export const standInConfig = { groundCellMeters: 2, landCellMeters: 4, wallInset: 0.06 } as const;

/** One edge wall as its pieces round the opening, inward faces only, lower and upper finish split at the wainscot. */
const drawEdgeWall = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const { zone, edges } = owner.info;
    const span = openSpanOf(edges[side].shape);
    const level = edgeOpeningLevel(owner, side);
    const openings: WallOpening[] = span
        ? [{ start: span[0], end: span[1], height: level + edgeOpeningHeight(owner, side), bottom: level }]
        : [];
    const height = edgeWallHeight(owner, side);
    const depth = -standInConfig.wallInset;
    const normal = wallFaceNormal(side);
    const { wallLower, wallUpper } = zone.materials;
    for (const segment of wallSegments([0, owner.size], openings, height, edgeWallBottom(owner, side))) {
        const top = segment.top ?? height;
        for (const [material, bottom, upTo] of [
            [wallLower, segment.bottom, Math.min(top, zone.wainscotHeight)],
            [wallUpper, Math.max(segment.bottom, zone.wainscotHeight), top],
        ] as const) {
            if (upTo - bottom < 0.01) continue;

            mesh.quad(
                material,
                [
                    wallFacePoint(side, segment.start, bottom, depth),
                    wallFacePoint(side, segment.end, bottom, depth),
                    wallFacePoint(side, segment.end, upTo, depth),
                    wallFacePoint(side, segment.start, upTo, depth),
                ],
                normal,
            );
        }
    }
};

/**
 * A rough likeness of a chunk too far off to build, from its plan alone: its floor or rolling ground, its
 * ceiling and roof indoors, and its edge walls round their openings, in the zone's materials. It has no room,
 * no props and no lamps, so it costs a few dozen triangles, and the haze and the distance blur do the rest.
 */
export const drawStandIn = (info: ChunkInfo, mesh: MeshBatcher): void => {
    const { zone } = info;
    const size = worldConfig.chunkSize;
    const terrain: TerrainShape = {
        ...(info.ground ? { ground: info.ground } : {}),
        seed: info.worldSeed,
        origin: [info.coordinates.x * size, info.coordinates.z * size],
        elevation: info.elevation,
        flatAreas: [],
    };
    const owner: EdgeOwner = {
        info,
        isOutdoor: zone.enclosure === 'outdoor',
        ceilingHeight: zone.ceilingHeight,
        size,
        groundHeight: (point) => groundHeight(terrain, point),
    };
    const { floor, ceiling, wallUpper } = zone.materials;
    const area: Rect = { x0: 0, z0: 0, x1: size, z1: size };
    if (zone.aloft) buildLandBelow(mesh, info, standInConfig.landCellMeters, 0.6);
    else if (isFlat(terrain)) mesh.level(floor, area, 0);
    else buildGround(mesh, terrain, floor, standInConfig.groundCellMeters);
    if (!owner.isOutdoor) {
        mesh.level(ceiling, area, zone.ceilingHeight, 'down');
        mesh.level(wallUpper, area, zone.ceilingHeight);
    }
    for (const side of sides) if (!isAloftEdge(owner, side)) drawEdgeWall(owner, mesh, side);
};
