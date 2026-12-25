import { typedEntries, typedKeys } from '../../shared/objects';
import { moods } from '../../types/moods';
import { weatherStates } from '../../types/weather';
import { archetypes } from '../archetypes';
import { moodConfig } from '../moods';
import { weatherConfig, weatherOdds } from '../weather';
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

    test('rain can fall wherever the weather can bring it, and is heard there', () => {
        for (const zone of outdoors) {
            const rainy = typedEntries(weatherConfig.zones[zone] ?? {}).some(
                ([state, odds]) => (odds ?? 0) > 0 && weatherConfig.states[state].rain > 0,
            );
            if (!rainy) continue;
            expect({ zone, rain: (zones[zone].atmosphere.particles.rain ?? 0) > 0 }).toEqual({ zone, rain: true });
            expect({ zone, heard: (zones[zone].soundscape.beds.rain ?? 0) > 0 }).toEqual({ zone, heard: true });
        }
    });
});

describe('weather over the open air', () => {
    test('every open-air zone has weather of its own, and no place under a roof has any', () => {
        for (const zone of outdoors) expect({ zone, odds: !!weatherConfig.zones[zone] }).toEqual({ zone, odds: true });
        for (const zone of indoors) expect(weatherConfig.zones[zone]).toBeUndefined();
    });

    test('dust storms blow only over the desert', () => {
        for (const zone of zoneIds) {
            if (zone === 'desert') continue;
            expect({ zone, dust: weatherConfig.zones[zone]?.dustStorm ?? 0 }).toEqual({ zone, dust: 0 });
        }
        expect(weatherConfig.zones.desert?.dustStorm).toBeGreaterThan(0);
    });

    test('fog can come over every open-air place but heaven, which has only mist, and the ever rainy megablocks', () => {
        const heaven = ['meadow', 'skyway', 'fallenSky'];
        for (const zone of outdoors) {
            const { fog = 0, mist = 0 } = weatherConfig.zones[zone] ?? {};
            const foggy = !heaven.includes(zone) && zone !== 'megablock';
            expect({ zone, fog: fog > 0 }).toEqual({ zone, fog: foggy });
            if (!heaven.includes(zone)) expect({ zone, mist }).toEqual({ zone, mist: 0 });
        }
    });

    test('a storm comes on only through one seen from far off or out of the rain', () => {
        for (const from of weatherStates)
            if (weatherConfig.turns[from].includes('storm'))
                expect(['distantStorm', 'thunderhead', 'rain']).toContain(from);
    });

    test('every weather can turn into another, and none into itself', () => {
        for (const state of weatherStates) {
            expect(weatherConfig.turns[state].length).toBeGreaterThan(0);
            expect(weatherConfig.turns[state]).not.toContain(state);
        }
    });

    test('only storms bring lightning, and lightning near enough to see falls in the storm overhead', () => {
        for (const state of weatherStates) {
            const { strikesPerMinute } = weatherConfig.states[state];
            expect({ state, lightning: strikesPerMinute > 0 }).toEqual({
                state,
                lightning: ['storm', 'distantStorm', 'thunderhead'].includes(state),
            });
        }
        const near = weatherConfig.states.storm.strikeMeters;
        for (const { strikeMeters } of [weatherConfig.states.distantStorm, weatherConfig.states.thunderhead])
            expect(near[1]).toBeLessThan(strikeMeters[0]);
    });

    test('storm clouds stand where lightning goes through them, and never behind a closed sky', () => {
        for (const state of weatherStates) {
            const { thunderheads, strikesPerMinute, clouds } = weatherConfig.states[state];
            if (!thunderheads) continue;

            expect({ state, struck: strikesPerMinute > 0 }).toEqual({ state, struck: true });
            expect(clouds).toBeLessThan(0.75);
        }
        expect(weatherConfig.states.thunderhead.thunderheads).toBe(1);
    });

    test('rooms lean the weather only out in the open, and rooms and moods only lean it, never rule it out', () => {
        for (const [archetype, leaning = {}] of typedEntries(weatherConfig.rooms)) {
            expect({ archetype, open: zones[archetypes[archetype].zone].enclosure }).toEqual({
                archetype,
                open: 'outdoor',
            });
            for (const factor of Object.values(leaning)) expect(factor).toBeGreaterThan(0);
        }
        for (const mood of moods)
            for (const factor of Object.values(moodConfig.traits[mood].weather)) expect(factor).toBeGreaterThan(0);
        expect(weatherOdds({ zone: 'office', archetype: 'openPlan', mood: 'lonely' })).toBeUndefined();
    });
});
