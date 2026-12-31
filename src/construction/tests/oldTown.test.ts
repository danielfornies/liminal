import { familyThemes } from '../../design/journey';
import { regionConfig } from '../../design/worldConfig';
import { typedKeys } from '../../shared/objects';
import type { ChunkInfo } from '../../types/chunk';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { flood, isEntered, openingCells } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

/** Rooms of the town as a walk lays them, with the levels and the ways between them that it really has. */
const townOf = (seed: number): ChunkInfo[] => {
    const layout = new WorldLayout(seed, emptySave(), { zone: 'oldTown' });
    return Array.from({ length: 36 }, (_, index) =>
        layout.commitInfo({ x: 3 + (index % 6), z: Math.floor(index / 6) - 3 }),
    );
};

describe('the old town', () => {
    test.each([5, 6, 8])('shuts nobody in behind its houses, in world %i', (seed) => {
        for (const info of townOf(seed)) {
            const context = build(info);
            const graph = walkGraph(context);
            const [first, ...others] = openingCells(context, graph);
            if (!first) continue;

            const reached = flood(graph, first.cells);
            const { x, z } = info.coordinates;
            for (const { side, cells } of others)
                expect(isEntered(graph, reached, cells), `${info.record.archetype} at ${x},${z}: ${side}`).toBe(true);
        }
    });

    test('is a town nearly everywhere, and terraces only where no lane is long enough', () => {
        const rooms = [5, 6, 8].flatMap(townOf);
        const towns = rooms.filter((info) => build(info).isWarren);
        expect(towns.length / rooms.length).toBeGreaterThan(0.85);
    });

    test('has its bell wherever it has its bell tower', () => {
        const layout = new WorldLayout(7, emptySave(), { zone: 'oldTown', archetype: 'oldTownBelfry' });
        for (const x of [1, 2, 3, 4]) {
            const context = build(layout.commitInfo({ x, z: 1 }));
            if (!context.isWarren) continue;

            const bell = context.mesh.entries().filter(({ slot }) => slot.material === 'verdigris');
            expect(bell.length).toBeGreaterThan(0);
        }
    });

    test('was not there in worlds planned before it was built', () => {
        const laid = (edition: 47 | 48) =>
            typedKeys(regionConfig.families).filter((id) => {
                const { zones, pockets } = familyThemes(id, edition);
                return 'oldTown' in zones || 'oldTown' in pockets;
            });
        expect(laid(47)).toEqual([]);
        expect(laid(48)).toEqual(expect.arrayContaining(['city', 'sacred']));
    });
});
