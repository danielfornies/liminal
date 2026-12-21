import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { ZoneId } from '../types/world';
import { dreamerConfig, type Leaning } from './dreamer';
import type { DreamtStretch } from './journey';
import { moodConfig } from './moods';
import { type FamilyId, regionConfig } from './worldConfig';

/** How well a zone's moods suit where the dream leans: the share of its wings likely to take a mood it leans to, weighed by how far. */
const zoneFit = (zone: ZoneId, leaning: Leaning): number => {
    const odds = typedEntries(moodConfig.zones[zone]);
    const total = odds.reduce((sum, [, weight = 0]) => sum + weight, 0);
    const most = Math.max(0, ...Object.values(leaning.moods).map((weight) => weight ?? 0));
    if (!total || !most) return 0;

    return odds.reduce((sum, [mood, weight = 0]) => sum + (weight * (leaning.moods[mood] ?? 0)) / most, 0) / total;
};

/** How well a family's places suit where the dream leans: its themes' fits, by their odds. */
const familyFit = (family: FamilyId, leaning: Leaning): number => {
    const themes = typedEntries(regionConfig.families[family].zones);
    const total = themes.reduce((sum, [, weight = 0]) => sum + weight, 0);
    return themes.reduce((sum, [zone, weight = 0]) => sum + weight * zoneFit(zone, leaning), 0) / (total || 1);
};

/**
 * How much likelier each of `fits` makes its own: by how far it lies above or below their mean, the more as
 * the dream leans the harder (see `dreamerConfig.choosing`), and kept between `bounds`.
 */
const favour = <K extends string>(
    fits: [K, number][],
    leaning: Leaning,
    [lowest, highest]: readonly [number, number] = [0, Number.POSITIVE_INFINITY],
): Partial<Record<K, number>> => {
    const mean = fits.reduce((sum, [, fit]) => sum + fit, 0) / (fits.length || 1);
    const power = leaning.strength * dreamerConfig.choosing.sharpness;
    const { least } = dreamerConfig.choosing;
    const favoured: Partial<Record<K, number>> = {};
    for (const [key, fit] of fits) {
        const leaned = mean > 0 ? Math.max(least, fit / mean) ** power : 1;
        favoured[key] = Math.min(highest, Math.max(lowest, leaned));
    }
    return favoured;
};

/**
 * The stretch a dreamer leaning as `leaning` takes at stretch `index` of the world of `seed`: a family among
 * `odds`, the families the rules allow there, each likelier the better its places suit the leaning, and
 * within it the themes that suit it best made likelier, though none so unlikely it is all but never met. A dreamer who leans nowhere takes `ruled`, as the
 * rules laid it.
 */
export const dreamtStretch = (
    seed: number,
    index: number,
    odds: Partial<Record<FamilyId, number>>,
    ruled: FamilyId,
    leaning: Leaning,
): DreamtStretch => {
    if (leaning.strength <= 0 || !Object.values(leaning.moods).some((weight) => (weight ?? 0) > 0))
        return { family: ruled };

    const families = typedEntries(odds).filter(([, weight = 0]) => weight > 0);
    const leaned = favour(
        families.map(([id]): [FamilyId, number] => [id, familyFit(id, leaning)]),
        leaning,
    );
    const weights: Partial<Record<FamilyId, number>> = {};
    for (const [id, weight = 0] of families) weights[id] = weight * (leaned[id] ?? 1);
    const family = families.length ? new SeededRandom(hash(seed, 'dreamt family', index)).weighted(weights) : ruled;
    const themes = favour(
        typedEntries(regionConfig.families[family].zones).map(([zone]): [ZoneId, number] => [
            zone,
            zoneFit(zone, leaning),
        ]),
        leaning,
        dreamerConfig.choosing.themes,
    );
    const rounded = typedEntries(themes).map(([zone, weight = 1]): [ZoneId, number] => [
        zone,
        Math.round(weight * 100) / 100,
    ]);
    return rounded.some(([, weight]) => weight !== 1) ? { family, themes: Object.fromEntries(rounded) } : { family };
};
