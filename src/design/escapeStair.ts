import type { Vec2 } from '../types/geometry';
import type { ZoneId } from '../types/world';
import type { LiftCountry } from './deepLift';

/**
 * The emergency stair out of the metro: four short flights doubling back on one another between an iron door off the side of a
 * line and the same door in a brick hut far away, out in the open. The whole of it stands at both ends. Lengths are in metres, in the
 * stair's own frame: the floor at its foot at 0, its middle at the origin, both its doors looking along +z, one over the other.
 */
const flight = { climb: 1.6, steps: 10, tread: 0.28 } as const;
const [lane, spine, landing] = [1.05, 0.16, 1.2];

export const escapeStairConfig = {
    flight,
    /** How wide each flight is, how thick the wall between them, and how deep the landings at either end. */
    lane,
    spine,
    landing,
    /** Half its inner width and length. */
    half: [lane + spine / 2, landing + (flight.steps * flight.tread) / 2] as Vec2,
    /** How high its upper door stands over its lower, and its ceiling over that. */
    rise: flight.climb * 4,
    headroom: 2.5,
    /** How thick its walls are, and its doorways: half the width of them, how high they are, and how far to the side of its middle. */
    wall: 0.14,
    doorway: { half: 0.5, high: 2.06, aside: (lane + spine) / 2 },
} as const;

/**
 * How whoever climbs it comes from one of its ends to the other, by how high over its foot they are. Each door draws itself shut
 * once they are `shuts` metres from it, and with that done they are moved on the flights either side of the middle landing, from
 * which neither door is seen: going up past `up`, going down past `down`, and at the latest `latest` metres short of the far door.
 */
export const escapeStairCrossing = {
    shuts: 0.5,
    up: 3.4,
    down: 3,
    latest: 1.3,
    /** The lamps fail for this long as it happens, in seconds. */
    dark: 0.9,
} as const;

/**
 * Where the dream frays there is a flight too many: how strange a place has to be for the climb to go round again, the odds that it
 * does there, and how often it does at the most. Nobody is sent round who is looking up, or back.
 */
export const escapeStairRounds = { from: 0.5, odds: 0.6, most: 2 } as const;

/** The open country the stair comes up in, as the lifts did before it, and the room its hut stands in there. */
export const stairHeads = {
    forest: 'forestStairHead',
    winter: 'winterStairHead',
    cornfield: 'cornStairHead',
    field: 'fieldStairHead',
    backyards: 'railwayStairHead',
} as const satisfies Record<LiftCountry, string> & Partial<Record<ZoneId, string>>;

/** How many times over the climb goes round, by how strange the place is and two draws from 0 to 1. */
export const roundsAt = (strangeness: number, [does, often]: Vec2): number => {
    const { from, odds, most } = escapeStairRounds;
    return strangeness > from && does < odds ? 1 + Math.floor(often * most * 0.999) : 0;
};
