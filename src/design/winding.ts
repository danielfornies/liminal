import { typedEntries } from '../shared/objects';
import { hash, hashUnit } from '../shared/random';
import type { ChunkCoordinates } from '../types/world';
import { voronoiCell } from '../world/zoneMap';
import { type ArchetypeId, archetypes } from './archetypes';

/**
 * Stretches of the world where the ways wind. In one, the rooms that sweep a curving or slanting way through
 * solid mass (`winds`, `archetypes/sweeps.ts`) are favoured, so several come in a row and the way bends on
 * through them for a while before the halls square up again.
 */
export const windingConfig = {
    /** How many chunks across a stretch runs, on average. */
    cellSize: 4,
    /** The share of stretches that wind. */
    share: 0.35,
    /** How many times likelier a winding room is in one. */
    favour: 10,
};

/** `odds` leaning to the winding rooms, where `coordinates` lie in a winding stretch. */
export const windingOdds = (
    seed: number,
    { x, z }: ChunkCoordinates,
    odds: Partial<Record<ArchetypeId, number>>,
): Partial<Record<ArchetypeId, number>> => {
    const { cell } = voronoiCell(x + 0.5, z + 0.5, windingConfig.cellSize, hash(seed, 'winding'));
    if (hashUnit(seed, 'winds', cell.x, cell.z) >= windingConfig.share) return odds;

    return Object.fromEntries(
        typedEntries(odds).map(([id, weight = 0]) => [
            id,
            archetypes[id].winds ? weight * windingConfig.favour : weight,
        ]),
    );
};
