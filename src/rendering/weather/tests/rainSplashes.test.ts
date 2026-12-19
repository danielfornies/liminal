import { coverConfig } from '../CoverMap';
import { splashConfig } from '../RainSplashes';

describe('rain splashes', () => {
    test('every drop lands where the map of cover reaches, so none bursts under a roof', () => {
        expect(splashConfig.span / 2 + coverConfig.recenter).toBeLessThan(coverConfig.size / 2);
    });

    test('a crown stays small, and gone before the next drop lands', () => {
        expect(splashConfig.size).toBeLessThanOrEqual(0.15);
        expect(splashConfig.lifeSeconds).toBeLessThan(0.5);
    });
});
