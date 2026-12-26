import { lerp } from '../shared/math';
import type { ChunkInfo } from '../types/chunk';
import type { Mood } from '../types/moods';
import type { ZoneId } from '../types/world';
import { moodOf, wingRandom } from './moods';
import { homeZones } from './zones/home';

/**
 * How much a wing holds, from its bare rooms up. A bare wing keeps to its architecture, a spare one has a
 * thing here and there, and somebody has been living in the last.
 */
export type Fullness = 'bare' | 'spare' | 'livedIn';

type FullnessTraits = {
    /** How much likelier than its zone's odds a room is dressed, or has an animal in it. */
    dressing: number;
    /** How much is left on the furniture's tops, against the usual. */
    leftBehind: number;
    /** How many kinds of thing the wing leaves about: the same few, room after room. */
    kinds: number;
    /** How much likelier something strange is to slip in, and whether a second one may follow it. */
    oddities: number;
    seconds: boolean;
};

export const fullnessConfig = {
    traits: {
        bare: { dressing: 0, leftBehind: 0, kinds: 0, oddities: 0.55, seconds: false },
        spare: { dressing: 0.6, leftBehind: 0.5, kinds: 2, oddities: 0.85, seconds: false },
        livedIn: { dressing: 1.3, leftBehind: 1.2, kinds: 6, oddities: 1.1, seconds: true },
    } satisfies Record<Fullness, FullnessTraits>,
    /** The odds of each in a wing of each mood: solitude is bare, and curiosity and grief keep things. */
    moods: {
        serene: { bare: 4, spare: 4, livedIn: 1 },
        dreamy: { bare: 3, spare: 4, livedIn: 1.5 },
        curious: { bare: 1.5, spare: 3, livedIn: 4 },
        hopeful: { bare: 3, spare: 4, livedIn: 2 },
        solitary: { bare: 6, spare: 3, livedIn: 0.4 },
        lonely: { bare: 5, spare: 3, livedIn: 0.8 },
        melancholy: { bare: 2, spare: 3.5, livedIn: 3 },
        eerie: { bare: 5, spare: 3, livedIn: 0.8 },
        creepy: { bare: 3, spare: 3, livedIn: 2 },
        menacing: { bare: 4, spare: 3, livedIn: 1.2 },
    } satisfies Record<Mood, Record<Fullness, number>>,
    /** How much fuller than most a place is by its nature: a shop is stocked, a plain is not. */
    zones: {
        furnitureStore: 6,
        service: 2,
        hotel: 1.6,
        flats: 0.5,
        houses: 0.4,
        school: 1.4,
        arcade: 1.4,
        parking: 0.6,
        brutalist: 0.6,
        poolrooms: 0.45,
        field: 0.5,
        meadow: 0.5,
        winter: 0.5,
        canyon: 0.5,
        desert: 0.4,
    } satisfies Partial<Record<ZoneId, number>> as Partial<Record<ZoneId, number>>,
    /** How far strangeness evens out what a wing leaves about, so its rarest things turn up as often as its plainest. */
    evening: 0.85,
} as const;

/**
 * How full the wing a room stands in is. The whole wing draws once, so rooms of one mood agree, and a room that
 * brings a mood of its own is at most a step fuller or barer than its neighbours.
 */
export const fullnessOf = (info: ChunkInfo): Fullness => {
    const { record } = info;
    if (record.zone in homeZones) return 'livedIn';

    const odds = fullnessConfig.moods[moodOf(record)];
    const fuller = fullnessConfig.zones[record.zone] ?? 1;
    return wingRandom(info, 'fullness').weighted({
        bare: odds.bare / fuller,
        spare: odds.spare,
        livedIn: odds.livedIn * fuller,
    });
};

/** What a room's {@link fullnessOf} does to it. */
export const fullnessTraitsOf = (info: ChunkInfo): FullnessTraits => fullnessConfig.traits[fullnessOf(info)];

/** `odds` evened out by `strangeness`, so that what is rare in a plain place turns up where the dream frays. */
export const evenedOdds = <K extends string>(
    odds: Partial<Record<K, number>>,
    strangeness: number,
): Partial<Record<K, number>> => {
    const power = lerp(1, 1 - fullnessConfig.evening, strangeness);
    return Object.fromEntries(
        Object.entries<number | undefined>(odds).map(([key, weight = 0]) => [key, weight > 0 ? weight ** power : 0]),
    ) as Partial<Record<K, number>>;
};
