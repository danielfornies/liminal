import { describe, expect, test } from 'vitest';
import { freshDreamer } from '../../design/dreamer';
import { insistenceOf, knockConfig, knocksAt, mayKnockOnTheWay } from '../../design/knocking';
import type { Door } from '../../types/doors';
import type { Dreamer, KnockAnswer } from '../../types/dreamer';
import type { Vec2 } from '../../types/geometry';
import { type Behind, KnockingDoors } from '../Knocking';

const seed = 7;

/** A shut dead end's door on edge `key`, standing at `center`. */
const doorAt = (key: string, center: Vec2): Door => ({
    key,
    style: 'metal',
    motion: 'swing',
    leaves: [],
    height: 2.1,
    thickness: 0.05,
    bottom: 0,
    center,
    normal: [0, 1],
    halfWidth: 0.5,
    initial: 0,
});

/** The first edge key, counting up, on which a door knocks at `insistence` or does not. */
const keyWhere = (knocks: boolean, insistence = 0): string => {
    for (let index = 0; ; index++) {
        const key = `h:${index}:3`;
        if (knocksAt(seed, key, insistence) === knocks) return key;
    }
};

/** The first edge key, counting up, whose door may knock on the way. */
const keyOnTheWay = (): string => {
    for (let index = 0; ; index++) if (mayKnockOnTheWay(seed, `h:${index}:3`)) return `h:${index}:3`;
};

const dreamerOf = (...answers: KnockAnswer[]): Dreamer => ({
    ...freshDreamer(),
    knocks: answers.map((answer, index) => ({ door: `v:${index}:0`, answer })),
});

/** Knocking doors that write down each knock, with every door shut and leading to what lies `behind` it. */
const listen = (dreamer: Dreamer, behind: Behind = 'deadEnd') => {
    const knocks: Vec2[] = [];
    const doors = new KnockingDoors(seed, dreamer, {
        knock: ({ center }) => knocks.push(center),
        behind: () => behind,
        openness: () => 0,
    });
    return { doors, knocks };
};

/** Stands at `position` for `seconds`, among `nearby` doors. */
const stand = (doors: KnockingDoors, position: Vec2, nearby: Door[], seconds: number, active = true) => {
    for (let t = 0; t < seconds; t += 0.1) doors.update(0.1, position, nearby, active);
};

describe('knocking doors', () => {
    test('the more knocking doors walked past in a row, the likelier the next knocks, until one is opened', () => {
        expect(insistenceOf(dreamerOf())).toBe(0);
        expect(insistenceOf(dreamerOf('passed', 'passed'))).toBe(2);
        expect(insistenceOf(dreamerOf('passed', 'passed', 'opened'))).toBe(0);
        expect(insistenceOf(dreamerOf('opened', 'passed', 'passed', 'passed', 'passed', 'passed'))).toBe(
            knockConfig.odds.length - 1,
        );
        const keys = Array.from({ length: 400 }, (_, index) => `h:${index}:0`);
        const knocking = knockConfig.odds.map((_, insistence) => keys.filter((key) => knocksAt(seed, key, insistence)));
        for (let insistence = 1; insistence < knocking.length; insistence++) {
            expect(knocking[insistence].length).toBeGreaterThan(knocking[insistence - 1].length);
            expect(knocking[insistence]).toEqual(expect.arrayContaining(knocking[insistence - 1]));
        }
        expect(knocking[knocking.length - 1]).toHaveLength(keys.length);
    });

    test('a door knocks while the dreamer is in earshot, and opening it answers it', () => {
        const dreamer = dreamerOf();
        const { doors, knocks } = listen(dreamer);
        const door = doorAt(keyWhere(true), [0, 0]);
        stand(doors, [0, 40], [door], 30);
        expect(knocks).toHaveLength(0);

        stand(doors, [0, 5], [door], 30);
        expect(knocks.length).toBeGreaterThan(1);
        expect(knocks[0]).toEqual([0, 0]);

        doors.opened(door);
        const heard = knocks.length;
        stand(doors, [0, 5], [door], 30);
        expect(knocks).toHaveLength(heard);
        expect(dreamer.knocks).toEqual([{ door: door.key, answer: 'opened' }]);
    });

    test('walking away from a door heard knocking leaves it passed, and the next knocks more insistently', () => {
        const dreamer = dreamerOf();
        const { doors } = listen(dreamer);
        const door = doorAt(keyWhere(true), [0, 0]);
        stand(doors, [0, 5], [door], 5);
        stand(doors, [0, 80], [door], 1);
        expect(dreamer.knocks).toEqual([{ door: door.key, answer: 'passed' }]);
        expect(insistenceOf(dreamer)).toBe(1);
    });

    test('a door that does not knock stays quiet, and leaves nothing to remember', () => {
        const dreamer = dreamerOf();
        const { doors, knocks } = listen(dreamer);
        const door = doorAt(keyWhere(false), [0, 0]);
        stand(doors, [0, 5], [door], 30);
        stand(doors, [0, 80], [door], 1);
        expect(knocks).toHaveLength(0);
        expect(dreamer.knocks).toHaveLength(0);
    });

    test("a door into a fear returned always knocks, even where a dead end's would not, and opening it lets go", () => {
        const dreamer = dreamerOf('passed');
        const { doors, knocks } = listen(dreamer, 'fear');
        const door = doorAt(keyWhere(false), [0, 0]);
        stand(doors, [0, 5], [door], 30);
        expect(knocks.length).toBeGreaterThan(0);
        expect(doors.opened(door)).toBe(true);
        expect(insistenceOf(dreamer)).toBe(0);
    });

    test('on the way, one door at a time knocks, minutes apart, and the dream remembers neither answer', () => {
        const dreamer = dreamerOf();
        const { doors, knocks } = listen(dreamer, 'way');
        const keys = Array.from({ length: 60 }, (_, index) => `v:${index}:9`).filter((key) =>
            mayKnockOnTheWay(seed, key),
        );
        const [first, second] = keys.map((key, index) => doorAt(key, [index, 0]));
        const { first: before, rest } = knockConfig.onTheWay;
        stand(doors, [0, 5], [first, second], before[0] - 1);
        expect(knocks).toHaveLength(0);

        stand(doors, [0, 5], [first, second], before[1] + 30);
        expect(new Set(knocks.map(String)).size).toBe(1);
        expect(knocks[0]).toEqual(first.center);

        expect(doors.opened(first)).toBe(false);
        const heard = knocks.length;
        stand(doors, [0, 5], [first, second], rest[0] - 1);
        expect(knocks).toHaveLength(heard);
        stand(doors, [0, 5], [first, second], rest[1] - rest[0] + 5);
        expect(knocks.at(-1)).toEqual(second.center);
        stand(doors, [0, 90], [], 1);
        expect(dreamer.knocks).toHaveLength(0);
    });

    test('the front door of the home knocks until it is opened, and the dream remembers nothing of it', () => {
        const dreamer = dreamerOf();
        const { doors, knocks } = listen(dreamer, 'home');
        const door = doorAt(keyWhere(false), [0, 0]);
        stand(doors, [0, 10], [door], 60);
        expect(knocks.length).toBeGreaterThan(4);
        expect(doors.opened(door)).toBe(false);
        const heard = knocks.length;
        stand(doors, [0, 10], [door], 60);
        expect(knocks).toHaveLength(heard);
        expect(dreamer.knocks).toEqual([]);
    });

    test('someone who slept through every knock has every door knock its hardest, until they open one', () => {
        for (const behind of ['deadEnd', 'way'] as const) {
            const dreamer: Dreamer = { ...dreamerOf('opened'), dreads: true };
            expect(insistenceOf(dreamer)).toBe(knockConfig.odds.length - 1);
            const { doors, knocks } = listen(dreamer, behind);
            const door = doorAt(keyWhere(true), [0, 3]);
            stand(doors, [0, 0], [door], knockConfig.onTheWay.first[1] + 20);
            expect(knocks.length).toBeGreaterThan(0);
            expect(doors.opened(door)).toBe(true);
            expect(dreamer.dreads).toBeUndefined();
            expect(insistenceOf(dreamer)).toBe(0);
        }
    });

    test('nothing knocks while the dreamer is not free to move, and a door already answered never knocks again', () => {
        const door = doorAt(keyWhere(true), [0, 0]);
        const paused = listen(dreamerOf());
        stand(paused.doors, [0, 5], [door], 30, false);
        expect(paused.knocks).toHaveLength(0);

        const answered = listen({ ...freshDreamer(), knocks: [{ door: door.key, answer: 'passed' }] });
        stand(answered.doors, [0, 5], [door], 30);
        expect(answered.knocks).toHaveLength(0);
    });

    test('any door heard knocking and then opened is said to be answered, and one never heard is not', () => {
        for (const behind of ['deadEnd', 'way'] as const) {
            const answered: string[] = [];
            const doors = new KnockingDoors(seed, dreamerOf(), {
                knock: () => undefined,
                behind: () => behind,
                openness: () => 0,
                answered: ({ key }) => answered.push(key),
            });
            const door = doorAt(keyWhere(true), [0, 3]);
            doors.opened(door);
            expect(answered).toEqual([]);
            stand(doors, [0, 0], [door], knockConfig.onTheWay.first[1] + 20);
            doors.opened(door);
            doors.opened(door);
            expect(answered).toEqual([door.key]);
        }
    });

    test('in haste, a door on the way knocks sooner', () => {
        const { doors, knocks } = listen(dreamerOf(), 'way');
        const [least, most] = knockConfig.onTheWay.first;
        const door = doorAt(keyOnTheWay(), [0, 3]);
        const haste = (most / least) * 2;
        for (let t = 0; t < least; t += 0.1) doors.update(0.1, [0, 0], [door], true, haste);
        expect(knocks.length).toBeGreaterThan(0);
    });
});
