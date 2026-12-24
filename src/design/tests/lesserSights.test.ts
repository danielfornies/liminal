import { describe, expect, test } from 'vitest';
import { ChunkContext } from '../../construction/ChunkContext';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { type ArchetypeId, archetypes } from '../archetypes';

/** Rooms of `id` as the game dresses them, a few per seed. */
const dressedRooms = (id: ArchetypeId): ChunkContext[] =>
    Array.from({ length: 12 }, (_, index) => index + 1).flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
        return [0, 1, 2].map((index) => {
            const context = new ChunkContext(layout.commitInfo({ x: 3 + index * 2, z: 1 }));
            archetypes[id].build(context);
            return context;
        });
    });

describe('things to look at in dressed rooms', () => {
    const rooms = (['guestRooms', 'apartmentFloor', 'mirrorGallery'] as const).flatMap(dressedRooms);

    test('most dressed rooms hold something with a tone to look at, and many something small', () => {
        const toned = (sights: ChunkContext['sights']) => sights.some((sight) => sight.tone);
        const any = rooms.filter((context) => toned([...context.sights, ...context.lesserSights]));
        const small = rooms.filter((context) => toned(context.lesserSights));
        expect(any.length, `${any.length} of ${rooms.length}`).toBeGreaterThan(rooms.length / 2);
        expect(small.length, `${small.length} of ${rooms.length}`).toBeGreaterThan(rooms.length / 4);
    });

    test('their lesser sights stir more than one tone, and lie within the chunk', () => {
        const sights = rooms.flatMap((context) => context.lesserSights);
        expect(new Set(sights.map((sight) => sight.tone)).size).toBeGreaterThanOrEqual(3);
        for (const { position, radius } of sights) {
            expect(radius).toBeGreaterThan(0);
            for (const along of position) {
                expect(along).toBeGreaterThanOrEqual(0);
                expect(along).toBeLessThanOrEqual(16);
            }
        }
    });
});
