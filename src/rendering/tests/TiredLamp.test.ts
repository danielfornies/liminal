import { describe, expect, test } from 'vitest';
import { statueConfig } from '../../design/dreamerStatue';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import type { Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { LightFixture } from '../../types/world';
import { lampOver, TiredLamp } from '../TiredLamp';

const { dim, dimming, fading, lampWithin } = statueConfig.beside;
const lampAt = (position: Vec3, more: Partial<LightFixture> = {}): LightFixture => ({
    position,
    color: 0xffd59a,
    candela: 9,
    behavior: steadyLight,
    ...more,
});
const seat = { hips: [0, 0.45, 0] satisfies Vec3, yaw: 0 };
const everywhere = () => true;

describe('the lamp chosen near an empty place', () => {
    test('is one before the bench rather than a nearer one behind it', () => {
        const [before, behind] = [lampAt([0, 2.7, -4]), lampAt([0, 2.7, 2])];
        expect(lampOver([behind, before], seat, everywhere)).toBe(before);
        expect(lampOver([behind], seat, everywhere)).toBe(behind);
    });

    test('is never too far, too low, out of sight, a fire, or one of several close together', () => {
        expect(lampOver([lampAt([0, 2.7, -lampWithin - 1])], seat, everywhere)).toBeUndefined();
        expect(lampOver([lampAt([0, 1, -2])], seat, everywhere)).toBeUndefined();
        expect(lampOver([lampAt([0, 2.7, -2])], seat, () => false)).toBeUndefined();
        expect(lampOver([lampAt([0, 2.7, -2], { behavior: { kind: 'fire' } })], seat, everywhere)).toBeUndefined();
        expect(lampOver([lampAt([0, 2.7, -2]), lampAt([1, 2.7, -2])], seat, everywhere)).toBeUndefined();
    });
});

describe('the lamp near an empty place', () => {
    const tired = () => {
        const lamp = lampAt([0, 2.7, -2]);
        const all = new TiredLamp(createSharedUniforms());
        all.choose(lamp);
        const run = (seconds: number, state: { tired: boolean; unseen: boolean; warmth: number }) => {
            for (let t = 0; t < seconds; t += 0.05)
                all.update({ ...state, deltaSeconds: 0.05, unseen: () => state.unseen });
        };
        return { run, level: () => all.levelAt(lamp.position), elsewhere: () => all.levelAt([5, 2.7, -2]) };
    };

    test('goes dim only once out of sight, and leaves the others alone', () => {
        const { run, level, elsewhere } = tired();
        run(5, { tired: true, unseen: false, warmth: 0 });
        expect(level()).toBe(1);
        run(dimming + 0.1, { tired: true, unseen: true, warmth: 0 });
        expect(level()).toBeCloseTo(dim);
        expect(elsewhere()).toBe(1);
    });

    test('comes on as the room warms, or slowly by itself once the statue has gone', () => {
        const { run, level } = tired();
        run(dimming + 0.1, { tired: true, unseen: true, warmth: 0 });
        run(0.1, { tired: true, unseen: false, warmth: 1 });
        expect(level()).toBeCloseTo(1);
        run(0.1, { tired: true, unseen: false, warmth: 0 });
        run(fading / 2, { tired: false, unseen: false, warmth: 0 });
        expect(level()).toBeGreaterThan(dim);
        expect(level()).toBeLessThan(1);
        run(fading, { tired: false, unseen: false, warmth: 0 });
        expect(level()).toBeCloseTo(1);
    });
});
