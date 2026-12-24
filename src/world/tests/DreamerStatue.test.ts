import { describe, expect, test } from 'vitest';
import type { DreamerPose } from '../../construction/props/dreamer/poses';
import type { DreamerState } from '../../construction/props/dreamer/slips';
import { dreamerName } from '../../construction/props/dreamer/statue';
import { freshStatue, type OccasionKind, statueConfig } from '../../design/dreamerStatue';
import { lookedAtConfig } from '../../design/lookedAt';
import type { DarkAdvance } from '../../types/followingDark';
import type { Standing, StatueMemory } from '../../types/statue';
import { DreamerStatue, type Occasion, type StatueState, type StatueWish, statueTrialOf } from '../DreamerStatue';
import type { Looking } from '../LookedAt';

const spot: Standing = { feet: [0, 0, 10], turn: 0 };

/** A statue in an empty hall, with what the player sees of it set by hand, and every coming and going written down. */
const hall = (memory: StatueMemory = freshStatue(), playedSeconds = 1e6) => {
    const world = {
        view: 'away' as 'away' | 'near' | 'seen',
        offCentre: 0.6,
        place: spot as Standing | undefined,
        bench: undefined as Standing | undefined,
        ahead: undefined as Standing | undefined,
        soughtFor: [] as string[],
        carved: [] as DreamerPose[],
        /** What it was last carved as, and how many thirds worn it came each time. */
        carvedAs: [] as string[],
        worn: [] as number[],
        ready: true,
        wishes: [] as StatueWish[],
        poses: [] as DreamerPose[],
        left: 0,
        sighs: 0,
        changedInView: false,
        looking: undefined as Looking | undefined,
        occasions: {} as Partial<Record<OccasionKind, Occasion>>,
        leftFound: [] as boolean[],
        towardsWayOn: undefined as Standing | undefined,
    };
    const change = () => {
        if (world.view !== 'away') world.changedInView = true;
    };
    const statue = new DreamerStatue(
        memory,
        {
            prepare: (poses, stateOf) => {
                world.carved = [...poses];
                world.carvedAs = poses.map((pose) => dreamerName(pose, stateOf(pose)));
            },
            isReady: (pose, state) => world.ready && world.carvedAs.includes(dreamerName(pose, state)),
            searchAhead: (_, where) => {
                world.soughtFor.push(where);
                return { advance: () => world.ahead };
            },
            lookedAt: () => world.looking,
            occasion: (kinds) => kinds.map((kind) => world.occasions[kind]).find((each) => each),
            find: (wish) => {
                if (wish.where === 'beside') return world.bench;

                world.wishes.push(wish);
                return world.place;
            },
            couldBeSeen: () => world.view !== 'away',
            offCentre: () => (world.view === 'seen' ? world.offCentre : undefined),
            towardsWayOn: () => world.towardsWayOn,
            arrive: (pose, _, state: DreamerState) => {
                change();
                world.poses.push(pose);
                expect(world.carvedAs).toContain(dreamerName(pose, state));
                world.worn.push(Math.round((state.wear ?? 0) * 3));
            },
            sigh: () => {
                world.sighs++;
            },
            leave: (_, found) => {
                world.leftFound.push(found);
                change();
                world.left++;
            },
        },
        playedSeconds,
    );
    const run = (seconds: number, state: Partial<StatueState> = {}) => {
        for (let t = 0; t < seconds; t += 0.05)
            statue.update({
                deltaSeconds: 0.05,
                active: true,
                busy: false,
                darkMayCome: true,
                nearExit: false,
                speed: 1.55,
                position: [0, 0],
                moving: true,
                running: false,
                resting: false,
                beside: false,
                warmed: false,
                holding: false,
                held: false,
                yaw: 0,
                ...state,
            });
    };
    /** Waits, out of sight of anything, until it stands there. */
    const arrive = () => {
        world.view = 'away';
        for (let t = 0; t < 800 && !statue.standing; t++) run(1);
        expect(statue.standing).toBeDefined();
    };
    /** Turns away and walks off until it has gone. */
    const leave = () => {
        world.view = 'away';
        run(statueConfig.leaves.turned + 1);
        expect(statue.standing).toBeUndefined();
    };
    return { world, statue, memory, run, arrive, leave };
};

describe('its sigh', () => {
    const { after, again, times } = statueConfig.sigh;

    test('comes from behind someone who has not found it, and at most twice', () => {
        const { world, run, arrive } = hall();
        arrive();
        run(after[1]);
        expect(world.sighs).toBe(1);
        run(again[0] - after[1] - 1);
        expect(world.sighs).toBe(1);
        run(again[1]);
        expect(world.sighs).toBe(times);
    });

    test('is never heard once they have found it', () => {
        const { world, run, arrive } = hall();
        arrive();
        world.view = 'seen';
        run(1);
        world.view = 'near';
        run(again[1]);
        expect(world.sighs).toBe(0);
    });
});

describe('looking at the way on', () => {
    const turned: Standing = { ...spot, turn: 0.8 };

    test('turns to it once, unseen, after they saw it look at them', () => {
        const { world, statue, run, arrive } = hall();
        world.towardsWayOn = turned;
        arrive();
        run(2);
        expect(statue.standing?.turn).toBe(0);
        world.view = 'seen';
        run(1);
        expect(statue.standing?.turn).toBe(0);
        world.view = 'away';
        run(0.5);
        expect(statue.standing?.turn).toBe(0.8);
        expect(world.poses).toHaveLength(2);
        world.view = 'seen';
        run(1);
        world.view = 'away';
        run(1);
        expect(world.poses).toHaveLength(2);
        expect(world.changedInView).toBe(false);
    });

    test('goes on looking at them where the way on is nowhere to be shown', () => {
        const { world, statue, run, arrive } = hall();
        arrive();
        world.view = 'seen';
        run(1);
        world.view = 'away';
        run(1);
        expect(statue.standing?.turn).toBe(0);
        expect(world.poses).toHaveLength(1);
    });
});

describe('the comings and goings of the statue', () => {
    test('counts someone standing before it as the dream ends as having walked up to it', () => {
        const { world, statue, memory, run, arrive } = hall({ ...freshStatue(), behind: 2, answers: { fled: 2 } });
        arrive();
        world.view = 'seen';
        run(1, { position: [0, 8.5] });
        expect(memory.answers).toEqual({ fled: 2 });
        statue.conclude();
        expect(memory).toMatchObject({ last: 'approached', answers: { fled: 2, approached: 1 } });
        expect(statue.standing).toBeUndefined();
        statue.conclude();
        expect(memory.answers).toEqual({ fled: 2, approached: 1 });
    });

    test('comes back more worn each time they run from it, carved so before it stands there', () => {
        const { world, memory, run, arrive, leave } = hall();
        const flee = () => {
            arrive();
            world.view = 'seen';
            run(1, { position: [0, 4] });
            world.view = 'away';
            for (let z = 4; z > -6; z -= 0.25) run(0.05, { position: [0, z], running: true, speed: 4.6 });
            run(statueConfig.leaves.turned + 1, { position: [0, -6] });
        };
        for (let time = 0; time < 3; time++) flee();
        expect(memory.answers).toEqual({ fled: 3 });
        arrive();
        expect(world.worn).toEqual([0, 1, 2, 3]);
        world.view = 'seen';
        run(1, { position: [0, 8.5] });
        leave();
        arrive();
        expect(world.worn).toEqual([0, 1, 2, 3, 2]);
        expect(world.changedInView).toBe(false);
    });

    test('lets a new world be for the first minutes', () => {
        const { statue, run } = hall(freshStatue(), 0);
        run(statueConfig.settleSeconds - 1);
        expect(statue.standing).toBeUndefined();
        // It may have come and, never seen, gone again by the end of the longest wait.
        const came = Array.from({ length: 70 }, () => {
            run(1);
            return statue.standing !== undefined;
        });
        expect(came).toContain(true);
    });

    test('comes only unseen, once carved, and while nothing else goes on', () => {
        const { statue, world, run } = hall();
        world.view = 'near';
        run(300);
        world.view = 'away';
        world.ready = false;
        run(5);
        world.ready = true;
        run(5, { busy: true });
        run(5, { active: false });
        expect(statue.standing).toBeUndefined();
        run(1);
        expect(statue.standing).toBeDefined();
    });

    test('stays for as long as it might be seen, whatever the player does', () => {
        const { statue, world, run, arrive } = hall();
        arrive();
        for (const view of ['seen', 'near', 'seen'] as const) {
            world.view = view;
            run(300, { position: view === 'near' ? [0, -60] : [0, 8] });
            expect(statue.standing).toBe(spot);
        }
        expect(world.changedInView).toBe(false);
    });

    test('stands on beside someone who turns their back but does not walk off', () => {
        const { statue, world, run, arrive } = hall();
        arrive();
        world.view = 'seen';
        run(1);
        world.view = 'away';
        run(200, { position: [0, 6] });
        expect(statue.standing).toBeDefined();
    });

    test('does not count a visit nobody saw', () => {
        const { statue, memory, run, arrive, world } = hall();
        arrive();
        run(statueConfig.leaves.unseen + 1);
        expect(statue.standing).toBeUndefined();
        expect(world.left).toBe(1);
        expect(memory).toEqual(freshStatue());
    });

    test('is nearer after they saw it and ran', () => {
        const { memory, world, run, arrive, leave } = hall();
        arrive();
        world.view = 'seen';
        run(4);
        world.view = 'away';
        for (let step = 0; step < 40; step++) run(0.05, { running: true, position: [0, -step * 0.2] });
        leave();
        expect(memory).toMatchObject({ behind: 1, nearness: 1, last: 'fled' });
    });

    test('takes walking up to it over a stare, and comes ahead of them next', () => {
        const { memory, world, run, arrive, leave } = hall();
        arrive();
        world.view = 'seen';
        world.offCentre = 0.1;
        run(10);
        run(1, { position: [0, 8.2] });
        leave();
        expect(memory.last).toBe('approached');
        arrive();
        expect(world.wishes.at(-1)).toEqual({ where: 'ahead' });
        expect(world.poses.at(-1)).toBe('pointing');
    });

    test('tells a stare, a rest and a passing look apart', () => {
        const answerTo = (offCentre: number, resting: boolean) => {
            const { memory, world, run, arrive, leave } = hall();
            arrive();
            world.view = 'seen';
            world.offCentre = offCentre;
            run(8, { resting, moving: false });
            leave();
            return memory.last;
        };
        expect(answerTo(0.1, false)).toBe('stared');
        expect(answerTo(0.1, true)).toBe('rested');
        expect(answerTo(0.7, false)).toBe('passed');
    });

    test('stands where it finds no seat, and comes from behind where it finds no way on', () => {
        const { world, run, arrive } = hall({ ...freshStatue(), last: 'rested' });
        world.place = undefined;
        run(400);
        world.place = spot;
        arrive();
        expect(world.poses).toEqual(['listening']);

        const lost = hall({ ...freshStatue(), last: 'approached' });
        lost.world.place = undefined;
        lost.run(statueConfig.waySeconds + 200);
        lost.world.place = spot;
        lost.arrive();
        expect(lost.world.poses).toEqual(['embracing']);
    });

    test('is seen behind only so many times in a world', () => {
        const { statue, memory, world, run, arrive, leave } = hall();
        for (let time = 0; time < statueConfig.times.behind; time++) {
            arrive();
            world.view = 'seen';
            run(1);
            leave();
        }
        expect(memory.behind).toBe(statueConfig.times.behind);
        run(2000);
        expect(statue.standing).toBeUndefined();
    });
});

describe('the statue looking at what they looked at', () => {
    const looking: Looking = { standing: { feet: [0, 0, 20], turn: 0 }, room: { x: 0, z: 1 } };
    const met = (): StatueMemory => ({
        ...freshStatue(),
        behind: 1,
        looked: { at: [{ kind: 'animal', species: 'horse' }] },
    });
    const near = (memory: StatueMemory) => {
        const scene = hall(memory);
        scene.world.looking = looking;
        return scene;
    };

    test('takes the place of a coming, and counts as it, only once in a world', () => {
        const memory = met();
        const { statue, world, run, arrive, leave } = near(memory);
        arrive();
        expect(statue.standing).toBe(looking.standing);
        expect(world.poses).toEqual(['waiting']);
        world.view = 'seen';
        // Sight of it from outside its room does not count.
        run(1);
        expect(memory.behind).toBe(1);
        run(1, { position: [4, 17] });
        leave();
        expect(memory).toMatchObject({ behind: 2, last: 'passed', looked: { found: true } });
        arrive();
        expect(statue.standing).toBe(spot);
    });

    test('does not come to someone who never met it, and leaves the ordinary coming where nothing is near', () => {
        const stranger = near({ ...met(), behind: 0 });
        stranger.arrive();
        expect(stranger.statue.standing).toBe(spot);

        const nothing = hall(met());
        nothing.arrive();
        expect(nothing.statue.standing).toBe(spot);
    });

    test('holds a coming back a while where the place is in view, and then comes as it would have', () => {
        const { statue, world, run } = near(met());
        world.view = 'near';
        run(statueConfig.settleSeconds);
        expect(statue.standing).toBeUndefined();
        world.view = 'away';
        run(1);
        expect(statue.standing).toBe(looking.standing);
    });

    test('waits longer unseen for someone to come to it, and is not spent if nobody does', () => {
        const memory = met();
        const { statue, run, arrive } = near(memory);
        arrive();
        run(statueConfig.leaves.unseen + 5);
        expect(statue.standing).toBe(looking.standing);
        run(lookedAtConfig.leaves.unseen);
        expect(memory.looked?.found).toBeUndefined();
        expect(memory.behind).toBe(1);
    });

    test('goes before the empty place, which takes the next coming, and neither shuts the other out', () => {
        const bench: Standing = { feet: [3, 0, 10], turn: 0 };
        const { statue, world, run, arrive, leave } = near(met());
        world.bench = bench;
        arrive();
        expect(statue.standing).toBe(looking.standing);
        // Nobody comes to it, so the next coming is another, though the thing is still near.
        run(lookedAtConfig.leaves.unseen + 5);
        arrive();
        expect(statue.standing).toBe(bench);
        world.view = 'seen';
        run(1);
        leave();
        arrive();
        expect(statue.standing).toBe(looking.standing);
    });

    test('never has more than four carvings made ready at once', () => {
        const { world, run, arrive } = near(met());
        let most = 0;
        const count = () => {
            most = Math.max(most, new Set([...world.carved, ...world.poses.slice(-1)]).size);
        };
        for (let t = 0; t < 400; t++) {
            run(1);
            count();
        }
        arrive();
        count();
        expect(most).toBeGreaterThan(1);
        expect(most).toBeLessThanOrEqual(4);
    });
});

describe('the statue before the dark', () => {
    const coming: DarkAdvance = { state: 'coming', noticedIn: 4 };
    const withdrawing: DarkAdvance = { state: 'withdrawing', noticedIn: 0 };
    const caught: DarkAdvance = { state: 'caught', noticedIn: 0 };
    const met = (): StatueMemory => ({ ...freshStatue(), behind: 1, last: 'passed' });
    /** Someone who has met the statue, the dark coming after them, and it standing ahead unseen. */
    const chased = (memory = met()) => {
        const scene = hall(memory);
        scene.world.ahead = spot;
        const go = (seconds: number, state: Partial<StatueState> = {}) =>
            scene.run(seconds, { busy: true, dark: coming, ...state });
        go(1);
        return { ...scene, go };
    };

    test('stands ahead with its palm raised, though another moment plays', () => {
        const { statue, world } = chased();
        expect(statue.standing).toBe(spot);
        expect(world.poses).toEqual(['stopping']);
        expect(statue.warns).toBe(false);
    });

    test('does not come to someone who never met it, nor twice in a world, nor where there is no place', () => {
        expect(chased(freshStatue()).statue.standing).toBeUndefined();
        expect(chased({ ...met(), warned: true }).statue.standing).toBeUndefined();
        const { world, run } = hall(met());
        run(20, { busy: true, dark: coming });
        expect(world.poses).toEqual([]);
    });

    test('is carved ready only while it may still come', () => {
        const ready = (memory: StatueMemory, darkMayCome = true) => {
            const { world, run } = hall(memory);
            run(0.1, { darkMayCome });
            return world.carved.includes('stopping');
        };
        expect(ready(met())).toBe(true);
        expect(ready(met(), false)).toBe(false);
        expect(ready(freshStatue())).toBe(false);
        expect(ready({ ...met(), warned: true })).toBe(false);
    });

    test('is trusted by someone who stops until the dark draws off, and shows them the way next', () => {
        const { statue, world, memory, go, run, leave, arrive } = chased();
        world.view = 'seen';
        go(1);
        expect(statue.warns).toBe(true);
        go(3, { moving: false, speed: 0 });
        go(3, { moving: false, speed: 0, dark: withdrawing });
        run(20, { position: [0, 8.2] });
        expect(statue.standing).toBe(spot);
        leave();
        expect(memory).toMatchObject({ behind: 1, ahead: 0, warned: true, last: 'heeded', nearness: 0 });
        arrive();
        expect(world.poses.at(-1)).toBe('pointing');
    });

    test('is fled from by someone who runs past, or is caught, and asks nothing more of them', () => {
        const past = chased();
        past.world.view = 'seen';
        past.go(1, { running: true, position: [0, 6] });
        past.world.view = 'away';
        for (let step = 0; step < 40; step++) past.go(0.05, { running: true, position: [0, 12 + step * 0.1] });
        expect(past.statue.warns).toBe(false);
        past.go(8, { position: [0, 20], dark: withdrawing, moving: false });
        expect(past.memory).toMatchObject({ last: 'fled', nearness: 1, warned: true });

        const taken = chased();
        taken.world.view = 'seen';
        taken.go(1);
        taken.go(1, { dark: caught });
        taken.leave();
        expect(taken.memory.last).toBe('fled');
    });

    test('goes unseen as soon as the dark does, and is not then found', () => {
        const { statue, world, memory, go } = chased();
        go(0.1, { dark: withdrawing });
        expect(statue.standing).toBeUndefined();
        expect(world.changedInView).toBe(false);
        expect(memory).toEqual(met());
    });

    test('stays rather than vanish in view once the dark has gone, and does not count', () => {
        const { statue, world, memory, go, run } = chased();
        world.view = 'near';
        go(5, { dark: withdrawing });
        expect(statue.standing).toBe(spot);
        world.view = 'seen';
        run(2);
        expect(statue.warns).toBe(false);
        world.view = 'away';
        run(5);
        expect(statue.standing).toBeUndefined();
        expect(world.changedInView).toBe(false);
        expect(memory).toEqual(met());
    });

    test('moves unseen to where someone who turned another way will find it, and never once found', () => {
        const elsewhere: Standing = { feet: [5, 0, 5], turn: 0 };
        const turned = chased();
        turned.world.ahead = elsewhere;
        turned.world.view = 'near';
        turned.go(3);
        expect(turned.statue.standing).toBe(spot);
        turned.world.view = 'away';
        turned.go(3);
        expect(turned.statue.standing).toBe(elsewhere);
        expect(turned.world.changedInView).toBe(false);

        const found = chased();
        found.world.view = 'seen';
        found.go(1);
        found.world.ahead = elsewhere;
        found.world.view = 'away';
        found.go(2);
        expect(found.statue.standing).toBe(spot);
    });

    test('makes way for itself where it stands behind them unfound', () => {
        const { world, go } = chased();
        expect(world.poses).toEqual(['stopping']);
        const { run, arrive, world: other, statue } = hall(met());
        arrive();
        other.ahead = { feet: [3, 0, 3], turn: 0 };
        run(1, { busy: true, dark: coming });
        expect(statue.standing).toBe(other.ahead);
        go(1);
    });
});

describe('the last meeting', () => {
    const friend = (): StatueMemory => ({
        ...freshStatue(),
        behind: 1,
        ahead: 1,
        last: 'approached',
        answers: { approached: 2 },
    });
    const near = { nearExit: true };

    test('is ahead, without its coat, in place of the next coming, and the last of all', () => {
        const { world, statue, memory, run, leave } = hall(friend());
        world.ahead = { feet: [0, 0, 8], turn: 0 };
        world.view = 'away';
        run(700, near);
        expect(world.wishes).toHaveLength(0);
        expect(world.poses).toEqual(['unburdened']);
        expect(world.carvedAs).toContain('dreamer:unburdened:bare');
        expect(memory.unburdened).toBeUndefined();
        world.view = 'seen';
        run(2, { ...near, position: [0, 0] });
        expect(memory).toMatchObject({ unburdened: true, behind: 1, ahead: 1 });
        run(1, { ...near, position: [0, 6] });
        leave();
        expect(memory).toMatchObject({ last: 'approached', answers: { approached: 3 }, pose: 'unburdened' });
        run(2000, near);
        run(2000);
        run(10, { dark: { state: 'coming', noticedIn: 5 } as DarkAdvance });
        expect(statue.standing).toBeUndefined();
        expect(world.poses).toEqual(['unburdened']);
    });

    test('waits its turn as any coming does', () => {
        const { world, memory, run, arrive, leave } = hall(friend());
        memory.last = 'passed';
        arrive();
        world.view = 'seen';
        run(1, { position: [0, 4] });
        leave();
        const before = world.poses.length;
        world.ahead = { feet: [0, 0, 8], turn: 0 };
        memory.last = 'approached';
        run(statueConfig.rest.seen[0] - 5, near);
        expect(world.poses).toHaveLength(before);
        run(statueConfig.rest.seen[1], near);
        expect(world.poses.slice(before)).toEqual(['unburdened']);
    });

    test('is not spent on a glimpse from afar, and is looked for again further on', () => {
        const { world, statue, memory, run } = hall(friend());
        world.ahead = { feet: [0, 0, 12], turn: 0 };
        world.view = 'away';
        run(600, near);
        expect(statue.standing).toBeDefined();
        world.view = 'seen';
        run(3, near);
        expect(memory.unburdened).toBeUndefined();
        world.view = 'away';
        run(1, { ...near, position: [0, -30] });
        world.ahead = { feet: [0, 0, -22], turn: 0 };
        run(2, { ...near, position: [0, -30] });
        expect(statue.standing).toBe(world.ahead);
    });

    test('never comes right beside them, far from the exit, or to someone who ran', () => {
        const close = hall(friend());
        close.world.ahead = { feet: [0, 0, 3], turn: 0 };
        close.run(700, near);
        expect(close.world.poses).toEqual([]);

        const farOff = hall(friend());
        farOff.world.ahead = spot;
        farOff.run(700);
        expect(farOff.world.poses).not.toContain('unburdened');

        const fled = hall({ ...freshStatue(), behind: 2, nearness: 2, last: 'fled', answers: { fled: 2 } });
        fled.world.ahead = spot;
        fled.run(700, near);
        expect(fled.world.poses).not.toContain('unburdened');
        expect(fled.world.soughtFor).toEqual([]);
    });
});

describe('statueTrialOf', () => {
    test('reads where it comes, or how it stands', () => {
        expect(statueTrialOf('ahead')).toEqual({ where: 'ahead' });
        expect(statueTrialOf('looking')).toEqual({ where: 'looking' });
        expect(statueTrialOf('warning')).toEqual({ where: 'warning' });
        expect(statueTrialOf('looming')).toEqual({ where: 'behind', pose: 'looming' });
        expect(statueTrialOf('parting')).toEqual({ where: 'parting' });
        expect(statueTrialOf('behind:2')).toEqual({
            where: 'behind',
            state: { wear: 2 / 3, split: 0, gone: 0 },
        });
        expect(statueTrialOf('stopping:3')).toEqual({
            where: 'behind',
            pose: 'stopping',
            state: { wear: 1, split: 0, gone: 0 },
        });
        expect(statueTrialOf('behind:312')).toEqual({ where: 'behind', state: { wear: 1, split: 1, gone: 2 } });
        expect(statueTrialOf('behind:kind')).toEqual({ where: 'behind', state: { mended: true } });
        expect(statueTrialOf('behind:31')).toBeUndefined();
        expect(statueTrialOf('behind:4')).toBeUndefined();
        expect(statueTrialOf('dancing')).toBeUndefined();
        expect(statueTrialOf(null)).toBeUndefined();
    });
});

describe('the empty place beside the statue', () => {
    const seat = { hips: [0, 0.45, 10], yaw: 0, span: 0.9, posture: 'upright', backless: true, floor: 0 } as const;
    const bench: Standing = {
        feet: [-0.7, 0, 10],
        turn: Math.PI,
        seat: { takes: [{ ...seat, hips: [...seat.hips] }], free: { ...seat, hips: [0.5, 0.45, 10], span: 0.4 } },
    };
    const met = (): StatueMemory => ({ ...freshStatue(), behind: 1, last: 'passed', answers: { passed: 1 } });
    const onBench = (memory = met()) => {
        const all = hall(memory);
        all.world.bench = bench;
        return all;
    };
    const beside: Partial<StatueState> = { position: [0.3, 10], moving: false, resting: true, beside: true };

    test('is offered only to someone who has met it', () => {
        const { world, arrive } = onBench(freshStatue());
        arrive();
        expect(world.poses).toEqual(['waiting']);
    });

    test('takes the turn of an ordinary coming, and counts as one', () => {
        const { world, statue, memory, run, arrive } = onBench();
        arrive();
        expect(statue.standing).toBe(bench);
        expect(world.poses).toEqual(['sitting']);
        world.view = 'seen';
        run(1, { position: [0, 2] });
        expect(memory.behind).toBe(2);
    });

    test('is waited for a while by a coming that is due, which then comes as it would have', () => {
        const { patience } = statueConfig.beside;
        /** Seconds of walking until it stands there, a bench coming within reach after `benchAfter`. */
        const comesAfter = (memory: StatueMemory, benchAfter = Number.POSITIVE_INFINITY) => {
            const { world, statue, run } = hall(memory);
            let seconds = 0;
            for (; !statue.standing && seconds < 400; seconds++) {
                if (seconds >= benchAfter) world.bench = bench;
                run(1);
            }
            return { seconds, pose: world.poses[0] };
        };
        // It is due within its first arrival and a minute more, so a bench reached after that finds it waiting.
        const due = statueConfig.arrivingSeconds + 60;
        expect(comesAfter(met(), statueConfig.arrivingSeconds + patience - 5).pose).toBe('sitting');
        const without = comesAfter(met());
        expect(without.pose).not.toBe('sitting');
        expect(without.seconds).toBeGreaterThanOrEqual(statueConfig.arrivingSeconds + patience - 1);
        // Seats are looked for a few seconds more before it stands instead.
        expect(without.seconds).toBeLessThan(due + patience + 10);
        expect(comesAfter(freshStatue()).seconds).toBeLessThan(due + 10);
    });

    test('is joined by staying until the room warms, and then it goes on ahead and keeps no other place', () => {
        const { world, memory, run, arrive, leave } = onBench();
        arrive();
        world.view = 'seen';
        run(1, { position: [0, 8] });
        run(18, beside);
        run(1, { ...beside, warmed: true });
        leave();
        expect(memory).toMatchObject({ last: 'joined', nearness: 0, answers: { passed: 1, joined: 1 } });
        arrive();
        expect(world.poses).toEqual(['sitting', 'pointing']);
        expect(world.changedInView).toBe(false);
    });

    test('may come again to someone who got up too soon', () => {
        const { world, memory, run, arrive, leave } = onBench();
        arrive();
        world.view = 'seen';
        run(1, { position: [0, 8] });
        run(5, beside);
        leave();
        expect(memory.answers?.joined).toBeUndefined();
        arrive();
        expect(world.poses).toEqual(['sitting', 'sitting']);
    });

    test('never leaves someone sitting beside it, however long they look away', () => {
        const { world, statue, run, arrive } = onBench();
        arrive();
        world.view = 'away';
        run(statueConfig.leaves.unseen * 2, beside);
        expect(statue.standing).toBe(bench);
    });
});

describe('the occasions the statue comes for', () => {
    const met: StatueMemory = { ...freshStatue(), behind: 1 };
    const occasions = {
        stood: { where: 'stood', pose: 'waiting', standing: { feet: [0, 0, 8], turn: 1 } },
        door: { where: 'door', pose: 'atDoorLeft', standing: { feet: [0, 0, 8], turn: 2 } },
    } as const satisfies Record<OccasionKind, Occasion>;
    const beenSeen = ({ world, run, leave }: ReturnType<typeof hall>) => {
        world.view = 'seen';
        run(1);
        leave();
    };

    test.each([
        ['stood', 'retraced'],
        ['door', 'wentFirst'],
    ] as const)('comes for one by the %s, once, in place of an ordinary coming', (kind, flag) => {
        const place = hall({ ...met });
        const { world, memory, statue, arrive } = place;
        world.occasions = { [kind]: occasions[kind] };
        arrive();
        expect(statue.standing).toBe(occasions[kind].standing);
        expect(memory[flag]).toBeUndefined();
        beenSeen(place);
        expect(memory).toMatchObject({ [flag]: true, behind: 2 });
        expect(world.leftFound).toEqual([true]);
        arrive();
        expect(statue.standing).toBe(spot);
        expect(world.changedInView).toBe(false);
    });

    test('keeps one that nobody saw for another time', () => {
        const { world, memory, statue, run, arrive } = hall({ ...met });
        world.occasions = { door: occasions.door };
        arrive();
        run(statueConfig.leaves.unseen + 1);
        expect(statue.standing).toBeUndefined();
        expect(world.leftFound).toEqual([false]);
        expect(memory.wentFirst).toBeUndefined();
        // The next is one of the others, and only then may it be tried again.
        arrive();
        expect(statue.standing).toBe(spot);
    });

    test('takes none with someone who has never met it, nor while something else goes on', () => {
        const stranger = hall();
        stranger.world.occasions = occasions;
        stranger.arrive();
        expect(stranger.statue.standing).toBe(spot);
        const busy = hall({ ...met });
        busy.world.occasions = occasions;
        busy.run(700, { busy: true });
        expect(busy.statue.standing).toBeUndefined();
    });
});

describe('the hand it holds out', () => {
    test('is held out once, to someone who has met it a few times', () => {
        const { world, statue, memory, run, arrive, leave } = hall({ ...freshStatue(), behind: 1 });
        arrive();
        expect(statue.offers).toBeUndefined();
        world.view = 'seen';
        run(1);
        leave();
        arrive();
        expect(world.poses.at(-1)).toBe('offering');
        expect(statue.offers).toBe(spot);
        world.view = 'seen';
        run(1);
        leave();
        expect(memory).toMatchObject({ offered: true, last: 'passed' });
        arrive();
        expect(world.poses.at(-1)).not.toBe('offering');
    });

    test('stays while they hold it, and remembers that they took it', () => {
        const { world, statue, memory, run, arrive, leave } = hall({ ...freshStatue(), behind: 2 });
        arrive();
        world.view = 'seen';
        run(1, { position: [0, 8.9] });
        world.view = 'away';
        run(90, { position: [0, 8.9], holding: true, held: true, moving: false, resting: true });
        expect(statue.standing).toBeDefined();
        leave();
        expect(memory).toMatchObject({ last: 'held', answers: { held: 1 }, nearness: 0 });
    });

    test('is no longer held out to someone who ran from it', () => {
        const { world, statue, run, arrive } = hall({ ...freshStatue(), behind: 2 });
        arrive();
        world.view = 'seen';
        run(1, { position: [0, 4] });
        for (let z = 4; z > 0; z -= 0.25) run(0.05, { position: [0, z], running: true, speed: 4.6 });
        run(1, { position: [0, 0] });
        expect(statue.offers).toBeUndefined();
    });
});
