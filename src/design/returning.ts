import type { ChunkContext } from '../construction/ChunkContext';
import { animalSpecies } from '../construction/props/animals';
import { addSmallThing, smallThingReach, smallThings } from '../construction/props/smallThings';
import { typedKeys } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Dreamer, Motif, Tone } from '../types/dreamer';
import type { ChunkCoordinates } from '../types/world';
import { claimFreeSpot } from './archetypes/recipes';
import { paintingTones } from './artworks';
import { furnishingIds, furnishingRow, furnishingTones } from './furnishings';
import { thingTones } from './leftBehind';
import { easelRow, giantAnimal, letIn, markSight, marksSoFar, oddityIds, oddityTones } from './oddities';

/**
 * What the dreamer stares at comes back. The thing held in view longest lately, once held `least` seconds,
 * may stand again in a room not yet built, a little wrong, with odds that grow to `odds` as it is held
 * `full` seconds. The dream keeps count of the `kept` things held longest.
 */
export const returningConfig = {
    least: 12,
    full: 45,
    odds: 0.12,
    kept: 6,
    /** The floor a thing come back keeps clear round it and from the walls, in metres: less than an oddity. */
    room: { clearance: 0.4, margin: 0.3, attempts: 80 },
    /** The least share of its full size a small thing comes back at, where the free floor is tight. */
    leastGrown: 0.6,
} as const;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Whether `value`, read from a save, is a motif this build knows. */
export const isMotif = (value: unknown): value is Motif => {
    if (!isRecord(value)) return false;

    const among = (known: readonly string[], key: string) => known.some((id) => id === value[key]);
    switch (value.kind) {
        case 'oddity':
            return among(oddityIds, 'id');
        case 'painting':
            return among(typedKeys(paintingTones), 'subject');
        case 'furnishing':
            return among(furnishingIds, 'id');
        case 'animal':
            return among(animalSpecies, 'species');
        case 'thing':
            return among(smallThings, 'id');
        default:
            return false;
    }
};

/** Whether two motifs are the same thing. */
export const sameMotif = (a: Motif, b: Motif): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Counts `deltaSeconds` more of the dreamer holding `motif` in view, `stretch` seconds of it without a break so far,
 * keeping only the things held longest. A thing not kept yet comes in with the whole stretch, since a moment alone is
 * too short to be kept (`dreamerConfig.forgotten`).
 */
export const stare = (dreamer: Dreamer, motif: Motif, deltaSeconds: number, stretch = deltaSeconds): void => {
    const held = dreamer.stared.find((stare) => sameMotif(stare.motif, motif));
    if (held) held.seconds += deltaSeconds;
    else dreamer.stared.push({ motif, seconds: stretch });
    dreamer.stared.sort((a, b) => b.seconds - a.seconds);
    dreamer.stared.length = Math.min(dreamer.stared.length, returningConfig.kept);
};

/** The thing that may come back into the room at `coordinates`, planned now: none, mostly. */
export const returnsAt = (seed: number, { x, z }: ChunkCoordinates, dreamer: Dreamer): Motif | undefined => {
    const [longest] = dreamer.stared;
    if (!longest || longest.seconds < returningConfig.least) return undefined;

    const odds = returningConfig.odds * Math.min(1, longest.seconds / returningConfig.full);
    return hashUnit(seed, x, z, 'returns') < odds ? longest.motif : undefined;
};

/** What a motif stirs as it comes back. */
const toneOf = (motif: Motif): Tone => {
    const furnishings: Partial<Record<string, Tone>> = furnishingTones;
    const things: Partial<Record<string, Tone>> = thingTones;
    switch (motif.kind) {
        case 'oddity':
            return oddityTones[motif.id];
        case 'painting':
            return paintingTones[motif.subject];
        case 'furnishing':
            return furnishings[motif.id] ?? 'wondrous';
        case 'animal':
            return 'wondrous';
        case 'thing':
            return things[motif.id] ?? 'wondrous';
    }
};

/** A small thing left behind, grown as big as a person or as near it as the free floor allows, standing on the floor. */
const grownThing = (context: ChunkContext, random: SeededRandom, thing: Extract<Motif, { kind: 'thing' }>['id']) => {
    const largest = Math.min(14, 1.2 / smallThingReach[thing]);
    for (let scale = largest; scale >= largest * returningConfig.leastGrown; scale *= 0.8) {
        const reach = smallThingReach[thing] * scale;
        const position = claimFreeSpot(context, random, [reach, reach], returningConfig.room);
        if (!position) continue;

        context.withFrame({ position, turns: 0, pose: { scale, yaw: random.range(-Math.PI, Math.PI) } }, () =>
            addSmallThing(context, { position: [0, 0], turns: 0 }, thing, random),
        );
        return true;
    }
    return false;
};

/** Sets `motif` in the room again, a little wrong. Returns whether it found room. */
const placeAgain = (context: ChunkContext, random: SeededRandom, motif: Motif): boolean => {
    const { room } = returningConfig;
    switch (motif.kind) {
        case 'oddity':
            return letIn(context, random, motif.id);
        case 'painting':
            return easelRow(context, random, motif.subject, room);
        case 'furnishing':
            return furnishingRow(context, random, motif.id, random.integer(3, 5), room);
        case 'animal':
            return giantAnimal(context, random, [motif.species], { least: 1, room, shrinking: true });
        case 'thing':
            return grownThing(context, random, motif.id);
    }
};

/**
 * Brings back into a finished room what its record says the dreamer stared at (`returns`): an oddity slips
 * in again, a painting stands on easels in a row, a piece of furniture over and over, an animal far bigger
 * than it should be, as far as the room lets it grow, a small thing left behind as big as a person. Marked as worth a look, as what it is, so
 * holding it in view again keeps it coming back. Draws from its own stream.
 */
export const bringBack = (context: ChunkContext): boolean => {
    const { record, worldSeed, coordinates } = context.info;
    if (!record.returns) return false;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'returning'));
    const before = marksSoFar(context);
    if (!placeAgain(context, random, record.returns)) return false;

    markSight(context, toneOf(record.returns), record.returns, before);
    return true;
};
