import { thumbIntent, thumbStick } from '../touch';

describe('thumbIntent', () => {
    test('stands under a thumb that has hardly moved', () => {
        expect(thumbIntent([3, -4])).toEqual({ forward: 0, strafe: 0, running: false });
    });

    test('walks the way the thumb is drawn, faster the further, and never faster than a key asks', () => {
        const near = thumbIntent([0, -20]);
        const far = thumbIntent([0, -thumbStick.reach]);
        expect(near.forward).toBeGreaterThanOrEqual(thumbStick.slowest);
        expect(near.forward).toBeLessThan(far.forward);
        expect(far.forward).toBeCloseTo(1);
        expect(thumbIntent([300, 0]).strafe).toBeCloseTo(1);
        const askew = thumbIntent([40, 60]);
        expect(askew.forward).toBeLessThan(0);
        expect(Math.hypot(askew.forward, askew.strafe)).toBeCloseTo(1);
    });

    test('runs only once drawn past the walk', () => {
        expect(thumbIntent([0, -thumbStick.reach]).running).toBe(false);
        expect(thumbIntent([0, -thumbStick.running]).running).toBe(true);
    });
});
