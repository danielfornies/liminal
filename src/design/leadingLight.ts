/**
 * The light over the way on. Someone who has walked for a while without getting any further finds the lamp nearest where
 * the way on foot leaves the room burning brighter than the others, swelling and sinking slowly, until they are further
 * along than they have ever been. In a room that can only be crossed by going round through others, that is the way
 * round. Nothing says so, and in a room with no lamp nothing happens.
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
    /** Metres from where the way leaves the room within which a lamp is over it. */
    within: 8,
    /** Milliseconds of a frame spent on finding that way. */
    looksFor: 1.5,
} as const;
