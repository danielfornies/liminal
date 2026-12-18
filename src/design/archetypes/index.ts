import type { ChunkContext } from '../../construction/ChunkContext';
import { typedKeys } from '../../shared/objects';
import type { ZoneId } from '../../types/world';
import { dressRoom } from '../dressing';
import { zones } from '../zones';
import { alleyArchetypes } from './alley';
import { arcadeArchetypes } from './arcade';
import type { Archetype } from './archetype';
import { bedroomArchetypes } from './bedroom';
import { brutalistArchetypes } from './brutalist';
import { desertArchetypes } from './desert';
import { exitArchetypes } from './exit';
import { fairArchetypes } from './fair';
import { fieldArchetypes } from './field';
import { forestArchetypes } from './forest';
import { furnitureStoreArchetypes } from './furnitureStore';
import { hotelArchetypes } from './hotel';
import { levelArchetypes } from './levels';
import { megastructureArchetypes } from './megastructure';
import { nightPoolArchetypes } from './nightPools';
import { officeArchetypes } from './office';
import { palaceArchetypes } from './palace';
import { parkingArchetypes } from './parking';
import { poolroomArchetypes } from './poolrooms';
import { saunaArchetypes } from './sauna';
import { serviceArchetypes } from './service';
import { spaArchetypes } from './spa';
import { streetArchetypes } from './street';
import { surrealArchetypes } from './surreal';

/** An archetype that, once its room is built, lets its zone dress it (see {@link dressRoom}). */
const dressed = <T extends Record<string, Archetype>>(recipes: T): T =>
    Object.fromEntries(
        Object.entries(recipes).map(([id, archetype]) => [
            id,
            {
                ...archetype,
                build: (context: ChunkContext) => {
                    archetype.build(context);
                    dressRoom(context);
                },
            },
        ]),
    ) as T;

/**
 * Every room recipe, by id. Each names its zone and its odds there; the exit weighs 0, placed only by the
 * layout, and the bedroom grows only where the world holds it.
 */
export const archetypes = dressed({
    ...spaArchetypes,
    ...serviceArchetypes,
    ...nightPoolArchetypes,
    ...saunaArchetypes,
    ...officeArchetypes,
    ...hotelArchetypes,
    ...palaceArchetypes,
    ...brutalistArchetypes,
    ...megastructureArchetypes,
    ...parkingArchetypes,
    ...arcadeArchetypes,
    ...streetArchetypes,
    ...alleyArchetypes,
    ...fieldArchetypes,
    ...desertArchetypes,
    ...forestArchetypes,
    ...furnitureStoreArchetypes,
    ...fairArchetypes,
    ...poolroomArchetypes,
    ...surrealArchetypes,
    ...levelArchetypes,
    ...exitArchetypes,
    ...bedroomArchetypes,
} satisfies Record<string, Archetype>);

export type ArchetypeId = keyof typeof archetypes;

export const isArchetypeId = (value: string): value is ArchetypeId => value in archetypes;

/** Zones that grow another zone's rooms: the real bedroom is the dream's own room. */
const grownAs: Partial<Record<ZoneId, ZoneId>> = { realBedroom: 'bedroom' };

/** Relative odds of each archetype that grows in `zone`. */
export const archetypeWeights = (zone: ZoneId): Partial<Record<ArchetypeId, number>> =>
    Object.fromEntries(
        typedKeys(archetypes)
            .filter((id) => archetypes[id].zone === (grownAs[zone] ?? zone))
            .map((id) => [id, archetypes[id].weight]),
    );

/** Whether an archetype's room climbs to openings above its floor. */
export const isConnector = (id: ArchetypeId): boolean => archetypes[id].connector !== undefined;

/**
 * Relative odds of each room that climbs to a higher neighbour in `zone`: the zone's own, or else the
 * stair hall indoors and the terraces under the sky, built in the zone's materials.
 */
export const connectorWeights = (zone: ZoneId): Partial<Record<ArchetypeId, number>> => {
    const own = typedKeys(archetypes).filter((id) => archetypes[id].zone === zone && isConnector(id));
    if (own.length) return Object.fromEntries(own.map((id) => [id, archetypes[id].connector ?? 0]));

    return zones[zone].enclosure === 'outdoor' ? { terraces: 1 } : { stairHall: 1 };
};
