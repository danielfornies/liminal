import { describe, expect, test } from 'vitest';
import type { Mood } from '../../types/moods';
import { layBays } from '../coastBays';
import { freshDreamer, leaningOf } from '../dreamer';
import {
    greatWaveConfig,
    nearnessAt,
    underWave,
    waveEbb,
    waveMannerOf,
    waveManners,
    waveOmen,
    waveSpan,
    waveStance,
    waveWonder,
    waveWonders,
} from '../greatWave';
import { bayMood } from '../moods';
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
        for (const { shore } of Object.values(waveManners)) {
            const under = underWave(clear, waveOmen(1), shore);
            expect(under.wind).toBeCloseTo(shore.wind);
        }
        expect(waveEbb(1)).toBeGreaterThan(waveEbb(0));
    });

    test('does each impossible thing once, off the last bays of a walk and only once it is near', () => {
        const orders = new Set<string>();
        for (let seed = 1; seed <= 60; seed++) {
            const bays = layBays(seed, 230, 'driftInlets');
            const wonders = bays.bays.map((_, bay) => waveWonder(seed, bays, bay));
            expect(wonders.slice(0, -2).every((wonder) => wonder === undefined)).toBe(true);
            expect(new Set(wonders.slice(-2))).toEqual(new Set(waveWonders));
            expect(waveSpan(bays, wonders.length - 2)[0]).toBeGreaterThan(greatWaveConfig.wonderFrom);
            orders.add(wonders.slice(-2).join());
        }
        expect(orders.size).toBe(2);
    });

    test('is never alike off two bays running, and darkens towards the last', () => {
        const leaning = leaningOf(freshDreamer());
        const met = { first: new Map<string, number>(), last: new Map<string, number>() };
        const count = (tally: Map<string, number>, mood: Mood) =>
            tally.set(waveMannerOf[mood], (tally.get(waveMannerOf[mood]) ?? 0) + 1);
        for (let seed = 1; seed <= 400; seed++) {
            const moods: Mood[] = [];
            for (let bay = 0; bay < 5; bay++) {
                const strangeness = 0.2 + bay * 0.15;
                const mood = bayMood(seed, { bay, on: bay / 4, strangeness }, leaning, moods.slice(-1));
                if (bay) expect(waveMannerOf[mood]).not.toBe(waveMannerOf[moods[bay - 1]]);
                moods.push(mood);
            }
            count(met.first, moods[0]);
            count(met.last, moods[4]);
        }
        for (const manner of new Set(Object.values(waveMannerOf))) expect(met.last.get(manner)).toBeGreaterThan(40);
        expect(met.last.get('black')).toBeGreaterThan((met.first.get('black') ?? 0) * 1.5);
    });
});

test('how near it has come is told from how far off it stands', () => {
    for (const near of [0.2, 0.45, 0.66, 0.8, 0.93, 1])
        expect(nearnessAt(waveStance(near)?.away ?? 0)).toBeCloseTo(near);
    expect(nearnessAt(100)).toBe(1);
});
