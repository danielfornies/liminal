import { describe, expect, test } from 'vitest';
import type { UneasySound } from '../../audio/AudioEngine';
import { pressureOf, uneaseConfig } from '../../design/unease';
import { Unease, type UneaseHooks, type UneaseState } from '../Unease';

/** Hooks that write down what the director asks for. */
const recorder = (options: { doors?: boolean; glimpses?: boolean } = {}) => {
    const log = { sounds: [] as UneasySound[], hushes: [] as number[], steps: 0, doors: 0, glimpses: 0, tries: 0 };
    const hooks: UneaseHooks = {
        sound: (sound) => log.sounds.push(sound),
        hush: (level) => log.hushes.push(level),
        step: () => log.steps++,
        shutDoorBehind: () => {
            log.tries++;
            if (options.doors) log.doors++;
            return !!options.doors;
        },
        glimpse: () => {
            if (options.glimpses) log.glimpses++;
            return !!options.glimpses;
        },
    };
    return { hooks, log };
};

const frame = (state: Partial<UneaseState> = {}): UneaseState => ({
    deltaSeconds: 1 / 30,
    pressure: 1,
    active: true,
    moving: true,
    yaw: 0,
    ...state,
});

/** Runs the director for `seconds`, returning the kinds of moment that played, in order, one for each moment. */
const run = (unease: Unease, seconds: number, state: Partial<UneaseState> = {}) => {
    const kinds: string[] = [];
    let before = unease.playing;
    for (let t = 0; t < seconds; t += 1 / 30) {
        unease.update(frame(state));
        const kind = unease.playing;
        if (kind && !before) kinds.push(kind);
        before = kind;
    }
    return kinds;
};

describe('pressureOf', () => {
    test('leaves home calm', () => {
        for (const zone of ['bedroom', 'realBedroom', 'house'] as const)
            expect(pressureOf(zone, 'bedroom', true, 1)).toBe(0);
    });

    test('presses harder in burrows, in dead ends and where the world frays', () => {
        const hall = pressureOf('spa', 'grandPool', false, 0);
        expect(pressureOf('spa', 'floodedCulverts', false, 0)).toBeGreaterThan(hall * 2);
        expect(pressureOf('spa', 'grandPool', true, 0)).toBeGreaterThan(hall);
        expect(pressureOf('spa', 'grandPool', false, 1)).toBeGreaterThan(hall);
    });
});

describe('Unease', () => {
    test('lets the player settle in first', () => {
        const { hooks } = recorder();
        expect(run(new Unease(hooks), uneaseConfig.settleSeconds - 5, { pressure: 50 })).toEqual([]);
    });

    test('never comes where the place does not press, nor while the player is not free to move', () => {
        const { hooks } = recorder();
        expect(run(new Unease(hooks), 600, { pressure: 0 })).toEqual([]);
        expect(run(new Unease(hooks), 600, { pressure: 50, active: false })).toEqual([]);
    });

    test('comes once settled where the place presses, and rests between moments', () => {
        const { hooks, log } = recorder({ doors: true, glimpses: true });
        const kinds = run(new Unease(hooks), uneaseConfig.settleSeconds + 600, { pressure: 50 });
        expect(kinds.length).toBeGreaterThan(1);
        // At most one moment for every shortest rest between them, over the time after settling.
        expect(kinds.length).toBeLessThanOrEqual(Math.ceil(600 / uneaseConfig.cooldown[0]) + 1);
        // Whatever drained the sound gave it back.
        if (log.hushes.length) expect(log.hushes[log.hushes.length - 1]).toBe(1);
    });

    test('leaves the picture as it was once a moment is over', () => {
        const { hooks } = recorder();
        const unease = new Unease(hooks, 'brownout');
        let dimmed = false;
        for (let t = 0; t < 20; t += 1 / 30) {
            const effects = unease.update(frame());
            if (effects.power < 0.5) dimmed = true;
        }
        expect(dimmed).toBe(true);
        expect(unease.update(frame())).toEqual({ power: 1, dread: 0 });
    });

    test('keeps pace with the player, and stops when they turn round to look', () => {
        const { hooks, log } = recorder();
        const unease = new Unease(hooks, 'follower');
        run(unease, 7);
        expect(unease.playing).toBe('follower');
        unease.heardStep('tile', 0.6);
        unease.heardStep('tile', 0.6);
        expect(log.steps).toBe(2);
        unease.update(frame({ yaw: Math.PI }));
        expect(unease.playing).toBeUndefined();
    });

    test('plays nothing that needs a door or a view where there is none, and tries later', () => {
        const { hooks, log } = recorder();
        const unease = new Unease(hooks, 'doorShut');
        expect(run(unease, 20)).toEqual([]);
        // It looks for a door now and then, not every frame.
        expect(log.tries).toBeLessThanOrEqual(4);
        const open = recorder({ doors: true });
        expect(run(new Unease(open.hooks, 'doorShut'), 20)).toEqual(['doorShut']);
        expect(open.log.doors).toBe(1);
        expect(log.doors).toBe(0);
    });
});
