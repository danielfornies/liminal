import type { Dreamer } from '../types/dreamer';
import type { Mood } from '../types/moods';
import { fleeingOf } from './dreamer';
import { insistenceOf } from './knocking';
import type { SampleId } from './sampleLibrary';

/**
 * Someone who sits down, or crouches and keeps still, gets their bearings: the place draws back, and one thing round
 * them shows the way on (`world/Sensing.ts`). **A sign never lies**, however little one would trust it: only its manner
 * is the mood's. Gentle places draw them on from ahead, and dark ones push from behind. Nothing says any of this.
 */
export const signKinds = ['wind', 'lamp', 'call', 'knock', 'shutBehind', 'lampsBehind'] as const;
/**
 * What shows the way: the `wind` coming round to blow along it, the `lamp` over it brightening, a `call` from that side,
 * one `knock` at the door ahead, a door swinging `shutBehind` them and then that knock, or the `lampsBehind` them sinking.
 */
export type SignKind = (typeof signKinds)[number];

/**
 * Something heard from the side of the way on: a bird, or so many seconds of a recording. What would have them look for it in
 * the next room, and nobody can ever answer, is heard `faint`, from a long way past that.
 */
export type Call = 'bird' | { sample: SampleId; seconds: number; faint?: true };

type Manner = {
    /** The signs the mood shows, those that suit it best first. */
    signs: readonly SignKind[];
    calls: readonly Call[];
    /** How much of the place's sound is left while they keep still. */
    quiet: number;
};

const bell: Call = { sample: 'bell-town', seconds: 9 };
const chime: Call = { sample: 'chime-store', seconds: 2 };
const telephone: Call = { sample: 'ringing-rotary', seconds: 8.6, faint: true };
const train: Call = { sample: 'train-horn', seconds: 6.2 };

const manners = {
    serene: { signs: ['wind', 'call', 'lamp'], calls: ['bird', bell], quiet: 0.5 },
    hopeful: { signs: ['wind', 'call', 'lamp'], calls: ['bird', chime], quiet: 0.5 },
    dreamy: {
        signs: ['lamp', 'wind', 'call'],
        calls: [{ sample: 'organ-musicbox', seconds: 9 }, chime],
        quiet: 0.35,
    },
    curious: {
        signs: ['call', 'knock', 'lamp', 'wind'],
        calls: [chime, { sample: 'lift-bell', seconds: 3 }, { sample: 'woodpecker-drumming', seconds: 3 }],
        quiet: 0.45,
    },
    solitary: { signs: ['wind', 'call', 'lamp'], calls: [{ sample: 'owl-hoot', seconds: 4.4 }, train], quiet: 0.4 },
    lonely: { signs: ['call', 'lamp', 'wind'], calls: [telephone, train], quiet: 0.35 },
    melancholy: {
        signs: ['call', 'lamp', 'wind'],
        calls: [{ sample: 'song-rose-room', seconds: 11 }, bell],
        quiet: 0.35,
    },
    eerie: {
        signs: ['call', 'knock', 'wind', 'lamp'],
        calls: [telephone, { sample: 'ticking-longcase', seconds: 7 }],
        quiet: 0.08,
    },
    creepy: {
        signs: ['shutBehind', 'lampsBehind', 'knock', 'call', 'wind'],
        calls: [
            { sample: 'ringing-rotary', seconds: 2.4, faint: true },
            { sample: 'crow-american', seconds: 5.4 },
        ],
        quiet: 0.2,
    },
    menacing: {
        signs: ['lampsBehind', 'shutBehind', 'knock', 'call', 'wind'],
        calls: [
            { sample: 'gong-bonsho', seconds: 9 },
            { sample: 'foghorn-long', seconds: 7 },
        ],
        quiet: 0.25,
    },
} satisfies Record<Mood, Manner> as Record<Mood, Manner>;

export const sensingConfig = {
    /** Seconds of keeping still before anything shows, and the share of them for someone who opened the last door that knocked. */
    settles: 6,
    keener: 0.55,
    /** Seconds the place takes to draw back, and to come back once they move. */
    quietens: 4,
    /** From this many steps of fleeing on (`fleeingOf`), even a gentle place pushes. */
    pushedFrom: 2,
    /** Seconds between two calls or two knocks, for someone who stays. */
    again: [10, 16] as [number, number],
    /** Someone still there after so many seconds, having been given only something to hear, is given something to see too. */
    seesAfter: 20,
    /** Seconds what is seen outlasts their getting up, so that there is time to follow it. */
    outlasts: 16,
    /** Seconds the lamps take to brighten and to sink, how far those behind sink, and over how many metres behind. */
    lamps: { seconds: 4, least: 0.22, over: [0.5, 5] as [number, number], within: 14 },
    /** After a door shuts behind them, seconds until the knock ahead. */
    thenKnock: 2.2,
    /** Metres along the way on foot to the point the signs show, and how near the way a door on it stands. */
    shows: 7,
    doorWithin: 1.2,
    /** The least the wind blows once it has come round, as `WeatherTraits.wind` has it, and the least of it that must reach them. */
    wind: { blows: 1.15, reaches: 0.3 },
    /** Milliseconds of a frame spent on finding the way. */
    looksFor: 2,
} as const;

/** Whether a sign can be made out with the sound off. */
export const isSeen = (kind: SignKind): boolean => kind === 'wind' || kind === 'lamp' || kind === 'lampsBehind';

/** The manner of a place of `mood` towards someone: its own, or a darker one for someone who has been fleeing. */
export const mannerFor = (mood: Mood, dreamer: Dreamer): Manner => {
    const pushes = manners[mood].signs.includes('shutBehind');
    return pushes || fleeingOf(dreamer) < sensingConfig.pushedFrom ? manners[mood] : manners.creepy;
};

/** Seconds someone keeps still before anything shows. */
export const settlesAfter = (dreamer: Dreamer): number => {
    const isKeen = dreamer.knocks.at(-1)?.answer === 'opened' && insistenceOf(dreamer) === 0;
    return sensingConfig.settles * (isKeen ? sensingConfig.keener : 1);
};
