import { worldConfig } from '../../design/worldConfig';
import { type EyePose, type EyeSequence, fallingAsleep, wakingUp } from '../sleep';

const bed = { pillow: [3, 0.78, 4.25] as [number, number, number], facing: 0 };
const spawn = { position: [4, 3] as [number, number], yaw: -0.2 };
const somewhere: EyePose = { position: [4.6, worldConfig.eyeHeight, 1], yaw: Math.PI, pitch: 0 };

const playThrough = (sequence: EyeSequence, check: (from: EyePose, to: EyePose) => void = () => {}) => {
    let last = sequence.pose;
    for (let step = 0; step < 2000 && !sequence.done; step++) {
        sequence.advance(1 / 60);
        check(last, sequence.pose);
        last = sequence.pose;
    }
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
});

describe('falling asleep', () => {
    test('starts where the eye is, open', () => {
        const sleeping = fallingAsleep(bed, spawn, somewhere);
        expect(sleeping.pose).toEqual(somewhere);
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
