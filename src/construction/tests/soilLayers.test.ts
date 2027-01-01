import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { type SoilLayer, soilLayers } from '../soilLayers';
import type { TerrainShape } from '../terrain';

const size = worldConfig.chunkSize;
const count = size * 2;

const terrainOf = ({ ground, soils, worldSeed: seed, coordinates: { x, z }, elevation }: ChunkInfo): TerrainShape => ({
    ground,
    soils,
    seed,
    origin: [x * size, z * size],
    elevation,
    flatAreas: [],
});

/** How much of each ground shows at a point of the grid, once those over it have hidden what they hide. */
const shownAt = (layers: readonly SoilLayer[], index: number): Map<MaterialKey, number> => {
    const shown = new Map<MaterialKey, number>();
    let left = 1;
    for (const { soil, covers } of layers.toReversed()) {
        shown.set(soil, left * covers[index]);
        left *= 1 - covers[index];
    }
    return shown;
};

/** The points of the grid a chunk shares with the one east of it, on its own side and on that one's. */
const seam = Array.from({ length: count + 1 }, (_, row): Vec2 => [row * (count + 1) + count, row * (count + 1)]);

describe('grounds that run into one another', () => {
    const layout = new WorldLayout(7, emptySave());
    const chunks = Array.from({ length: 24 * 24 }, (_, index) =>
        layout.plannedInfo({ x: (index % 24) - 27, z: Math.floor(index / 24) - 36 }),
    );
    const borders = chunks.flatMap((west): [ChunkInfo, ChunkInfo][] => {
        const east = layout.plannedInfo({ x: west.coordinates.x + 1, z: west.coordinates.z });
        const doMeet = west.ground && east.ground && west.zone.materials.floor !== east.zone.materials.floor;
        return doMeet ? [[west, east]] : [];
    });

    /** How far apart the two sides of each border are at worst, in what they show of any ground at a point they share. */
    const partings = borders.map((pair) => {
        const [west, east] = pair.map((info) => soilLayers(terrainOf(info), info.zone.materials.floor, count));
        const apart = seam.flatMap(([onWest, onEast]) => {
            const [here, there] = [shownAt(west, onWest), shownAt(east, onEast)];
            return [...new Set([...here.keys(), ...there.keys()])].map((soil) =>
                Math.abs((here.get(soil) ?? 0) - (there.get(soil) ?? 0)),
            );
        });
        return Math.max(...apart);
    });

    test('show as much of each on both sides of a seam', () => {
        expect(borders.length).toBeGreaterThan(8);
        // A chunk knows the grounds of the eight round it, and no farther: by a corner two may be told a little apart.
        expect(partings.filter((apart) => apart > 0.1).length).toBeLessThan(partings.length * 0.06);
        expect(Math.max(...partings)).toBeLessThan(0.5);
    });

    test('thin out over one another rather than meet along a line', () => {
        const thinning = borders.filter(([west]) =>
            soilLayers(terrainOf(west), west.zone.materials.floor, count).some(({ covers }) =>
                covers.some((cover) => cover > 0.2 && cover < 0.8),
            ),
        );
        expect(thinning.length).toBeGreaterThan(borders.length * 0.8);
    });
});
