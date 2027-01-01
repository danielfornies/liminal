import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { isBesideCrossing } from './estateRailway';
import { estatePlaceAt, liesOnEstate } from './hillEstate';

/**
 * The lift out of the metro, kept for the worlds that have one: every new way out is a stair (`escapeStair.ts`). A car behind an
 * iron door off the side of a line, and the same car in a brick hut far away, out in the open. Lengths are in metres, in the car's own frame: its floor at 0, its middle at the
 * origin, its one door along +z.
 */
export const deepLiftConfig = {
    /** Half its inner width and depth, and how high it is inside. */
    half: [1.05, 1.25] as Vec2,
    height: 2.36,
    /** How thick its walls are, and its doorway: half the width of it, and how high it is. */
    wall: 0.14,
    doorway: { half: 0.5, high: 2.06 },
} as const;

/** How long each part of the way in a lift takes, in seconds. */
export const deepLiftTiming = {
    /** Someone stands this long inside before the door shuts on them. */
    enters: 0.8,
    /** Between the door going home and the car starting. */
    bolts: 0.8,
    /** It goes on for this long, a floor passing this often. */
    rides: 6.5,
    passes: 1.15,
    /** From its coming to a stand to its door letting go. */
    release: 0.9,
} as const;

/** The open country a lift or a stair comes up in, and the room a lift's hut stands in there; in the gardens, only beside the railway. */
export const liftHeads = {
    forest: 'forestLiftHead',
    winter: 'winterLiftHead',
    cornfield: 'cornLiftHead',
    field: 'fieldLiftHead',
    backyards: 'railwayLiftHead',
} as const satisfies Partial<Record<ZoneId, string>>;

export type LiftCountry = keyof typeof liftHeads;

export const hasLiftHeads = (zone: ZoneId): zone is LiftCountry => zone in liftHeads;

/** Whether a lift or a stair may come up in a chunk of `zone`: anywhere in the wild, but in the gardens where the walk comes by the railway. */
export const mayHoldLift = (seed: number, chunk: ChunkCoordinates, zone: ZoneId): boolean =>
    hasLiftHeads(zone) &&
    (zone !== 'backyards' ||
        (liesOnEstate(seed, chunk) && estatePlaceAt(seed, chunk) === 'railway' && isBesideCrossing(seed, chunk)));
