import { wallFacePoint } from '../construction/edgeFrame';
import { statueConfig } from '../design/dreamerStatue';
import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { ChunkContents } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Standing } from '../types/statue';
import type { ChunkCoordinates, EdgeShape, Seat, Side, ZoneId } from '../types/world';
import { chunkAt, neighborOf } from './chunkKeys';
import type { StatueWish } from './DreamerStatue';
import { hasRoomRound, headingOf, walkOut } from './footholds';
import type { WorldPhysics } from './WorldPhysics';

/** The opening by which the way on to the exit leaves a chunk, and the world height one walks through it at. */
export type WayOn = { side: Side; shape: EdgeShape; height: number };

/** What choosing a place asks of the world. */
export type StatueWorld = {
    physics: Pick<WorldPhysics, 'floorAt' | 'isAnyBlocked'>;
    around: (position: Vec2) => Pick<ChunkContents, 'doors' | 'seats'>[];
    /** The zone of a chunk that stands built, or none. */
    builtZone: (coordinates: ChunkCoordinates) => ZoneId | undefined;
    /** The way on out of a built chunk, where the layout knows one. */
    wayOn: (coordinates: ChunkCoordinates) => WayOn | undefined;
    /** Whether nothing stands between two points, for eyes on a floor at `feet`. */
    inSight: (from: Vec2, to: Vec2, feet: number) => boolean;
};

const { chunkSize } = worldConfig;

/** How tall the statue stands, and the room it needs over its raised hand. */
const headroom = 2.05;
/** How far it keeps from the borders between chunks, where openings are, and from any door. */
const fromBorder = 1.3;
const fromDoor = 2.2;
/** How high over its floor a seat may be for it to sit there, and how far either side of its middle one sits. */
const seatHeights = [0.42, 0.52] as const;
const seatSpan = 0.3;
/** Which way, from +z, its arm points as it is carved: to its own right. */
const armTurn = Math.atan2(-1, 0.13);
/** Where it is never found: home. */
const homes: ReadonlySet<ZoneId> = new Set(['bedroom', 'realBedroom', 'house']);

const attempts = 8;
const spread = (width: number) => (Math.random() * 2 - 1) * width;
const turnTowards = ([x, z]: Vec2, [toX, toZ]: Vec2): number => Math.atan2(toX - x, toZ - z);

/** Whether it may stand at `feet`: out in the dream, clear of doors and openings, with room to pass it all round. */
export const mayStand = (world: StatueWorld, feet: Vec3): boolean => {
    const at: Vec2 = [feet[0], feet[2]];
    const coordinates = chunkAt(at[0], at[1], chunkSize);
    const zone = world.builtZone(coordinates);
    if (!zone || homes.has(zone)) return false;

    const within = [at[0] - coordinates.x * chunkSize, at[1] - coordinates.z * chunkSize];
    if (within.some((along) => along < fromBorder || along > chunkSize - fromBorder)) return false;
    if (world.around(at).some(({ doors }) => doors.some(({ center }) => distanceBetween(center, at) < fromDoor)))
        return false;
    return hasRoomRound(world.physics, feet, headroom);
};

/** How it sits on a seat: along with it, or turned to face someone at `body` where there is no back to it. */
const sitOn = (seat: Seat, body: Vec2): Standing => {
    const [x, , z] = seat.hips;
    const [sx, sz] = headingOf(seat.yaw);
    const facesAway = sx * (body[0] - x) + sz * (body[1] - z) < 0;
    const turn = seat.yaw + (seat.backless && facesAway ? 0 : Math.PI);
    return { feet: [x, seat.floor, z], turn, seat };
};

/** Whether nothing higher than a seat, such as a table, stands at the knees of the statue sitting so. */
const hasFreeKnees = ({ physics }: StatueWorld, { feet: [x, y, z], turn }: Standing): boolean => {
    const knees: Vec2 = [x + Math.sin(turn) * 0.55, z + Math.cos(turn) * 0.55];
    // A body steps over what is lower than `maximumStep`, so one whose step ends at the seat meets only what is above it.
    return !physics.isAnyBlocked([knees], y + seatHeights[1] - worldConfig.maximumStep, 1, 0.2);
};

/** A free seat behind someone at `from`, near enough and in view of them, with nobody on it. */
const seatBehind = (world: StatueWorld, from: Vec3, yaw: number): Standing | undefined => {
    const body: Vec2 = [from[0], from[2]];
    const [fx, fz] = headingOf(yaw);
    const [, furthest] = statueConfig.distances[0];
    const [nearest] = statueConfig.distances[statueConfig.distances.length - 1];
    const standings = world
        .around(body)
        .flatMap(({ seats }) => seats)
        .filter(({ hips: [x, y, z], floor, posture, span }) => {
            const height = y - floor;
            const distance = distanceBetween([x, z], body);
            const zone = world.builtZone(chunkAt(x, z, chunkSize));
            return (
                posture === 'upright' &&
                span >= seatSpan &&
                height >= seatHeights[0] &&
                height <= seatHeights[1] &&
                Math.abs(floor - from[1]) < 0.5 &&
                distance >= nearest &&
                distance <= furthest &&
                (x - body[0]) * fx + (z - body[1]) * fz < 0 &&
                !!zone &&
                !homes.has(zone) &&
                world.inSight(body, [x, z], from[1])
            );
        })
        .map((seat) => sitOn(seat, body))
        .filter((standing) => hasFreeKnees(world, standing));
    return standings[Math.floor(Math.random() * standings.length)];
};

/** Somewhere behind someone at `from`, `between` two distances: at the far end of the floor they came over. */
const placeBehind = (world: StatueWorld, from: Vec3, yaw: number, between: [number, number]): Standing | undefined => {
    const [nearest, furthest] = between;
    for (let attempt = 0; attempt < attempts; attempt++) {
        const places = walkOut(world.physics, from, headingOf(yaw + Math.PI + spread(1.1)), furthest);
        const feet = places
            .reverse()
            .find(
                (place) =>
                    distanceBetween([place[0], place[2]], [from[0], from[2]]) >= nearest && mayStand(world, place),
            );
        if (feet) return { feet, turn: turnTowards([feet[0], feet[2]], [from[0], from[2]]) };
    }
    return undefined;
};

/** The middle of an opening in a chunk's border, in the world, or none in a wall. */
const middleOf = ({ x, z }: ChunkCoordinates, side: Side, shape: EdgeShape): Vec2 | undefined => {
    if (shape.kind === 'wall') return undefined;

    const along = shape.kind === 'open' ? chunkSize / 2 : (shape.start + shape.end) / 2;
    const [px, , pz] = wallFacePoint(side, along, 0);
    return [x * chunkSize + px, z * chunkSize + pz];
};

/**
 * Somewhere in the room round someone at `from`, or the next on the way, beside the opening the way on leaves by,
 * pointing at it. It walks out from that opening, so whoever follows its arm can walk there in a straight line.
 */
const placeAhead = (world: StatueWorld, from: Vec3): Standing | undefined => {
    const body: Vec2 = [from[0], from[2]];
    const here = chunkAt(body[0], body[1], chunkSize);
    const wayHere = world.wayOn(here);
    if (!wayHere) return undefined;

    const entrance = middleOf(here, wayHere.side, wayHere.shape);
    const next = neighborOf(here, wayHere.side);
    const rooms = [
        { room: here, way: wayHere, seenFrom: body },
        ...(entrance && world.builtZone(next) ? [{ room: next, way: world.wayOn(next), seenFrom: entrance }] : []),
    ];
    const { fromOpening, fromDreamer } = statueConfig.ahead;
    for (const { room, way, seenFrom } of rooms) {
        const opening = way && middleOf(room, way.side, way.shape);
        if (!opening) continue;

        const inwards = Math.atan2(
            -((room.x + 0.5) * chunkSize - opening[0]),
            -((room.z + 0.5) * chunkSize - opening[1]),
        );
        for (let attempt = 0; attempt < attempts / 2; attempt++) {
            const places = walkOut(
                world.physics,
                [opening[0], way.height, opening[1]],
                headingOf(inwards + spread(1.1)),
                fromOpening[1],
            );
            const feet = places.find((place) => {
                const at: Vec2 = [place[0], place[2]];
                return (
                    distanceBetween(at, opening) >= fromOpening[0] &&
                    distanceBetween(at, body) >= fromDreamer &&
                    mayStand(world, place) &&
                    world.inSight(seenFrom, at, place[1])
                );
            });
            if (feet) return { feet, turn: turnTowards([feet[0], feet[2]], opening) - armTurn };
        }
    }
    return undefined;
};

/** Somewhere for the statue to stand or sit as it wishes, for someone with their feet at `from` looking along `yaw`. */
export const placeForStatue = (world: StatueWorld, wish: StatueWish, from: Vec3, yaw: number): Standing | undefined => {
    if (wish.where === 'ahead') return placeAhead(world, from);
    return wish.seated ? seatBehind(world, from, yaw) : placeBehind(world, from, yaw, wish.between);
};
