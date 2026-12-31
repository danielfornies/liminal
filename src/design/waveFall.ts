import { lerp } from '../shared/math';

/**
 * The great wave, coming in. It does in the dreams where it is a black one (`comesIn` in `drowned.ts`), off the last shore. All
 * the walk it has come nearer only while nobody looked, and here it hangs further off than it might, and stands still under a
 * stare. So they stare at it. Then it sets out all the same, before their eyes, from far off and in one run, and nothing stops
 * it. Whoever is gone from the shore by the time it lands, or shut in a lock on the bed of the sea, hears it go over. Whoever
 * is not begins again in a dream it has been through (`sunkenDream.ts`). Times are in seconds.
 *
 * Its end is meant to leave nobody any hope. Its crest comes down over the beach, the houses and whoever runs between them,
 * until the last of the sky is shut out ahead of them. All of it goes quiet, for a breath, before it strikes. After that they
 * are under it, and get no nearer to the light.
 */
export type WaveFall = {
    /** It `hangs` over the shore, `comes`, `breaks` over whoever is there, who is `under` it then, or `passes` over whoever is not. */
    state: 'hangs' | 'comes' | 'breaks' | 'under' | 'passes' | 'over';
    /** How far it has come from where it hung, from 0 to 1, where it stands over the beach. */
    come: number;
    /** Since it began on what it is doing; while it hangs, how long they have been on the shore under it. */
    seconds: number;
};

/** How the player stands to it, this frame. */
export type UnderTheWave = {
    deltaSeconds: number;
    /** Whether it hangs off a shore where it comes in, and no fog hides it. */
    isDue: boolean;
    /** Whether they are on that shore or in its sea, with nothing between it and them. */
    isExposed: boolean;
    /** Whether they look out to sea. */
    isFaced: boolean;
};

export const waveFallConfig = {
    /** How near it hangs off that shore, at the most, and how near it must before it sets out, from 0 to 1 (`greatWaveConfig`). */
    hangs: 0.66,
    near: 0.5,
    /** How long someone is on that shore before it sets out as they look at it, and how long before it does however they stand. */
    grace: 32,
    patience: 75,
    /** How far round from straight out to sea they still look at it, in radians. */
    gaze: 0.7,
    /** How long it takes from there until it stands over the beach: long enough to get away for someone who goes at once. */
    comes: 27,
    /**
     * How fast it sets out, and how fast it still runs as it comes over the beach, to its speed over all of the way. It gathers
     * way between, slows where the sea shoals, and there rears up so many times as high.
     */
    runs: { first: 0.22, last: 0.3 },
    rears: 1.24,
    /** How many times as fast its water climbs by then. */
    hastens: 3,
    /** How long it takes to go over someone who is out of its reach as it lands. */
    passes: 9,
    /** How long its crest takes to come down over them, and for how much of the end of that it is quiet. */
    breaks: 6.8,
    quiet: 0.5,
    /** How long they are under it with their eyes open, and how long in the dark after that. */
    under: 12,
    carries: 1.6,
    /** Their heart, in beats a minute, as it strikes and by its last beat, so long before the end of it. */
    heart: { from: 152, to: 40, stops: 1.9 },
    /** When something it took with it runs into them there, in seconds from when it struck. */
    knocks: [0.55, 1.2, 1.75, 2.9, 3.7, 5.4, 7.6],
    /** How it stands once it is over the beach: how far off, how far its crest hangs out, to its height, and how much of the haze is left on it. */
    over: { away: 70, leans: 0.42, veiled: 0.02 },
    /** From how far over the shore it is its crest begins to come down, and how far down it is as it breaks, from 0 to 1. */
    begins: { from: 0.42, closed: 0.46 },
    /** Its crest come down: how low it hangs over them in metres, how far inland it lands, and how near its face is by then. */
    shut: { hangs: 26, lands: 420, away: 16 },
    /** How dark its water is by the time it is over the beach, to what it was, and how much of its own light is in its crest. */
    look: { shade: 0.4, glow: 0.55 },
    /** What is left of the day under it by then, and what is left to see by, there and as its crest shuts. */
    light: 0.3,
    gloom: [0.72, 0.6],
    /** From how far in what falls from its crest falls on them, and until when all of it does. */
    rains: [0.45, 0.85],
    /** From how far through its breaking the water off its crest falls on them, and by when it is all there is. */
    pours: [0.18, 0.9],
    /**
     * The sea it drew out comes back up the beach before it: from how far in, by how far through its breaking all of it is
     * there, and how deep it then stands round them, in metres.
     */
    floods: { from: 0.8, until: 0.62, deep: 1.05 },
    /** How hard the ground shakes (`quake.ts`) from when it sets out, as it stands over the beach, and as its crest lands. */
    quakes: { from: 0.04, over: 0.5, lands: 1 },
} as const;

export const waveHanging = (): WaveFall => ({ state: 'hangs', come: 0, seconds: 0 });

/** How much of its way it has run, once it has been coming for the share `come` of the time that takes: one run, never a jerk. */
export const waveRun = (come: number): number => {
    const { first, last } = waveFallConfig.runs;
    const [square, cube] = [come ** 2, come ** 3];
    return 3 * square - 2 * cube + first * (cube - 2 * square + come) + last * (cube - square);
};

/** The wave as it goes on over a shore. Once it has set out it neither waits nor draws back. */
export const advanceWaveFall = (
    before: WaveFall,
    { deltaSeconds, isDue, isExposed, isFaced }: UnderTheWave,
): WaveFall => {
    const { grace, patience, comes, passes, breaks, under } = waveFallConfig;
    const { state, come, seconds } = before;
    const since = seconds + deltaSeconds;
    const become = (next: WaveFall['state'], reached = come): WaveFall => ({ state: next, come: reached, seconds: 0 });
    switch (state) {
        case 'hangs':
            if (!isDue || !isExposed) return before;

            return since >= (isFaced ? grace : patience) ? become('comes') : { ...before, seconds: since };
        case 'comes': {
            const reached = come + deltaSeconds / comes;
            return reached >= 1 ? become(isExposed ? 'breaks' : 'passes', 1) : { state, come: reached, seconds: since };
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
