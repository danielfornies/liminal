import { weatherConfig } from '../../../design/weather';
import { weatherExposure, weatherEyeConfig, weatheredHazeDensity } from '../weatherAir';

const { states } = weatherConfig;

describe('the weather on the air', () => {
    test('the eye opens under a grey sky, more in a storm, never past its widest, and not at all under a roof', () => {
        expect(weatherExposure(1, states.overcast)).toBeGreaterThan(1);
        expect(weatherExposure(1, states.storm)).toBeGreaterThan(weatherExposure(1, states.overcast));
        expect(weatherExposure(1, states.storm)).toBeLessThanOrEqual(weatherEyeConfig.widest);
        expect(weatherExposure(0, states.storm)).toBe(1);
    });

    test('a storm stays darker than a clear day, though the eye opens to it', () => {
        const seen = (state: keyof typeof states) => {
            const { fill, sun } = states[state];
            const kept = weatherEyeConfig.fromFill * fill + (1 - weatherEyeConfig.fromFill) * sun;
            return kept * weatherExposure(1, states[state]);
        };
        expect(seen('storm')).toBeLessThan(seen('clear') * 0.6);
    });

    test('fog closes in to its own floor, and leaves the air under a roof alone', () => {
        expect(weatheredHazeDensity(0.01, 1, states.fog)).toBeCloseTo(states.fog.hazeFloor, 6);
        expect(weatheredHazeDensity(0.01, 0, states.fog)).toBe(0.01);
        expect(weatheredHazeDensity(0.03, 1, states.clear)).toBeLessThan(0.03);
    });
});
