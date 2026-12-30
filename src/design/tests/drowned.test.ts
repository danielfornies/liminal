import { moods } from '../../types/moods';
import { comesIn, drownedConfig, seaStandsAt, takesTheSea } from '../drowned';
import { worldConfig } from '../worldConfig';

test('only a black wave comes in, off a bay that means harm', () => {
    expect(moods.filter((mood) => comesIn(mood))).toEqual(['creepy', 'menacing']);
});

test('the sea stands lower the further the walk goes on, and never runs dry before its end', () => {
    for (const left of [8, 20, 45, 80]) {
        const levels = Array.from({ length: left + 1 }, (_, past) => seaStandsAt(past, left));
        expect(levels[0]).toBe(drownedConfig.depths[0]);
        for (const [index, level] of levels.entries()) if (index) expect(level).toBeLessThanOrEqual(levels[index - 1]);
        expect(levels[left]).toBeGreaterThan(0);
        if (left >= 20) expect(levels[left]).toBe(drownedConfig.depths.at(-1));
    }
});

test('nobody who crouches in it goes under', () => {
    for (const depth of drownedConfig.depths) expect(depth).toBeLessThan(worldConfig.crouch.eyeHeight - 0.05);
});

test('it gets into cheap hotels and not into good ones, and into no desert', () => {
    expect(takesTheSea({ zone: 'hotel', archetype: 'guestRooms', finish: 6 })).toBe(true);
    expect(takesTheSea({ zone: 'hotel', archetype: 'guestRooms', finish: 5 })).toBe(false);
    expect(takesTheSea({ zone: 'desert', archetype: 'adobeRoom' })).toBe(false);
});
