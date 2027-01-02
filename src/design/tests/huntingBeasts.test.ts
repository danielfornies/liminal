import { describe, expect, test } from 'vitest';
import {
    advanceHunt,
    beasts,
    eyelidsAfter,
    eyesOf,
    type Hunt,
    type HuntMeeting,
    huntBegun,
    huntConfig,
    wakingCut,
} from '../huntingBeasts';

const frame = 1 / 60;
const meeting = (changes: Partial<HuntMeeting> = {}): HuntMeeting => ({
    deltaSeconds: frame,
    distance: 6,
    seen: false,
    stared: false,
    playerSpeed: 0,
    barred: false,
    reaches: true,
    eagerness: 1,
    ...changes,
});
const staring = { seen: true, stared: true };

/** Goes on for `seconds`, the wolf nearing as fast as it goes if `closes`. */
const goOn = (hunt: Hunt, seconds: number, changes: Partial<HuntMeeting> = {}): { hunt: Hunt; metres: number } => {
    let [now, metres] = [hunt, 0];
    for (let t = 0; t < seconds; t += frame) {
        now = advanceHunt(now, meeting(changes));
        metres += now.speed * frame;
    }
    return { hunt: now, metres };
};
const stalking = goOn(huntBegun(), 6, { playerSpeed: 1.45 }).hunt;

describe('the wolf that hunts', () => {
    test('comes faster than a walk and slower than a run where it can be seen', () => {
        expect(stalking.speed).toBeGreaterThan(1.45);
        expect(stalking.speed).toBeLessThan(2.05);
        expect(goOn(huntBegun(), 6).hunt.speed).toBeCloseTo(huntConfig.slowest);
    });

    test('makes up the ground on a runner only where nobody sees it', () => {
        const far = { distance: 20, playerSpeed: 2.05 };
        const unseen = goOn(huntBegun(), 8, far).hunt;
        expect(unseen.speed).toBeGreaterThan(2.05);
        expect(advanceHunt(unseen, meeting({ ...far, seen: true })).speed).toBeLessThanOrEqual(huntConfig.fastest);
    });

    test('behind their back gains on someone who jogs and loses someone who sprints, and is never seen to hurry', () => {
        const after = (playerSpeed: number) => goOn(huntBegun(), 8, { playerSpeed }).hunt;
        expect(after(2.3).speed).toBeGreaterThan(2.3);
        expect(after(3.3).speed).toBeLessThan(3);
        const seen = advanceHunt(after(2.3), meeting({ playerSpeed: 2.3, seen: true }));
        expect(seen.speed).toBeLessThanOrEqual(huntConfig.fastest);
    });

    test('slows to a stop under a stare, over long enough to be seen stopping', () => {
        const { slows, fastest } = huntConfig;
        const half = goOn(stalking, 1, staring);
        expect(half.hunt.speed).toBeGreaterThan(0.3);
        const stopped = goOn(stalking, fastest / slows + 0.1, staring);
        expect(stopped.hunt.speed).toBe(0);
        expect(stopped.metres).toBeGreaterThan(0.8);
        expect(stopped.metres).toBeLessThan(2.4);
    });

    test('goes on once they look away, though still in the corner of their eye', () => {
        const held = goOn(stalking, 4, staring).hunt;
        expect(goOn(held, huntConfig.hesitates * 0.8, { seen: true }).hunt.speed).toBe(0);
        expect(goOn(held, 3, { seen: true }).hunt.speed).toBeGreaterThan(0.5);
    });

    test('turns to stone for good under a long stare, its eyes going out', () => {
        const held = goOn(stalking, 5, staring).hunt;
        expect(held.state).toBe('hunting');
        expect(eyesOf(held)).toBeLessThan(eyesOf(stalking));
        const stone = goOn(held, huntConfig.holds, staring).hunt;
        expect(stone.state).toBe('stone');
        expect(eyesOf(stone)).toBe(0);
        expect(goOn(stone, 20, { distance: 1 }).hunt).toMatchObject({ state: 'stone', speed: 0 });
    });

    test('is only stopped, never turned to stone, by a stare from far off', () => {
        const far = { ...staring, distance: huntConfig.holdsWithin + 1 };
        const { state, speed, watchedFor } = goOn(stalking, huntConfig.holds * 4, far).hunt;
        expect([state, speed, watchedFor]).toEqual(['hunting', 0, 0]);
    });

    test('forgets a stare that was broken off', () => {
        const held = goOn(stalking, 5, staring).hunt;
        expect(goOn(held, 30, { distance: 6 }).hunt.watchedFor).toBe(0);
    });

    test('catches them by moving, even while it is stopping, and never once it has', () => {
        expect(advanceHunt(stalking, meeting({ distance: 1.2 })).state).toBe('caught');
        expect(advanceHunt(stalking, meeting({ distance: 1.2, ...staring })).state).toBe('caught');
        const held = goOn(stalking, 3, staring).hunt;
        expect(advanceHunt(held, meeting({ distance: 0.8, ...staring })).state).toBe('hunting');
        expect(advanceHunt(stalking, meeting({ distance: 1.2, reaches: false })).state).toBe('hunting');
    });

    test('gives up where it can come no further, or has lost them', () => {
        const kept = { barred: true, distance: 4 };
        expect(goOn(stalking, huntConfig.patience - 1, kept).hunt.state).toBe('hunting');
        expect(goOn(stalking, huntConfig.patience + 1, kept).hunt.state).toBe('stone');
        expect(advanceHunt(stalking, meeting({ distance: huntConfig.lost + 1 })).state).toBe('lost');
    });

    test('has their eyes shut for about a second and a half', () => {
        const shut = Array.from({ length: 600 }, (_, index) => eyelidsAfter('wolf', index / 100)).filter(
            (open) => open === 0,
        );
        expect(shut.length / 100).toBeCloseTo(huntConfig.caught.dark, 1);
        expect(eyelidsAfter('wolf', 0)).toBe(1);
        expect(eyelidsAfter('wolf', 10)).toBe(1);
    });
});

describe('the goat that hunts', () => {
    const { pace = 0 } = beasts.goat;
    const comes = (hunt: Hunt, seconds: number, changes: Partial<HuntMeeting> = {}) =>
        goOn(hunt, seconds, { pace, ...changes }).hunt;

    test('keeps a pace a little slower than a walk, whatever they do and however they stare', () => {
        expect(pace).toBeLessThan(1.45);
        // Through a tunnel, a little slower than someone crouched.
        expect(beasts.goat.crawls?.pace).toBeLessThan(1.45 * 0.48);
        for (const changes of [{}, staring, { playerSpeed: 2 }, { distance: 30 }])
            expect(comes(huntBegun(), 20, changes)).toMatchObject({ state: 'hunting', speed: pace });
    });

    test('never tires, and is lost only where nobody sees it', () => {
        expect(comes(huntBegun(), huntConfig.longest * 2).state).toBe('hunting');
        const barred = { barred: true, seen: true };
        expect(comes(huntBegun(), huntConfig.patience * 2, barred)).toMatchObject({ state: 'hunting', speed: 0 });
        expect(comes(huntBegun(), huntConfig.patience * 2, { barred: true }).state).toBe('lost');
        expect(comes(huntBegun(), 1, { distance: huntConfig.lost + 1 }).state).toBe('lost');
    });

    test('has whoever it reaches', () => {
        expect(comes(huntBegun(), 2, { distance: huntConfig.reach }).state).toBe('caught');
    });

    test('wakes from no statue', () => {
        expect(wakingCut('hellStatue', 'hell')).toBeUndefined();
        expect(wakingCut('basalt', 'winter')).toEqual({ stone: 'basalt', breed: 'watchful' });
    });
});
