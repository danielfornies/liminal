import { describe, expect, it } from 'vitest';
import { hash } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import { type Mood, moods } from '../../types/moods';
import type { ZoneId } from '../../types/world';
import { wingTheme } from '../dressing';
import { evenedOdds, type Fullness, fullnessConfig, fullnessOf } from '../fullness';
import { wingCellOf } from '../moods';

const seeds = Array.from({ length: 60 }, (_, index) => hash(index, 'fullness'));

/** As much of a chunk as its fullness and its theme are read from. */
const infoAt = (worldSeed: number, x: number, z: number, zone: ZoneId, mood: Mood) =>
    ({
        worldSeed,
        coordinates: { x, z },
        record: { zone, archetype: 'openOffice', variant: 0, mood },
    }) as ChunkInfo;

const share = (zone: ZoneId, mood: Mood, fullness: Fullness): number =>
    seeds.filter((seed) => fullnessOf(infoAt(seed, 3, 5, zone, mood)) === fullness).length / seeds.length;

describe('how full a wing is', () => {
    it('is one thing for a whole wing, dressed with one thing throughout', () => {
        const byWing = new Map<string, string>();
        for (let x = 0; x < 16; x++)
            for (let z = 0; z < 16; z++) {
                const info = infoAt(7, x, z, 'office', 'lonely');
                const { cell } = wingCellOf(7, info.coordinates);
                const key = `${cell.x},${cell.z}`;
                const held = `${fullnessOf(info)} ${wingTheme(info)?.name}`;
                expect(byWing.get(key) ?? held).toBe(held);
                byWing.set(key, held);
            }
        expect(new Set(byWing.values()).size).toBeGreaterThan(1);
    });

    it('leaves some wings of every mood bare, and a solitary one more often than a curious one', () => {
        for (const mood of moods) expect(share('office', mood, 'bare')).toBeGreaterThan(0);
        expect(share('office', 'solitary', 'bare')).toBeGreaterThan(share('office', 'curious', 'bare'));
        expect(share('desert', 'lonely', 'bare')).toBeGreaterThan(share('furnitureStore', 'lonely', 'bare'));
    });

    it('never empties the rooms of home', () => {
        for (const seed of seeds) expect(fullnessOf(infoAt(seed, 3, 5, 'house', 'solitary'))).toBe('livedIn');
    });

    it('puts nothing in a bare wing', () => {
        const { dressing, leftBehind, kinds } = fullnessConfig.traits.bare;
        expect([dressing, leftBehind, kinds]).toEqual([0, 0, 0]);
    });

    it('evens odds out as the dream frays, and never allows what they rule out', () => {
        const odds = { clear: 8, fog: 0.5, storm: 0 };
        expect(evenedOdds(odds, 0)).toEqual(odds);
        const frayed = evenedOdds(odds, 1);
        expect(frayed.storm).toBe(0);
        expect((frayed.clear ?? 0) / (frayed.fog ?? 1)).toBeLessThan(2);
    });
});
