/**
 * The great wave, coming in. It does in the dreams where it is a black one (`comesIn` in `drowned.ts`), off the last shore,
 * once it hangs over it as near as a walk brings it. Nothing holds it off but being looked at: it stands all but still under
 * a gaze, and comes on behind a back. Whoever is gone from the shore by then, or shut in a lock on the bed of the sea, hears it go
 * over. Whoever is not begins again in a dream it has been through (`sunkenDream.ts`). Times are in seconds.
 */
export type WaveFall = {
    /** It `hangs` over the shore, `comes`, `breaks` over whoever is there or `passes` over whoever is not, and is `over`. */
    state: 'hangs' | 'comes' | 'breaks' | 'passes' | 'over';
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
    /** How long they must be out of its reach before it goes over them, and how long that takes. */
    safe: 5,
    passes: 9,
    /** From where it stands over the beach until it has them, and how long they are carried in the dark. */
    breaks: 2.6,
    carries: 6,
    /** How it stands once it is over the beach: how far off, how far its crest hangs out, to its height, and how much of the haze is left on it. */
    over: { away: 70, leans: 0.42, veiled: 0.02 },
    /** What is left of the day under it by then. */
    light: 0.3,
    /** The most the ground shakes under it, in metres. */
    shakes: 0.03,
} as const;

export const waveHanging = (): WaveFall => ({ state: 'hangs', come: 0, seconds: 0, safeFor: 0 });

/** The wave as it goes on over a shore. It never draws back: whoever comes out again finds it where they left it. */
export const advanceWaveFall = (
    before: WaveFall,
    { deltaSeconds, isDue, isExposed, isFaced }: UnderTheWave,
): WaveFall => {
    const { grace, comes, safe, passes, breaks } = waveFallConfig;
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

            const reached = come + deltaSeconds / (isFaced ? comes.faced : comes.unfaced);
            return reached >= 1 ? become('breaks', 1) : { state, come: reached, seconds: since, safeFor: 0 };
        }
        case 'breaks':
        case 'passes':
            return since >= (state === 'breaks' ? breaks : passes) ? become('over', 1) : { ...before, seconds: since };
        case 'over':
            return before;
    }
};
