import { isOpenFloor, landHeight } from '../design/elevation';
import { craterBank, landFall, standsOnLand } from '../design/skyLines';
import { slideCleft } from '../design/skySlides';
import { isLoose } from '../design/soils';
import { worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import type { MaterialKey } from '../materials/materialCatalog';
import { clamp } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import { rectContains, rectCorners, rectsOverlap, subtractRects } from '../shared/rect';
import { swellAt } from '../shared/swell';
import type { ChunkInfo } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import { type Side, sides } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { wallFacePoint } from './edgeFrame';
import { addEdgeDoor } from './elements/doors';
import { hangEntranceSign } from './elements/entranceSigns';
import { buildFacade } from './elements/facades';
import { buildLandBorder } from './elements/landBorders';
import { drawLandFace } from './elements/landFace';
import { drawOuterWalls } from './elements/outerWalls';
import type { RockFloor } from './elements/rockFloor';
import { hangsInTheSky, raiseSkyGallery } from './elements/skyGallery';
import { standSea } from './elements/standingSea';
import { runWallMouldings } from './elements/wallOrders';
import type { MeshBatcher } from './MeshBatcher';
import { sweepRound } from './perimeter';
import { strewWreck } from './props/shoreWreck';
import type { Quad } from './quads';
import { planCorners, softenRoom, wallHeadOf } from './softening';
import { creepingSoils, soilLayers } from './soilLayers';
import { groundCellMeters, groundHeight, isFlat, isMire, landWater, soilAt, type TerrainShape } from './terrain';
import { buildEdgeWall, edgeOpeningHeight, edgeOpeningLevel, edgeWallHeight } from './walls';

const normalStepMeters = 0.25;

/** Ground heights of one chunk as its ground is drawn, each point of its grid worked out once however often it is asked. */
type Heights = (point: Vec2) => number;

const heightsOf = (terrain: TerrainShape): Heights => {
    const known = new Map<number, number>();
    return ([x, z]) => {
        const [i, j] = [x / normalStepMeters, z / normalStepMeters];
        if (!Number.isInteger(i) || !Number.isInteger(j)) return groundHeight(terrain, [x, z]);

        const key = (i + 8) * 1024 + j + 8;
        let height = known.get(key);
        if (height === undefined) {
            height = groundHeight(terrain, [x, z]);
            known.set(key, height);
        }
        return height;
    };
};

const groundNormal = (heightOf: Heights, [x, z]: Vec2): Vec3 => {
    const step = normalStepMeters;
    const dx = heightOf([x + step, z]) - heightOf([x - step, z]);
    const dz = heightOf([x, z + step]) - heightOf([x, z - step]);
    const length = Math.hypot(dx, step * 2, dz);
    return [-dx / length, (step * 2) / length, -dz / length];
};

/** How far down the face of the ground goes past its edge, and past a floor beside it, in metres. */
const skirtDepth = { ground: 0.8, floor: 0.3 } as const;

/** The floors in the open that the ground ends against, by side, in metres above its floor plane: it stands on them as a bank. */
export const floorsBeside = ({ edges }: Pick<ChunkInfo, 'edges'>): Partial<Record<Side, number>> =>
    Object.fromEntries(
        sides.filter((side) => isOpenFloor(edges[side].neighbor.zone)).map((side) => [side, edges[side].rise]),
    );

/**
 * Vertical strips along the chunk border, down from the ground, so seams with a neighbour never gape: down to the floor
 * `beside` it, where that lies far below, so that nobody down there sees in under a hill.
 */
const buildSkirts = (
    mesh: MeshBatcher,
    terrain: TerrainShape,
    floor: MaterialKey,
    count: number,
    beside: Partial<Record<Side, number>>,
): void => {
    const size = worldConfig.chunkSize;
    const step = size / count;
    const skirt = (side: Side, from: Vec2, to: Vec2, normal: Vec3) => {
        const [h0, h1] = [groundHeight(terrain, from), groundHeight(terrain, to)];
        // A floor level with the next one's leaves no seam to close.
        if (!terrain.ground && h0 === 0 && h1 === 0) return;

        const below = beside[side] ?? Number.POSITIVE_INFINITY;
        const foot = Math.min(h0 - skirtDepth.ground, h1 - skirtDepth.ground, below - skirtDepth.floor);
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
        skirt('n', [a, 0], [b, 0], [0, 0, -1]);
        skirt('s', [a, size], [b, size], [0, 0, 1]);
        skirt('w', [0, a], [0, b], [-1, 0, 0]);
        skirt('e', [size, a], [size, b], [1, 0, 0]);
    }
};

/** Cover less than this shows nowhere, however its border breaks up (`materials/nodes/laidCover.ts`), and as much short of 1 hides all. */
const leastCover = 0.04;

/** How much each of the layers of a piece of ground covers what is under it at the piece's corners. */
type Covering = { soil: MaterialKey; covers: readonly number[] };

/**
 * A piece of ground in each of the grounds that lie on it: the uppermost that hides all the rest as it is, and those over
 * it laid on, thinning out as their `covers` say. They lie level with it, or each `raised` over the last.
 */
const layPiece = (mesh: MeshBatcher, layers: readonly Covering[], corners: Quad, normals: Quad, raised = 0): void => {
    const whole = layers.findLastIndex(({ covers }) => covers.every((cover) => cover > 1 - leastCover));
    // Under grounds that all thin out somewhere, the undermost there is lies whole.
    const base = whole >= 0 ? whole : layers.findIndex(({ covers }) => covers.some((cover) => cover > 0));
    mesh.smoothQuad(layers[base].soil, corners, normals);
    layOnto(mesh, layers.slice(base + 1), corners, normals, raised);
};

/** Lays grounds over what is already drawn at a piece of ground, each over the last. */
const layOnto = (mesh: MeshBatcher, layers: readonly Covering[], corners: Quad, normals: Quad, raised = 0): void => {
    const shown = layers.filter(({ covers }) => covers.some((cover) => cover > leastCover));
    for (const [index, { soil, covers }] of shown.entries()) {
        const lifted = corners.map(([x, y, z]): Vec3 => [x, y + raised * (index + 1), z]) as Quad;
        mesh.laidQuad(soil, lifted, normals, covers);
    }
};

/** Steps between the ground and the floor plane smaller than this, in metres, need no bank. */
const bankFrom = 0.01;
/** How far a bank stands back from its hole's edge, under the ground, in metres. */
const bankSetBack = 0.03;

/**
 * The edges of `hole`, cut wherever they cross a line of the ground's grid, `step` apart, as `[from, to,
 * outward]`: each piece lies within one cell of the grid.
 */
const holeEdges = (hole: Rect, step: number): [Vec2, Vec2, Vec2][] => {
    const stops = (from: number, to: number): number[] => {
        const first = Math.floor(from / step) + 1;
        const lines = Array.from({ length: Math.max(0, Math.ceil(to / step) - first) }, (_, k) => (first + k) * step);
        return [from, ...lines.filter((at) => at > from && at < to), to];
    };
    const along = (fixed: number, [from, to]: Vec2, onX: boolean, outward: Vec2): [Vec2, Vec2, Vec2][] => {
        const at = stops(from, to);
        const point = (value: number): Vec2 => (onX ? [value, fixed] : [fixed, value]);
        return at.slice(1).map((value, k) => [point(at[k]), point(value), outward]);
    };
    return [
        ...along(hole.z0, [hole.x0, hole.x1], true, [0, -1]),
        ...along(hole.z1, [hole.x0, hole.x1], true, [0, 1]),
        ...along(hole.x0, [hole.z0, hole.z1], false, [-1, 0]),
        ...along(hole.x1, [hole.z0, hole.z1], false, [1, 0]),
    ];
};

/**
 * Banks of earth round each hole, from the ground at its edge, at `heightAt`, down or up to the floor
 * plane, where what fills the hole lies. Where the ground cannot settle level with the floor plane, as
 * by a chunk's border, a step shows as a bank instead of a crack into nothing.
 */
const addHoleBanks = (
    mesh: MeshBatcher,
    holes: readonly Rect[],
    step: number,
    heightAt: (point: Vec2) => number,
    soilOf: (point: Vec2) => MaterialKey,
): void => {
    const size = worldConfig.chunkSize;
    const isGround = ([x, z]: Vec2) =>
        x > 0 && z > 0 && x < size && z < size && !holes.some((hole) => rectContains(hole, [x, z]));
    for (const [from, to, [ox, oz]] of holes.flatMap((hole) => holeEdges(hole, step))) {
        const beside: Vec2 = [(from[0] + to[0]) / 2 + ox * 0.01, (from[1] + to[1]) / 2 + oz * 0.01];
        const [ha, hb] = [heightAt(from), heightAt(to)];
        if (!isGround(beside) || Math.max(Math.abs(ha), Math.abs(hb)) < bankFrom) continue;

        // Set back under the ground's edge, so a wall the room built round its hole hides it, and reaching
        // a little past the floor plane, so no slit opens at its foot.
        const [a, b] = [from, to].map((point): Vec2 => [point[0] + ox * bankSetBack, point[1] + oz * bankSetBack]);
        const [top, foot] = [(h: number) => Math.max(0, h), (h: number) => Math.min(0, h) - bankSetBack * 2];
        // Seen from the lower side: from inside the hole where the ground stands above it.
        const facing = ha + hb > 0 ? -1 : 1;
        mesh.quad(
            soilOf(beside),
            [
                [a[0], foot(ha), a[1]],
                [b[0], foot(hb), b[1]],
                [b[0], top(hb), b[1]],
                [a[0], top(ha), a[1]],
            ],
            [ox * facing, 0, oz * facing],
        );
    }
};

/**
 * How far the land under a chunk in the air (`ZoneDefinition.aloft`) falls away below where it would lie at
 * `point`: none under a room that stands on the land itself, nor at a side shared with one, all of the zone's
 * `depth` a chunk in from it. The rooms of the home hang in the air beside it, so no land climbs to them.
 */
const fallAt = (info: ChunkInfo, depth: number, point: Vec2): number => {
    if (standsOnLand(info.record)) return 0;

    return landFall(
        depth,
        point,
        sides.filter((side) => {
            const { neighbor } = info.edges[side];
            return standsOnLand(neighbor) && neighbor.zone !== 'bedroom';
        }),
    );
};

/** The sides a crater banks up to the ground by: all but those a way leaves it by at its floor. */
const bankedSides = ({ edges }: ChunkInfo): Side[] =>
    sides.filter((side) => edges[side].shape.kind === 'wall' || Math.abs(edges[side].level) > 0.05);

/**
 * The height over its floor of the land under a chunk in the air, at a point of it, never nearer than `clearance` but
 * round a crater, whose edges bank up to the ground. A slide out of the sky has the land cut away under it.
 */
export const landBelowAt = (info: ChunkInfo, depth: number, [x, z]: Vec2, clearance: number): number => {
    const size = worldConfig.chunkSize;
    const { x: ox, z: oz } = info.coordinates;
    const point: Vec2 = [ox * size + x, oz * size + z];
    const natural = landHeight(info.worldSeed, point) - fallAt(info, depth, [x, z]) - info.elevation;
    const land = info.crater
        ? -clearance + Math.max(0, natural + clearance) * craterBank([x, z], bankedSides(info))
        : Math.min(natural, -clearance);
    const cleft = slideCleft(info.skySlides ?? [], point) - info.elevation;
    // No cleft goes deeper than the floor of the room at the foot of the slide.
    return Math.min(land, standsOnLand(info.record) ? Math.max(cleft, -clearance) : cleft);
};

/** How far down the banks at the edges of the land a room stands on go. */
const landBankMeters = 5;

/** Banks down the sides of the land under a room at the foot of the sky, wherever the land beside it lies lower. */
const buildLandBanks = (
    mesh: MeshBatcher,
    land: MaterialKey,
    at: (x: number, z: number) => Vec3,
    cellMeters: number,
): void => {
    const size = worldConfig.chunkSize;
    const down = ([x, y, z]: Vec3): Vec3 => [x, y - landBankMeters, z];
    for (let along = 0; along < size; along += cellMeters)
        for (const [a, b, normal] of [
            [at(along, 0), at(along + cellMeters, 0), [0, 0, -1]],
            [at(along, size), at(along + cellMeters, size), [0, 0, 1]],
            [at(0, along), at(0, along + cellMeters), [-1, 0, 0]],
            [at(size, along), at(size, along + cellMeters), [1, 0, 0]],
        ] as [Vec3, Vec3, Vec3][])
            mesh.quad(land, [a, b, down(b), down(a)], normal);
};

/** How fine the land is drawn where a crater or the cleft of a slide is cut into it. */
const cutLandMeters = 1;

/**
 * The land far below a chunk in the air (`ZoneDefinition.aloft`), in squares `cellMeters` across, rolling on
 * from chunk to chunk and falling away from the places on the ground beside it, never nearer under the
 * chunk's floor than `clearance`.
 */
export const buildLandBelow = (mesh: MeshBatcher, info: ChunkInfo, cellMeters: number, clearance: number): void => {
    const { aloft } = info.zone;
    if (!aloft) return;
    const size = worldConfig.chunkSize;
    const isCut = info.crater !== undefined || !!info.skySlides?.length;
    const step = isCut ? Math.min(cellMeters, cutLandMeters) : cellMeters;
    const at = (x: number, z: number): Vec3 => [x, landBelowAt(info, aloft.depth, [x, z], clearance), z];
    const up: Vec3 = [0, 1, 0];
    for (let x = 0; x < size; x += step)
        for (let z = 0; z < size; z += step) {
            const corners: Quad = [at(x, z), at(x + step, z), at(x + step, z + step), at(x, z + step)];
            // Land fallen its whole depth lies past all that is drawn, and `rendering/landBelow.ts` shows it.
            if (
                corners.every(
                    ([cornerX, , cornerZ]) => fallAt(info, aloft.depth, [cornerX, cornerZ]) >= aloft.depth * 0.999,
                )
            )
                continue;

            mesh.smoothQuad(aloft.land, corners, [up, up, up, up]);
        }
    if (standsOnLand(info.record)) buildLandBanks(mesh, aloft.land, at, step);
};

/**
 * How the land over a deep place is drawn, in metres: how fine, and how far over a room taller than the ground is deep it lies.
 * There it rises in knolls up to `knolls` higher, each `across`.
 */
const landOver = { cellMeters: 4, clearance: 0.5, knolls: 2.8, across: 7 } as const;

/**
 * The land over a deep place, over its ceiling at `roof`. It takes the place of the
 * room's roof, and like one it never shows from inside. Over a hall taller than the ground is deep it stands up in a bluff,
 * down to the land where only sky lies beside a closed side of it. Anywhere else a wall hides the room up to its roof, and has the ways in.
 */
export const buildLandOver = (mesh: MeshBatcher, info: ChunkInfo, roof: number): void => {
    const { worldSeed, coordinates, elevation } = info;
    const { cellMeters, clearance, knolls, across } = landOver;
    const size = worldConfig.chunkSize;
    const natural = (x: number, z: number): number =>
        landHeight(worldSeed, [coordinates.x * size + x, coordinates.z * size + z]) - elevation;
    const knollAt = (x: number, z: number): number => {
        const [worldX, worldZ] = [coordinates.x * size + x, coordinates.z * size + z];
        return knolls * clamp(0.4 + valueNoise(worldX / across, worldZ / across, hash(worldSeed, 'knolls')), 0, 1);
    };
    const at = (x: number, z: number): Vec3 => [x, Math.max(natural(x, z), roof + clearance + knollAt(x, z)), z];
    const footOn =
        (side: Side) =>
        ([x, y, z]: Vec3): Vec3 => {
            const { neighbor, shape } = info.edges[side];
            const isBare = shape.kind === 'wall' && zones[neighbor.zone].aloft;
            const lowest = isBare ? Number.NEGATIVE_INFINITY : roof;
            return [x, Math.min(y, Math.max(natural(x, z), lowest)), z];
        };
    const up: Vec3 = [0, 1, 0];
    for (let x = 0; x < size; x += cellMeters)
        for (let z = 0; z < size; z += cellMeters)
            mesh.smoothQuad(
                info.landOver === 'meadow' ? 'aloftLawn' : 'outerRock',
                [at(x, z), at(x + cellMeters, z), at(x + cellMeters, z + cellMeters), at(x, z + cellMeters)],
                [up, up, up, up],
            );
    for (let along = 0; along < size; along += cellMeters)
        for (const [side, a, b, normal] of [
            ['n', at(along, 0), at(along + cellMeters, 0), [0, 0, -1]],
            ['s', at(along, size), at(along + cellMeters, size), [0, 0, 1]],
            ['w', at(0, along), at(0, along + cellMeters), [-1, 0, 0]],
            ['e', at(size, along), at(size, along + cellMeters), [1, 0, 0]],
        ] as [Side, Vec3, Vec3, Vec3][]) {
            const foot = footOn(side);
            const [footA, footB] = [foot(a), foot(b)];
            if (a[1] - footA[1] < 0.01 && b[1] - footB[1] < 0.01) continue;

            mesh.quad('outerRock', [a, b, footB, footA], normal);
        }
};

/** The water of a brook or a swamp, wherever the open ground lies under it, in squares `cellMeters` across. */
const buildLandWater = (mesh: MeshBatcher, terrain: TerrainShape, cellMeters: number, ground: Heights): void => {
    const count = Math.round(worldConfig.chunkSize / cellMeters);
    const step = worldConfig.chunkSize / count;
    const surfaces = Array.from({ length: (count + 1) ** 2 }, (_, index) =>
        landWater(terrain, [(index % (count + 1)) * step, Math.floor(index / (count + 1)) * step]),
    );
    const material: MaterialKey = terrain.flood?.water ?? (isMire(terrain) ? 'mireWater' : 'brookWater');
    const up: Vec3 = [0, 1, 0];
    for (let j = 0; j < count; j++)
        for (let i = 0; i < count; i++) {
            const corners = [
                [i, j],
                [i + 1, j],
                [i + 1, j + 1],
                [i, j + 1],
            ].map(([column, row]) => ({
                point: [column * step, row * step] satisfies Vec2,
                surface: surfaces[row * (count + 1) + column],
            }));
            if (!corners.some(({ point, surface }) => surface !== undefined && ground(point) < surface)) continue;

            const level = corners.find(({ surface }) => surface !== undefined)?.surface ?? 0;
            const [a, b, c, d] = corners.map(({ point: [x, z], surface }): Vec3 => [x, surface ?? level, z]);
            mesh.smoothQuad(material, [a, b, c, d], [up, up, up, up]);
        }
};

/** How large the squares are that water in a tunnel that dips is drawn in, in metres. */
const dippedWaterCellMeters = 2;

/** The square cells `count` a side that the ground of a chunk is drawn in, and what is told of the points between them. */
const groundGrid = (count: number) => {
    const step = worldConfig.chunkSize / count;
    const at = (i: number, j: number) => j * (count + 1) + i;
    const cornersOf = (i: number, j: number): [number, number, number, number] => [
        at(i, j),
        at(i + 1, j),
        at(i + 1, j + 1),
        at(i, j + 1),
    ];
    return {
        step,
        points: Array.from(
            { length: (count + 1) ** 2 },
            (_, index): Vec2 => [(index % (count + 1)) * step, Math.floor(index / (count + 1)) * step],
        ),
        cells: Array.from({ length: count * count }, (_, index) => {
            const [i, j] = [index % count, Math.floor(index / count)];
            const rect: Rect = { x0: i * step, z0: j * step, x1: (i + 1) * step, z1: (j + 1) * step };
            return { rect, corners: cornersOf(i, j) };
        }),
        /** What `values` of the points come to anywhere, as a cell leans between its corners. */
        between: (values: ArrayLike<number>, [x, z]: Vec2): number => {
            const [i, j] = [clamp(Math.floor(x / step), 0, count - 1), clamp(Math.floor(z / step), 0, count - 1)];
            const [s, t] = [x / step - i, z / step - j];
            const [v00, v10, v11, v01] = cornersOf(i, j).map((index) => values[index]);
            return (v00 * (1 - s) + v10 * s) * (1 - t) + (v01 * (1 - s) + v11 * s) * t;
        },
    };
};

/**
 * Rolling ground as a smooth grid of cells about `cellMeters` across, cut round the holes in it and
 * banked down to the floor plane at their edges, and skirts round its border, down to the floors `beside` it. Where the ground runs into a neighbour's
 * (`soilAt`), the looser of the two lies over the other and thins out across it (`soilLayers`), level with it or `raised` over it.
 */
export const buildGround = (
    mesh: MeshBatcher,
    terrain: TerrainShape,
    floor: MaterialKey,
    cellMeters: number,
    {
        holes = [],
        raised = 0,
        beside = {},
        rockFloor,
    }: {
        holes?: readonly Rect[];
        raised?: number;
        beside?: Partial<Record<Side, number>>;
        /** The floor of a cave, which has a grid and grounds of its own. */
        rockFloor?: RockFloor;
    } = {},
): void => {
    const count = rockFloor?.count ?? Math.round(worldConfig.chunkSize / cellMeters);
    const { step, points, cells, between } = groundGrid(count);
    const heightOf = heightsOf(terrain);
    const heights = points.map(heightOf);
    const layers = rockFloor?.layers ?? soilLayers(terrain, floor, count);
    const heightAt = (point: Vec2): number => between(heights, point);
    for (const [cell, { rect, corners }] of cells.entries()) {
        if (rockFloor?.buried[cell]) continue;

        if (!holes.some((hole) => rectsOverlap(hole, rect))) {
            const outline = corners.map((index): Vec3 => [points[index][0], heights[index], points[index][1]]) as Quad;
            const normals = corners.map((index) => groundNormal(heightOf, points[index])) as Quad;
            const covering = layers.map(({ soil, covers }) => ({
                soil,
                covers: corners.map((index) => covers[index]),
            }));
            layPiece(mesh, covering, outline, normals, raised);
            continue;
        }
        // Leaning as the whole cell would, a piece meets the cells beside it edge to edge however the ground slopes.
        for (const piece of subtractRects(rect, holes)) {
            const round: Vec2[] = rectCorners(piece);
            const outline = round.map((point): Vec3 => [point[0], heightAt(point), point[1]]) as Quad;
            const normals = round.map((point) => groundNormal(heightOf, point)) as Quad;
            const covering = layers.map(({ soil, covers }) => ({
                soil,
                covers: round.map((point) => between(covers, point)),
            }));
            layPiece(mesh, covering, outline, normals, raised);
        }
    }
    addHoleBanks(mesh, holes, step, heightAt, (point) => soilAt(terrain, point) ?? floor);
    buildLandWater(mesh, terrain, Math.max(1, cellMeters), heightOf);
    buildSkirts(mesh, terrain, floor, count, beside);
};

/** The grounds beside a level floor in the open, creeping in over it from its edges round the holes in it. */
const buildCreep = (context: ChunkContext): void => {
    const { info, terrain, mesh, floorHoles: holes } = context;
    const { floor } = info.zone.materials;
    const count = Math.round(worldConfig.chunkSize / groundCellMeters);
    // Loose ground runs into its neighbours' whichever lies level; what is paved is only crept over.
    const layers = isLoose(floor)
        ? soilLayers(terrain, floor, count, true).filter(({ soil }) => soil !== floor)
        : creepingSoils(info, terrain, count);
    if (!layers.length) return;

    const { cells, between } = groundGrid(count);
    const up: Vec3 = [0, 1, 0];
    for (const { rect, corners } of cells) {
        if (!layers.some(({ covers }) => corners.some((index) => covers[index] > leastCover))) continue;

        for (const piece of holes.some((hole) => rectsOverlap(hole, rect)) ? subtractRects(rect, holes) : [rect]) {
            const round: Vec2[] = rectCorners(piece);
            const covering = layers.map(({ soil, covers }) => ({
                soil,
                covers: round.map((point) => between(covers, point)),
            }));
            layOnto(mesh, covering, round.map(([x, z]): Vec3 => [x, 0, z]) as Quad, [up, up, up, up]);
        }
    }
};

/** How high the building or the home beyond `side` stands over the floor its street is planned on, where the street lies on a slope (`design/hillGround.ts`). */
const standsOver = ({ swell, villaBuildings, edges }: ChunkInfo, side: Side): number => {
    const isHome = ['bedroom', 'house'].includes(edges[side].neighbor.zone);
    if (!swell || (!villaBuildings?.[side] && !isHome)) return 0;

    const [x, , z] = wallFacePoint(side, worldConfig.chunkSize / 2, 0, 0);
    return swellAt(swell, [x, z]);
};

/** Builds on the edge towards `side`, level with the building beyond it where one stands among the villas. */
const onEdge = (context: ChunkContext, side: Side, draw: () => void): void => {
    const height = standsOver(context.info, side);
    if (height) context.steadily(() => context.raised(height, draw));
    else draw();
};

const shapeShell = (context: ChunkContext): void => {
    const { size, ceilingHeight, mesh } = context;
    const { floor, ceiling } = context.info.zone.materials;
    const area = { x0: 0, z0: 0, x1: size, z1: size };
    if (isFlat(context.terrain)) {
        for (const rect of subtractRects(area, context.floorHoles)) mesh.level(floor, rect, 0);
        if (context.info.soils && !context.info.zone.aloft) buildCreep(context);
    } else {
        buildGround(mesh, context.terrain, floor, groundCellMeters, {
            holes: context.floorHoles,
            beside: floorsBeside(context.info),
            ...(context.rockFloor ? { rockFloor: context.rockFloor } : {}),
        });
    }
    if (!context.isOutdoor) {
        for (const rect of subtractRects(area, context.ceilingHoles)) mesh.level(ceiling, rect, ceilingHeight, 'down');
        // A roof over the whole room, domes and skylights included, for anyone looking down on it from
        // outdoors. Facing up, it never shows from inside, even up a shaft through the ceiling.
        if (context.info.landOver) buildLandOver(mesh, context.info, ceilingHeight);
        else mesh.level(context.info.zone.materials.wallUpper, area, ceilingHeight);
        mesh.withoutHolding(() => drawOuterWalls(context, mesh));
    }
    const corners = planCorners(context);
    const head = wallHeadOf(context);
    for (const side of sides) {
        if (context.cragged.has(side) || context.hollowThrough.has(side)) continue;
        if (context.bordered(side)) buildLandBorder(context, side);
        else
            onEdge(context, side, () => {
                buildEdgeWall(context, side);
                mesh.withoutHolding(() => drawLandFace(context, side));
            });
    }
    softenRoom(context, corners, head);
    for (const { material, profile, blocked } of context.wallBands)
        mesh.withoutHolding(() => sweepRound(context, corners, blocked, material, profile));
    runWallMouldings(context, corners, head);
    for (const side of sides)
        onEdge(context, side, () => {
            addEdgeDoor(context, side, {
                level: edgeOpeningLevel(context, side),
                opening: edgeOpeningHeight(context, side),
                wall: edgeWallHeight(context, side),
            });
        });
    for (const side of sides)
        onEdge(context, side, () => {
            buildFacade(context, side, corners);
            hangEntranceSign(context, side);
        });
    if (hangsInTheSky(context.info)) raiseSkyGallery(mesh, context.info);
};

/**
 * Floor (or ground) and ceiling, minus the holes elements cut into them, a roof over it all indoors, and the
 * chunk's four edge walls, their corners rounded and their joints coved as the zone's form asks. In a
 * hall they lean in; indoors they take the mouldings of the zone's order; outdoors they are dressed as the
 * fronts of buildings.
 */
export const buildShell = (context: ChunkContext): void => {
    const { info, mesh, terrain } = context;
    if (info.waterline === undefined) {
        // Over the clouds the shell is the land far below, which the slope of the ways is not to lift.
        if (info.zone.aloft) context.steadily(() => shapeShell(context));
        else shapeShell(context);
        if (info.record.drowned) standSea(context);
        if (info.isStruck) strewWreck(context);
        return;
    }
    // A tunnel that dips takes its shell down with it, and only the water stands level.
    shapeShell(context);
    context.steadily(() => buildLandWater(mesh, terrain, dippedWaterCellMeters, (point) => swellAt(info.swell, point)));
};
