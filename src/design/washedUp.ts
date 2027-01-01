import { clamp, smoothstep } from '../shared/math';
import type { Mood } from '../types/moods';
import type { ArchetypeId } from './archetypes';
import type { ShoreStyle } from './shores';

/**
 * Where the great wave leaves someone it has taken (`waveFall.ts`): in the same dream still, either far down on the bed of the
 * sea it dragged them back into, with the climb to the shore before them, or in the rooms past the shore it threw them into.
 * How they met it says which, and then how they have walked. Played out by `App.washUp`.
 *
 * - `bell`: before a diving bell with its lamp lit, far down, unhurt: set down gently. For someone who walked out to meet it.
 * - `slope`: on the open bed, half of the climb behind them already, unhurt. For someone who sat and let it come.
 * - `lip`: at the edge of the abyss, looking over it. For someone who stared at the wave until it struck.
 * - `descent`: among the people of stone going down into the dark, who come towards them. For someone who fled the dream.
 * - `bed`: in their own bedroom, woken by a knock. For someone who has slept in one bed of the dream after another.
 * - `door`: before a door with the light on behind it, that comes out off another shore. For someone who has gone down its dead ends.
 * - `lion`: under the lion of black marble, its hall gone from round it. For some of those left who never came to that hall.
 * - `shore`: in what this shore has on its bed (`roomOff`). For anyone else.
 * - `inland`: in a flooded room further along the walk, or on the ground of a place no sea stands in. For someone who ran, and
 *   all but got away.
 */
export const washedUpPlaces = ['bell', 'slope', 'lip', 'descent', 'bed', 'door', 'lion', 'shore', 'inland'] as const;
export type WashedUp = (typeof washedUpPlaces)[number];

/**
 * How someone met the wave: which share of its way in they watched it and which they spent seated, and how far inland of the
 * waterline they stood as it set out and as it struck, in metres.
 */
export type MetTheWave = { watched: number; seated: number; from: number; to: number };

/**
 * How someone had walked until then: whether the shore answered them as having `fled`, in how many beds they slept, how many dead ends they went down and passed,
 * and whether the lion is `awaited` by them on the bed of the sea (`WorldLayout.awaitsLion`).
 */
export type WalkedSoFar = { fled: boolean; beds: number; strayed: number; kept: number; awaited: boolean };

export const washedUpConfig = {
    /** Someone who ran got so many metres inland of where they stood, and so far from the waterline. */
    ran: { gained: 14, inland: 15 },
    /** Someone who went to meet it came so many metres towards the sea as it came. */
    wentOut: 8,
    /** Someone who let it come sat for so much of its way in. */
    sat: 0.6,
    /** Someone who sleeps has done so in so many beds, and someone who strays has gone down so many dead ends, and more than they passed. */
    beds: 3,
    strayed: 3,
    /** The odds, for a dream in which nobody has met the lion or will, that it lies on the bed of the sea. */
    lion: 0.35,
    /** Someone who stared had their eyes on it for so much of its way in. */
    stared: 0.75,
    /** How far short of the lip they come round there, in metres: in sight of what lies past it, and in its reach. */
    shortOfLip: 6,
    /** What had held their eye longest in the dream, for so many seconds at least, lies by them on the bed. */
    remembered: 12,
    /** How far out from the waterline the open bed is where they come round halfway up it, in metres. */
    halfway: 44,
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
    /** It has torn down what people built in the water so far out. */
    torn: 20,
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

/** The room of the bed each place is in, but for the open bed of the `lip` and the `slope`, and the `shore`, which has its own. */
export const roomsLeftIn = {
    bell: 'seaBell',
    descent: 'seaProcession',
    bed: 'seaBedroom',
    door: 'seaDoor',
    lion: 'seaLion',
} as const satisfies Partial<Record<WashedUp, ArchetypeId>>;

/** How many metres further out than its middle, or further in below 0, someone comes round in a room that has to be seen from there. */
export const standsBack: Partial<Record<ArchetypeId, number>> = {
    drownedStreet: 4,
    seaBell: -5,
    seaDoor: -4.4,
    seaLion: 6.2,
};

/** Where the sea has set them down so gently that nothing hurts. */
export const isGentle = (place: WashedUp): boolean => place === 'bell' || place === 'slope';

/** The rooms of the bed with something to see down the slope: someone comes round in any other looking up it, the way they have to go. */
const seenDownhill: readonly ArchetypeId[] = ['seaNave', 'seaCorridor', 'seaBell', 'seaDoor'];

/** Whether someone who comes round on the bed looks out to sea: at the lip, or in one of those rooms. */
export const looksOut = (place: WashedUp, room: ArchetypeId | undefined): boolean =>
    room === undefined ? place === 'lip' : seenDownhill.includes(room);

/** Where the wave leaves someone who met it so, after walking so. */
export const washedUpAt = (
    { watched, seated, from, to }: MetTheWave,
    { fled, beds, strayed, kept, awaited }: WalkedSoFar,
): WashedUp => {
    const { ran, wentOut, sat, stared, ...often } = washedUpConfig;
    if (to - from >= ran.gained && to >= ran.inland) return 'inland';
    if (from - to >= wentOut) return 'bell';
    if (seated >= sat) return 'slope';
    if (watched >= stared) return 'lip';
    if (fled) return 'descent';
    if (beds >= often.beds) return 'bed';

    if (strayed >= often.strayed && strayed > kept) return 'door';

    return awaited ? 'lion' : 'shore';
};
