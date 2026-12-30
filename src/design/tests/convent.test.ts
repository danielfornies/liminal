import { describe, expect, it } from 'vitest';
import type { ChunkCoordinates } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { cliffZone, endsInRail } from '../cliffs';
import { isInConvent } from '../convent';
import { parseSteps } from '../dreamSteps';
import { finishOf } from '../finishes';
import { starsOfFinish } from '../hotelStars';

const around: ChunkCoordinates[] = Array.from({ length: 40 * 40 }, (_, index) => ({
    x: (index % 40) - 20,
    z: Math.floor(index / 40) - 20,
}));

/** The rooms each part of the house is there for. */
const own = {
    hotel: ['conventHall', 'friarsCorridor'],
    spa: ['undercroftBaths'],
    cathedral: ['friarsChapel'],
} as const;

describe('the convent on the cliff', () => {
    const { steps } = parseSteps(`${cliffZone},${cliffZone},${cliffZone}`);
    const layout = new WorldLayout(7, { ...emptySave(), steps });

    it('keeps a hotel, the baths and a church among its terraces, mostly in rooms of their own', () => {
        for (const [zone, rooms] of Object.entries(own) as [keyof typeof own, readonly string[]][]) {
            const wing = around.filter((chunk) => layout.zoneOf(chunk) === zone && isInConvent(7, chunk, zone));
            expect(wing.length, zone).toBeGreaterThan(3);
            const laid = wing.map((chunk) => layout.commitInfo(chunk).record.archetype as string);
            expect(laid.filter((room) => rooms.includes(room)).length / laid.length, zone).toBeGreaterThan(0.35);
        }
    });

    it('is as fine a hotel as there is', () => {
        for (const chunk of around.filter((chunk) => isInConvent(7, chunk, 'hotel')))
            expect(starsOfFinish(finishOf(7, chunk, 'hotel'))).toBe(5);
    });

    it('ends some of its terraces in a railing and some in a crag, and always in a railing toward open country', () => {
        const ends = around.map(({ x, z }) => endsInRail(7, `${x},${z}`, [cliffZone, cliffZone]));
        expect(ends).toContain(true);
        expect(ends).toContain(false);
        for (const open of ['field', 'cemetery', 'backyards'] as const)
            expect(endsInRail(7, '0,0', [cliffZone, open])).toBe(true);
    });
});
