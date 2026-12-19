import { typedKeys } from '../../shared/objects';
import { zones } from '../zones';

const zoneIds = typedKeys(zones);
const outdoors = zoneIds.filter((zone) => zones[zone].enclosure === 'outdoor');
const indoors = zoneIds.filter((zone) => zones[zone].enclosure === 'indoor');

describe('weather by zone', () => {
    test('rain, leaves, sand, fireflies, seeds and veils of dust come only under the open sky', () => {
        for (const zone of indoors) {
            const { particles } = zones[zone].atmosphere;
            for (const kind of ['rain', 'leaves', 'sand', 'fireflies', 'seeds', 'veils'] as const)
                expect({ zone, kind, density: particles[kind] ?? 0 }).toEqual({ zone, kind, density: 0 });
        }
    });

    test('drops fall only from a ceiling', () => {
        for (const zone of outdoors) {
            const drips = zones[zone].atmosphere.particles.drips ?? 0;
            expect({ zone, drips }).toEqual({ zone, drips: 0 });
        }
    });

    test('the wind reaches only open-air places, and every one of them a little', () => {
        for (const zone of indoors)
            expect({ zone, wind: zones[zone].atmosphere.weather?.wind ?? 0 }).toEqual({ zone, wind: 0 });
        for (const zone of outdoors) expect(zones[zone].atmosphere.weather?.wind ?? 0).toBeGreaterThan(0);
    });

    test('steam rises only off pools under a roof', () => {
        for (const zone of outdoors)
            expect({ zone, mist: zones[zone].atmosphere.weather?.mist ?? 0 }).toEqual({ zone, mist: 0 });
        expect(zones.spa.atmosphere.weather?.mist).toBeGreaterThan(0);
    });

    test('every weather setting lies between 0 and 1', () => {
        for (const zone of zoneIds) {
            for (const value of Object.values(zones[zone].atmosphere.weather ?? {})) {
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(1);
            }
        }
    });
});
