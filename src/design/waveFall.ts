import { lerp, smoothstep } from '../shared/math';

/**
 * The great wave, coming in. It does in the dreams where it is a black one (`comesIn` in `drowned.ts`), off the last shore,
 * once it hangs over it as near as a walk brings it. Nothing holds it off but being looked at: it stands all but still under
 * a gaze, and comes on behind a back. Whoever is gone from the shore by then, or shut in a lock on the bed of the sea, hears it go
 * over. Whoever is not begins again in a dream it has been through (`sunkenDream.ts`). Times are in seconds.
 *
 * Its end is meant to leave nobody any hope. Near enough, it stops minding whether it is looked at. Then its crest comes down
 * over the beach, the houses and whoever runs between them, until the last of the sky is shut out ahead of them. All of it
 * goes quiet, once, before it strikes. After that they are under it, and get no nearer to the light.
 */
export type WaveFall = {
    /** It `hangs` over the shore, `comes`, `breaks` over whoever is there, who is `under` it then, or `passes` over whoever is not. */
    state: 'hangs' | 'comes' | 'breaks' | 'under' | 'passes' | 'over';
    /** How far it has come from where it hung, from 0 to 1, where it stands over the beach. */
    come: number;
    /** Since it began on what it is doing; while it hangs, how long they have been on the shore under it. */
    seconds: number;
    /** How long they have been out of its reach while it comes. */
    safeFor: number;
};

/** How the player stands to it, this frame. */
export type UnderTheWave = {
    deltaSeconds: number;
    /** Whether it hangs over a shore where it comes in, as near as it gets, and no fog hides it. */
    isDue: boolean;
    /** Whether they are on that shore or in its sea, with nothing between it and them. */
    isExposed: boolean;
    /** Whether they look out to sea. */
    isFaced: boolean;
};

export const waveFallConfig = {
    /** How near it must hang, from 0 to 1 (`greatWaveConfig`), before it can come. */
    near: 0.97,
    /** How long someone may stand under it before it comes at all: long enough to see that it might. */
    grace: 38,
    /** How long it takes to come in while they look at it, and while they do not. */
    comes: { faced: 170, unfaced: 17 },
    /** How far round from straight out to sea a look still holds it, in radians. */
    gaze: 1.05,
    /** How far in it must be for a look to begin to hold it less, and for none to hold it at all, from 0 to 1. */
    heedless: [0.55, 0.78],
    /** How long they must be out of its reach before it goes over them, and how long that takes. */
    safe: 5,
    passes: 9,
    /** How long its crest takes to come down over them, and for how much of the end of that it is quiet. */
    breaks: 6.2,
    quiet: 0.7,
    /** How long they are under it with their eyes open, and how long in the dark after that. */
    under: 11,
    carries: 1.6,
    /** Their heart, in beats a minute, as it strikes and by its last beat, so long before the end of it. */
    heart: { from: 152, to: 40, stops: 1.9 },
    /** How it stands once it is over the beach: how far off, how far its crest hangs out, to its height, and how much of the haze is left on it. */
    over: { away: 70, leans: 0.42, veiled: 0.02 },
    /** From how far in its crest begins to come down, and how far down it is as it breaks, from 0 to 1. */
    begins: { from: 0.45, closed: 0.46 },
    /** Its crest come down: how low it hangs over them in metres, how far inland it lands, and how near its face is by then. */
    shut: { hangs: 30, lands: 420, away: 16 },
    /** How dark its water is by the time it is over the beach, to what it was, and how much of its own light is in its crest. */
    look: { shade: 0.4, glow: 0.55 },
    /** What is left of the day under it by then, and what is left to see by, there and as its crest shuts. */
    light: 0.3,
    gloom: [0.72, 0.6],
    /** From how far in what falls from its crest falls on them, and until when all of it does. */
    rains: [0.45, 0.85],
    /** The most the ground shakes under it, in metres, as it comes and as it breaks. */
    shakes: [0.02, 0.085],
} as const;

export const waveHanging = (): WaveFall => ({ state: 'hangs', come: 0, seconds: 0, safeFor: 0 });

/** The wave as it goes on over a shore. It never draws back: whoever comes out again finds it where they left it. */
export const advanceWaveFall = (
    before: WaveFall,
    { deltaSeconds, isDue, isExposed, isFaced }: UnderTheWave,
): WaveFall => {
    const { grace, comes, heedless, safe, passes, breaks, under } = waveFallConfig;
    const { state, come, seconds, safeFor } = before;
    const since = seconds + deltaSeconds;
    const become = (next: WaveFall['state'], reached = come): WaveFall => ({
        state: next,
        come: reached,
        seconds: 0,
        safeFor: 0,
    });
    switch (state) {
        case 'hangs':
            if (!isDue || !isExposed) return before;

            return since >= grace ? become('comes') : { ...before, seconds: since };
        case 'comes': {
            if (!isExposed)
                return safeFor + deltaSeconds >= safe
                    ? become('passes')
                    : { ...before, seconds: since, safeFor: safeFor + deltaSeconds };

            const held = isFaced ? 1 - smoothstep(...heedless, come) : 0;
            const reached = come + deltaSeconds * lerp(1 / comes.unfaced, 1 / comes.faced, held);
            return reached >= 1 ? become('breaks', 1) : { state, come: reached, seconds: since, safeFor: 0 };
        }
        case 'breaks':
            return since >= breaks ? become('under', 1) : { ...before, seconds: since };
        case 'under':
        case 'passes':
            return since >= (state === 'under' ? under : passes) ? become('over', 1) : { ...before, seconds: since };
        case 'over':
            return before;
    }
};

/** When their heart beats under it, in seconds from when it struck: racing, then slower and slower, and not again. */
export const heartbeatsUnder: readonly number[] = (() => {
    const { under, heart } = waveFallConfig;
    const last = under - heart.stops;
    const beats: number[] = [];
    for (let at = 0.9; at < last; at += 60 / lerp(heart.from, heart.to, at / last)) beats.push(at);
    return beats;
})();
