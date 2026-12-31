import { describe, expect, test, vi } from 'vitest';
import type { UneasySound } from '../../audio/AudioEngine';
import { dreamerConfig } from '../../design/dreamer';
import { darkBehind } from '../../design/followingDark';
import { huntBegun, huntConfig, overAfter } from '../../design/huntingBeasts';
import { moodConfig } from '../../design/moods';
import type { LearntReactions } from '../../design/reactions';
import { isHaunted, pressureOf, type UneaseKind, uneaseConfig } from '../../design/unease';
import { SeededRandom } from '../../shared/random';
import { moods } from '../../types/moods';
import { Unease, type UneaseCounts, type UneaseHooks, type UneaseState } from '../Unease';

/** Hooks that write down what the director asks for. */
const recorder = (
    options: {
        doors?: boolean;
        glimpses?: boolean;
        muffled?: boolean;
        wolves?: boolean;
        drowned?: boolean;
        doorDistance?: number;
    } = {},
) => {
    const log = {
        sounds: [] as UneasySound[],
        hushes: [] as number[],
        steps: 0,
        doors: 0,
        locks: 0,
        glimpses: 0,
        tries: 0,
        lookedAt: false,
        hunts: 0,
        calledOff: 0,
        floods: 0,
        wolf: undefined as ReturnType<UneaseHooks['hunting']>,
    };
    const hooks: UneaseHooks = {
        sound: (sound) => {
            log.sounds.push(sound);
            return !options.muffled;
        },
        hush: (level) => log.hushes.push(level),
        step: () => log.steps++,
        shutDoorBehind: (lock) => {
            log.tries++;
            if (options.doors) log.doors++;
            if (options.doors && lock) log.locks++;
            return options.doors ? { distance: options.doorDistance ?? 5, seconds: 1 } : undefined;
        },
        glimpse: () => {
            if (options.glimpses) log.glimpses++;
            return !!options.glimpses;
        },
        glimpseLookedAt: () => log.lookedAt,
        hunt: () => {
            if (options.wolves) log.hunts++;
            return !!options.wolves;
        },
        hunting: () => log.wolf,
        flood: () => {
            if (options.drowned) log.floods++;
            return !!options.drowned;
        },
        callOff: () => log.calledOff++,
    };
    return { hooks, log };
};

const frame = (state: Partial<UneaseState> = {}): UneaseState => ({
    deltaSeconds: 1 / 30,
    place: '0,0',
    mood: 'eerie',
    pressure: 1,
    haunted: false,
    active: true,
    held: false,
    moving: true,
    running: false,
    resting: false,
    yaw: 0,
    position: [0, 0],
    velocity: [0, -1.5],
    roofed: true,
    beastsBehind: [],
    fleeing: 0,
    warned: false,
    darkWaits: false,
    ...state,
});

/** Runs the director for `seconds`, returning the kinds of moment that played, in order, one for each moment. */
const run = (unease: Unease, seconds: number, state: Partial<UneaseState> = {}) => {
    const kinds: UneaseKind[] = [];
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
            expect(pressureOf(zone, 'bedroom', true, 1, 'creepy')).toBe(0);
    });

    test('presses harder in burrows, in dead ends and where the world frays', () => {
        const hall = pressureOf('spa', 'grandPool', false, 0, 'eerie');
        expect(pressureOf('spa', 'floodedCulverts', false, 0, 'eerie')).toBeGreaterThan(hall * 2);
        expect(pressureOf('spa', 'grandPool', true, 0, 'eerie')).toBeGreaterThan(hall);
        expect(pressureOf('spa', 'grandPool', false, 1, 'eerie')).toBeGreaterThan(hall);
    });

    test('presses only where the mood is uneasy, and harder where it is creepy than eerie', () => {
        for (const mood of ['serene', 'dreamy', 'hopeful', 'lonely'] as const)
            expect(pressureOf('sewer', 'sewerChannel', true, 1, mood)).toBe(0);
        const eerie = pressureOf('sewer', 'sewerChannel', false, 0, 'eerie');
        expect(eerie).toBeGreaterThan(0);
        expect(pressureOf('sewer', 'sewerChannel', false, 0, 'creepy')).toBeGreaterThan(eerie);
    });
});

describe('isHaunted', () => {
    test('marks the same places every time, more of them the harder they press', () => {
        const places = Array.from({ length: 400 }, (_, x) => ({ x, z: 7 }));
        const haunted = (pressure: number) => places.filter((place) => isHaunted(3, place, pressure)).length;
        expect(haunted(0)).toBe(0);
        expect(haunted(1)).toBe(haunted(1));
        expect(haunted(2)).toBeGreaterThan(haunted(1));
        expect(haunted(1)).toBeGreaterThan(0);
    });
});

describe('uneaseConfig', () => {
    test('every uneasy mood has moments to play, and every moment plays in some uneasy mood', () => {
        const uneasy = moods.filter((mood) => moodConfig.traits[mood].unease > 0);
        for (const mood of uneasy)
            expect(Object.values(uneaseConfig.kinds).some((kind) => kind.moods.includes(mood))).toBe(true);
        // The wolf and the goat come in any mood, to whoever has walked past them.
        const { wolf, goat, wreck, ...drawn } = uneaseConfig.kinds;
        expect([wolf.weight, goat.weight, wreck.weight]).toEqual([0, 0, 0]);
        for (const kind of Object.values(drawn)) expect(kind.moods.some((mood) => uneasy.includes(mood))).toBe(true);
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
        expect(run(new Unease(hooks), 600, { pressure: 50, held: true })).toEqual([]);
        expect(run(new Unease(hooks, { only: 'knock' }), 60, { held: true })).toEqual([]);
    });

    test('comes once settled where the place presses, and rests between moments', () => {
        const { hooks, log } = recorder({ doors: true, glimpses: true });
        const unease = new Unease(hooks);
        const kinds = run(unease, uneaseConfig.settleSeconds + 600, { pressure: 50 });
        expect(kinds.length).toBeGreaterThan(1);
        // At most one moment for every shortest rest between them, over the time after settling.
        expect(kinds.length).toBeLessThanOrEqual(Math.ceil(600 / uneaseConfig.cooldown[0]) + 1);
        // Whatever drained the sound gave it back, once the moment still playing is cut short.
        unease.update(frame({ active: false }));
        if (log.hushes.length) expect(log.hushes[log.hushes.length - 1]).toBe(1);
    });

    test('plays only moments fit for the mood, and none in a calm one', () => {
        const { hooks } = recorder({ doors: true, glimpses: true });
        const seconds = uneaseConfig.settleSeconds + 900;
        expect(run(new Unease(hooks), seconds, { pressure: 50, mood: 'serene' })).toEqual([]);
        const kinds = run(new Unease(hooks), seconds, { pressure: 50, mood: 'menacing' });
        expect(kinds.length).toBeGreaterThan(0);
        for (const kind of kinds) expect(uneaseConfig.kinds[kind].moods).toContain('menacing');
    });

    test('plays a moment kept rare no more times in a world than it may, counting on from the save', () => {
        const { hooks } = recorder({ doors: true, glimpses: true });
        const counts: UneaseCounts = { runner: uneaseConfig.kinds.runner.times };
        const kinds = run(new Unease(hooks, { counts }), uneaseConfig.settleSeconds + 3000, {
            pressure: 50,
            mood: 'menacing',
        });
        expect(kinds).not.toContain('runner');
        expect(kinds.filter((kind) => kind === 'swell').length).toBeLessThanOrEqual(
            uneaseConfig.kinds.swell.times ?? 0,
        );
        // What played was counted into the save's record.
        expect(Object.keys(counts).length).toBeGreaterThan(1);
    });

    test('sets a moment off on walking into a haunted place, but not on staying there', () => {
        const { hooks } = recorder();
        const unease = new Unease(hooks);
        const quiet = { pressure: 1e-9, haunted: true };
        expect(run(unease, uneaseConfig.settleSeconds + 1, quiet)).toEqual([]);
        unease.update(frame({ ...quiet, place: '1,0' }));
        expect(unease.playing).toBeDefined();
    });

    test('leaves the picture as it was once a moment is over', () => {
        const { hooks } = recorder();
        const unease = new Unease(hooks, { only: 'brownout' });
        let dimmed = false;
        for (let t = 0; t < 20; t += 1 / 30) {
            const effects = unease.update(frame());
            if (effects.power < 0.5) dimmed = true;
        }
        expect(dimmed).toBe(true);
        expect(unease.update(frame())).toEqual({ power: 1, dread: 0 });
    });

    test('brings the dark up on someone who runs, blacks out, and gives the light back', () => {
        const { hooks, log } = recorder();
        const unease = new Unease(hooks, { only: 'dark' });
        const seen = { front: false, black: 0 };
        const running = { running: true, velocity: [0, -2.2] as [number, number] };
        for (let t = 0; t < 60 && !(seen.black && !unease.playing); t += 1 / 30) {
            const { front, blackout = 0 } = unease.update(frame(running));
            if (front) seen.front = true;
            seen.black = Math.max(seen.black, blackout);
        }
        expect(seen).toEqual({ front: true, black: 1 });
        expect(unease.playing).toBeUndefined();
        expect(unease.update(frame())).toEqual({ power: 1, dread: 0 });
        expect(log.hushes).toContain(0);
        expect(log.hushes.at(-1)).toBe(1);
    });

    test('counts the dark only once it could be noticed, or has turned back unnoticed again and again', () => {
        const { hooks } = recorder();
        const counts: UneaseCounts = {};
        const unease = new Unease(hooks, { counts, only: 'dark' });
        const setOut = () => {
            for (let t = 0; t < 60 && unease.playing !== 'dark'; t += 1 / 30) unease.update(frame());
            expect(unease.playing).toBe('dark');
        };
        const standStill = () => run(unease, 20, { moving: false, velocity: [0, 0] });
        for (let time = 1; time < uneaseConfig.dark.unnoticed; time++) {
            setOut();
            standStill();
            expect(unease.playing).toBeUndefined();
            expect(counts.dark).toBeUndefined();
        }
        setOut();
        standStill();
        expect(counts.dark).toBe(1);

        setOut();
        expect(counts.dark).toBe(1);
        run(unease, 20);
        expect(counts.dark).toBe(2);
    });

    test('says how the dark takes the player, and whether it may yet come', () => {
        const unease = new Unease(recorder().hooks, { counts: { dark: 1 } });
        expect(unease.darkMayCome).toBe(true);
        expect(new Unease(recorder().hooks, { counts: { dark: 2 } }).darkMayCome).toBe(false);

        const dark = new Unease(recorder().hooks, { only: 'dark' });
        run(dark, 8);
        const early = dark.update(frame()).dark;
        expect(early?.state).toBe('coming');
        expect(early?.noticedIn).toBeGreaterThan(5);
        run(dark, 15);
        expect(dark.update(frame()).dark).toEqual({ state: 'coming', noticedIn: 0 });
        run(dark, uneaseConfig.dark.patienceWarned + 0.2, { moving: false, velocity: [0, 0], warned: true });
        expect(dark.update(frame({ moving: false, velocity: [0, 0] })).dark?.state).toBe('withdrawing');
    });

    test('keeps the dark away until it was seen taking the statue', () => {
        const counts: UneaseCounts = {};
        run(new Unease(recorder().hooks, { counts }), 6000, { mood: 'menacing', darkWaits: true });
        expect(counts.dark).toBeUndefined();
        run(new Unease(recorder().hooks, { counts }), 6000, { mood: 'menacing' });
        expect(counts.dark).toBeGreaterThan(0);
    });

    test('has the dark go on from where it stands, there in full at once, and driven off by walking into it', () => {
        const [counts, reactions]: [UneaseCounts, LearntReactions] = [{}, {}];
        const unease = new Unease(recorder().hooks, { counts, reactions });
        const dark = { ...darkBehind([0, 1]), gap: 4 };
        unease.follow(dark);
        expect(unease.update(frame({ moving: false, velocity: [0, 0] })).front).toMatchObject({ strength: 1 });
        const towards = { velocity: [0, -1.5] as [number, number] };
        run(unease, uneaseConfig.dark.faced + 0.1, towards);
        expect(unease.update(frame(towards)).dark).toMatchObject({ state: 'withdrawing', faced: true });
        run(unease, 15);
        expect(unease.playing).toBeUndefined();
        expect({ counts, reactions }).toEqual({ counts: {}, reactions: {} });
    });

    test('learns nothing of the dark from someone who stops before a raised palm', () => {
        const stopped = (warned: boolean) => {
            const reactions: LearntReactions = {};
            const unease = new Unease(recorder().hooks, { reactions, only: 'dark' });
            run(unease, 24);
            run(unease, 20, { moving: false, velocity: [0, 0], warned });
            return reactions.dark;
        };
        expect(stopped(true)).toBeUndefined();
        expect(stopped(false)?.froze).toBeGreaterThan(0);
    });

    test('keeps the dark to roofed places, and to someone on the move', () => {
        const elsewhere = new Unease(recorder().hooks, { only: 'dark' });
        expect(run(elsewhere, 20, { roofed: false })).toEqual([]);
        expect(run(elsewhere, 20, { moving: false })).toEqual([]);
        run(elsewhere, 10);
        expect(elsewhere.playing).toBe('dark');
        // Out under the sky it draws off.
        run(elsewhere, 8, { roofed: false });
        expect(elsewhere.playing).toBeUndefined();
    });

    test('the sea comes back only where some stands and has room to rise, and is over once it has risen', () => {
        const dry = recorder();
        expect(run(new Unease(dry.hooks, { only: 'flood' }), 60)).toEqual([]);
        const wet = recorder({ drowned: true });
        expect(run(new Unease(wet.hooks, { only: 'flood' }), 26)).toEqual(['flood']);
        expect(wet.log.floods).toBe(1);
    });

    test('keeps pace with the player, and stops when they turn round to look', () => {
        const { hooks, log } = recorder();
        const unease = new Unease(hooks, { only: 'follower' });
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
        const unease = new Unease(hooks, { only: 'doorShut' });
        expect(run(unease, 20)).toEqual([]);
        // It looks for a door now and then, not every frame.
        expect(log.tries).toBeLessThanOrEqual(4);
        const open = recorder({ doors: true });
        expect(run(new Unease(open.hooks, { only: 'doorShut' }), 20)).toEqual(['doorShut']);
        expect(open.log.doors).toBe(1);
        expect(log.doors).toBe(0);
    });

    test('the harder the dreamer flees, the oftener a door shuts behind them, and at the last it stays shut', () => {
        // Seeded, so the moments drawn are the same on every run.
        const random = new SeededRandom(7);
        vi.spyOn(Math, 'random').mockImplementation(() => random.next());
        const shareOfDoors = (fleeing: number) => {
            const kinds = run(new Unease(recorder({ doors: true, glimpses: true }).hooks), 4 * 3600, { fleeing });
            return kinds.filter((kind) => kind === 'doorShut').length / kinds.length;
        };
        expect(shareOfDoors(3)).toBeGreaterThan(2 * shareOfDoors(0));

        const locking = (fleeing: number) => {
            const { hooks, log } = recorder({ doors: true });
            run(new Unease(hooks, { only: 'doorShut' }), 20, { fleeing });
            return log.locks;
        };
        expect(locking(dreamerConfig.fleeing.locksFrom - 1)).toBe(0);
        expect(locking(dreamerConfig.fleeing.locksFrom)).toBe(1);
        vi.restoreAllMocks();
    });
});

describe('what the dream learns', () => {
    /** Tries out one `kind` of moment, the player walking until it starts and then as `after`. */
    const tried = (
        kind: UneaseKind,
        after: Partial<UneaseState>,
        options: Parameters<typeof recorder>[0] & { before?: Partial<UneaseState> } = {},
    ) => {
        const reactions: LearntReactions = {};
        const { hooks, log } = recorder({ doors: true, glimpses: true, ...options });
        const unease = new Unease(hooks, { only: kind, reactions });
        while (!unease.playing) unease.update(frame(options.before));
        return { reactions, log, unease, go: (seconds: number) => run(unease, seconds, after) };
    };
    const met = (reactions: LearntReactions, kind: UneaseKind) => Object.keys(reactions[kind] ?? {});

    test('reads looking back, stopping short, running and walking on', () => {
        for (const [after, reaction] of [
            [{ yaw: Math.PI }, 'turned'],
            [{ moving: false }, 'froze'],
            [{ running: true }, 'ran'],
            [{}, 'ignored'],
        ] as const) {
            const { reactions, unease, go } = tried('knock', after);
            run(unease, 0.3);
            go(8);
            expect(met(reactions, 'knock')).toEqual([reaction]);
        }
    });

    test('takes nothing from someone already still, and no run from someone already running', () => {
        const still = tried('knock', { moving: false }, { before: { moving: false } });
        still.go(8);
        expect(still.reactions).toEqual({});
        const running = tried('knock', { running: true }, { before: { running: true } });
        running.go(8);
        expect(met(running.reactions, 'knock')).toEqual(['ignored']);
    });

    test('waits until a sound can be made out', () => {
        const { reactions, unease, go } = tried('swell', {});
        // Stopping before the swell can be heard is no answer to it.
        run(unease, 1.5, { moving: false });
        expect(reactions).toEqual({});
        go(18);
        expect(met(reactions, 'swell')).toHaveLength(1);
    });

    test('learns nothing from what the player may never have noticed', () => {
        for (const [kind, options] of [
            ['doorShut', { doorDistance: 14 }],
            ['glimpse', {}],
            ['breath', { muffled: true }],
        ] as const) {
            const { reactions, go } = tried(kind, {}, options);
            go(15);
            expect(reactions).toEqual({});
        }
        const near = tried('doorShut', {});
        near.go(10);
        expect(met(near.reactions, 'doorShut')).toEqual(['ignored']);
        const seen = tried('glimpse', {});
        seen.log.lookedAt = true;
        seen.go(1);
        expect(met(seen.reactions, 'glimpse')).toEqual(['turned']);
    });

    test('reads nothing from a player at rest', () => {
        const { reactions, go } = tried('knock', { moving: false, resting: true });
        go(10);
        expect(reactions).toEqual({});
    });

    test('never plays a kind twice running where another fits', () => {
        const kinds = run(new Unease(recorder({ doors: true, glimpses: true }).hooks), 4 * 3600, { pressure: 50 });
        expect(kinds.length).toBeGreaterThan(20);
        expect(kinds.some((kind, index) => kind === kinds[index - 1])).toBe(false);
    });

    test('goes quiet for a player who keeps looking back, but not for ever', () => {
        // Seeded, so the rests drawn are the same on every run.
        const random = new SeededRandom(7);
        vi.spyOn(Math, 'random').mockImplementation(() => random.next());
        const unease = new Unease(recorder({ doors: true, glimpses: true }).hooks);
        // Walks on, looking over a shoulder every ten seconds.
        const nextMoment = (watchful: boolean) => {
            let seconds = 0;
            while (unease.playing) unease.update(frame({ pressure: 1000 }));
            for (; !unease.playing && seconds < 1000; seconds += 1 / 30)
                unease.update(frame({ pressure: 1000, yaw: watchful && seconds % 10 < 1 ? Math.PI : 0 }));
            return seconds;
        };
        nextMoment(false);
        const [shortest, longest] = uneaseConfig.cooldown;
        const { longestHold } = uneaseConfig.reactions.wariness;
        const held = nextMoment(true);
        expect(held).toBeGreaterThan(shortest + longestHold - 20);
        expect(held).toBeLessThan(longest + longestHold + 5);
        expect(nextMoment(false)).toBeLessThan(longest + 5);
        vi.restoreAllMocks();
    });
});

describe('the beasts that hunt', () => {
    const past = { beastsBehind: [{ key: '0,0:0', beast: 'wolf' as const }] };
    const { leaps, shuts, dark } = huntConfig.caught;
    const hunting = (distance: number) => ({ hunt: huntBegun(), distance });

    test('comes only to someone who has walked past one, and only so often', () => {
        const alone = recorder({ wolves: true });
        expect(run(new Unease(alone.hooks), 3600, { pressure: 50 })).not.toContain('wolf');
        const { hooks, log } = recorder({ wolves: true });
        const counts: UneaseCounts = {};
        const unease = new Unease(hooks, { counts });
        for (let passed = 0; passed < 200; passed++)
            run(unease, 60, { beastsBehind: [{ key: `0,0:${passed}`, beast: 'wolf' }] });
        expect(log.hunts).toBe(uneaseConfig.kinds.wolf.times);
        expect(counts.wolf).toBe(uneaseConfig.kinds.wolf.times);
    });

    test('wakes for certain the first time, in any mood, once the player has settled in', () => {
        const { hooks, log } = recorder({ wolves: true });
        const unease = new Unease(hooks);
        const serene = { ...past, mood: 'serene' as const };
        run(unease, huntConfig.wakes.settles - 1, serene);
        expect(log.hunts).toBe(0);
        run(unease, 2, serene);
        expect(log.hunts).toBe(1);
    });

    test('is the goat once it has come near of itself, after what plays, or at once where it has caught them', () => {
        const { hooks, log } = recorder({ wolves: true });
        const unease = new Unease(hooks, { only: 'hush' });
        run(unease, 8);
        expect(unease.playing).toBe('hush');
        log.wolf = hunting(6);
        unease.update(frame({ stalked: { by: 'goat', how: 'near' } }));
        expect(unease.playing).toBe('hush');
        log.wolf = { hunt: { ...huntBegun(), state: 'caught', seconds: leaps + shuts }, distance: 1 };
        unease.update(frame({ stalked: { by: 'goat', how: 'caught' } }));
        expect(unease.update(frame({ stalked: { by: 'goat', how: 'caught' } })).eyesOpen).toBe(0);
        expect(unease.playing).toBe('goat');
        log.wolf = undefined;
        unease.update(frame());
        expect(unease.playing).toBeUndefined();
    });

    test('sleeps on beside someone standing still, and keeps trying where it cannot come yet', () => {
        const { hooks, log } = recorder({ wolves: true });
        run(new Unease(hooks, { only: 'wolf' }), 30, { ...past, moving: false });
        expect(log.hunts).toBe(0);
        const shut = recorder();
        const tries: string[] = [];
        const unease = new Unease({ ...shut.hooks, hunt: (_, key) => tries.push(key) > 3 }, { only: 'wolf' });
        run(unease, 12, past);
        expect(tries).toEqual(['0,0:0', '0,0:0', '0,0:0', '0,0:0']);
    });

    test('quietens the place as it nears, and gives it back once it is stone', () => {
        const { hooks, log } = recorder({ wolves: true });
        const unease = new Unease(hooks, { only: 'wolf' });
        log.wolf = hunting(14);
        run(unease, 7, past);
        expect(unease.playing).toBe('wolf');
        expect(log.hushes).toEqual([]);
        log.wolf = hunting(2);
        expect(unease.update(frame(past)).dread).toBeGreaterThan(0.2);
        expect(log.hushes.at(-1)).toBeLessThan(0.6);
        log.wolf = { hunt: { ...huntBegun(), state: 'stone' }, distance: 2 };
        unease.update(frame(past));
        expect(unease.playing).toBeUndefined();
        expect(log.hushes.at(-1)).toBe(1);
    });

    test('shuts their eyes on catching them, and opens them again', () => {
        const { hooks, log } = recorder({ wolves: true });
        const unease = new Unease(hooks, { only: 'wolf' });
        log.wolf = hunting(2);
        run(unease, 7, past);
        const eyesAt = (seconds: number) => {
            log.wolf = { hunt: { ...huntBegun(), state: 'caught', seconds }, distance: 1 };
            return unease.update(frame(past)).eyesOpen;
        };
        expect(eyesAt(0)).toBe(1);
        expect(eyesAt(leaps + shuts)).toBe(0);
        expect(eyesAt(leaps + shuts + dark * 0.9)).toBe(0);
        expect(eyesAt(overAfter - 0.05)).toBeGreaterThan(0.9);
        log.wolf = undefined;
        expect(unease.update(frame(past)).eyesOpen).toBeUndefined();
        expect(unease.playing).toBeUndefined();
    });

    test('is called off when the player pauses', () => {
        const { hooks, log } = recorder({ wolves: true });
        const unease = new Unease(hooks, { only: 'wolf' });
        log.wolf = hunting(8);
        run(unease, 7, past);
        unease.update(frame({ ...past, active: false }));
        expect(log.calledOff).toBe(1);
    });
});
