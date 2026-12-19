import { typedKeys } from '../shared/objects';
import { type ZoneId, zoneIds } from '../types/world';
import { archetypes } from './archetypes';
import type { DreamStep } from './presets';
import { regionConfig } from './worldConfig';

/** The zones a custom dream may walk through: every zone some family lays as districts, so none of home. */
const stepZones: readonly ZoneId[] = zoneIds.filter((zone) =>
    Object.values(regionConfig.families).some((family) => zone in family.zones),
);

/** Every step a word may name, by the word in lower case: each zone, then every room of theirs but the exit. */
const stepsByWord = new Map<string, DreamStep>([
    ...stepZones.map((zone): [string, DreamStep] => [zone.toLowerCase(), { zone }]),
    ...typedKeys(archetypes)
        .filter((id) => id !== 'exitDoor' && stepZones.includes(archetypes[id].zone))
        .map((id): [string, DreamStep] => [id.toLowerCase(), { zone: archetypes[id].zone, archetype: id }]),
]);

/** Every word a step may be written as, zones first. */
export const stepWords: readonly string[] = [...stepsByWord.values()].map(({ zone, archetype }) => archetype ?? zone);

/** The step a word names, in any case: a zone, or an archetype in its own zone. */
export const parseStep = (word: string): DreamStep | undefined => stepsByWord.get(word.trim().toLowerCase());

/** What may stand between the words of a line of steps: commas, spaces or arrows. */
export const stepSeparator = /[\s,>→]+/;

/** The steps a line of words names, and the words that name none. */
export const parseSteps = (text: string): { steps: DreamStep[]; unknown: string[] } => {
    const words = text.split(stepSeparator).filter(Boolean);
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
