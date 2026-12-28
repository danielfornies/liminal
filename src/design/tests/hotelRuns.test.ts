import { describe, expect, it } from 'vitest';
import { type ChunkCoordinates, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { hotelRunAt, hotelRunConfig, hotelRunWay } from '../hotelRuns';

const around: ChunkCoordinates[] = Array.from({ length: 400 }, (_, index) => ({
    x: (index % 20) - 6,
    z: Math.floor(index / 20) - 6,
}));

describe('runs of a hotel', () => {
    const layout = new WorldLayout(7, emptySave(), { zone: 'hotel' });

    it('hold nothing but their own rooms, and rooms that climb', () => {
        const climbing = ['spiralGallery', 'ballroomGallery', 'hotelFloors'];
        for (const chunk of around) {
            const run = hotelRunAt(7, chunk);
            if (!run) continue;

            const own = Object.keys(hotelRunConfig.rooms[run.kind]);
            const { archetype } = layout.commitInfo(chunk).record;
            if (climbing.includes(archetype)) continue;
            // Under a higher neighbour, any room of the run that takes a stair, or one built to climb.
            expect(own).toContain(archetype);
        }
    });

    it('meet in one line of corridors, and lobbies with nothing between them', () => {
        const met = { through: 0, open: 0 };
        for (const chunk of around)
            for (const side of sides) {
                const way = hotelRunWay(7, [chunk, neighborOf(chunk, side)]);
                const { shape, rise } = layout.commitInfo(chunk).edges[side];
                if (way === 'open' && rise === 0) {
                    expect(shape.kind).toBe('open');
                    met.open++;
                }
                if (way !== 'through' || rise !== 0) continue;

                met.through++;
                expect(shape.kind).toBe('wide');
                if (shape.kind === 'wide') expect((shape.start + shape.end) / 2).toBeCloseTo(8, 1);
            }
        expect(met.through).toBeGreaterThan(20);
        expect(met.open).toBeGreaterThan(20);
    });
});
