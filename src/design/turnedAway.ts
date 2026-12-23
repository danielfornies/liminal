import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import type { Dreamer } from '../types/dreamer';
import type { ChunkCoordinates, Turning } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { fleeingOf } from './dreamer';
import type { ScanId } from './scans';

/** A figure of a turned hall: a sculpture scanned in a museum, of a person, whose back is plainly not its front. */
export type TurnedFigure = {
    scan: ScanId;
    /** How many times its listed size, to stand about as tall as a person. */
    scale: number;
    /** What turns its body's front to +z, in radians. */
    front: number;
    /** What turns its face to +z, in radians: some carry their heads to one side. */
    face: number;
};

const degrees = (angle: number): number => (angle * Math.PI) / 180;

/** The figures by name. Zenobia is scanned facing backwards, so it takes half a turn. */
export const turnedFigures = {
    zenobia: { scan: 'zenobia', scale: 0.98, front: degrees(180), face: degrees(160) },
    penelope: { scan: 'penelope', scale: 1.15, front: 0, face: degrees(45) },
    shepherd: { scan: 'cupidShepherd', scale: 1.28, front: 0, face: degrees(40) },
    youth: { scan: 'youth', scale: 0.95, front: 0, face: degrees(40) },
    mars: { scan: 'mars', scale: 0.9, front: 0, face: degrees(-10) },
} as const satisfies Record<string, TurnedFigure>;

/**
 * A hall of statues that have all turned their backs on the way in, and now and then one whose statues have
 * all turned to face it. Never explained: nothing sounds and nothing moves.
 */
export const turnedConfig = {
    /** The halls with floor enough for a crowd to stand in and be walked between. */
    rooms: ['sculptureHall', 'stoneHall'] satisfies ArchetypeId[] as readonly ArchetypeId[],
    /** The odds that such a room is found turned each way. */
    odds: { away: 0.08, towards: 0.02 } satisfies Record<Turning, number>,
    /** How much likelier each step of fleeing (`fleeingOf`) makes it: twice as likely at the most. */
    fleeing: 0.25,
    /**
     * The figures stood about the hall besides its own: as many as `most` where the floor allows, and where
     * it takes fewer than `least` the room is not turned at all.
     */
    crowd: { least: 6, fewest: 8, most: 12 },
    /** What the whole hall is cast in once turned, dark against its pale walls so the crowd reads. */
    material: 'bronze',
    /** The share of them on the bare floor, the rest on a low plinth between these heights, in metres. */
    onFloor: 0.5,
    plinth: [0.12, 0.35],
    /** How far either side of squarely away a figure may stand, in radians. Towards is always exact. */
    askew: degrees(10),
} as const satisfies { material: MaterialKey } & Record<string, unknown>;

/** Whether a room built from `archetype` holds statues that can be found turned. */
export const canTurn = (archetype: ArchetypeId): boolean => turnedConfig.rooms.includes(archetype);

/** How the statues of a new room are turned, if they are. Seeded by the chunk, from a stream of its own. */
export const turningAt = (
    seed: number,
    coordinates: ChunkCoordinates,
    archetype: ArchetypeId,
    dreamer: Dreamer,
): Turning | undefined => {
    if (!canTurn(archetype)) return undefined;

    const random = new SeededRandom(hash(seed, coordinates.x, coordinates.z, 'turned away'));
    const likelier = 1 + fleeingOf(dreamer) * turnedConfig.fleeing;
    const roll = random.next() / likelier;
    if (roll < turnedConfig.odds.towards) return 'towards';
    return roll < turnedConfig.odds.towards + turnedConfig.odds.away ? 'away' : undefined;
};
