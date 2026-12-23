import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { Motif } from '../types/dreamer';
import type { StatueMemory } from '../types/statue';
import type { OddityId } from './oddities';
import { sameMotif } from './returning';

/**
 * The statue looking at what the dreamer looked at. Once in a world, after they have met it, one of its comings
 * is before another thing of a kind they stared at, in a room on their way, seen from behind or a little to one
 * side from where they come in, so that the thing shows past it.
 * Found by `world/LookedAt.ts` and stood by `world/lookingPlaces.ts`.
 */
export const lookedAtConfig = {
    /**
     * Seconds a thing is held in view at a stretch, after the eye has settled on it, before the statue keeps it in
     * mind, and how many things it keeps, the latest stared at first to be looked for.
     */
    held: 3,
    kept: 8,
    /** How many rooms on along the way it may stand in: all of them built, none of them walked into yet. */
    rooms: 4,
    /**
     * Where it stands, in metres from the middle of the thing: its own radius, `clear` more and `perRadius` of
     * the radius again, or a little nearer or further. Nothing with a radius under `narrowest`, too little to make
     * out past it, or over `widest` is looked at.
     */
    distance: { clear: 1.3, perRadius: 0.35, aside: [0, 0.4, -0.1, 0.8], narrowest: 0.25, widest: 3 },
    /**
     * From where the dreamer comes in, at least `share` of the thing's width shows past it, `halfWidth` metres
     * either side of its middle.
     */
    shows: { share: 0.55, halfWidth: 0.33 },
    /** At most how far, in radians, it faces from straight away from where the dreamer comes in. */
    turned: 1.2,
    /** Seconds before it is due that it starts to look, so that a place is ready. */
    ahead: 20,
    /** Seconds it holds back a coming that is due while the thing it would look at is in view. */
    patience: 30,
    /** It waits this much longer than it does behind the dreamer, and lets them this much further off. */
    leaves: { unseen: 180, lost: 72 },
    /**
     * Seconds between looks round, and the milliseconds of a frame after which a look takes on no more that
     * frame: the last step it takes may run past them.
     */
    look: { seconds: 1, milliseconds: 0.8 },
} as const;

/** The oddities that are no one thing to stand before: they are the room, the air or the floor. */
const roomWide: ReadonlySet<OddityId> = new Set<OddityId>([
    'invertedRoom',
    'impossibleSky',
    'curtain',
    'drift',
    'misplacedPool',
    'endlessCable',
    'audience',
    'animalAudience',
    'metamorphosis',
    'beastInFloor',
    'throughTheWall',
    'birdMobile',
]);

/** Whether it may still look at what they looked at: once in a world, to someone who has met it. */
export const mayLook = ({ behind, ahead, looked }: StatueMemory): boolean => !looked?.found && behind + ahead > 0;

/** Keeps `motif` in mind once it has been held in view `seconds` at a stretch, long enough to be stared at. */
export const rememberStared = (memory: StatueMemory, motif: Motif, seconds: number): void => {
    if (seconds < lookedAtConfig.held || !isOneThing(motif)) return;
    if (memory.looked?.at.some((kept) => sameMotif(kept, motif))) return;

    const at = [...(memory.looked?.at ?? []), motif].slice(-lookedAtConfig.kept);
    memory.looked = { ...memory.looked, at };
};

/**
 * Whether `motif` is one thing that someone could stand before and be seen looking at. A small thing left behind is
 * too little for that.
 */
export const isOneThing = (motif: Motif): boolean =>
    motif.kind !== 'thing' && (motif.kind !== 'oddity' || !roomWide.has(motif.id));

/**
 * How near `motif` comes to what they stared at, the lower the nearer: the very same thing, the latest stared
 * at first, and then any painting for one who stared at a painting. None for anything else.
 */
export const likenessOf = (stared: readonly Motif[], motif: Motif): number | undefined => {
    if (!isOneThing(motif)) return undefined;

    const same = stared.findLastIndex((each) => sameMotif(each, motif));
    if (same >= 0) return stared.length - 1 - same;
    return motif.kind === 'painting' && stared.some((each) => each.kind === 'painting') ? stared.length : undefined;
};

/** How it stands looking. */
export const lookingPose: DreamerPose = 'waiting';
