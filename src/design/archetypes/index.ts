import { typedKeys } from '../../shared/objects';
import type { ZoneId } from '../../types/world';
import { alleyArchetypes } from './alley';
import { arcadeArchetypes } from './arcade';
import type { Archetype } from './archetype';
import { brutalistArchetypes } from './brutalist';
import { desertArchetypes } from './desert';
import { exitArchetypes } from './exit';
import { fieldArchetypes } from './field';
import { hotelArchetypes } from './hotel';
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

/** Every room recipe, by id. Each names its zone and its odds there; the exit weighs 0, placed only by the layout. */
export const archetypes = {
    ...spaArchetypes,
    ...serviceArchetypes,
    ...nightPoolArchetypes,
    ...saunaArchetypes,
    ...officeArchetypes,
    ...hotelArchetypes,
    ...palaceArchetypes,
    ...brutalistArchetypes,
    ...parkingArchetypes,
    ...arcadeArchetypes,
    ...streetArchetypes,
    ...alleyArchetypes,
    ...fieldArchetypes,
    ...desertArchetypes,
    ...poolroomArchetypes,
    ...surrealArchetypes,
    ...exitArchetypes,
} satisfies Record<string, Archetype>;

export type ArchetypeId = keyof typeof archetypes;

export const isArchetypeId = (value: string): value is ArchetypeId => value in archetypes;

/** Relative odds of each archetype that grows in `zone`. */
export const archetypeWeights = (zone: ZoneId): Partial<Record<ArchetypeId, number>> =>
    Object.fromEntries(
        typedKeys(archetypes)
            .filter((id) => archetypes[id].zone === zone)
            .map((id) => [id, archetypes[id].weight]),
    );
