import type { ChunkContext } from '../../construction/ChunkContext';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { wayToSea } from '../coast';

/** What every place on the way out to the convent's cliff is laid with (`cliffArrivals.ts`). */

/** The floor an arrival may be laid on: everywhere in a room of the walk, and up to the walk along the brink in one of the sea. */
export type Ground = { context: ChunkContext; isFree: (at: Vec2, reach: number) => boolean };

export const worldOf = ({ origin }: ChunkContext, [x, z]: Vec2): Vec2 => [x + origin[0], z + origin[1]];

export const on = (context: ChunkContext, at: Vec2, up = 0): Vec3 => [at[0], context.groundHeight(at) + up, at[1]];

/** Ground of another kind laid over the room's own, as thick at each point as `coverAt` has it at that point of the world. */
export const layOver = (
    { context, isFree }: Ground,
    material: MaterialKey,
    coverAt: (at: Vec2, world: Vec2) => number,
    lift = 0.02,
): void => {
    const cells = 20;
    const step = context.size / cells;
    const at = (column: number, row: number): Vec2 => [column * step, row * step];
    const cover = (point: Vec2) => (isFree(point, -0.6) ? clamp(coverAt(point, worldOf(context, point)), 0, 1) : 0);
    for (let row = 0; row < cells; row++)
        for (let column = 0; column < cells; column++) {
            const corners = [at(column, row), at(column + 1, row), at(column + 1, row + 1), at(column, row + 1)];
            const covers = corners.map(cover);
            if (covers.every((each) => each < 0.02)) continue;

            const [a, b, c, d] = corners.map((corner) => on(context, corner, lift));
            const normal = (point: Vec3): Vec3 => {
                const slope = [
                    context.groundHeight([point[0] + 0.3, point[2]]) - context.groundHeight([point[0] - 0.3, point[2]]),
                    context.groundHeight([point[0], point[2] + 0.3]) - context.groundHeight([point[0], point[2] - 0.3]),
                ].map((each) => -each / 0.6);
                const long = Math.hypot(slope[0], 1, slope[1]);
                return [slope[0] / long, 1 / long, slope[1] / long];
            };
            context.mesh.laidQuad(material, [a, b, c, d], [normal(a), normal(b), normal(c), normal(d)], covers);
        }
};

/** A room's own way of telling along from across: `along` out to sea, `across` from its one side to the other. */
export type SeaFrame = {
    point: (along: number, across: number) => Vec2;
    placeOf: (at: Vec2) => { along: number; across: number };
    yaw: number;
    ahead: Side;
    beside: readonly [Side, Side];
};

/** Which of the room's own ways runs out to sea, near enough. */
export const seaFrame = (context: ChunkContext): SeaFrame => {
    const [ox, oz] = wayToSea(context.info.worldSeed, context.info.landForm);
    const { size } = context;
    const isAlongX = Math.abs(ox) > Math.abs(oz);
    const isForward = (isAlongX ? ox : oz) > 0;
    return {
        point: (along, across) => {
            const out = isForward ? along : size - along;
            return isAlongX ? [out, across] : [across, out];
        },
        placeOf: ([x, z]) => {
            const [out, across] = isAlongX ? [x, z] : [z, x];
            return { along: isForward ? out : size - out, across };
        },
        yaw: isAlongX ? (isForward ? Math.PI / 2 : -Math.PI / 2) : isForward ? 0 : Math.PI,
        ahead: isAlongX ? (isForward ? 'e' : 'w') : isForward ? 's' : 'n',
        beside: isAlongX ? ['n', 's'] : ['w', 'e'],
    };
};
