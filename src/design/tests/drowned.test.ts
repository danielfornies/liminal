import { moods } from '../../types/moods';
import { comesIn, drownedConfig, seaStandsAt, soakedOdds, sunkenOdds, takesTheSea } from '../drowned';
import { latestJourney } from '../journey';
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

test('it drains more slowly for someone it took, and is no deeper for it', () => {
    const slowly = Array.from({ length: 40 }, (_, past) => seaStandsAt(past, 40, 2));
    for (const [past, level] of slowly.entries()) expect(level).toBeGreaterThanOrEqual(seaStandsAt(past, 40));
    expect(slowly[10]).toBeGreaterThan(seaStandsAt(10, 40));
    expect(Math.max(...slowly)).toBe(drownedConfig.depths[0]);
});

test('nobody who crouches in it goes under', () => {
    for (const depth of drownedConfig.depths) expect(depth).toBeLessThan(worldConfig.crouch.eyeHeight - 0.05);
});

test('it gets into cheap hotels and not into good ones, and into no desert', () => {
    expect(takesTheSea({ zone: 'hotel', archetype: 'guestRooms', finish: 6 })).toBe(true);
    expect(takesTheSea({ zone: 'hotel', archetype: 'guestRooms', finish: 5 })).toBe(false);
    expect(takesTheSea({ zone: 'desert', archetype: 'adobeRoom' })).toBe(false);
});

test('past that shore the walk leans to wet places, and hardly ever to the desert or the sky', () => {
    const odds = soakedOdds({ mire: 1, sacred: 1, city: 1, depths: 1, heaven: 1, frozen: 1 }, latestJourney);
    for (const wet of ['mire', 'sacred'] as const)
        for (const dry of ['heaven', 'frozen'] as const) expect(odds[wet]).toBeGreaterThan((odds[dry] ?? 0) * 5);
    expect(Object.values(odds).every((weight) => weight > 0)).toBe(true);
});

test('a dream the sea stands in all of has few rooms it would have filled to the ceiling', () => {
    const odds = sunkenOdds('office', { openPlan: 1, archiveBasement: 1 });
    expect(odds.openPlan).toBe(1);
    expect(odds.archiveBasement).toBeLessThan(0.2);
    expect(sunkenOdds('desert', { dunes: 1 })).toEqual({ dunes: 1 });
});
