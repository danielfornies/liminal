import { clamp, smoothstep } from '../shared/math';
import type { Mood } from '../types/moods';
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
 * - `inland`: in a flooded room further along the walk, or on the ground of a place no sea stands in. For someone who ran, and
 *   all but got away.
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
    /** The rooms inland are so many chunks further along the walk; so many are asked whether the sea stands in them, and so many `looked` at for a place to lie. */
    inland: { ahead: [4, 14] as [number, number], short: [6, 0.1] as [number, number], tries: 40, looked: 7 },
    /** How many chunks along the shore from straight out before them a place on the bed may lie. */
    aside: 12,
    /** Seconds in the dark before their eyes open there, and how long they are hurt. */
    ashore: 2.2,
    hurts: 60,
    /**
     * The undertow of the wave as it drains off a menacing shore: how fast it draws down the slope at its hardest, in metres a
     * second, less than anyone walks under water; the seconds from one pull to the next; and over what depth of water it comes
     * into its own. The water is so many times as murky with what it tore up.
     */
    undertow: { pace: 0.42, every: 8.5, depth: [1.5, 5], murk: 1.4 },
    /** The most of the way up a creepy shore the lamps stand along, in metres from where they lead from. */
    lampsReach: 250,
    /** What the wave had with it lies on its beach up to so far out from the waterline to the middle of a room, in metres. */
    strewn: 7,
    /** How many times as slowly the sea drains from the rooms past the shore for someone it took. */
    drains: 2,
    /** How far nature has turned in those rooms for them, from 0 to 1 (`overgrowth.ts`). */
    overgrowth: 0.3,
} as const;

/**
 * What waits on the climb from where the wave left someone, by the mood of the shore: `lamps` lit one after another up the slope, as
 * if somebody had gone before them, or the `undertow` of the wave dragging at them, in water dark with silt.
 */
export const climbOf = (mood: Mood): 'lamps' | 'undertow' => (mood === 'menacing' ? 'undertow' : 'lamps');

/** How hard the undertow draws, `seconds` into the dream, under `depth` metres of water, in metres a second: it pulls, and lets go. */
export const undertowAt = (seconds: number, depth: number): number => {
    const { pace, every, depth: over } = washedUpConfig.undertow;
    const swells = clamp(Math.sin((seconds / every) * Math.PI * 2) * 1.2, 0, 1) ** 1.5;
    return pace * swells * smoothstep(over[0], over[1], depth);
};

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

/**
 * What stands on the bed off a shore for someone to come round in, by whether their walk `knowsTheStreets` of the estate on the
 * hill: it set off down them, or comes to the sea from them. Then it is one of those streets, under the water, whatever the shore.
 */
export const roomOff = (shore: ShoreStyle, knowsTheStreets: boolean): ArchetypeId =>
    knowsTheStreets ? 'drownedStreet' : ownRooms[shore];

/** How many metres further out than its middle someone comes round in a room that has to be seen from there. */
export const standsBack: Partial<Record<ArchetypeId, number>> = { drownedStreet: 4 };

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
