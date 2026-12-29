import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubStorage } from '../../world/tests/fakeStorage';
import { keepPicture, type PictureSettings, storedPicture } from '../picture';
import { defaultFieldOfView, defaultResolution } from '../quality';

describe('storedPicture', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('is the usual picture for someone who has chosen none, or whose choice makes no sense', () => {
        const items = stubStorage();
        const usual = { quality: 'low', resolution: defaultResolution, blur: true, fieldOfView: defaultFieldOfView };
        expect(storedPicture('low')).toEqual(usual);
        items.set('liminal.quality', 'splendid');
        items.set('liminal.fieldOfView', '170');
        expect(storedPicture('low')).toEqual(usual);
    });

    it('is what was kept, but for the resolution, which lasts a visit', () => {
        stubStorage();
        const kept: PictureSettings = { quality: 'medium', resolution: 'full', blur: false, fieldOfView: 84 };
        keepPicture(kept);
        expect(storedPicture('high')).toEqual({ ...kept, resolution: defaultResolution });
    });
});
