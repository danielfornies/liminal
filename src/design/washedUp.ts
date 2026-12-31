import type { ArchetypeId } from './archetypes';
import type { ShoreStyle } from './shores';

/**
 * Where the great wave leaves someone it has taken (`waveFall.ts`): in the same dream still, either far down on the bed of the
 * sea it dragged them back into, with the climb to the shore before them, or in the rooms past the shore it threw them into.
 * How they met it says which, and then how they have walked. Played out by `App.washUp`.
 *
 * - `lip`: at the edge of the abyss, looking over it. For someone who stared at the wave until it struck.
 * - `descent`: among the people of stone going down into the dark, who come towards them. For someone who fled the dream.
 * - `shore`: in what this shore has on its bed (`ownRooms`). For anyone else.
 * - `inland`: in a flooded room further along the walk. For someone who ran, and all but got away.
 */
export const washedUpPlaces = ['lip', 'descent', 'shore', 'inland'] as const;
export type WashedUp = (typeof washedUpPlaces)[number];

/** How someone met the wave: which share of its way in they watched it, and how far inland of the waterline they stood as it set out and as it struck, in metres. */
export type MetTheWave = { watched: number; from: number; to: number };

export const washedUpConfig = {
    /** Someone who ran got so many metres inland of where they stood, and so far from the waterline. */
    ran: { gained: 14, inland: 15 },
    /** Someone who stared had their eyes on it for so much of its way in. */
    stared: 0.75,
    /** How far short of the lip they come round there, in metres: in sight of what lies past it, and in its reach. */
    shortOfLip: 6,
    /** The rooms inland are so many chunks further along the walk, and the best of so many of them is taken. */
    inland: { ahead: [4, 11] as [number, number], short: [6, 0.1] as [number, number], tries: 8 },
    /** How many chunks along the shore from straight out before them a place on the bed may lie. */
    aside: 12,
    /** Seconds in the dark before their eyes open there, and how long they are hurt. */
    ashore: 2.2,
    hurts: 60,
} as const;

/** What stands on the bed off each shore for someone to come round in. */
export const ownRooms = {
    strand: 'seaCave',
    dunes: 'seaTemple',
    wood: 'seaBedroom',
    ice: 'seaFort',
    city: 'seaTenement',
    seawall: 'seaOutfall',
    resort: 'seaCorridor',
    pier: 'seaWheel',
    graves: 'seaNave',
    black: 'seaCave',
    mudflat: 'seaBedroom',
    riviera: 'seaBedroom',
} as const satisfies Record<ShoreStyle, ArchetypeId>;

/** The rooms of the bed with something to see down the slope: someone comes round in any other looking up it, the way they have to go. */
const seenDownhill: readonly ArchetypeId[] = ['seaNave', 'seaCorridor'];

/** Whether someone who comes round in a room of the bed looks out to sea. */
export const looksOut = (room: ArchetypeId | undefined): boolean => room === undefined || seenDownhill.includes(room);

/** Where the wave leaves someone who met it so, having `fled` the dream or not. */
export const washedUpAt = ({ watched, from, to }: MetTheWave, fled: boolean): WashedUp => {
    const { ran, stared } = washedUpConfig;
    if (to - from >= ran.gained && to >= ran.inland) return 'inland';
    if (watched >= stared) return 'lip';

    return fled ? 'descent' : 'shore';
};
