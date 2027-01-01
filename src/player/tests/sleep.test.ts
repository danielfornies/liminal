import { worldConfig } from '../../design/worldConfig';
import type { Vec3 } from '../../types/geometry';
import {
    comingRound,
    draggedSeconds,
    type EyePose,
    type EyeSequence,
    fallingAsleep,
    goingOut,
    type SceneSound,
    wakingUp,
} from '../sleep';

const bed = { pillow: [3, 0.78, 4.25] as [number, number, number], facing: 0 };
const spawn = { position: [4, 3] as [number, number], yaw: -0.2, height: 0 };
const somewhere: EyePose = { position: [4.6, worldConfig.eyeHeight, 1], yaw: Math.PI, pitch: 0 };

/** Plays the scene through at 60 frames a second, and returns the sounds it asked for, with their times. */
const playThrough = (sequence: EyeSequence, check: (from: EyePose, to: EyePose) => void = () => {}) => {
    let last = sequence.pose;
    const heard: { seconds: number; sound: SceneSound; eyesOpen: number }[] = [];
    for (let step = 0; step < 2000 && !sequence.done; step++) {
        for (const sound of sequence.advance(1 / 60))
            heard.push({ seconds: (step + 1) / 60, sound, eyesOpen: sequence.eyesOpen });
        check(last, sequence.pose);
        last = sequence.pose;
    }
    return heard;
};

/** Neither the eye nor where it looks jumps from one frame to the next. */
const smooth = (from: EyePose, to: EyePose) => {
    expect(Math.hypot(...to.position.map((value, axis) => value - from.position[axis]))).toBeLessThan(0.05);
    expect(Math.abs(Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw)))).toBeLessThan(0.05);
};

describe('waking up', () => {
    test('starts lying on the pillow, eyes shut, looking up', () => {
        const waking = wakingUp(bed, spawn);
        expect(waking.eyesOpen).toBe(0);
        expect(waking.pose.position[1]).toBeCloseTo(bed.pillow[1], 1);
        expect(waking.pose.pitch).toBeGreaterThan(1);
        expect(waking.done).toBe(false);
    });

    test('ends standing at the spawn, eyes open, facing its way, without a jump on the way', () => {
        const waking = wakingUp(bed, spawn);
        playThrough(waking, smooth);
        expect(waking.done).toBe(true);
        expect(waking.eyesOpen).toBe(1);
        const { position, yaw } = waking.pose;
        expect(position).toEqual([spawn.position[0], worldConfig.eyeHeight, spawn.position[1]]);
        expect(yaw).toBeCloseTo(spawn.yaw);
    });

    test('hears no knock unless knocked awake', () => {
        expect(playThrough(wakingUp(bed, spawn))).toEqual([]);
    });

    test('knocked awake, hears one knock at the door with the eyes still shut, and stays shut a while after', () => {
        const waking = wakingUp(bed, spawn, true);
        const heard = playThrough(waking, smooth);
        expect(heard.map(({ sound }) => sound)).toEqual(['knock']);
        expect(heard[0].eyesOpen).toBe(0);
        const shutAfter = wakingUp(bed, spawn, true);
        shutAfter.advance(heard[0].seconds + 2);
        expect(shutAfter.eyesOpen).toBe(0);
        expect(waking.eyesOpen).toBe(1);
        expect(waking.pose.position).toEqual([spawn.position[0], worldConfig.eyeHeight, spawn.position[1]]);
    });
});

describe('falling asleep', () => {
    test('starts where the eye is, open', () => {
        const sleeping = fallingAsleep(bed, spawn, somewhere);
        expect(sleeping.pose).toEqual({ ...somewhere, roll: 0 });
        expect(sleeping.eyesOpen).toBe(1);
    });

    test('ends lying on the pillow with the eyes shut, without a jump on the way', () => {
        const sleeping = fallingAsleep(bed, spawn, somewhere);
        playThrough(sleeping, smooth);
        expect(sleeping.done).toBe(true);
        expect(sleeping.eyesOpen).toBe(0);
        expect(sleeping.last.position).toEqual(bed.pillow);
        expect(sleeping.last.pitch).toBeGreaterThan(1);
    });

    test('lies down where waking up gets up', () => {
        expect(fallingAsleep(bed, spawn, somewhere).last).toEqual(wakingUp(bed, spawn).pose);
    });
});

describe('comingRound', () => {
    const feet: Vec3 = [4, -13.5, 7];

    test('lies on the floor in the dark while they are dragged, then stands where it lay', () => {
        const scene = comingRound(feet, 1);
        expect(scene.pose.position[1]).toBeCloseTo(feet[1] + 0.17);
        scene.advance(draggedSeconds - 0.1);
        expect(scene.eyesOpen).toBe(0);
        while (!scene.done) scene.advance(1 / 30);
        expect(scene.eyesOpen).toBe(1);
        const { position, yaw } = scene.last;
        expect(position).toEqual([4, feet[1] + worldConfig.eyeHeight, 7]);
        expect(yaw).toBe(1);
    });
});

describe('going out in the morning', () => {
    test('carries the eye up to the open door without a jump, facing out, its eyes open', () => {
        const from: EyePose = { position: [0.7, worldConfig.eyeHeight, -7.3], yaw: -4.4, pitch: -0.2 };
        const out = goingOut(from, { position: [0, -7.1], yaw: Math.PI / 2 });
        playThrough(out, smooth);
        const { position, yaw } = out.pose;
        expect(position[0]).toBeGreaterThan(0.15);
        expect(position[0]).toBeLessThan(0.35);
        expect(position[2]).toBeCloseTo(-7.1);
        expect(Math.cos(yaw - Math.PI / 2)).toBeCloseTo(1);
        expect(out.eyesOpen).toBe(1);
    });
});
