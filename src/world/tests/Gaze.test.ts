import { describe, expect, test } from 'vitest';
import { dreamerConfig } from '../../design/dreamer';
import type { Sight, Tone } from '../../types/dreamer';
import { Gaze, type Look } from '../Gaze';

/** Looking down -z from the origin, level. */
const ahead: Look = { eye: [0, 0], yaw: 0, pitch: 0 };

const painting: Sight = { position: [0, -4], radius: 0.5, tone: 'nostalgic' };

/** The tones the gaze counts over `seconds`, a frame a tenth of a second long. */
const watch = (gaze: Gaze, seconds: number, look: Look, sights: Sight[]) => {
    const counted: Tone[] = [];
    for (let t = 0; t < seconds; t += 0.1) {
        const held = gaze.update(0.1, look, sights);
        if (held) counted.push(held.tone);
    }
    return counted;
};

describe('the gaze', () => {
    test('counts a thing held in the middle of the view, once the eye has rested on it', () => {
        const counted = watch(new Gaze(() => true), 3, ahead, [painting]);
        const settling = Math.ceil(dreamerConfig.gaze.settleSeconds / 0.1);
        expect(counted.length).toBeGreaterThan(30 - settling - 3);
        expect(counted.length).toBeLessThan(30 - settling + 3);
        expect(new Set(counted)).toEqual(new Set(['nostalgic']));
    });

    test('counts nothing for a glance, a thing off to the side, too far, behind a wall or without a tone', () => {
        const gaze = new Gaze(() => true);
        expect(watch(gaze, 1, ahead, [painting])).toEqual([]);
        expect(watch(new Gaze(() => true), 3, { ...ahead, yaw: 0.6 }, [painting])).toEqual([]);
        expect(watch(new Gaze(() => true), 3, ahead, [{ ...painting, position: [0, -20] }])).toEqual([]);
        expect(watch(new Gaze(() => false), 3, ahead, [painting])).toEqual([]);
        expect(watch(new Gaze(() => true), 3, ahead, [{ ...painting, tone: undefined }])).toEqual([]);
        expect(watch(new Gaze(() => true), 3, { ...ahead, pitch: 1.2 }, [painting])).toEqual([]);
    });

    test('of two things in view, the one nearer the middle holds the eye', () => {
        const aside: Sight = { position: [1, -4], radius: 0.8, tone: 'dreadful' };
        expect(new Set(watch(new Gaze(() => true), 3, ahead, [aside, painting]))).toEqual(new Set(['nostalgic']));
    });
});
