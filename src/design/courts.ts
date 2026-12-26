import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { districtOf } from '../world/zoneMap';
import { type JourneyEdition, journeyEditionOf } from './journey';
import { blockAt, heldIn, precinctsHolding } from './precincts';

/** The court a chunk lies in: its first chunk, and the building round it. Undefined where no plan put one there. */
const courtAt = (seed: number, chunk: ChunkCoordinates): { first: ChunkCoordinates; host: ZoneId } | undefined => {
    for (const precincts of precinctsHolding('courtyard', journeyEditionOf(seed))) {
        const first = blockAt(seed, chunk, precincts);
        if (!first) continue;

        const { zone: host } = districtOf(seed, first);
        if (heldIn(seed, first, host, precincts) === 'courtyard') return { first, host };
    }
    return undefined;
};

/**
 * `odds` for a new chunk of a court: one kind of court for all of its rooms, among those that belong in the building round
 * it, as `buildingsOf` names them for worlds planned by an edition.
 */
export const courtOdds = <Id extends string>(
    seed: number,
    chunk: ChunkCoordinates,
    odds: Partial<Record<Id, number>>,
    buildingsOf: (id: Id, edition: JourneyEdition) => readonly ZoneId[] | undefined,
): Partial<Record<Id, number>> => {
    const court = courtAt(seed, chunk);
    if (!court) return odds;

    const suited = Object.fromEntries(
        typedEntries(odds).filter(([id]) => buildingsOf(id, journeyEditionOf(seed))?.includes(court.host)),
    ) as Partial<Record<Id, number>>;
    if (!typedEntries(suited).length) return odds;

    const { x, z } = court.first;
    const kind = new SeededRandom(hash(seed, 'court kind', x, z)).weighted(suited);
    return { [kind]: 1 } as Partial<Record<Id, number>>;
};
