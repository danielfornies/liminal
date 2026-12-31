import type { ChunkContext } from '../../construction/ChunkContext';
import type { ZoneId } from '../../types/world';
import type { BlockPlace } from '../blockPlan';
import type { LandsEnd, SeaProfile } from '../coastLand';
import type { JourneyEdition } from '../journey';
import type { ShoreStyle } from '../shores';

/**
 * A room recipe. `build` lays out one chunk's interior through the context; the shell (floor, ceiling and
 * edge walls with their openings) is added afterwards around whatever holes the recipe cut.
 * It must draw randomness only from `context.random`, so the same chunk always comes out the same.
 */
/** How a room descends to a neighbour below: see `Archetype.descender`. */
export type Descender = { weight: number; drops: [number, number]; into?: readonly ZoneId[] };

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
    /**
     * Indoors, a room not built to climb still climbs where the layout puts it below a higher neighbour:
     * before it is built, a balcony goes up under each raised opening with a stair tower to it, and it
     * builds round them. False for rooms with no space to spare for them, which the layout keeps level.
     */
    takesStairs?: false;
    /**
     * False for rooms whose pit, pool or galleries leave only a walk along their walls: a stair cut winding round
     * those walls would close it, so they climb on one wall alone.
     */
    windingStairs?: false;
    /**
     * False for rooms whose ways and pools often fill them, with no floor to spare for anything strange: a
     * dead end, whose last room always holds oddities, never ends in one.
     */
    holdsOddities?: false;
    /**
     * Set for rooms that lie across the ledges of a cliff: the steps from one ledge to the next may be in the room beside, so
     * its openings need not reach one another within its own walls (`construction/tests/carvedCliff.test.ts` walks several).
     */
    isLedged?: true;
    /**
     * Set for rooms that descend through a shaft to a neighbour storeys below, its foot opening onto it:
     * its odds among its zone's descending rooms, the drops in metres it can take, and the zones it
     * descends into, where only some (any, left out). The layout puts it only above such a neighbour, and
     * the edge between them opens at the foot of the shaft, as `context.info.edges[side].level` gives it
     * below the floor.
     */
    descender?: Descender;
    /**
     * Set for rooms whose way curves or slants through solid mass between the openings: in a winding stretch
     * of the world their odds rise, so several come in a row (see `design/winding.ts`).
     */
    winds?: true;
    /**
     * Where on a street grid it belongs (see `design/streetGrid.ts`): a stretch of street between crossings,
     * a crossing, a square, or a lot where nothing is built. A room of a gridded zone without one comes up only where the grid frays.
     */
    streetPlace?: 'way' | 'crossing' | 'square' | 'lot';
    /** Where among the blocks of the neon rain it belongs (see `design/blockPlan.ts`); it comes up nowhere else there. */
    blockPlace?: BlockPlace;
    /** For a court open to the sky, the buildings it is found in the middle of (see `design/courts.ts`). */
    courtOf?: readonly ZoneId[];
    /** The first journey edition such a court is laid in, where there were others of its building before it. */
    courtSince?: JourneyEdition;
    /** True where something of the room's stands high along its edges, so no coaster's track is carried across it. */
    standsTall?: true;
    /**
     * For a room of the sea, how far out past the waterline its middle may lie, from and up to, in metres (inland is
     * below 0), in each sea it is found in, and the `shores` it belongs to, any where left out.
     */
    offshore?: Partial<Record<SeaProfile, readonly [number, number]>>;
    shores?: readonly ShoreStyle[];
    /** How the land meets the sea where such a room lies: whichever way it does, left out. */
    landsEnd?: LandsEnd;
    /**
     * True for a room with its front on the sea, a wall of glass it raises itself (`seafrontKit.ts`). It comes up only
     * where its zone's rooms meet a beach (`WorldLayout.seafrontRoom`), so its `weight` is 0.
     */
    seafront?: true;
    /**
     * True for a room kept only for the worlds that hold one already, and the dreams that already asked for it by name.
     * Its `weight` is 0, and the gallery of places leaves it out.
     */
    isRetired?: true;
    /** True for a room that works its walls itself, so its zone's order raises no bays along them. */
    worksWalls?: true;
    /** True for a room with a door of its own in a wall no edge knows of, so its hall is not cut to its zone's shape. */
    keepsSquare?: true;
    /**
     * How much the ground of its wood rolls under it, among crags: 1 as woods do, less where water or a hut
     * wants it level, or `'own'` for a room that shapes its ground and raises its crags itself.
     */
    relief?: number | 'own';
    /** Built the same in every world: its random stream leaves out the world's seed. */
    sameInEveryWorld?: boolean;
    build: (context: ChunkContext) => void;
};
