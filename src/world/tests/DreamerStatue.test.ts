import { describe, expect, test } from 'vitest';
import type { DreamerPose } from '../../construction/props/dreamer/poses';
import { freshStatue, statueConfig } from '../../design/dreamerStatue';
import type { Standing, StatueMemory } from '../../types/statue';
import { DreamerStatue, type StatueState, type StatueWish, statueTrialOf } from '../DreamerStatue';

const spot: Standing = { feet: [0, 0, 10], turn: 0 };

/** A statue in an empty hall, with what the player sees of it set by hand, and every coming and going written down. */
const hall = (memory: StatueMemory = freshStatue(), playedSeconds = 1e6) => {
    const world = {
        view: 'away' as 'away' | 'near' | 'seen',
        offCentre: 0.6,
        place: spot as Standing | undefined,
        ready: true,
        wishes: [] as StatueWish[],
        poses: [] as DreamerPose[],
        left: 0,
        changedInView: false,
    };
    const change = () => {
        if (world.view !== 'away') world.changedInView = true;
    };
    const statue = new DreamerStatue(
        memory,
        {
            prepare: () => undefined,
            isReady: () => world.ready,
            find: (wish) => {
                world.wishes.push(wish);
                return world.place;
            },
            couldBeSeen: () => world.view !== 'away',
            offCentre: () => (world.view === 'seen' ? world.offCentre : undefined),
            arrive: (pose) => {
                change();
                world.poses.push(pose);
            },
            leave: () => {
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
                position: [0, 0],
                moving: true,
                running: false,
                resting: false,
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

describe('statueTrialOf', () => {
    test('reads where it comes, or how it stands', () => {
        expect(statueTrialOf('ahead')).toEqual({ where: 'ahead' });
        expect(statueTrialOf('looming')).toEqual({ where: 'behind', pose: 'looming' });
        expect(statueTrialOf('dancing')).toBeUndefined();
        expect(statueTrialOf(null)).toBeUndefined();
    });
});
