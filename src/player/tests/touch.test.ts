import { thumbIntent, thumbStick } from '../touch';

describe('thumbIntent', () => {
    test('stands under a thumb that has hardly moved', () => {
        expect(thumbIntent([3, -4])).toEqual({ forward: 0, strafe: 0, gait: 'walking' });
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

    test('jogs drawn past the walk, and sprints drawn all the way', () => {
        const { reach, jogging, sprinting } = thumbStick;
        expect([reach, jogging, sprinting].map((drawn) => thumbIntent([0, -drawn]).gait)).toEqual([
            'walking',
            'jogging',
            'sprinting',
        ]);
    });

    test('keeps its gait under a thumb that trembles on a border', () => {
        const { jogging, sprinting, sticks } = thumbStick;
        expect(thumbIntent([0, 1 - jogging], 'walking').gait).toBe('walking');
        expect(thumbIntent([0, 1 - jogging], 'jogging').gait).toBe('jogging');
        expect(thumbIntent([0, 1 - sprinting], 'jogging').gait).toBe('jogging');
        expect(thumbIntent([0, 1 - sprinting], 'sprinting').gait).toBe('sprinting');
        expect(thumbIntent([0, sticks + 1 - sprinting], 'sprinting').gait).toBe('jogging');
        expect(thumbIntent([0, sticks + 1 - jogging], 'jogging').gait).toBe('walking');
    });
});
