import type { ZoneId } from '../../types/world';
import type { ZoneDefinition } from '../../types/zones';
import { bathZones } from './baths';
import { cityZones } from './city';
import { grandZones } from './grand';
import { homeZones } from './home';
import { officeZones } from './offices';
import { outdoorZones } from './outdoors';

/** Every zone: what it is made of and how it looks, sounds and connects. Rooms name their zone in their recipe. */
export const zones: Record<ZoneId, ZoneDefinition> = {
    ...bathZones,
    ...officeZones,
    ...grandZones,
    ...cityZones,
    ...outdoorZones,
    ...homeZones,
};
