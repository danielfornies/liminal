import { typedKeys } from '../shared/objects';
import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { curatedWorld } from './curated';
import type { FamilyId } from './worldConfig';

/**
 * What kind of dream a world is, chosen when it is made: which families of themes its journey may hold and
 * how strongly each is drawn, and which comes first. Every world still wakes in the bedroom; where the
 * dream starts in the baths its door opens into the spa, and otherwise straight into the dream's own first
 * places. A world keeps its preset in its save, and the same seed under another preset is another world.
 */
export type WorldPreset = {
    /** Shown on the title screen. */
    name: string;
    /** The family first along the band, right outside the bedroom door: the spa round it only where this is the baths. */
    start: FamilyId;
    /**
     * The families the journey may hold, each with a multiplier on its own weight. A family left out never
     * comes up, but its zones may still appear as another family's pockets.
     */
    families: Partial<Record<FamilyId, number>>;
    /**
     * Multipliers on the odds of single themes among a family's districts, such as fewer dry canyons in a
     * dream of water. Never zero every district theme of a family the preset holds.
     */
    themes?: Partial<Record<ZoneId, number>>;
    /** Odds that a small cell holds a pocket of a related theme, in place of `regionConfig.pockets.chance`. */
    pockets?: number;
    /** Lets any family follow any other, rather than only a relative: the walk lurches from one to the next. */
    strangers?: true;
    /** Half the stretch over which one family gives way to the next, in place of the journey edition's `blend`. */
    blend?: number;
    /** Whether the walk sets off down the streets the player knows, and comes home by them (`homeStreetsAt` in `journey.ts`). */
    homeStreets?: true;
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
    overgrown: 1,
    fairground: 1,
    gardens: 1,
    nightFair: 1,
    depths: 1,
    sacred: 1,
    heaven: 1,
    underworld: 1,
    nightlife: 1,
    learning: 1,
    art: 1,
    frozen: 1,
    industry: 1,
    mire: 1,
};

export const worldPresets = {
    /** Out of the front door and down the streets of home, then anything at all, one relative after another, and home by the same streets. */
    drift: {
        name: 'Drift',
        homeStreets: true,
        start: 'baths',
        families: everyFamily,
    },
    /** The north, where it never thaws: dead woods, frozen rivers and cabins in the snow, and the caves and forests round it. */
    longWinter: {
        name: 'Long Winter',
        start: 'frozen',
        families: { frozen: 1.6, depths: 0.8, land: 0.5, mire: 0.5 },
        themes: { desert: 0 },
    },
    /** The Swamps of Sadness and whatever is as dark beside them: old woods, caves, graves, the edge of the snow, the burning yards. */
    heavyGround: {
        name: 'Heavy Ground',
        start: 'mire',
        families: { mire: 2.4, depths: 0.6, frozen: 0.6, sacred: 0.4, industry: 0.4 },
        themes: { desert: 0, skyway: 0 },
    },
    /** Machines that were never told to stop: the works and their burning yards, the megastructure, the sewers and hell under them. */
    ironLung: {
        name: 'Iron Lung',
        start: 'industry',
        families: { industry: 2.2, megastructure: 0.7, raw: 0.4, underworld: 0.4 },
    },
    /** Raw concrete and the rain: brutalist halls and car parks, the megastructure, the endless blocks and the sewers. */
    greyHours: {
        name: 'Grey Hours',
        start: 'raw',
        families: { raw: 1, megastructure: 1.5, sprawl: 1.2 },
    },
    /** Out under the sky almost all the way: fields and woods, desert, the canyons, the snows, a park gone to the birches, a fair at dusk. */
    farWeather: {
        name: 'Far Weather',
        start: 'land',
        families: { land: 1, depths: 1, frozen: 1, overgrown: 1, gardens: 0.6, fairground: 1, mire: 1 },
    },
    /**
     * The fairs from day into night: a park the birches took back, a fair left at dusk, then one still running
     * in the dark, out under the sky and indoors under a roof lost overhead, and on into the blocks in the rain.
     */
    closingTime: {
        name: 'Closing Time',
        start: 'overgrown',
        families: { overgrown: 1, land: 0.5, fairground: 1.4, nightFair: 1.4, sprawl: 0.6, megastructure: 0.6 },
    },
    /** Botanical gardens where the sun never quite sets: glasshouses, Japanese gardens, and the woods and hills round them. */
    goldenHour: {
        name: 'Golden Hour',
        start: 'gardens',
        families: { gardens: 2, land: 0.4, heaven: 0.4 },
        themes: { desert: 0 },
    },
    /** Hotels, palaces and amber halls, then down into the baths: plush, gilt and very quiet. */
    gildedSleep: {
        name: 'Gilded Sleep',
        start: 'grand',
        families: { grand: 1, baths: 1 },
    },
    /** The convent on the cliff: its terraces over the sea, the hotel and the baths kept in it now, and the church and graves it was built for. */
    vespers: {
        name: 'Vespers',
        start: 'grand',
        families: { grand: 1.4, baths: 1, sacred: 1 },
        themes: { cliffTerraces: 2.6, arcade: 0, amberHalls: 0.4, nightPools: 0.5, sauna: 0.5, poolrooms: 0.4 },
    },
    /** The city after the last train: streets and alleys, then the megablocks in the rain and the sewers under them. */
    lastTrain: {
        name: 'Last Train',
        start: 'city',
        families: { city: 1, sprawl: 1 },
    },
    /** Water all the way: the baths and the tiled dream, then the caves and their dark pools, with pools slipped in everywhere. */
    stillWater: {
        name: 'Still Water',
        start: 'baths',
        families: { baths: 1, depths: 1 },
        themes: { canyon: 0.3, desert: 0 },
        pockets: 0.16,
    },
    /** From the graves round a cathedral down through its catacombs into hell, or up into spires of gold, hills in flower and the ways above the clouds. */
    holyGround: {
        name: 'Holy Ground',
        start: 'sacred',
        families: { sacred: 1.4, heaven: 1, underworld: 1, depths: 0.5 },
    },
    /** After hours: clubs that never close, the arcades beside them, and the streets and alleys outside. */
    afterHours: {
        name: 'After Hours',
        start: 'nightlife',
        families: { nightlife: 1.5, city: 1, sprawl: 0.8 },
    },
    /** A school trip: corridors and classrooms and the offices beside them, then the galleries and the palace. */
    schoolTrip: {
        name: 'School Trip',
        start: 'learning',
        families: { learning: 1.4, art: 1.2, work: 0.4, grand: 0.5 },
    },
    /** Anything after anything, each place giving way abruptly, and rooms of other places everywhere. */
    fever: {
        name: 'Fever',
        start: 'baths',
        families: everyFamily,
        pockets: 0.18,
        strangers: true,
        blend: 1.5,
    },
} as const satisfies Record<string, WorldPreset>;

export type PresetId = keyof typeof worldPresets;

export const presetIds = typedKeys(worldPresets);

export const defaultPreset: PresetId = 'drift';

export const isPresetId = (value: unknown): value is PresetId => presetIds.some((id) => id === value);

export const worldPreset = (id: PresetId): WorldPreset => worldPresets[id];

/**
 * A stretch of a custom dream: one zone all the way, or, where it names an archetype, every room that
 * recipe, in its own zone.
 */
export type DreamStep = { zone: ZoneId; archetype?: ArchetypeId };

/** A dream the rules lay: one of the presets, or the places the dreamer named, one after another. */
export type RuledDream = { kind: 'preset'; preset: PresetId } | { kind: 'custom'; steps: DreamStep[] };

/** What kind of dream a world is: one the rules lay, or the curated world, made by hand (`curated.ts`). */
export type Dream = RuledDream | { kind: 'curated' };

export const curatedDream: Dream = { kind: 'curated' };

export const presetDream = (preset: PresetId): RuledDream => ({ kind: 'preset', preset });

export const defaultDream = presetDream(defaultPreset);

/** How a step is written, in a URL, on the title card and in a world's key: its archetype, or its zone. */
export const stepId = ({ zone, archetype }: DreamStep): string => archetype ?? zone;

/**
 * A dream as one word: the preset's id, `custom:` and its steps, or `curated`, so worlds of one seed and
 * another dream never meet.
 */
export const dreamKey = (dream: Dream): string => {
    switch (dream.kind) {
        case 'preset':
            return dream.preset;
        case 'custom':
            return `custom:${dream.steps.map(stepId).join(',')}`;
        case 'curated':
            return 'curated';
    }
};

/** What the title card and the architect's notes call a dream. */
export const dreamName = (dream: Dream): string => {
    switch (dream.kind) {
        case 'preset':
            return worldPreset(dream.preset).name;
        case 'custom':
            return 'Custom';
        case 'curated':
            return curatedWorld.name;
    }
};

/**
 * The dream each world is laid by, by seed, as its layout said when it was opened; any other seed is laid
 * by the default preset. One world is walked at a time, so the seed alone says which.
 */
const dreams = new Map<number, RuledDream>();

export const useDream = (seed: number, dream: RuledDream): void => {
    if (dream.kind === 'preset' && dream.preset === defaultPreset) dreams.delete(seed);
    else dreams.set(seed, dream);
};

export const dreamOf = (seed: number): RuledDream => dreams.get(seed) ?? defaultDream;
