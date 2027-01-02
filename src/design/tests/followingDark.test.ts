import { describe, expect, test } from 'vitest';
import type { Vec2 } from '../../types/geometry';
import { advanceDark, darkBehind, type FollowingDark, frontOf, hasCaught, isGone, lampBefore } from '../followingDark';
import { uneaseConfig } from '../unease';

const { dark: tuning } = uneaseConfig;
const still: Vec2 = [0, 0];
const ahead: Vec2 = [0, -1.55];
const back: Vec2 = [0, 1.55];
const jog: Vec2 = [0, -2.3];
const flight: Vec2 = [0, -3.3];

/** The dark after `seconds` of someone moving at `velocity`, from where it stood. */
const after = (dark: FollowingDark, seconds: number, velocity: Vec2, running = false): FollowingDark => {
    let now = dark;
    for (let t = 0; t < seconds; t += 1 / 60) now = advanceDark(now, { deltaSeconds: 1 / 60, velocity, running });
    return now;
};

/** The dark come up behind someone who has walked on a while. */
const followed = after(darkBehind([0, -1]), 30, ahead);

describe('the dark that follows', () => {
    test('comes up behind someone walking, then keeps its distance', () => {
        expect(followed.gap).toBeCloseTo(tuning.follows, 1);
        expect(after(followed, 20, ahead).gap).toBeCloseTo(tuning.follows, 1);
    });

    test('gains on someone who runs, until it catches them within a breath of running', () => {
        expect(hasCaught(after(followed, 4, flight, true))).toBe(false);
        expect(hasCaught(after(followed, 10, flight, true))).toBe(true);
    });

    test('gains on someone who jogs as well, and takes longer over it', () => {
        expect(hasCaught(after(followed, 8, jog, true))).toBe(false);
        expect(hasCaught(after(followed, 14, jog, true))).toBe(true);
    });

    test('stands where it is while the player stands, then leaves them be', () => {
        expect(after(followed, tuning.patience - 1, still).gap).toBeCloseTo(followed.gap, 5);
        const waited = after(followed, tuning.patience + 8, still);
        expect(waited.withdrawing).toBe(true);
        expect(isGone(waited)).toBe(true);
    });

    test('leaves sooner whoever stops before a raised palm, and no other', () => {
        const waited = (seconds: number, warned: boolean) => {
            let now = followed;
            for (let t = 0; t < seconds; t += 1 / 60)
                now = advanceDark(now, { deltaSeconds: 1 / 60, velocity: still, running: false, warned });
            return now.withdrawing;
        };
        expect(waited(tuning.patienceWarned - 0.5, true)).toBe(false);
        expect(waited(tuning.patienceWarned + 0.1, true)).toBe(true);
        expect(waited(tuning.patienceWarned + 0.1, false)).toBe(false);
    });

    test('draws off for good from someone who walks into it, and never catches them', () => {
        const close = after(followed, 6, flight, true);
        const faced = after(close, tuning.faced + 0.1, back);
        expect(faced.withdrawing).toBe(true);
        expect(faced.gap).toBeGreaterThan(tuning.caughtAt);
        const fled = after(faced, 3, flight, true);
        expect(hasCaught(fled)).toBe(false);
        expect(fled.gap).toBeGreaterThan(faced.gap);
    });

    test('only waits for someone who walks its way before it can be made out', () => {
        const paced = after(darkBehind([0, -1]), 3, back);
        expect(paced.withdrawing).toBe(false);
        expect(paced.gap).toBeCloseTo(tuning.from - 3 * 1.55, 1);
    });

    test('follows round a corner rather than taking it for facing', () => {
        const turned = after(followed, 3, [1.55, 0]);
        expect(turned.withdrawing).toBe(false);
        expect(turned.heading[0]).toBeCloseTo(1, 2);
        expect(turned.heading[1]).toBeCloseTo(0, 2);
    });

    test('leaves by itself in the end', () => {
        expect(after(darkBehind([0, -1]), tuning.longest + 1, ahead).withdrawing).toBe(true);
    });

    test('puts out the lamps behind its front and no others', () => {
        const front = frontOf({ ...followed, gap: 8 }, [10, 20], 1);
        expect(lampBefore(front, [10, 20])).toBe(1);
        expect(lampBefore(front, [40, 26])).toBe(1);
        expect(lampBefore(front, [10, 30])).toBe(0);
        expect(lampBefore({ ...front, strength: 0 }, [10, 30])).toBe(1);
    });
});
