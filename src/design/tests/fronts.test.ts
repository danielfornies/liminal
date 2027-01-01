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

/** The open country with no streets of its own, where a building stands alone. */
const wild = [
    'sea',
    'cemetery',
    'swamp',
    'meadow',
    'forest',
    'downs',
    'winter',
    'cornfield',
    'ghostPark',
] as const satisfies readonly ZoneId[];

test.each(wild)(
    'every building that stands in the %s is that building, and no cliff with a doorway in it',
    (ground) => {
        const buildings = (Object.keys(zones) as ZoneId[]).filter(
            (zone) => zones[zone].enclosure === 'indoor' && !deepPlaces.includes(zone) && !wearsTheShore.includes(zone),
        );
        expect(buildings.length).toBeGreaterThan(12);
        expect(buildings.filter((zone) => !frontOn(ground, { zone }))).toEqual([]);
    },
);
