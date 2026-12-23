import { expect, test } from 'vitest';
import { ellipsoid } from '../sdf';
import { softened } from '../weathering';

test('a softened solid leaves nothing standing in the air beyond it', () => {
    const { field } = softened(ellipsoid([0, 0, 0], [0.1, 0.06, 0.08]), 0.01, 0.01);
    expect(field(0, 0, 0)).toBeLessThan(0);
    for (let x = -0.6; x <= 0.6; x += 0.1)
        for (let y = -0.6; y <= 0.6; y += 0.1)
            for (let z = -0.6; z <= 0.6; z += 0.1)
                if (Math.hypot(x, y, z) > 0.15) expect(field(x, y, z)).toBeGreaterThan(0);
});
