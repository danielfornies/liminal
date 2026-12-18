import type { ZoneId } from '../../types/world';
import type { ZoneDefinition } from '../../types/zones';
import { bathZones } from './baths';
import { cityZones } from './city';
import { grandZones } from './grand';
import { homeZones } from './home';
import { megastructureZones } from './megastructure';
import { officeZones } from './offices';
import { outdoorZones } from './outdoors';
import { storeZones } from './stores';
import { wildZones } from './wilds';

/** Every zone: what it is made of and how it looks, sounds and connects. Rooms name their zone in their recipe. */
export const zones: Record<ZoneId, ZoneDefinition> = {
    ...bathZones,
    ...officeZones,
    ...grandZones,
    ...cityZones,
    ...outdoorZones,
    ...megastructureZones,
    ...storeZones,
    ...wildZones,
    ...homeZones,
};
