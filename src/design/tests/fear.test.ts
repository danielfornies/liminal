import { describe, expect, test } from 'vitest';
import { ChunkContext } from '../../construction/ChunkContext';
import type { Dreamer } from '../../types/dreamer';
import { chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { freshDreamer } from '../dreamer';
import { fearAt, fearConfig } from '../fear';
import { journeyPlan } from '../journey';
import { addOddities } from '../oddities';

const seed = 4242;
const plan = journeyPlan(seed);
const [avoided] = plan.deadEnds;

/** A dreamer who walked past `passed` knocking doors in a row, the last the first dead end's. */
const fleeing = (passed: number): Dreamer => ({
    ...freshDreamer(),
    knocks: Array.from({ length: passed }, (_, index) => ({
        door: index === passed - 1 ? avoided.entrance : `h:${index}:99`,
        answer: 'passed' as const,
    })),
});

const way = [...plan.places.entries()].filter(([, place]) => place.deadEnd === undefined);

describe('a fear avoided', () => {
    test('returns into rooms of the way only while fled, more often the harder, never near the bedroom', () => {
        const returned = (dreamer: Dreamer) =>
            way.filter(([key, { along }]) => fearAt(seed, chunkOfKey(key), along, dreamer)).length;
        expect(returned(freshDreamer())).toBe(0);
        expect(returned({ ...fleeing(2), knocks: [...fleeing(2).knocks, { door: 'a', answer: 'opened' }] })).toBe(0);
        expect(returned(fleeing(3))).toBeGreaterThan(returned(fleeing(1)));
        expect(returned(fleeing(1))).toBeGreaterThan(0);
        for (const [key, { along }] of way)
            if (along < fearConfig.from) expect(fearAt(seed, chunkOfKey(key), along, fleeing(3))).toBeUndefined();
    });

    test('is planned on the way ahead, built as strange as a dead end, its edges as the journey laid them', () => {
        const plain = new WorldLayout(seed, emptySave());
        const layout = new WorldLayout(seed, emptySave());
        layout.save.dreamer = fleeing(3);
        const feared = way.map(([key]) => chunkOfKey(key)).filter((chunk) => layout.chunk(chunk).fear);
        expect(feared.length).toBeGreaterThan(4);
        let strange = 0;
        for (const chunk of feared.slice(0, 8)) {
            const record = layout.chunk(chunk);
            expect(record.fear).toBe(avoided.entrance);
            expect(record.deadEnd).toBeUndefined();
            expect(plain.chunk(chunk).fear).toBeUndefined();
            const edges = (of: WorldLayout) =>
                Object.values(of.edgesOf(chunk)).map(({ shape, level }) => ({ shape, level }));
            expect(edges(layout)).toEqual(edges(plain));
            const info = layout.commitInfo(chunk);
            const context = new ChunkContext(info);
            archetypes[info.record.archetype].build(context);
            if (addOddities(context).length) strange++;
            expect(layout.isFearDoor(Object.values(layout.edgesOf(chunk))[0].key)).toBe(true);
        }
        // A winding passage may leave no floor where any oddity fits, as one of these does.
        expect(strange).toBeGreaterThanOrEqual(7);
    });
});
