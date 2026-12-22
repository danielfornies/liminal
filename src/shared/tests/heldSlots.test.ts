import { describe, expect, it } from 'vitest';
import { HeldSlots } from '../heldSlots';

const config = { fadeSeconds: 0.5, keepBias: 1.5 };
const scores = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe('HeldSlots', () => {
    it('gives the first to rank highest their slots in full', () => {
        const slots = new HeldSlots<string>(2, config).update(scores({ a: 1, b: 3, c: 2 }), 0);
        expect(slots).toEqual([
            { key: 'b', presence: 1 },
            { key: 'c', presence: 1 },
        ]);
    });

    it('lets what holds a slot keep it until it is clearly outranked', () => {
        const held = new HeldSlots<string>(1, config);
        held.update(scores({ a: 1, b: 0.9 }), 0);
        expect(held.update(scores({ a: 1, b: 1.4 }), 0.1)[0]).toEqual({ key: 'a', presence: 1 });
        expect(held.update(scores({ a: 1, b: 1.6 }), 0.2)[0]?.presence).toBeLessThan(1);
    });

    it('never changes a slot at a stroke, and hands it on in the end', () => {
        const held = new HeldSlots<string>(1, config);
        held.update(scores({ a: 1 }), 0);
        let previous = new Map([['a', 1]]);
        for (let frame = 1; frame <= 90; frame++) {
            const [slot] = held.update(scores({ a: 1, b: 9 }), frame / 60);
            const now = new Map(slot ? [[slot.key, slot.presence]] : []);
            for (const key of ['a', 'b'])
                expect(Math.abs((now.get(key) ?? 0) - (previous.get(key) ?? 0))).toBeLessThan(0.05);
            previous = now;
        }
        expect(previous).toEqual(new Map([['b', 1]]));
    });

    it('lets go of what is gone', () => {
        const held = new HeldSlots<string>(1, config);
        held.update(scores({ a: 1 }), 0);
        for (let frame = 1; frame <= 10; frame++) held.update(scores({}), frame / 10);
        expect(held.update(scores({}), 2)).toEqual([undefined]);
    });
});
