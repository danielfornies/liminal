/**
 * The light over the way on. Someone who has walked for a while without getting any further finds the lamp nearest the
 * opening the way leaves by burning brighter than the others, swelling and sinking slowly, until they are further
 * along than they have ever been. Nothing says so, and in a room with no lamp nothing happens.
 */
export const leadingLightConfig = {
    /** Seconds of walking, standing still left out, without getting `gains` chunks further along the band. */
    lostAfter: 70,
    gains: 1,
    /** How much more light the lamp gives at most, and the least of that it sinks to between two swells. */
    brighter: 1.4,
    sinksTo: 0.35,
    /** Seconds from one swell to the next, and seconds the light takes to come and to go. */
    swells: 5,
    comes: 4,
    /** Metres from the opening within which a lamp is over the way on. */
    within: 8,
} as const;
