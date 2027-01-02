import { airportSide, isField } from '../design/airportHalls';
import { causewayRoom } from '../design/causeways';
import { frontOf } from '../design/fronts';
import { heightFromAfar } from '../design/standingHeights';
import { viaductRooms } from '../design/viaductLines';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { middleOfSpan } from '../shared/math';
import { hash, SeededRandom, valueNoise } from '../shared/random';
import { swellAt } from '../shared/swell';
import { cross, dot, minus, times, unit } from '../shared/vectors';
import type { ChunkInfo } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import { type ChunkCoordinates, oppositeSide, type Side, sides } from '../types/world';
import { borderOf } from './borderOf';
import { openSpanOf, wallFaceNormal, wallFacePoint } from './edgeFrame';
import { drawFarField, fieldGroundOf, frameGlass } from './elements/airportField';
import { ridgeHeightOf, standsInCrags } from './elements/crags';
import { drawFarCanyon } from './elements/farCanyon';
import { drawFarCauseway } from './elements/farCauseway';
import { drawFarEstate } from './elements/farEstate';
import { drawFarFront } from './elements/farFronts';
import { drawFarGlasshouse, raiseFarGlazing } from './elements/farGlasshouse';
import { drawFarmOutline } from './elements/farmFacades';
import { drawFarTrees } from './elements/farTrees';
import { drawFarSlides, drawFarWays, farWayConfig } from './elements/farWays';
import { drawBorderOutline } from './elements/landBorders';
import { drawLandWall, type FaceGrain } from './elements/landFace';
import { drawOuterWalls, farRoofOf } from './elements/outerWalls';
import { plantCladding, plantLamps, plantLimitOf, plantOutline, plantSteps, spires } from './elements/plantFacades';
import { hangsInTheSky, raiseSkyGallery } from './elements/skyGallery';
import { drawFarViaduct, isAir, runsOn } from './elements/viaductDecks';
import { landWallOn } from './landCrest';
import { type BatchedGeometry, type BoxFace, MeshBatcher } from './MeshBatcher';
import { buildGround, buildLandBelow, buildLandOver, floorsBeside } from './shell';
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
 * in the air one of `landCellMeters`, each by how far off it is. Its walls stand `wallInset`
 * metres behind the faces of the chunk's real walls, so the two never flicker into each other while one
 * gives way to the other. A ground that runs out over another lies `laidLift` over it, as far off as it is seen from.
 */
const standInConfig = {
    groundCellMeters: { near: 2, far: 4 },
    landCellMeters: { near: 4, far: 8 },
    wallInset: 0.06,
    laidLift: 0.08,
} as const;

/** How far off a stand-in is drawn for: the ground of one far off is coarser. */
export type StandInGrain = keyof typeof standInConfig.groundCellMeters;

/** A chunk seen from afar, and how far off it is drawn for. */
export type FarChunk = { coordinates: ChunkCoordinates; grain: StandInGrain };

/** How finely the face of a wall that is the land itself is drawn from afar. */
const landGrain: FaceGrain = { column: 2, row: 2.6, proud: 0.03 - standInConfig.wallInset, isHollow: true };

/**
 * How a ridge of crags is drawn from afar, in metres: pieces so `long` along an edge, and its face in rows from the foot to the
 * crest, each by its share of the height and how far it stands into the chunk. Every corner of it lies aside, up and in or out
 * by as much as `rough` says, or it would stand there like a tower of concrete. It goes up steeply to a
 * ledge and in over it, and leans back to its crest; what snow there is lies there. Where it stops it comes round to its own
 * middle within `end`, still so much of its height, blunt as a tower. Its foot is `sunk` in the ground.
 */
const ridgeConfig = {
    long: 6.7,
    rows: [
        [0, 1.8],
        [0.42, 1.5],
        [0.5, 0.85],
        [0.84, 0.55],
        [1, -0.35],
    ],
    rough: { along: 1.1, up: 0.13, out: 0.75, crest: 0.24 },
    sunk: 1.5,
    end: { within: 1.5, high: 0.6 },
} as const;

/** A jagged ridge along a closed edge, as high as the crag that stands there, stopping short of a way that goes through. */
const drawRidge = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const { info, size } = owner;
    const { key, shape, neighbor } = info.edges[side];
    const height = ridgeHeightOf(info.worldSeed, key, [info.record, neighbor]);
    const seed = hash(info.worldSeed, 'ridge from afar');
    const { long, rows, rough, sunk, end } = ridgeConfig;
    const middle = rows[rows.length - 1][1];
    /** The face from its foot to its crest, so far along the edge: no two pieces stand as far out, or have their ledges level. */
    const profileAt = (along: number, isEnd: boolean): Vec3[] => {
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        const [wx, wz] = [info.coordinates.x * size + x, info.coordinates.z * size + z];
        const lump = (row: number): number => valueNoise(wx * 1.9 + row * 7.3, wz * 1.9 + row * 3.1, seed);
        const swell = 0.9 + 0.5 * valueNoise(wx * 0.31, wz * 0.31, seed) + rough.crest * lump(-1);
        const high = height * swell * (isEnd ? end.high : 1);
        return rows.map(([share, inset], row) => {
            const isCrest = row === rows.length - 1;
            // An end keeps to its edge, or it would run into the way beside it.
            const at = along + (isEnd ? 0 : lump(row + 20) * rough.along);
            if (isCrest) return wallFacePoint(side, at, high, middle);

            const up = row ? high * (share + lump(row) * rough.up) : -sunk;
            return wallFacePoint(side, at, up, isEnd ? middle : inset + lump(row + 40) * rough.out);
        });
    };
    const { wallLower } = info.zone.materials;
    const outward = wallFaceNormal(side);
    const span = openSpanOf(shape);
    const stretches: Vec2[] = span
        ? [
              [0, span[0]],
              [span[1], size],
          ]
        : [[0, size]];
    for (const [start, stop] of stretches) {
        if (stop - start < 0.8) continue;

        const within = Math.min(end.within, (stop - start) / 3);
        const [from, to] = [start + within, stop - within];
        const count = Math.max(1, Math.round((to - from) / long));
        const between = Array.from({ length: count + 1 }, (_, piece) => from + ((to - from) * piece) / count);
        const profiles = [start, ...between, stop].map((along, at) => profileAt(along, at === 0 || at === count + 2));
        for (let piece = 0; piece + 1 < profiles.length; piece++)
            for (let row = 0; row + 1 < rows.length; row++) {
                const [near, far] = [profiles[piece], profiles[piece + 1]];
                const [a, b, c, d] = [near[row], far[row], far[row + 1], near[row + 1]];
                const across = unit(cross(minus(c, a), minus(d, b)));
                mesh.quad(wallLower, [a, b, c, d], dot(across, outward) < 0 ? times(across, -1) : across);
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
    const facing = ownStoneOn(owner, side) ?? frontOf(owner.info, side)?.facing;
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
    const { edges, zone } = owner.info;
    const { shape } = edges[side];
    const style = frontOf(owner.info, side)?.style ?? zone.form?.facade;
    return style === 'plant' && shape.kind !== 'open' && !borderOf(owner, side);
};

/** One step of the heap of plant along `side`, as it is drawn from afar: how wide it is, and what it is clad in. */
type PlantStep = { mesh: MeshBatcher; side: Side; random: SeededRandom; cladding: MaterialKey; span: Vec2 };

/** A block of a step, over `span` and up `heights`, standing `out` from the wall. */
const drawPlantBlock = (
    { mesh, side }: PlantStep,
    material: MaterialKey,
    [from, to]: Vec2,
    [low, high]: Vec2,
    out: number,
    hidden: BoxFace[],
): void => mesh.box(material, wallFacePoint(side, from, low), wallFacePoint(side, to, high, out), [side, ...hidden]);

/** Tiers one on another up `heights`, each standing out further or less far than the last, and a flue up all of them. */
const heapPlantAfar = (step: PlantStep, [bottom, top]: Vec2): void => {
    const { random, cladding, span } = step;
    const { tiers, foot, front, flue, inset, rusted } = plantOutline;
    let out: number = foot.front;
    for (let low = bottom; low < top; ) {
        const next = low + random.range(...tiers);
        const high = next > top - 2 ? top : next;
        const further = random.range(...front);
        const hidden: BoxFace[] = [];
        if (high < top) hidden.push('top');
        if (further <= out + 0.5) hidden.push('bottom');
        const drawnIn = random.range(...inset);
        const across: Vec2 = [span[0] + drawnIn, span[1] - drawnIn];
        drawPlantBlock(step, random.chance(rusted) ? 'rustDeep' : cladding, across, [low, high], further, hidden);
        [low, out] = [high, further];
    }
    if (!random.chance(flue.odds)) return;

    const half = random.range(...flue.wide) / 2;
    const at = random.range(span[0] + 0.5, span[1] - 0.5);
    drawPlantBlock(step, 'sootyIron', [at - half, at + half], [bottom, top], front[1] + 0.3, ['top', 'bottom']);
};

/** The chimneys out of the top of a step, `foot` metres up: a cathedral of them where it is a `spire`, or else one. */
const raiseChimneysAfar = ({ mesh, side, random, cladding, span }: PlantStep, foot: number, isSpire: boolean): void => {
    const { chimney, spire } = plantOutline;
    const middle = middleOfSpan(span);
    const raise = (along: number, radius: number, top: number, hasLip = true): void => {
        const [x, , z] = wallFacePoint(side, along, 0, random.range(...chimney.out));
        const [lip, segments] = [radius * chimney.taper, hasLip ? chimney.sides : spire.sidesBeside];
        const body = random.chance(0.5) ? cladding : 'rustDeep';
        mesh.cylinder(body, [x, z], radius, [foot - 0.5, top], { topRadius: lip, segments, capped: false });
        if (hasLip) mesh.cylinder('sootyIron', [x, z], lip + 0.14, [top - 0.5, top + 0.1], { segments, capped: false });
    };
    if (!isSpire) {
        raise(
            middle + random.range(-0.8, 0.8),
            random.range(...chimney.radius),
            foot + random.range(...chimney.height),
        );
        return;
    }
    raise(middle, random.range(...spire.radius), random.range(...spires.nave));
    for (const way of [-1, 1])
        for (const [index, tops] of [spires.aisle, spires.porch].entries()) {
            const top = Math.max(random.range(tops[0], tops[1]), foot + 5);
            raise(middle + way * spire.apart * (index + 1), spire.beside[index], top, false);
        }
};

/** A lamp in the heap along `side`, its near lower corner at `along` and `low`. */
const burnLampAfar = (mesh: MeshBatcher, side: Side, along: number, low: number): void => {
    const { size, front } = plantOutline.lamp;
    const [end, high] = [along + size[0], low + size[1]];
    mesh.quad(
        'sodiumLamp',
        [
            wallFacePoint(side, along, low, front),
            wallFacePoint(side, end, low, front),
            wallFacePoint(side, end, high, front),
            wallFacePoint(side, along, high, front),
        ],
        wallFaceNormal(side),
    );
};

/**
 * The heap of plant along a yard's closed edge: tiers of it up from the ground, in the cladding the real one has, with
 * chimneys out of the top. No bare wall shows, or it would stand pale against the dark plant past it.
 */
const drawPlantOutline = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const { info, size } = owner;
    const wall = edgeWallHeight(owner, side);
    const world = (along: number): Vec2 => {
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        return [info.coordinates.x * size + x, info.coordinates.z * size + z];
    };
    const { steps, foot, clutter, decks } = plantOutline;
    const cladding = plantCladding(info);
    const width = size / steps;
    const opening = openSpanOf(info.edges[side].shape);
    const overOpening = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side);
    const limit = plantLimitOf(info, side, wall);
    const heap = plantSteps(info.worldSeed, world(0), world(size), limit);
    for (const [index, { height, chimney, spire }] of heap.entries()) {
        const span: Vec2 = [index * width, (index + 1) * width];
        const random = new SeededRandom(hash(info.worldSeed, ...world(span[0]), 'plant tiers from afar'));
        const step: PlantStep = { mesh, side, random, cladding, span };
        const top = Math.max(wall + random.range(...clutter), height);
        const isPassage = opening && span[0] < opening[1] && span[1] > opening[0];
        const deck = isPassage ? overOpening : foot.high + random.range(...foot.uneven);
        // Under the first deck are furnace mouths and pipes, in its shade.
        if (!isPassage)
            drawPlantBlock(step, 'sootyIron', span, [edgeWallBottom(owner, side), deck], foot.front, [
                ...sides.filter((face) => face !== oppositeSide[side]),
                'top',
                'bottom',
            ]);
        heapPlantAfar(step, [deck, top]);
        if (chimney) raiseChimneysAfar(step, top, spire);
    }
    for (const { share, y } of plantLamps(info.worldSeed, world(0), world(size), limit))
        if (y > overOpening) burnLampAfar(mesh, side, share * size, y);
    for (const share of decks.shares) {
        const under = wall * share;
        if (under < overOpening) continue;

        const [from, to] = [wallFacePoint(side, 0, under), wallFacePoint(side, size, under + decks.thick, decks.front)];
        mesh.box('sootyIron', from, to, [...sides.filter((face) => face !== oppositeSide[side]), 'top']);
    }
};

/**
 * A rough likeness of a chunk too far off to build, from its plan alone: its floor or rolling ground, its
 * ceiling and roof indoors, and its edge walls round their openings, in the zone's materials. It has no room, no
 * props but trees, and no lamps but those of the works, so it costs a few hundred triangles at most, and the haze and the
 * distance blur do the rest.
 */
export const drawStandIn = (info: ChunkInfo, mesh: MeshBatcher, grain: StandInGrain = 'near'): void => {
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
        ceilingHeight: heightFromAfar(info),
        size,
        groundHeight: (point) => groundHeight(terrain, point),
    };
    // A room that climbs to a higher floor has its roof over the way out up there.
    const owner: EdgeOwner = plain.isOutdoor
        ? plain
        : { ...plain, ceilingHeight: Math.max(...sides.map((side) => edgeWallHeight(plain, side))) };
    if (info.record.archetype === causewayRoom) {
        drawFarCauseway(mesh, info, size);
        return;
    }
    const { floor, ceiling } = zone.materials;
    const area: Rect = { x0: 0, z0: 0, x1: size, z1: size };
    const isViaduct = viaductRooms.includes(info.record.archetype);
    const isAirfield = isField(info.record.archetype);
    if (isViaduct) drawFarViaduct(info, mesh);
    else if (zone.aloft) buildLandBelow(mesh, info, standInConfig.landCellMeters[grain], 0.6);
    else if (isFlat(terrain)) mesh.level(isAirfield ? fieldGroundOf(info) : floor, area, 0);
    else
        buildGround(mesh, terrain, floor, standInConfig.groundCellMeters[grain], {
            raised: standInConfig.laidLift,
            beside: floorsBeside(info),
        });
    if (!owner.isOutdoor) {
        if (!isViaduct && !isAirfield) mesh.level(ceiling, area, owner.ceilingHeight, 'down');
        if (info.landOver) buildLandOver(mesh, info, owner.ceilingHeight);
        else mesh.level(farRoofOf(info), area, owner.ceilingHeight);
        drawOuterWalls(owner, mesh);
        raiseFarGlazing(owner, mesh);
    }
    for (const side of sides) {
        const meets = airportSide(info, side);
        if (meets === 'glass' && !isAirfield) frameGlass(mesh, side, owner.ceilingHeight);
        if (meets || isAloftEdge(owner, side) || (isViaduct && (isAir(info, side) || runsOn(info, side)))) continue;

        const { shape, neighbor } = info.edges[side];
        if (standsInCrags(info.record) && standsInCrags(neighbor)) {
            if (shape.kind !== 'open') drawRidge(owner, mesh, side);
        } else if (borderOf(owner, side)) drawBorderOutline(owner, mesh, side);
        else {
            drawEdgeWall(owner, mesh, side);
            drawLandWall(owner, mesh, side, landGrain);
            drawFarFront(owner, mesh, side, standInConfig.wallInset);
            drawFarGlasshouse(owner, mesh, side, standInConfig.wallInset);
            // The rock stands before a building's wall and before other land as well.
            if (standsInCrags(info.record) && landWallOn(owner, side)) drawRidge(owner, mesh, side);
        }
        if (showsPlant(owner, side)) drawPlantOutline(owner, mesh, side);
        if (frontOf(info, side)) continue;

        if (zone.form?.facade === 'farm' && shape.kind !== 'open' && !borderOf(owner, side))
            drawFarmOutline(owner, mesh, side);
    }
    if (isAirfield) drawFarField(mesh, info);
    for (const draw of [drawFarTrees, drawFarEstate, drawFarCanyon]) draw(owner, mesh);
    if (hangsInTheSky(info)) raiseSkyGallery(mesh, info, true);
};

const originOf = ({ coordinates }: ChunkInfo): Vec2 => [
    coordinates.x * worldConfig.chunkSize,
    coordinates.z * worldConfig.chunkSize,
];

/** The surfaces of a chunk's rough likeness: see {@link drawStandIn}. */
export const standInOf = (info: ChunkInfo, grain: StandInGrain): BatchedGeometry[] => {
    // The ways over the clouds are drawn apart (`farWaysOf`). Any other slope in the open carries all that stands on it.
    const swell = info.zone.aloft || info.zone.enclosure === 'indoor' ? undefined : info.swell;
    const mesh = new MeshBatcher(originOf(info), 1, 0, swell);
    drawStandIn(info, mesh, grain);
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

/** What of a chunk is drawn from afar: its rough likeness, or the ways over the clouds alone. */
export const farDrawings = { likeness: standInOf, ways: farWaysOf } satisfies Record<
    string,
    (info: ChunkInfo, grain: StandInGrain) => BatchedGeometry[]
>;
export type FarDrawing = keyof typeof farDrawings;
