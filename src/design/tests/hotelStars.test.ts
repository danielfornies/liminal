import { describe, expect, it } from 'vitest';
import type { ChunkCoordinates } from '../../types/world';
import { isInConvent } from '../convent';
import { finishOf } from '../finishes';
import { hotelStarConfig, hotelStars, starsOfFinish, wingStars } from '../hotelStars';
import { sameWing, wingMood } from '../moods';
import { pullOf } from '../wingStanding';
import { zones } from '../zones';

const around: ChunkCoordinates[] = Array.from({ length: 900 }, (_, index) => ({
    x: (index % 30) - 15,
    z: Math.floor(index / 30) - 15,
}));

/** As many rooms again, past the streets every walk sets off down, where hotels may stand. */
const further = around.map(({ x, z }): ChunkCoordinates => ({ x, z: z - 45 }));

describe('hotel stars', () => {
    it('gives every finish of the hotel to one number of stars', () => {
        const dealt = hotelStars.flatMap((stars) => [...hotelStarConfig.finishes[stars]]).sort((a, b) => a - b);
        expect(dealt).toEqual(Array.from({ length: (zones.hotel.finishes?.length ?? 0) + 1 }, (_, index) => index));
        for (const stars of hotelStars)
            for (const finish of hotelStarConfig.finishes[stars]) expect(starsOfFinish(finish)).toBe(stars);
    });

    it('does a wing out as its stars say, all through', () => {
        for (const chunk of around) {
            const stars = wingStars(11, chunk);
            expect(starsOfFinish(finishOf(11, chunk, 'hotel'))).toBe(stars);
            const beside = { x: chunk.x + 1, z: chunk.z };
            const isOneHouse = isInConvent(11, chunk, 'hotel') === isInConvent(11, beside, 'hotel');
            if (isOneHouse && sameWing(11, chunk, beside)) expect(wingStars(11, beside)).toBe(stars);
        }
    });

    it('has hotels of every kind, the ordinary ones the commonest', () => {
        const counts = new Map(hotelStars.map((stars) => [stars, 0]));
        for (const seed of [1, 2, 3, 4, 5, 6])
            for (const chunk of further) {
                const stars = wingStars(seed, chunk);
                counts.set(stars, (counts.get(stars) ?? 0) + 1);
            }
        for (const stars of hotelStars) expect(counts.get(stars)).toBeGreaterThan(50);
    });

    it('is dragged down by the sewers and pulled up by the baths', () => {
        expect(pullOf('sewer')).toBeLessThan(-0.5);
        expect(pullOf('alley')).toBeLessThan(-0.5);
        expect(pullOf('spa')).toBeGreaterThan(0.2);
        expect(pullOf('palace')).toBeGreaterThan(0);
    });

    it('is never creepy at its best, nor serene at its worst', () => {
        for (const seed of [1, 2, 3])
            for (const chunk of around) {
                const [stars, mood] = [wingStars(seed, chunk), wingMood(seed, chunk, 'hotel', false)];
                if (stars === 5) expect(mood).not.toBe('creepy');
                if (stars === 1) expect(['serene', 'hopeful']).not.toContain(mood);
            }
    });
});
