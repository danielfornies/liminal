import type { ZoneId } from '../../types/world';
import { frontOn } from '../fronts';
import { deepPlaces } from '../seaLock';
import { zones } from '../zones';

/** Halls of bare concrete, and homes and flats that stand in streets, which wear the wall of the shore they come to. */
const wearsTheShore: readonly ZoneId[] = [
    'brutalist',
    'megastructure',
    'service',
    'flats',
    'house',
    'bedroom',
    'realBedroom',
];

test('every building that comes to the sea is that building from the beach, and no cliff with a doorway in it', () => {
    const buildings = (Object.keys(zones) as ZoneId[]).filter(
        (zone) => zones[zone].enclosure === 'indoor' && !deepPlaces.includes(zone) && !wearsTheShore.includes(zone),
    );
    expect(buildings.length).toBeGreaterThan(12);
    expect(buildings.filter((zone) => !frontOn('sea', zone))).toEqual([]);
});
