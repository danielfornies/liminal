import { landHeight } from '../design/elevation';
import { craterBank, landFall, standsOnLand } from '../design/skyLines';
import { slideCleft } from '../design/skySlides';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { clamp } from '../shared/math';
import { recordOf } from '../shared/objects';
import { rectContains, rectCorners, rectsOverlap, subtractRects } from '../shared/rect';
import type { ChunkInfo } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import { type Side, sides } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { addEdgeDoors } from './elements/doors';
import { hangEntranceSign } from './elements/entranceSigns';
import { buildFacade } from './elements/facades';
import { buildLandBorder } from './elements/landBorders';
import { hangsInTheSky, raiseSkyGallery } from './elements/skyGallery';
import { runWallMouldings } from './elements/wallOrders';
import type { MeshBatcher } from './MeshBatcher';
import { sweepRound } from './perimeter';
import type { Quad } from './quads';
import { planCorners, softenRoom, wallHeadOf } from './softening';
import { groundHeight, isFlat, isMire, landWater, soilAt, soilBeside, type TerrainShape } from './terrain';
import { buildEdgeWall, edgeOpeningHeight, edgeOpeningLevel, edgeWallHeight } from './walls';

const terrainCellMeters = 0.5;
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
 * Where what lies on the ground changes between two points of a cell edge, found from the lower end, so
 * the cells on either side of the edge cut it at the same point.
 */
const crossingOf = <Kind>(kindOf: (point: Vec2) => Kind, p: Vec2, q: Vec2): Vec2 => {
    const [from, to] = p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]) ? [p, q] : [q, p];
    const start = kindOf(from);
    let [low, high] = [0, 1];
    for (let step = 0; step < soilSearchSteps; step++) {
        const middle = (low + high) / 2;
        const point: Vec2 = [from[0] + (to[0] - from[0]) * middle, from[1] + (to[1] - from[1]) * middle];
        if (kindOf(point) === start) low = middle;
        else high = middle;
    }
    const t = (low + high) / 2;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
};

/**
 * The pieces of a cell whose corners stand on different grounds (or under different fringes), cut along
 * where each gives way to the next, as `[kind, outline]` pairs. Corners run round the cell in order.
 */
const splitCell = <Kind>(
    kindOf: (point: Vec2) => Kind,
    corners: readonly Vec2[],
    cornerKinds: readonly Kind[],
): [Kind, Vec2[]][] => {
    const kinds = [...new Set(cornerKinds)];
    if (kinds.length > 2) {
        // Three grounds meeting in half a metre: each corner keeps the quarter of the cell round it.
        const [cx, cz] = [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2];
        return corners.map((corner, index) => {
            const next = corners[(index + 1) % 4];
            const previous = corners[(index + 3) % 4];
            const half = (other: Vec2): Vec2 => [(corner[0] + other[0]) / 2, (corner[1] + other[1]) / 2];
            return [cornerKinds[index], [corner, half(next), [cx, cz], half(previous)]];
        });
    }
    const crossings = corners.map((corner, index) => {
        const next = (index + 1) % 4;
        return cornerKinds[index] === cornerKinds[next] ? undefined : crossingOf(kindOf, corner, corners[next]);
    });
    const outline = (kind: Kind): Vec2[] =>
        corners.flatMap((corner, index) => {
            const crossing = crossings[index];
            return [...(cornerKinds[index] === kind ? [corner] : []), ...(crossing ? [crossing] : [])];
        });
    const [first, second] = kinds;
    const saddle = cornerKinds[0] === cornerKinds[2] && cornerKinds[1] === cornerKinds[3];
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

/** The ragged fringe each open ground lays over the ground beside it, where the two run into each other. */
const fringes = {
    sand: 'sandFringe',
    downsTurf: 'downsTurfFringe',
    grass: 'grassFringe',
    forestFloor: 'forestFloorFringe',
    fairGround: 'fairGroundFringe',
    parkGround: 'parkGroundFringe',
    canyonSand: 'canyonSandFringe',
    winterSnow: 'winterSnowFringe',
    slagGround: 'slagGroundFringe',
    beachSand: 'beachSandFringe',
    blackSand: 'blackSandFringe',
    seaShingle: 'seaShingleFringe',
    seaRipples: 'seaRipplesFringe',
    seaSilt: 'seaSiltFringe',
    abyssSilt: 'abyssSiltFringe',
} as const satisfies Partial<Record<MaterialKey, MaterialKey>>;

type FringedSoil = keyof typeof fringes;
type Fringe = (typeof fringes)[FringedSoil];

const isFringed = (soil: MaterialKey | undefined): soil is FringedSoil => soil !== undefined && soil in fringes;

/** The grounds of the coast that the water carries, the coarsest first: each settles over those before it. */
const carried: readonly MaterialKey[] = [
    'seaShingle',
    'blackSand',
    'beachSand',
    'sand',
    'seaRipples',
    'seaSilt',
    'abyssSilt',
];

/** Whether the water lays `soil` over `under`, and not the other way about: what it never carries is always under. */
const settlesOver = (soil: MaterialKey, under: MaterialKey | undefined): boolean =>
    carried.indexOf(soil) > (under ? carried.indexOf(under) : -1);

/**
 * The layers of a fringe, widest first, so its patches gather thicker towards the line between the
 * grounds: how far past the line each reaches, in metres; how high it lies over the ground, so no layer
 * flickers through the one under it; and how far along its texture it is cut from, so the patches of one
 * layer fall between those of the next.
 */
const fringeLayers: readonly { reach: number; lift: number; shift: Vec2 }[] = [
    { reach: 1.8, lift: 0.012, shift: [0, 0] },
    { reach: 1, lift: 0.024, shift: [0.37, 0.61] },
    { reach: 0.45, lift: 0.036, shift: [0.71, 0.23] },
];

/**
 * A piece of ground cut out of a cell, as a fan of triangles over `outline`: lying `lift` over the ground,
 * its texture shifted `shift` along itself.
 */
const addGroundPiece = (
    mesh: MeshBatcher,
    heightOf: Heights,
    material: MaterialKey,
    outline: readonly Vec2[],
    { lift = 0, shift = [0, 0] }: { lift?: number; shift?: Vec2 } = {},
): void => {
    const normals = outline.map((point) => groundNormal(heightOf, point));
    const corners = outline.map((point): Vec3 => [point[0], heightOf(point) + lift, point[1]]);
    const uvs = corners.map((corner): Vec2 => {
        const [u, v] = mesh.planarUvOf(material, corner, [0, 1, 0]);
        return [u + shift[0], v + shift[1]];
    });
    for (let k = 1; k + 1 < outline.length; k++)
        mesh.smoothTriangle(
            material,
            [corners[0], corners[k], corners[k + 1]],
            [normals[0], normals[k], normals[k + 1]],
            [0, 1, 0],
            [uvs[0], uvs[k], uvs[k + 1]],
        );
};

/**
 * What is left of `cell` round the holes cut in it, at `heightAt`: leaning as the whole cell would, so it
 * meets the cells beside it edge to edge however the ground slopes there.
 */
const addCutCell = (
    mesh: MeshBatcher,
    heightOf: Heights,
    cell: Rect,
    holes: readonly Rect[],
    heightAt: (point: Vec2) => number,
    soilOf: (point: Vec2) => MaterialKey,
): void => {
    for (const piece of subtractRects(cell, holes)) {
        const outline: Vec2[] = rectCorners(piece);
        const [a, b, c, d] = outline.map((point): Vec3 => [point[0], heightAt(point), point[1]]);
        const [na, nb, nc, nd] = outline.map((point) => groundNormal(heightOf, point));
        const middle: Vec2 = [(piece.x0 + piece.x1) / 2, (piece.z0 + piece.z1) / 2];
        mesh.smoothQuad(soilOf(middle), [a, b, c, d], [na, nb, nc, nd]);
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

/** The open ground of a chunk on its grid of cells, as `buildGround` lays it out. */
type GroundGrid = {
    count: number;
    pointOf: (index: number) => Vec2;
    /** The indices of the corners of the cell at `[i, j]`, in order round it. */
    cornersOf: (i: number, j: number) => number[];
    /** Whether a hole cuts the cell at `[i, j]`. */
    isCut: (i: number, j: number) => boolean;
};

/**
 * Ragged patches of each ground laid over the next where the two run into each other, thicker towards
 * the line, so one gives way to the other over a couple of metres instead of along a cut.
 */
const buildFringes = (mesh: MeshBatcher, terrain: TerrainShape, heightOf: Heights, grid: GroundGrid): void => {
    const { count, pointOf, cornersOf, isCut } = grid;
    const vertices = (count + 1) ** 2;
    // On the coast one ground gives way to another everywhere, and the murk hides most of it: one layer will do.
    const layers = terrain.ground?.coast ? fringeLayers.slice(1, 2) : fringeLayers;
    for (const { reach, lift, shift } of layers) {
        const kindOf = (point: Vec2): Fringe | undefined => {
            const other = soilBeside(terrain, point, reach);
            if (!isFringed(other) || (terrain.ground?.coast && !settlesOver(other, soilAt(terrain, point))))
                return undefined;

            return fringes[other];
        };
        const kinds = Array.from({ length: vertices }, (_, index) => kindOf(pointOf(index)));
        for (let j = 0; j < count; j++) {
            for (let i = 0; i < count; i++) {
                const indices = cornersOf(i, j);
                const cornerKinds = indices.map((index) => kinds[index]);
                if (cornerKinds.every((kind) => !kind) || isCut(i, j)) continue;

                const points = indices.map(pointOf);
                const pieces = cornerKinds.every((kind) => kind === cornerKinds[0])
                    ? [[cornerKinds[0], points] as const]
                    : splitCell(kindOf, points, cornerKinds);
                for (const [fringe, outline] of pieces)
                    if (fringe && outline.length >= 3) addGroundPiece(mesh, heightOf, fringe, outline, { lift, shift });
            }
        }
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

/** How fine the land over a deep place is drawn, and how far over a room taller than the ground is deep it lies. */
const landOver = { cellMeters: 4, clearance: 0.5 } as const;

/**
 * The land over a deep place seen from the ways over the clouds, over its ceiling at `roof`. It takes the place of the
 * room's roof, and like one it never shows from inside. Over a hall taller than the ground is deep it stands up in a bluff.
 */
export const buildLandOver = (mesh: MeshBatcher, info: ChunkInfo, roof: number): void => {
    const { worldSeed, coordinates, elevation } = info;
    const { cellMeters, clearance } = landOver;
    const size = worldConfig.chunkSize;
    const natural = (x: number, z: number): number =>
        landHeight(worldSeed, [coordinates.x * size + x, coordinates.z * size + z]) - elevation;
    const at = (x: number, z: number): Vec3 => [x, Math.max(natural(x, z), roof + clearance), z];
    const foot = ([x, y, z]: Vec3): Vec3 => [x, Math.min(y, natural(x, z)), z];
    const up: Vec3 = [0, 1, 0];
    for (let x = 0; x < size; x += cellMeters)
        for (let z = 0; z < size; z += cellMeters)
            mesh.smoothQuad(
                'aloftLawn',
                [at(x, z), at(x + cellMeters, z), at(x + cellMeters, z + cellMeters), at(x, z + cellMeters)],
                [up, up, up, up],
            );
    for (let along = 0; along < size; along += cellMeters)
        for (const [a, b, normal] of [
            [at(along, 0), at(along + cellMeters, 0), [0, 0, -1]],
            [at(along, size), at(along + cellMeters, size), [0, 0, 1]],
            [at(0, along), at(0, along + cellMeters), [-1, 0, 0]],
            [at(size, along), at(size, along + cellMeters), [1, 0, 0]],
        ] as [Vec3, Vec3, Vec3][]) {
            const [footA, footB] = [foot(a), foot(b)];
            if (a[1] - footA[1] < 0.01 && b[1] - footB[1] < 0.01) continue;

            mesh.quad('aloftLawn', [a, b, footB, footA], normal);
        }
};

/** The water of a brook or a swamp, wherever the open ground lies under it, in squares `cellMeters` across. */
const buildLandWater = (mesh: MeshBatcher, terrain: TerrainShape, cellMeters: number, ground: Heights): void => {
    const count = Math.round(worldConfig.chunkSize / cellMeters);
    const step = worldConfig.chunkSize / count;
    const surfaces = Array.from({ length: (count + 1) ** 2 }, (_, index) =>
        landWater(terrain, [(index % (count + 1)) * step, Math.floor(index / (count + 1)) * step]),
    );
    const material: MaterialKey = isMire(terrain) ? 'mireWater' : 'brookWater';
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

/**
 * Rolling ground as a smooth grid of cells about `cellMeters` across, cut round the holes in it and
 * banked down to the floor plane at their edges, and skirts round its border. Where the ground runs into a neighbour's (`soilAt`), cells are cut along the
 * line where one gives way to the other, and with `fringed`, each lays ragged patches over the other.
 */
export const buildGround = (
    mesh: MeshBatcher,
    terrain: TerrainShape,
    floor: MaterialKey,
    cellMeters: number,
    { holes = [], fringed = false }: { holes?: readonly Rect[]; fringed?: boolean } = {},
): void => {
    const size = worldConfig.chunkSize;
    const count = Math.round(size / cellMeters);
    const step = size / count;
    const vertices = (count + 1) ** 2;
    const pointOf = (index: number): Vec2 => [(index % (count + 1)) * step, Math.floor(index / (count + 1)) * step];
    const heightOf = heightsOf(terrain);
    const heights = Array.from({ length: vertices }, (_, index) => heightOf(pointOf(index)));
    const soilOf = (point: Vec2): MaterialKey => soilAt(terrain, point) ?? floor;
    const soils = Array.from({ length: vertices }, (_, index) => soilOf(pointOf(index)));
    const at = (i: number, j: number) => j * (count + 1) + i;
    const cornersOf = (i: number, j: number) => [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const cellOf = (i: number, j: number): Rect => ({
        x0: i * step,
        z0: j * step,
        x1: (i + 1) * step,
        z1: (j + 1) * step,
    });
    const isCut = (i: number, j: number) => holes.some((hole) => rectsOverlap(hole, cellOf(i, j)));
    // Height anywhere as the grid's cells lean between their corners, so what is cut from a cell meets it.
    const heightAt = ([x, z]: Vec2): number => {
        const [i, j] = [clamp(Math.floor(x / step), 0, count - 1), clamp(Math.floor(z / step), 0, count - 1)];
        const [s, t] = [x / step - i, z / step - j];
        const [h00, h10, h11, h01] = cornersOf(i, j).map((index) => heights[index]);
        return (h00 * (1 - s) + h10 * s) * (1 - t) + (h01 * (1 - s) + h11 * s) * t;
    };
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            const indices = cornersOf(i, j);
            const cornerSoils = indices.map((index) => soils[index]);
            if (isCut(i, j)) {
                addCutCell(mesh, heightOf, cellOf(i, j), holes, heightAt, soilOf);
                continue;
            }
            const points = indices.map(pointOf);
            if (cornerSoils.every((soil) => soil === cornerSoils[0])) {
                const [a, b, c, d] = indices.map(
                    (index, corner): Vec3 => [points[corner][0], heights[index], points[corner][1]],
                );
                const [na, nb, nc, nd] = points.map((point) => groundNormal(heightOf, point));
                mesh.smoothQuad(cornerSoils[0], [a, b, c, d], [na, nb, nc, nd]);
                continue;
            }
            for (const [soil, outline] of splitCell(soilOf, points, cornerSoils))
                if (outline.length >= 3) addGroundPiece(mesh, heightOf, soil, outline);
        }
    }
    addHoleBanks(mesh, holes, step, heightAt, soilOf);
    if (fringed) buildFringes(mesh, terrain, heightOf, { count, pointOf, cornersOf, isCut });
    buildLandWater(mesh, terrain, Math.max(1, cellMeters), heightOf);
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
        buildGround(mesh, context.terrain, floor, terrainCellMeters, { holes: context.floorHoles, fringed: true });
    }
    if (!context.isOutdoor) {
        for (const rect of subtractRects(area, context.ceilingHoles)) mesh.level(ceiling, rect, ceilingHeight, 'down');
        // A roof over the whole room, domes and skylights included, for anyone looking down on it from
        // outdoors. Facing up, it never shows from inside, even up a shaft through the ceiling.
        if (context.info.landOver) buildLandOver(mesh, context.info, ceilingHeight);
        else mesh.level(context.info.zone.materials.wallUpper, area, ceilingHeight);
    }
    const corners = planCorners(context);
    const head = wallHeadOf(context);
    for (const side of sides) {
        if (context.cragged.has(side) || context.hollowThrough.has(side)) continue;
        if (context.bordered(side)) buildLandBorder(context, side);
        else buildEdgeWall(context, side);
    }
    softenRoom(context, corners, head);
    for (const { material, profile, blocked } of context.wallBands)
        mesh.withoutHolding(() => sweepRound(context, corners, blocked, material, profile));
    runWallMouldings(context, corners, head);
    addEdgeDoors(
        context,
        recordOf(sides, (side) => ({
            level: edgeOpeningLevel(context, side),
            opening: edgeOpeningHeight(context, side),
            wall: edgeWallHeight(context, side),
        })),
    );
    for (const side of sides) {
        buildFacade(context, side, corners);
        hangEntranceSign(context, side);
    }
    if (hangsInTheSky(context.info)) raiseSkyGallery(mesh, context.info);
};
