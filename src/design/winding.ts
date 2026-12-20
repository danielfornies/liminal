import { typedEntries } from '../shared/objects';
import { hash, hashUnit } from '../shared/random';
import type { Mood } from '../types/moods';
import type { ChunkCoordinates } from '../types/world';
import { voronoiCell } from '../world/zoneMap';
import { type ArchetypeId, archetypes } from './archetypes';
import { moodConfig } from './moods';
import { frayingOf } from './strangeness';

/**
 * Stretches of the world where the ways wind. In one, the rooms that sweep a curving or slanting way through
 * solid mass (`winds`, `archetypes/sweeps.ts`) are favoured, so several come in a row and the way bends on
 * through them for a while before the halls square up again. Where the world frays, more stretches wind, so
 * the dream loses its right angles as it comes loose, and the wing's mood leans them too (`winding` in
 * `moods.ts`).
 */
export const windingConfig = {
    /** How many chunks across a stretch runs, on average. */
    cellSize: 4,
    /** The share of stretches that wind where the world is plausible. */
    share: 0.35,
    /** How much that share grows where the world has frayed all the way (`frayingOf`). */
    fraying: 0.3,
    /** How many times likelier a winding room is in one. */
    favour: 10,
};

/**
 * `odds` leaning to the winding rooms by the wing's `mood`, and more where `coordinates` lie in a winding
 * stretch, which is likelier the stranger the world is there.
 */
export const windingOdds = (
    seed: number,
    { x, z }: ChunkCoordinates,
    odds: Partial<Record<ArchetypeId, number>>,
    { strangeness, mood }: { strangeness: number; mood: Mood },
): Partial<Record<ArchetypeId, number>> => {
    const { cell } = voronoiCell(x + 0.5, z + 0.5, windingConfig.cellSize, hash(seed, 'winding'));
    const share = windingConfig.share + windingConfig.fraying * frayingOf(strangeness);
    const stretch = hashUnit(seed, 'winds', cell.x, cell.z) < share ? windingConfig.favour : 1;
    const lean = stretch * moodConfig.traits[mood].winding;
    return Object.fromEntries(
        typedEntries(odds).map(([id, weight = 0]) => [id, archetypes[id].winds ? weight * lean : weight]),
    );
};
