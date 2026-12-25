import { hash, SeededRandom } from '../shared/random';
import { type Act, type ChunkCoordinates, oppositeSide, type Side, sides } from '../types/world';
import { chunkKey, edgeKey, neighborOf, sideToward } from '../world/chunkKeys';
import { proceduralZone } from '../world/zoneMap';
import { isLand, landHeight, proceduralElevation } from './elevation';
import { type JourneyPlan, placeOf } from './journey';
import { bedroomConfig, type HomeDoor, homeDoors, worldConfig } from './worldConfig';

/**
 * The walk out of the home and the walk to the exit: the same hallway of the player's own home, too long and
 * turning where no house could. It has one way through, and nothing strange ever stands in it. Lengths are in
 * metres, but for `rooms`, in chunks.
 */
export const hallwayConfig = {
    /** How many rooms each hallway runs through, the exit's own among them. */
    rooms: 3,
    /** Where along an edge the hallway may cross it, but for the door of the home it sets off from. */
    lanes: [4.6, 8, 11.4],
    /**
     * Its door onto the dream: in the middle of the wall, and wider than the bedroom's, which is narrower than
     * rooms with thick or round inner walls leave a way through for.
     */
    dreamDoor: { along: 8, width: 1.4 },
    /** Between its walls: as wide as the hall of the house. */
    width: 1.86,
    /** The way out of the home turns this often at least, its first room's turn off the way in among them. */
    leastTurns: 2,
    /** The furthest the open land may lie above or below the door the hallway out of the home leads to. */
    steepestLanding: 5,
    /** How far into its last room the exit stands. */
    exitDepth: 9,
} as const;

/**
 * A hallway, from its end at home outwards. One that `leads` out runs from the door of the home it sets off
 * `from` through `rooms` to the room `beyond`, the first of the dream. One that leads home runs the other way: its
 * first room holds the exit, and its last opens from the room `beyond`, the last of the dream.
 */
type HallwayWay = { rooms: ChunkCoordinates[]; beyond: ChunkCoordinates };
export type HallwayOut = HallwayWay & { leads: 'out'; from: HomeDoor };
export type HallwayHome = HallwayWay & { leads: 'home' };
export type Hallway = HallwayOut | HallwayHome;

/** Where a hallway crosses an edge: `along` it, through a door `width` wide at its ends and freely between its own rooms. */
export type HallwayMouth = { key: string; along: number } & ({ kind: 'door'; width: number } | { kind: 'open' });

/** The middle of an opening `[start, end]` along a wall. */
const middleOf = ([start, end]: readonly [number, number]): number => (start + end) / 2;

const isSame = (a: ChunkCoordinates, b: ChunkCoordinates): boolean => a.x === b.x && a.z === b.z;

/** The three ways on from a room walked into heading `heading`. */
const waysOn = (heading: Side): Side[] => sides.filter((side) => side !== oppositeSide[heading]);

/** Every way a hallway could wind `from` a door of the home, turning often enough, as the sides it leaves each room by. */
const windings = (from: HomeDoor): Side[][] => {
    const { side } = homeDoors[from].door;
    let walks: Side[][] = [[side]];
    for (let room = 0; room < hallwayConfig.rooms; room++)
        walks = walks.flatMap((walk) => waysOn(walk[walk.length - 1]).map((next) => [...walk, next]));
    const turns = (walk: Side[]) => walk.filter((next, index) => index > 0 && next !== walk[index - 1]).length;
    // It never heads back past the bedroom.
    return walks.filter(
        (walk) => !walk.includes(oppositeSide[bedroomConfig.door.side]) && turns(walk) >= hallwayConfig.leastTurns,
    );
};

/** How far the open land lies from the bedroom's floor where a hallway's last door gives onto it. */
const landingSlope = (seed: number, { rooms, beyond }: Hallway): number => {
    const { chunkSize } = worldConfig;
    const last = rooms[rooms.length - 1];
    return Math.abs(
        landHeight(seed, [((last.x + beyond.x + 1) / 2) * chunkSize, ((last.z + beyond.z + 1) / 2) * chunkSize]),
    );
};

/** Whether a room beside the one a hallway leads to stands higher, by the levels of `seed`, so that it would have to climb. */
const isOverlooked = (seed: number, plan: JourneyPlan, { rooms, beyond }: Hallway): boolean =>
    sides
        .map((side) => neighborOf(beyond, side))
        .filter((neighbor) => placeOf(plan, neighbor) && !rooms.some((room) => isSame(room, neighbor)))
        .some((neighbor) => {
            const zone = proceduralZone(seed, neighbor);
            return !isLand(zone) && proceduralElevation(seed, neighbor, zone) > 0;
        });

/**
 * The hallway `from` a door of the home into the world of `seed`: over the first rooms of its band, to a room of the band
 * the land lies level enough with, whatever is built there, and with no room beside it any higher where there is
 * one. The first room of the dream is then all on one floor, without a stair across it.
 */
export const hallwayOut = (seed: number, plan: JourneyPlan, from: HomeDoor): HallwayOut | undefined => {
    const onBand = (chunk: ChunkCoordinates) => {
        const place = placeOf(plan, chunk);
        return !!place && place.deadEnd === undefined;
    };
    const hallways = windings(from)
        .map((walk): HallwayOut => {
            const chunks: ChunkCoordinates[] = [];
            for (const side of walk) chunks.push(neighborOf(chunks[chunks.length - 1] ?? homeDoors[from].chunk, side));
            return { leads: 'out', from, rooms: chunks.slice(0, -1), beyond: chunks[chunks.length - 1] };
        })
        .filter(({ rooms, beyond }) => [...rooms, beyond].every(onBand))
        .map((hallway) => ({ hallway, slope: landingSlope(seed, hallway) }))
        .sort((a, b) => a.slope - b.slope);
    if (!hallways.length) return undefined;

    const level = hallways.filter(({ slope }) => slope <= hallwayConfig.steepestLanding);
    const open = level.filter(({ hallway }) => !isOverlooked(seed, plan, hallway));
    const choice = [open, level, hallways.slice(0, 1)].find(({ length }) => length > 0) ?? hallways;
    return new SeededRandom(hash(seed, 'hallway', 'out')).pick(choice).hallway;
};

/** The hallway that runs straight on from the room `beyond` through its `side`, the exit in its last room. */
export const hallwayHome = (beyond: ChunkCoordinates, side: Side): Hallway => {
    const rooms: ChunkCoordinates[] = [];
    for (let room = 0; room < hallwayConfig.rooms; room++) rooms.unshift(neighborOf(rooms[0] ?? beyond, side));
    return { leads: 'home', rooms, beyond };
};

/** The straight hallway between the room it opens from and the exit, as a save keeps them. */
export const hallwayBetween = (beyond: ChunkCoordinates, exit: ChunkCoordinates): Hallway | undefined => {
    const [dx, dz] = [exit.x - beyond.x, exit.z - beyond.z];
    if ((dx === 0) === (dz === 0)) return undefined;

    const length = Math.abs(dx + dz);
    const rooms = Array.from({ length }, (_, index) => ({
        x: exit.x - Math.sign(dx) * index,
        z: exit.z - Math.sign(dz) * index,
    }));
    return { leads: 'home', rooms, beyond };
};

/**
 * Where a hallway crosses the edges along it, from its end at home outwards. Out of the home it keeps to its
 * lane through a room it runs straight through, and takes another at each turn. On the way home it steps aside
 * once, in the room it is walked into by, and then runs straight at the exit.
 */
export const mouthsOf = (seed: number, hallway: Hallway): HallwayMouth[] => {
    const { rooms, beyond } = hallway;
    const { lanes, dreamDoor } = hallwayConfig;
    const random = new SeededRandom(hash(seed, 'hallway', hallway.leads, chunkKey(rooms[0])));
    const home = hallway.leads === 'out' ? homeDoors[hallway.from] : undefined;
    const chunks = [...(home ? [home.chunk] : []), ...rooms, beyond];
    const edges = chunks.slice(1).map((chunk, index) => ({ chunk, side: sideToward(chunks[index], chunk) }));
    let along: number = home ? middleOf(home.door.span) : random.pick(lanes.filter((lane) => lane !== dreamDoor.along));
    return edges.map(({ chunk, side }, index): HallwayMouth => {
        const key = edgeKey(chunk, oppositeSide[side]);
        if (index === edges.length - 1) return { key, kind: 'door', ...dreamDoor };
        if (home && index === 0) return { key, kind: 'door', along, width: home.door.span[1] - home.door.span[0] };
        // The first stretch is as long as the hall of the house it recalls.
        if (home && side !== edges[index - 1].side) along = random.pick(index === 1 ? lanes.slice(0, 2) : lanes);
        return { key, kind: 'open', along };
    });
};

/** The hallways of a hand-made world, as its plan's rooms and edges lay them. */
export const plannedHallways = (exit: ChunkCoordinates, chunks: Act['chunks'], edges: Act['edges']): Hallway[] => {
    const isHouse = (chunk: ChunkCoordinates) => chunks[chunkKey(chunk)]?.archetype === 'house';
    const isHallway = (chunk: ChunkCoordinates) => chunks[chunkKey(chunk)]?.zone === 'bedroom' && !isHouse(chunk);
    const isOpen = (key: string) => {
        const edge = edges[key];
        return !!edge && edge !== 'wall' && (typeof edge === 'string' || edge.kind !== 'wall');
    };
    const follow = (first: ChunkCoordinates): HallwayWay | undefined => {
        const rooms: ChunkCoordinates[] = [];
        let next: ChunkCoordinates | undefined = first;
        while (next && isHallway(next)) {
            const room: ChunkCoordinates = next;
            rooms.push(room);
            next = sides
                .filter((side) => isOpen(edgeKey(room, side)))
                .map((side) => neighborOf(room, side))
                .find((neighbor) => !isHouse(neighbor) && !rooms.some((walked) => isSame(walked, neighbor)));
        }
        return rooms.length && next ? { rooms, beyond: next } : undefined;
    };
    const from: HomeDoor = isHouse(bedroomConfig.house) ? 'house' : 'bedroom';
    const [out, home] = [follow(neighborOf(homeDoors[from].chunk, homeDoors[from].door.side)), follow(exit)];
    return [
        ...(out ? [{ leads: 'out' as const, from, ...out }] : []),
        ...(home ? [{ leads: 'home' as const, ...home }] : []),
    ];
};
