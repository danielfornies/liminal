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

/** A curtain of water falling in a ring of `radius` round `center`, from `top` to `bottom`, with no join in it. */
export const addFallRing = (
    context: ChunkContext,
    [x, z]: Vec2,
    radius: number,
    [bottom, top]: Vec2,
    water: MaterialKey,
): void => {
    const sides = 28;
    const at = (side: number, y: number): Vec3 => {
        const angle = (side / sides) * Math.PI * 2;
        return [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];
    };
    for (let side = 0; side < sides; side++) {
        const angle = ((side + 0.5) / sides) * Math.PI * 2;
        context.mesh.quad(
            water,
            [at(side, bottom), at(side + 1, bottom), at(side + 1, top), at(side, top)],
            [Math.cos(angle), 0, Math.sin(angle)],
            [
                [0.5, 0],
                [0.5, 0],
                [0.5, 1],
                [0.5, 1],
            ],
        );
    }
};
