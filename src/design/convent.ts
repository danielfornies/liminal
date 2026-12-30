import { typedEntries } from '../shared/objects';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { districtOf } from '../world/zoneMap';
import type { ArchetypeId } from './archetypes';
import { cliffZone } from './cliffs';
import { journeyEditionOf } from './journey';
import { blockAt, heldIn, precincts } from './precincts';

type RoomOdds = Partial<Record<ArchetypeId, number>>;

/**
 * What is kept in the convent on the cliff: the parts of its house that stand in blocks among its terraces
 * (`precincts.convent`), and how many times as likely each room is there as in the hotels, baths and churches elsewhere.
 * A room left out keeps `others` of its odds.
 */
const kept: Partial<Record<ZoneId, { others: number; rooms: RoomOdds }>> = {
    hotel: {
        others: 0.12,
        rooms: { conventHall: 11, friarsCorridor: 14, conservatory: 1, breakfastRoom: 1, grandSuite: 0.8 },
    },
    spa: { others: 0.15, rooms: { undercroftBaths: 12, hammam: 1.5, coldPlunge: 0.6 } },
    cathedral: { others: 0, rooms: { friarsChapel: 1 } },
};

/** Whether a chunk of `zone` is part of the convent's own house, with its terraces all round it. */
export const isInConvent = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): boolean => {
    const { convent } = precincts;
    if (!kept[zone] || !convent.laidBy(journeyEditionOf(seed))) return false;

    const block = blockAt(seed, coordinates, convent);
    return (
        !!block &&
        districtOf(seed, coordinates).zone === cliffZone &&
        heldIn(seed, block, districtOf(seed, block).zone, convent) === zone
    );
};

/** `odds` of the rooms of a chunk of `zone` in the convent's house, or undefined anywhere else, or where no room of it can stand. */
export const conventOdds = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    odds: RoomOdds,
): RoomOdds | undefined => {
    const own = kept[zone];
    if (!own || !isInConvent(seed, coordinates, zone)) return undefined;

    const leaned = typedEntries(odds).map(([id, weight = 0]) => [id, weight * (own.rooms[id] ?? own.others)] as const);
    return leaned.some(([, weight]) => weight > 0) ? Object.fromEntries(leaned) : undefined;
};
