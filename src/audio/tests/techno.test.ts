import { describe, expect, it } from 'vitest';
import { beatConfig, beatPresence } from '../../design/nightlifeBeat';
import { zones } from '../../design/zones';
import { technoLoop } from '../soundBeds';

describe('the club beat', () => {
    const rate = 8000;
    const loop = technoLoop(rate);
    const beatSamples = Math.round((60 / beatConfig.beatsPerMinute) * rate);
    const energy = (from: number, to: number) => loop.slice(from, to).reduce((sum, sample) => sum + sample * sample, 0);

    it('loops eight beats at its tempo, finite and never clipping', () => {
        expect(loop.length).toBe(beatSamples * 8);
        expect(loop.every(Number.isFinite)).toBe(true);
        expect(Math.max(...loop.map(Math.abs))).toBeLessThanOrEqual(0.93);
    });

    it('puts a kick on every beat, louder than the gap before the next', () => {
        for (let beat = 0; beat < 8; beat++) {
            const start = beat * beatSamples;
            expect(energy(start, start + 400)).toBeGreaterThan(
                energy(start + beatSamples - 800, start + beatSamples - 400),
            );
        }
    });

    it('is the same every time', () => {
        expect(technoLoop(rate)).toEqual(loop);
    });

    it('comes and goes over minutes, never always on', () => {
        const samples = Array.from({ length: 600 }, (_, index) => beatPresence(index * 5, 17));
        expect(Math.max(...samples)).toBe(1);
        expect(Math.min(...samples)).toBe(0);
        const heard = samples.filter((presence) => presence > 0).length / samples.length;
        expect(heard).toBeGreaterThan(0.15);
        expect(heard).toBeLessThan(0.6);
        expect(samples.every((presence) => presence >= 0 && presence <= 1)).toBe(true);
    });

    it('fades in and out rather than switching', () => {
        const levels = Array.from({ length: 3000 }, (_, index) => beatPresence(index, 3));
        const jumps = levels.slice(1).map((level, index) => Math.abs(level - levels[index]));
        expect(Math.max(...jumps)).toBeLessThan(0.3);
    });

    it('is heard in the clubs and a little beside them, and nowhere else', () => {
        const heard = Object.entries(zones)
            .filter(([, zone]) => ((zone.soundscape.beds as { techno?: number }).techno ?? 0) > 0)
            .map(([id]) => id)
            .sort();
        expect(heard).toEqual(['alley', 'arcade', 'club']);
    });
});
