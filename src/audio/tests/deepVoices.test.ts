import { leftOfSound } from '../water';

test('the sea keeps all its sound down to the floor of the deep, and next to none of it at the lip', () => {
    for (const depth of [0, 5, 17, 45, 68]) expect(leftOfSound(depth)).toBe(1);
    expect(leftOfSound(74)).toBeLessThan(0.8);
    for (const depth of [79, 80.5, 400]) expect(leftOfSound(depth)).toBeCloseTo(0.15);
});
