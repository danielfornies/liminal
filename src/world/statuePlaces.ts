import { wallFacePoint } from '../construction/edgeFrame';
import type { DreamerPose } from '../construction/props/dreamer/poses';
import { keepingPlace, retracing, statueConfig } from '../design/dreamerStatue';
import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { ChunkContents } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Standing, StatueSeat, StoodPlace } from '../types/statue';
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
    around: (position: Vec2) => Pick<ChunkContents, 'doors' | 'seats' | 'fixtures'>[];
    /** The zone of a chunk that stands built, or none. */
    builtZone: (coordinates: ChunkCoordinates) => ZoneId | undefined;
    /** The way on out of a built chunk, where the layout knows one. */
    wayOn: (coordinates: ChunkCoordinates) => WayOn | undefined;
    /** Whether nothing stands between two points, for eyes on a floor at `feet`. */
    inSight: (from: Vec2, to: Vec2, feet: number) => boolean;
    /** Whether anything of it, standing there, might be seen now. */
    couldBeSeen: (standing: Standing) => boolean;
};

const { chunkSize } = worldConfig;

/** How tall the statue stands, and the room it needs over its raised hand. */
export const headroom = 2.05;
/** How far it keeps from the borders between chunks, where openings are, and from any door. */
const fromBorder = 1.3;
const fromDoor = 2.2;
/** How far it keeps from a lamp no higher than itself, which would shine out of its stone. */
const fromLamp = 0.9;
/** How high over its floor a seat may be for it to sit there, and how far either side of its middle one sits. */
const seatHeights = [0.42, 0.52] as const;
const seatSpan = 0.3;
/** How much of a seat lies past the furthest one sits along it, before its end or its arm. */
const seatMargin = 0.3;
/** How far apart the nearest places on two halves of one bench may be. */
const benchGap = 0.62;
/** How near the middle of a sitter a thing lying on the seat may be. */
const clearOfThings = 0.5;
/** How far before a seat its sitter's knees are, and room for a body to pass or stand up. */
const kneesAhead = 0.55;
const passAhead = 1.15;
/** Which way, from +z, its arm points as it is carved: to its own right. */
const armTurn = Math.atan2(-1, 0.13);
/** Where it is never found: home. */
const homes: ReadonlySet<ZoneId> = new Set(['bedroom', 'realBedroom', 'house']);

const attempts = 8;
const spread = (width: number) => (Math.random() * 2 - 1) * width;
const turnTowards = ([x, z]: Vec2, [toX, toZ]: Vec2): number => Math.atan2(toX - x, toZ - z);

/** Whether a point lies in a built room out in the dream, where it may be found. */
export const isAbroad = (world: StatueWorld, [x, z]: Vec2): boolean => {
    const zone = world.builtZone(chunkAt(x, z, chunkSize));
    return !!zone && !homes.has(zone);
};

/** Whether it may stand at `feet`: out in the dream, clear of doors, openings and low lamps, with room to pass it all round. */
export const mayStand = (world: StatueWorld, feet: Vec3): boolean => {
    const at: Vec2 = [feet[0], feet[2]];
    const coordinates = chunkAt(at[0], at[1], chunkSize);
    if (!isAbroad(world, at)) return false;

    const within = [at[0] - coordinates.x * chunkSize, at[1] - coordinates.z * chunkSize];
    if (within.some((along) => along < fromBorder || along > chunkSize - fromBorder)) return false;
    if (world.around(at).some(({ doors }) => doors.some(({ center }) => distanceBetween(center, at) < fromDoor)))
        return false;
    const isAtLamp = world
        .around(at)
        .some(({ fixtures }) =>
            fixtures.some(
                ({ position: [x, y, z] }) =>
                    y > feet[1] && y < feet[1] + headroom && distanceBetween([x, z], at) < fromLamp,
            ),
        );
    return !isAtLamp && hasRoomRound(world.physics, feet, headroom);
};

/** How it sits on a seat: along with it, or turned to face someone at `body` where there is no back to it. */
const sitOn = (seat: Seat, body: Vec2): Standing => {
    const [x, , z] = seat.hips;
    const [sx, sz] = headingOf(seat.yaw);
    const facesAway = sx * (body[0] - x) + sz * (body[1] - z) < 0;
    const turn = seat.yaw + (seat.backless && facesAway ? 0 : Math.PI);
    return { feet: [x, seat.floor, z], turn, seat: { takes: [seat] } };
};

/** Whether nothing higher than a seat, such as a table, stands at the knees of the statue sitting so. */
const hasFreeKnees = ({ physics }: StatueWorld, { feet: [x, y, z], turn }: Standing): boolean => {
    const knees: Vec2 = [x + Math.sin(turn) * kneesAhead, z + Math.cos(turn) * kneesAhead];
    // A body steps over what is lower than `maximumStep`, so one whose step ends at the seat meets only what is above it.
    return !physics.isAnyBlocked([knees], y + seatHeights[1] - worldConfig.maximumStep, 1, 0.2);
};

/** The seats of one bench or sofa, `seat` among them, and where its places reach along its own right, from `seat`. */
const benchOf = (seat: Seat, seats: readonly Seat[]): { takes: Seat[]; low: number; high: number } => {
    const [fx, fz] = headingOf(seat.yaw);
    const bench = { takes: [seat], low: -seat.span, high: seat.span };
    for (const other of seats) {
        const [dx, dz] = [other.hips[0] - seat.hips[0], other.hips[2] - seat.hips[2]];
        const along = -dx * fz + dz * fx;
        const isLevel = Math.abs(other.hips[1] - seat.hips[1]) < 0.01 && Math.abs(dx * fx + dz * fz) < 0.02;
        // A chair in a row seats one, and its neighbour is a chair too.
        if (other === seat || !isLevel || !other.span || Math.cos(other.yaw - seat.yaw) < 0.999) continue;
        if (Math.abs(along) - seat.span - other.span > benchGap) continue;

        bench.takes.push(other);
        bench.low = Math.min(bench.low, along - other.span);
        bench.high = Math.max(bench.high, along + other.span);
    }
    return bench;
};

/** The ways it may sit at either end of the bench `seat` is of, facing someone at `body`, with room beside it for one more. */
export const besideOn = (seat: Seat, seats: readonly Seat[], body: Vec2): Standing[] => {
    const { apart, elbow } = statueConfig.beside;
    if (!seat.span) return [];

    const { takes, low, high } = benchOf(seat, seats);
    const [fx, fz] = headingOf(seat.yaw);
    const hipsAt = (along: number): Vec3 => [seat.hips[0] - fz * along, seat.hips[1], seat.hips[2] + fx * along];
    const inwards = Math.max(0, elbow - seatMargin);
    const strewn = takes
        .flatMap((each) => each.strewn ?? [])
        .map(([x, z]) => (z - seat.hips[2]) * fx - (x - seat.hips[0]) * fz);
    const isClear = (from: number, to: number) =>
        strewn.every((along) => along < from - clearOfThings || along > to + clearOfThings);
    return [
        { at: high - inwards, from: low, to: high - inwards - apart },
        { at: low + inwards, from: low + inwards + apart, to: high },
    ]
        .filter(({ at, from, to }) => to >= from && isClear(at, at) && isClear(from, to))
        .map(({ at, from, to }) => ({
            ...sitOn({ ...seat, hips: hipsAt(at) }, body),
            seat: { takes, free: { ...seat, hips: hipsAt((from + to) / 2), span: (to - from) / 2 } },
        }));
};

/** The seats left to sit on while the statue is on one of them. */
export const seatsLeft = (seats: readonly Seat[], taken: StatueSeat | undefined): Seat[] => {
    if (!taken) return [...seats];

    const others = seats.filter((seat) => !taken.takes.includes(seat));
    return taken.free && others.length < seats.length ? [...others, taken.free] : others;
};

/** Whether someone sitting over `[x, z]` is in the place left free by the statue, and near enough to be beside it. */
export const isBeside = ({ feet, seat }: Standing, [x, z]: Vec2): boolean =>
    !!seat?.free &&
    distanceBetween([seat.free.hips[0], seat.free.hips[2]], [x, z]) < seat.free.span + 0.15 &&
    distanceBetween([feet[0], feet[2]], [x, z]) < statueConfig.beside.near;

/** Whether it may sit upright on a seat, neither too high for it nor too narrow. */
const maySitOn = ({ hips: [, y], floor, posture, span }: Seat): boolean =>
    posture === 'upright' && span >= seatSpan && y - floor >= seatHeights[0] && y - floor <= seatHeights[1];

/** A free seat behind someone at `from`, near enough and in view of them, with nobody on it. */
const seatBehind = (world: StatueWorld, from: Vec3, yaw: number): Standing | undefined => {
    const body: Vec2 = [from[0], from[2]];
    const [fx, fz] = headingOf(yaw);
    const [, furthest] = statueConfig.distances[0];
    const [nearest] = statueConfig.distances[statueConfig.distances.length - 1];
    const standings = world
        .around(body)
        .flatMap(({ seats }) => seats)
        .filter((seat) => {
            const {
                hips: [x, , z],
                floor,
            } = seat;
            const distance = distanceBetween([x, z], body);
            return (
                maySitOn(seat) &&
                Math.abs(floor - from[1]) < 0.5 &&
                distance >= nearest &&
                distance <= furthest &&
                (x - body[0]) * fx + (z - body[1]) * fz < 0 &&
                isAbroad(world, [x, z]) &&
                world.inSight(body, [x, z], from[1])
            );
        })
        .map((seat) => sitOn(seat, body))
        .filter((standing) => hasFreeKnees(world, standing));
    return standings[Math.floor(Math.random() * standings.length)];
};

/** How it sits where they sat, over `hips` and turned as they were, on a seat that is still there. */
const sitWhere = (world: StatueWorld, { yaw }: StoodPlace, hips: Vec2): Standing | undefined => {
    const [fx, fz] = headingOf(yaw);
    const seat = world
        .around(hips)
        .flatMap(({ seats }) => seats)
        .find((each) => maySitOn(each) && distanceBetween([each.hips[0], each.hips[2]], hips) <= each.span + 0.1);
    if (!seat) return undefined;

    const { feet, turn } = sitOn({ ...seat, hips: [hips[0], seat.hips[1], hips[1]] }, [hips[0] + fx, hips[1] + fz]);
    const standing = { feet, turn, seat: { takes: [seat] } };
    return hasFreeKnees(world, standing) ? standing : undefined;
};

/** How it stands where they stood, turned as they were, a little back from there where that is too tight to pass it. */
const standWhere = (world: StatueWorld, { feet: [x, y, z], yaw }: StoodPlace): Standing | undefined => {
    const [fx, fz] = headingOf(yaw);
    const feet = statueConfig.stood.back
        .map((back): Vec3 => [x - fx * back, y, z - fz * back])
        .find((place) => mayStand(world, place));
    return feet && { feet, turn: yaw + Math.PI };
};

/** Where someone at `from` lingered, the first of `places` that is near, out of view, and in sight once they turn to it. */
export const placeWhereStood = (
    world: StatueWorld,
    places: readonly StoodPlace[],
    from: Vec3,
): { pose: DreamerPose; standing: Standing } | undefined => {
    const body: Vec2 = [from[0], from[2]];
    const [nearest, furthest] = statueConfig.stood.within;
    for (const place of places) {
        const distance = distanceBetween([place.feet[0], place.feet[2]], body);
        if (distance < nearest || distance > furthest || Math.abs(place.feet[1] - from[1]) > 0.5) continue;

        const standing = place.hips ? sitWhere(world, place, place.hips) : standWhere(world, place);
        if (!standing || !isAbroad(world, [standing.feet[0], standing.feet[2]])) continue;
        if (!world.inSight(body, [standing.feet[0], standing.feet[2]], from[1]) || world.couldBeSeen(standing))
            continue;

        return { pose: standing.seat ? keepingPlace : retracing, standing };
    }
    return undefined;
};

/** Whether one could walk past the knees of the statue sitting so, and sit down and stand up anywhere beside it. */
const isWelcoming = (world: StatueWorld, standing: Standing): boolean => {
    const free = standing.seat?.free;
    if (!free || !hasFreeKnees(world, standing)) return false;

    const { feet, turn } = standing;
    const ahead: Vec2 = [Math.sin(turn), Math.cos(turn)];
    const [ax, , az] = free.hips;
    const across = (along: number): Vec2 => [ax + ahead[1] * along, az - ahead[0] * along];
    const points = [
        [feet[0] + ahead[0] * passAhead, feet[2] + ahead[1] * passAhead] satisfies Vec2,
        ...[-free.span, 0, free.span].map((along): Vec2 => {
            const [x, z] = across(along);
            return [x + ahead[0] * 0.75, z + ahead[1] * 0.75];
        }),
    ];
    return (
        !world.physics.isAnyBlocked(points, feet[1], headroom, 0.28) &&
        points.every((point) => {
            const under = world.physics.floorAt(point, feet[1]);
            return !under.water && !under.downhill && Math.abs(under.height - feet[1]) < 0.12;
        })
    );
};

/**
 * One end of a bench with room for one more, out of view, in the next rooms on the way or else in the room round
 * someone at `from`: where whoever comes in would see it.
 */
const placeBeside = (world: StatueWorld, from: Vec3): Standing | undefined => {
    const { rooms, fromDreamer } = statueConfig.beside;
    const body: Vec2 = [from[0], from[2]];
    const here = chunkAt(body[0], body[1], chunkSize);
    const looked = [{ room: here, seenFrom: body }];
    for (let on = here; looked.length <= rooms; ) {
        const way = world.wayOn(on);
        const entrance = way && middleOfOpening(on, way.side, way.shape);
        if (!entrance) break;

        on = neighborOf(on, way.side);
        if (!world.builtZone(on)) break;

        looked.push({ room: on, seenFrom: entrance });
    }
    const [current, ...ahead] = looked;
    for (const { room, seenFrom } of [...ahead, current]) {
        const zone = world.builtZone(room);
        if (!zone || homes.has(zone)) continue;

        const seats = world
            .around([(room.x + 0.5) * chunkSize, (room.z + 0.5) * chunkSize])
            .flatMap((chunk) => chunk.seats)
            .filter(({ hips: [x, y, z], floor, posture }) => {
                const at = chunkAt(x, z, chunkSize);
                const isLow = y - floor >= seatHeights[0] - 1e-6 && y - floor <= seatHeights[1] + 1e-6;
                return posture === 'upright' && isLow && at.x === room.x && at.z === room.z;
            });
        // Whether it may sit there takes longer to find out than where, so the first that will do is taken.
        const standing = seats
            .flatMap((seat) => besideOn(seat, seats, seenFrom))
            .map((standing) => ({ standing, order: Math.random() }))
            .sort((one, other) => one.order - other.order)
            .map(({ standing }) => standing)
            .find((standing) => {
                const at: Vec2 = [standing.feet[0], standing.feet[2]];
                return (
                    distanceBetween(at, body) >= fromDreamer &&
                    isWelcoming(world, standing) &&
                    world.inSight(seenFrom, at, standing.feet[1]) &&
                    !world.couldBeSeen(standing)
                );
            });
        if (standing) return standing;
    }
    return undefined;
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
export const middleOfOpening = ({ x, z }: ChunkCoordinates, side: Side, shape: EdgeShape): Vec2 | undefined => {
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

    const entrance = middleOfOpening(here, wayHere.side, wayHere.shape);
    const next = neighborOf(here, wayHere.side);
    const rooms = [
        { room: here, way: wayHere, seenFrom: body },
        ...(entrance && world.builtZone(next) ? [{ room: next, way: world.wayOn(next), seenFrom: entrance }] : []),
    ];
    const { fromOpening, fromDreamer } = statueConfig.ahead;
    for (const { room, way, seenFrom } of rooms) {
        const opening = way && middleOfOpening(room, way.side, way.shape);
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

/**
 * How it would stand where it is, turned to the opening the way on leaves its room by, if it sees that from there and it
 * lies well aside of someone at `from`, yet not so far that they would see only its back.
 */
export const turnedToWayOn = (world: StatueWorld, standing: Standing, from: Vec3): Standing | undefined => {
    const at: Vec2 = [standing.feet[0], standing.feet[2]];
    const room = chunkAt(at[0], at[1], chunkSize);
    const way = world.wayOn(room);
    const opening = way && middleOfOpening(room, way.side, way.shape);
    // From the opening to it, as its own stone would stop a look that starts where it stands.
    if (!opening || !world.inSight(opening, at, standing.feet[1])) return undefined;

    const turn = turnTowards(at, opening);
    const aside = Math.acos(Math.min(1, Math.cos(turn - turnTowards(at, [from[0], from[2]]))));
    const [least, most] = statueConfig.looksOn.aside;
    return aside >= least && aside <= most ? { ...standing, turn } : undefined;
};

/** Somewhere for the statue to stand or sit as it wishes, for someone with their feet at `from` looking along `yaw`. */
export const placeForStatue = (world: StatueWorld, wish: StatueWish, from: Vec3, yaw: number): Standing | undefined => {
    if (wish.where === 'ahead') return placeAhead(world, from);
    if (wish.where === 'beside') return placeBeside(world, from);
    return wish.seated ? seatBehind(world, from, yaw) : placeBehind(world, from, yaw, wish.between);
};
