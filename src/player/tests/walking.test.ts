import { PerspectiveCamera } from 'three';
import type { ChunkContents } from '../../types/chunk';
import type { Collider, FootstepSurface } from '../../types/world';
import { WorldPhysics } from '../../world/WorldPhysics';
import { type FootstepEvent, PlayerController } from '../PlayerController';
import type { MovementIntent, PlayerInput } from '../PlayerInput';
import { staminaConfig } from '../Stamina';

const frame = 1 / 60;

/** Someone standing at `[0, 0]` on a level floor without end, facing -z. */
const walker = ({
    colliders = [],
    ground = () => 0,
    surface = 'tile',
}: {
    colliders?: Collider[];
    ground?: (z: number) => number;
    surface?: FootstepSurface;
} = {}) => {
    const chunk = {
        colliders,
        floorRegions: [],
        elevation: 0,
        ground: ([, z]: [number, number]) => ground(z),
    } as unknown as ChunkContents;
    const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
    const intent: MovementIntent = { forward: 0, strafe: 0, running: false, crouching: false };
    const input = { movement: () => intent, consumeLook: () => [0, 0], standUp: () => {} } as unknown as PlayerInput;
    const player = new PlayerController(new PerspectiveCamera(), input, physics, () => surface);
    const footsteps: FootstepEvent[] = [];
    player.onFootstep = (step) => footsteps.push(step);
    player.teleport([0, ground(0), 0], 0);
    const play = (seconds: number) => {
        for (let elapsed = 0; elapsed < seconds; elapsed += frame) player.update(frame);
    };
    /** Metres walked in the next second. */
    const pace = () => {
        const from = player.position.z;
        play(1);
        return from - player.position.z;
    };
    return { player, intent, footsteps, play, pace };
};

describe('walking', () => {
    test('thick mud holds the feet a little, but never for long', () => {
        const paceOn = (surface: FootstepSurface) => {
            const { intent, play, pace } = walker({ surface });
            intent.forward = 1;
            play(1);
            return pace();
        };
        const held = paceOn('mud') / paceOn('tile');
        expect(held).toBeLessThan(0.88);
        expect(held).toBeGreaterThan(0.7);
    });

    test('stopping with a foot in the air sets it down once, softly, and then the feet are still', () => {
        const { intent, footsteps, play } = walker();
        intent.forward = 1;
        play(1.5);
        const walked = footsteps.length;
        const { intensity } = footsteps[walked - 1];
        intent.forward = 0;
        play(3);
        expect(footsteps).toHaveLength(walked + 1);
        expect(footsteps[walked].intensity).toBeLessThan(intensity);
    });

    test('pushing against a wall makes no more steps', () => {
        const wall: Collider = { shape: 'box', x0: -2, x1: 2, z0: -2.2, z1: -2, y0: 0, y1: 3 } as unknown as Collider;
        const { player, intent, footsteps, play } = walker({ colliders: [wall] });
        intent.forward = 1;
        play(3);
        expect(player.position.z).toBeGreaterThan(-2);
        const reached = footsteps.length;
        expect(reached).toBeGreaterThan(0);
        play(5);
        expect(footsteps).toHaveLength(reached);
    });

    test('a foot lands harder going down than climbing', () => {
        const hardest = (slope: number) => {
            const { intent, footsteps, play } = walker({ ground: (z) => z * slope });
            intent.forward = 1;
            play(4);
            return Math.max(...footsteps.slice(1).map(({ intensity }) => intensity));
        };
        expect(hardest(0.4)).toBeGreaterThan(hardest(-0.4) * 1.1);
    });
});

describe('running', () => {
    test('gets a fresh body well ahead of a walk, in longer strides rather than hurried ones', () => {
        const { intent, footsteps, play, pace } = walker();
        intent.forward = 1;
        play(1);
        const walking = pace();
        intent.running = true;
        play(1);
        const before = footsteps.length;
        expect(pace()).toBeGreaterThan(walking * 1.7);
        expect(footsteps.length - before).toBeLessThanOrEqual(3);
    });
});

describe('running on and on', () => {
    test('slows the body, then stops it where it is for a few seconds, however hard it is asked to go on', () => {
        const { player, intent, footsteps, play, pace } = walker();
        const { runSeconds, spentSeconds } = staminaConfig;
        intent.forward = 1;
        const walking = (() => {
            play(1);
            return pace();
        })();
        intent.running = true;
        play(1);
        const fresh = pace();
        play(runSeconds - 4);
        const tired = pace();
        expect(tired).toBeLessThan(fresh * 0.9);
        expect(tired).toBeGreaterThan(walking);
        while (!player.stamina.spent) play(frame);
        play(1);
        const steps = footsteps.length;
        expect(pace()).toBeLessThan(0.01);
        expect(footsteps).toHaveLength(steps);
        play(spentSeconds - 1.5);
        expect(pace()).toBeGreaterThan(walking);
    });
});
