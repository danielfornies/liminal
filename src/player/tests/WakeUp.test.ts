import { worldConfig } from '../../design/worldConfig';
import { WakeUp } from '../WakeUp';

const bed = { pillow: [3, 0.78, 4.25] as [number, number, number], facing: 0 };
const spawn = { position: [4, 3] as [number, number], yaw: -0.2 };

describe('WakeUp', () => {
    test('starts lying on the pillow, eyes shut, looking up', () => {
        const waking = new WakeUp(bed, spawn);
        expect(waking.eyesOpen).toBe(0);
        expect(waking.pose.position[1]).toBeCloseTo(bed.pillow[1], 1);
        expect(waking.pose.pitch).toBeGreaterThan(1);
        expect(waking.done).toBe(false);
    });

    test('ends standing at the spawn, eyes open, facing its way', () => {
        const waking = new WakeUp(bed, spawn);
        for (let step = 0; step < 1000 && !waking.done; step++) waking.advance(1 / 60);
        expect(waking.done).toBe(true);
        expect(waking.eyesOpen).toBe(1);
        const { position, yaw } = waking.pose;
        expect(position).toEqual([spawn.position[0], worldConfig.eyeHeight, spawn.position[1]]);
        expect(yaw).toBeCloseTo(spawn.yaw);
    });

    test('moves the eye smoothly, without jumps between beats', () => {
        const waking = new WakeUp(bed, spawn);
        let last = waking.pose;
        while (!waking.done) {
            waking.advance(1 / 60);
            const { position, yaw } = waking.pose;
            expect(Math.hypot(...position.map((value, axis) => value - last.position[axis]))).toBeLessThan(0.05);
            expect(Math.abs(yaw - last.yaw)).toBeLessThan(0.05);
            last = waking.pose;
        }
    });
});
