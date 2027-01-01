import { clamp, lerp, smoothstep } from '../shared/math';

/**
 * The great wave, coming in. It does in the dreams where it is a black one (`comesIn` in `drowned.ts`), off the last shore. All
 * the walk it has come nearer only while nobody looked, and here it hangs further off than it might, and stands still under a
 * stare. So they stare at it. Then it sets out all the same, before their eyes, from far off and in one run, and nothing stops
 * it. Whoever is gone from the shore by the time it lands, or shut in a lock on the bed of the sea, hears it go over. Whoever
 * is not comes round where it leaves them (`washedUp.ts`). Times are in seconds.
 *
 * Its end is meant to leave nobody any hope. It never halts: its face runs on up the beach as its crest is thrown over the houses
 * and whoever runs between them, falls ever faster, and lands ahead of them. Where it lands the sea stands up white and comes
 * back at them, as the white water at its foot comes up behind (`whiteWaterAt`). All of it goes quiet, for a breath, before it
 * strikes. After that they are under it, and get no nearer to the light, until it has done with them (`washedUp.ts`).
 *
 * Whoever got away sees what becomes of so much water: it runs up the beach after them, slower and slower, stops, and draws back.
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
    /** Whether they sit, or lie, as it comes. */
    isSeated: boolean;
    /** How far inland of the waterline they stand, in metres; below 0 out in the sea. */
    inland: number;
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
     * way between, slows a little where the sea shoals, and goes on at that pace as it breaks.
     */
    runs: { first: 0.22, last: 0.66 },
    /** How many times as fast its water climbs by then. */
    hastens: 1.4,
    /** How long it is about it before the shore of someone who is out of its reach as it lands. */
    passes: 15,
    /** How long its crest takes to come down over them, and for how much of the end of that it is quiet. */
    breaks: 5.6,
    quiet: 0.5,
    /** How long they are under it with their eyes open, and how long in the dark after that. */
    under: 12,
    carries: 1.6,
    /** Their heart, in beats a minute, as it strikes and by its last beat, so long before the end of it. */
    heart: { from: 152, to: 40, stops: 1.9 },
    /** When something it took with it runs into them there, in seconds from when it struck. */
    knocks: [0.55, 1.2, 1.75, 2.9, 3.7, 5.4, 7.6],
    /**
     * How it stands once it is over the beach: how far off, how `steep` its crest then lies over them, as its height to how far off it is,
     * how far that hangs out, to its height, and how much of the haze is left on it.
     */
    over: { away: 230, steep: 1.25, leans: 0.42, veiled: 0.02 },
    /** From how far over the shore it is its crest begins to come down, and how far down it is as it breaks, from 0 to 1. */
    begins: { from: 0.4, closed: 0.1 },
    /** Its crest come down: how low it hangs over them in metres, and how near its face has run by then. */
    shut: { hangs: 26, away: 16 },
    /**
     * Its crest is thrown so many metres ahead of its face, and falls ever faster until, `at` so far through the breaking, it
     * lands. Before someone out of its reach it lands `short`, that share of the way from them to its face, and is spent in so
     * many seconds.
     */
    throws: { ahead: 215, at: 0.6, short: 0.42, spent: 4 },
    /**
     * The white water, in metres. `foot` is what it ploughs up before its face, from that share of the way to it, and how high by the
     * time it reaches them; `burst` is the sea stood up where its crest lands, at its highest and as it comes back at them.
     * `splash` is what stands up there before someone out of its reach, from when, for how many seconds and how high: more than
     * enough to hide what becomes of the wave. `reaches` is how near it comes to someone out of its reach, in how many seconds, how long it stands there, and in how long it has
     * sunk into the sea again as it draws back.
     */
    white: {
        splash: { off: 0.6, from: 1.5, lasts: 5, stands: 185 },
        foot: { off: 0.8, from: 12, to: 34 },
        burst: { stands: 88, returns: 34 },
        reaches: { short: 13, within: 8.5, stands: 1.1, high: 30, last: 0.8, back: 2.1, sinks: 3.2 },
    },
    /** How dark its water is by the time it is over the beach, to what it was, and how much of its own light is in its crest. */
    look: { shade: 0.95, glow: 1.6 },
    /** What is left of the day under it by then, and what is left to see by, there and as its crest shuts. */
    light: 0.5,
    gloom: [0.88, 0.3],
    /** From how far in what falls from its crest falls on them, and until when all of it does. */
    rains: [0.45, 0.85],
    /** From how far through its breaking the water off its crest falls on them, and by when it is all there is. */
    pours: [0.76, 0.99],
    /**
     * The sea it drew out comes back up the beach before it: from how far in, by how far through its breaking all of it is
     * there, and how deep it then stands round them, in metres, or round someone it only just does not reach.
     */
    floods: { from: 0.84, until: 0.62, deep: 1.05, spent: 0.16 },
    /** Under it, the water has spent its way after so many seconds, and then draws back so fast, to what it was, within so many more. */
    currents: { spent: 6.4, back: 0.42, draws: 2.2 },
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

/**
 * How much of the view it fills, as its height to how far off it is, from `hung` as it hangs to where it stands over the beach, `fall`
 * of the way there. That goes up all the way in, and no further than leaves its crest in sight, with the sky over it.
 */
export const waveFills = (hung: number, fall: number): number =>
    lerp(hung, waveFallConfig.over.steep, clamp(fall, 0, 1) ** 1.3);

/** The wave as it goes on over a shore. Once it has set out it neither waits nor draws back. */
export const advanceWaveFall = (
    before: WaveFall,
    { deltaSeconds, isDue, isExposed, isFaced }: Omit<UnderTheWave, 'inland' | 'isSeated'>,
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

/** How far its crest has been thrown, from 0 as it hangs out over the beach to 1 where it lands, `broken` of the way through the breaking. */
export const crestThrown = (broken: number): number => clamp(broken / waveFallConfig.throws.at, 0, 1) ** 1.7;

/** A front of white water: how far off it is out to sea, below 0 inland, and how high it stands, in metres. */
export type WhiteWater = { away: number; high: number };

/** The two fronts of white water that close on whoever it comes down on, `broken` of the way through the breaking: from the sea, and from where its crest has landed. */
export const whiteWaterAt = (broken: number): { foot: WhiteWater; burst: WhiteWater } => {
    const { over, shut, throws, white } = waveFallConfig;
    const { foot, burst } = white;
    const since = clamp((broken - throws.at) / (1 - throws.at), 0, 1);
    // It lands as far ahead of the face as it was thrown.
    const lands = throws.ahead - lerp(over.away, shut.away, throws.at);
    return {
        foot: { away: over.away * foot.off * (1 - broken ** 1.25), high: lerp(foot.from, foot.to, broken) },
        burst: {
            away: -lerp(lands, 0, since ** 1.6),
            high:
                since === 0
                    ? 0
                    : lerp(burst.stands, burst.returns, smoothstep(0.35, 1, since)) * (1 - (1 - since) ** 5),
        },
    };
};

/**
 * The white water as someone sees it who got away, `seconds` after it landed: how far it is off from where they stood then. It
 * loses way evenly up the beach until it stops, stands, and draws back faster and faster.
 */
export const spentWaterAt = (seconds: number): { foot: WhiteWater; splash: WhiteWater } => {
    const { over, white } = waveFallConfig;
    const { splash, foot, reaches } = white;
    const { short, within, stands, high, last, back, sinks } = reaches;
    const left = clamp(1 - seconds / within, 0, 1);
    const returning = Math.max(0, seconds - within - stands);
    // Thrown up, it rises and falls again as anything thrown does.
    const flown = clamp((seconds - splash.from) / splash.lasts, 0, 1);
    return {
        foot: {
            away: lerp(short, over.away * foot.off, left ** 2) + (back / 2) * returning ** 2,
            high:
                lerp(last, high, left ** 1.3) * smoothstep(-0.5, 0.9, seconds) * (1 - smoothstep(0, sinks, returning)),
        },
        splash: { away: over.away * splash.off, high: splash.stands * 4 * flown * (1 - flown) },
    };
};

/**
 * How the water runs over someone who is under it, `seconds` after it struck, to how fast it did then: up the beach, until all
 * its way is spent and it hangs still; and then back, below 0, out to sea.
 */
export const currentUnder = (seconds: number): number => {
    const { spent, back, draws } = waveFallConfig.currents;
    return seconds < spent ? (1 - seconds / spent) ** 1.4 : -back * smoothstep(0, draws, seconds - spent);
};
