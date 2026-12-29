import { moods } from '../../types/moods';
import { particleKinds } from '../../types/zones';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { moodAirs } from '../moodAir';
import { holdConfig, moodHold } from '../moodHold';
import { moodConfig } from '../moods';
import { weatherOdds } from '../weather';
import { homeZones } from '../zones/home';

describe('the hold a mood has on a room', () => {
    test('grows with how strange the world is, and at the end of a dead end', () => {
        const eerie = { zone: 'cave', mood: 'eerie' } as const;
        const [plain, frayed] = [moodHold(eerie, 0) ?? 0, moodHold(eerie, 1) ?? 0];
        expect(plain).toBeLessThan(0.35);
        expect(frayed).toBe(1);
        expect(moodHold({ ...eerie, deadEnd: true }, 0.4)).toBeGreaterThan(moodHold(eerie, 0.4) ?? 0);
    });

    test('is none in a hopeful place, without a mood, or where the mood is all the place is', () => {
        expect(moodHold({ zone: 'field', mood: 'hopeful' }, 1)).toBeUndefined();
        expect(moodHold({ zone: 'field' }, 1)).toBeUndefined();
        expect(moodHold({ zone: 'hell', mood: 'menacing' }, 1)).toBeUndefined();
    });

    test('takes in the mood the dream colours a room towards', () => {
        const serene = { zone: 'spa', mood: 'serene' } as const;
        const tinted = moodHold({ ...serene, tint: { mood: 'creepy', share: 0.5 } }, 1) ?? 0;
        expect(tinted).toBeGreaterThan(moodHold(serene, 1) ?? 0);
    });

    test('every place that can be uncanny can be held hard by a mood', () => {
        for (const [zone, odds] of Object.entries(moodConfig.zones)) {
            if (zone in homeZones || holdConfig.past.some((past) => past === zone)) continue;

            const most = Math.max(...moods.map((mood) => (mood in odds ? holdConfig.reach[mood] : 0)));
            expect(most, zone).toBeGreaterThanOrEqual(0.95);
        }
    });

    test('is settled as a room is laid, and none in a preview of a mood held at none', () => {
        const held = new WorldLayout(5, emptySave(), { zone: 'canyon', mood: 'eerie', hold: 0.8 });
        expect(held.chunk({ x: 3, z: 2 }).hold).toBe(0.8);
        const free = new WorldLayout(5, emptySave(), { zone: 'canyon', mood: 'eerie', hold: 0 });
        expect(free.chunk({ x: 3, z: 2 }).hold).toBeUndefined();
    });
});

describe('what a mood does to the air', () => {
    test('never thickens what drifts in it, which would cost a frame', () => {
        for (const mood of moods)
            for (const kind of particleKinds) expect(moodAirs[mood].motes[kind] ?? 1, mood).toBeLessThanOrEqual(1);
    });

    test('leans the weather harder the firmer its hold', () => {
        const place = { zone: 'canyon', archetype: 'narrows', mood: 'eerie' } as const;
        const shareOfFog = (hold: number) => {
            const odds = weatherOdds({ ...place, hold }) ?? {};
            const all = Object.values(odds).reduce((sum, weight) => sum + weight, 0);
            return (odds.fog ?? 0) / all;
        };
        expect(shareOfFog(1)).toBeGreaterThan(shareOfFog(0));
    });
});
