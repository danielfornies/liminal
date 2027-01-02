import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubStorage } from '../../world/tests/fakeStorage';
import { keepPicture, type PictureSettings, storedPicture } from '../picture';
import { defaultEdges, defaultFieldOfView, defaultLampShadows, defaultResolution } from '../quality';

describe('storedPicture', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('is the usual picture for someone who has chosen none, or whose choice makes no sense', () => {
        const items = stubStorage();
        const usual = {
            quality: 'low',
            resolution: defaultResolution,
            edges: defaultEdges,
            lampShadows: defaultLampShadows,
            engine: 'steady',
            blur: true,
            lens: true,
            fieldOfView: defaultFieldOfView,
        };
        expect(storedPicture('low', true, 'steady')).toEqual(usual);
        items.set('liminal.quality', 'splendid');
        items.set('liminal.resolution', '4k');
        items.set('liminal.edges', 'jagged');
        items.set('liminal.lampShadows', 'perhaps');
        items.set('liminal.engine', 'steam');
        items.set('liminal.fieldOfView', '170');
        expect(storedPicture('low', true, 'steady')).toEqual(usual);
    });

    it('is what was kept, but for the resolution on a computer, which lasts a visit', () => {
        stubStorage();
        const kept: PictureSettings = {
            quality: 'medium',
            resolution: 'full',
            edges: 'fine',
            lampShadows: 'on',
            engine: 'fast',
            blur: false,
            lens: false,
            fieldOfView: 84,
        };
        keepPicture(kept);
        expect(storedPicture('high', true, 'steady')).toEqual(kept);
        expect(storedPicture('high', false, 'steady')).toEqual({ ...kept, resolution: defaultResolution });
    });
});
