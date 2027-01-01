import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import { type Act, type ChunkCoordinates, oppositeSide, type Side, sides, type ZoneId } from '../types/world';
import { chunkKey, edgeKey, neighborOf, sideToward } from '../world/chunkKeys';
import { proceduralZone } from '../world/zoneMap';
import { isLand, landHeight, proceduralElevation } from './elevation';
import { estateEdge, opensHomeOn } from './hillEstate';
import { hasHomeStreets, homeStreetsAt, type JourneyPlan, joinsStreets, placeOf, skyLinesOf } from './journey';
import { skyCrossing } from './skyLanes';
import { isSkyway } from './skyLines';
import { transitionConfig } from './transitions';
import { bedroomConfig, type HomeDoor, homeDoors, worldConfig } from './worldConfig';

/**
 * The walk out of the home and the walk to the exit: the same hallway of the player's own home, too long and
 * turning where no house could. It has one way through, and nothing strange ever stands in it. Lengths are in
 * metres, but for `rooms` and `clearOfHome`, in chunks.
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
    /**
     * The way out of the home turns this often at least, its first room's turn off the way in among them, and once
     * at least where only then it comes to a way over the clouds.
     */
    leastTurns: 2,
    /** How far along the walk a way over the clouds is clear of the rooms of the home, in chunks. */
    clearOfHome: 7,
    /** The furthest the open land may lie above or below the door the hallway out of the home leads to. */
    steepestLanding: 5,
    /** How far into its last room the exit stands. */
    exitDepth: 9,
} as const;

/**
 * A hallway, from its end at home outwards. One that `leads` out runs from the door of the home it sets off
 * `from` through `rooms` to the room `beyond`, the first of the dream; or straight into that, with no rooms between, where the
 * home stands on a street of its own. One that leads home runs the other way: its
 * first room holds the exit, and its last opens from the room `beyond`, the last of the dream.
 */
type HallwayWay = { rooms: ChunkCoordinates[]; beyond: ChunkCoordinates };
export type HallwayOut = HallwayWay & { leads: 'out'; from: HomeDoor };
export type HallwayHome = HallwayWay & { leads: 'home' };
export type Hallway = HallwayOut | HallwayHome;

/** The room of the home the dream is stepped into from: the last of a hallway, or the one with the door where it has none. */
export const thresholdOf = (hallway: Hallway): ChunkCoordinates =>
    hallway.rooms[hallway.rooms.length - 1] ??
    (hallway.leads === 'out' ? homeDoors[hallway.from].chunk : hallway.beyond);

/** Where a hallway crosses an edge: `along` it, through a door `width` wide at its ends and freely between its own rooms. */
export type HallwayMouth = { key: string; along: number } & ({ kind: 'door'; width: number } | { kind: 'open' });

/** The middle of an opening `[start, end]` along a wall. */
const middleOf = ([start, end]: readonly [number, number]): number => (start + end) / 2;

const isSame = (a: ChunkCoordinates, b: ChunkCoordinates): boolean => a.x === b.x && a.z === b.z;

/** The three ways on from a room walked into heading `heading`. */
const waysOn = (heading: Side): Side[] => sides.filter((side) => side !== oppositeSide[heading]);

/** Every way a hallway could wind `from` a door of the home, turning `leastTurns` times or more, as the sides it leaves each room by. */
const windings = (from: HomeDoor, leastTurns: number): Side[][] => {
    const { side } = homeDoors[from].door;
    let walks: Side[][] = [[side]];
    for (let room = 0; room < hallwayConfig.rooms; room++)
        walks = walks.flatMap((walk) => waysOn(walk[walk.length - 1]).map((next) => [...walk, next]));
    const turns = (walk: Side[]) => walk.filter((next, index) => index > 0 && next !== walk[index - 1]).length;
    // It never heads back past the bedroom.
    return walks.filter((walk) => !walk.includes(oppositeSide[bedroomConfig.door.side]) && turns(walk) >= leastTurns);
};

/** How far the open land lies from the bedroom's floor where a hallway's last door gives onto it. */
const landingSlope = (seed: number, hallway: Hallway): number => {
    const { chunkSize } = worldConfig;
    const { beyond } = hallway;
    const last = thresholdOf(hallway);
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

const isOnBand = (plan: JourneyPlan, chunk: ChunkCoordinates): boolean => {
    const place = placeOf(plan, chunk);
    return !!place && place.deadEnd === undefined;
};

/** Every hallway `from` a door of the home over the band that turns `leastTurns` times or more, the levelest landing first. */
const hallwaysOut = (seed: number, plan: JourneyPlan, from: HomeDoor, leastTurns: number): HallwayOut[] =>
    windings(from, leastTurns)
        .map((walk): HallwayOut => {
            const chunks: ChunkCoordinates[] = [];
            for (const side of walk) chunks.push(neighborOf(chunks[chunks.length - 1] ?? homeDoors[from].chunk, side));
            return { leads: 'out', from, rooms: chunks.slice(0, -1), beyond: chunks[chunks.length - 1] };
        })
        .filter(({ rooms, beyond }) => [...rooms, beyond].every((chunk) => isOnBand(plan, chunk)))
        .sort((a, b) => landingSlope(seed, a) - landingSlope(seed, b));

/** One of `hallways`, the levelest landing first: on level land with no room beside it any higher, where one is. */
const pickLanding = (seed: number, plan: JourneyPlan, hallways: HallwayOut[]): HallwayOut => {
    const level = hallways.filter((hallway) => landingSlope(seed, hallway) <= hallwayConfig.steepestLanding);
    const open = level.filter((hallway) => !isOverlooked(seed, plan, hallway));
    const choice = [open, level, hallways.slice(0, 1)].find(({ length }) => length > 0) ?? hallways;
    return new SeededRandom(hash(seed, 'hallway', 'out')).pick(choice);
};

/**
 * Whether the dream can be walked into and on from the room a hallway leads to. Over the clouds only air lies between
 * two rooms no lane crosses between, so there a lane has to come to the hallway's last door, and run on until it is
 * clear of the home, whose rooms may stand across it.
 */
const leadsOn = (seed: number, plan: JourneyPlan, { from, rooms, beyond }: HallwayOut): boolean => {
    const isAloft = (chunk: ChunkCoordinates) => isSkyway(landingZone(seed, plan, chunk));
    if (skyLinesOf(plan.edition) !== 'lanes' || !isAloft(beyond)) return true;
    if (!skyCrossing(seed, rooms[rooms.length - 1], beyond)) return false;

    const walked = [beyond];
    const seen = new Set([bedroomConfig.chunk, homeDoors[from].chunk, ...rooms, beyond].map(chunkKey));
    for (const chunk of walked) {
        const along = placeOf(plan, chunk)?.along ?? 0;
        if (along >= hallwayConfig.clearOfHome || !isAloft(chunk)) return true;

        for (const next of sides.map((side) => neighborOf(chunk, side))) {
            if (seen.has(chunkKey(next)) || !isOnBand(plan, next) || !skyCrossing(seed, chunk, next)) continue;

            seen.add(chunkKey(next));
            walked.push(next);
        }
    }
    return false;
};

/** The zone of the first room of the dream: never back-of-house, but of the commonest theme the dream starts with. */
export const landingZone = (seed: number, plan: JourneyPlan, landing: ChunkCoordinates): ZoneId => {
    const own = proceduralZone(seed, landing);
    if (own !== transitionConfig.buffer) return own;

    const [[commonest]] = typedEntries(plan.stretches[0].zones).sort(([, a = 0], [, b = 0]) => b - a);
    return commonest;
};

/**
 * Those of `hallways` whose door onto the dream stands at the end of a street, looking down the middle of it, or on a street that
 * goes on past it (`opensHomeOn`), where there are
 * any that lead to the streets of home, and else all of them. A house of the estate is shut to everyone.
 */
export const ontoStreets = <Way extends Hallway>(seed: number, hallways: Way[]): Way[] => {
    const onto = hallways.filter(
        (hallway) =>
            homeStreetsAt(seed, hallway.beyond) !== undefined &&
            opensHomeOn(seed, hallway.beyond, sideToward(hallway.beyond, thresholdOf(hallway))),
    );
    return onto.length ? onto : hallways;
};

/** Whether the streets of home, where a hallway leads to them, can be walked from there to where they end. */
const leadsThroughStreets = (seed: number, plan: JourneyPlan, { from, rooms, beyond }: HallwayOut): boolean => {
    if (!homeStreetsAt(seed, beyond)) return true;

    const seen = new Set([bedroomConfig.chunk, homeDoors[from].chunk, ...rooms, beyond].map(chunkKey));
    const walked = [beyond];
    for (const chunk of walked)
        for (const side of sides) {
            const next = neighborOf(chunk, side);
            if (seen.has(chunkKey(next)) || !isOnBand(plan, next)) continue;

            const isStreets = homeStreetsAt(seed, next) !== undefined;
            if (estateEdge(seed, chunk, side, [true, isStreets]) === 'shut') continue;
            if (!isStreets) return true;

            seen.add(chunkKey(next));
            walked.push(next);
        }
    return false;
};

/**
 * The hallway `from` a door of the home into the world of `seed`: over the first rooms of its band, to a room of the band
 * the land lies level enough with, whatever is built there, and with no room beside it any higher where there is
 * one. The first room of the dream is then all on one floor, without a stair across it. Where that room cannot be
 * walked on from, it leads to one that can, turning less often if it must. Where the home stands on a street that joins up with
 * every other, there is no hallway: its door opens on that street.
 */
export const hallwayOut = (seed: number, plan: JourneyPlan, from: HomeDoor): HallwayOut | undefined => {
    if (joinsStreets(plan.edition) && hasHomeStreets(seed)) {
        const { chunk, door } = homeDoors[from];
        return { leads: 'out', from, rooms: [], beyond: neighborOf(chunk, door.side) };
    }
    const { leastTurns } = hallwayConfig;
    const every = ontoStreets(seed, hallwaysOut(seed, plan, from, leastTurns));
    const through = every.filter((hallway) => leadsThroughStreets(seed, plan, hallway));
    const hallways = through.length ? through : every;
    if (!hallways.length) return undefined;

    const chosen = pickLanding(seed, plan, hallways);
    if (leadsOn(seed, plan, chosen)) return chosen;

    const walkable = [hallways, hallwaysOut(seed, plan, from, 1)]
        .map((candidates) => candidates.filter((hallway) => leadsOn(seed, plan, hallway)))
        .find(({ length }) => length > 0);
    return walkable ? pickLanding(seed, plan, walkable) : chosen;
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
    const random = new SeededRandom(hash(seed, 'hallway', hallway.leads, chunkKey(rooms[0] ?? beyond)));
    const home = hallway.leads === 'out' ? homeDoors[hallway.from] : undefined;
    const chunks = [...(home ? [home.chunk] : []), ...rooms, beyond];
    const edges = chunks.slice(1).map((chunk, index) => ({ chunk, side: sideToward(chunks[index], chunk) }));
    let along: number = home ? middleOf(home.door.span) : random.pick(lanes.filter((lane) => lane !== dreamDoor.along));
    return edges.map(({ chunk, side }, index): HallwayMouth => {
        const key = edgeKey(chunk, oppositeSide[side]);
        if (home && index === 0) return { key, kind: 'door', along, width: home.door.span[1] - home.door.span[0] };
        if (index === edges.length - 1) return { key, kind: 'door', ...dreamDoor };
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
