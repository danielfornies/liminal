import type { ChunkContext } from '../../construction/ChunkContext';
import type { ZoneId } from '../../types/world';

/**
 * A room recipe. `build` lays out one chunk's interior through the context; the shell (floor, ceiling and
 * edge walls with their openings) is added afterwards around whatever holes the recipe cut.
 * It must draw randomness only from `context.random`, so the same chunk always comes out the same.
 */
export type Archetype = {
    /** The zone it grows in. It runs in any zone, taking that zone's materials. */
    zone: ZoneId;
    label: string;
    /** Relative odds among its zone's archetypes for a new chunk. */
    weight: number;
    /**
     * Set for rooms that climb to openings above their floor, as `context.info.edges[side].level` gives
     * them: its odds among its zone's climbing rooms, for a chunk standing below a neighbouring level.
     * Such a room must reach every raised opening on foot, whatever the layout hands it.
     */
    connector?: number;
    /** Built the same in every world: its random stream leaves out the world's seed. */
    sameInEveryWorld?: boolean;
    build: (context: ChunkContext) => void;
};
