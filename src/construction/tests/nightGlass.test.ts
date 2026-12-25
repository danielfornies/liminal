import { archetypes } from '../../design/archetypes';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { type Side, sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';

const { chunkSize, wallHalfThickness } = worldConfig;

/** How far a point stands off the wall at `side`, and how far along it. */
const offWall = (side: Side, [x, , z]: readonly number[]): { depth: number; along: number } => {
    const across = side === 'n' ? z : side === 's' ? chunkSize - z : side === 'w' ? x : chunkSize - x;
    return { depth: across - wallHalfThickness, along: side === 'n' || side === 's' ? x : z };
};

/** Every corner drawn in one of `materials`, as it stands off the wall at `side`. */
const cornersOf = (context: ChunkContext, side: Side, materials: readonly MaterialKey[]) =>
    context.mesh.entries().flatMap(({ slot, positions }) =>
        materials.includes(slot.material)
            ? Array.from({ length: positions.length / 3 }, (_, index) => ({
                  material: slot.material,
                  height: positions[index * 3 + 1],
                  ...offWall(side, positions.slice(index * 3, index * 3 + 3) as unknown as readonly number[]),
              }))
            : [],
    );

/** The walls of a few penthouses that are glass, floor to ceiling, and what stretch of each. */
const glazedWalls = [5, 7, 88].flatMap((seed) => {
    const context = new ChunkContext(
        new WorldLayout(seed, emptySave(), { zone: 'hotel', archetype: 'penthouse' }).commitInfo({ x: 2, z: 3 }),
    );
    archetypes.penthouse.build(context);
    return sides.flatMap((side) =>
        context
            .mountsOn(side)
            .filter(({ along, heights }) => heights[0] === 0 && heights[1] > 2.5 && along[1] - along[0] >= 3)
            .map(({ along }) => ({ context, side, along })),
    );
});

describe('a wall of glass over the night city', () => {
    test('goes up in the penthouses', () => expect(glazedWalls.length).toBeGreaterThan(0));

    test('has its lit windows before its towers and its towers before the sky, never at one depth', () => {
        for (const { context, side } of glazedWalls) {
            const depthsOf = (material: MaterialKey) =>
                cornersOf(context, side, [material])
                    .map(({ depth }) => depth)
                    .filter((depth) => depth > 0 && depth < 0.035);
            const [sky, towers, windows] = (['roomSetNavy', 'darkWindow', 'litWindow'] as const).map(depthsOf);
            expect(Math.min(...towers) - Math.max(...sky)).toBeGreaterThan(0.005);
            expect(Math.min(...windows) - Math.max(...towers)).toBeGreaterThan(0.005);
        }
    });

    test('has none of the panelling of the wall standing through it', () => {
        for (const { context, side, along } of glazedWalls) {
            const { wallLower } = context.info.zone.materials;
            const through = cornersOf(context, side, [wallLower]).filter(
                (corner) =>
                    corner.depth > 0 && corner.depth < 0.035 && corner.along > along[0] && corner.along < along[1],
            );
            expect(through).toEqual([]);
        }
    });
});
