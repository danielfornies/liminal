import { clamp } from '../shared/math';
import { drownedConfig } from './drowned';

/**
 * Letting the sea out of a dream it stands in (`drowned.ts`). Somebody knocks there more often than elsewhere, and whoever
 * opens a door that knocks, on the way or at a dead end, lets some of it go: it sinks by `byKnock` metres in every room at
 * once, over `seconds`, and is drawn to that door meanwhile (`drawnTo` in `seaCurrents.ts`). The rooms stay as they were built, with their algae where it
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
} as const;

/** How far it sinks in all: until none is left where it stood highest, and a little under the floor there. */
export const drainedMost = drownedConfig.depths[0] + 0.02;

/** How far it has sunk once one more knock is answered, in metres. */
export const drainedFurther = (drained: number): number => Math.min(drainedMost, drained + drainConfig.byKnock);

/** Where it is on its way down to `drained`, `deltaSeconds` after it was at `sunk`. */
export const sinking = (sunk: number, drained: number, deltaSeconds: number): number =>
    clamp(sunk + (drainConfig.byKnock / drainConfig.seconds) * deltaSeconds, 0, drained);
