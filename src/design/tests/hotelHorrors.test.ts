import type { ChunkInfo } from '../../types/chunk';
import { hotelHorrorOf, hotelHorrors } from '../hotelHorrors';
import { hotelStarConfig, hotelStars } from '../hotelStars';
import { sameWing } from '../moods';

const wingAt = (worldSeed: number, x: number, z: number, finish: number) =>
    hotelHorrorOf({ worldSeed, coordinates: { x, z }, record: { zone: 'hotel', finish } as ChunkInfo['record'] });

describe('hotel horrors', () => {
    const seeds = Array.from({ length: 400 }, (_, index) => index + 1);
    const [worst] = hotelStarConfig.finishes[1];

    it('comes to hotels of one star alone', () => {
        for (const stars of hotelStars)
            for (const finish of hotelStarConfig.finishes[stars]) {
                const met = seeds.some((seed) => wingAt(seed, 0, 0, finish) !== undefined);
                expect(met, `finish ${finish}, of ${stars}`).toBe(stars === 1);
            }
    });

    it('meets every kind, and now and then a wing that is only poor', () => {
        const met = new Map<string, number>();
        for (const seed of seeds) {
            const horror = wingAt(seed, 0, 0, worst) ?? 'plain';
            met.set(horror, (met.get(horror) ?? 0) + 1);
        }
        for (const horror of [...hotelHorrors, 'plain']) expect(met.get(horror) ?? 0, horror).toBeGreaterThan(12);
    });

    it('is the same from one end of a wing to the other', () => {
        for (const seed of seeds.slice(0, 40))
            for (let x = -4; x < 4; x++)
                if (sameWing(seed, { x, z: 2 }, { x: x + 1, z: 2 }))
                    expect(wingAt(seed, x, 2, worst)).toBe(wingAt(seed, x + 1, 2, worst));
    });
});
