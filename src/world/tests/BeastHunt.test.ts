import { describe, expect, test } from 'vitest';
import { type BeastCry, beasts, goneAfter, huntConfig, overAfter, stalkConfig } from '../../design/huntingBeasts';
import type { BeastStone, ChunkContents } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Collider, FloorRegion } from '../../types/world';
import { BeastHunt, type HeldDoor, leapAt, springAt } from '../BeastHunt';
import { Obstacles } from '../Obstacles';
import { WayFinder } from '../WayFinder';
import { WorldPhysics } from '../WorldPhysics';

const frame = 1 / 30;
const usual = { side: 1 as const, far: 0.5, slow: 1, extra: 0 };

/** Where the wolf stands, behind the player. */
const home: Vec3 = [0, 0, 13];

/** A level clearing with `colliders` in it, and a player at its middle facing −z, their back to the wolf. */
const clearing = (
    colliders: Collider[] = [],
    mayGo: (at: Vec3) => boolean = () => true,
    {
        stone = 'basalt' as BeastStone,
        floorRegions = [] as FloorRegion[],
        drags = false,
        door = undefined as Collider | undefined,
    } = {},
) => {
    const chunk = {
        colliders,
        floorRegions,
        elevation: 0,
        ground: () => 0,
    } as unknown as ChunkContents;
    const physics = new WorldPhysics({
        around: () => [chunk],
        chunkAt: () => chunk,
        moving: () => (door && shut.door ? [door] : []),
    });
    const player = { feet: [0, 0, 0] as Vec3, speed: 0 };
    const view = { offCentre: undefined as number | undefined };
    const log = {
        shown: 0,
        hidden: 0,
        mauled: 0,
        growling: false,
        at: [] as Vec2[],
        burning: 1,
        place: 'stands',
        treads: 0,
        scrapes: 0,
        cries: [] as BeastCry[],
        reared: 0,
        poses: [] as { x: number; z: number; low: number; reared: number; turn: number; bend: number }[],
        heights: [] as number[],
        dragged: 0,
        over: [] as string[],
        strikes: 0,
    };
    const shut = { door: door !== undefined, at: door?.shape === 'box' ? door.z0 : 0 };
    const held: HeldDoor = {
        key: 'door',
        strike: () => log.strikes++,
        breakOpen: () => {
            shut.door = false;
        },
    };
    const hunt = new BeastHunt({
        physics,
        mayGo,
        mayRear: () => true,
        tread: () => log.treads++,
        scrape: () => log.scrapes++,
        cry: (_kind, _at, cry) => log.cries.push(cry),
        couldBeSeen: () => view.offCentre !== undefined,
        offCentre: () => view.offCentre,
        figure: {
            prepare: () => true,
            show: () => log.shown++,
            hide: () => log.hidden++,
            pose: ({ feet, turn }, { rear, low, bend }, burning) => {
                log.poses.push({ x: feet[0], z: feet[2], low, reared: rear * (1 - low), turn, bend });
                log.at.push([feet[0], feet[2]]);
                log.heights.push(feet[1]);
                log.reared = rear;
                log.burning = burning;
            },
        },
        statues: {
            stoneNearby: stone,
            take: () => {
                log.place = 'empty';
                return { feet: home, turn: 0, stone };
            },
            restore: () => {
                log.place = 'stands';
            },
            giveBack: () => {
                log.place = 'stands';
            },
            lose: () => {
                log.place = 'lost';
            },
        },
        growl: (from) => {
            log.growling = from !== undefined;
        },
        maul: () => log.mauled++,
        findWay: (kind, from, to) =>
            new WayFinder(
                { floorAt: (at, feet) => physics.floorAt(at, feet), obstacles: new Obstacles(() => colliders), mayGo },
                { ...beasts[kind].body, climbs: beasts[kind].climbs },
                { from, aim: to, isThere: (at) => Math.hypot(at[0] - to[0], at[2] - to[2]) < 0.5 },
            ),
        doorBefore: (_kind, [, , z]) => (shut.door && Math.abs(z - shut.at) < 1.2 ? held : undefined),
        dragOff: () => {
            if (drags) log.dragged++;
            return drags;
        },
        over: (how) => log.over.push(how),
    });
    const run = (seconds: number, each: (t: number) => void = () => undefined) => {
        for (let t = 0; t < seconds; t += frame) {
            each(t);
            hunt.update({ deltaSeconds: frame, feet: player.feet, eyeHeight: 1.6, speed: player.speed });
        }
    };
    const begin = () => hunt.begin(usual, 'wolf', player.feet);
    /** Has the goat come from where the wolf stands, by a way straight to the player. */
    const come = (way: Vec3[] = [home, player.feet]) => hunt.comeAlong('hellStatue', way);
    const state = () => hunt.now?.hunt.state;
    return { hunt, player, view, log, run, begin, come, state };
};

describe('the wolf in the world', () => {
    test('wakes behind them, reaches someone who never looks, and never stands in its place again', () => {
        const { hunt, log, run, begin, state } = clearing();
        expect(begin()).toBe(true);
        expect(hunt.now?.distance).toBe(13);
        expect(log.place).toBe('empty');
        run(1);
        expect(log.at[0][1]).toBeGreaterThan(5);
        expect(log.growling).toBe(true);
        for (let t = 0; t < 40 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
        run(overAfter + 0.2);
        expect(hunt.now).toBeUndefined();
        expect(log.hidden).toBeGreaterThan(0);
        expect(log.place).toBe('lost');
        expect(log.growling).toBe(false);
    });

    test('is turned to stone by a stare, stands there, and is gone once left behind', () => {
        const { hunt, player, view, log, run, begin, state } = clearing();
        begin();
        run(9);
        expect(hunt.colliders()).toHaveLength(0);
        view.offCentre = 0.1;
        run(3);
        const [stopped] = log.at.slice(-1);
        run(huntConfig.holds + 1);
        expect(state()).toBe('stone');
        expect(log.at.at(-1)).toEqual(stopped);
        expect(log.burning).toBe(0);
        expect(hunt.colliders().length).toBeGreaterThan(0);
        view.offCentre = undefined;
        run(5);
        expect(state()).toBe('stone');
        expect(log.place).toBe('empty');
        player.feet = [0, 0, -30];
        run(0.1);
        expect(hunt.now).toBeUndefined();
        expect(log.place).toBe('stands');
    });

    test('goes round what the player went round', () => {
        const wall: Collider = { shape: 'box', x0: -4, x1: 4, z0: -1.4, z1: -1, bottom: 0, top: 4 };
        const { player, log, run, begin, state } = clearing([wall]);
        begin();
        const way: Vec2[] = [
            [0, 0],
            [5.5, 0],
            [5.5, -3],
            [0, -3],
        ];
        let leg = 0;
        player.speed = 1.45;
        run(16, () => {
            const [tx, tz] = way[Math.min(leg + 1, way.length - 1)];
            const [dx, dz] = [tx - player.feet[0], tz - player.feet[2]];
            const left = Math.hypot(dx, dz);
            if (left < 0.1) {
                if (leg + 1 < way.length - 1) leg++;
                return;
            }
            const step = Math.min(left, 1.45 * frame);
            player.feet = [player.feet[0] + (dx / left) * step, 0, player.feet[2] + (dz / left) * step];
        });
        player.speed = 0;
        for (let t = 0; t < 40 && state() === 'hunting'; t++) run(1);
        expect(state()).not.toBe('stone');
        expect(log.mauled).toBe(1);
        for (const [x, z] of log.at) expect(Math.abs(x) < 4 && z < -1 && z > -1.4).toBe(false);
    });

    test.each(['basalt', 'hellStatue'] as const)('cut from %s, reaches someone with their back to a rock', (stone) => {
        // As close beside the player as they can stand.
        const rock: Collider = { shape: 'circle', center: [1.3, 0], radius: 1, bottom: 0, top: 3 };
        const { log, run, begin, come } = clearing([rock], undefined, { stone });
        if (stone === 'hellStatue') come();
        else begin();
        run(40);
        expect(log.mauled).toBe(1);
    });

    test('does not leap through a thin wall they stand against', () => {
        const wall: Collider = { shape: 'box', x0: -30, x1: 30, z0: 0.35, z1: 0.45, bottom: 0, top: 3 };
        const { player, log, run, begin } = clearing([wall]);
        // They pass the wall by a door that shuts behind them.
        player.feet = [0, 0, 2.5];
        expect(begin()).toBe(true);
        run(1);
        player.feet = [0, 0, 0];
        run(40);
        expect(log.mauled).toBe(0);
    });

    test('comes no nearer than it may, waits, and gives up', () => {
        const { player, log, run, begin, state } = clearing([], ([, , z]) => z > 4);
        player.feet = [0, 0, 5];
        begin();
        run(2);
        player.feet = [0, 0, 0];
        run(30);
        expect(state()).toBe('stone');
        expect(log.mauled).toBe(0);
        for (const [, z] of log.at) expect(z).toBeGreaterThan(3.9);
    });

    test('held up by a wall it cannot get round, stops and turns to stone', () => {
        const ring = (x0: number, x1: number, z0: number, z1: number): Collider => ({
            shape: 'box',
            x0,
            x1,
            z0,
            z1,
            bottom: 0,
            top: 4,
        });
        const walls = [ring(-3, 3, -13, -12), ring(-3, 3, -7, -6), ring(-3, -2, -13, -6), ring(2, 3, -13, -6)];
        const { player, view, log, run, begin, state } = clearing(walls);
        begin();
        player.feet = [0, 0, -9.5];
        run(1);
        // Seen at the edge of the view, so that it stays once it is stone.
        view.offCentre = 1;
        run(60);
        expect(state()).toBe('stone');
        expect(log.mauled).toBe(0);
        const [last, before] = [log.at.at(-1), log.at.at(-200)];
        expect(last).toEqual(before);
    });

    test('stays in its place where no way leads from it to them', () => {
        const wall = (x0: number, x1: number, z0: number, z1: number): Collider => ({
            shape: 'box',
            x0,
            x1,
            z0,
            z1,
            bottom: 0,
            top: 4,
        });
        const round = [wall(-9, 9, 4, 5), wall(-9, 9, 16, 17), wall(-9, -8, 4, 17), wall(8, 9, 4, 17)];
        const { log, begin } = clearing(round);
        expect(begin()).toBe(false);
        expect(log.place).toBe('stands');
    });

    test('comes by the way they walked past it, where it cannot come straight', () => {
        const wall: Collider = { shape: 'box', x0: -9, x1: 9, z0: 4, z1: 5, bottom: 0, top: 4 };
        const { player, log, run, begin, state } = clearing([wall]);
        const way: Vec2[] = [
            [0, 10],
            [11, 10],
            [11, 0],
            [0, 0],
        ];
        for (const [from, to] of [0, 1, 2].map((leg) => [way[leg], way[leg + 1]]))
            for (let share = 0; share <= 1; share += 0.1) {
                player.feet = [from[0] + (to[0] - from[0]) * share, 0, from[1] + (to[1] - from[1]) * share];
                run(frame);
            }
        expect(begin()).toBe(true);
        for (let t = 0; t < 60 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
    });

    test('called off, is stone where it stands', () => {
        const { hunt, log, run, begin, state } = clearing();
        begin();
        run(3);
        hunt.abandon();
        expect(state()).toBe('stone');
        expect(log.growling).toBe(false);
    });
});

describe('the spring of the wolf', () => {
    const { gathers = 0 } = beasts.wolf.leap;
    const { leaps, shuts } = huntConfig.caught;

    test('begins crouched, bursts, and ends with its jaws shut as the eyes of the player do', () => {
        expect(gathers).toBeGreaterThan(0);
        expect(springAt(gathers, gathers)).toMatchObject({ coil: 1, leap: 0 });
        // Most of the way is behind it halfway through.
        expect(springAt((gathers + leaps) / 2, gathers).leap).toBeGreaterThan(0.75);
        expect(springAt(leaps, gathers)).toMatchObject({ coil: 0, leap: 1 });
        const gapes = [gathers, (gathers + leaps) / 2, leaps + shuts].map((at) => springAt(at, gathers).gape);
        expect(gapes[1]).toBeGreaterThan(0.75);
        expect(gapes[2]).toBeLessThan(0.1);
    });

    test.each([30, 60, 144])(
        'stays put until it lets go, and is there as its leap ends, at %i pictures a second',
        (rate) => {
            const wolf: Parameters<typeof leapAt>[0] = {
                kind: 'wolf',
                hunt: { state: 'caught', speed: 1, watchedFor: 0, unwatchedFor: 0, waitedFor: 0, seconds: 0 },
                feet: [0, 0, 2],
                turn: Math.PI,
                pose: { walked: 0, headYaw: 0, headPitch: 0, gape: 0, leap: 0, coil: 0, rear: 0, low: 0, bend: 0 },
            };
            const player = { feet: [0, 0, 0] as Vec3, eyeHeight: 1.62, deltaSeconds: 1 / rate };
            while (wolf.hunt.seconds < leaps) {
                wolf.hunt = { ...wolf.hunt, seconds: wolf.hunt.seconds + 1 / rate };
                leapAt(wolf, player);
                if (wolf.hunt.seconds <= gathers) expect(wolf.feet).toEqual([0, 0, 2]);
            }
            expect(wolf.feet[2]).toBeCloseTo(beasts.wolf.leap.stops, 5);
            expect(wolf.feet[1]).toBeCloseTo(1.62 - beasts.wolf.leap.height, 5);
            expect(wolf.pose.leap).toBe(1);
        },
    );
});

/** Steps going up from z = 9 to a floor 1.8 m up, which runs on from z = 6. */
const flight: FloorRegion[] = [
    ...Array.from({ length: 10 }, (_, step) => ({
        x0: -2,
        x1: 2,
        z0: 9 - (step + 1) * 0.3,
        z1: 9 - step * 0.3,
        height: (step + 1) * 0.18,
        water: false,
    })),
    { x0: -8, x1: 8, z0: -20, z1: 6, height: 1.8, water: false },
];

/** A tunnel a metre wide from z = 9 to z = 5, as low as the lowest in hell, through a wall across everything. */
const tunnel: (Collider & { shape: 'box' })[] = [
    { shape: 'box', x0: -40, x1: -0.5, z0: 5, z1: 9 },
    { shape: 'box', x0: 0.5, x1: 40, z0: 5, z1: 9 },
    { shape: 'box', x0: -0.5, x1: 0.5, z0: 5, z1: 9, bottom: 1.15 },
];

describe('the goat in the world', () => {
    const goat = { stone: 'hellStatue' as const };

    test('comes on all fours with a tread, rears up near them, and has them', () => {
        const { hunt, log, run, come, state } = clearing([], undefined, goat);
        expect(come()).toBe(true);
        run(4);
        expect(log.reared).toBe(0);
        expect(log.treads).toBeGreaterThan(2);
        for (let t = 0; t < 60 && (hunt.now?.distance ?? 0) > 3; t++) run(0.5);
        expect(log.reared).toBe(1);
        for (let t = 0; t < 20 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
        run(overAfter + 0.2);
        expect(log.over).toEqual(['caught']);
        expect(log.place).toBe('stands');
    });

    test('never comes out of nothing before their eyes', () => {
        const { hunt, view, come } = clearing([], undefined, goat);
        view.offCentre = 0.5;
        expect(come()).toBe(false);
        expect(hunt.now).toBeUndefined();
    });

    test('crawls through a tunnel on its belly, down before its mouth and along its middle, and rises after it', () => {
        const { log, run, come, state } = clearing(tunnel, undefined, goat);
        come([home, [0.18, 0, 9.5], [0.18, 0, 4.5], [0, 0, 0]]);
        for (let t = 0; t < 40 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
        // Its head and its hind legs are out of the tunnel too before it is up.
        const inside = log.poses.filter(({ z }) => z > 5 - 0.7 && z < 9 + 1);
        expect(inside.length).toBeGreaterThan(100);
        for (const { low, reared } of inside) {
            expect(low).toBeGreaterThan(0.8);
            expect(reared).toBeLessThan(0.05);
        }
        for (const { x } of log.poses.filter(({ z }) => z > 5.5 && z < 8)) expect(Math.abs(x)).toBeLessThan(0.08);
        expect(log.poses[0].low).toBe(0);
        expect(log.poses.at(-1)).toMatchObject({ low: 0 });
        expect(log.poses.at(-1)?.reared).toBeGreaterThan(0.5);
    });

    test('squares up before a tunnel it comes at from the side, and folds round the corner', () => {
        const { log, run, come, state } = clearing(tunnel, undefined, goat);
        come([
            [6, 0, 9.6],
            [0.4, 0, 9.6],
            [0.2, 0, 8.6],
            [0.2, 0, 4.5],
            [0, 0, 0],
        ]);
        for (let t = 0; t < 60 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
        const entering = log.poses.filter(({ z }) => z > 8.6 && z < 9.4);
        expect(entering.length).toBeGreaterThan(20);
        for (const { x, turn } of entering) {
            expect(Math.abs(x)).toBeLessThan(0.25);
            expect(-Math.cos(turn)).toBeGreaterThan(0.9);
        }
        expect(Math.max(...log.poses.map(({ bend }) => Math.abs(bend)))).toBeGreaterThan(0.5);
    });

    test('never catches up with someone who crouches on through a tunnel', () => {
        const long = tunnel.map((collider) => ({ ...collider, z0: -40 }));
        const { hunt, player, log, run, come } = clearing(long, undefined, goat);
        player.feet = [0, 0, 6];
        come([home, player.feet]);
        run(8, () => {
            player.feet = [0, 0, player.feet[2] - 0.7 * frame];
        });
        expect(log.poses.at(-1)?.low).toBe(1);
        const { distance = 0 } = hunt.now ?? {};
        run(30, () => {
            player.feet = [0, 0, player.feet[2] - 0.7 * frame];
        });
        expect(hunt.now?.distance).toBeGreaterThan(distance);
        expect(log.mauled).toBe(0);
    });

    test('goes on all fours, and does not rear up, under something hung too low for its horn', () => {
        const { log, run, come } = clearing(
            [{ shape: 'box', x0: -9, x1: 9, z0: -9, z1: 20, bottom: 2 }],
            undefined,
            goat,
        );
        come();
        run(30);
        expect(log.mauled).toBe(1);
        for (const { low, reared } of log.poses) expect([low, reared]).toEqual([0, 0]);
    });

    test('is stopped by no stare', () => {
        const { view, log, run, come } = clearing([], undefined, goat);
        come();
        run(2);
        view.offCentre = 0.1;
        run(30);
        expect(log.mauled).toBe(1);
        expect(log.burning).toBeGreaterThan(0);
    });

    test('never catches someone who walks on', () => {
        const { player, log, run, come } = clearing([], undefined, goat);
        come();
        player.speed = 1.45;
        run(60, () => {
            player.feet = [0, 0, player.feet[2] - 1.45 * frame];
        });
        expect(log.mauled).toBe(0);
    });

    test('is left behind only where nobody sees it', () => {
        const { hunt, player, view, log, run, come } = clearing([], undefined, goat);
        come();
        run(1);
        view.offCentre = 0.5;
        player.feet = [0, 0, -huntConfig.lost];
        run(1);
        expect(hunt.now).toBeDefined();
        view.offCentre = undefined;
        run(1);
        expect(hunt.now).toBeUndefined();
        expect(log.over).toEqual(['lost']);
    });

    test('finds the shorter way round when they double back', () => {
        const wall: Collider = { shape: 'box', x0: -6, x1: 4, z0: 4, z1: 5, bottom: 0, top: 4 };
        const { player, log, run, come, state } = clearing([wall], undefined, goat);
        // The long way round is all it is given.
        come([home, [-9, 0, 13], [-9, 0, 0], player.feet]);
        for (let t = 0; t < 60 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
        expect(Math.max(...log.at.map(([x]) => x))).toBeGreaterThan(4);
    });

    test('breaks down a door shut in its face', () => {
        const walls: Collider[] = [
            { shape: 'box', x0: -40, x1: -0.6, z0: 5, z1: 5.2, bottom: 0, top: 4 },
            { shape: 'box', x0: 0.6, x1: 40, z0: 5, z1: 5.2, bottom: 0, top: 4 },
        ];
        const door: Collider = { shape: 'box', x0: -0.6, x1: 0.6, z0: 5, z1: 5.1, bottom: 0, top: 2.2 };
        const { log, run, come } = clearing(walls, undefined, { ...goat, door });
        come();
        run(8.5);
        expect(log.strikes).toBeGreaterThan(0);
        expect(log.at.at(-1)?.[1]).toBeGreaterThan(5);
        run(stalkConfig.door.holds + 14);
        expect(log.mauled).toBe(1);
    });

    test('climbs stairs after them', () => {
        const { player, log, run, come, state } = clearing([], undefined, { ...goat, floorRegions: flight });
        player.feet = [0, 1.8, 0];
        expect(come()).toBe(true);
        for (let t = 0; t < 40 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
        expect(Math.max(...log.heights)).toBeGreaterThan(1.75);
    });

    test('does not come at someone on a floor over its head as if they stood before it', () => {
        const over: FloorRegion[] = [{ x0: -8, x1: 8, z0: -8, z1: 8, height: 3.5, water: false }];
        const { player, log, run, come } = clearing([], undefined, { ...goat, floorRegions: over });
        player.feet = [0, 3.5, 0];
        come();
        run(20);
        expect(log.mauled).toBe(0);
    });
});

describe.each(['basalt', 'hellStatue'] as const)('caught by a beast cut from %s', (stone) => {
    test('they are dragged off in the dark, and it is gone', () => {
        const { hunt, log, run, begin, come, state } = clearing([], undefined, { stone, drags: true });
        if (stone === 'hellStatue') come();
        else begin();
        for (let t = 0; t < 60 && state() !== 'caught'; t++) run(0.1 + 0.4);
        run(goneAfter + 0.1);
        expect(log.dragged).toBe(1);
        expect(hunt.now).toBeUndefined();
        expect(log.growling).toBe(false);
    });
});

describe('the wreck in the works', () => {
    const wreck = { stone: 'robotEnamel' as const };
    const { rises = 0, lasts = 0, falls = 0 } = beasts.wreck.wrecked ?? {};

    test('gets up from where it lay, and lurches after them with a stamp and a scrape', () => {
        const { hunt, log, run, begin } = clearing([], undefined, wreck);
        expect(begin()).toBe(true);
        run(rises * 0.8);
        expect(log.at.every(([x, z]) => x === home[0] && z === home[2])).toBe(true);
        expect(log.poses[0].low).toBeGreaterThan(0.95);
        run(rises * 0.3);
        expect(log.poses.at(-1)?.low).toBe(0);
        const treads = log.treads;
        run(6);
        expect(hunt.now?.distance).toBeLessThan(9);
        expect(log.treads - treads).toBeGreaterThan(3);
        expect(log.scrapes).toBeGreaterThan(3);
        run(20);
        expect(log.mauled).toBe(1);
        expect(log.place).toBe('lost');
        expect(log.cries.slice(0, 2)).toEqual(['rouses', 'stands']);
    });

    test('is stopped by no stare, and slower than someone who walks', () => {
        const { player, view, run, begin, state, hunt } = clearing([], undefined, wreck);
        begin();
        view.offCentre = 0;
        player.speed = 1.45;
        run(20, () => {
            player.feet = [0, 0, player.feet[2] - 1.45 * frame];
        });
        expect(state()).toBe('hunting');
        expect(hunt.now?.distance).toBeGreaterThan(16);
    });

    test('is thrown forward each time its motor catches, and falls back to its usual pace', () => {
        const { hunt, log, run, begin, player } = clearing([], undefined, wreck);
        const { pace = 0, catches } = beasts.wreck;
        begin();
        run(rises);
        const speeds: number[] = [];
        run(40, () => {
            const { at: [x, z] = [0, 0], hunt: { speed } = { speed: 0 } } = hunt.now ?? {};
            player.feet = [x, 0, z - 8];
            speeds.push(speed);
        });
        expect(log.cries.filter((cry) => cry === 'catches').length).toBeGreaterThanOrEqual(2);
        expect(Math.max(...speeds)).toBeCloseTo(catches?.pace ?? 0);
        expect(speeds.filter((speed) => Math.abs(speed - pace) < 0.01).length / speeds.length).toBeGreaterThan(0.6);
    });

    test.each([
        ['up', 0.17],
        ['down', -0.17],
    ])('is no good on stairs %s: slow, never thrown forward, and down on its knees time and again', (_way, rise) => {
        // Eighteen steps, from z = 9 to z = 4, and a floor at the end of them.
        const [steps, going] = [18, 5 / 18];
        const floorRegions: FloorRegion[] = Array.from({ length: steps }, (_, index) => ({
            x0: -2,
            x1: 2,
            z0: index === steps - 1 ? -20 : 9 - (index + 1) * going,
            z1: 9 - index * going,
            height: (index + 1) * rise,
            water: false,
        }));
        const { hunt, log, run, begin, player, state } = clearing([], undefined, { ...wreck, floorRegions });
        const { pace = 0, stumbles } = beasts.wreck;
        player.feet = [0, steps * rise, -8];
        expect(begin()).toBe(true);
        run(rises);
        const onStairs: number[] = [];
        for (let t = 0; t < 120 && (hunt.now?.at[1] ?? 0) > 4; t += frame) {
            run(frame / 2);
            const { at: [, z] = [0, 0], hunt: { speed } = { speed: 0 } } = hunt.now ?? {};
            // Past the first steps, on which it may still be losing the speed it came with.
            if (z < 7.8 && z > 4.6) onStairs.push(speed);
        }
        expect(state()).toBe('hunting');
        expect(Math.max(...onStairs)).toBeLessThan(pace * 0.7);
        expect(onStairs.length * frame).toBeGreaterThan(3.2 / (stumbles?.pace ?? 1));
        const stumbled = log.cries.filter((cry) => cry === 'stumbles').length;
        expect(stumbled).toBeGreaterThanOrEqual(2);
        const lows = log.poses.map(({ low }) => low);
        const kneels = lows.filter((low, index) => low === 0.5 && lows[index - 1] < 0.5).length;
        expect(kneels).toBeGreaterThanOrEqual(stumbled - 1);
        expect(log.cries.filter((cry) => cry === 'stands').length).toBe(1);
        // It gets there all the same.
        run(30);
        expect(log.mauled).toBe(1);
    });

    test('breaks down in the end, and lies in the way', () => {
        const { hunt, view, log, run, begin, player, state } = clearing([], undefined, wreck);
        begin();
        view.offCentre = 1;
        run(rises + lasts + falls + 0.5, () => {
            const { at: [x, z] = [0, 0] } = hunt.now ?? {};
            // Kept a few metres before it all the while.
            player.feet = [x, 0, z - 6];
        });
        expect(state()).toBe('stone');
        expect(log.poses.at(-1)?.low).toBe(1);
        expect(log.burning).toBe(0);
        const [lying] = hunt.colliders();
        expect(lying.top).toBeLessThan(1);
        view.offCentre = undefined;
        player.feet = [0, 0, -400];
        run(0.2);
        expect(log.place).toBe('stands');
    });

    test('called off, goes down where it stands', () => {
        const { hunt, log, run, begin, state } = clearing([], undefined, wreck);
        begin();
        run(rises + 2);
        hunt.abandon();
        run(falls + 0.1);
        expect(state()).toBe('stone');
        expect(log.poses.at(-1)?.low).toBe(1);
        expect(log.growling).toBe(false);
    });

    test('finds a way round what stands between them', () => {
        const wall: Collider = { shape: 'box', x0: -5, x1: 5, z0: 4, z1: 5, bottom: 0, top: 4 };
        const { log, run, begin, state } = clearing([wall], undefined, wreck);
        expect(begin()).toBe(true);
        for (let t = 0; t < 60 && state() === 'hunting'; t++) run(1);
        expect(log.mauled).toBe(1);
        for (const [x, z] of log.at) expect(Math.abs(x) < 5 && z > 4 && z < 5).toBe(false);
    });
});
