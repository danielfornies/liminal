import { smoothstep } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit } from '../shared/random';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { type ArchetypeId, archetypes } from './archetypes';
import type { Archetype } from './archetypes/archetype';
import { chunkStrangeness } from './strangeness';
import type { EdgeOdds } from './worldConfig';

/**
 * Where a chunk of a gridded zone lies on its street grid: on a stretch of street between two crossings,
 * on a crossing, or in a square.
 */
export type StreetPlace = NonNullable<Archetype['streetPlace']>;

/**
 * Streets laid out as a city lays them. Each world draws one grid of blocks: streets run one way, the
 * fronts of buildings either side; a cross street cuts through every few chunks; now and then a block two
 * streets deep is opened into a square. Where the world frays the grid gives way, edge by edge and room by
 * room, to the zone's own odds and to the rooms that belong nowhere on it.
 */
export const streetGridConfig = {
    /** The zones laid out on the grid. */
    zones: ['street'] as readonly ZoneId[],
    /** Chunks from one cross street to the next, counting the crossing: each world takes one of these. */
    periods: [3, 4],
    /** The share of blocks, two streets deep, opened into a square. */
    squareShare: 0.14,
    /** Between two streets side by side: the backs of their blocks, now and then a passage through. */
    blockOdds: { wall: 0.86, door: 0.14 } satisfies EdgeOdds,
    /** Strangeness at which the grid begins to give way, and by which it has gone. */
    fraying: [0.4, 0.8],
    /** Where the grid has gone, how likely the rooms built for it still are, beside the rest of the zone's. */
    plausibleShare: 0.5,
    /** And how much likelier the rooms that belong nowhere on it are. */
    frayedFavour: 3,
};

type Grid = { axis: Axis; period: number; offset: number; rowOffset: number };

const modulo = (value: number, divisor: number): number => ((value % divisor) + divisor) % divisor;

const gridOf = (seed: number): Grid => {
    const { periods } = streetGridConfig;
    const period = periods[hash(seed, 'streetPeriod') % periods.length];
    return {
        axis: hashUnit(seed, 'streetAxis') < 0.5 ? 'x' : 'z',
        period,
        offset: hash(seed, 'streetOffset') % period,
        rowOffset: hash(seed, 'streetRows') % 2,
    };
};

/** A chunk's place along the streets, and across them. */
const gridPosition = (grid: Grid, { x, z }: ChunkCoordinates): { along: number; across: number } =>
    grid.axis === 'x' ? { along: x, across: z } : { along: z, across: x };

const onCrossing = (grid: Grid, chunk: ChunkCoordinates): boolean =>
    modulo(gridPosition(grid, chunk).along - grid.offset, grid.period) === 0;

/** The square a chunk lies in, named by its block and pair of streets, or none. */
const squareOf = (seed: number, grid: Grid, chunk: ChunkCoordinates): string | undefined => {
    if (onCrossing(grid, chunk)) return undefined;
    const { along, across } = gridPosition(grid, chunk);
    const block = Math.floor((along - grid.offset) / grid.period);
    const pair = Math.floor((across - grid.rowOffset) / 2);
    return hashUnit(seed, 'streetSquare', block, pair) < streetGridConfig.squareShare ? `${block}:${pair}` : undefined;
};

/** How far the grid has given way at a chunk: 0 where it holds, 1 where it has gone. */
const frayingAt = (seed: number, chunk: ChunkCoordinates): number =>
    smoothstep(streetGridConfig.fraying[0], streetGridConfig.fraying[1], chunkStrangeness(seed, chunk));

export const isGridded = (zone: ZoneId): boolean => streetGridConfig.zones.includes(zone);

export const streetPlaceAt = (seed: number, chunk: ChunkCoordinates): StreetPlace => {
    const grid = gridOf(seed);
    if (onCrossing(grid, chunk)) return 'crossing';
    return squareOf(seed, grid, chunk) ? 'square' : 'way';
};

/**
 * What the grid makes of the edge between two neighbouring chunks of `zone`: the street running on (along
 * it, or across a crossing or a square), or the backs of two blocks between streets side by side.
 * Undefined off the grid, and where the grid has frayed away at this edge.
 */
const gridEdge = (
    seed: number,
    zone: ZoneId,
    [first, second]: [ChunkCoordinates, ChunkCoordinates],
): 'street' | 'block' | undefined => {
    if (!isGridded(zone)) return undefined;
    // Either way round, the same edge rolls the same.
    const [a, b] = first.x + first.z <= second.x + second.z ? [first, second] : [second, first];
    const fraying = Math.max(frayingAt(seed, a), frayingAt(seed, b));
    if (hashUnit(seed, a.x, a.z, b.x, b.z, 'streetFray') < fraying) return undefined;

    const grid = gridOf(seed);
    if (gridPosition(grid, a).along !== gridPosition(grid, b).along || onCrossing(grid, a)) return 'street';
    const square = squareOf(seed, grid, a);
    return square && square === squareOf(seed, grid, b) ? 'street' : 'block';
};

/** The odds of an edge between two chunks of `zone` as its street grid lays it, or undefined where it does not. */
export const streetEdgeOdds = (
    seed: number,
    zone: ZoneId,
    chunks: [ChunkCoordinates, ChunkCoordinates],
): EdgeOdds | undefined => {
    const kind = gridEdge(seed, zone, chunks);
    return kind && (kind === 'street' ? { open: 1 } : streetGridConfig.blockOdds);
};

/**
 * Whether two neighbouring chunks of one gridded zone back onto each other across a block. A street need
 * not climb to the next one over: the block between them stays a wall, however the two of them lie.
 */
export const backOntoBlock = (
    seed: number,
    [zoneA, zoneB]: [ZoneId, ZoneId],
    chunks: [ChunkCoordinates, ChunkCoordinates],
): boolean => zoneA === zoneB && gridEdge(seed, zoneA, chunks) === 'block';

/**
 * `odds` for a new chunk of a gridded `zone`, leaning to the rooms built for its place on the grid. As the
 * grid frays they give way to every room of the zone, the ones that belong nowhere on it most of all.
 */
export const streetOdds = (
    seed: number,
    chunk: ChunkCoordinates,
    zone: ZoneId,
    odds: Partial<Record<ArchetypeId, number>>,
): Partial<Record<ArchetypeId, number>> => {
    if (!isGridded(zone)) return odds;
    const { plausibleShare, frayedFavour } = streetGridConfig;
    const fraying = frayingAt(seed, chunk);
    const place = streetPlaceAt(seed, chunk);
    const shaped = Object.fromEntries(
        typedEntries(odds).map(([id, weight = 0]) => {
            const own = archetypes[id].streetPlace;
            const lean = own ? (own === place ? 1 - fraying : 0) + fraying * plausibleShare : fraying * frayedFavour;
            return [id, weight * lean];
        }),
    );
    return Object.values(shaped).some((weight) => weight > 0) ? shaped : odds;
};
