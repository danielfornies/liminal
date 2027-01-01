import type { BeastCut, WolfBreed } from '../types/chunk';
import type { Mood } from '../types/moods';

/** What sets one breed of wolf apart from another to whoever meets it. Lengths are in metres, as large as it is met. */
type BreedKind = {
    /** The moods it is met in. */
    moods: readonly Mood[];
    /** How many times as large as it is cut it stands in the wild. */
    size: number;
    /** Its body as it finds its way: how wide, how tall, and how far its legs stand ahead of and behind its middle. */
    body: { radius: number; height: number; long: number };
    /** How high it carries its head. */
    head: number;
};

/**
 * The wolves, by what it feels like where they are met. Where nothing is wrong yet one only looks. Where a place has been
 * left behind it is starved, and where something is there it is old, and very large. So it is mostly the starved one
 * in the snow, and the old one in the worst of the woods. The wolf in the tunnel is an old one too (`lurkingWolf.ts`).
 */
export const wolfBreeds: Record<WolfBreed, BreedKind> = {
    watchful: {
        moods: ['serene', 'dreamy', 'curious', 'hopeful', 'solitary'],
        size: 1,
        body: { radius: 0.32, height: 0.95, long: 0.42 },
        head: 0.6,
    },
    starved: {
        moods: ['lonely', 'melancholy', 'eerie'],
        size: 1,
        body: { radius: 0.3, height: 1.3, long: 0.42 },
        head: 0.84,
    },
    old: {
        moods: ['creepy', 'menacing'],
        size: 1.2,
        body: { radius: 0.4, height: 1.35, long: 0.5 },
        head: 0.76,
    },
};

/** The breed met where the mood is `mood`; a place without one has the wolf that only looks. */
export const wolfBreedIn = (mood: Mood | undefined): WolfBreed =>
    (['old', 'starved'] as const).find((breed) => mood && wolfBreeds[breed].moods.includes(mood)) ?? 'watchful';

/** Which breed a beast is, if it is a wolf. */
export const breedOf = (cut: BeastCut): WolfBreed | undefined => ('breed' in cut ? cut.breed : undefined);
