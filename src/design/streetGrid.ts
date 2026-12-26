import { smoothstep } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { type ArchetypeId, archetypes } from './archetypes';
import type { Archetype } from './archetypes/archetype';
import { cityGridOf, gridPosition, lotAt, onCrossing, squareOf } from './cityGrid';
import { journeyEditionOf, laysOutposts } from './journey';
import { chunkStrangeness } from './strangeness';
import type { EdgeOdds } from './worldConfig';

/**
 * Where a chunk of a gridded zone lies on its street grid: on a stretch of street between two crossings,
 * on a crossing, in a square, or in a lot nobody has built on.
 */
export type StreetPlace = NonNullable<Archetype['streetPlace']>;

/**
 * Streets laid out as a city lays them, on one grid of blocks to a world (`cityGrid.ts`). Where the world frays the grid gives way, edge by edge and room by
 * room, to the zone's own odds and to the rooms that belong nowhere on it.
 */
export const streetGridConfig = {
    /** The zones laid out on the grid. */
    zones: ['street'] as readonly ZoneId[],
    /** Between two streets side by side: the backs of their blocks, now and then a passage through. */
    blockOdds: { wall: 0.86, door: 0.14 } satisfies EdgeOdds,
    /** Between a street and an empty lot beside it: the side of the next house, or the lot lying open to the pavement. */
    lotOdds: { wall: 0.6, open: 0.4 } satisfies EdgeOdds,
    /** Strangeness at which the grid begins to give way, and by which it has gone. */
    fraying: [0.4, 0.8],
    /** Where the grid has gone, how likely the rooms built for it still are, beside the rest of the zone's. */
    plausibleShare: 0.5,
    /** And how much likelier the rooms that belong nowhere on it are. */
    frayedFavour: 3,
};

/** How far the grid has given way at a chunk: 0 where it holds, 1 where it has gone. */
const frayingAt = (seed: number, chunk: ChunkCoordinates): number =>
    smoothstep(streetGridConfig.fraying[0], streetGridConfig.fraying[1], chunkStrangeness(seed, chunk));

export const isGridded = (zone: ZoneId): boolean => streetGridConfig.zones.includes(zone);

/** Whether a chunk lies in an empty lot, in worlds that have them. */
const isLot = (seed: number, chunk: ChunkCoordinates): boolean =>
    laysOutposts(journeyEditionOf(seed)) && !!lotAt(seed, chunk);

export const streetPlaceAt = (seed: number, chunk: ChunkCoordinates): StreetPlace => {
    const grid = cityGridOf(seed);
    if (onCrossing(grid, chunk)) return 'crossing';
    if (squareOf(seed, grid, chunk)) return 'square';
    return isLot(seed, chunk) ? 'lot' : 'way';
};

/**
 * What the grid makes of the edge between two neighbouring chunks of `zone`: the street running on (along
 * it, or across a crossing or a square), the backs of two blocks between streets side by side, or the side of a lot.
 * Undefined off the grid, and where the grid has frayed away at this edge.
 */
const gridEdge = (
    seed: number,
    zone: ZoneId,
    [first, second]: [ChunkCoordinates, ChunkCoordinates],
): 'street' | 'block' | 'lot' | undefined => {
    if (!isGridded(zone)) return undefined;
    // Either way round, the same edge rolls the same.
    const [a, b] = first.x + first.z <= second.x + second.z ? [first, second] : [second, first];
    const fraying = Math.max(frayingAt(seed, a), frayingAt(seed, b));
    if (hashUnit(seed, a.x, a.z, b.x, b.z, 'streetFray') < fraying) return undefined;

    const grid = cityGridOf(seed);
    if (gridPosition(grid, a).along !== gridPosition(grid, b).along || onCrossing(grid, a)) return 'street';
    const square = squareOf(seed, grid, a);
    if (square && square === squareOf(seed, grid, b)) return 'street';
    return isLot(seed, a) !== isLot(seed, b) ? 'lot' : 'block';
};

/** The odds of an edge between two chunks of `zone` as its street grid lays it, or undefined where it does not. */
export const streetEdgeOdds = (
    seed: number,
    zone: ZoneId,
    chunks: [ChunkCoordinates, ChunkCoordinates],
): EdgeOdds | undefined => {
    const kind = gridEdge(seed, zone, chunks);
    if (!kind) return undefined;
    if (kind === 'street') return { open: 1 };
    return kind === 'lot' ? streetGridConfig.lotOdds : streetGridConfig.blockOdds;
};

/**
 * Whether two neighbouring chunks of one gridded zone back onto each other across a block. A street need
 * not climb to the next one over: the block between them stays a wall, however the two of them lie.
 */
export const backOntoBlock = (
    seed: number,
    [zoneA, zoneB]: [ZoneId, ZoneId],
    chunks: [ChunkCoordinates, ChunkCoordinates],
): boolean => zoneA === zoneB && ['block', 'lot'].includes(gridEdge(seed, zoneA, chunks) ?? '');

/** One kind of lot to all the rooms of it. */
const lotOdds = (
    seed: number,
    chunk: ChunkCoordinates,
    odds: Partial<Record<ArchetypeId, number>>,
): Partial<Record<ArchetypeId, number>> => {
    const lots = Object.fromEntries(typedEntries(odds).filter(([id]) => archetypes[id].streetPlace === 'lot'));
    const first = lotAt(seed, chunk);
    if (!first || !typedEntries(lots).length) return odds;

    return { [new SeededRandom(hash(seed, 'lot kind', first.x, first.z)).weighted(lots)]: 1 };
};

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
    if (place === 'lot') return lotOdds(seed, chunk, odds);

    const shaped = Object.fromEntries(
        typedEntries(odds).map(([id, weight = 0]) => {
            const own = archetypes[id].streetPlace;
            const lean = own ? (own === place ? 1 - fraying : 0) + fraying * plausibleShare : fraying * frayedFavour;
            return [id, weight * lean];
        }),
    );
    return Object.values(shaped).some((weight) => weight > 0) ? shaped : odds;
};
