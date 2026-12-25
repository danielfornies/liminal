import { describe, expect, test } from 'vitest';
import { playerRecordings } from '../playerSounds';
import { takeRanges } from '../recordedTakes';

/** The sets in `public/sounds/player/`, by file name. */
const setFiles = Object.keys(import.meta.glob('../../../public/sounds/player/*.m4a')).map((path) =>
    path.split('/').at(-1),
);

const sampleRate = 1000;

/** A set of `slots` slots of `slotSeconds`, with a burst of `seconds` at `at` seconds into each listed slot. */
const set = (slotSeconds: number, slots: number, bursts: { slot: number; at: number; seconds: number }[]) => {
    const samples = new Float32Array(Math.round(slotSeconds * slots * sampleRate));
    for (const { slot, at, seconds } of bursts) {
        const start = Math.round((slot * slotSeconds + at) * sampleRate);
        for (let i = 0; i < seconds * sampleRate; i++) samples[start + i] = i % 2 ? 0.5 : -0.5;
    }
    return samples;
};

describe('the player’s recorded sounds', () => {
    test('every set has its file, and every file is a set', () => {
        expect(setFiles.sort()).toEqual(
            Object.keys(playerRecordings)
                .map((id) => `${id}.m4a`)
                .sort(),
        );
    });

    test('takes start as far into their slots, just before the first sounds, and run to where each dies away', () => {
        const samples = set(0.5, 2, [
            { slot: 0, at: 0.02, seconds: 0.2 },
            { slot: 1, at: 0.06, seconds: 0.1 },
        ]);
        const [first, second] = takeRanges(samples, sampleRate, 0.5);
        expect(first.start).toBeGreaterThanOrEqual(16);
        expect(first.start).toBeLessThanOrEqual(20);
        expect(first.end).toBe(220);
        expect(second.start).toBe(first.start + 500);
        expect(second.end).toBe(660);
    });

    test('an empty slot gives no take', () => {
        const samples = set(0.5, 3, [
            { slot: 0, at: 0.01, seconds: 0.1 },
            { slot: 2, at: 0.01, seconds: 0.1 },
        ]);
        expect(takeRanges(samples, sampleRate, 0.5)).toHaveLength(2);
    });
});
