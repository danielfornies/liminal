import { clamp, smoothstep } from '../shared/math';

/**
 * What waits where the bed of the sea ends. It is heard a long way up the slope, and seen only by someone who stands at the
 * lip, as shadows far down before a cold light. Whoever is still there a while later it comes for. Someone who keeps
 * pushing on at the lip is let go by the water, and it finds them on the way down. Either way they are washed up on the
 * shore. Played out by `world/Abyss.ts`, drawn by `rendering/sea/GreatThing.ts` and `rendering/sea/AbyssGlow.ts`.
 *
 * All lengths in metres and all times in seconds.
 */
export const abyssConfig = {
    /** At the lip: from this far short of it, until this far back up the bed. */
    lip: { from: 15, until: 27 },
    /** It comes for someone who stays this long, drawn afresh each time. */
    comes: [70, 100],
    /** Before it comes there is no more of its voice, and the lamps round them fail. */
    hushed: 11,
    /** Back up the bed, how many of the seconds they stayed it forgets for each that passes. */
    forgets: 0.5,
    /** Pushing on against the water at the lip for so long, they are let go. Anywhere this far under the lip they are falling. */
    insists: 3.5,
    under: 5,
    /** How long they fall before it comes. */
    falls: [8, 11],
    /** From when it sets out until it has them. */
    strikes: 3,
    /** Seconds in the dark while they are carried off, then until their eyes open on the shore, and how long they are hurt. */
    carried: 3.4,
    ashore: 2.6,
    hurts: 75,
    /** How far out from the waterline its voice is first heard, and the seconds between two calls there and by the lip. */
    heard: { from: 38, every: [46, 21] },
    /** How far off its voice is at the most, from 0 at the lip to 1, to someone it follows up the slope after the great wave (`washedUp.ts`). */
    follows: 0.3,
    /**
     * A cold light far down, that comes and goes and shows what is in front of it: seconds from one to the next, how long
     * each lasts, and how soon the first follows on their coming to the lip.
     */
    glow: { every: [8, 17], lasts: [6, 8.5], first: 2.5 },
} as const;

/**
 * Nobody is at the lip, someone stands there, they fall, it is on its way to them, or it has them.
 */
export type AbyssState = 'away' | 'watched' | 'falling' | 'striking' | 'taken';

/** How long this one lets them stay, and fall. */
export type AbyssPatience = { stays: number; falls: number };

export type AbyssWatch = {
    state: AbyssState;
    /** Seconds in this state. */
    seconds: number;
    /** Seconds they have stood at the lip, as far as it remembers, and pushed on against the water there. */
    stayed: number;
    insisted: number;
    /** Whether they fell, rather than being fetched from the lip. */
    fell: boolean;
};

/** Where the player is and what they do, this frame. */
export type AbyssMeeting = {
    deltaSeconds: number;
    /** Metres they stand short of the lip, below 0 past it; none out of the sea. */
    short?: number;
    /** Metres their feet are under the lip. */
    under: number;
    /** Whether they push on against the water that holds them at the lip. */
    pushes: boolean;
};

export const abyssUnwatched = (): AbyssWatch => ({
    state: 'away',
    seconds: 0,
    stayed: 0,
    insisted: 0,
    fell: false,
});

/** Moves what goes on at the lip on by a frame. */
export const advanceAbyss = (
    before: AbyssWatch,
    { deltaSeconds, short, under, pushes }: AbyssMeeting,
    { stays, falls }: AbyssPatience,
): AbyssWatch => {
    const { lip, insists, strikes, forgets } = abyssConfig;
    const seconds = before.seconds + deltaSeconds;
    const turns = (state: AbyssState, more: Partial<AbyssWatch> = {}): AbyssWatch => ({
        ...before,
        state,
        seconds: 0,
        ...more,
    });
    if (before.state === 'taken') return { ...before, seconds };
    if (before.state === 'striking') return seconds >= strikes ? turns('taken') : { ...before, seconds };
    if (before.state === 'falling') return seconds >= falls ? turns('striking') : { ...before, seconds };
    if (short !== undefined && short < 0 && under > abyssConfig.under) return turns('falling', { fell: true });

    const isThere = short !== undefined && short < (before.state === 'watched' ? lip.until : lip.from);
    if (!isThere) {
        const stayed = Math.max(0, before.stayed - forgets * deltaSeconds);
        return before.state === 'away' ? { ...before, seconds, stayed } : turns('away', { stayed, insisted: 0 });
    }
    const stayed = before.stayed + deltaSeconds;
    const insisted = pushes ? before.insisted + deltaSeconds : Math.max(0, before.insisted - deltaSeconds);
    if (insisted >= insists) return turns('falling', { stayed, insisted: 0, fell: true });
    if (stayed >= stays) return turns('striking', { stayed });

    return before.state === 'watched' ? { ...before, seconds, stayed, insisted } : turns('watched', { stayed });
};

/** How near it is to coming for someone at the lip, from 0 as its voice stops to 1 as it sets out. */
export const abyssHush = ({ state, stayed }: AbyssWatch, { stays }: AbyssPatience): number => {
    if (state === 'striking' || state === 'taken') return 1;

    return state === 'watched' ? clamp((stayed - stays + abyssConfig.hushed) / abyssConfig.hushed, 0, 1) : 0;
};

/** How well the lamps round the player burn as it nears coming: they stutter, and then they are out. */
export const abyssPower = (hush: number): number => {
    if (hush <= 0) return 1;

    const stutter = 0.5 + 0.5 * Math.sin(hush * 71 + Math.sin(hush * 37) * 2.6);
    return clamp(1 - smoothstep(0, 0.75, hush) * (0.55 + 0.45 * stutter) - smoothstep(0.7, 0.85, hush), 0, 1);
};

/** How far off its voice sounds, `out` metres from the waterline, from 1 where it is first heard to 0 at the lip. */
export const abyssDistance = (out: number, lip: number): number => {
    const { from } = abyssConfig.heard;
    const near = lip - abyssConfig.lip.from;
    return 1 - 0.55 * clamp((out - from) / (near - 12 - from), 0, 1) - 0.45 * smoothstep(near - 12, near, out);
};
