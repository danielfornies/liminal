import { hashUnit } from '../shared/random';
import type { Dreamer } from '../types/dreamer';
import type { ChunkCoordinates } from '../types/world';
import { insistenceOf } from './knocking';

/**
 * A fear avoided comes back. While the last knocking door the dreamer met was walked past, a room of the way
 * ahead may be planned as that fear returned, with odds that grow with `insistence` (see `knocking.ts`):
 * built as the last room of a dead end, darker and always strange, its doors knocking. It stands on the way
 * on, never down a dead end, so the dreamer meets it sooner or later. Opening one of its doors lets it go.
 */
export const fearConfig = {
    /** Odds that a room of the way ahead is the fear returned, by insistence. */
    odds: [0, 0.04, 0.07, 0.1],
    /** Chunks along the band from the bedroom before a fear may return. */
    from: 8,
} as const;

/**
 * The knocking door, by edge key, whose fear returns into the room at `coordinates` of the way, `along`
 * chunks from the bedroom, planned now: none, mostly.
 */
export const fearAt = (
    seed: number,
    { x, z }: ChunkCoordinates,
    along: number,
    dreamer: Dreamer,
): string | undefined => {
    const insistence = insistenceOf(dreamer);
    const last = dreamer.knocks.at(-1);
    if (!insistence || !last || along < fearConfig.from) return undefined;

    return hashUnit(seed, x, z, 'fear') < fearConfig.odds[insistence] ? last.door : undefined;
};
