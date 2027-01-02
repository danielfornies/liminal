import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { ChunkCoordinates } from '../types/world';
import type { ArchetypeId, RoomOdds } from './archetypes';
import type { EdgeOdds } from './worldConfig';

/**
 * Rooms of the megastructure that open onto the structure itself, over, under and ahead. Where a side of one leads
 * nowhere there is no wall, and the eye goes out as far as the haze lets it. So a good many of their sides lead nowhere,
 * and none lies open to a neighbour, whose hall would stand in the view: the ways in are gates, a few metres wide.
 *
 * The world deals them out evenly rather than by luck: one to a cell, in the first of the cell's rooms with nothing to climb.
 */
const endlessRooms: readonly ArchetypeId[] = ['endlessCrossing', 'brink'];

/** How many rooms across a cell is, the share of the sides that lead nowhere where the way on does not go by them, and how wide a gate is. */
const endlessConfig = { cellSize: 3, closedShare: 0.42 } as const;
export const endlessGateWidth = 3.2;

export const isEndlessRoom = (archetype: ArchetypeId): boolean => endlessRooms.includes(archetype);

/** The odds of an edge by such a room. */
export const endlessEdges = {
    wide: 1 - endlessConfig.closedShare,
    wall: endlessConfig.closedShare,
} as const satisfies EdgeOdds;

/** `odds` left to the endless rooms alone, or undefined where none of them may stand. */
export const endlessOdds = (odds: RoomOdds): RoomOdds | undefined => {
    const rooms = typedEntries(odds).filter(([id, weight = 0]) => isEndlessRoom(id) && weight > 0);
    return rooms.length ? Object.fromEntries(rooms) : undefined;
};

/** `odds` without the endless rooms, for everywhere but the places dealt to them. */
export const otherThanEndless = (odds: RoomOdds): RoomOdds =>
    Object.fromEntries(typedEntries(odds).filter(([id]) => !isEndlessRoom(id)));

/** Every room of the cell `coordinates` lies in, in the order its endless room is looked for among them. */
export const endlessCellOf = (seed: number, { x, z }: ChunkCoordinates): ChunkCoordinates[] => {
    const { cellSize } = endlessConfig;
    const [cellX, cellZ] = [Math.floor(x / cellSize), Math.floor(z / cellSize)];
    const rooms = Array.from({ length: cellSize * cellSize }, (_, index) => ({
        x: cellX * cellSize + (index % cellSize),
        z: cellZ * cellSize + Math.floor(index / cellSize),
    }));
    return new SeededRandom(hash(seed, 'endless rooms', cellX, cellZ)).shuffle(rooms);
};
