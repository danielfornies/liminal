import { describe, expect, test } from 'vitest';
import type { ChunkCoordinates } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { latestJourney } from '../journey';
import { blockAt, heldIn, precincts, precinctsHolding, precinctsOf } from '../precincts';

const seeds = [3, 7, 11];
const around = Array.from(
    { length: 40 * 40 },
    (_, index): ChunkCoordinates => ({
        x: (index % 40) - 20,
        z: Math.floor(index / 40) - 20,
    }),
);
const { factories, fairs } = precincts;

describe('places that stand within another', () => {
    test('are of two rooms or four, with the place round them left between any two', () => {
        for (const seed of seeds)
            for (const kind of [factories, fairs]) {
                const rooms = new Map<string, number>();
                for (const chunk of around) {
                    const block = blockAt(seed, chunk, kind);
                    if (!block) continue;

                    const name = `${block.x},${block.z}`;
                    rooms.set(name, (rooms.get(name) ?? 0) + 1);
                    // What stands next to a room of a block is of that block, or open.
                    for (const [dx, dz] of [
                        [1, 0],
                        [0, 1],
                    ]) {
                        const next = blockAt(seed, { x: chunk.x + dx, z: chunk.z + dz }, kind);
                        expect(next ?? block).toEqual(block);
                    }
                }
                for (const count of rooms.values()) expect(count).toBeLessThanOrEqual(4);
                expect(rooms.size).toBeGreaterThan(50);
            }
    });

    test('are factories in the yards and yards in the works, from the twelfth edition on', () => {
        expect(precinctsOf('gasworks', 11)).toBeUndefined();
        expect(precinctsOf('gasworks', 12)).toBe(factories);
        expect(precinctsHolding('works', 11)).toBeUndefined();
        expect(precinctsHolding('works', 12)).toBe(factories);
        expect(precinctsOf('nightFair', 11)).toBe(fairs);
        const block = { x: 0, z: 0 };
        expect(heldIn(7, block, 'gasworks', factories)).toBe('works');
        expect(heldIn(7, block, 'works', factories)).toBe('gasworks');
        expect(heldIn(7, block, 'forest', factories)).toBeUndefined();
    });

    test('are walked into and out of again on the way through industry', () => {
        expect(latestJourney).toBeGreaterThanOrEqual(12);
        const layout = new WorldLayout(3, emptySave());
        const industry = Array.from({ length: 12 * 20 }, (_, index) => ({
            x: -38 + (index % 12),
            z: -142 + Math.floor(index / 12),
        }));
        const crossings = industry.flatMap((chunk) => {
            const zone = layout.zoneOf(chunk);
            const east = { x: chunk.x + 1, z: chunk.z };
            const pair = [zone, layout.zoneOf(east)].sort().join();
            return pair === 'gasworks,works' ? [layout.edgesOf(chunk).e.shape.kind] : [];
        });
        expect(crossings.length).toBeGreaterThan(10);
        const open = crossings.filter((kind) => kind !== 'wall').length;
        expect(open / crossings.length).toBeGreaterThan(0.5);
    });
});
