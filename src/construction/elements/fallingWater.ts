import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';

/** Across a sheet and up it, for the four corners `addWaterSheet` takes. */
const sheetUvs: [Vec2, Vec2, Vec2, Vec2] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
];

/** A sheet of water falling between four corners: its foot, one end and the other, then its crest, back the other way. */
export const addWaterSheet = (
    context: ChunkContext,
    corners: Quad,
    facing: Vec3,
    water: MaterialKey = 'sewerFall',
): void => context.mesh.quad(water, corners, facing, sheetUvs);

/** A rope of water, `half` as wide as it is across, falling from a pipe mouth at `mouth` to the surface at `bottom`. */
export const addFall = (
    context: ChunkContext,
    [x, y, z]: Vec3,
    half: number,
    bottom = -0.1,
    water?: MaterialKey,
): void => {
    addWaterSheet(
        context,
        [
            [x - half, bottom, z],
            [x + half, bottom, z],
            [x + half, y, z],
            [x - half, y, z],
        ],
        [0, 0, 1],
        water,
    );
    addWaterSheet(
        context,
        [
            [x, bottom, z - half],
            [x, bottom, z + half],
            [x, y, z + half],
            [x, y, z - half],
        ],
        [1, 0, 0],
        water,
    );
};
