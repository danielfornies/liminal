import { describe, expect, test } from 'vitest';
import type { BuiltBeast } from '../../construction/buildChunk';
import { beasts } from '../../design/huntingBeasts';
import type { BeastCut } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import type { Collider } from '../../types/world';
import { StandingBeasts } from '../StandingBeasts';

const collider: Collider = { shape: 'circle', center: [0, 0], radius: 0.3 };
const key = '0,0:0';
const { wakes } = beasts.wolf;
const { wakes: wreckWakes } = beasts.wreck;
if (!wakes || !wreckWakes) throw new Error('Neither wakes from its place');
const near: Vec3 = [0, 0, wakes.passed - 1];
const past: Vec3 = [0, 0, wakes.from + 1];

const wolfCut: BeastCut = { stone: 'basalt', breed: 'starved' };

/** One wolf at the origin, or whatever is cut so, in a chunk that can be built again, and a player who sees it or not. */
const one = (gone: string[] = [], cut: BeastCut = wolfCut) => {
    const view = { sees: true, shown: true };
    const built = () => {
        const wolf: BuiltBeast = {
            feet: [0, 0, 0],
            turn: 0,
            cut,
            collider,
            show: (isThere) => {
                view.shown = isThere;
            },
        };
        view.shown = true;
        return { coordinates: { x: 0, z: 0 }, colliders: [collider], beastStatues: [wolf] };
    };
    const chunks = [built()];
    const wolves = new StandingBeasts(
        { around: () => chunks, couldBeSeen: () => view.sees, sees: () => view.sees },
        gone,
    );
    const rebuild = () => chunks.splice(0, 1, built());
    const pass = () => {
        view.sees = true;
        wolves.update(near);
        view.sees = false;
        wolves.update(past);
    };
    return { wolves, view, chunks, rebuild, pass, gone };
};

describe('the wolves that stand in the wild', () => {
    test('wake only behind someone who has looked at them from near', () => {
        const { wolves, view, pass } = one();
        view.sees = false;
        wolves.update(past);
        expect(wolves.behind).toEqual([]);
        pass();
        expect(wolves.behind).toEqual([{ key, beast: 'wolf', cut: wolfCut, distance: past[2] }]);
        view.sees = true;
        wolves.update(past);
        expect(wolves.behind).toEqual([]);
        view.sees = false;
        wolves.update([0, 0, wakes.to + 1]);
        expect(wolves.behind).toEqual([]);
    });

    test('leave their place empty as they hunt, and are back once nobody sees it', () => {
        const { wolves, view, chunks, rebuild, pass } = one();
        pass();
        expect(wolves.take(key, past)?.cut).toEqual(wolfCut);
        expect(wolves.take(key, past)).toBeUndefined();
        expect(view.shown).toBe(false);
        expect(chunks[0].colliders).toEqual([]);
        rebuild();
        wolves.update(past);
        expect(view.shown).toBe(false);
        view.sees = true;
        wolves.giveBack(key);
        wolves.update(past);
        expect(view.shown).toBe(false);
        view.sees = false;
        wolves.update(past);
        expect(view.shown).toBe(true);
        expect(chunks[0].colliders).toEqual([collider]);
    });

    test('are gone for good once they have caught the player', () => {
        const { wolves, view, rebuild, pass, gone } = one();
        pass();
        wolves.take(key, past);
        wolves.lose(key);
        expect(gone).toEqual([key]);
        rebuild();
        wolves.update(past);
        expect(view.shown).toBe(false);
        const later = one(gone);
        later.pass();
        expect(later.view.shown).toBe(false);
        expect(later.wolves.behind).toEqual([]);
    });

    test('put back at once where one could not come after them', () => {
        const { wolves, view, pass } = one();
        pass();
        wolves.take(key, past);
        wolves.update(past);
        expect(view.shown).toBe(false);
        expect(wolves.behind).toEqual([]);
        wolves.restore();
        wolves.update(past);
        expect(view.shown).toBe(true);
        expect(wolves.behind).toHaveLength(1);
    });
});

describe('the wrecks that lie in the works', () => {
    const { seen, passed, from, level = 0 } = wreckWakes;
    /** Whether one wakes behind someone who saw it from `least` metres at the nearest, `height` over it, and is now `left` metres on. */
    const wakesAfter = (least: number, height = 0, left = from + 1): boolean => {
        const { wolves, view } = one([], { stone: 'rustDeep' });
        wolves.update([0, height, seen - 0.5]);
        wolves.update([0, height, least]);
        view.sees = false;
        wolves.update([0, height, -left]);
        return wolves.behind.length > 0;
    };

    test('wake only behind someone who has walked right by them, and is well on their way', () => {
        expect(wakesAfter(passed - 0.5)).toBe(true);
        expect(wakesAfter(passed + 0.5)).toBe(false);
        expect(wakesAfter(passed - 0.5, 0, from - 1)).toBe(false);
    });

    test('sleep on under someone who passes on a deck above, or looks up from the floor below', () => {
        expect(wakesAfter(1, level - 0.2)).toBe(true);
        expect(wakesAfter(1, level + 0.5)).toBe(false);
        expect(wakesAfter(1, -level - 0.5)).toBe(false);
    });
});
