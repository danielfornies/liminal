import { ChunkContext } from '../../construction/ChunkContext';
import type { BatchedGeometry } from '../../construction/MeshBatcher';
import { buildShell } from '../../construction/shell';
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { typedKeys } from '../../shared/objects';
import { FootingIndex } from '../FootingIndex';
import { WorldLayout } from '../WorldLayout';
import { chooseFloorRegion, regionHeight } from '../WorldPhysics';
import { emptySave } from '../worldSave';

/** A level square of `material` from `(x0, z0)` to `(x1, z1)` at `height`, as two triangles facing `up`. */
const square = (material: MaterialKey, [x0, z0, x1, z1]: number[], height: number, up = 1): BatchedGeometry => ({
    slot: { material },
    positions: new Float32Array(
        [
            [x0, z0],
            [x0, z1],
            [x1, z1],
            [x0, z0],
            [x1, z1],
            [x1, z0],
        ].flatMap(([x, z]) => [x, height, z]),
    ),
    normals: new Float32Array(Array.from({ length: 6 }, () => [0, up, 0]).flat()),
    uvs: new Float32Array(12),
});

describe('FootingIndex', () => {
    const index = new FootingIndex(
        [
            square('spaFloor', [0, 0, 16, 16], 0),
            square('carpet', [2, 2, 4, 4], 0.02),
            square('teak', [2, 2, 4, 4], 0.75),
            square('nightDeck', [8, 8, 12, 12], 3),
            square('plaster', [0, 0, 16, 16], 3.5, -1),
            square('glass', [10, 0, 12, 2], 0.05),
        ],
        16,
    );

    test('hears the floor, and a rug lying on it', () => {
        expect(index.surfaceAt([1, 1], 0)).toBe('tile');
        expect(index.surfaceAt([3, 3], 0)).toBe('carpet');
    });

    test('ignores what stands above the feet, and ceilings', () => {
        expect(index.surfaceAt([3, 3], 0.02)).toBe('carpet');
        expect(index.surfaceAt([10, 10], 0)).toBe('tile');
    });

    test('hears a deck under feet standing on it', () => {
        expect(index.surfaceAt([10, 10], 3)).toBe('wood');
    });

    test('hears through materials nobody stands on', () => {
        expect(index.surfaceAt([11, 1], 0.05)).toBe('tile');
    });

    test('never hears the storey below for the floor underfoot', () => {
        expect(index.surfaceAt([1, 1], 3)).toBeUndefined();
    });
});

describe('every archetype', () => {
    test.each(typedKeys(archetypes) as ArchetypeId[])('%s has a known surface under most of its floor', (id) => {
        const layout = new WorldLayout(7, emptySave(), { zone: archetypes[id].zone, archetype: id });
        let known = 0;
        let total = 0;
        for (let i = 0; i < 3; i++) {
            const context = new ChunkContext(layout.commitInfo({ x: 2 + i * 2, z: 3 }));
            archetypes[id].build(context);
            buildShell(context);
            const contents = context.contents();
            const footing = new FootingIndex(context.mesh.entries(), worldConfig.chunkSize);
            const [ox, oz] = context.origin;
            for (let x = 0.5; x < worldConfig.chunkSize; x += 1) {
                for (let z = 0.5; z < worldConfig.chunkSize; z += 1) {
                    const point: [number, number] = [ox + x, oz + z];
                    const ground = contents.ground(point);
                    const region = chooseFloorRegion(contents.floorRegions, point, ground, ground);
                    if (region?.water) continue;
                    const feet = region ? regionHeight(region, point) : ground;
                    total++;
                    if (footing.surfaceAt([x, z], feet - contents.elevation)) known++;
                }
            }
        }
        expect(known / total).toBeGreaterThan(0.6);
    });
});
