import { clamp, smoothstep } from '../shared/math';
import { drownedConfig } from './drowned';

/**
 * Letting the sea out of a dream it stands in (`drowned.ts`). Somebody knocks there more often than elsewhere, and whoever
 * opens a door that knocks, on the way or at a dead end, lets some of it go: it sinks by `byKnock` metres in every room at
 * once, over `seconds`, and is drawn to that door meanwhile (`drawnBy` in `seaCurrents.ts`). The rooms stay as they were built, with their algae where it
 * stood, so the walls say how much of it is gone. A door left knocking lets nothing out.
 */
export const drainConfig = {
    /** The step from each reach of the walk to the next, so that a knock answered is worth a whole reach. */
    byKnock: 0.18,
    seconds: 12,
    /** How deep that sounds, running out. */
    sounds: 0.9,
    /** How many times sooner a door on the way knocks, for someone who stands in it. */
    sooner: 2.2,
    /** How fast it runs to the door at the most, in metres a second, and how many seconds it takes to get going. */
    pace: 0.36,
    gathers: 1.4,
} as const;

/**
 * The sea coming back into the rooms for a while, one of the uneasy moments (`unease.ts`): it runs in by the way behind whoever is
 * there, rises, stands, and goes out again as it came. Nothing of it is kept.
 *
 * - `by` is how far it rises, in metres, and never `over` that height above the floor of any room near, which leaves the eyes
 *   of someone who crouches out of it.
 * - `least` is a rise too small to be worth it.
 * - `comes`, `stands` and `goes` are how many seconds each takes.
 * - `paces` are how fast it runs in and out at the most, in metres a second, and `waves` how fast the waves it comes in on go.
 */
export const floodingConfig = {
    by: 0.32,
    over: 0.93,
    least: 0.1,
    comes: 9,
    stands: 10,
    goes: 24,
    paces: [0.5, 0.2],
    waves: 1.7,
} as const;

/** How long the walls take to dry, in metres of them a second, from the top down, and the most of them that is ever still wet. */
export const drying = { pace: 0.0022, most: 0.4 } as const;

/** The water rocking from wall to wall once it is set going: how high, in metres, how long each way there and back, and how soon it settles, in seconds. */
const rocking = { height: 0.011, period: 2.3, settles: 5 } as const;

/** How far it sinks in all: until none is left where it stood highest, and a little under the floor there. */
export const drainedMost = drownedConfig.depths[0] + 0.02;

/** How far it has sunk once one more knock is answered, in metres. */
export const drainedFurther = (drained: number): number => Math.min(drainedMost, drained + drainConfig.byKnock);

/** Where it is on its way down to `drained`, `deltaSeconds` after it was at `sunk`. */
export const sinking = (sunk: number, drained: number, deltaSeconds: number): number =>
    clamp(sunk + (drainConfig.byKnock / drainConfig.seconds) * deltaSeconds, 0, drained);

/** How much of its rise the sea has come back by, from 0 to 1, `seconds` after it set out. */
export const cameBack = (seconds: number): number => {
    const { comes, stands, goes } = floodingConfig;
    return smoothstep(0, comes, seconds) * (1 - smoothstep(comes + stands, comes + stands + goes, seconds));
};

/** How fast it runs out by the way it came in by at that moment, in metres a second: below 0 while it runs in. */
export const runsBack = (seconds: number): number => {
    const { comes, stands, goes, paces } = floodingConfig;
    const swells = (from: number, over: number): number => {
        const share = clamp((seconds - from) / over, 0, 1);
        return Math.sqrt(4 * share * (1 - share));
    };
    return paces[1] * swells(comes + stands, goes) - paces[0] * swells(0, comes * 1.15);
};

/** How far the water stands off its level `seconds` after something set it rocking, in metres. */
export const rockedBy = (seconds: number): number => {
    const { height, period, settles } = rocking;
    return (
        height * Math.sin((seconds / period) * Math.PI * 2) * Math.exp(-seconds / settles) * smoothstep(0, 0.6, seconds)
    );
};
