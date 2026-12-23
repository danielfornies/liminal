import { describe, expect, test } from 'vitest';
import { ChunkContext } from '../../construction/ChunkContext';
import type { Motif } from '../../types/dreamer';
import { chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { fade, freshDreamer } from '../dreamer';
import { journeyPlan } from '../journey';
import { oddityIds } from '../oddities';
import { bringBack, returningConfig, returnsAt, sameMotif, stare } from '../returning';

const doll: Motif = { kind: 'thing', id: 'doll' };

describe('what the dreamer stares at', () => {
    test('is counted thing by thing, the longest first, and forgotten as the walk goes on', () => {
        const dreamer = freshDreamer();
        stare(dreamer, doll, 5);
        stare(dreamer, { kind: 'painting', subject: 'house' }, 8);
        stare(dreamer, { kind: 'thing', id: 'doll' }, 5);
        expect(dreamer.stared.map(({ seconds }) => seconds)).toEqual([10, 8]);
        expect(sameMotif(dreamer.stared[0].motif, doll)).toBe(true);
        for (const id of oddityIds.slice(0, 10)) stare(dreamer, { kind: 'oddity', id }, 1);
        expect(dreamer.stared.length).toBe(returningConfig.kept);
        expect(dreamer.stared[0].motif).toEqual(doll);
        fade(dreamer, 10_000);
        expect(dreamer.stared).toEqual([]);
    });

    test('adds up frame by frame as they walk, even with the most things kept already', () => {
        const dreamer = freshDreamer();
        const frame = 1 / 60;
        const look = (motif: Motif, seconds: number) => {
            for (let stretch = 0; stretch < seconds; stretch += frame) {
                fade(dreamer, frame);
                stare(dreamer, motif, frame, stretch);
            }
        };
        for (const id of oddityIds.slice(0, returningConfig.kept)) look({ kind: 'oddity', id }, 4);
        expect(dreamer.stared.length).toBe(returningConfig.kept);
        look(doll, 20);
        expect(dreamer.stared[0].motif).toEqual(doll);
        expect(dreamer.stared[0].seconds).toBeGreaterThan(returningConfig.least);
        look({ kind: 'thing', id: 'umbrella' }, 0.3);
        fade(dreamer, frame);
        expect(dreamer.stared.some(({ motif }) => sameMotif(motif, { kind: 'thing', id: 'umbrella' }))).toBe(false);
    });

    test('comes back into a few rooms ahead once held long enough, and never before', () => {
        const chunks = [...journeyPlan(4242).places.keys()].map(chunkOfKey);
        const brief = { ...freshDreamer(), stared: [{ motif: doll, seconds: returningConfig.least - 1 }] };
        expect(chunks.filter((chunk) => returnsAt(4242, chunk, brief))).toEqual([]);
        const long = { ...freshDreamer(), stared: [{ motif: doll, seconds: returningConfig.full }] };
        const back = chunks.filter((chunk) => returnsAt(4242, chunk, long)).length / chunks.length;
        expect(back).toBeGreaterThan(returningConfig.odds / 2);
        expect(back).toBeLessThan(returningConfig.odds * 2);

        const layout = new WorldLayout(4242, emptySave());
        layout.save.dreamer = long;
        const planned = chunks.filter((chunk) => layout.chunk(chunk).returns);
        expect(planned.length).toBeGreaterThan(0);
        expect(new WorldLayout(4242, emptySave()).chunk(planned[0]).returns).toBeUndefined();
    });

    test.each<Motif>([
        doll,
        { kind: 'painting', subject: 'house' },
        { kind: 'furnishing', id: 'rockingHorse' },
        { kind: 'animal', species: 'cat' },
        { kind: 'oddity', id: 'floatingThing' },
    ])('comes back into an open office as $kind, marked as what it is', (motif) => {
        // It finds room in about two open offices of five.
        const seeds = Array.from({ length: 20 }, (_, index) => index + 1);
        const back = seeds.filter((seed) => {
            const layout = new WorldLayout(seed, emptySave(), { zone: 'office', archetype: 'openOffice' });
            const info = layout.commitInfo({ x: 3, z: 1 });
            const context = new ChunkContext({ ...info, record: { ...info.record, returns: motif } });
            archetypes.openOffice.build(context);
            if (!bringBack(context)) return false;

            const marked = [...context.sights, ...context.lesserSights].filter(
                (sight) => sight.motif && sameMotif(sight.motif, motif),
            );
            expect(marked.length).toBeGreaterThan(0);
            return true;
        });
        expect(back.length).toBeGreaterThanOrEqual(4);
    });
});
