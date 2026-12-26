import { frontOn } from '../design/fronts';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { clamp } from '../shared/math';
import { hash, SeededRandom, valueNoise } from '../shared/random';
import { swellAt } from '../shared/swell';
import type { ChunkInfo } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import { type Side, sides } from '../types/world';
import { borderOf } from './borderOf';
import { openSpanOf, wallFaceNormal, wallFacePoint } from './edgeFrame';
import { ridgeHeightOf, standsInCrags } from './elements/crags';
import { drawFarFront } from './elements/farFronts';
import { drawFarmOutline } from './elements/farmFacades';
import { drawFarTrees } from './elements/farTrees';
import { drawFarSlides, drawFarWays, farWayConfig } from './elements/farWays';
import { drawBorderOutline } from './elements/landBorders';
import { drawLandWall, type FaceGrain } from './elements/landFace';
import { drawOuterWalls, farRoofOf } from './elements/outerWalls';
import { plantLimitOf, plantOutline, plantSteps, spires } from './elements/plantFacades';
import { hangsInTheSky, raiseSkyGallery } from './elements/skyGallery';
import { landWallOn } from './landCrest';
import { type BatchedGeometry, MeshBatcher } from './MeshBatcher';
import { buildGround, buildLandBelow, buildLandOver } from './shell';
import { groundHeight, isFlat, type TerrainShape } from './terrain';
import {
    type EdgeOwner,
    edgeOpeningHeight,
    edgeOpeningLevel,
    edgeWallBottom,
    edgeWallHeight,
    isAloftEdge,
    ownStoneOn,
    type WallOpening,
    wallSegments,
} from './walls';

/**
 * How a stand-in is drawn. Its ground is a grid of `groundCellMeters` cells, and the land far below a chunk
 * in the air one of `landCellMeters`. Its walls stand `wallInset`
 * metres behind the faces of the chunk's real walls, so the two never flicker into each other while one
 * gives way to the other. A ground that runs out over another lies `laidLift` over it, as far off as it is seen from.
 */
export const standInConfig = { groundCellMeters: 2, landCellMeters: 4, wallInset: 0.06, laidLift: 0.08 } as const;

/** How finely the face of a wall that is the land itself is drawn from afar. */
const landGrain: FaceGrain = { column: 2, row: 2.6, proud: 0.03 - standInConfig.wallInset, isHollow: true };

/**
 * How a ridge of crags is drawn from afar, in metres: the pieces along an edge, how far its foot and its shoulder reach into
 * the chunk, and the share of its height at which the shoulder leans back. It runs down over `end` where it stops.
 */
const ridgeConfig = { peaks: 6, foot: 1.7, shoulder: 1.05, crest: -0.35, leansAt: 0.8, end: 3.4 } as const;

/** A jagged ridge along a closed edge, as high as the crag that stands there, coming down to the ground where a way goes through. */
const drawRidge = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const { info, size } = owner;
    const { key, shape, neighbor } = info.edges[side];
    const span = openSpanOf(shape);
    const height = ridgeHeightOf(info.worldSeed, key, [info.record, neighbor]);
    const seed = hash(info.worldSeed, 'ridge from afar');
    const { peaks, foot, shoulder, crest, leansAt, end } = ridgeConfig;
    const crestAt = (along: number, [start, stop]: Vec2): number => {
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        const [wx, wz] = [info.coordinates.x * size + x, info.coordinates.z * size + z];
        const inward = clamp(Math.min(along - start, stop - along) / Math.min(end, (stop - start) / 2), 0, 1);
        return height * (0.9 + 0.5 * valueNoise(wx * 0.31, wz * 0.31, seed)) * Math.sqrt(inward * (2 - inward));
    };
    const { wallLower, floor } = info.zone.materials;
    const lying = info.record.zone === 'winter' ? floor : wallLower;
    const [nx, , nz] = wallFaceNormal(side);
    const point = (along: number, up: number, inset: number): Vec3 => wallFacePoint(side, along, up, inset);
    const stretches: Vec2[] = span
        ? [
              [0, span[0]],
              [span[1], size],
          ]
        : [[0, size]];
    for (const stretch of stretches) {
        const [start, stop] = stretch;
        if (stop - start < 0.8) continue;

        const count = Math.max(2, Math.round(((stop - start) / size) * peaks));
        for (let peak = 0; peak < count; peak++) {
            const [from, to] = [peak, peak + 1].map((at) => start + ((stop - start) * at) / count);
            const [high, next] = [crestAt(from, stretch), crestAt(to, stretch)];
            mesh.quad(
                wallLower,
                [
                    point(from, -1.5, foot),
                    point(to, -1.5, foot),
                    point(to, next * leansAt, shoulder),
                    point(from, high * leansAt, shoulder),
                ],
                [nx * 0.99, 0.14, nz * 0.99],
            );
            mesh.quad(
                lying,
                [
                    point(from, high * leansAt, shoulder),
                    point(to, next * leansAt, shoulder),
                    point(to, next, crest),
                    point(from, high, crest),
                ],
                [nx * 0.7, 0.7, nz * 0.7],
            );
        }
    }
};

/** One edge wall as its pieces round the opening, lower and upper finish split at the wainscot. */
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
    const facing = ownStoneOn(owner, side) ?? frontOn(owner.info.record.zone, edges[side].neighbor.zone)?.facing;
    const { wallLower, wallUpper } = facing ? { wallLower: facing, wallUpper: facing } : zone.materials;
    for (const segment of wallSegments([0, owner.size], openings, height, edgeWallBottom(owner, side))) {
        const top = segment.top ?? height;
        // Under the sky its back shows too, over a lower wall beyond it.
        if (owner.isOutdoor)
            mesh.quad(
                wallUpper,
                [
                    wallFacePoint(side, segment.start, segment.bottom, -worldConfig.wallHalfThickness),
                    wallFacePoint(side, segment.end, segment.bottom, -worldConfig.wallHalfThickness),
                    wallFacePoint(side, segment.end, top, -worldConfig.wallHalfThickness),
                    wallFacePoint(side, segment.start, top, -worldConfig.wallHalfThickness),
                ],
                [-normal[0], 0, -normal[2]],
            );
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

/** Whether `side` is faced with plant: a closed side of a yard, or of the works seen from the beach. */
const showsPlant = (owner: EdgeOwner, side: Side): boolean => {
    const { record, edges, zone } = owner.info;
    const { shape, neighbor } = edges[side];
    const style = frontOn(record.zone, neighbor.zone)?.style ?? zone.form?.facade;
    return style === 'plant' && shape.kind !== 'open' && !borderOf(owner, side);
};

/**
 * The heap of plant along a yard's closed edge: tiers of it one on another up from the ground, no two steps of them as high
 * or clad alike, with chimneys out of the top. No bare wall shows, or it would stand pale against the dark plant past it.
 */
const drawPlantOutline = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const { info, size } = owner;
    const wall = edgeWallHeight(owner, side);
    const world = (along: number): Vec2 => {
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        return [info.coordinates.x * size + x, info.coordinates.z * size + z];
    };
    const face = (material: MaterialKey, [from, to]: Vec2, [low, high]: Vec2): void =>
        mesh.quad(
            material,
            [
                wallFacePoint(side, from, low, 0.6),
                wallFacePoint(side, to, low, 0.6),
                wallFacePoint(side, to, high, 0.6),
                wallFacePoint(side, from, high, 0.6),
            ],
            wallFaceNormal(side),
        );
    const { steps, tiers, claddings, clutter, chimney: tall, spire: great } = plantOutline;
    const width = size / steps;
    const span = openSpanOf(info.edges[side].shape);
    const overOpening = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side);
    const heap = plantSteps(info.worldSeed, world(0), world(size), plantLimitOf(info, side, wall));
    for (const [step, { height: heaped, chimney, spire }] of heap.entries()) {
        const from = step * width;
        const isPassage = span && from < span[1] && from + width > span[0];
        const random = new SeededRandom(hash(info.worldSeed, ...world(from), 'plant tiers from afar'));
        const height = Math.max(wall + random.range(...clutter), heaped);
        for (let low = isPassage ? overOpening : edgeWallBottom(owner, side); low < height; ) {
            const next = low + random.range(...tiers);
            const high = next > height - 1 ? height : next;
            face(random.pick(claddings), [from, from + width], [low, high]);
            low = high;
        }
        const middle = from + width / 2;
        const stack = (at: number, wide: number, top: number): void =>
            face('worksBrick', [at - wide / 2, at + wide / 2], [height, top]);
        if (spire) {
            stack(middle, great.width, spires.nave[0]);
            for (const [index, top] of [spires.aisle[0], spires.porch[1], spires.aisle[1], spires.porch[0]].entries())
                stack(
                    middle + (index < 2 ? -1 : 1) * (1 + (index % 2)) * 0.95,
                    great.beside,
                    Math.max(top, height + 3),
                );
        } else if (chimney) stack(middle, tall.width, height + tall.height);
    }
};

/**
 * A rough likeness of a chunk too far off to build, from its plan alone: its floor or rolling ground, its
 * ceiling and roof indoors, and its edge walls round their openings, in the zone's materials. It has no room, no
 * lamps, and no props but trees, so it costs a few hundred triangles at most, and the haze and the
 * distance blur do the rest.
 */
export const drawStandIn = (info: ChunkInfo, mesh: MeshBatcher): void => {
    const { zone } = info;
    const size = worldConfig.chunkSize;
    const terrain: TerrainShape = {
        ...(info.ground ? { ground: info.ground } : {}),
        ...(info.soils ? { soils: info.soils } : {}),
        seed: info.worldSeed,
        origin: [info.coordinates.x * size, info.coordinates.z * size],
        elevation: info.elevation,
        flatAreas: [],
    };
    const plain: EdgeOwner = {
        info,
        isOutdoor: zone.enclosure === 'outdoor',
        ceilingHeight: zone.ceilingHeight,
        size,
        groundHeight: (point) => groundHeight(terrain, point),
    };
    // A room that climbs to a higher floor has its roof over the way out up there.
    const owner: EdgeOwner = plain.isOutdoor
        ? plain
        : { ...plain, ceilingHeight: Math.max(...sides.map((side) => edgeWallHeight(plain, side))) };
    const { floor, ceiling } = zone.materials;
    const area: Rect = { x0: 0, z0: 0, x1: size, z1: size };
    if (zone.aloft) buildLandBelow(mesh, info, standInConfig.landCellMeters, 0.6);
    else if (isFlat(terrain)) mesh.level(floor, area, 0);
    else buildGround(mesh, terrain, floor, standInConfig.groundCellMeters, { raised: standInConfig.laidLift });
    if (!owner.isOutdoor) {
        mesh.level(ceiling, area, owner.ceilingHeight, 'down');
        if (info.landOver) buildLandOver(mesh, info, owner.ceilingHeight);
        else mesh.level(farRoofOf(info), area, owner.ceilingHeight);
        drawOuterWalls(owner, mesh);
    }
    for (const side of sides) {
        if (isAloftEdge(owner, side)) continue;

        const { shape, neighbor } = info.edges[side];
        if (standsInCrags(info.record) && standsInCrags(neighbor)) {
            if (shape.kind !== 'open') drawRidge(owner, mesh, side);
        } else if (borderOf(owner, side)) drawBorderOutline(owner, mesh, side);
        else {
            drawEdgeWall(owner, mesh, side);
            drawLandWall(owner, mesh, side, landGrain);
            drawFarFront(owner, mesh, side, standInConfig.wallInset);
            // The rock stands before a building's wall and before other land as well.
            if (standsInCrags(info.record) && landWallOn(owner, side)) drawRidge(owner, mesh, side);
        }
        if (showsPlant(owner, side)) drawPlantOutline(owner, mesh, side);
        if (frontOn(info.record.zone, neighbor.zone)) continue;

        if (zone.form?.facade === 'farm' && shape.kind !== 'open' && !borderOf(owner, side))
            drawFarmOutline(owner, mesh, side);
    }
    drawFarTrees(owner, mesh);
    if (hangsInTheSky(info)) raiseSkyGallery(mesh, info, true);
};

const originOf = ({ coordinates }: ChunkInfo): Vec2 => [
    coordinates.x * worldConfig.chunkSize,
    coordinates.z * worldConfig.chunkSize,
];

/** The surfaces of a chunk's rough likeness: see {@link drawStandIn}. */
export const standInOf = (info: ChunkInfo): BatchedGeometry[] => {
    const mesh = new MeshBatcher(originOf(info));
    drawStandIn(info, mesh);
    return mesh.entries();
};

/**
 * The surfaces of the ways over the clouds in a chunk as they are seen from far off. The long slope they lie on lifts each
 * corner where it is, with no face cut along the slope's creases as a built room's are: what is drawn here is in short pieces.
 */
export const farWaysOf = (info: ChunkInfo): BatchedGeometry[] => {
    const [ways, slides] = [drawFarWays, drawFarSlides].map((draw) => {
        const mesh = new MeshBatcher(originOf(info), farWayConfig.detail);
        draw(info, mesh);
        return mesh.entries();
    });
    if (info.swell)
        for (const { positions } of ways)
            for (let at = 0; at < positions.length; at += 3)
                positions[at + 1] += swellAt(info.swell, [positions[at], positions[at + 2]]);
    return [...ways, ...slides];
};
