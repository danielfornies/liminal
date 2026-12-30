import type { SeededRandom } from '../shared/random';
import type { ZoneId } from '../types/world';
import { stepPlaces } from './dreamSteps';
import { type Drownable, takesTheSea } from './drowned';
import type { DreamStep } from './presets';

/**
 * The dream someone the great wave has taken begins again in (`waveFall.ts`): not the one it broke over, but a short walk through
 * a few of its places, all of them under water, out to the same front door.
 *
 * - `places` is how many of theirs it goes through, and `others` what makes up the number where they saw too few that would hold
 *   the sea.
 * - `last` is what it ends in: places that were always as good as drowned.
 */
export const sunkenConfig = {
    places: 3,
    others: ['hotel', 'metro', 'flats', 'service'],
    last: ['swamp', 'sewer', 'catacombs'],
    /** How far nature has turned in all of it, from 0 to 1 (`overgrowth.ts`). */
    overgrowth: 0.45,
} as const satisfies { others: readonly ZoneId[]; last: readonly ZoneId[]; [key: string]: unknown };

/** The steps of it, for someone who `walked` through these rooms: the places they saw most of, in any order. */
export const sunkenSteps = (walked: Iterable<Drownable>, random: SeededRandom): DreamStep[] => {
    const { places, others, last } = sunkenConfig;
    const seen = new Map<ZoneId, number>();
    for (const room of walked) if (takesTheSea(room)) seen.set(room.zone, (seen.get(room.zone) ?? 0) + 1);
    const ending = random.pick(last);
    const theirs = [...seen]
        .filter(([zone]) => zone !== ending && stepPlaces.includes(zone))
        .sort(([, a], [, b]) => b - a)
        .map(([zone]) => zone);
    const rest = others.filter((zone) => !theirs.includes(zone));
    return [...random.shuffle([...theirs, ...rest].slice(0, places)), ending].map((zone) => ({ zone }));
};
