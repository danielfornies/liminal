import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import type { Refuge } from '../../types/chunk';
import { refugeAround, Shelter, showIndoors } from '../Shelter';

const cabin: Refuge = { rect: { x0: 0, z0: 0, x1: 6, z1: 4 }, heights: [-0.5, 4], door: 'cabin' };
const inside = { position: [3, 2] as [number, number], feet: 0 };
const settle = (shelter: Shelter, at: typeof inside, open: number) => {
    for (let frame = 0; frame < 600; frame++) shelter.update(1 / 60, at, [cabin], () => open);
};

describe('a cabin in the open', () => {
    it('is a refuge between its floor and its roof, and nowhere else', () => {
        expect(refugeAround([cabin], [3, 2], 0)).toBe(cabin);
        expect(refugeAround([cabin], [7, 2], 0)).toBeUndefined();
        expect(refugeAround([cabin], [3, 2], 9)).toBeUndefined();
    });

    it('keeps all the weather out with its door shut, and part of it with the door wide', () => {
        const [shut, wide] = [new Shelter(), new Shelter()];
        settle(shut, inside, 0);
        settle(wide, inside, 1);
        expect(shut.amount).toBeCloseTo(1, 2);
        expect(wide.amount).toBeGreaterThan(0.3);
        expect(wide.amount).toBeLessThan(shut.amount - 0.3);
    });

    it('lets the weather back at the step outside', () => {
        const shelter = new Shelter();
        settle(shelter, inside, 0);
        shelter.update(1 / 60, { position: [3, 6], feet: 0 }, [cabin], () => 0);
        expect(shelter.within).toBe(false);
        expect(shelter.amount).toBeGreaterThan(0.9);
        settle(shelter, { position: [3, 6], feet: 0 }, 0);
        expect(shelter.amount).toBe(0);
    });
});

describe('what stands in a cabin', () => {
    const chunk = { refuges: [cabin], indoors: [new Mesh()] };
    const shownFrom = (x: number, open: number) => {
        showIndoors([chunk], [x, 2], () => open);
        return chunk.indoors[0].visible;
    };

    it('is drawn only from near by while the door is shut, and from afar through an open one', () => {
        expect(shownFrom(3, 0)).toBe(true);
        expect(shownFrom(15, 0)).toBe(true);
        expect(shownFrom(30, 0)).toBe(false);
        expect(shownFrom(30, 1)).toBe(true);
        expect(shownFrom(80, 1)).toBe(false);
    });

    it('is told of when it comes into sight or goes out of it', () => {
        showIndoors([chunk], [3, 2], () => 0);
        expect(showIndoors([chunk], [3, 2], () => 0)).toBe(false);
        expect(showIndoors([chunk], [40, 2], () => 0)).toBe(true);
    });
});
