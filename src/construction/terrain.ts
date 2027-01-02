import { conventShingle } from '../design/clifftops';
import {
    alongShore,
    cliffSoil,
    coastLand,
    landBehind,
    outAt,
    readCoast,
    spurSoil,
    waterlineOf,
} from '../design/coastLand';
import { roadSoil } from '../design/coastRoads';
import { desertlandLift } from '../design/desertland';
import { downlandConfig, downlandLift, downlandSoil, inBrook } from '../design/downland';
import { landHeight } from '../design/elevation';
import { bankLift, isBlownBare } from '../design/groundBanks';
import { mireGround, mireWater } from '../design/mire';
import { bedSoil } from '../design/seaFloors';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { closestOnSegment, distanceBetween, pointInPolygon } from '../shared/geometry';
import { clamp, lerp, smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import { swellAt } from '../shared/swell';
import type { CoastGround, CornerAmplitudes, GroundInfo, Soils, StandingWater } from '../types/chunk';
import type { Rect, Vec2 } from '../types/geometry';
import type { Swell } from '../types/world';

/** Ground kept level with the floor plane, but for what already stood beside `rect` when it was levelled. */
export type FlatArea = {
    rect: Rect;
    /** What stood by, on ground that stays as it was `held` metres round it and is level again at `freed`. */
    standing: readonly { at: Vec2; held: number; freed: number }[];
    /** Whether the land comes down to it by a slope that is longer here and shorter there, so its outline never shows. */
    eased?: boolean;
};

/**
 * What shapes one chunk's open ground. The ground is one surface over the world (the land's relief,
 * settling to the floors of built places at their openings, with dunes on top), so neighbouring chunks
 * of it meet wherever they touch; each chunk only flattens pads of its own, well inside its border.
 */
export type TerrainShape = {
    /** Open ground, if the chunk's floor is the land; a level floor otherwise. */
    ground?: GroundInfo;
    /** The grounds of the chunk and round it, in the open air (see `ChunkInfo.soils`). */
    soils?: Soils;
    seed: number;
    /** The chunk's corner in world metres. */
    origin: Vec2;
    /** World height of the chunk's floor plane: local heights are measured from it. */
    elevation: number;
    /** What lifts a level floor from place to place (`ChunkInfo.swell`), for whoever walks on it. */
    swell?: Swell;
    /** Chunk-local areas kept level with the floor plane, such as around pools and ruins. */
    flatAreas: readonly FlatArea[];
    /** Knolls, hollows and banks of the chunk's own on top of the land, or the lie of a cave's rock floor; none when left out. */
    relief?: Relief;
    /** A round of still water of the chunk's own, lying in whatever hollow its relief makes for it. */
    pond?: Pond;
    /** Ground of the chunk's own with the turf off it. */
    bared?: BaredGround;
    /** Water standing in a room with a built floor, and the bed that floor goes down to under it. */
    flood?: Flood;
};

/** Ground of another kind within `outline`, in chunk metres: a face of chalk on a hill. */
export type BaredGround = { soil: MaterialKey; outline: readonly Vec2[] };

/** Still water within `radius` of `center`, in chunk metres, its surface `surface` metres above the floor plane. */
export type Pond = { center: Vec2; radius: number; surface: number };

/**
 * A flooded floor: how far its `bed` lies under the floor plane, and where its water stands, over or under the plane, in metres.
 * A tunnel that dips under its water has a level floor and no bed: the whole room goes down (`design/dips.ts`).
 */
export type Flood = { bed?: Relief; surface: number; water: MaterialKey };

/**
 * How far the ground rises or sinks at each point of a square grid over the chunk, row by row from its corner, in metres:
 * `reliefSteps` cells each way in the open, and twice as many on the floor of a cave. In the open it is 0 along the border,
 * where the ground meets the next chunk's.
 */
export type Relief = readonly number[];

/** Cells of a {@link Relief} along each side of a chunk: as many as the ground is drawn in. */
export const reliefSteps = 32;

/** How wide the cells are that open ground is drawn in, in metres. */
export const groundCellMeters = worldConfig.chunkSize / reliefSteps;

/**
 * The height at `point` of ground drawn in flat triangles between the corners of its cells, given its true `height`: up to
 * several centimetres off that on a sharp rise, which shows under a paw. The cells lie alike in chunk and in world metres.
 */
export const drawnHeight = (height: (point: Vec2) => number, [x, z]: Vec2): number => {
    const [i, j] = [Math.floor(x / groundCellMeters), Math.floor(z / groundCellMeters)];
    const [s, t] = [x / groundCellMeters - i, z / groundCellMeters - j];
    const corner = (across: 0 | 1, along: 0 | 1): number =>
        height([(i + across) * groundCellMeters, (j + along) * groundCellMeters]);
    const [first, last] = [corner(0, 0), corner(1, 1)];
    const [beside, share, rest] = s >= t ? [corner(1, 0), s - t, t] : [corner(0, 1), t - s, s];
    return first * (1 - share - rest) + beside * share + last * rest;
};

/**
 * How far one ground wanders across the border into the next, in metres: broad tongues and islands
 * `wavelength` across, ragged at their edges.
 */
const soilWander = { reach: 5, wavelength: 7.5, ragged: 1.2, raggedWavelength: 1.7 } as const;

/** How far from the chunk's border a pad's level fades out, so the ground still meets its neighbours. */
const borderMeters = 4;
const flattenMeters = 3.5;
/** The same for the rock floor of a cave, which rises and falls far less, for the slope and for its way in from the border. */
const rockSlopeMeters = 0.9;
/** Ground right by an opening stays level with its floor this far before sloping away. */
const apronMeters = 1.4;

/** Rolling dunes in `[0, 1]`: broad swells with sharper wind-cut crests. */
const duneNoise = (x: number, z: number, seed: number): number => {
    const swell = 0.5 + 0.5 * valueNoise(x * 0.045, z * 0.045, seed);
    const crest = 1 - Math.abs(valueNoise(x * 0.085 + swell * 0.9, z * 0.11, seed + 1));
    const ripple = 0.5 + 0.5 * valueNoise(x * 0.35, z * 0.35, seed + 2);
    return Math.min(1, 0.55 * swell + 0.4 * crest ** 3 + 0.05 * ripple);
};

/** How far round a thing the ground it stands on is held, and how far on from there it has come level. */
const standing = { held: 1.2, easing: 1.6 } as const;

/** The shortest and longest the land's slope down to an eased flat area is, as shares of `flattenMeters`. */
const easedSlope: Vec2 = [0.95, 1.6];

/**
 * `rect` levelled among things already standing at `stood`: each keeps the ground under it, so none is left
 * hanging in the air or buried, as far as leaves `rect` itself level.
 */
export const levelledAmong = (rect: Rect, stood: readonly Vec2[], eased = false): FlatArea => ({
    rect,
    ...(eased ? { eased } : {}),
    standing: stood.flatMap((at) => {
        const distance = distanceOutside(rect, at);
        // Ground eased over a longer slope comes level round a thing more slowly too, or it would stand on a knoll.
        const longest = eased ? easedSlope[1] : 1;
        const easing = standing.easing * longest ** 2;
        if (distance <= 0 || distance > flattenMeters * longest + standing.held + easing) return [];

        return [
            {
                at,
                held: Math.min(standing.held, distance * 0.5),
                freed: Math.min(standing.held + easing, distance),
            },
        ];
    }),
});

const distanceOutside = (rect: Rect, [x, z]: Vec2): number =>
    Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1));

export const isFlat = ({ ground, flood, relief }: TerrainShape): boolean => !ground && !flood?.bed && !relief;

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

/** How much of its nudge a point tries in turn, until it falls in a chunk whose ground spreads. */
const nudgesTried = [1, 0.6, 0.3, 0] as const;

/**
 * The ground of whichever of the nine chunks `point` falls in once nudged to `nudgedTo`, or part of the way there where
 * that one's ground is built. The chunk's own where all of them are.
 */
const soilOfNudged = (soils: Soils, [x, z]: Vec2, [toX, toZ]: Vec2): MaterialKey | undefined => {
    for (const nudge of nudgesTried) {
        const [column, row] = chunkOfNudged([x + (toX - x) * nudge, z + (toZ - z) * nudge]);
        const soil = soils[column + row * 3];
        if (soil) return soil;
    }
    return soils[4];
};

/** Metres between the points of the world the way out from the shore is worked out at to tell the bed's soil by. */
const outLattice = 2;
/** How far out the points of a chunk's sea bed lie, as far as they have been worked out. */
type Outs = Map<number, ReturnType<typeof outAt>>;

const outsKnown = new WeakMap<GroundInfo, Outs>();

const outsOf = (ground: GroundInfo): Outs => {
    let outs = outsKnown.get(ground);
    if (!outs) {
        outs = new Map();
        outsKnown.set(ground, outs);
    }
    return outs;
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
    const outs = outsOf(ground);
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

/** The height over the chunk's floor of the land behind the shore at a chunk-local point, before it comes down to the water. */
export const landBehindShore = (
    { seed, origin, elevation, ground }: TerrainShape,
    [x, z]: Vec2,
): number | undefined => {
    if (!ground?.coast) return undefined;

    const point: Vec2 = [x + origin[0], z + origin[1]];
    return landBehind(landHeight(seed, point), readCoast(ground.coast, origin, point)) - elevation;
};

/** What the sea bed, a cliff or the coast road is of at a chunk-local point, nudged to `nudgedTo`; undefined on the beach and inland. */
const soilUnderSea = (shape: TerrainShape, point: Vec2, nudgedTo: Vec2): MaterialKey | undefined => {
    const { ground, origin } = shape;
    if (!ground?.coast) return undefined;

    const [column, row] = chunkOfNudged(nudgedTo);
    const [x, z] = [point[0] + origin[0], point[1] + origin[1]];
    const style = ground.coast.shores[column + row * 4];
    const along = alongShore([x, z], ground.coast.outward);
    const at = { x, z, along, ...outBy(shape, ground, ground.coast, point) };
    const spur = spurSoil(style, ground.coast, [x, z], at.out);
    if (spur) return spur;
    if (at.out >= 0) return bedSoil(style, at, ground.coast.formed === true);
    const { end } = ground.coast;
    if (end === 'beach') return roadSoil(style, at);
    // Behind the convent's cliff whatever lies there keeps its own ground, right up to the convent's.
    const own = shape.soils?.[column + row * 3];
    if (end === 'hanging' && at.out < -waterlineOf(0, 0, end) && own && own !== conventShingle) return undefined;

    return cliffSoil(style, { out: at.out, along, end });
};

/**
 * What the open ground is at a chunk-local point: the ground of whichever chunk a point nudged by a slow
 * noise falls in, so sand and leaf litter run into one another in tongues and islands, not along the
 * chunk border. None on a built floor. Under the sea it is what the bed off that chunk's shore is of there. Every chunk works it out
 * alike, so the line wanders on unbroken across the seam.
 */
export const soilAt = (shape: TerrainShape, point: Vec2): MaterialKey | undefined => {
    const { ground, soils, origin } = shape;
    if (!soils) return undefined;

    const { bared } = shape;
    if (bared && pointInPolygon(point, bared.outline)) return bared.soil;

    const world: Vec2 = [point[0] + origin[0], point[1] + origin[1]];
    const laid = ground && woldAt(origin, ground, world) > 0.55 && downlandSoil(shape.seed, world);
    if (laid) return laid;

    const to = nudged(shape, point);
    const soil = soilUnderSea(shape, point, to) ?? soilOfNudged(soils, point, to);
    return soil === 'slagGround' && isBlownBare(shape.seed, ground?.banks ?? [], world) ? 'clinker' : soil;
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
    const near = ground.anchors.flatMap(({ from, to, height }) => {
        const nearest = closestOnSegment(point, from, to);
        const distance = distanceBetween(nearest, point);
        if (distance >= 15) return [];

        const gap = Math.abs(height - landUnder(seed, origin, ground, nearest));
        const reach = clamp(5 + gap * 1.6, 5, 15);
        return distance < reach ? [{ height, distance, weight: 1 - smoothstep(apronMeters, reach, distance) }] : [];
    });
    if (!near.length) return { height: natural, free: 1 };

    let [held, weights, pull] = [0, 0, 0];
    for (const floor of near) {
        // Between two floors the nearer has more say, and on its own threshold all of it, so that no door opens on a bank.
        const say = near.reduce((left, other) => {
            const apart = floor.distance ** 2 + other.distance ** 2;
            return other === floor || apart < 1e-6 ? left : left * (1 - (other.weight * floor.distance ** 2) / apart);
        }, floor.weight);
        held += floor.weight;
        weights += say;
        pull += say * (floor.height - natural);
    }
    const share = Math.min(1, held);
    return { height: natural + (weights > 0 ? (pull / weights) * share : 0), free: 1 - share };
};

/**
 * The world height of the open ground at a world point: the land, bent towards the floors it meets
 * (the further the floor is from the land, the longer the slope to it), with dunes, the great dunes of the desert, or
 * the waves and brooks of the downs, on top where nothing holds them down, and the banks of slag and mud over all of it.
 * Every chunk works it out alike, from the anchors around it.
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
    const lain = mire > 0 ? mireGround(seed, point, rolling, mire) : rolling;
    return lain + bankLift(seed, ground.banks, point);
};

/** Whether a chunk's ground is swamp anywhere, so that water may stand on it. */
export const isMire = ({ ground }: TerrainShape): boolean => !!ground?.mire.some((share) => share > 0);

/**
 * The height of the water that may lie on the ground at a chunk-local point, from the chunk's floor plane: its pond's, a
 * swamp's or a brook's. None away from all of them; where the ground stands higher, it is dry.
 */
export const landWater = (
    { seed, ground, origin, elevation, pond, flood }: TerrainShape,
    [x, z]: Vec2,
): number | undefined => {
    if (!ground) return flood?.surface;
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
    const row = Math.round(Math.sqrt(relief.length));
    const steps = row - 1;
    const scale = steps / worldConfig.chunkSize;
    const [u, v] = [clamp(x * scale, 0, steps), clamp(z * scale, 0, steps)];
    const [i, j] = [Math.min(steps - 1, Math.floor(u)), Math.min(steps - 1, Math.floor(v))];
    const [s, t] = [u - i, v - j];
    const at = j * row + i;
    return (
        (relief[at] * (1 - s) + relief[at + 1] * s) * (1 - t) +
        (relief[at + row] * (1 - s) + relief[at + row + 1] * s) * t
    );
};

/**
 * Ground height at a chunk-local point, from the chunk's floor plane: above or below it as the land
 * rolls, and level with it over the chunk's pads. 0 everywhere on a built floor, but for one that is flooded and the
 * rock floor of a cave.
 */
export const groundHeight = (shape: TerrainShape, point: Vec2): number => {
    const { ground, origin, flood, relief } = shape;
    if (!ground) {
        const bed = flood?.bed ? reliefAt(flood.bed, point) : 0;
        return relief ? bed + reliefAt(relief, point) * (1 - levelledAt(shape, point)) : bed;
    }

    const [x, z] = point;
    const land = worldGround(shape.seed, origin, ground, [x + origin[0], z + origin[1]]) - shape.elevation;
    const height = relief ? land + reliefAt(relief, point) : land;
    return height * (1 - levelledAt(shape, point));
};

/** How far a chunk's flat areas bring a chunk-local point level with the floor plane, from 0 to 1. */
const levelledAt = (shape: TerrainShape, point: Vec2): number => {
    if (!shape.flatAreas.length) return 0;

    const [x, z] = point;
    const size = worldConfig.chunkSize;
    const flattened = shape.flatAreas.reduce((factor, area) => {
        const level = 1 - smoothstep(0, slopeMeters(shape, area, point), distanceOutside(area.rect, point));
        if (level <= 0) return factor;

        const free = area.standing.reduce(
            (least, { at, held, freed }) => Math.min(least, smoothstep(held, freed, Math.hypot(x - at[0], z - at[1]))),
            1,
        );
        return factor * (1 - level * free);
    }, 1);
    const border = Math.min(x, z, size - x, size - z);
    return (1 - flattened) * smoothstep(0, shape.ground ? borderMeters : rockSlopeMeters, border);
};

/**
 * Over how many metres the ground comes level at `point`, beside a flat area: on a cave's rock, `rockSlopeMeters`. The land
 * takes about `flattenMeters` where its slope is even all round, and by a slow noise over it from that to half as long again
 * where it is `eased` (`easedSlope`).
 */
const slopeMeters = ({ ground, seed, origin }: TerrainShape, { eased }: FlatArea, [x, z]: Vec2): number =>
    !ground
        ? rockSlopeMeters
        : eased
          ? flattenMeters *
            lerp(...easedSlope, valueNoise((x + origin[0]) / 4.3, (z + origin[1]) / 4.3, hash(seed, 'eased')))
          : flattenMeters;

/** World height of the ground at a world point inside the chunk: the chunk's floor plane on a built floor. */
export const worldGroundHeight = (shape: TerrainShape, [x, z]: Vec2): number => {
    const point: Vec2 = [x - shape.origin[0], z - shape.origin[1]];
    return groundHeight(shape, point) + shape.elevation + swellAt(shape.swell, point);
};

/** Cells of a chunk's {@link StandingWater} along each side: as many as its ground is drawn in. */
const standingCells = 32;

/** The water standing on a swampy chunk's ground or over a drowned floor, worked out once for whatever asks of every point of it. */
export const standingWaterOf = (shape: TerrainShape): StandingWater | undefined => {
    const { flood, elevation } = shape;
    if (flood && !flood.bed && flood.surface > 0)
        return {
            cells: 1,
            surface: new Float32Array(4).fill(elevation + flood.surface),
            deep: new Float32Array(4).fill(flood.surface),
        };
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
