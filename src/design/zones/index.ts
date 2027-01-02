import type { ZoneId } from '../../types/world';
import type { ZoneDefinition } from '../../types/zones';
import { airportZones } from './airport';
import { artZones } from './art';
import { bathZones } from './baths';
import { cityZones } from './city';
import { cliffZones } from './cliffs';
import { countrysideZones } from './countryside';
import { courtZones } from './courts';
import { fairZones } from './fairs';
import { gardenZones } from './gardens';
import { grandZones } from './grand';
import { heavenZones } from './heaven';
import { homeZones } from './home';
import { industryZones } from './industry';
import { learningZones } from './learning';
import { mainframeZones } from './mainframe';
import { mallZones } from './mall';
import { megastructureZones } from './megastructure';
import { metroZones } from './metro';
import { nightlifeZones } from './nightlife';
import { northZones } from './north';
import { officeZones } from './offices';
import { oldTownZones } from './oldTown';
import { outdoorZones } from './outdoors';
import { sacredZones } from './sacred';
import { seaZones } from './sea';
import { storeZones } from './stores';
import { swampZones } from './swamp';
import { underworldZones } from './underworld';
import { viaductZones } from './viaduct';
import { wildZones } from './wilds';

/** Every zone: what it is made of and how it looks, sounds and connects. Rooms name their zone in their recipe. */
export const zones: Record<ZoneId, ZoneDefinition> = {
    ...bathZones,
    ...officeZones,
    ...grandZones,
    ...cityZones,
    ...oldTownZones,
    ...outdoorZones,
    ...countrysideZones,
    ...cliffZones,
    ...courtZones,
    ...megastructureZones,
    ...mainframeZones,
    ...viaductZones,
    ...airportZones,
    ...mallZones,
    ...metroZones,
    ...storeZones,
    ...wildZones,
    ...northZones,
    ...swampZones,
    ...fairZones,
    ...homeZones,
    ...sacredZones,
    ...heavenZones,
    ...underworldZones,
    ...nightlifeZones,
    ...learningZones,
    ...artZones,
    ...industryZones,
    ...seaZones,
    ...gardenZones,
};
