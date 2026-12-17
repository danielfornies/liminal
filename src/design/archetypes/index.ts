import type { Archetype } from './archetype';
import { officeArchetypes } from './office';
import { serviceArchetypes } from './service';
import { spaArchetypes } from './spa';

/** Every room recipe, by id. Zones weigh them in `design/zones.ts`. */
export const archetypes = {
    ...spaArchetypes,
    ...serviceArchetypes,
    ...officeArchetypes,
} satisfies Record<string, Archetype>;

export type ArchetypeId = keyof typeof archetypes;

export const isArchetypeId = (value: string): value is ArchetypeId => value in archetypes;
