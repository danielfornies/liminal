import { smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';

/**
 * The beat the clubs keep: a four-on-the-floor loop (`audio/soundBeds.ts`) that comes on for a spell, drops
 * back to the thud of another room far off for a shorter one, and returns, over minutes. How loud and how
 * dull it is depends on where the player stands against the room it comes from. Times are seconds, levels
 * fractions of the bed.
 */
export const beatConfig = {
    beatsPerMinute: 128,
    /** A spell with the beat on, and one with only the far one, each drawn from these ranges. */
    onSeconds: [100, 220] as [number, number],
    offSeconds: [45, 120] as [number, number],
    /** Seconds the beat takes to come up from silence and to die away. */
    fadeSeconds: 8,
    /** How far the schedule runs before the same spells repeat. */
    spells: 64,
    /**
     * Between spells, the beat of another room somewhere in the building never quite stops: this share of
     * what the place lets through, and only its bass, below `cutoffHertz`.
     */
    far: { share: 0.4, cutoffHertz: 180 },
    /** What the player hears in each kind of place: the share of the bed that gets through and the walls' cutoff in hertz. */
    places: {
        /** A hall the beat comes from, nothing between. */
        hall: { level: 1, cutoffHertz: 8500 },
        /** A room of its own, the hall behind a wall or two: only the bass gets through. */
        room: { level: 0.5, cutoffHertz: 480 },
        /** Another place beside the clubs, the beat a long way off. */
        outside: { level: 0.2, cutoffHertz: 260 },
    },
} as const;

export type BeatPlace = keyof typeof beatConfig.places;

/** The rooms where the beat is on show: the halls with a rig, a stage or a floor. */
const hallRooms: readonly ArchetypeId[] = ['clubWarehouse', 'clubMainRoom', 'clubLaserHall', 'clubPackedFloor'];

/** Where the beat is heard from, standing in `archetype` of `zone`. */
export const beatPlaceOf = (zone: ZoneId, archetype: ArchetypeId): BeatPlace => {
    if (zone !== 'club') return 'outside';

    return hallRooms.includes(archetype) ? 'hall' : 'room';
};

const spellLength = (seed: number, index: number, [low, high]: readonly [number, number]): number =>
    low + (high - low) * hashUnit(seed, 'spell', index);

/**
 * How present the beat is at `seconds` of a session, 0 (silent) to 1 (on), for a session of `seed`. The
 * spells follow each other from the start, off then on, each coming up and dying away over `fadeSeconds`.
 */
export const beatPresence = (seconds: number, seed: number): number => {
    const { onSeconds, offSeconds, fadeSeconds, spells } = beatConfig;
    let start = 0;
    for (let index = 0; index < spells; index++) {
        const silent = spellLength(seed, index * 2, offSeconds);
        const loud = spellLength(seed, index * 2 + 1, onSeconds);
        const from = start + silent;
        const to = from + loud;
        if (seconds < from) return 0;
        if (seconds < to) {
            return smoothstep(from, from + fadeSeconds, seconds) * smoothstep(to, to - fadeSeconds, seconds);
        }
        start = to;
    }
    return 0;
};
