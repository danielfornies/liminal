import { typedKeys } from '../shared/objects';
import { type ZoneId, zoneIds } from '../types/world';
import { type ArchetypeId, archetypes } from './archetypes';
import { homeFamily } from './journey';
import { isOnceOnly } from './onceOnly';
import type { DreamStep } from './presets';
import { laneChutes, openSkies } from './skyLanes';
import { skyThresholds } from './skyLines';
import { regionConfig, type ZoneOdds } from './worldConfig';
import { zones } from './zones';

const familyOrder = typedKeys(regionConfig.families);

/** How much a zone's own family is made of it, so the commoner places of a family come first. */
const shareOfFamily = (zone: ZoneId): number => {
    const districts: ZoneOdds = regionConfig.families[homeFamily(zone)].zones;
    return districts[zone] ?? 0;
};

/**
 * The places a custom dream may walk through: every zone some family lays as districts, so none of home.
 * Kin sit together, family by family, the commonest first.
 */
export const stepZones: readonly ZoneId[] = zoneIds
    .filter((zone) => Object.values(regionConfig.families).some((family) => zone in family.zones))
    .sort(
        (a, b) =>
            familyOrder.indexOf(homeFamily(a)) - familyOrder.indexOf(homeFamily(b)) ||
            shareOfFamily(b) - shareOfFamily(a),
    );

/** The places the dreamer chooses from: every zone a step may name, but those that are part of another's place. */
export const stepPlaces: readonly ZoneId[] = stepZones.filter((zone) => !zones[zone].partOf);

const besideLanes: readonly ArchetypeId[] = [openSkies, laneChutes, skyThresholds].flatMap((rooms) =>
    Object.values(rooms),
);

/**
 * The rooms a step in a place may ask for, the commonest first: every archetype of the zone but the exit, the rooms
 * that need the sea outside, or are only laid beside a lane over the clouds, and those a world holds once (`onceOnly.ts`).
 */
export const roomsOf = (zone: ZoneId): ArchetypeId[] =>
    typedKeys(archetypes)
        .filter(
            (id) =>
                archetypes[id].zone === zone &&
                id !== 'exitDoor' &&
                !archetypes[id].seafront &&
                !besideLanes.includes(id) &&
                !isOnceOnly(id),
        )
        .sort((a, b) => archetypes[b].weight - archetypes[a].weight);

/**
 * The rooms a whole place offers, the commonest first: its own zone's, and those of every zone that is part of it, but not
 * the retired ones, which only a dream that already asked for them still names.
 */
export const roomsOfPlace = (place: ZoneId): ArchetypeId[] =>
    stepZones
        .filter((zone) => zone === place || zones[zone].partOf === place)
        .flatMap(roomsOf)
        .filter((id) => !archetypes[id].isRetired)
        .sort((a, b) => archetypes[b].weight - archetypes[a].weight);

/** What the dreamer calls a step: its place, and the room it asks for, if any. */
export const stepLabel = ({ zone, archetype }: DreamStep): { place: string; room?: string } => ({
    place: zones[zone].label,
    ...(archetype ? { room: archetypes[archetype].label } : {}),
});

/** The room a step is pictured by: the one it asks for, or its place's commonest. */
export const pictureOf = ({ zone, archetype }: DreamStep): ArchetypeId => archetype ?? roomsOf(zone)[0];

/** Every step a word may name, by the word in lower case: each place, then each of its rooms. */
const stepsByWord = new Map<string, DreamStep>([
    ...stepZones.map((zone): [string, DreamStep] => [zone.toLowerCase(), { zone }]),
    ...stepZones.flatMap((zone) =>
        roomsOf(zone).map((id): [string, DreamStep] => [id.toLowerCase(), { zone, archetype: id }]),
    ),
]);

/** The step a word names, in any case: a zone, or an archetype in its own zone. */
export const parseStep = (word: string): DreamStep | undefined => stepsByWord.get(word.trim().toLowerCase());

/** The steps a line of words names, split at commas, spaces or arrows, and the words that name none. */
export const parseSteps = (text: string): { steps: DreamStep[]; unknown: string[] } => {
    const words = text.split(/[\s,>→]+/).filter(Boolean);
    const steps = words.flatMap((word) => parseStep(word) ?? []);
    return { steps, unknown: words.filter((word) => !parseStep(word)) };
};

/** A step as read back from a save, or undefined where it names a zone or archetype the game no longer has. */
export const readStep = (value: unknown): DreamStep | undefined => {
    if (typeof value !== 'object' || value === null || !('zone' in value)) return undefined;

    const archetype = 'archetype' in value ? value.archetype : undefined;
    const word = archetype ?? value.zone;
    const step = typeof word === 'string' ? parseStep(word) : undefined;
    return step && step.zone === value.zone && step.archetype === archetype ? step : undefined;
};
