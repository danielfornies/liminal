import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { ChunkCoordinates } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import type { ArchetypeId, RoomOdds } from './archetypes';
import type { WeatherOdds } from './weather';
import type { EdgeOdds } from './worldConfig';

/**
 * Rooms of the megastructure that open onto the structure itself, over, under and ahead. Where a side of one leads
 * nowhere there is no wall, and the eye goes out as far as the haze lets it. So a good many of their sides lead nowhere,
 * and none lies open to a neighbour, whose hall would stand in the view: the ways in are gates, a few metres wide.
 *
 * The world deals them out evenly rather than by luck: one to a cell, in the first of the cell's rooms with nothing to climb. But none
 * lies along the border of the place, so the first of them is come upon some way in, and the first is a brink, which looks out one way;
 * a crossing, out over the drop on every side, is for the heart of it. The long causeways are laid by themselves (`causeways.ts`).
 */
const endlessRooms: readonly ArchetypeId[] = ['endlessCrossing', 'brink', 'causeway'];

/** How many rooms across a cell is, the share of the sides that lead nowhere where the way on does not go by them, and how wide a gate is. */
const endlessConfig = { cellSize: 3, closedShare: 0.42 } as const;
export const endlessGateWidth = 3.2;

/** How many rooms from the border the brinks begin, and the crossings. */
export const endlessDepth = { brink: 2, endlessCrossing: 3 } as const satisfies Partial<Record<ArchetypeId, number>>;

/** Where the view of the structure stands in a side that leads nowhere: how far in from the edge, and how far up and down it goes, in metres. */
export const endlessView = { inset: 0.35, reach: 120 } as const;

export const isEndlessRoom = (archetype: ArchetypeId): boolean => endlessRooms.includes(archetype);

/**
 * The weather among the towers, which comes in where the walls are gone: its odds, and how much more quickly than elsewhere it
 * turns, since no one stays by an edge for long.
 */
export const endlessWeather = {
    odds: {
        clear: 3.4,
        overcast: 2.2,
        fog: 1.6,
        drizzle: 1.4,
        rain: 1.4,
        storm: 0.6,
    } satisfies WeatherOdds as WeatherOdds,
    pace: 1.7,
} as const;

/** What comes in with it: how much of the wind and the rain. */
const letIn = { wind: 0.85, rain: 3 } as const;

const opened = new WeakMap<ZoneDefinition, ZoneDefinition>();

/** `zone` as it is over a room that looks out: under the hours and the weather. The same zone always gives the same object. */
export const inTheOpen = (zone: ZoneDefinition): ZoneDefinition => {
    const known = opened.get(zone);
    if (known) return known;

    const { atmosphere } = zone;
    const open: ZoneDefinition = {
        ...zone,
        atmosphere: {
            ...atmosphere,
            openAir: 1,
            // The great lamps in the lid, so their light always falls from overhead (`rendering/structureBeyond.ts`).
            hours: 'overhead',
            weather: { ...atmosphere.weather, wind: letIn.wind },
            particles: { ...atmosphere.particles, rain: letIn.rain },
        },
    };
    opened.set(zone, open);
    return open;
};

/** The odds of an edge by such a room. */
export const endlessEdges = {
    wide: 1 - endlessConfig.closedShare,
    wall: endlessConfig.closedShare,
} as const satisfies EdgeOdds;

/** `odds` left to the endless rooms alone, `depth` rooms from the border, or undefined where none of them may stand. */
export const endlessOdds = (odds: RoomOdds, depth: number = Number.POSITIVE_INFINITY): RoomOdds | undefined => {
    const from: Partial<Record<ArchetypeId, number>> = endlessDepth;
    const rooms = typedEntries(odds).filter(
        ([id, weight = 0]) => isEndlessRoom(id) && weight > 0 && depth >= (from[id] ?? 0),
    );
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
