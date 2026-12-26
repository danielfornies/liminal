import type { ChunkContext } from '../../construction/ChunkContext';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { type Quarter, quarterAt, quarterOnGrid } from './megablockPlaza';

/** The shared pieces of the courts: which quarter of its court a chunk is, and one stream of draws for all four. */

/** Whether the court runs on past `side`, on the level. */
export const courtRunsOn = ({ info }: ChunkContext, side: Side): boolean => {
    const { shape, neighbor, level } = info.edges[side];
    return shape.kind === 'open' && Math.abs(level) < 0.05 && neighbor.archetype === info.record.archetype;
};

/** Which half of the court a chunk is, 0 or 1, going by the side the court runs on past; undefined where that is both or neither. */
const halfBetween = (runsBack: boolean, runsOn: boolean): number | undefined =>
    runsBack === runsOn ? undefined : Number(runsBack);

export type Court = Quarter & {
    /** Where the middle of the court lies, in chunk coordinates: at a corner of the chunk. */
    middle: Vec2;
    /** Draws that come out the same in all four quarters. */
    shared: SeededRandom;
};

export const courtOf = (context: ChunkContext): Court => {
    const { size, info } = context;
    const { x, z } = info.coordinates;
    const runs = Object.fromEntries(sides.map((side) => [side, courtRunsOn(context, side)])) as Record<Side, boolean>;
    const [gridX, gridZ] = quarterOnGrid(info.coordinates);
    const [qx, qz] = [halfBetween(runs.w, runs.e) ?? gridX, halfBetween(runs.n, runs.s) ?? gridZ];
    return {
        ...quarterAt(size, [qx, qz]),
        middle: [qx ? 0 : size, qz ? 0 : size],
        shared: new SeededRandom(hash(info.worldSeed, 'court', x + (qx ? 0 : 1), z + (qz ? 0 : 1))),
    };
};
