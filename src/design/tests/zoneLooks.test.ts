import { typedKeys } from '../../shared/objects';
import { zoneIds } from '../../types/world';
import type { ZoneDefinition } from '../../types/zones';
import { archetypes } from '../archetypes';
import { finishedZone } from '../finishes';
import { zoneUnderSky } from '../openYards';
import { zones } from '../zones';

/** Every look a place may have: each zone in each of its finishes, and under each sky a room of it brings. */
const looks: [string, ZoneDefinition][] = zoneIds.flatMap((id) => {
    const zone = zones[id];
    const finished = [zone, ...(zone.finishes ?? []).map((_, index) => finishedZone(zone, index + 1))];
    const rooms = typedKeys(archetypes).filter((room) => archetypes[room].zone === id);
    return [
        ...finished.map((look, index): [string, ZoneDefinition] => [`${id} ${index}`, look]),
        ...rooms.map((room): [string, ZoneDefinition] => [room, zoneUnderSky(zone, room)]),
    ];
});

describe('the look of every place', () => {
    test('is one film: none far richer or paler, harder or flatter than the rest', () => {
        for (const [name, { atmosphere }] of looks) {
            const { saturation, contrast, vignette, shade } = atmosphere.grade;
            expect(saturation, name).toBeGreaterThanOrEqual(0.6);
            expect(saturation, name).toBeLessThanOrEqual(1.16);
            expect(contrast, name).toBeGreaterThanOrEqual(1);
            expect(contrast, name).toBeLessThanOrEqual(1.22);
            expect(vignette, name).toBeGreaterThanOrEqual(0.15);
            expect(vignette, name).toBeLessThanOrEqual(0.9);
            expect(shade, name).toBeDefined();
        }
    });

    test('goes by one clock on open land, or by a time of its own that never turns to day', () => {
        for (const id of ['field', 'downs', 'cornfield', 'backyards', 'courtyard', 'cliffTerraces', 'sea'] as const)
            expect(zones[id].atmosphere, id).toHaveProperty('hours', true);
        expect(zones.canyon.atmosphere).toHaveProperty('hours', 'overhead');
        expect(zoneUnderSky(zones.courtyard, 'clubYard').atmosphere).not.toHaveProperty('hours');
    });
});
