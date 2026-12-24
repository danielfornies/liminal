import { particleKinds } from '../../../types/zones';
import { channels, particleChannels, textureLayers, vectorLength } from '../atmosphereBlend';

describe('atmosphere channels', () => {
    test('every kind of particle has a channel of its own that reaches the GPU', () => {
        const used = particleKinds.map((kind) => particleChannels[kind]);
        expect(new Set(used).size).toBe(particleKinds.length);
        for (const channel of used) expect(channel).toBeLessThan(textureLayers * 4);
    });

    test('the wind and the open sky reach the GPU, for the swaying leaves and the weather', () => {
        expect(channels.wind).toBeLessThan(textureLayers * 4);
        expect(channels.open).toBeLessThan(textureLayers * 4);
    });

    test('no two quantities share a channel, and all fit in the vector', () => {
        const widths: Partial<Record<keyof typeof channels, number>> = {
            sky: 3,
            ground: 3,
            sun: 3,
            fog: 3,
            zenith: 3,
            particles: particleKinds.length,
            tint: 3,
            shade: 3,
            seaColor: 3,
        };
        const taken = new Set<number>();
        for (const [name, start] of Object.entries(channels) as [keyof typeof channels, number][]) {
            for (let offset = 0; offset < (widths[name] ?? 1); offset++) {
                expect(taken.has(start + offset)).toBe(false);
                taken.add(start + offset);
            }
        }
        expect(Math.max(...taken)).toBe(vectorLength - 1);
    });
});
