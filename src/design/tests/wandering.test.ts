import { describe, expect, test } from 'vitest';
import { chunkOfKey } from '../../world/chunkKeys';
import { freshDreamer, leaningOf } from '../dreamer';
import { journeyPlan, placeOf } from '../journey';
import { answerWays, wanderingConfig } from '../wandering';

describe('a dreamer who strays or keeps to the way', () => {
    test.each([4242, 17])(
        'in world %i, strays down a dead end stepped into and keeps past every other walked by',
        (seed) => {
            const plan = journeyPlan(seed);
            const band = [...plan.places.entries()]
                .filter(([, place]) => place.deadEnd === undefined)
                .sort(([, a], [, b]) => a.along - b.along)
                .map(([key]) => chunkOfKey(key));
            const [strayed] = plan.deadEnds;
            const dreamer = freshDreamer();
            let along: number | undefined;
            for (const chunk of band) {
                along = answerWays(plan, dreamer, chunk, along);
                if (chunk.x === strayed.from.x && chunk.z === strayed.from.z)
                    for (const room of strayed.chunks) along = answerWays(plan, dreamer, room, along);
            }
            const answerOf = (entrance: string) => dreamer.ways.filter((way) => way.entrance === entrance);
            expect(answerOf(strayed.entrance)).toEqual([{ entrance: strayed.entrance, answer: 'strayed' }]);
            const last = along ?? 0;
            for (const { entrance, from } of plan.deadEnds.slice(1)) {
                const passed = (placeOf(plan, from)?.along ?? 0) + wanderingConfig.keptBeyond <= last;
                expect(answerOf(entrance).map(({ answer }) => answer)).toEqual(passed ? ['kept'] : []);
            }
            expect(dreamer.ways.length).toBeGreaterThan(3);
        },
    );

    test('a dead end kept past and strayed down later counts as strayed, once', () => {
        const plan = journeyPlan(4242);
        const [deadEnd] = plan.deadEnds;
        const dreamer = { ...freshDreamer(), ways: [{ entrance: deadEnd.entrance, answer: 'kept' as const }] };
        answerWays(plan, dreamer, deadEnd.chunks[0], 10);
        answerWays(plan, dreamer, deadEnd.chunks[0], 10);
        expect(dreamer.ways).toEqual([{ entrance: deadEnd.entrance, answer: 'strayed' }]);
    });

    test('a dead end walled off is never counted as kept past', () => {
        const plan = journeyPlan(4242);
        const [[key]] = [...plan.places.entries()]
            .filter(([, place]) => place.deadEnd === undefined)
            .sort(([, a], [, b]) => b.along - a.along);
        const dreamer = freshDreamer();
        answerWays(plan, dreamer, chunkOfKey(key), 0, () => false);
        expect(dreamer.ways).toEqual([]);
    });

    test('straying leans the dream curious, and keeping to the way lonely', () => {
        const ways = (answer: 'strayed' | 'kept') =>
            Array.from({ length: 5 }, (_, index) => ({ entrance: `${index}`, answer }));
        const strayed = leaningOf({ ...freshDreamer(), ways: ways('strayed') }).moods;
        const kept = leaningOf({ ...freshDreamer(), ways: ways('kept') }).moods;
        expect(strayed.curious ?? 0).toBeGreaterThan(strayed.lonely ?? 0);
        expect(kept.lonely ?? 0).toBeGreaterThan(kept.curious ?? 0);
    });
});
