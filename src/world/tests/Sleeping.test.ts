import { freshDreamer, leaningOf, strangeningOf } from '../../design/dreamer';
import { insistenceOf, knockConfig } from '../../design/knocking';
import { calls, dreadedMood, sleepingConfig } from '../../design/sleeping';
import type { Door } from '../../types/doors';
import type { Dreamer } from '../../types/dreamer';
import type { Vec2 } from '../../types/geometry';
import { moods } from '../../types/moods';
import { type Rested, type Sleep, type Sleepers, Sleeping, type SleepingState } from '../Sleeping';

const step = 0.1;
const bed: Rested = { key: 'bed', at: [0, 0], lies: true };
const other: Rested = { key: 'other', at: [200, 0], lies: true };
const bench: Rested = { key: 'bench', at: [0, 0], lies: false };
const door = { key: 'h:0,0', center: [3, 0] } as unknown as Door;

/** Someone in the dream, a bed to lie down in and a door to it, and all that is done to them. */
const sleeper = (dreamer: Dreamer = freshDreamer(), only?: 'carried' | 'called') => {
    const log: { knocks: number[]; chairs: number[]; bangs: number; bangAt?: number } = {
        knocks: [],
        chairs: [],
        bangs: 0,
    };
    let seconds = 0;
    const sleeping = new Sleeping(
        dreamer,
        {
            knock: (_, at) => log.knocks.push(at),
            stand: (chairs) => log.chairs.push(chairs),
            bang: () => {
                log.bangs++;
                log.bangAt = seconds;
            },
        },
        only,
    );
    const live = (length: number, state: Partial<SleepingState> = {}): Rested | undefined => {
        for (let passed = 0; passed < length; passed += step) {
            seconds += step;
            const asleep = sleeping.update({
                deltaSeconds: step,
                rest: bed,
                position: [0, 0],
                looks: false,
                disturbed: false,
                ...state,
            });
            if (asleep) return asleep;
        }
        return undefined;
    };
    const world: Sleepers<string> = { far: () => ({ place: 'far off', key: other.key }), door: () => door };
    /** Falls asleep in `rest`, and wakes. */
    const sleep = (rest: Rested = bed, around: Partial<Sleepers<string>> = {}): Sleep<string> => {
        expect(live(200, { rest, position: rest.at })).toEqual(rest);
        const slept = sleeping.sleep(rest, { ...world, ...around });
        sleeping.wake(slept.kind);
        return slept;
    };
    return { sleeping, dreamer, log, live, sleep, now: () => seconds };
};

describe('drifting off', () => {
    test('comes over someone lying down, their lids sinking first', () => {
        const { sleeping, live } = sleeper();
        expect(live(sleepingConfig.drowsy.lying.comesOver - 1)).toBeUndefined();
        expect(sleeping.eyesOpen).toBe(1);
        expect(live(sleepingConfig.drowsy.lying.asleepBy)).toEqual(bed);
    });

    test('comes over someone sitting only if they stare a long while and look nowhere else', () => {
        const { live } = sleeper();
        for (let look = 0; look < 60; look++) {
            expect(live(4, { rest: bench })).toBeUndefined();
            expect(live(step, { rest: bench, looks: true })).toBeUndefined();
        }
        expect(live(sleepingConfig.drowsy.sitting.comesOver, { rest: bench })).toBeUndefined();
        expect(live(sleepingConfig.drowsy.sitting.asleepBy, { rest: bench })).toEqual(bench);
    });

    test('never comes over someone up, or kept awake', () => {
        const { sleeping, live } = sleeper();
        expect(live(300, { rest: undefined })).toBeUndefined();
        expect(live(300, { disturbed: true })).toBeUndefined();
        expect(sleeping.eyesOpen).toBe(1);
    });

    test('is over as soon as they get up', () => {
        const { sleeping, live } = sleeper();
        live(sleepingConfig.drowsy.lying.asleepBy - 2);
        live(step, { rest: undefined });
        expect(sleeping.eyesOpen).toBe(1);
        expect(sleeping.heard).toBe(1);
    });
});

describe('the first sleep in a bed', () => {
    test('carries them on, and their eyes open there', () => {
        const { sleeping, dreamer, live, sleep } = sleeper();
        expect(sleep()).toEqual({ kind: 'carried', to: 'far off' });
        expect(dreamer.slept).toEqual({ beds: [bed.key, other.key], carried: 1 });
        expect(sleeping.eyesOpen).toBe(0);
        live(sleepingConfig.wakes + 1, { rest: other, position: other.at });
        expect(sleeping.eyesOpen).toBe(1);
        expect(sleeping.isCalled).toBe(false);
    });

    test('carries them only so many times in a world, and then is only sleep', () => {
        const { dreamer, live, sleep } = sleeper();
        const beds = Array.from({ length: 5 }, (_, index): Rested => ({ key: `bed ${index}`, at: [0, 0], lies: true }));
        const slept = beds.map((each) => sleep(each).kind);
        const { times } = sleepingConfig.carries;
        expect(slept).toEqual(beds.map((_, index) => (index < times ? 'carried' : 'dreamless')));
        expect(dreamer.slept?.carried).toBe(times);
        // Once slept in for nothing, the same bed asks for no more until they have got up.
        expect(live(200, { rest: beds[4] })).toBeUndefined();
    });

    test('is only sleep where there is nowhere to wake', () => {
        const { dreamer, sleep } = sleeper();
        expect(sleep(bed, { far: () => undefined })).toEqual({ kind: 'dreamless' });
        expect(dreamer.slept).toEqual({ beds: [bed.key], carried: 0 });
    });

    test('makes the dream stranger ahead', () => {
        const { dreamer, sleep } = sleeper();
        const before = strangeningOf(dreamer).odds;
        sleep();
        expect(strangeningOf(dreamer).odds).toBeGreaterThan(before);
        expect(leaningOf(dreamer).moods.dreamy).toBeGreaterThan(0);
    });
});

/** Someone who has slept in the bed before. */
const known = (): Dreamer => ({ ...freshDreamer(), slept: { beds: [bed.key], carried: 1 } });

describe('going back to a bed they know', () => {
    test('wakes them to a knock, nearer and worse each time they sleep on', () => {
        const { sleeping, log, live, sleep } = sleeper(known());
        for (const [index, call] of calls.entries()) {
            expect(sleep()).toEqual({ kind: 'called', step: index + 1 });
            expect(sleeping.isCalled).toBe(true);
            expect(sleeping.lamps).toBe(call.lamps);
            expect(sleeping.dread).toBe(call.dread);
            live(10);
            expect(log.knocks.at(-1)).toBe(index + 1);
        }
        for (const [index, { level, muffled, lamps, dread, chairs }] of calls.slice(1).entries()) {
            const before = calls[index];
            expect(level).toBeGreaterThan(before.level);
            expect(muffled).toBeGreaterThan(before.muffled);
            expect(lamps).toBeLessThan(before.lamps);
            expect(dread).toBeGreaterThan(before.dread);
            expect(chairs).toBeGreaterThan(before.chairs);
        }
        expect(log.chairs).toEqual(calls.map(({ chairs }) => chairs));
    });

    test('ends in a silence, and then one bang, once and for all', () => {
        const { sleeping, dreamer, log, live, sleep, now } = sleeper(known());
        for (let time = 0; time <= calls.length; time++) sleep();
        const [woke, knocked] = [now(), log.knocks.length];
        live(sleepingConfig.silence - 0.5);
        expect(sleeping.heard).toBe(0);
        expect(log.knocks).toHaveLength(knocked);
        expect(log.bangs).toBe(0);
        live(1);
        expect(log.bangs).toBe(1);
        expect((log.bangAt ?? 0) - woke).toBeCloseTo(sleepingConfig.silence, 0);
        expect(sleeping.lamps).toBe(0);
        expect(dreamer.dreads).toBe(true);
        expect(dreamer.slept?.called).toBe('passed');
        live(sleepingConfig.out + 1, { rest: undefined });
        expect(sleeping.isCalled).toBe(false);
        expect(sleeping.lamps).toBe(sleepingConfig.dreads.lamps);
        live(1);
        expect(sleep().kind).toBe('dreamless');
        expect(log.bangs).toBe(1);
    });

    test('is answered by opening the door, at any step, even in the silence', () => {
        for (let sleeps = 1; sleeps <= calls.length + 1; sleeps++) {
            const { sleeping, dreamer, log, live, sleep } = sleeper(known());
            for (let time = 0; time < sleeps; time++) sleep();
            live(1, { rest: undefined });
            expect(sleeping.opened({ ...door, key: 'another' })).toBe(false);
            expect(sleeping.opened(door)).toBe(true);
            expect(dreamer.slept?.called).toBe('opened');
            expect(dreamer.dreads).toBeUndefined();
            expect(dreamer.knocks).toEqual([{ door: door.key, answer: 'opened' }]);
            expect(sleeping.lamps).toBe(1);
            live(60, { rest: undefined });
            expect(log.bangs).toBe(0);
            expect(log.chairs.at(-1)).toBe(0);
        }
    });

    test('is a door left knocking to whoever walks off without opening it', () => {
        const { sleeping, dreamer, log, live, sleep } = sleeper(known());
        sleep();
        const off: Vec2 = [sleepingConfig.door.leaves + 1, 0];
        live(5, { rest: undefined, position: off });
        expect(sleeping.isCalled).toBe(false);
        expect(dreamer.knocks).toEqual([{ door: door.key, answer: 'passed' }]);
        expect(dreamer.dreads).toBeUndefined();
        expect(log.bangs).toBe(0);
    });

    test('is only sleep where no door is near', () => {
        const { log, sleep } = sleeper(known());
        expect(sleep(bed, { door: () => undefined })).toEqual({ kind: 'dreamless' });
        expect(log.knocks).toEqual([]);
    });
});

describe('someone who slept through it all', () => {
    test('is pressed as hard as the dream presses anyone, and finds every place darker', () => {
        const dreamer: Dreamer = { ...freshDreamer(), dreads: true };
        expect(insistenceOf(dreamer)).toBe(knockConfig.odds.length - 1);
        const { moods: leans } = leaningOf(dreamer);
        expect(leans.eerie).toBeGreaterThan(0);
        expect(leans.creepy).toBeGreaterThan(0);
        for (const mood of moods) expect(['eerie', 'creepy', 'menacing']).toContain(dreadedMood(mood));
    });
});
