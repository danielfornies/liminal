import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { ZoneId } from '../types/world';
import { dreamerConfig, favour, type Leaning } from './dreamer';
import { type DreamtStretch, familyThemes, type JourneyEdition, journeyEditionOf } from './journey';
import { moodConfig } from './moods';
import type { FamilyId } from './worldConfig';

/** How well a zone's moods suit where the dream leans: the share of its wings likely to take a mood it leans to, weighed by how far. */
const zoneFit = (zone: ZoneId, leaning: Leaning): number => {
    const odds = typedEntries(moodConfig.zones[zone]);
    const total = odds.reduce((sum, [, weight = 0]) => sum + weight, 0);
    const most = Math.max(0, ...Object.values(leaning.moods).map((weight) => weight ?? 0));
    if (!total || !most) return 0;

    return odds.reduce((sum, [mood, weight = 0]) => sum + (weight * (leaning.moods[mood] ?? 0)) / most, 0) / total;
};

/** How well a family's places suit where the dream leans: its themes' fits, by their odds. */
const familyFit = (family: FamilyId, edition: JourneyEdition, leaning: Leaning): number => {
    const themes = typedEntries(familyThemes(family, edition).zones);
    const total = themes.reduce((sum, [, weight = 0]) => sum + weight, 0);
    return themes.reduce((sum, [zone, weight = 0]) => sum + weight * zoneFit(zone, leaning), 0) / (total || 1);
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

    const edition = journeyEditionOf(seed);
    const families = typedEntries(odds).filter(([, weight = 0]) => weight > 0);
    const leaned = favour(
        families.map(([id]): [FamilyId, number] => [id, familyFit(id, edition, leaning)]),
        leaning,
    );
    const weights: Partial<Record<FamilyId, number>> = {};
    for (const [id, weight = 0] of families) weights[id] = weight * (leaned[id] ?? 1);
    const family = families.length ? new SeededRandom(hash(seed, 'dreamt family', index)).weighted(weights) : ruled;
    const themes = favour(
        typedEntries(familyThemes(family, edition).zones).map(([zone]): [ZoneId, number] => [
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
