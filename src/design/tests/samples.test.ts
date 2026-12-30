import { describe, expect, test } from 'vitest';
import { typedEntries } from '../../shared/objects';
import { moods } from '../../types/moods';
import { emitterKinds, type SoundEmitter, sampleKinds } from '../../types/samples';
import type { ZoneId } from '../../types/world';
import { freshDreamer } from '../dreamer';
import { sampleLibrary } from '../sampleLibrary';
import { type DistantSounds, presenceOf, programmeOf, sampleConfig, samplesFor } from '../samples';
import { mannerFor } from '../sensing';
import { zones } from '../zones';

/** The recordings in `public/sounds/`, by file name. */
const soundFiles = Object.keys(import.meta.glob('../../../public/sounds/*.m4a')).map((path) => path.split('/').at(-1));

/** Emitters of `kind` along a row, a metre and a bit apart. */
const row = (kind: SoundEmitter['kind'], count: number): SoundEmitter[] =>
    Array.from({ length: count }, (_, index) => ({ kind, position: [index * 1.37, 0.9, 4.2] }));

/** The recordings of a telephone ringing. */
const samplesOfRinging = sampleLibrary.filter(({ kind }) => kind === 'ringing').map(({ id }) => id);

describe('recorded sounds', () => {
    test('every sample has its file, and every file is a sample', () => {
        expect(soundFiles.sort()).toEqual(sampleLibrary.map((sample) => `${sample.id}.m4a`).sort());
    });

    test.each(moods)('a place that is %s has something of every kind to play', (mood) => {
        for (const kind of sampleKinds) expect(samplesFor(kind, mood).length).toBeGreaterThan(0);
    });

    test('crows are kept for the darker places, and songbirds for the rest', () => {
        expect(samplesFor('birds', 'creepy')).toEqual(['birds-crows']);
        expect(samplesFor('birds', 'serene')).not.toContain('birds-crows');
    });

    test('no telephone rings within reach, since nobody can pick one up', () => {
        for (const kind of emitterKinds)
            expect(Object.keys(sampleConfig.emitters[kind].plays), kind).not.toContain('ringing');
        for (const mood of moods)
            for (const call of mannerFor(mood, freshDreamer()).calls)
                if (call !== 'bird' && samplesOfRinging.includes(call.sample)) expect(call.faint, mood).toBe(true);
    });

    test('birds are heard only out in the open', () => {
        for (const [zone, sounds] of typedEntries<ZoneId, DistantSounds>(sampleConfig.distant.zones))
            if ((sounds?.beds.birds ?? 0) > 0) expect(zones[zone].enclosure).toBe('outdoor');
    });

    test('every zone hears something far off, and every call it hears comes now and then', () => {
        for (const [zone, sounds] of typedEntries<ZoneId, DistantSounds>(sampleConfig.distant.zones)) {
            const calls = Object.keys(sounds?.calls ?? {}).length;
            expect(Object.keys(sounds?.beds ?? {}).length + calls, zone).toBeGreaterThan(0);
            if (calls > 0) expect(sounds?.callsPerMinute, zone).toBeGreaterThan(0);
        }
    });

    test('a thing plays the same each time it is asked', () => {
        for (const emitter of row('radio', 40))
            expect(programmeOf(11, emitter, 'melancholy')).toEqual(programmeOf(11, emitter, 'melancholy'));
    });

    test.each(emitterKinds)('a %s sounds about as often as its chance has it', (kind) => {
        const emitters = row(kind, 2000);
        const { chance } = sampleConfig.emitters[kind];
        for (const mood of moods) {
            const expected = typeof chance === 'number' ? chance : sampleConfig.moods[mood][chance];
            const playing = emitters.filter((emitter) => programmeOf(5, emitter, mood)).length / emitters.length;
            expect(Math.abs(playing - expected)).toBeLessThan(0.05);
        }
    });

    test('a thing that runs on its own sounds true, and never whispers', () => {
        for (const emitter of row('fountain', 400)) {
            const programme = programmeOf(7, emitter, 'creepy');
            expect(programme?.kind).toBe('fountain');
            expect(programme?.warp).toBe(0);
        }
    });

    test('things whisper only where the mood is haunted', () => {
        const heard = (mood: 'serene' | 'creepy') =>
            row('television', 1000).map((emitter) => programmeOf(3, emitter, mood)?.kind);
        expect(heard('serene')).not.toContain('whispers');
        expect(heard('creepy')).toContain('whispers');
    });

    test('a gramophone plays only songs that carry the mood', () => {
        for (const mood of moods) {
            const songs = samplesFor('song', mood);
            for (const emitter of row('gramophone', 200)) {
                const programme = programmeOf(9, emitter, mood);
                if (programme?.kind === 'song') expect(songs).toContain(programme.sample);
            }
        }
    });

    test('the music gives way fully to a set close by, less to statues, and not at all out of reach', () => {
        const { reach } = sampleConfig.emitters.gramophone;
        expect(presenceOf('gramophone', 1)).toBe(1);
        expect(presenceOf('gramophone', reach * 0.75)).toBeCloseTo(0.5);
        expect(presenceOf('gramophone', reach)).toBe(0);
        expect(presenceOf('statues', 1)).toBeLessThan(presenceOf('radio', 1));
    });
});
