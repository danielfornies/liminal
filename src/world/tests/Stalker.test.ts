import { describe, expect, test, vi } from 'vitest';
import { stalkConfig } from '../../design/huntingBeasts';
import type { Vec2, Vec3 } from '../../types/geometry';
import { Stalker } from '../Stalker';

const frame = 1 / 20;

/** A hall of rooms along x, as many as `rooms` either way, and a player in the middle room of it. */
const hall = ({ rooms = 12, wayOn = undefined as 'e' | 'w' | undefined, built = 3, seen = false } = {}) => {
    const player = { feet: [8, 0, 8] as Vec3, isHunting: true };
    const log = {
        treads: [] as { distance: number; at: Vec2 }[],
        screams: [] as number[],
        ways: [] as Vec3[][],
        looks: 0,
        hushes: 0,
        out: undefined as { distance: number; at: Vec2 } | undefined,
    };
    const middle = Math.floor(player.feet[0] / 16);
    const sidesOf = vi.fn(({ x }: { x: number }) => [
        ...(x > middle - rooms ? (['w'] as const) : []),
        ...(x < middle + rooms ? (['e'] as const) : []),
    ]);
    const stalker = new Stalker({
        sidesOf,
        wayOn: () => wayOn,
        isBuilt: ({ x }) => Math.abs(x - Math.floor(player.feet[0] / 16)) <= built,
        prepare: () => undefined,
        findUnseen: (from, { x }) => {
            log.looks++;
            const places: Vec3[] = [from, [x * 16 + 8, 0, 8]];
            return { advance: () => ({ places, arrives: !seen }) };
        },
        comeAlong: (way) => {
            log.ways.push(way);
            log.out = { distance: Math.abs(way[0][0] - way[1][0]), at: [way[0][0], way[0][2]] };
            return true;
        },
        out: () => log.out,
        tread: (at, distance) => log.treads.push({ distance, at }),
        scream: (_, distance) => log.screams.push(distance),
        hush: () => log.hushes++,
    });
    const run = (seconds: number, each = () => undefined as void) => {
        for (let t = 0; t < seconds; t += frame) {
            each();
            stalker.update({ deltaSeconds: frame, ...player });
        }
    };
    return { stalker, player, log, run, sidesOf };
};

describe('the goat far off', () => {
    test('sets out some time after they come into hell, from several rooms away, and is heard before it is there', () => {
        const { stalker, log, run } = hall();
        run(stalkConfig.setsOut[0] - 1);
        expect(stalker.distance).toBeUndefined();
        for (let t = 0; t < 60 && stalker.distance === undefined; t++) run(1);
        expect(stalker.distance).toBeGreaterThanOrEqual((stalkConfig.rooms[0] - 1) * 16);
        for (let t = 0; t < 120 && !log.ways.length; t++) run(1);
        expect(log.screams.length).toBeGreaterThan(0);
        expect(log.treads.length).toBeGreaterThan(5);
        const distances = log.treads.map(({ distance }) => distance);
        expect(distances).toEqual([...distances].sort((a, b) => b - a));
        // From where it is to where they stand.
        expect(log.ways[0].at(-1)).toEqual([8, 0, 8]);
    });

    test('comes from behind or aside rather than down their way on, where it can', () => {
        for (let times = 0; times < 12; times++) {
            const { log, run } = hall({ wayOn: 'e' });
            for (let t = 0; t < 200 && !log.ways.length; t++) run(1);
            expect(log.ways[0][0][0]).toBeLessThan(0);
        }
    });

    test('is never far behind someone who walks on and on', () => {
        const { stalker, player, log, run } = hall({ rooms: 40, built: 0 });
        for (let t = 0; t < 100 && stalker.distance === undefined; t++) run(1);
        run(120, () => {
            player.feet = [player.feet[0] + 1.45 * frame, 0, 8];
        });
        expect(stalker.distance).toBeLessThan(stalkConfig.near + 32);
        expect(log.ways).toEqual([]);
    });

    test('waits next door while there is nowhere to come from unseen, and keeps looking', () => {
        const { stalker, log, run } = hall({ seen: true });
        run(260);
        expect(log.ways).toEqual([]);
        expect(log.looks).toBeGreaterThan(10);
        expect(stalker.distance).toBe(16);
    });

    test('goes on coming from where it was outrun, and rests once it has caught them', () => {
        const { stalker, log, run } = hall();
        for (let t = 0; t < 200 && !log.ways.length; t++) run(1);
        log.out = undefined;
        stalker.over('lost', [40, 0, 8]);
        expect(stalker.distance).toBe(32);
        stalker.over('caught', [8, 0, 8]);
        expect(stalker.distance).toBeUndefined();
        run(stalkConfig.rests[0] - 1);
        expect(stalker.distance).toBeUndefined();
        run(stalkConfig.rests[1] - stalkConfig.rests[0] + 2);
        expect(stalker.distance ?? log.ways.length).toBeTruthy();
    });

    test('gives up once they have left hell', () => {
        const { stalker, player, run } = hall({ built: 0 });
        for (let t = 0; t < 100 && stalker.distance === undefined; t++) run(1);
        player.isHunting = false;
        run(1);
        expect(stalker.distance).toBeUndefined();
        run(200);
        expect(stalker.distance).toBeUndefined();
    });

    test('is not heard outside hell, even while it is still out in the world', () => {
        const { player, log, run } = hall();
        log.out = { distance: 30, at: [38, 8] };
        run(60);
        const heard = log.screams.length;
        expect(heard).toBeGreaterThan(0);
        expect(log.hushes).toBe(0);
        player.isHunting = false;
        run(120);
        expect(log.screams).toHaveLength(heard);
        expect(log.hushes).toBe(1);
    });

    test('looks the rooms over only as they step into another', () => {
        const { run, sidesOf } = hall({ built: 0 });
        run(5);
        const { length } = sidesOf.mock.calls;
        run(100);
        expect(sidesOf).toHaveBeenCalledTimes(length);
    });
});
