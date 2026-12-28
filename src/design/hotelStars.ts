import { clamp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import type { Mood } from '../types/moods';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { proceduralZone } from '../world/zoneMap';
import type { ArchetypeId } from './archetypes';
import { worldKey } from './journey';
import { moodConfig, wingCellOf } from './moods';

/**
 * How good a hotel is. Every wing of it has from one star to five, and what it is done out in, how its lamps burn, what
 * its doors are and how it feels all follow from them. The stars rise and fall slowly from wing to wing, and take after
 * what lies round the hotel: it goes to seed towards the sewers, the alleys and the caves, and comes up in the world
 * towards a palace, a bath house or anywhere the light is good.
 */

export const hotelStars = [1, 2, 3, 4, 5] as const;
export type HotelStars = (typeof hotelStars)[number];

export const hotelStarConfig = {
    /** The finishes of the hotel (`zones/grand.ts`) at each number of stars: 0 for its own materials, else one more than their index. */
    finishes: { 1: [6, 7, 11, 12], 2: [8], 3: [1, 3], 4: [0, 2, 4], 5: [5, 9, 10] },
    /** The least a wing's standing, from -1 to 1, may be for each number of stars after the first. */
    from: { 2: -0.36, 3: -0.13, 4: 0.13, 5: 0.36 },
    /** Over how many chunks a hotel goes from good to bad and back by itself, and how much of its standing that makes. */
    swell: { chunks: 9, share: 0.62 },
    /** How much of a wing's standing is what lies round it, looked for at these distances from its heart, in chunks. */
    around: { share: 1.5, distances: [3, 5, 8] },
    /** How much likelier each mood is in a wing, by its stars, beside the hotel's own odds. */
    moods: {
        1: { creepy: 5, eerie: 2.5, menacing: 1, melancholy: 0.6, lonely: 0.7, curious: 0.3, serene: 0, hopeful: 0 },
        2: { creepy: 2, eerie: 1.6, lonely: 1.3, melancholy: 1.3, serene: 0.2, hopeful: 0.2 },
        3: {},
        4: { creepy: 0.4, eerie: 0.7, serene: 2.5, hopeful: 2 },
        5: { creepy: 0, eerie: 0.25, lonely: 0.7, melancholy: 0.6, curious: 2, serene: 6, hopeful: 5 },
    },
    /** How much likelier each room is in a wing, by its stars, where that is not as often as anywhere in the hotel. */
    rooms: {
        1: {
            penthouse: 0,
            grandSuite: 0,
            conservatory: 0.2,
            diningRoom: 0.2,
            barLounge: 0.4,
            cloakroomHall: 0.2,
            receptionEchoes: 0.4,
            wellOfDoors: 0.3,
            linenStore: 1.6,
            trunkPassages: 1.6,
            hotelCorridor: 1.5,
        },
        2: { penthouse: 0, grandSuite: 0.2, conservatory: 0.5, cloakroomHall: 0.5 },
        3: {},
        4: { grandSuite: 1.4, grandReception: 1.4, dormitory: 0.4 },
        5: {
            penthouse: 2.5,
            grandSuite: 2,
            grandReception: 2.5,
            conservatory: 1.8,
            staffQuarters: 0.3,
            dormitory: 0,
            trunkPassages: 0.2,
            apartmentFloor: 0.5,
        },
    },
} as const satisfies {
    rooms: Record<HotelStars, Partial<Record<ArchetypeId, number>>>;
    finishes: Record<HotelStars, readonly number[]>;
    from: Record<Exclude<HotelStars, 1>, number>;
    swell: { chunks: number; share: number };
    around: { share: number; distances: readonly number[] };
    moods: Record<HotelStars, Partial<Record<Mood, number>>>;
};

/** The stars of a hotel done out in `finish`, as a chunk's record keeps it. */
export const starsOfFinish = (finish = 0): HotelStars =>
    hotelStars.find((stars) => (hotelStarConfig.finishes[stars] as readonly number[]).includes(finish)) ?? 3;

/** The moods that pull a hotel beside them up, and those that drag it down. */
const pulls: Partial<Record<Mood, number>> = {
    serene: 1,
    hopeful: 1,
    dreamy: 0.6,
    melancholy: -0.3,
    eerie: -1,
    creepy: -1.6,
    menacing: -1.6,
};

/** How a place pulls at the hotel beside it, from -1 (down) to 1 (up), by the moods it is found in. */
export const pullOf = (zone: ZoneId): number => {
    const odds: Partial<Record<Mood, number>> = moodConfig.zones[zone];
    let [pull, total] = [0, 0];
    for (const [mood, weight = 0] of typedEntries(odds)) {
        pull += weight * (pulls[mood] ?? 0);
        total += weight;
    }
    return total > 0 ? clamp(pull / total, -1, 1) : 0;
};

const directions = Array.from({ length: 8 }, (_, index) => (index / 8) * Math.PI * 2);

/** What lies round a point, in chunks, as far as it is no hotel: how it pulls on one there, the nearest the hardest. */
const pullAround = (seed: number, { x, z }: ChunkCoordinates): number => {
    let [pull, total] = [0, 0];
    for (const distance of hotelStarConfig.around.distances)
        for (const angle of directions) {
            const zone = proceduralZone(seed, {
                x: Math.floor(x + Math.cos(angle) * distance),
                z: Math.floor(z + Math.sin(angle) * distance),
            });
            total += 1 / distance;
            if (zone !== 'hotel') pull += pullOf(zone) / distance;
        }
    return pull / total;
};

/** Stars already counted, by world and wing; the rules are pure, so they never go stale. */
const counted = new Map<string, HotelStars>();

/** The stars of the wing of a hotel a chunk lies in. */
export const wingStars = (seed: number, coordinates: ChunkCoordinates): HotelStars => {
    const { cell, point } = wingCellOf(seed, coordinates);
    const key = `${worldKey(seed)},${cell.x},${cell.z}`;
    const known = counted.get(key);
    if (known) return known;

    const { swell, around, from } = hotelStarConfig;
    const swelling = valueNoise(point.x / swell.chunks, point.z / swell.chunks, hash(seed, 'hotel stars'));
    const standing = swelling * swell.share + pullAround(seed, point) * around.share;
    const stars = hotelStars.findLast((each) => each === 1 || standing >= from[each]) ?? 1;
    if (counted.size > 50_000) counted.clear();
    counted.set(key, stars);
    return stars;
};

/** The finish a wing of a hotel of so many `stars` is done out in. */
export const hotelFinishOf = (seed: number, coordinates: ChunkCoordinates, stars = wingStars(seed, coordinates)) => {
    const { cell } = wingCellOf(seed, coordinates);
    return new SeededRandom(hash(seed, 'finish', 'hotel', cell.x, cell.z)).pick(
        hotelStarConfig.finishes[stars] as readonly number[],
    );
};

/** `odds` of each mood, leaned as the stars of the wing of a hotel a chunk lies in lean them. */
export const starredMoods = (
    seed: number,
    coordinates: ChunkCoordinates,
    odds: Partial<Record<Mood, number>>,
): Partial<Record<Mood, number>> => {
    const leans: Partial<Record<Mood, number>> = hotelStarConfig.moods[wingStars(seed, coordinates)];
    return Object.fromEntries(typedEntries(odds).map(([mood, weight = 0]) => [mood, weight * (leans[mood] ?? 1)]));
};

/** `odds` of each room of the hotel, leaned as the stars of the wing a chunk lies in lean them. */
export const starredRooms = (
    seed: number,
    coordinates: ChunkCoordinates,
    odds: Partial<Record<ArchetypeId, number>>,
): Partial<Record<ArchetypeId, number>> => {
    const leans: Partial<Record<ArchetypeId, number>> = hotelStarConfig.rooms[wingStars(seed, coordinates)];
    return Object.fromEntries(typedEntries(odds).map(([id, weight = 0]) => [id, weight * (leans[id] ?? 1)]));
};

/** How a wing numbers its doors (`construction/elements/doorNumbers.ts`): as a hotel would, or as one in a dream. */
export type NumberManner = 'orderly' | 'skipping' | 'falling' | 'stuck' | 'runaway';

/** The manner the wing a chunk lies in numbers its doors in: orderly where the world is plausible, and less so as it frays, soonest in the worst wings. */
export const numberMannerOf = (
    seed: number,
    coordinates: ChunkCoordinates,
    fraying: number,
    stars: HotelStars,
): NumberManner => {
    const { cell } = wingCellOf(seed, coordinates);
    const oddness = fraying * (1.3 - stars * 0.14);
    if (hashUnit(seed, 'door numbers', cell.x, cell.z) >= 0.06 + oddness) return 'orderly';

    return new SeededRandom(hash(seed, 'door numbers', 'manner', cell.x, cell.z)).weighted({
        skipping: 3,
        falling: 2,
        stuck: 1.2 * oddness + 0.3,
        runaway: 1.6 * oddness + 0.2,
    });
};
