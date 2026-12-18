import { musicConfig, trackHints, zoneMoods } from '../../design/music';
import { musicLibrary } from '../../design/musicLibrary';
import { type MusicTrack, moodAxes } from '../../types/music';
import { zoneIds } from '../../types/world';
import { choosePassage, moodDistance, startWithin, suitability, targetMood } from '../musicChoice';

const mood = (value: number) => ({ brightness: value, depth: value, motion: value, intensity: value, texture: value });

const track = (id: string, moods: number[]): MusicTrack => ({
    id,
    title: id,
    duration: moods.length * 60,
    passages: moods.map((value, index) => ({
        start: index * 60,
        end: index * 60 + 60,
        loudness: -20,
        mood: mood(value),
    })),
});

const steady = () => 0;
const situation = { zone: 'office' as const, strangeness: 0, minutes: 60 };

describe('music choice', () => {
    test('picks the passage closest to the place', () => {
        const target = targetMood(situation);
        const library = [track('far', [0, 1]), track('near', [0.1, (target.brightness + target.depth) / 2])];
        const choice = choosePassage(library, situation, { recent: [], unavailable: new Set(), random: steady });
        expect(choice?.ref.track.id).toBe('near');
        expect(choice?.ref.index).toBe(1);
    });

    test('passes over tracks heard lately and tracks that will not play', () => {
        const library = [track('a', [0.5]), track('b', [0.45])];
        const options = { recent: ['a'], unavailable: new Set<string>(), random: steady };
        expect(choosePassage(library, situation, options)?.ref.track.id).toBe('b');
        const without = { recent: [], unavailable: new Set(['a', 'b']), random: steady };
        expect(choosePassage(library, situation, without)).toBeUndefined();
    });

    test('keeps the start of a session quieter', () => {
        const early = targetMood({ ...situation, minutes: 0 });
        const late = targetMood({ ...situation, minutes: musicConfig.openingMinutes });
        expect(early.intensity).toBeLessThan(late.intensity);
        expect(late).toEqual(zoneMoods.office);
    });

    test('leans to dreamy recordings where the world frays', () => {
        const dreamId = Object.keys(trackHints).find((id) => trackHints[id].dream);
        const dream = musicLibrary.find(({ id }) => id === dreamId);
        if (!dream) throw new Error('no dream track in the library');
        const ref = { track: dream, index: 0 };
        expect(suitability(ref, { ...situation, strangeness: 1 })).toBeGreaterThan(suitability(ref, situation));
    });

    test('starts long passages anywhere a piece still fits', () => {
        const passage = { start: 100, end: 400, loudness: -20, mood: mood(0.5) };
        for (const roll of [0, 0.49, 0.5, 0.99]) {
            const start = startWithin(passage, 120, () => roll);
            expect(start).toBeGreaterThanOrEqual(100);
            expect(start + 120).toBeLessThanOrEqual(400);
        }
        expect(startWithin({ ...passage, end: 150 }, 120, () => 0.9)).toBe(100);
    });

    test('measures mood distance from 0 to 1', () => {
        expect(moodDistance(mood(0.3), mood(0.3))).toBe(0);
        expect(moodDistance(mood(0), mood(1))).toBeCloseTo(1);
    });
});

describe('music library and zone moods', () => {
    test('every zone has a mood, and every value is on the 0–1 scale', () => {
        for (const zone of zoneIds)
            for (const axis of moodAxes) expect(zoneMoods[zone][axis]).toBeGreaterThanOrEqual(0);
        const values = musicLibrary.flatMap((t) => t.passages.flatMap((p) => moodAxes.map((axis) => p.mood[axis])));
        expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...values)).toBeLessThanOrEqual(1);
    });

    test('passages run in order inside their track', () => {
        for (const { passages, duration } of musicLibrary)
            passages.forEach((passage, index) => {
                expect(passage.end).toBeGreaterThan(passage.start);
                expect(passage.end).toBeLessThanOrEqual(Math.ceil(duration));
                if (index > 0) expect(passage.start).toBeGreaterThanOrEqual(passages[index - 1].end);
            });
    });

    test('hints name only tracks in the library', () => {
        const ids = new Set(musicLibrary.map(({ id }) => id));
        for (const id of Object.keys(trackHints)) expect(ids.has(id)).toBe(true);
    });

    test('every zone finds some music', () => {
        for (const zone of zoneIds) {
            const choice = choosePassage(
                musicLibrary,
                { zone, strangeness: 0, minutes: 30 },
                { recent: [], unavailable: new Set(), random: steady },
            );
            expect(choice?.score).toBeGreaterThan(0.75);
        }
    });
});
