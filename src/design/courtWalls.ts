import type { ChunkInfo } from '../types/chunk';
import type { ArchetypeId } from './archetypes';

/**
 * How high the walls round a court stand, in metres, by the kind of building it lies in the middle of; the rest stand as high
 * as their zone's. A chunk far off is drawn with the same ones as when it is built, or its walls would jump as they come near.
 */
const courtWalls: Partial<Record<ArchetypeId, number>> = {
    openDeck: 16.1,
    clubYard: 12,
    gardenDepartment: 9,
    stormChannel: 12,
    paperDrift: 14.4,
    lakeCourt: 14.6,
    skyCourt: 13.2,
    cloisterGarth: 15.5,
    poolCourt: 10.4,
    parterre: 10.8,
    courtPiece: 7.6,
    deskCourt: 14.4,
    springCourt: 9.6,
};

/** How high a room stands over its floor before it is built: its zone's ceiling, or under the sky the fronts round it. */
export const standingHeight = ({ record, zone }: Pick<ChunkInfo, 'record' | 'zone'>): number =>
    courtWalls[record.archetype] ?? zone.ceilingHeight;
