import { type ChunkCoordinates, type Side, sides } from '../types/world';
import { chunkKey, neighborOf } from '../world/chunkKeys';

/**
 * How the streets of an estate join up. They are ruled on a grid, and wherever the land runs out under one it turns along the
 * edge of it into the next street over, or stops short at the last corner it passed. So whoever follows a street always comes
 * to another.
 */

/** A chunk of the land an estate lies on: which way the streets ruled through it run, if any do, and where they may not turn. */
export type Ground = {
    chunk: ChunkCoordinates;
    /** Whether a street runs along here, and whether a side street runs across. */
    runs: { along: boolean; across: boolean };
    /** Whether a side street may be laid across here to join two others. */
    isJoinable: boolean;
    /** The sides a street leads on by to a place that is not of this grid. */
    waysOut: readonly Side[];
};

/** The streets that stand: by chunk, the sides each goes on by. */
export type StreetNetwork = ReadonlyMap<string, readonly Side[]>;

/** The sides along and across the streets, those that lie together in pairs. */
export type Bearings = { along: readonly [Side, Side]; across: readonly [Side, Side] };

/** Joins the loose ends of every street ruled over `grounds`, by chunk, and takes up those that can come to nothing. */
export const joinStreets = (grounds: ReadonlyMap<string, Ground>, { along, across }: Bearings): StreetNetwork => {
    const laid = new Set([...grounds].filter(([, { runs }]) => runs.along || runs.across).map(([key]) => key));
    const armsOf = ({ chunk, waysOut }: Ground): Side[] =>
        sides.filter((side) => waysOut.includes(side) || laid.has(chunkKey(neighborOf(chunk, side))));

    /** The side street from a loose end over to the next street, where there is land for one and none runs right beside it. */
    const joinFrom = ({ chunk }: Ground): string | undefined => {
        const joins = across.flatMap((side) => {
            const between = neighborOf(chunk, side);
            const over = neighborOf(between, side);
            const ground = grounds.get(chunkKey(between));
            const isBeside = along.some((way) => laid.has(chunkKey(neighborOf(between, way))));
            if (!ground?.isJoinable || laid.has(chunkKey(between)) || isBeside || !laid.has(chunkKey(over))) return [];
            if (!grounds.get(chunkKey(over))?.runs.along) return [];

            return [{ key: chunkKey(between), isLoose: isLooseEnd(chunkKey(over)) }];
        });
        return (joins.find(({ isLoose }) => isLoose) ?? joins[0])?.key;
    };
    const isLooseEnd = (key: string): boolean => {
        const ground = grounds.get(key);
        return !!ground && laid.has(key) && armsOf(ground).length < 2;
    };

    let loose = [...laid].filter(isLooseEnd);
    while (loose.length) {
        for (const key of loose) {
            const ground = grounds.get(key);
            if (!ground || !isLooseEnd(key)) continue;

            const join = ground.runs.along ? joinFrom(ground) : undefined;
            if (join) laid.add(join);
            else laid.delete(key);
        }
        loose = [...laid].filter(isLooseEnd);
    }
    return new Map(
        [...laid].flatMap((key) => {
            const ground = grounds.get(key);
            return ground ? [[key, armsOf(ground)] as const] : [];
        }),
    );
};
