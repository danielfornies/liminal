import { PerspectiveCamera } from 'three';
import type { ChunkContents } from '../../types/chunk';
import type { Gait } from '../../types/gait';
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
    const intent: MovementIntent = { forward: 0, strafe: 0, gait: 'walking', crouching: false };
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

describe('jogging and sprinting', () => {
    const paceAt = (gait: Gait, ground?: (z: number) => number) => {
        const { intent, play, pace } = walker({ ground });
        intent.forward = 1;
        intent.gait = gait;
        play(3);
        return pace();
    };

    test('each get a fresh body well ahead of the last, in longer strides rather than hurried ones', () => {
        expect(paceAt('jogging')).toBeGreaterThan(paceAt('walking') * 1.5);
        expect(paceAt('sprinting')).toBeGreaterThan(paceAt('jogging') * 1.35);
        const { intent, footsteps, play } = walker();
        intent.forward = 1;
        intent.gait = 'sprinting';
        play(1);
        const before = footsteps.length;
        play(1);
        expect(footsteps.length - before).toBeLessThanOrEqual(3);
    });

    test('are slower uphill, a little quicker down an easy slope, and careful down a steep one', () => {
        for (const gait of ['walking', 'jogging', 'sprinting'] as const) {
            const level = paceAt(gait);
            expect(paceAt(gait, (z) => z * -0.15)).toBeLessThan(level * 0.92);
            expect(paceAt(gait, (z) => z * 0.1)).toBeGreaterThan(level * 1.03);
            expect(paceAt(gait, (z) => z * 0.5)).toBeLessThan(level * 0.95);
        }
    });

    test('stay ahead of a walk on any slope', () => {
        for (const steep of [-0.6, -0.15, 0.15, 0.6])
            expect(paceAt('jogging', (z) => z * steep)).toBeGreaterThan(paceAt('walking', (z) => z * steep) * 1.15);
    });

    test('a jog goes on and on by turns with a walk, and never stops', () => {
        const { player, intent, play, pace } = walker();
        intent.forward = 1;
        const walking = paceAt('walking');
        intent.gait = 'jogging';
        const paces = Array.from({ length: 200 }, () => {
            play(1);
            return pace();
        });
        expect(Math.min(...paces.slice(1))).toBeGreaterThan(walking * 0.95);
        expect(paces.some((metres) => metres < walking * 1.05)).toBe(true);
        const resumed = paces.findLastIndex((metres) => metres > walking * 1.4);
        expect(resumed).toBeGreaterThan(paces.findIndex((metres) => metres < walking * 1.05 && metres > 0.9));
        expect(player.stamina.spent).toBe(false);
    });
});

describe('sprinting on and on', () => {
    test('slows the body, then stops it where it is for a few seconds, however hard it is asked to go on', () => {
        const { player, intent, footsteps, play, pace } = walker();
        const { spentIn, spentSeconds } = staminaConfig;
        intent.forward = 1;
        intent.gait = 'sprinting';
        play(1);
        const fresh = pace();
        play(spentIn.sprinting - 3.5);
        const tired = pace();
        expect(tired).toBeLessThan(fresh * 0.92);
        expect(tired).toBeGreaterThan(2);
        while (!player.stamina.spent) play(frame);
        play(1);
        const steps = footsteps.length;
        expect(pace()).toBeLessThan(0.01);
        expect(footsteps).toHaveLength(steps);
        play(spentSeconds - 1.5);
        expect(pace()).toBeGreaterThan(1.5);
    });
});
