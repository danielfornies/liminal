import type { ChunkContext } from '../../construction/ChunkContext';
import type { ZoneId } from '../../types/world';

/**
 * A room recipe. `build` lays out one chunk's interior through the context; the shell (floor, ceiling and
 * edge walls with their openings) is added afterwards around whatever holes the recipe cut.
 * It must draw randomness only from `context.random`, so the same chunk always comes out the same.
 */
export type Archetype = {
    /** The zone it was designed for. It runs in any zone, taking that zone's materials. */
    zone: ZoneId;
    label: string;
    build: (context: ChunkContext) => void;
};
