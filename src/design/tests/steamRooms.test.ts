import { archetypes } from '../archetypes';
import { zoneUnderSky } from '../openYards';
import { steamIn } from '../steamRooms';
import { zones } from '../zones';

describe('the air of the steam rooms', () => {
    test('a hammam is thick with steam, and a salt sauna is not', () => {
        const { spa, sauna } = zones;
        const hammam = zoneUnderSky(spa, 'hammam').atmosphere;
        expect(hammam.fog.densityPerMeter).toBeGreaterThan(spa.atmosphere.fog.densityPerMeter * 2);
        expect(hammam.particles.steam ?? 0).toBeGreaterThan(spa.atmosphere.particles.steam ?? 0);
        expect(zoneUnderSky(sauna, 'saltSauna')).toBe(sauna);
    });

    test('a steam room always has one and the same air, never thinner than the halls beside it', () => {
        for (const [id, { zone }] of Object.entries(archetypes)) {
            const archetype = id as keyof typeof archetypes;
            if (!steamIn(archetype)) continue;

            const steamy = zoneUnderSky(zones[zone], archetype);
            expect(zoneUnderSky(zones[zone], archetype)).toBe(steamy);
            expect(steamy.atmosphere.fog.densityPerMeter).toBeGreaterThanOrEqual(
                zones[zone].atmosphere.fog.densityPerMeter,
            );
        }
    });
});
