import { lerp, smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';

/**
 * The beat the clubs keep: a techno track (`audio/ClubBeat.ts`) that comes on for a spell, drops back to the
 * thud of another room far off for a shorter one, and gives way to another, over minutes. How loud and how
 * dull it is depends on where the player stands against the room it comes from. Times are seconds, levels
 * fractions of the bed.
 */
export const beatConfig = {
    /** A spell with the beat on, and one with only the far one, each drawn from these ranges. */
    onSeconds: [100, 220] as [number, number],
    offSeconds: [45, 120] as [number, number],
    /** Seconds the beat takes to come up from silence and to die away. */
    fadeSeconds: 8,
    /**
     * Between spells, the beat of another room somewhere in the building never quite stops: this share of
     * what the place lets through, and only its bass, below `cutoffHertz`.
     */
    far: { share: 0.4, cutoffHertz: 180 },
    /** How much of it reaches the reverb. */
    reverb: 0.45,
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

/** The rooms where the beat is on show: the halls with a rig, a stage or a floor, and the crowds packed before them. */
const hallRooms: readonly ArchetypeId[] = [
    'clubWarehouse',
    'clubMainRoom',
    'clubLaserHall',
    'clubPackedFloor',
    'clubArena',
    'clubFusedHall',
    'clubCrush',
    'clubCircle',
    'clubPodiums',
    'clubIsland',
    'clubCages',
    'clubPowerStation',
];

/** Where the beat is heard from, standing in `archetype` of `zone`. */
export const beatPlaceOf = (zone: ZoneId, archetype: ArchetypeId): BeatPlace => {
    if (zone !== 'club') return 'outside';

    return hallRooms.includes(archetype) ? 'hall' : 'room';
};

const spellLength = (seed: number, index: number, [low, high]: readonly [number, number]): number =>
    lerp(low, high, hashUnit(seed, 'spell', index));

/**
 * The beat at `seconds` of a session of `seed`: how present it is, 0 (only the far room's) to 1 (on), and
 * which spell it is, counted from the start. Spells follow one another without end, off then on, each coming up
 * and dying away over `fadeSeconds`; a new one begins as the last has died away.
 */
export const beatSpell = (seconds: number, seed: number): { index: number; presence: number } => {
    const { onSeconds, offSeconds, fadeSeconds } = beatConfig;
    let start = 0;
    for (let index = 0; ; index++) {
        const from = start + spellLength(seed, index * 2, offSeconds);
        const to = from + spellLength(seed, index * 2 + 1, onSeconds);
        if (seconds < to) {
            const presence = smoothstep(from, from + fadeSeconds, seconds) * smoothstep(to, to - fadeSeconds, seconds);
            return { index, presence: seconds < from ? 0 : presence };
        }
        start = to;
    }
};
