import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { Mood } from '../types/moods';
import type { ChunkCoordinates } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { isInConvent } from './convent';
import { worldKey } from './journey';
import { wingCellOf } from './moods';
import { type StandingRule, standingAt } from './wingStanding';

/**
 * What has become of the church. A wing of it is Gothic as it was built, fallen in, or a basilica of gold and painted
 * vaults, and what it is done out in, how it is lit, its rooms and how it feels all follow from that. It falls to ruin
 * towards the graves, the catacombs and hell, and grows rich towards a palace or the hills of heaven.
 */
export const churchKinds = ['ruined', 'gothic', 'basilica'] as const;
export type ChurchKind = (typeof churchKinds)[number];

type RoomOdds = Partial<Record<ArchetypeId, number>>;

export const churchConfig = {
    /**
     * The finishes of the cathedral (`zones/sacred.ts`) each kind is dealt: 0 for its own materials, else one more than their
     * index. The third, 2, is dealt no longer: rooms visited before the church had kinds still wear it.
     */
    finishes: { ruined: [3], gothic: [0, 1], basilica: [4, 5] },
    /** The finish of the friars' church on the cliff, which is of none of these kinds (`convent.ts`). */
    convent: 6,
    /** The least a wing's standing, from -1 to 1, may be for each kind after the first. */
    from: { gothic: -0.17, basilica: 0.1 },
    swell: { chunks: 8, share: 0.7 },
    around: { share: 0.8, distances: [3, 5, 8] },
    /** The odds of each mood in a wing, in place of the cathedral's own (`moodConfig.zones`). */
    moods: {
        ruined: { creepy: 3, eerie: 3, menacing: 1.5, melancholy: 1.5, solitary: 1 },
        basilica: { serene: 2.5, curious: 2, dreamy: 2, solitary: 2, eerie: 1.2 },
    },
    /** How much likelier each room is in a wing of each kind, and what every room not named there is times. */
    rooms: {
        ruined: {
            others: 0.12,
            named: {
                ruinedNave: 1.4,
                burntChapel: 1.6,
                rooflessChoir: 1,
                fallenCrypt: 1,
                drownedNave: 0.8,
                crypt: 0.4,
                friarsChapel: 0,
                basilicaNave: 0,
                domedCrossing: 0,
                frescoGallery: 0,
                hallOfSaints: 0,
                confessionals: 0,
                goldenAltar: 0,
            },
        },
        gothic: {
            others: 1,
            named: {
                ruinedNave: 0,
                burntChapel: 0,
                rooflessChoir: 0,
                fallenCrypt: 0,
                basilicaNave: 0,
                domedCrossing: 0,
                frescoGallery: 0,
                hallOfSaints: 0,
                confessionals: 0,
                goldenAltar: 0,
            },
        },
        basilica: {
            others: 0,
            named: {
                basilicaNave: 1,
                domedCrossing: 1,
                frescoGallery: 1,
                hallOfSaints: 1,
                confessionals: 1,
                goldenAltar: 1,
                labyrinthFloor: 0.4,
                cathedralSweep: 0.5,
            },
        },
    },
} as const satisfies StandingRule & {
    finishes: Record<ChurchKind, readonly number[]>;
    convent: number;
    from: Record<Exclude<ChurchKind, 'ruined'>, number>;
    moods: Partial<Record<ChurchKind, Partial<Record<Mood, number>>>>;
    rooms: Record<ChurchKind, { others: number; named: RoomOdds }>;
};

/** What has become of a church done out in `finish`, as a chunk's record keeps it. */
export const churchKindOf = (finish = 0): ChurchKind =>
    churchKinds.find((kind) => (churchConfig.finishes[kind] as readonly number[]).includes(finish)) ?? 'gothic';

/** Kinds already settled, by world and wing; the rules are pure, so they never go stale. */
const settled = new Map<string, ChurchKind>();

/** What has become of the wing of the church a chunk lies in. */
export const wingChurch = (seed: number, coordinates: ChunkCoordinates): ChurchKind => {
    const { cell, point } = wingCellOf(seed, coordinates);
    const key = `${worldKey(seed)},${cell.x},${cell.z}`;
    const known = settled.get(key);
    if (known) return known;

    const { from } = churchConfig;
    const standing = standingAt(seed, point, 'cathedral', churchConfig, 'church wings');
    const kind = standing >= from.basilica ? 'basilica' : standing >= from.gothic ? 'gothic' : 'ruined';
    if (settled.size > 50_000) settled.clear();
    settled.set(key, kind);
    return kind;
};

const dealtFinish = (seed: number, coordinates: ChunkCoordinates, kind: ChurchKind): number => {
    const { cell } = wingCellOf(seed, coordinates);
    return new SeededRandom(hash(seed, 'finish', 'cathedral', cell.x, cell.z)).pick(
        churchConfig.finishes[kind] as readonly number[],
    );
};

/** The finish a wing of the church is done out in. */
export const churchFinishAt = (seed: number, coordinates: ChunkCoordinates): number =>
    isInConvent(seed, coordinates, 'cathedral')
        ? churchConfig.convent
        : dealtFinish(seed, coordinates, wingChurch(seed, coordinates));

/** How many times as likely a room is in a wing of `kind` as in the cathedral at large. */
const leanOf = (kind: ChurchKind, room: ArchetypeId): number => {
    const { others, named }: { others: number; named: RoomOdds } = churchConfig.rooms[kind];
    return named[room] ?? others;
};

/**
 * The finish a room of the church is done out in where its wing is done out in `finish`: the wing's, unless the room belongs
 * in no wing of that kind, as when a dream asks for it by name. Then it is that of the kind it comes up in most.
 */
export const churchFinishFor = (
    seed: number,
    coordinates: ChunkCoordinates,
    room: ArchetypeId,
    finish: number,
): number => {
    // Wherever a door opens on the friars' church, it is as white as on the cliff.
    if (room === 'friarsChapel') return churchConfig.convent;
    if (leanOf(churchKindOf(finish), room) > 0) return finish;

    const home = churchKinds.reduce((best, kind) => (leanOf(kind, room) > leanOf(best, room) ? kind : best));
    return dealtFinish(seed, coordinates, home);
};

/** The odds of each mood in the wing of the church a chunk lies in, or undefined where they are the cathedral's own. */
export const churchMoods = (seed: number, coordinates: ChunkCoordinates): Partial<Record<Mood, number>> | undefined => {
    if (isInConvent(seed, coordinates, 'cathedral')) return { serene: 3, solitary: 2, dreamy: 1.5, hopeful: 1 };

    const { moods }: { moods: Partial<Record<ChurchKind, Partial<Record<Mood, number>>>> } = churchConfig;
    return moods[wingChurch(seed, coordinates)];
};

/** `odds` of each room of the church, leaned as what has become of the wing a chunk lies in leans them. */
export const churchRooms = (seed: number, coordinates: ChunkCoordinates, odds: RoomOdds): RoomOdds => {
    // The convent has a church of its own (`convent.ts`), whatever has become of the wing it lies in.
    if (isInConvent(seed, coordinates, 'cathedral')) return odds;

    const kind = wingChurch(seed, coordinates);
    return Object.fromEntries(typedEntries(odds).map(([id, weight = 0]) => [id, weight * leanOf(kind, id)]));
};
