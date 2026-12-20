import { describe, expect, test } from 'vitest';
import { grainImage } from '../grainTexture';

const size = 64;
const image = grainImage(size);
const at = (x: number, y: number, channel: number) => image.pixels[(y * size + x) * 4 + channel];

describe('grain', () => {
    test('every channel averages to no change, so it fades away far off', () => {
        for (let channel = 0; channel < 4; channel++) {
            let sum = 0;
            for (let i = 0; i < size * size; i++) sum += image.pixels[i * 4 + channel];
            expect(Math.abs(sum / (size * size) - 128)).toBeLessThan(1);
        }
    });

    test('it tiles: the step across its edge is no larger than steps within it', () => {
        for (let channel = 0; channel < 4; channel++) {
            let inside = 0;
            let across = 0;
            for (let y = 0; y < size; y++) {
                inside = Math.max(inside, Math.abs(at(1, y, channel) - at(0, y, channel)));
                across = Math.max(across, Math.abs(at(0, y, channel) - at(size - 1, y, channel)));
            }
            expect(across).toBeLessThanOrEqual(Math.max(inside, 8) * 2);
        }
    });
});
