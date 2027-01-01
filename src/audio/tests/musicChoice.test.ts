import { moodConfig, moodedMusic } from '../../design/moods';
import { homecomingMusic, kindredMoods, musicConfig, titleMusic, trackHints, zoneMusic } from '../../design/music';
import { musicLibrary } from '../../design/musicLibrary';
import { typedEntries } from '../../shared/objects';
import { type Mood, moods } from '../../types/moods';
import { type MusicTrack, moodAxes } from '../../types/music';
import { zoneIds } from '../../types/world';
import { choosePassage, moodDistance, passageKey, startWithin, suitability, targetMood } from '../musicChoice';

const mood = (value: number) => ({ brightness: value, depth: value, motion: value, intensity: value, texture: value });

const track = (id: string, moods: number[]): MusicTrack => ({
    id: `${id}-0-${moods.length * 60}`,
    recording: id,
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
const situation = { zone: 'office' as const, strangeness: 0, mood: 'curious' as const, minutes: 60 };

describe('music choice', () => {
    test('picks the passage closest to the place', () => {
        const target = targetMood(situation);
        const library = [track('far', [0, 1]), track('near', [0.1, (target.brightness + target.depth) / 2])];
        const choice = choosePassage(library, situation, { heard: [], unavailable: new Set(), random: steady });
        expect(choice?.ref.track.recording).toBe('near');
        expect(choice?.ref.index).toBe(1);
    });

    test('passes over recordings heard lately and clips that will not play', () => {
        const library = [track('a', [0.5]), track('b', [0.45])];
        const options = {
            heard: [passageKey({ track: library[0], index: 0 })],
            unavailable: new Set<string>(),
            random: steady,
        };
        expect(choosePassage(library, situation, options)?.ref.track.recording).toBe('b');
        const without = { heard: [], unavailable: new Set(library.map(({ id }) => id)), random: steady };
        expect(choosePassage(library, situation, without)).toBeUndefined();
    });

    test('varies the music among passages that suit, and never one whose mood clashes', () => {
        const library = [track('best', [0.5]), track('near', [0.45]), track('atbassphere4', [0.5])];
        const pick = (roll: number) =>
            choosePassage(library, situation, { heard: [], unavailable: new Set(), random: () => roll });
        const best = pick(0)?.score ?? 0;
        const picked = new Set([0, 0.25, 0.5, 0.75, 0.999].map((roll) => pick(roll)?.ref.track.recording));
        expect(picked.size).toBeGreaterThan(1);
        expect(picked).not.toContain('atbassphere4');
        expect(pick(0.999)?.score).toBeGreaterThan(best - musicConfig.choiceSpread);
    });

    test('keeps the start of a session quieter', () => {
        const early = targetMood({ ...situation, minutes: 0 });
        const late = targetMood({ ...situation, minutes: musicConfig.openingMinutes });
        expect(early.intensity).toBeLessThan(late.intensity);
        expect(late).toEqual(moodedMusic(zoneMusic.office, 'curious'));
    });

    test('shifts what suits a place by its mood: darker where it is creepy, brighter where it is hopeful', () => {
        const creepy = targetMood({ ...situation, mood: 'creepy' });
        const hopeful = targetMood({ ...situation, mood: 'hopeful' });
        expect(creepy.brightness).toBeLessThan(zoneMusic.office.brightness);
        expect(hopeful.brightness).toBeGreaterThan(zoneMusic.office.brightness);
    });

    test("leans to recordings that carry the place's mood", () => {
        const carrying = { track: track('reflect', [0.5]), index: 0 };
        const plain = { track: track('unhinted', [0.5]), index: 0 };
        const serene = { ...situation, mood: 'serene' as const };
        expect(suitability(carrying, serene)).toBeGreaterThan(suitability(plain, serene));
    });

    test('keeps to the mood of the place: its own first, a kindred one next, a clashing one last', () => {
        const passage = (recording: string) => ({ track: track(recording, [0.5]), index: 0 });
        const serene = { ...situation, mood: 'serene' as const };
        const own = suitability(passage('equilibrium-1-1'), serene);
        const kindred = suitability(passage('solar1'), serene);
        const clashing = suitability(passage('atbassphere4'), serene);
        expect(own).toBeGreaterThan(kindred);
        expect(kindred).toBeGreaterThan(clashing + musicConfig.choiceSpread);
    });

    test('leans to dreamy recordings where the world frays', () => {
        const dream = musicLibrary.find(({ recording }) => trackHints[recording]?.moods?.includes('dreamy'));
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
            for (const axis of moodAxes) expect(zoneMusic[zone][axis]).toBeGreaterThanOrEqual(0);
        const values = musicLibrary.flatMap((t) => t.passages.flatMap((p) => moodAxes.map((axis) => p.mood[axis])));
        expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...values)).toBeLessThanOrEqual(1);
    });

    test('a clip is its passages back to back, from its start to its end', () => {
        for (const { passages, duration } of musicLibrary) {
            expect(passages[0].start).toBe(0);
            expect(passages[passages.length - 1].end).toBe(duration);
            passages.forEach((passage, index) => {
                expect(passage.end).toBeGreaterThan(passage.start);
                if (index > 0) expect(passage.start).toBe(passages[index - 1].end);
            });
        }
    });

    test('the title music is a clip in the library, its first passage long enough to come round smoothly', () => {
        const track = musicLibrary.find(({ id }) => id === titleMusic.track);
        expect(track).toBeDefined();
        const [first] = track?.passages ?? [];
        expect(first.end - first.start).toBeGreaterThan(titleMusic.seam * 4);
    });

    test('what is heard through the exit is a stretch of a clip in the library, whole until it has died away', () => {
        const { track: id, from, fadeIn, hold, fadeOut } = homecomingMusic;
        const track = musicLibrary.find((each) => each.id === id);
        expect(track?.duration).toBeGreaterThan(from + fadeIn + hold + fadeOut);
    });

    test('every recording in the library has title hints', () => {
        for (const { recording } of musicLibrary) expect(trackHints[recording]).toBeDefined();
    });

    test('every zone finds some music, in every mood it may have', () => {
        for (const zone of zoneIds)
            for (const [mood] of typedEntries(moodConfig.zones[zone])) {
                const choice = choosePassage(
                    musicLibrary,
                    { zone, strangeness: 0, mood, minutes: 30 },
                    { heard: [], unavailable: new Set(), random: steady },
                );
                expect(choice?.score).toBeGreaterThan(0.75);
            }
    });

    test('no place picks a recording whose moods clash with its own, however the choice falls', () => {
        for (const zone of zoneIds)
            for (const [mood] of typedEntries(moodConfig.zones[zone]))
                for (const roll of [0, 0.5, 0.999]) {
                    const choice = choosePassage(
                        musicLibrary,
                        { zone, strangeness: 0, mood, minutes: 30 },
                        { heard: [], unavailable: new Set(), random: () => roll },
                    );
                    const carried = trackHints[choice?.ref.track.recording ?? '']?.moods ?? [];
                    const suited: readonly Mood[] = [mood, ...kindredMoods[mood]];
                    expect(carried.some((each) => suited.includes(each))).toBe(true);
                }
    });

    test('every place turns between at least six recordings, and none comes back within the next two pieces', () => {
        for (const zone of zoneIds)
            for (const [mood] of typedEntries(moodConfig.zones[zone])) {
                const heard: string[] = [];
                const recordings: string[] = [];
                for (let piece = 0; piece < 24; piece++) {
                    const random = () => ((piece * 7) % 24) / 24;
                    const place = { zone, strangeness: 0, mood, minutes: 30 };
                    const choice = choosePassage(musicLibrary, place, { heard, unavailable: new Set(), random });
                    if (!choice) throw new Error(`no music for ${zone} in a ${mood} mood`);
                    heard.unshift(passageKey(choice.ref));
                    recordings.push(choice.ref.track.recording);
                }
                expect(new Set(recordings).size, `${zone}, ${mood}`).toBeGreaterThanOrEqual(musicConfig.fewestSuited);
                recordings.forEach((recording, index) => {
                    expect(recordings.slice(Math.max(0, index - 2), index)).not.toContain(recording);
                });
            }
    });

    test('every zone has recordings of its own', () => {
        const hinted = new Set(musicLibrary.flatMap(({ recording }) => trackHints[recording]?.zones ?? []));
        for (const zone of zoneIds) expect(hinted).toContain(zone);
    });

    test('kindred moods are kindred both ways round', () => {
        for (const mood of moods) for (const other of kindredMoods[mood]) expect(kindredMoods[other]).toContain(mood);
    });

    test('every mood is carried by some recording in the library', () => {
        const carried = new Set(musicLibrary.flatMap(({ recording }) => trackHints[recording]?.moods ?? []));
        for (const mood of moods) expect(carried).toContain(mood);
    });
});
