import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { type JourneyEdition, laysFactories, laysFairHalls } from './journey';

/**
 * Places that stand in blocks within another place, so that a walk goes in under a roof and out again several times.
 * A district is cut into precincts, and most hold one block of two rooms or four, with a row and a column of the
 * place round it always left between that block and the next.
 */
export type Precincts = {
    /** What a block may hold in each place, and the odds of each. */
    blocks: Partial<Record<ZoneId, Partial<Record<ZoneId, number>>>>;
    /** Chunks along a precinct, and the share of precincts that hold a block. */
    precinct: number;
    share: number;
    /** The odds of each shape of block. */
    shapes: { square: number; wide: number; deep: number };
    /** The names its random streams go by. */
    streams: { row: string; block: string; shape: string; kind: string };
    /** Whether worlds planned by an edition have them. */
    laidBy: (edition: JourneyEdition) => boolean;
};

export const precincts = {
    /** The halls standing in the fairs: off the midway under a roof, and out on the far side. */
    fairs: {
        blocks: {
            ghostPark: { winterGarden: 1 },
            fair: { fairHall: 1 },
            nightFair: { fairHall: 1 },
        },
        precinct: 3,
        share: 0.65,
        shapes: { square: 1, wide: 2, deep: 2 },
        streams: { row: 'fairRow', block: 'fairHall', shape: 'fairShape', kind: 'fairKind' },
        laidBy: laysFairHalls,
    },
    /** Glasshouses standing in the Japanese gardens, a way in on every side. */
    gardens: {
        blocks: { japaneseGarden: { winterGarden: 1 } },
        precinct: 3,
        share: 0.5,
        shapes: { square: 1, wide: 1, deep: 1 },
        streams: { row: 'gardenRow', block: 'gardenHouse', shape: 'gardenShape', kind: 'gardenKind' },
        laidBy: () => true,
    },
    /** Factories standing in the burning yards, and yards open to the smoke in the middle of the works. */
    factories: {
        blocks: { gasworks: { works: 1 }, works: { gasworks: 1 } },
        precinct: 3,
        share: 0.92,
        shapes: { square: 3, wide: 1, deep: 1 },
        streams: { row: 'plantRow', block: 'plantBlock', shape: 'plantShape', kind: 'plantKind' },
        laidBy: laysFactories,
    },
} as const satisfies Record<string, Precincts>;

/** The precincts places of `zone` are cut into, in worlds planned by `edition`, if any. */
export const precinctsOf = (zone: ZoneId, edition: JourneyEdition): Precincts | undefined =>
    Object.values<Precincts>(precincts).find(({ blocks, laidBy }) => blocks[zone] && laidBy(edition));

/** The precincts a block of `zone` may stand in, in worlds planned by `edition`, if any. */
export const precinctsHolding = (zone: ZoneId, edition: JourneyEdition): Precincts | undefined =>
    Object.values<Precincts>(precincts).find(
        ({ blocks, laidBy }) => laidBy(edition) && Object.values(blocks).some((odds) => odds[zone]),
    );

/** The block a chunk lies in: the first chunk of it, or undefined where its precinct leaves the chunk open. */
export const blockAt = (
    seed: number,
    { x, z }: ChunkCoordinates,
    { precinct, share, shapes, streams }: Precincts,
): ChunkCoordinates | undefined => {
    const row = Math.floor(z / precinct);
    // Each row of precincts is slid along by its own amount, so the blocks never line up in a grid.
    const shift = hash(seed, streams.row, row) % precinct;
    const column = Math.floor((x + shift) / precinct);
    if (hashUnit(seed, streams.block, column, row) >= share) return undefined;

    const random = new SeededRandom(hash(seed, streams.shape, column, row));
    const shape = random.weighted(shapes);
    const narrow = random.integer(0, 1);
    const [localX, localZ] = [x + shift - column * precinct, z - row * precinct];
    const across = shape === 'deep' ? localX === narrow : localX < 2;
    const along = shape === 'wide' ? localZ === narrow : localZ < 2;
    return across && along ? { x: column * precinct - shift, z: row * precinct } : undefined;
};

/** What the block beginning at `block` holds, in a district of `zone`, or undefined in any other. */
export const heldIn = (
    seed: number,
    block: ChunkCoordinates,
    zone: ZoneId,
    { blocks, streams }: Precincts,
): ZoneId | undefined => {
    const odds = blocks[zone];
    return odds && new SeededRandom(hash(seed, streams.kind, block.x, block.z)).weighted(odds);
};
