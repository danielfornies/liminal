import type { ZoneId } from '../types/world';
import type { FacadeStyle } from '../types/zones';

/**
 * The front a building shows to the open place it stands in, and how high its wall stands from its own floor where it is
 * taller than its rooms.
 */
export type Front = { style: FacadeStyle; height?: number };

/** The fronts of buildings that stand in a place whose own sides are something else, by that place and the building. */
const fronts: Partial<Record<ZoneId, Partial<Record<ZoneId, Front>>>> = {
    ghostPark: { fairHall: { style: 'fair' } },
    field: { fairHall: { style: 'fair' } },
    winter: { hotel: { style: 'lodge', height: 9.9 }, sauna: { style: 'cabin', height: 3.9 } },
    desert: { amberHalls: { style: 'temple', height: 16 } },
};

/** The front a building of `building` shows to open ground of `ground`, or undefined where it wears that place's own. */
export const frontOn = (ground: ZoneId, building: ZoneId): Front | undefined => fronts[ground]?.[building];
