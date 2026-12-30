import { currentIn } from '../../design/seaCurrents';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { setAdrift } from '../props/flotsam';
import type { Quad } from '../quads';

/** How large the squares are that the sea is drawn in where it stands in a room, in metres. */
const cellMeters = 4;

/** Two waters less than this far apart in height, in metres, are one. */
const oneLevel = 0.01;

/** The face of the sea in the opening on `side`, from what stands beyond it up to its own `surface`. */
const standInDoorway = ({ mesh, info }: ChunkContext, side: Side, surface: number): void => {
    const { shape, neighbor, rise, level } = info.edges[side];
    const span = openSpanOf(shape);
    const foot = Math.max(level, rise + (neighbor.drowned ?? Number.NEGATIVE_INFINITY));
    if (!span || surface - foot < oneLevel) return;

    const at = (along: number, height: number): Vec3 => wallFacePoint(side, along, height);
    const [from, to]: Vec2 = span;
    const [x, , z] = wallFaceNormal(side);
    mesh.quad('drownedSeaFace', [at(from, foot), at(to, foot), at(to, surface), at(from, surface)], [-x, 0, -z]);
};

/**
 * The sea standing in a room it has come into (`design/drowned.ts`). It lies level from wall to wall, and in a doorway it
 * ends as if there were glass in it: it stands upright there over whatever is lower beyond, and does not come through.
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
    for (const side of sides) standInDoorway(context, side, surface);
    const { worldSeed, coordinates } = info;
    const current = currentIn(info);
    const stream = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'flotsam'));
    mesh.withoutHolding(() => setAdrift(context, { surface, ...(current ? { current } : {}) }, stream));
};
