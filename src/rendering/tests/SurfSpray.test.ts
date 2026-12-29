import { describe, expect, test } from 'vitest';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { surfSprayLook } from '../../materials/surfSprayMaterial';
import { SurfSpray } from '../sea/SurfSpray';

describe('the spray off the breakers', () => {
    test('is drawn only by the surf, and never from under the sea', () => {
        const spray = new SurfSpray(createSharedUniforms(), 0, 1);
        expect(spray.mesh.visible).toBe(false);
        spray.update(10, false);
        expect(spray.mesh.visible).toBe(true);
        spray.update(10, true);
        expect(spray.mesh.visible).toBe(false);
        spray.update(surfSprayLook.reach + 1, false);
        expect(spray.mesh.visible).toBe(false);
        spray.update(undefined, false);
        expect(spray.mesh.visible).toBe(false);
    });

    test('is as much as the quality allows', () => {
        const count = (share: number) => new SurfSpray(createSharedUniforms(), 0, share).mesh.count;
        expect(count(0.5)).toBe(count(1) / 2);
    });
});
