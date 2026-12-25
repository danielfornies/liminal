import { CloudNoise, cloudNoiseSize } from '../CloudNoise';

const baked = (steps: (noise: CloudNoise) => void) => {
    const noise = new CloudNoise();
    steps(noise);
    return noise.data;
};

describe("the clouds' noise", () => {
    test('is empty until all of it is baked', () => {
        const noise = new CloudNoise();
        expect(noise.isBaked).toBe(false);
        const unbaked = noise.volume.value;
        noise.bake(false, true);
        expect(noise.isBaked).toBe(true);
        expect(noise.volume.value).not.toBe(unbaked);
    });

    test('comes out alike baked at once or a little at a time', () => {
        const atOnce = baked((noise) => noise.bake(true, true));
        const slowly = baked((noise) => {
            while (!noise.isBaked) noise.bake(false);
        });
        expect(slowly).toEqual(atOnce);
    });

    test('has cloud and gaps in it, and fluff to fray them', () => {
        const data = baked((noise) => noise.bake(true, true));
        for (const channel of [0, 1]) {
            const values = Array.from({ length: cloudNoiseSize ** 3 }, (_, texel) => data[texel * 2 + channel] / 255);
            const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
            expect(mean).toBeGreaterThan(0.25);
            expect(mean).toBeLessThan(0.6);
            expect(Math.min(...values.slice(0, 50_000))).toBeLessThan(0.15);
            expect(Math.max(...values.slice(0, 50_000))).toBeGreaterThan(0.7);
        }
    });
});
