import { describe, expect, test } from 'vitest';
import { layBays } from '../coastBays';
import { dreamerPresets, freshDreamer } from '../dreamer';
import { waveSpan } from '../greatWave';
import { walkedAs } from '../waveAnswer';

describe('how the last shore answers the walk', () => {
    test('goes by the doors opened or left knocking, and by how the statue was met', () => {
        expect(walkedAs(dreamerPresets.facing(), {})).toBe('faced');
        expect(walkedAs(dreamerPresets.fleeing(), {})).toBe('fled');
        expect(walkedAs(freshDreamer(), { answers: { heeded: 1, joined: 1 } })).toBe('faced');
        expect(walkedAs(freshDreamer(), { answers: { fled: 3, approached: 1 } })).toBe('fled');
    });

    test('says nothing to someone who did neither, or as much of one as of the other', () => {
        expect(walkedAs(freshDreamer(), {})).toBeUndefined();
        expect(walkedAs(freshDreamer(), { answers: { passed: 5, stared: 4 } })).toBeUndefined();
        expect(walkedAs(dreamerPresets.facing(), { answers: { fled: 4 } })).toBeUndefined();
    });

    test('has the wave a step early for someone who fled, off the last two shores alone', () => {
        const bays = layBays(7, 230, 'driftInlets');
        const last = bays.bays.length - 1;
        for (let bay = 0; bay < last - 1; bay++) expect(waveSpan(bays, bay, true)).toEqual(waveSpan(bays, bay));
        expect(waveSpan(bays, last - 1, true)).toEqual(waveSpan(bays, last));
        expect(waveSpan(bays, last, true)).toEqual([1, 1]);
        expect(waveSpan({ bays: bays.bays.slice(0, 1) }, 0, true)).toEqual([0, 1]);
    });
});
