import { describe, expect, test } from 'vitest';
import type { DreamerPose } from '../../construction/props/dreamer/poses';
import type { DreamerState } from '../../construction/props/dreamer/slips';
import { freshStatue, pieceLost, stateFound } from '../../design/dreamerStatue';
import type { FollowingDark } from '../../design/followingDark';
import { inTheDark, saved, takenConfig } from '../../design/takenByDark';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Standing, StatueMemory } from '../../types/statue';
import type { ChunkCoordinates, ZoneId } from '../../types/world';
import { type Hall, hallAhead } from '../hallAhead';
import { TakenByDark, type TakenEffects, type TakenState } from '../TakenByDark';

const deltaSeconds = 1 / 60;
/** A hall 20 metres long, running from the player towards -z. */
const longHall: Hall = {
    from: [0, 0],
    direction: [0, -1],
    places: Array.from({ length: 48 }, (_, index): Vec3 => [0, 0, -(1 + index * 0.4)]),
};

/** The scene in a hall, with what the player sees of it set by hand, and everything that happens written down. */
const scene = (memory: StatueMemory = freshStatue(), playedSeconds = 1e5) => {
    const world = {
        hall: longHall as Hall | undefined,
        inView: true,
        stood: [] as { pose: DreamerPose; standing: Standing; state: DreamerState }[],
        left: 0,
        /** Whether it ever came or moved with the picture lit, in view, and its eyes not shut. */
        changedInSight: false,
        followed: undefined as FollowingDark | undefined,
    };
    let last: TakenEffects = { blackout: 0 };
    const taken = new TakenByDark(
        memory,
        {
            prepare: () => {},
            isReady: () => true,
            findHall: () => world.hall,
            floorNear: ([x, z]) => [x, 0, z],
            isSeen: () => world.inView,
            couldBeSeen: () => world.inView,
            isNearView: () => world.inView,
            arrive: (pose, standing, state) => {
                const isInTheDark = pose === inTheDark && !taken.opensEyes;
                world.stood.push({ pose, standing, state });
                // It is black in the frame it changes in, and in the one before it was all but black or it is in the dark.
                if (world.inView && !isInTheDark) changes.push(world.stood.length);
            },
            leave: () => {
                world.left++;
            },
            clunk: () => {},
            sigh: () => {},
            hush: () => {},
            follow: (dark) => {
                world.followed = dark;
            },
        },
        playedSeconds,
    );
    const changes: number[] = [];
    const step = (state: Partial<TakenState> = {}): TakenEffects => {
        const before = changes.length;
        last = taken.update({
            deltaSeconds,
            active: true,
            busy: false,
            position: [0, 0],
            running: false,
            ...state,
        });
        if (changes.length > before && last.blackout < 1) world.changedInSight = true;
        return last;
    };
    const run = (seconds: number, state: Partial<TakenState> = {}): TakenEffects => {
        for (let t = 0; t < seconds; t += deltaSeconds) step(state);
        return last;
    };
    /** Looks on until the dark goes on after the player. */
    const untilFollowed = (): FollowingDark => {
        for (let t = 0; t < 60 && !world.followed; t += deltaSeconds) step();
        if (!world.followed) throw new Error('The dark never came');
        return world.followed;
    };
    return { world, taken, memory, step, run, untilFollowed, lastSeen: () => last };
};

const coming: Partial<TakenState> = {
    dark: { state: 'coming', noticedIn: 0 },
    front: { heading: [0, 1], edge: -3.2, strength: 1 },
};

describe('the dark taking the statue', () => {
    test('waits until it is due, and for a hall', () => {
        const early = scene(freshStatue(), 0);
        early.run(takenConfig.due[0] - 5);
        expect(early.taken.plays).toBe(false);
        early.run(takenConfig.due[1] - takenConfig.due[0] + 10);
        expect(early.world.stood.length).toBeGreaterThan(0);
        const nowhere = scene();
        nowhere.world.hall = undefined;
        nowhere.run(120);
        expect(nowhere.taken.plays).toBe(false);
    });

    test('brings it nearer in the black of each blink alone, until the dark has it and comes on', () => {
        const { world, memory, untilFollowed, lastSeen } = scene();
        const dark = untilFollowed();
        // No frame between its coming for the statue and its going on after them is without it.
        expect(lastSeen().front).toBeDefined();
        expect(world.stood.map(({ pose }) => pose)).toEqual(takenConfig.stands.map(({ pose }) => pose));
        const distances = world.stood.map(({ standing: { feet } }) => -feet[2]);
        expect([...distances].sort((a, b) => b - a)).toEqual(distances);
        expect(distances.at(-1)).toBeGreaterThanOrEqual(takenConfig.nearest - 0.6);
        expect(world.changedInSight).toBe(false);
        expect(memory.taken).toBe(true);
        expect(dark.heading[1]).toBeCloseTo(1);
        expect(dark.gap).toBeGreaterThan(2);
        expect(dark.gap).toBeLessThan(6);
    });

    test('blinks seldom enough never to flicker', () => {
        const { step, world } = scene();
        const blinks: number[] = [];
        let dark = false;
        for (let t = 0; t < 60 && !world.followed; t += deltaSeconds) {
            const isDark = step().blackout > 0.5;
            if (isDark && !dark) blinks.push(t);
            dark = isDark;
        }
        expect(blinks).toHaveLength(takenConfig.stands.length);
        for (const [index, at] of blinks.slice(1).entries()) expect(at - blinks[index]).toBeGreaterThan(1);
    });

    test('lets one nobody saw go, and tries again further on', () => {
        const { world, taken, memory, run } = scene();
        world.inView = false;
        run(takenConfig.soonest + takenConfig.waits + 2);
        expect(taken.stands).toBeUndefined();
        expect(memory.taken).toBeUndefined();
        world.inView = true;
        run(takenConfig.again + 1);
        expect(taken.plays).toBe(true);
    });

    test('comes with the dark, its eyes shut whenever it moves in view', () => {
        const { world, taken, run, untilFollowed } = scene();
        run(takenConfig.soonest + 3);
        expect(taken.stands).toBeDefined();
        expect(taken.opensEyes).toBe(false);
        untilFollowed();
        run(8, coming);
        expect(taken.opensEyes).toBe(true);
        const last = world.stood.at(-1);
        expect(last?.pose).toBe(inTheDark);
        expect(last?.standing.feet[2]).toBeCloseTo(-3.2 - takenConfig.front.within);
        expect(world.changedInSight).toBe(false);
    });

    test('is saved by someone who walks into the dark, and stands there mended until they leave', () => {
        const memory: StatueMemory = { ...freshStatue(), behind: 2, last: 'fled', answers: { fled: 2 } };
        const { world, taken, run, untilFollowed } = scene(memory);
        untilFollowed();
        run(1, coming);
        run(1, { dark: { state: 'withdrawing', noticedIn: 0, faced: true } });
        expect(memory).toMatchObject({ last: 'rescued', answers: { fled: 2, rescued: 1 } });
        const last = world.stood.at(-1);
        expect(last?.pose).toBe(saved);
        expect(last?.state.wear).toBeCloseTo(1 / 3);
        expect(last?.state).toEqual(stateFound(memory));
        run(20);
        expect(taken.stands).toBeDefined();
        world.inView = false;
        run(5, { position: [0, 12] });
        expect(taken.stands).toBeUndefined();
        expect(world.changedInSight).toBe(false);
    });

    test.each([
        ['stands by', false, 'withdrawing', 'left'],
        ['runs', true, 'withdrawing', 'fled'],
        ['is caught', false, 'caught', 'fled'],
    ] as const)('is lost to someone who %s, and a hand of it is left to be found', (_, running, state, answer) => {
        const { taken, memory, run, untilFollowed } = scene();
        untilFollowed();
        run(3, { ...coming, running });
        run(0.1, { dark: { state, noticedIn: 0 } });
        expect(taken.plays).toBe(false);
        expect(memory.last).toBe(answer);
        expect(pieceLost(stateFound(memory))).toBe('hand');
    });

    test('comes but once, and leaves nothing standing when the game is paused', () => {
        const { world, taken, run, step, untilFollowed } = scene();
        run(takenConfig.soonest + 2);
        expect(taken.stands).toBeDefined();
        expect(step({ active: false })).toEqual({ blackout: 0 });
        expect(taken.stands).toBeUndefined();
        run(takenConfig.again + 1);
        untilFollowed();
        run(1, { dark: { state: 'withdrawing', noticedIn: 0 } });
        const stood = world.stood.length;
        run(300);
        expect(world.stood).toHaveLength(stood);
    });
});

describe('a hall to be taken in', () => {
    const world = (length: number, lit = 2, zone: ZoneId = 'office', from: ZoneId = zone) => ({
        physics: {
            floorAt: () => ({ height: 0 }) as never,
            isAnyBlocked: (points: readonly Vec2[]) => points.some(([, z]) => Math.abs(z) > length),
        },
        around: () => [],
        builtZone: ({ z }: ChunkCoordinates) => (z === 0 ? from : zone),
        wayOn: () => undefined,
        inSight: () => true,
        couldBeSeen: () => true,
        isLit: (_: Vec3, least: number) => lit >= least,
    });

    test('is long, lit and under a roof', () => {
        const hall = hallAhead(world(30), [8, 0, 8], 0);
        expect(hall?.places.at(-1)?.[2]).toBeLessThan(8 - takenConfig.hall.from[0]);
        expect(hallAhead(world(30, 0.1), [8, 0, 8], 0)).toBeUndefined();
        expect(hallAhead(world(30, 2, 'field'), [8, 0, 8], 0)).toBeUndefined();
        expect(hallAhead(world(3), [8, 0, 8], 0)).toBeUndefined();
    });

    test('is never looked down from home', () => {
        expect(hallAhead(world(30, 2, 'office', 'office'), [8, 0, 8], 0)).toBeDefined();
        expect(hallAhead(world(30, 2, 'office', 'bedroom'), [8, 0, 8], 0)).toBeUndefined();
    });
});
