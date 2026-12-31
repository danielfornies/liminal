import type { JourneyPlan } from '../design/journey';
import { placeOf } from '../design/journey';
import { sleepingConfig } from '../design/sleeping';
import { worldConfig } from '../design/worldConfig';
import { distanceBetween, headingOf, yawTo } from '../shared/geometry';
import { clamp, lerp } from '../shared/math';
import { SeededRandom } from '../shared/random';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Standing } from '../types/statue';
import type { ChunkCoordinates, Seat } from '../types/world';
import { chunkOfKey } from './chunkKeys';
import type { BodyGround } from './crawling';
import { hasRoomRound } from './footholds';
import { sittingOn } from './restingPlaces';

/** Somewhere to wake: in a bed, with where they get up out of it, or on the floor. */
export type PlaceToWake = { kind: 'bed'; seat: Seat; standing: Vec3 } | { kind: 'floor'; feet: Vec3 };

/** How wide a body is from its middle, in metres. */
const bodyRadius = 0.3;

/** How far ahead along the walk someone may be carried, how far short of its end, and how many rooms are tried (`sleepingConfig.carries`). */
type Carries = Pick<typeof sleepingConfig.carries, 'ahead' | 'short'> & { tries: number };

/**
 * The rooms of the way itself that sleep, or whatever else `carries` them, may take someone on to from `from`, each time in the
 * same order for the same `salt`: well ahead, and well short of the end.
 */
export const roomsAhead = (
    plan: JourneyPlan,
    from: ChunkCoordinates,
    salt: number,
    { ahead, short, tries }: Carries = sleepingConfig.carries,
): ChunkCoordinates[] => {
    const along = placeOf(plan, from)?.along;
    if (along === undefined) return [];

    const furthest = [...plan.places.values()].reduce((most, place) => Math.max(most, place.along), 0);
    const latest = furthest - Math.min(short[0], furthest * short[1]);
    const rooms = [...plan.places].flatMap(([key, place]) => {
        const away = place.along - along;
        const isAhead = away >= ahead[0] && away <= ahead[1] && place.along <= latest;
        return isAhead && place.deadEnd === undefined ? [chunkOfKey(key)] : [];
    });
    return new SeededRandom(salt).shuffle(rooms).slice(0, tries);
};

/** Whether a body can stand at `feet`, clear of everything, and dry unless it `mayBeWet`. */
const canStand = (ground: BodyGround, [x, y, z]: Vec3, mayBeWet = false): boolean => {
    const [rx, rz] = ground.resolveCircle([x, z], bodyRadius, y);
    const floor = ground.floorAt([x, z], y);
    return Math.hypot(rx - x, rz - z) < 0.02 && (mayBeWet || !floor.water) && Math.abs(floor.height - y) < 0.1;
};

/** A bed among `seats` to wake in, that `leadsOut` onto the way on from beside it; under water only if it `mayBeWet`. */
export const bedToWakeIn = (
    seats: readonly Seat[],
    ground: BodyGround,
    leadsOut: (feet: Vec3) => boolean,
    mayBeWet = false,
): PlaceToWake | undefined => {
    for (const seat of seats) {
        if (seat.posture !== 'lying' || seat.strewn) continue;

        for (const side of [1, -1]) {
            const [ax, az] = headingOf(seat.yaw + (side * Math.PI) / 2);
            const beside: Vec2 = [seat.hips[0] + ax * 2, seat.hips[2] + az * 2];
            const { standing } = sittingOn({ seat, along: 0 }, beside);
            if (canStand(ground, standing, mayBeWet) && leadsOut(standing)) return { kind: 'bed', seat, standing };
        }
    }
    return undefined;
};

/** Open floor in `room` to come round on, with room to get up all round, that `leadsOut` onto the way on; under water only if it `mayBeWet`. */
export const floorToWakeOn = (
    { x, z }: ChunkCoordinates,
    elevation: number,
    ground: BodyGround,
    leadsOut: (feet: Vec3) => boolean,
    mayBeWet = false,
): PlaceToWake | undefined => {
    const { chunkSize, bodyHeight } = worldConfig;
    for (const u of [0.5, 0.35, 0.65, 0.2, 0.8])
        for (const v of [0.5, 0.35, 0.65, 0.2, 0.8]) {
            const at: Vec2 = [(x + u) * chunkSize, (z + v) * chunkSize];
            const { height, water } = ground.floorAt(at, elevation + 1);
            const feet: Vec3 = [at[0], height, at[1]];
            const isOpen = (mayBeWet || !water) && hasRoomRound(ground, feet, bodyHeight, undefined, mayBeWet);
            if (isOpen && leadsOut(feet)) return { kind: 'floor', feet };
        }
    return undefined;
};

/** How far from where they were put down someone may come round on the bed of the sea, how far apart the spots tried are, and how wide open and how even each is, in metres. */
const openBed = { within: 7, apart: 0.7, clear: 0.45, uneven: 0.35 } as const;

/** The spot nearest `middle` on the bed of the sea to come round on, clear of whatever stands there, that `leadsOut` up the slope. */
export const bedToComeRoundOn = (
    middle: Vec2,
    landAt: (point: Vec2) => number,
    ground: BodyGround,
    leadsOut: (feet: Vec3) => boolean,
): PlaceToWake | undefined => {
    const { within, apart, clear, uneven } = openBed;
    const reach = Math.floor(within / apart);
    const steps = Array.from({ length: reach * 2 + 1 }, (_, index) => (index - reach) * apart);
    const spots = steps
        .flatMap((dx) => steps.map((dz): Vec2 => [middle[0] + dx, middle[1] + dz]))
        .sort((a, b) => distanceBetween(a, middle) - distanceBetween(b, middle));
    for (const spot of spots) {
        const { height } = ground.floorAt(spot, landAt(spot) + uneven);
        const stands = distanceBetween(ground.resolveCircle(spot, clear, height), spot) < 0.02;
        const isEven = [-clear, clear].every((aside) =>
            [
                [spot[0] + aside, spot[1]],
                [spot[0], spot[1] + aside],
            ].every(([x, z]) => Math.abs(ground.floorAt([x, z], height).height - height) < uneven),
        );
        const feet: Vec3 = [spot[0], height, spot[1]];
        if (stands && isEven && leadsOut(feet)) return { kind: 'floor', feet };
    }
    return undefined;
};

/** Points along the floor from one to another, a quarter of a metre apart at most. */
const pointsBetween = (from: Vec2, to: Vec2): Vec2[] => {
    const steps = Math.ceil(distanceBetween(from, to) / 0.25);
    return Array.from({ length: steps + 1 }, (_, index) => {
        const along = index / Math.max(1, steps);
        return [lerp(from[0], to[0], along), lerp(from[1], to[1], along)];
    });
};

/** Half a bed's length, which the chairs stand round, and metres between the spots tried for them. */
const halfBed = 1.05;
const chairPitch = 0.2;

/**
 * Where up to `count` chairs stand round the bed `seat`, turned to it, those in plainest sight from its pillow first: on open
 * floor with no wall between, and nowhere on the `way` out.
 */
export const chairsRound = (seat: Seat, count: number, way: readonly Vec3[], ground: BodyGround): Standing[] => {
    const { from, to, apart, clearOfWay } = sleepingConfig.chairs;
    const [hx, , hz] = seat.hips;
    const [fx, fz] = headingOf(seat.yaw);
    const pillow: Vec2 = [hx - fx * halfBed * 0.7, hz - fz * halfBed * 0.7];
    const reach = Math.ceil((halfBed + to) / chairPitch);
    const steps = Array.from({ length: reach * 2 + 1 }, (_, index) => (index - reach) * chairPitch);
    const spots = steps.flatMap((ahead) =>
        steps.flatMap((aside) => {
            const place = (along: number, across: number): Vec2 => [
                hx + fx * along - fz * across,
                hz + fz * along + fx * across,
            ];
            const at = place(ahead, aside);
            // How far off the edge of the bed, along it and across.
            const off: Vec2 = [Math.max(0, Math.abs(ahead) - halfBed), Math.max(0, Math.abs(aside) - seat.span)];
            const metres = Math.hypot(...off);
            if (metres < from || metres > to) return [];

            const turned = Math.abs(Math.atan2(aside, ahead + halfBed * 0.7));
            // Just off the edge of the bed, which stops a gaze itself.
            const [half, wide] = [halfBed + 0.12, seat.span + 0.12];
            const edge = place(clamp(ahead, -half, half), clamp(aside, -wide, wide));
            return [{ at, edge, near: turned + metres * 0.6 }];
        }),
    );
    const chairs: Standing[] = [];
    for (const { at, edge } of spots.sort((a, b) => a.near - b.near)) {
        if (chairs.length >= count) break;

        const feet: Vec3 = [at[0], seat.floor, at[1]];
        const isFree =
            chairs.every((other) => distanceBetween([other.feet[0], other.feet[2]], at) > apart) &&
            way.every(([x, , z]) => distanceBetween([x, z], at) > clearOfWay) &&
            canStand(ground, feet) &&
            !ground.isAnyBlocked(pointsBetween(edge, at), seat.floor + 1.2, 0.5);
        if (isFree) chairs.push({ feet, turn: yawTo(at, pillow) });
    }
    return chairs;
};
