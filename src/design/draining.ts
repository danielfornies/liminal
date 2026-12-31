import { clamp, smoothstep } from '../shared/math';
import { drownedConfig } from './drowned';

/**
 * Letting the sea out of a dream it stands in (`drowned.ts`). Somebody knocks there more often than elsewhere, and whoever
 * opens a door that knocks, on the way or at a dead end, lets some of it go: it sinks by `byKnock` metres in every room at
 * once, over `seconds`, and is drawn to that door meanwhile (`drawnBy` in `seaCurrents.ts`). The rooms stay as they were built,
 * with their algae where it stood, so the walls say how much of it is gone. A door left knocking lets nothing out.
 */
export const drainConfig = {
    /** The step from each reach of the walk to the next, so that a knock answered is worth a whole reach. */
    byKnock: 0.18,
    seconds: 12,
    /** How deep that sounds, running out. */
    sounds: 0.9,
    /** How many times sooner a door on the way knocks, for someone who stands in it. */
    sooner: 2.2,
    /** How many seconds it takes to start sinking as fast as it does. */
    starts: 3,
    /** How fast it runs to the door at the most, in metres a second, and from how much of it still to go it slackens. */
    pace: 0.28,
    slackens: 0.3,
    /** How fast any current that sets in gathers or slackens, in metres a second each second: never so that anyone sees it start. */
    gathers: 0.045,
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
    comes: 12,
    stands: 10,
    goes: 24,
    paces: [0.32, 0.12],
    waves: 1.7,
} as const;

/** How long the walls take to dry, in metres of them a second, from the top down, and the most of them that is ever still wet. */
export const drying = { pace: 0.0022, most: 0.4 } as const;

/** How far it sinks in all: until none is left where it stood highest, and a little under the floor there. */
export const drainedMost = drownedConfig.depths[0] + 0.02;

/** How far it has sunk once one more knock is answered, in metres. */
export const drainedFurther = (drained: number): number => Math.min(drainedMost, drained + drainConfig.byKnock);

/**
 * Where it is on its way down to `drained`, `deltaSeconds` after it was at `sunk`, once it has been going down for `goingFor`
 * seconds: it starts and stops gently.
 */
export const sinking = (sunk: number, drained: number, goingFor: number, deltaSeconds: number): number => {
    const { byKnock, seconds, starts } = drainConfig;
    const left = clamp(((drained - sunk) / byKnock) * 6, 0.1, 1);
    const eased = Math.min(left, Math.max(0.05, smoothstep(0, starts, goingFor)));
    return clamp(sunk + (byKnock / seconds) * eased * deltaSeconds, 0, drained);
};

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
        return Math.sin(share * Math.PI) ** 2;
    };
    return paces[1] * swells(comes + stands, goes) - paces[0] * swells(0, comes * 1.15);
};
