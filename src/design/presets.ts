import { typedKeys } from '../shared/objects';
import type { FamilyId } from './worldConfig';

/**
 * What kind of dream a world is, chosen when it is made: which families of themes its journey may hold and
 * how strongly each is drawn, and which comes first after the spa. Every world still wakes in the bedroom
 * and walks out through the baths; the preset shapes everything after. A world keeps its preset in its
 * save, and the same seed under another preset is another world.
 */
export type WorldPreset = {
    /** Shown on the title screen. */
    name: string;
    /** One line in the dreamer's voice, under the name. */
    blurb: string;
    /** The family first along the band, after the spa round the bedroom. */
    start: FamilyId;
    /**
     * The families the journey may hold, each with a multiplier on its own weight. A family left out never
     * comes up, but its zones may still appear as another family's pockets.
     */
    families: Partial<Record<FamilyId, number>>;
};

const everyFamily: Record<FamilyId, number> = {
    baths: 1,
    work: 1,
    grand: 1,
    raw: 1,
    city: 1,
    sprawl: 1,
    land: 1,
    megastructure: 1,
    retail: 1,
    fairground: 1,
    depths: 1,
};

export const worldPresets = {
    /** The dream as it always was: anything at all, one relative after another. */
    drift: {
        name: 'Drift',
        blurb: 'wherever it wanders',
        start: 'baths',
        families: everyFamily,
    },
    /** Raw concrete and the rain: brutalist halls and car parks, the megastructure, the endless blocks and the sewers. */
    greyHours: {
        name: 'Grey Hours',
        blurb: 'concrete, rain, rooms too big for anyone',
        start: 'raw',
        families: { raw: 1, megastructure: 1.5, sprawl: 1.2 },
    },
    /** Out under the sky almost all the way: fields and woods, desert, the canyons, a fair at dusk. */
    farWeather: {
        name: 'Far Weather',
        blurb: 'open sky, long grass, wind somewhere ahead',
        start: 'land',
        families: { land: 1, depths: 1, fairground: 1 },
    },
} as const satisfies Record<string, WorldPreset>;

export type PresetId = keyof typeof worldPresets;

export const presetIds = typedKeys(worldPresets);

export const defaultPreset: PresetId = 'drift';

export const isPresetId = (value: unknown): value is PresetId => presetIds.some((id) => id === value);

export const worldPreset = (id: PresetId): WorldPreset => worldPresets[id];

/**
 * The preset each world is laid by, by seed, as its layout said when it was opened; any other seed is laid
 * by the default. One world is walked at a time, so the seed alone says which.
 */
const presets = new Map<number, PresetId>();

export const usePreset = (seed: number, preset: PresetId): void => {
    if (preset === defaultPreset) presets.delete(seed);
    else presets.set(seed, preset);
};

export const presetOf = (seed: number): PresetId => presets.get(seed) ?? defaultPreset;
