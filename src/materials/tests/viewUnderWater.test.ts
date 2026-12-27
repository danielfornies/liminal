import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { hiddenWaterFrames, needsCopy } from '../nodes/viewUnderWater';

const [pond, brook] = [new Object3D(), new Object3D()];

describe('needsCopy', () => {
    it('copies the view while any water shows, and before anything is known', () => {
        expect(needsCopy(new Set([pond, brook]), (water) => water === pond, 1)).toBe(true);
        expect(needsCopy(new Set(), () => true, 1)).toBe(true);
    });

    it('leaves the copy as it was while all water is hidden, but not for long', () => {
        const allHidden = new Set([pond, brook]);
        expect(needsCopy(allHidden, () => true, hiddenWaterFrames - 1)).toBe(false);
        expect(needsCopy(allHidden, () => true, hiddenWaterFrames)).toBe(true);
    });
});
