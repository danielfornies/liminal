import { padLook, padSticks, padWalk } from '../pad';

describe('the sticks of a gamepad', () => {
    test('ask nothing while they rest near the middle', () => {
        expect(padWalk([0.1, -0.12], 'sprinting')).toEqual({ forward: 0, strafe: 0, gait: 'walking' });
        expect(padLook([-0.1, 0.1], 1)).toEqual([0, 0]);
    });

    test('walk faster the further they are drawn, and no faster aslant', () => {
        const slow = padWalk([0, -0.3], 'walking');
        expect(slow.forward).toBeGreaterThan(padSticks.slowest);
        expect(slow.forward).toBeLessThan(1);
        expect(padWalk([0, -1], 'jogging')).toEqual({ forward: 1, strafe: 0, gait: 'jogging' });
        const { forward, strafe } = padWalk([1, 1], 'walking');
        expect(Math.hypot(forward, strafe)).toBeCloseTo(1);
        expect(forward).toBeLessThan(0);
        expect(strafe).toBeGreaterThan(0);
    });

    test('turn the view by the time that passed, however many frames that took', () => {
        const [whole] = padLook([1, 0], 0.1);
        expect(whole).toBeCloseTo(padSticks.turning[0] * 0.1);
        expect(padLook([1, 0], 0.05)[0] * 2).toBeCloseTo(whole);
        expect(padLook([0.5, 0], 0.1)[0]).toBeLessThan(whole / 2);
    });
});
