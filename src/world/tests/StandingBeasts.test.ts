import { describe, expect, test } from 'vitest';
import type { BuiltBeast } from '../../construction/buildChunk';
import { huntConfig } from '../../design/huntingBeasts';
import type { Vec3 } from '../../types/geometry';
import type { Collider } from '../../types/world';
import { StandingBeasts } from '../StandingBeasts';

const collider: Collider = { shape: 'circle', center: [0, 0], radius: 0.3 };
const key = '0,0:0';
const near: Vec3 = [0, 0, huntConfig.wakes.met - 1];
const past: Vec3 = [0, 0, huntConfig.wakes.from + 1];

/** One wolf at the origin, in a chunk that can be built again, and a player who sees it or not. */
const one = (gone: string[] = []) => {
    const view = { sees: true, shown: true };
    const built = () => {
        const wolf: BuiltBeast = {
            feet: [0, 0, 0],
            turn: 0,
            stone: 'basalt',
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
        expect(wolves.behind).toEqual([{ key, beast: 'wolf' }]);
        view.sees = true;
        wolves.update(past);
        expect(wolves.behind).toEqual([]);
        view.sees = false;
        wolves.update([0, 0, huntConfig.wakes.to + 1]);
        expect(wolves.behind).toEqual([]);
    });

    test('leave their place empty as they hunt, and are back once nobody sees it', () => {
        const { wolves, view, chunks, rebuild, pass } = one();
        pass();
        expect(wolves.take(key, past)?.stone).toBe('basalt');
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

    test('put back at once where one could not come after them, and are found lying about', () => {
        const { wolves, view } = one();
        const at: Vec3 = [0, 0, 6];
        expect(wolves.inPlace('wolf', at)).toEqual([{ key, stone: 'basalt', distance: 6 }]);
        expect(wolves.inPlace('wreck', at)).toEqual([]);
        wolves.take(key, at);
        expect(view.shown).toBe(false);
        expect(wolves.inPlace('wolf', at)).toEqual([]);
        wolves.restore();
        expect(view.shown).toBe(true);
        expect(wolves.inPlace('wolf', at)).toHaveLength(1);
    });
});
