import type { ArchetypeId } from '../design/archetypes';
import type { MaterialKey } from '../materials/materialCatalog';
import type { Vec3 } from './geometry';
import type { FootstepSurface } from './world';

/** How a zone is lit, fogged and graded. The player's surroundings blend between zones' atmospheres. */
export type Atmosphere = {
    fog: { color: string; densityPerMeter: number };
    hemisphere: { skyColor: string; groundColor: string; intensity: number };
    /** Sunlight through skylights, in lux-like three.js units. 0 turns its shadows off. */
    sun: { intensity: number };
    /** Image-based fill from the room environment map. */
    environment: { intensity: number };
    exposure: number;
    /** How much floors mirror the room, from 0 to 1. */
    reflection: { intensity: number };
    /** Multiplies the final image per channel. */
    grade: { tint: Vec3 };
};

export type ZoneDefinition = {
    label: string;
    /** Fill on the minimap. */
    mapColor: string;
    ceilingHeight: number;
    /** Where wall tiles (or a skirting board) give way to the upper finish. */
    wainscotHeight: number;
    materials: { floor: MaterialKey; ceiling: MaterialKey; wallLower: MaterialKey; wallUpper: MaterialKey };
    /** Relative odds of each archetype for a new chunk of this zone. */
    archetypes: Partial<Record<ArchetypeId, number>>;
    footsteps: FootstepSurface;
    atmosphere: Atmosphere;
};
