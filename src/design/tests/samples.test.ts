import { describe, expect, test } from 'vitest';
import { typedEntries } from '../../shared/objects';
import { moods } from '../../types/moods';
import { emitterKinds, type SoundEmitter, sampleKinds } from '../../types/samples';
import { sampleLibrary } from '../sampleLibrary';
import { presenceOf, programmeOf, sampleConfig, samplesFor } from '../samples';
import { zones } from '../zones';

/** The recordings in `public/sounds/`, by file name. */
const soundFiles = Object.keys(import.meta.glob('../../../public/sounds/*.m4a')).map((path) => path.split('/').at(-1));

/** Emitters of `kind` along a row, a metre and a bit apart. */
const row = (kind: SoundEmitter['kind'], count: number): SoundEmitter[] =>
    Array.from({ length: count }, (_, index) => ({ kind, position: [index * 1.37, 0.9, 4.2] }));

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

    test('birds are heard only out in the open', () => {
        for (const [zone, level] of typedEntries(sampleConfig.birds.zones))
            if ((level ?? 0) > 0) expect(zones[zone].enclosure).toBe('outdoor');
    });

    test('a thing plays the same each time it is asked', () => {
        for (const emitter of row('radio', 40))
            expect(programmeOf(11, emitter, 'melancholy')).toEqual(programmeOf(11, emitter, 'melancholy'));
    });

    test.each(emitterKinds)('a %s plays about as often as the mood has it', (kind) => {
        const emitters = row(kind, 2000);
        for (const mood of moods) {
            const traits = sampleConfig.moods[mood];
            const chance = kind === 'statues' ? traits.crowds : traits.broadcasts;
            const playing = emitters.filter((emitter) => programmeOf(5, emitter, mood)).length / emitters.length;
            expect(Math.abs(playing - chance)).toBeLessThan(0.05);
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
