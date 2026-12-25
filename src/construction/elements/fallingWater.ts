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

/**
 * A river falling free from `top` onto the surface at `bottom`, round `center`: sheets crossed through one another, `half` as wide at
 * the foot as they are across and drawn in towards the top, so it is ragged from wherever it is seen.
 */
export const addRiverFall = (
    context: ChunkContext,
    [x, z]: Vec2,
    half: number,
    [bottom, top]: Vec2,
    water: MaterialKey,
): void => {
    const sheets = 4;
    for (let sheet = 0; sheet < sheets; sheet++) {
        const angle = (sheet / sheets) * Math.PI;
        const [ux, uz] = [Math.cos(angle), Math.sin(angle)];
        const at = (out: number, y: number): Vec3 => [x + ux * out, y, z + uz * out];
        addWaterSheet(
            context,
            [at(-half, bottom), at(half, bottom), at(half * 0.62, top), at(-half * 0.62, top)],
            [-uz, 0, ux],
            water,
        );
    }
};

/** Water churned white where a fall lands: a patch round `center`, `radii` across, lying on the surface at `y` and thinning to nothing at its edge. */
export const addFoam = (
    context: ChunkContext,
    [x, z]: Vec2,
    [across, along]: Vec2,
    y: number,
    water: MaterialKey,
): void => {
    const sides = 20;
    const at = (side: number, out: number): Vec3 => {
        const angle = (side / sides) * Math.PI * 2;
        return [x + Math.cos(angle) * across * out, y, z + Math.sin(angle) * along * out];
    };
    // The sheet's own soft edge, spread over the whole of the outer ring.
    const [thick, gone]: [Vec2, Vec2] = [
        [0.3, 0],
        [0, 0.2],
    ];
    for (let side = 0; side < sides; side++) {
        context.mesh.quad(
            water,
            [at(side, 0.35), at(side + 1, 0.35), at(side + 1, 1), at(side, 1)],
            [0, 1, 0],
            [thick, thick, gone, gone],
        );
        context.mesh.quad(
            water,
            [at(side, 0), at(side + 1, 0), at(side + 1, 0.35), at(side, 0.35)],
            [0, 1, 0],
            [thick, thick, thick, thick],
        );
    }
};
