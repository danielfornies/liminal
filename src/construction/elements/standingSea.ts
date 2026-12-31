import { currentIn } from '../../design/seaCurrents';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { setAdrift } from '../props/flotsam';
import type { Quad } from '../quads';

/** How large the squares are that the sea is drawn in where it stands in a room, in metres. */
const cellMeters = 4;

/**
 * The sea standing in a room it has come into (`design/drowned.ts`). It lies level from wall to wall, and falls out
 * by whatever opening leads lower (`sillsOf` in `design/seaCurrents.ts`).
 */
export const standSea = (context: ChunkContext): void => {
    const { mesh, info, size } = context;
    const { drowned: surface = 0 } = info.record;
    const up: Vec3 = [0, 1, 0];
    const { water } = context.terrain.flood ?? {};
    if (!water) return;

    for (let x = 0; x < size; x += cellMeters)
        for (let z = 0; z < size; z += cellMeters) {
            const [x1, z1] = [x + cellMeters, z + cellMeters];
            const corners: Quad = [
                [x, surface, z],
                [x1, surface, z],
                [x1, surface, z1],
                [x, surface, z1],
            ];
            mesh.smoothQuad(water, corners, [up, up, up, up]);
        }
    const { worldSeed, coordinates } = info;
    const current = currentIn(info);
    const stream = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'flotsam'));
    mesh.withoutHolding(() => setAdrift(context, { surface, ...(current ? { current } : {}) }, stream));
};
