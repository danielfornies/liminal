import type { BacklitGlass, DaylightLayout } from '../construction/elements/backlit';
import type { MaterialKey } from '../materials/materialCatalog';
import type { ZoneId } from '../types/world';

/**
 * How a place lets the day into a room too dark to walk in: the kinds of `glass` it has, how they are laid out on a wall, and
 * what they are framed in where its own frames will not do. Places with none, below ground or shut away, hang lamps instead.
 */
type DayGlass = {
    glass: readonly BacklitGlass[];
    layouts: Partial<Record<DaylightLayout, number>>;
    frame?: MaterialKey;
};

const bathGlass = {
    glass: ['backlitGlassBlock', 'backlitReeded', 'backlitMilk'],
    layouts: { clerestory: 3, squares: 2, ribbon: 1 },
} as const satisfies DayGlass;

const dayGlass: Partial<Record<ZoneId, DayGlass>> = {
    spa: bathGlass,
    poolrooms: bathGlass,
    school: { glass: ['backlitPanes', 'backlitReeded'], layouts: { ribbon: 3, tall: 2 } },
    office: { glass: ['backlitPanes', 'backlitMilk', 'backlitReeded'], layouts: { ribbon: 3, squares: 1 } },
    gallery: { glass: ['backlitMilk'], layouts: { clerestory: 3, tall: 1 } },
    palace: { glass: ['backlitLeaded', 'backlitPanesWarm'], layouts: { tall: 1 } },
    furnitureStore: { glass: ['backlitPanes', 'backlitMilk'], layouts: { clerestory: 2, ribbon: 1 } },
    brutalist: { glass: ['backlitGlassBlock', 'backlitMilk'], layouts: { clerestory: 3, squares: 2 } },
    houses: { glass: ['backlitPanes', 'backlitPanesWarm'], layouts: { squares: 2, tall: 1 } },
    megastructure: { glass: ['backlitMilk', 'backlitReeded'], layouts: { clerestory: 1 }, frame: 'megaConcrete' },
};

/** The glass `zone` lets the day in by, if it has any. */
export const dayGlassOf = (zone: ZoneId): DayGlass | undefined => dayGlass[zone];
