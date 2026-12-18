import { hashUnit } from '../shared/random';
import type { ZoneId } from '../types/world';
import { type EdgeOdds, regionConfig } from './worldConfig';
import { zones } from './zones';

/**
 * How two zones belong together. `kin` share a family of themes (the baths, the grand interiors) or one
 * of them is the back-of-house that serves every building. `foreign` zones have nothing in common: an
 * office and a sauna, a hotel and a car park.
 */
export type Kinship = 'same' | 'kin' | 'foreign';

/**
 * How unrelated places meet. Real buildings do not open an office straight onto a bath hall. Between them
 * runs a band of service corridors (locker rooms, showers, back passages), and the way through is a door
 * you have to open. Where the world frays, in its strangest wings, all that falls away: the office door
 * opens onto the desert, and the hotel corridor gives straight onto a pool.
 */
export const transitionConfig = {
    /** The back-of-house: kin to every zone, and the band laid between unrelated indoor zones. */
    connective: ['service'] as readonly ZoneId[],
    buffer: 'service' as ZoneId,
    /** At or above this strangeness, unrelated places meet with nothing between them. */
    surrealFrom: 0.72,
    /** Openings across a border between unrelated zones, by how enclosed they are, where reality holds. */
    foreignEdges: {
        indoor: { door: 0.72, wall: 0.28 },
        mixed: { door: 0.7, wall: 0.3 },
        outdoor: { wide: 0.4, open: 0.3, door: 0.1, wall: 0.2 },
    },
    /** The same, where the world frays: the gap is wide, and nothing says where one place ends. */
    surrealEdges: {
        indoor: { wide: 0.4, open: 0.25, door: 0.3, wall: 0.05 },
        mixed: { wide: 0.5, door: 0.45, wall: 0.05 },
        outdoor: { open: 0.7, wide: 0.3 },
    },
} as const satisfies {
    foreignEdges: Record<string, EdgeOdds>;
    surrealEdges: Record<string, EdgeOdds>;
    [key: string]: unknown;
};

export type Enclosures = 'indoor' | 'mixed' | 'outdoor';

/** Whether both zones are indoors, both open to the sky, or one of each. */
export const enclosuresOf = (a: ZoneId, b: ZoneId): Enclosures => {
    const outdoors = [a, b].filter((zone) => zones[zone].enclosure === 'outdoor').length;
    return outdoors === 0 ? 'indoor' : outdoors === 2 ? 'outdoor' : 'mixed';
};

/** Every zone named by a family, among its districts or its pockets. */
const families = Object.values(regionConfig.families).map(
    (family) => new Set<string>([...Object.keys(family.zones), ...Object.keys(family.pockets)]),
);

export const kinship = (a: ZoneId, b: ZoneId): Kinship => {
    if (a === b) return 'same';
    if (transitionConfig.connective.includes(a) || transitionConfig.connective.includes(b)) return 'kin';
    return families.some((family) => family.has(a) && family.has(b)) ? 'kin' : 'foreign';
};

/**
 * Which of two unrelated indoor zones gives way to the buffer where they meet: the one ranked lower in this
 * world. Only one side does, so the band between them is one chunk deep.
 */
export const yieldsTo = (seed: number, zone: ZoneId, other: ZoneId): boolean =>
    hashUnit(seed, 'yield', zone) < hashUnit(seed, 'yield', other);
