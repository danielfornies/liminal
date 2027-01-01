import { clamp, lerp, smoothstep } from '../shared/math';
import { waveFallConfig } from './waveFall';

/**
 * What the shore does before the great wave, from when it sets out until it strikes (`waveFall.ts`). All of it is drawn out to
 * sea: the wind gets up and blows towards the wave, a boat left lying on the bared bed slides out over it with nobody near, and a
 * jetty goes board by board. Then the wind drops, and in the still that follows there is only the wave. Times are in seconds
 * since it set out, and distances in metres.
 */
export const shoreGivesConfig = {
    /** The wind rises between these times until it `blows` so hard, as weather has it, and drops between those to next to nothing. */
    wind: { rises: [2, 19], blows: 3.4, drops: [24.5, 28.5], still: 0.03 },
    /** The boat sets off, and has gone `pulls` times the seconds since, raised to `hastens`, metres. */
    boat: { goes: 9.5, pulls: 0.2, hastens: 1.9 },
    /**
     * When the boards of a jetty go: those past its last good post first, and then from its far end in to the shore, one at a time
     * and then all at once (`hurries`), each up to `strays` sooner or later. Its last bay, with whoever sits there, holds until it is struck.
     */
    jetty: { end: [9, 17], deck: [13, 30.5], hurries: 0.62, strays: 2.4 },
} as const;

/** When the great wave strikes. */
export const strikesAt = waveFallConfig.comes + waveFallConfig.breaks;

/** What holds until then: nobody sees it go. */
export const holdsOut = strikesAt + 1;

/** What is told of a shore it has gone over and that still stands as it tore it: nothing of that moves any more. */
export const longSince = 1e4;

/** How hard the wind blows where the weather had it at `wind`, `seconds` after the wave set out. */
export const windBefore = (wind: number, seconds: number): number => {
    const { rises, blows, drops, still } = shoreGivesConfig.wind;
    const risen = lerp(wind, Math.max(wind, blows), smoothstep(rises[0], rises[1], seconds));
    return lerp(risen, Math.min(wind, still), smoothstep(drops[0], drops[1], seconds));
};

/** How far out a boat has been drawn by then. */
export const boatDrawn = (seconds: number): number => {
    const { goes, pulls, hastens } = shoreGivesConfig.boat;
    return pulls * Math.max(0, seconds - goes) ** hastens;
};

/**
 * When a board of a jetty goes that lies `along` of the way from the shore, at 0, to its last bay, at 1, or in what is left past
 * that, over 1. `luck`, from 0 to 1, has it go sooner or later than those beside it.
 */
export const boardHolds = (along: number, luck: number): number => {
    const { end, deck, hurries, strays } = shoreGivesConfig.jetty;
    if (along > 1) return lerp(end[0], end[1], luck);

    return lerp(deck[0], deck[1], clamp(1 - along, 0, 1) ** hurries) + (luck * 2 - 1) * strays;
};
