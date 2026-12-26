import { describe, expect, test } from 'vitest';
import { layBays } from '../coastBays';
import { greatWaveConfig, underWave, waveEbb, waveOmen, waveSpan, waveStance } from '../greatWave';
import { weatherConfig } from '../weather';

const steps = Array.from({ length: 101 }, (_, index) => index / 100);
const stances = steps.flatMap((near) => waveStance(near) ?? []);
const angles = stances.map(({ height, away }) => Math.atan2(height, away));

describe('the great wave', () => {
    test('is not there at the first bay of a long walk, and at its nearest at the last', () => {
        for (let seed = 1; seed <= 200; seed++) {
            const bays = layBays(seed, 230, 'driftInlets');
            const spans = bays.bays.map((_, bay) => waveSpan(bays, bay));
            expect(waveStance(spans[0][0])).toBeUndefined();
            expect(waveStance(spans[1][1])).toBeDefined();
            expect(spans[spans.length - 1][1]).toBe(1);
            for (let bay = 1; bay < spans.length; bay++) expect(spans[bay][0]).toBe(spans[bay - 1][1]);
        }
    });

    test('stands ever higher over the horizon, by no great step', () => {
        for (let index = 1; index < angles.length; index++) {
            expect(angles[index]).toBeGreaterThan(angles[index - 1]);
            expect(angles[index] - angles[index - 1]).toBeLessThan(0.02);
        }
        expect(angles[0]).toBeLessThan(0.03);
        expect(angles[angles.length - 1]).toBeGreaterThan(0.5);
    });

    test('keeps its foot well off the shore, however near', () => {
        // Its foot runs out one and a half times its height, as `faceAt` in `rendering/sea/Tsunami.ts` lays it.
        for (const { height, away, apron } of stances) expect(away - height * 1.5 * apron).toBeGreaterThan(300);
    });

    test('is felt on the shore only once it is near', () => {
        const { clear } = weatherConfig.states;
        expect(waveOmen(greatWaveConfig.stances[1].at)).toBe(0);
        expect(underWave(clear, 0)).toBe(clear);
        const under = underWave(clear, waveOmen(1));
        expect(under.sun).toBeLessThan(clear.sun);
        expect(under.wind).toBeGreaterThan(clear.wind);
        expect(waveEbb(1)).toBeGreaterThan(waveEbb(0));
    });
});
