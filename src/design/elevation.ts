import { smoothstep } from '../shared/math';
import { hash, hashUnit, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { districtOf, voronoiCell } from '../world/zoneMap';
import type { FamilyId } from './worldConfig';
import { worldConfig } from './worldConfig';
import { zones } from './zones';

/**
 * How a zone's floors sink or rise across its districts: `perChunk` metres for every chunk walked in from
 * the district's border (negative sinks), never past `limit`, and the odds `jitter` that a wing of it
 * stands a storey above or below where it would.
 */
export type LevelProfile = { perChunk: number; limit: number; jitter: number };

/**
 * The world is not one floor. The land rolls in long slopes, hills and winding valleys, and open ground
 * follows it. Built places stand on whole storeys: each wing of a few chunks takes one level, following
 * the land as its family does, sinking or rising the deeper it lies inside a district of a theme that
 * goes down or up, and now and then a storey off from its neighbours. Where two levels meet, the lower
 * side's room climbs to the higher (a stair hall, a tiered bath, terraces), or a wall stands between them.
 * Lengths are in metres; wing sizes in chunks.
 */
export const elevationConfig = {
    /** Built floors step by whole storeys. */
    storey: 4.5,
    /** A wing of floors at one level, as a Voronoi cell this many chunks across. */
    wingCellSize: 4.5,
    land: {
        /** A slope running for kilometres. */
        tilt: { amplitude: 26, wavelength: 760 },
        hills: { amplitude: 9, wavelength: 190 },
        /** Winding valleys: how deep, how far apart, and how sharp their floors are. */
        valleys: { depth: 11, wavelength: 300, sharpness: 3 },
        detail: { amplitude: 1.3, wavelength: 46 },
    },
    /** How closely the built places of each family follow the land beneath them, from 0 to 1. */
    follow: {
        baths: 0.3,
        work: 0.3,
        grand: 0.3,
        raw: 0.4,
        city: 0.85,
        land: 1,
        megastructure: 0.2,
        retail: 0.4,
        fairground: 1,
    } satisfies Record<FamilyId, number>,
    profiles: {
        spa: { perChunk: 0, limit: 0, jitter: 0.6 },
        service: { perChunk: -0.8, limit: -9, jitter: 0.2 },
        nightPools: { perChunk: -3, limit: -22.5, jitter: 0.3 },
        sauna: { perChunk: 0, limit: 0, jitter: 0.3 },
        office: { perChunk: 2.2, limit: 18, jitter: 0.35 },
        hotel: { perChunk: 1.8, limit: 13.5, jitter: 0.3 },
        palace: { perChunk: 1, limit: 9, jitter: 0.25 },
        brutalist: { perChunk: -4.5, limit: -36, jitter: 0.35 },
        parking: { perChunk: -2.6, limit: -18, jitter: 0.3 },
        arcade: { perChunk: 0, limit: 0, jitter: 0.5 },
        street: { perChunk: 0, limit: 0, jitter: 0.15 },
        alley: { perChunk: -0.5, limit: -4.5, jitter: 0.25 },
        field: { perChunk: 0, limit: 0, jitter: 0 },
        desert: { perChunk: 0, limit: 0, jitter: 0 },
        poolrooms: { perChunk: -2.5, limit: -22.5, jitter: 0.35 },
        /** The megastructure has no top: it climbs storey over storey, and its wings stagger wildly. */
        megastructure: { perChunk: 4.5, limit: 36, jitter: 0.6 },
        furnitureStore: { perChunk: 0, limit: 0, jitter: 0.2 },
        forest: { perChunk: 0, limit: 0, jitter: 0 },
        fair: { perChunk: 0, limit: 0, jitter: 0 },
        bedroom: { perChunk: 0, limit: 0, jitter: 0 },
        realBedroom: { perChunk: 0, limit: 0, jitter: 0 },
    } satisfies Record<ZoneId, LevelProfile>,
    /** The most one room climbs between its floor and an opening: four storeys. */
    maximumRise: 18,
    /** Odds that a chunk below a neighbouring level becomes the room that climbs to it. */
    connectorChance: 0.55,
    /** A built floor within this of open ground beside it meets it, the ground sloping to its openings. */
    groundReach: 6,
    /** Chunks this close to the origin hall, in chunks, stand at its level. */
    originRadius: 1,
} as const;

/** Whether a zone's floor is the land itself, rolling with it, instead of a built floor at one level. */
export const isLand = (zone: ZoneId): boolean => zones[zone].terrain !== undefined;

const fractal = (x: number, z: number, wavelength: number, seed: number) =>
    valueNoise(x / wavelength, z / wavelength, seed);

/** The land's relief at a world point, before the origin is levelled to 0. */
const relief = (seed: number, x: number, z: number): number => {
    const { tilt, hills, valleys, detail } = elevationConfig.land;
    // A slow warp bends the valleys so they wind instead of running along the noise grid.
    const bend = fractal(x, z, valleys.wavelength * 0.8, hash(seed, 'land', 'bend')) * 0.35;
    const valley = Math.abs(fractal(x, z, valleys.wavelength, hash(seed, 'land', 'valley')) + bend * 0.5);
    return (
        tilt.amplitude * fractal(x, z, tilt.wavelength, hash(seed, 'land', 'tilt')) +
        hills.amplitude * fractal(x, z, hills.wavelength, hash(seed, 'land', 'hills')) -
        valleys.depth * (1 - smoothstep(0, 0.55, valley)) ** valleys.sharpness +
        detail.amplitude * fractal(x, z, detail.wavelength, hash(seed, 'land', 'detail'))
    );
};

const originReliefs = new Map<number, number>();

/** The height of the land at a world point in metres, 0 at the middle of the origin hall. */
export const landHeight = (seed: number, [x, z]: Vec2): number => {
    let origin = originReliefs.get(seed);
    if (origin === undefined) {
        const middle = worldConfig.chunkSize / 2;
        origin = relief(seed, middle, middle);
        originReliefs.set(seed, origin);
    }
    return relief(seed, x, z) - origin;
};

const chunkCenter = ({ x, z }: ChunkCoordinates): Vec2 => [
    (x + 0.5) * worldConfig.chunkSize,
    (z + 0.5) * worldConfig.chunkSize,
];

/** Wing levels already worked out, by seed and wing; the rules are pure, so they never go stale. */
const wingLevels = new Map<string, number>();

/** The level of a wing of built floors, whose point lies at `point` in chunk units. */
const wingLevel = (seed: number, cell: { x: number; z: number }, point: { x: number; z: number }): number => {
    const key = `${seed},${cell.x},${cell.z}`;
    const known = wingLevels.get(key);
    if (known !== undefined) return known;

    const { storey, follow, profiles } = elevationConfig;
    const at = { x: Math.floor(point.x), z: Math.floor(point.z) };
    const district = districtOf(seed, at);
    const profile: LevelProfile = profiles[district.zone];
    const sunk = profile.perChunk * district.depth;
    const shift = profile.limit < 0 ? Math.max(profile.limit, sunk) : Math.min(profile.limit, sunk);
    const roll = hashUnit(seed, 'wing', cell.x, cell.z);
    const jitter = roll < profile.jitter / 2 ? -storey : roll > 1 - profile.jitter / 2 ? storey : 0;
    const land = follow[district.family] * landHeight(seed, chunkCenter(at));
    const level = Math.round((land + shift + jitter) / storey) * storey;
    if (wingLevels.size > 50_000) wingLevels.clear();
    wingLevels.set(key, level);
    return level;
};

/**
 * The world height of a chunk's floor plane by the rules alone. Open land stands at the height of the
 * land at its middle, its ground rolling above and below; built places take the level of their wing.
 */
export const proceduralElevation = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): number => {
    const { originRadius, wingCellSize } = elevationConfig;
    if (Math.max(Math.abs(coordinates.x), Math.abs(coordinates.z)) <= originRadius) return 0;
    if (isLand(zone)) return Math.round(landHeight(seed, chunkCenter(coordinates)) * 100) / 100;

    const wings = hash(seed, 'wings');
    const { cell, point } = voronoiCell(coordinates.x + 0.5, coordinates.z + 0.5, wingCellSize, wings);
    const home = voronoiCell(0.5, 0.5, wingCellSize, wings).cell;
    return cell.x === home.x && cell.z === home.z ? 0 : wingLevel(seed, cell, point);
};
