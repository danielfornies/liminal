import { expect, test } from 'vitest';
import { steadyLight } from '../../types/lights';
import { lightFieldConfig, spreadOf, toFieldFixture } from '../lightField/bake';

test('a lamp tells the surfaces the very spread and strength the light field gave it, for its shadow to take back', () => {
    for (const candela of [1, 12, 60]) {
        const fixture = toFieldFixture({ position: [0, 0, 0], color: 0xffffff, candela, behavior: steadyLight });
        expect(fixture.reach).toBe(spreadOf({ candela }));
        expect(fixture.g).toBeCloseTo(candela * lightFieldConfig.gain);
    }
});
