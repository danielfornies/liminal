import { clamp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, valueNoise } from '../shared/random';
import type { Mood } from '../types/moods';
import type { ZoneId } from '../types/world';
import { proceduralZone } from '../world/zoneMap';
import { moodConfig } from './moods';

/**
 * How well a wing of a place has fared: it rises and falls slowly from wing to wing, and takes after what lies round it.
 * The stars of a hotel (`hotelStars.ts`) and what has become of a church (`churchWings.ts`) both follow from it.
 */
export type StandingRule = {
    /** Over how many chunks a place goes from good to bad and back by itself, and how much of its standing that makes. */
    swell: { chunks: number; share: number };
    /** How much of a wing's standing is what lies round it, looked for at these distances from its heart, in chunks. */
    around: { share: number; distances: readonly number[] };
};

/** The moods that pull a place beside them up, and those that drag it down. */
const pulls: Partial<Record<Mood, number>> = {
    serene: 1,
    hopeful: 1,
    dreamy: 0.6,
    melancholy: -0.3,
    eerie: -1,
    creepy: -1.6,
    menacing: -1.6,
};

/** How a place pulls at the one beside it, from -1 (down) to 1 (up), by the moods it is found in. */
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

/** What lies round a point, in chunks, as far as it is not `zone` itself: how it pulls on a wing there, the nearest the hardest. */
const pullAround = (seed: number, { x, z }: { x: number; z: number }, zone: ZoneId, distances: readonly number[]) => {
    let [pull, total] = [0, 0];
    for (const distance of distances)
        for (const angle of directions) {
            const beside = proceduralZone(seed, {
                x: Math.floor(x + Math.cos(angle) * distance),
                z: Math.floor(z + Math.sin(angle) * distance),
            });
            total += 1 / distance;
            if (beside !== zone) pull += pullOf(beside) / distance;
        }
    return pull / total;
};

/** The standing of the wing of `zone` whose heart is at `point`, about -1 to 1. `salt` names the stream its swell is drawn from. */
export const standingAt = (
    seed: number,
    point: { x: number; z: number },
    zone: ZoneId,
    { swell, around }: StandingRule,
    salt: string,
): number =>
    valueNoise(point.x / swell.chunks, point.z / swell.chunks, hash(seed, salt)) * swell.share +
    pullAround(seed, point, zone, around.distances) * around.share;
