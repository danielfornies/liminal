import { PerspectiveCamera } from 'three';
import { worldConfig } from '../../design/worldConfig';
import type { ChunkContents } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import type { Collider, FloorRegion } from '../../types/world';
import { WorldPhysics } from '../../world/WorldPhysics';
import { type FootstepEvent, PlayerController, type WaterCrossing } from '../PlayerController';
import type { MovementIntent, PlayerInput } from '../PlayerInput';
import { wayOut } from '../PoolClimb';
import { abyssPace, sinkingSpeed, wadingPace } from '../wading';

const frame = 1 / 60;
const depth = 1.3;

/** A pool from z = 0 to -6 and 8 m wide, with steps down from its near edge where x > 4, treads 0.36 m deep. */
const water = (z0: number, z1: number, height: number, x0 = 0): FloorRegion => ({
    x0,
    x1: 8,
    z0,
    z1,
    height,
    water: true,
});
const steps = [1, 2, 3, 4].map((tread) => water(-0.36 * tread, 0.36 - 0.36 * tread, (-depth * tread) / 5, 4));
const pool = [water(-6, 0, -depth), ...steps];

const dive = (colliders: Collider[] = [], floorRegions = pool) => {
    const chunk = { colliders, floorRegions, elevation: 0, ground: () => 0 } as unknown as ChunkContents;
    const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
    const intent: MovementIntent = { forward: 0, strafe: 0, gait: 'walking', crouching: false };
    const input = { movement: () => intent, consumeLook: () => [0, 0], standUp: () => {} } as unknown as PlayerInput;
    const player = new PlayerController(new PerspectiveCamera(), input, physics, () => 'tile');
    const crossings: WaterCrossing[] = [];
    const footsteps: FootstepEvent[] = [];
    player.onWaterCrossing = (crossing) => crossings.push(crossing);
    player.onFootstep = (step) => footsteps.push(step);
    /** Plays until `until` holds, for at most `limit` seconds; the seconds it took. */
    const play = (until: () => boolean, limit = 10): number => {
        let seconds = 0;
        while (!until() && seconds < limit) {
            player.update(frame);
            seconds += frame;
        }
        return seconds;
    };
    return { player, physics, intent, crossings, footsteps, play };
};

const onDeck = ({ position }: PlayerController) => position.z > 0 && Math.abs(position.y) < 0.02;

describe('getting into a pool', () => {
    test('off the edge the body hops up and forward, splashes once and sinks to the floor', () => {
        const { player, intent, crossings, play } = dive();
        player.teleport([2, 0, 0.5], 0);
        intent.forward = 1;
        let highest = 0;
        play(() => {
            highest = Math.max(highest, player.position.y);
            return player.waterDepth > 0;
        });
        expect(highest).toBeGreaterThan(0.1);
        expect(highest).toBeLessThan(0.3);
        expect(player.position.z).toBeLessThan(-0.4);
        const sinking = play(() => player.position.y <= -depth);
        expect(sinking).toBeGreaterThan(0.4);
        expect(sinking).toBeLessThan(1.5);
        expect(crossings.map(({ entering }) => entering)).toEqual([true]);
        expect(crossings[0].strength).toBeGreaterThan(1);
    });

    test('down the steps it walks in without a hop, and with less of a splash', () => {
        const { player, intent, crossings, play } = dive();
        player.teleport([6, 0, 0.5], 0);
        intent.forward = 1;
        let highest = 0;
        play(() => {
            highest = Math.max(highest, player.position.y);
            return player.position.z < -2;
        });
        expect(highest).toBe(0);
        expect(crossings).toHaveLength(1);
        expect(crossings[0].strength).toBeLessThan(0.9);
    });
});

describe('getting out of a pool', () => {
    const climbOut = (x: number) => {
        const scene = dive();
        scene.player.teleport([x, -depth, -1.9], Math.PI);
        scene.play(() => false, 0.5);
        scene.intent.forward = 1;
        return { ...scene, seconds: scene.play(() => onDeck(scene.player)) };
    };

    test('over the edge is a slow heave that ends standing on the deck', () => {
        const { player, seconds, crossings, footsteps, play, intent } = climbOut(2);
        expect(seconds).toBeLessThan(8);
        intent.forward = 0;
        play(() => false, 0.5);
        expect(onDeck(player)).toBe(true);
        expect(crossings.at(-1)?.entering).toBe(false);
        expect(footsteps.filter(({ surface }) => surface === 'tile').length).toBeGreaterThanOrEqual(1);
    });

    test('up the steps is quicker by a second or more', () => {
        expect(climbOut(6).seconds).toBeLessThan(climbOut(2).seconds - 1);
    });

    test('wading along the wall climbs nowhere, and never slips out through it', () => {
        const { player, intent, play } = dive();
        // Mostly along the wall, a little towards it.
        player.teleport([1, -depth, -0.4], -Math.PI / 2 - 0.3);
        play(() => false, 0.2);
        intent.forward = 1;
        play(() => player.position.x > 3);
        expect(player.position.x).toBeGreaterThan(3);
        expect(player.position.y).toBeCloseTo(-depth);
        expect(player.position.z).toBeLessThanOrEqual(0);
    });

    test('at the narrow end of a stream the bank is climbed whichever side of it they push at', () => {
        const stream: FloorRegion = { x0: 0, x1: 0.42, z0: -6, z1: 0, height: -0.6, water: true };
        const { physics } = dive([], [stream]);
        // Slow frames leave a body a stride of theirs short of the bank.
        const out = (wish: Vec2) => wayOut(physics, [0.12, -0.6, -5.78], wish, { surface: -0.12, radius: 0.3 });
        expect(out([-1, 0])?.[0]).toBeLessThan(0);
        expect(out([1, 0])?.[0]).toBeGreaterThan(0.42);
        expect(out([0, -1])?.[2]).toBeLessThan(-6);
        expect(out([0, 1])).toBeUndefined();
    });

    test('a bank a little too high to step onto is climbed, though the ground falls again behind it', () => {
        const stream: FloorRegion = { x0: 0, x1: 2, z0: -2, z1: 2, height: -0.6, water: true };
        const bank = new WorldPhysics({
            around: () => [],
            chunkAt: () =>
                ({
                    colliders: [],
                    floorRegions: [stream],
                    elevation: 0,
                    ground: ([x]: Vec2) => -0.13 + Math.min(0, x) * 0.3,
                }) as unknown as ChunkContents,
        });
        const landing = wayOut(bank, [0.03, -0.6, 0], [-1, 0], { surface: -0.12, radius: 0.3 });
        expect(landing?.[0]).toBeLessThan(0);
        expect(landing?.[1]).toBeGreaterThan(-0.4);
    });

    test('a wall standing on the edge cannot be climbed', () => {
        const wall: Collider = { shape: 'box', x0: 0, x1: 8, z0: 0, z1: 0.24 };
        const { player, intent, play } = dive([wall]);
        player.teleport([2, -depth, -1], Math.PI);
        intent.forward = 1;
        play(() => false, 4);
        expect(player.position.y).toBeCloseTo(-depth);
        expect(player.position.z).toBeLessThan(0);
    });

    test('sitting down or waking elsewhere midway leaves the climb behind', () => {
        const { player, intent, play } = dive();
        player.teleport([2, -depth, -0.3], Math.PI);
        intent.forward = 1;
        play(() => player.position.y > -0.8);
        player.teleport([2, 0, 3], 0);
        intent.forward = 0;
        play(() => false, 0.5);
        expect(player.position.toArray()).toEqual([2, 0, 3]);
    });
});

describe('wading', () => {
    test('is slower the deeper the water, and slower to get going', () => {
        expect(wadingPace(0.3, false)).toBeGreaterThan(wadingPace(1, false));
        const { player, intent, play } = dive();
        player.teleport([2, -depth, -5], Math.PI);
        play(() => false, 0.2);
        intent.forward = 1;
        play(() => false, 0.1);
        expect(player.speed).toBeLessThan(0.35);
        const from = player.position.z;
        play(() => false, 3);
        const pace = (player.position.z - from) / 3;
        expect(pace).toBeGreaterThan(0.4);
        expect(pace).toBeLessThan(0.75);
        expect(player.waterDepth).toBeCloseTo(depth + worldConfig.waterLevel);
    });
});

describe('the lip of the abyss', () => {
    test('a step further down stops coming, and the way back stays free', () => {
        expect(abyssPace(9, 10, 16.1)).toBe(1);
        expect(abyssPace(1, 1.4, Number.POSITIVE_INFINITY)).toBe(1);
        expect(abyssPace(15, 15.8, 16.1)).toBeGreaterThan(0);
        expect(abyssPace(15, 15.8, 16.1)).toBeLessThan(0.6);
        expect(abyssPace(16, 17.4, 16.1)).toBe(0);
        expect(abyssPace(16.5, 16.2, 16.1)).toBe(1);
    });

    test('the water that holds a body back says so only while it pushes on', () => {
        // Two flats of a bed, the far one past the brink.
        const { player, physics, intent, play } = dive([], [water(0, 12, -9), water(-12, 0, -14)]);
        physics.brink = 10;
        player.teleport([4, -9, 3], 0);
        play(() => false, 1);
        expect(player.pushesAtLip).toBe(false);
        intent.forward = 1;
        play(() => player.pushesAtLip);
        expect(player.pushesAtLip).toBe(true);
        expect(player.position.z).toBeGreaterThan(0);
        intent.forward = 0;
        play(() => false, 0.1);
        expect(player.pushesAtLip).toBe(false);
    });

    test('once let go, the water draws a body out and down, faster than anyone sinks', () => {
        const { player, play } = dive([], [water(-60, 12, -90)]);
        player.teleport([4, -9, 3], 0);
        player.drawnOut = [0, -1];
        play(() => false, 4);
        expect(player.position.z).toBeLessThan(-6);
        expect(player.position.y).toBeLessThan(-25);
        const falls = (drawn: boolean) => {
            let speed = 0;
            for (let step = 0; step < 600; step++) speed = sinkingSpeed(speed, 80, 9.8, frame, drawn);
            return speed;
        };
        expect(falls(true)).toBeGreaterThan(falls(false) * 2);
        // And no faster than a body can fall and still see where to.
        expect(falls(true)).toBeLessThan(12);
        player.teleport([4, -9, 3], 0);
        expect(player.drawnOut).toBeUndefined();
    });

    test('a body right under water strides faster than one up to its chest', () => {
        expect(wadingPace(5, false)).toBeGreaterThan(wadingPace(1.2, false));
    });
});
