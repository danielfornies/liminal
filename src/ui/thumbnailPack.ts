import { type ArchetypeId, archetypes, isArchetypeId } from '../design/archetypes';
import { pictureOf, stepPlaces } from '../design/dreamSteps';
import { zones } from '../design/zones';

/** The photographs the gallery opens on, one for each place. */
const covers = new Set<ArchetypeId>(stepPlaces.map((zone) => pictureOf({ zone })));

/**
 * The pack a room's photograph is in, or undefined where the game has no such room, since a photograph can outlast its
 * room. The photographs of every place are together, and those of the rest of a place's rooms: each page of the gallery
 * is one download, and no more than that page shows.
 */
export const packOf = (room: string): string | undefined => {
    if (!isArchetypeId(room)) return undefined;
    if (covers.has(room)) return 'places';

    const { zone } = archetypes[room];
    return zones[zone].partOf ?? zone;
};
