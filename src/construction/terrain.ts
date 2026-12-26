import { coastLand, outAt, readCoast } from '../design/coastLand';
import { roadSoil } from '../design/coastRoads';
import { desertlandLift } from '../design/desertland';
import { downlandConfig, downlandLift, downlandSoil, inBrook } from '../design/downland';
import { landHeight } from '../design/elevation';
import { mireGround, mireWater } from '../design/mire';
import { bedSoil } from '../design/seaFloors';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { closestOnSegment, pointInPolygon } from '../shared/geometry';
import { clamp, lerp, smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { CoastGround, CornerAmplitudes, GroundInfo, Soils, StandingWater } from '../types/chunk';
import type { Rect, Vec2 } from '../types/geometry';

/** Ground kept level with the floor plane, but for what already stood beside `rect` when it was levelled. */
export type FlatArea = {
    rect: Rect;
    /** What stood by, on ground that stays as it was `held` metres round it and is level again at `freed`. */
    standing: readonly { at: Vec2; held: number; freed: number }[];
};

/**
 * What shapes one chunk's open ground. The ground is one surface over the world (the land's relief,
 * settling to the floors of built places at their openings, with dunes on top), so neighbouring chunks
 * of it meet wherever they touch; each chunk only flattens pads of its own, well inside its border.
 */
export type TerrainShape = {
    /** Open ground, if the chunk's floor is the land; a level floor otherwise. */
    ground?: GroundInfo;
    seed: number;
    /** The chunk's corner in world metres. */
    origin: Vec2;
    /** World height of the chunk's floor plane: local heights are measured from it. */
    elevation: number;
    /** Chunk-local areas kept level with the floor plane, such as around pools and ruins. */
    flatAreas: readonly FlatArea[];
    /** Knolls, hollows and banks of the chunk's own on top of the land (see {@link Relief}); none when left out. */
    relief?: Relief;
    /** A round of still water of the chunk's own, lying in whatever hollow its relief makes for it. */
    pond?: Pond;
    /** Ground of the chunk's own with the turf off it. */
    bared?: BaredGround;
};

/** Ground of another kind within `outline`, in chunk metres: a face of chalk on a hill. */
export type BaredGround = { soil: MaterialKey; outline: readonly Vec2[] };

/** Still water within `radius` of `center`, in chunk metres, its surface `surface` metres above the floor plane. */
export type Pond = { center: Vec2; radius: number; surface: number };

/**
 * How far the ground rises or sinks at each point of a square grid over the chunk, `reliefSteps` cells each way
 * and row by row from its corner, in metres. It is 0 along the border, where the ground meets the next chunk's.
 */
export type Relief = readonly number[];

/** Cells of a {@link Relief} along each side of a chunk: as many as the ground is drawn in. */
export const reliefSteps = 32;

/**
 * How far one ground wanders across the border into the next, in metres: broad tongues and islands
 * `wavelength` across, ragged at their edges.
 */
const soilWander = { reach: 5, wavelength: 7.5, ragged: 1.2, raggedWavelength: 1.7 } as const;

/** How far from the chunk's border a pad's level fades out, so the ground still meets its neighbours. */
const borderMeters = 4;
const flattenMeters = 3.5;
/** Ground right by an opening stays level with its floor this far before sloping away. */
const apronMeters = 1.4;

/** Rolling dunes in `[0, 1]`: broad swells with sharper wind-cut crests. */
export const duneNoise = (x: number, z: number, seed: number): number => {
    const swell = 0.5 + 0.5 * valueNoise(x * 0.045, z * 0.045, seed);
    const crest = 1 - Math.abs(valueNoise(x * 0.085 + swell * 0.9, z * 0.11, seed + 1));
    const ripple = 0.5 + 0.5 * valueNoise(x * 0.35, z * 0.35, seed + 2);
    return Math.min(1, 0.55 * swell + 0.4 * crest ** 3 + 0.05 * ripple);
};

/** How far round a thing the ground it stands on is held, and how far on from there it has come level. */
const standing = { held: 1.2, easing: 1.6 } as const;

/**
 * `rect` levelled among things already standing at `stood`: each keeps the ground under it, so none is left
 * hanging in the air or buried, as far as leaves `rect` itself level.
 */
export const levelledAmong = (rect: Rect, stood: readonly Vec2[]): FlatArea => ({
    rect,
    standing: stood.flatMap((at) => {
        const distance = distanceOutside(rect, at);
        if (distance <= 0 || distance > flattenMeters + standing.held + standing.easing) return [];

        return [
            {
                at,
                held: Math.min(standing.held, distance * 0.5),
                freed: Math.min(standing.held + standing.easing, distance),
            },
        ];
    }),
});

const distanceOutside = (rect: Rect, [x, z]: Vec2): number =>
    Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1));

export const isFlat = (shape: TerrainShape): boolean => !shape.ground;

/**
 * Where a chunk-local point falls once nudged by a slow noise, in the same chunk-local metres: the line
 * between two grounds runs along the chunk border in this nudged space, and wanders in the real one.
 */
const nudged = (shape: TerrainShape, [x, z]: Vec2): Vec2 => {
    const [wx, wz] = [x + shape.origin[0], z + shape.origin[1]];
    const seed = hash(shape.seed, 'soil');
    const { reach, wavelength, ragged, raggedWavelength } = soilWander;
    const nudge = (offset: number) =>
        reach * valueNoise(wx / wavelength, wz / wavelength, seed + offset) +
        ragged * valueNoise(wx / raggedWavelength, wz / raggedWavelength, seed + offset + 2);
    return [x + nudge(0), z + nudge(1)];
};

/** Which of the nine chunks a nudged point falls in, as its column and row among them. */
const chunkOfNudged = ([x, z]: Vec2): Vec2 => {
    const size = worldConfig.chunkSize;
    return [clamp(Math.floor(x / size) + 1, 0, 2), clamp(Math.floor(z / size) + 1, 0, 2)];
};

/** The ground of whichever of the nine chunks a nudged point falls in. */
const soilOfNudged = (soils: Soils, nudgedTo: Vec2): MaterialKey | undefined => {
    const [column, row] = chunkOfNudged(nudgedTo);
    return soils[column + row * 3] ?? soils[4];
};

/** Metres between the points of the world the way out from the shore is worked out at to tell the bed's soil by. */
const outLattice = 2;
/** How closely a soil looked for beside a point is told, in metres. */
const besideStep = 0.25;

/** What has been worked out of a chunk's sea bed, since every point of its fringes asks for the soils all round it. */
type SeaBed = { outs: Map<number, ReturnType<typeof outAt>>; soils: Map<number, MaterialKey | undefined> };

const seaBeds = new WeakMap<GroundInfo, SeaBed>();

const seaBedOf = (ground: GroundInfo): SeaBed => {
    let bed = seaBeds.get(ground);
    if (!bed) {
        bed = { outs: new Map(), soils: new Map() };
        seaBeds.set(ground, bed);
    }
    return bed;
};

/** Reads `at` by two whole numbers from `known`, working it out the first time. */
const remembered = <Value>(known: Map<number, Value>, i: number, j: number, at: () => Value): Value => {
    const key = (i + 4096) * 8192 + j + 4096;
    const value = known.get(key);
    if (value !== undefined || known.has(key)) return value as Value;

    const worked = at();
    known.set(key, worked);
    return worked;
};

/** How far out from the waterline a chunk-local point lies and how deep the even bed is there, even between the lattice. */
const outBy = ({ seed, origin }: TerrainShape, ground: GroundInfo, coast: CoastGround, [x, z]: Vec2) => {
    const { outs } = seaBedOf(ground);
    const [u, v] = [x / outLattice, z / outLattice];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const node = (di: number, dj: number) =>
        remembered(outs, i + di, j + dj, () => {
            const point: Vec2 = [(i + di) * outLattice + origin[0], (j + dj) * outLattice + origin[1]];
            return outAt(landHeight(seed, point), readCoast(coast, origin, point));
        });
    const [a, b, c, d] = [node(0, 0), node(1, 0), node(0, 1), node(1, 1)];
    const between = (part: 'out' | 'deep') => lerp(lerp(a[part], b[part], u - i), lerp(c[part], d[part], u - i), v - j);
    return { out: between('out'), deep: between('deep') };
};

/** How far out from the waterline a chunk-local point lies, in metres; undefined away from any coast. */
export const outFrom = (shape: TerrainShape, point: Vec2): number | undefined =>
    shape.ground?.coast && outBy(shape, shape.ground, shape.ground.coast, point).out;

/** What the sea bed or the coast road is of at a chunk-local point, nudged to `nudgedTo`; undefined on the beach and inland. */
const soilUnderSea = (shape: TerrainShape, point: Vec2, nudgedTo: Vec2): MaterialKey | undefined => {
    const { ground, origin } = shape;
    if (!ground?.coast) return undefined;

    const [column, row] = chunkOfNudged(nudgedTo);
    const [x, z] = [point[0] + origin[0], point[1] + origin[1]];
    const style = ground.coast.shores[column + row * 4];
    const at = { x, z, ...outBy(shape, ground, ground.coast, point) };
    return at.out < 0 ? roadSoil(style, at) : bedSoil(style, at);
};

/**
 * What the open ground is at a chunk-local point: the ground of whichever chunk a point nudged by a slow
 * noise falls in, so sand and leaf litter run into one another in tongues and islands, not along the
 * chunk border. Under the sea it is what the bed off that chunk's shore is of there. Every chunk works it out
 * alike, so the line wanders on unbroken across the seam.
 */
export const soilAt = (shape: TerrainShape, point: Vec2): MaterialKey | undefined => {
    const { ground, origin } = shape;
    const soils = ground?.soils;
    if (!soils) return undefined;

    const { bared } = shape;
    if (bared && pointInPolygon(point, bared.outline)) return bared.soil;

    const world: Vec2 = [point[0] + origin[0], point[1] + origin[1]];
    const laid = woldAt(origin, ground, world) > 0.55 && downlandSoil(shape.seed, world);
    if (laid) return laid;

    const to = nudged(shape, point);
    return soilUnderSea(shape, point, to) ?? soilOfNudged(soils, to);
};

/** The eight ways round a point that another ground is looked for in. */
const besides: Vec2[] = [-1, 0, 1]
    .flatMap((dz) => [-1, 0, 1].map((dx): Vec2 => [dx, dz]))
    .filter(([dx, dz]) => dx || dz);

/** The soils `distance` metres off `point` in each of the {@link besides}, along the line between chunks. */
const soilsInland = (shape: TerrainShape, point: Vec2, distance: number, soils: Soils) => {
    const [x, z] = nudged(shape, point);
    return ([dx, dz]: Vec2) => soilOfNudged(soils, [x + dx * distance, z + dz * distance]);
};

/** The same on the coast, where the bed changes within a chunk too. */
const soilsOnCoast = (shape: TerrainShape, ground: GroundInfo, [x, z]: Vec2, distance: number) => {
    const { soils } = seaBedOf(ground);
    return ([dx, dz]: Vec2) => {
        const i = Math.round((x + dx * distance) / besideStep);
        const j = Math.round((z + dz * distance) / besideStep);
        return remembered(soils, i, j, () => soilAt(shape, [i * besideStep, j * besideStep]));
    };
};

/**
 * Another ground than the one at `point`, if one runs to within about `distance` metres of it, measured
 * across the same wandering line {@link soilAt} draws, so neighbouring chunks agree.
 */
export const soilBeside = (shape: TerrainShape, point: Vec2, distance: number): MaterialKey | undefined => {
    const { ground } = shape;
    if (!ground) return undefined;

    const soilOn = ground.coast
        ? soilsOnCoast(shape, ground, point, distance)
        : soilsInland(shape, point, distance, ground.soils);
    const own = soilOn([0, 0]);
    for (const beside of besides) {
        const other = soilOn(beside);
        if (other !== own) return other;
    }
    return undefined;
};

/** The land under a world point: as it lies, or going down into the sea near a coast. */
const landUnder = (seed: number, origin: Vec2, { coast }: GroundInfo, point: Vec2): number => {
    const natural = landHeight(seed, point);
    return coast ? coastLand(natural, readCoast(coast, origin, point), point) : natural;
};

/** What `corners` give a point `[u, v]` of the way across the chunk, eased from each to the next. */
const betweenCorners = ([a, b, c, d]: CornerAmplitudes, u: number, v: number): number =>
    (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;

/** How far across the chunk a world point lies, eased towards its sides. */
const acrossChunk = (origin: Vec2, point: Vec2): Vec2 => {
    const size = worldConfig.chunkSize;
    return [smoothstep(0, 1, (point[0] - origin[0]) / size), smoothstep(0, 1, (point[1] - origin[1]) / size)];
};

/** What `shares` at the corners of the chunk come to at a world point, from 0 to 1. */
const shareAt = (origin: Vec2, shares: CornerAmplitudes, point: Vec2): number =>
    shares.some((share) => share > 0) ? betweenCorners(shares, ...acrossChunk(origin, point)) : 0;

/** How far the ground at a world point lies as the downs do, from 0 to 1. */
const woldAt = (origin: Vec2, { wold }: GroundInfo, point: Vec2): number => shareAt(origin, wold, point);

/** The world height of the land at a world point, bent towards the floors it meets, and how `free` of them it lies there. */
const settledLand = (seed: number, origin: Vec2, ground: GroundInfo, point: Vec2): { height: number; free: number } => {
    const natural = landUnder(seed, origin, ground, point);
    let weights = 0;
    let pull = 0;
    for (const anchor of ground.anchors) {
        const nearest = closestOnSegment(point, anchor.from, anchor.to);
        const distance = Math.hypot(point[0] - nearest[0], point[1] - nearest[1]);
        if (distance >= 15) continue;
        const gap = Math.abs(anchor.height - landUnder(seed, origin, ground, nearest));
        const reach = clamp(5 + gap * 1.6, 5, 15);
        if (distance >= reach) continue;

        const weight = 1 - smoothstep(apronMeters, reach, distance);
        weights += weight;
        pull += weight * (anchor.height - natural);
    }
    return { height: natural + (weights > 1 ? pull / weights : pull), free: 1 - Math.min(1, weights) };
};

/**
 * The world height of the open ground at a world point: the land, bent towards the floors it meets
 * (the further the floor is from the land, the longer the slope to it), with dunes, the great dunes of the desert, or
 * the waves and brooks of the downs, on top where nothing holds them down. Every chunk works it out alike, from the anchors around it.
 */
export const worldGround = (seed: number, origin: Vec2, ground: GroundInfo, point: Vec2): number => {
    const { height, free } = settledLand(seed, origin, ground, point);
    const amplitude = betweenCorners(ground.dunes, ...acrossChunk(origin, point));
    const wold = woldAt(origin, ground, point);
    const erg = shareAt(origin, ground.erg, point);
    const mire = shareAt(origin, ground.mire, point) * free;
    const rolling =
        height +
        (amplitude > 0 ? amplitude * free * duneNoise(point[0], point[1], hash(seed, 'terrain')) : 0) +
        (wold > 0 ? wold * free * downlandLift(seed, point) : 0) +
        (erg > 0 ? erg * free * desertlandLift(seed, point) : 0);
    return mire > 0 ? mireGround(seed, point, rolling, mire) : rolling;
};

/** Whether a chunk's ground is swamp anywhere, so that water may stand on it. */
export const isMire = ({ ground }: TerrainShape): boolean => !!ground?.mire.some((share) => share > 0);

/**
 * The height of the water that may lie on the ground at a chunk-local point, from the chunk's floor plane: its pond's, a
 * swamp's or a brook's. None away from all of them; where the ground stands higher, it is dry.
 */
export const landWater = (
    { seed, ground, origin, elevation, pond }: TerrainShape,
    [x, z]: Vec2,
): number | undefined => {
    if (!ground) return undefined;
    if (pond && Math.hypot(x - pond.center[0], z - pond.center[1]) < pond.radius) return pond.surface;

    const point: Vec2 = [x + origin[0], z + origin[1]];
    const mire = shareAt(origin, ground.mire, point);
    if (mire > 0) {
        const surface = mireWater(seed, point, mire * settledLand(seed, origin, ground, point).free);
        return surface === undefined ? undefined : surface - elevation;
    }
    if (woldAt(origin, ground, point) <= 0 || !inBrook(seed, point)) return undefined;

    return settledLand(seed, origin, ground, point).height - downlandConfig.brook.surface - elevation;
};

/** How far a chunk's own relief lifts the ground at a chunk-local point. */
const reliefAt = (relief: Relief, [x, z]: Vec2): number => {
    const scale = reliefSteps / worldConfig.chunkSize;
    const [u, v] = [clamp(x * scale, 0, reliefSteps), clamp(z * scale, 0, reliefSteps)];
    const [i, j] = [Math.min(reliefSteps - 1, Math.floor(u)), Math.min(reliefSteps - 1, Math.floor(v))];
    const [s, t] = [u - i, v - j];
    const row = reliefSteps + 1;
    const at = j * row + i;
    return (
        (relief[at] * (1 - s) + relief[at + 1] * s) * (1 - t) +
        (relief[at + row] * (1 - s) + relief[at + row + 1] * s) * t
    );
};

/**
 * Ground height at a chunk-local point, from the chunk's floor plane: above or below it as the land
 * rolls, and level with it over the chunk's pads. 0 everywhere on a built floor.
 */
export const groundHeight = (shape: TerrainShape, point: Vec2): number => {
    const { ground, origin } = shape;
    if (!ground) return 0;

    const [x, z] = point;
    const land = worldGround(shape.seed, origin, ground, [x + origin[0], z + origin[1]]) - shape.elevation;
    const height = shape.relief ? land + reliefAt(shape.relief, point) : land;
    if (!shape.flatAreas.length) return height;

    const size = worldConfig.chunkSize;
    const flattened = shape.flatAreas.reduce((factor, area) => {
        const level = 1 - smoothstep(0, flattenMeters, distanceOutside(area.rect, point));
        if (level <= 0) return factor;

        const free = area.standing.reduce(
            (least, { at, held, freed }) => Math.min(least, smoothstep(held, freed, Math.hypot(x - at[0], z - at[1]))),
            1,
        );
        return factor * (1 - level * free);
    }, 1);
    const border = Math.min(x, z, size - x, size - z);
    return height * (1 - (1 - flattened) * smoothstep(0, borderMeters, border));
};

/** World height of the ground at a world point inside the chunk: the chunk's floor plane on a built floor. */
export const worldGroundHeight = (shape: TerrainShape, [x, z]: Vec2): number =>
    groundHeight(shape, [x - shape.origin[0], z - shape.origin[1]]) + shape.elevation;

/** Cells of a chunk's {@link StandingWater} along each side: as many as its ground is drawn in. */
const standingCells = 32;

/** The water standing on a swampy chunk's ground, worked out once for whatever asks of every point of it. */
export const standingWaterOf = (shape: TerrainShape): StandingWater | undefined => {
    if (!isMire(shape)) return undefined;

    const row = standingCells + 1;
    const [surface, deep] = [new Float32Array(row * row), new Float32Array(row * row)];
    for (let index = 0; index < surface.length; index++) {
        const point: Vec2 = [index % row, Math.floor(index / row)].map(
            (cell) => (cell * worldConfig.chunkSize) / standingCells,
        ) as Vec2;
        const [water, ground] = [landWater(shape, point), groundHeight(shape, point)];
        surface[index] = (water ?? ground) + shape.elevation;
        deep[index] = water === undefined ? -1 : water - ground;
    }
    return { cells: standingCells, surface, deep };
};

/** World height of the water lying on the ground at a world point inside the chunk, where any may (see {@link landWater}). */
export const worldLandWater = (shape: TerrainShape, [x, z]: Vec2): number | undefined => {
    const surface = landWater(shape, [x - shape.origin[0], z - shape.origin[1]]);
    return surface === undefined ? undefined : surface + shape.elevation;
};
