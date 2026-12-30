import { worldConfig } from '../design/worldConfig';
import { closestOnSegment, distanceBetween } from '../shared/geometry';
import { clamp } from '../shared/math';
import { dot, plus } from '../shared/vectors';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Standing } from '../types/statue';
import type { Rail, Seat } from '../types/world';

/** How the body rests: sat up on a seat, lying back on a lounger, lying in a bed, leaning on a rail, or standing with a hand held. */
export type RestKind = 'sit' | 'recline' | 'lie' | 'lean' | 'hold';

/**
 * A way to rest and look about. The eyes settle at `eye`, the body facing `yaw` (0 looks down -z) with
 * the head free to turn `turn` radians either side of it and to tilt between the pitches `pitchRange`
 * (lowest, highest), first settling on `pitch`. Getting up, the player stands with their feet at `standing`.
 */
export type Rest = {
    kind: RestKind;
    eye: Vec3;
    yaw: number;
    turn: number;
    pitch: number;
    pitchRange: Vec2;
    standing: Vec3;
};

export const resting = {
    /** How far from the eyes a seat can be reached, in metres along the gaze. */
    reach: 2.2,
    /** How far the gaze may pass from a seat and still find it: an upright seat, or a lounger. */
    aimRadius: { upright: 0.45, reclined: 0.6, lying: 0.55 },
    /** How far above or below the feet a seat's or a rail's floor may be and still be reached. */
    floorReach: 0.3,
    /** Seated, how high the eyes are above the seat, and how far back of its middle. */
    seatedEye: { up: 0.74, back: 0.05 },
    /** Lying back, how high the eyes are above the hips, and how far back towards the head end. */
    reclinedEye: { up: 0.58, back: 0.48 },
    /** Lying down, how high the eyes are above the mattress, and how far from its middle up towards the pillow. */
    lyingEye: { up: 0.27, back: 0.72 },
    /** How far in front of a seat, or beside a lounger, one stands to sit down and gets up again. */
    standOff: { upright: 0.75, reclined: 0.75, lying: 0.42 },
    /** Leaning, how high the eyes are above the rail and how far out over it. */
    leaningEye: { up: 0.36, out: 0.1 },
    /** How near a rail one must stand, how squarely one must face it, and how far from its ends. */
    railReach: 0.95,
    railFacing: 0.5,
    railEndMargin: 0.2,
    /**
     * The hand the statue holds out (`offering`): how high it is, how far ahead of its feet and to its right, how
     * near the gaze must pass to the line from it up to the statue's face, and from how far off.
     */
    hand: { up: 1.12, ahead: 0.6, aside: 0.16, aimRadius: 0.35, reach: 1.9 },
    /** Holding it, how far before the statue one stands, how far the eyes lean in, and how far they drop. */
    holding: { apart: 1.24, lean: 0.12, drop: 0.05 },
} as const;

/** Unit vector along the floor that yaw looks along. */
const forwardOf = (yaw: number): Vec2 => [-Math.sin(yaw), -Math.cos(yaw)];

/** Unit vector to the right of the way yaw looks. */
const rightOf = (yaw: number): Vec2 => [Math.cos(yaw), -Math.sin(yaw)];

const yawAlong = ([dx, dz]: Vec2): number => Math.atan2(-dx, -dz);

/**
 * Where a ray from `origin` along the unit `direction` passes closest to the segment `from`–`to`: how far
 * along the ray (never behind it), the fraction along the segment, and the gap between them.
 */
export const rayToSegment = (
    origin: Vec3,
    direction: Vec3,
    from: Vec3,
    to: Vec3,
): { distance: number; fraction: number; gap: number } => {
    const segment: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const offset: Vec3 = [origin[0] - from[0], origin[1] - from[1], origin[2] - from[2]];
    const lengthSquared = dot(segment, segment);
    const along = dot(direction, segment);
    const ahead = dot(direction, offset);
    let fraction = 0;
    if (lengthSquared > 1e-9) {
        const denominator = lengthSquared - along * along;
        fraction = denominator > 1e-9 ? clamp((dot(segment, offset) - along * ahead) / denominator, 0, 1) : 0;
    }
    let distance = along * fraction - ahead;
    if (distance < 0) {
        distance = 0;
        fraction = lengthSquared > 1e-9 ? clamp(dot(offset, segment) / lengthSquared, 0, 1) : 0;
    }
    const onRay = plus(origin, direction, distance);
    const onSegment = plus(from, segment, fraction);
    const gap = Math.hypot(onRay[0] - onSegment[0], onRay[1] - onSegment[1], onRay[2] - onSegment[2]);
    return { distance, fraction, gap };
};

/**
 * The line a seat is aimed at by: across an upright seat's length, a little above the seat where its
 * mass is; along a lounger or a bed, from its foot to its head.
 */
const aimLine = (seat: Seat): [Vec3, Vec3] => {
    const [x, y, z] = seat.hips;
    if (seat.posture !== 'upright') {
        const [fx, fz] = forwardOf(seat.yaw);
        return [
            [x - fx * 0.6, y + 0.1, z - fz * 0.6],
            [x + fx * 0.9, y + 0.1, z + fz * 0.9],
        ];
    }
    const [rx, rz] = rightOf(seat.yaw);
    const span = seat.span;
    return [
        [x - rx * span, y + 0.15, z - rz * span],
        [x + rx * span, y + 0.15, z + rz * span],
    ];
};

/** A seat the gaze is on, and how far from its middle, across it, one would sit. */
export type AimedSeat = { seat: Seat; along: number };

/**
 * The seat the eyes look at within reach, for a body whose feet are at `feet`: the nearest along the gaze
 * that it passes close enough to, on a floor within reach of the feet.
 */
export const aimedSeat = (eye: Vec3, direction: Vec3, feet: number, seats: Iterable<Seat>): AimedSeat | undefined => {
    let best: AimedSeat | undefined;
    let bestDistance: number = resting.reach;
    for (const seat of seats) {
        if (Math.abs(seat.floor - feet) > resting.floorReach) continue;
        if (Math.hypot(seat.hips[0] - eye[0], seat.hips[2] - eye[2]) > resting.reach + seat.span + 1) continue;

        const [from, to] = aimLine(seat);
        const { distance, fraction, gap } = rayToSegment(eye, direction, from, to);
        if (gap > resting.aimRadius[seat.posture] || distance > bestDistance) continue;

        bestDistance = distance;
        best = { seat, along: seat.posture !== 'upright' ? 0 : (fraction * 2 - 1) * seat.span };
    }
    return best;
};

/**
 * Points along the floor from a body at `body` to a seat, every 15 cm, leaving out those by the body and
 * those over the seat itself: if any is blocked, a wall or a table stands between them.
 */
export const approachTo = (seat: Seat, body: Vec2): Vec2[] => {
    const [from, to] = aimLine(seat);
    const [a, b]: Vec2[] = [
        [from[0], from[2]],
        [to[0], to[2]],
    ];
    const target = closestOnSegment(body, a, b);
    const length = distanceBetween(body, target);
    const steps = Math.ceil(length / 0.15);
    // A bed is wider than any chair, and stops a body at its edge.
    const over = seat.posture === 'lying' ? seat.span + 0.15 : 0.55;
    const points: Vec2[] = [];
    for (let step = 1; step < steps; step++) {
        const t = step / steps;
        const point: Vec2 = [body[0] + (target[0] - body[0]) * t, body[1] + (target[1] - body[1]) * t];
        if (t * length > 0.35 && distanceBetween(point, closestOnSegment(point, a, b)) > over) points.push(point);
    }
    return points;
};

/**
 * Sitting on a seat, `along` metres from its middle across it, by a body standing at `body`: facing the
 * way the seat does, or on a backless seat whichever way the body came from, and getting up where one
 * would stand to sit down, in front of it or, from a lounger or a bed, beside it.
 */
export const sittingOn = ({ seat, along }: AimedSeat, body: Vec2): Rest => {
    const toBody: Vec2 = [body[0] - seat.hips[0], body[1] - seat.hips[2]];
    const facingAway = toBody[0] * forwardOf(seat.yaw)[0] + toBody[1] * forwardOf(seat.yaw)[1] < 0;
    const yaw = seat.backless && facingAway ? seat.yaw + Math.PI : seat.yaw;
    const [fx, fz] = forwardOf(yaw);
    const [rx, rz] = rightOf(yaw);
    const offset = clamp(seat.backless && facingAway ? -along : along, -seat.span, seat.span);
    const hips: Vec3 = [seat.hips[0] + rx * offset, seat.hips[1], seat.hips[2] + rz * offset];
    if (seat.posture !== 'upright') {
        const isInBed = seat.posture === 'lying';
        const { up, back } = isInBed ? resting.lyingEye : resting.reclinedEye;
        const side = toBody[0] * rx + toBody[1] * rz < 0 ? -1 : 1;
        const out = (isInBed ? seat.span + resting.standOff.lying : resting.standOff.reclined) * side;
        return {
            kind: isInBed ? 'lie' : 'recline',
            eye: [hips[0] - fx * back, hips[1] + up, hips[2] - fz * back],
            yaw,
            turn: 1.2,
            pitch: isInBed ? 0.04 : 0.08,
            pitchRange: [-0.9, 1.4],
            standing: [hips[0] + rx * out, seat.floor, hips[2] + rz * out],
        };
    }
    const { up, back } = resting.seatedEye;
    const lean = seat.backless ? 0 : back;
    const out = resting.standOff.upright;
    return {
        kind: 'sit',
        eye: [hips[0] - fx * lean, hips[1] + up, hips[2] - fz * lean],
        yaw,
        turn: 1.75,
        pitch: -0.08,
        pitchRange: [-1.2, 1.2],
        standing: [hips[0] + fx * out, seat.floor, hips[2] + fz * out],
    };
};

/** A rail to lean on, the point along it in front of the body, and the way out over it. */
export type RailAhead = { rail: Rail; point: Vec2; outward: Vec2 };

/**
 * The rail a body standing at `body` with feet at `feet`, facing `yaw`, could lean on: one on its own
 * floor, close in front of it, faced squarely enough, and not at its very end. The nearest wins.
 */
export const railAhead = (body: Vec2, feet: number, yaw: number, rails: Iterable<Rail>): RailAhead | undefined => {
    const facing = forwardOf(yaw);
    let best: RailAhead | undefined;
    let bestDistance: number = resting.railReach;
    for (const rail of rails) {
        if (Math.abs(rail.floor - feet) > resting.floorReach) continue;

        const length = distanceBetween(rail.from, rail.to);
        const along: Vec2 = [(rail.to[0] - rail.from[0]) / length, (rail.to[1] - rail.from[1]) / length];
        const reach = (body[0] - rail.from[0]) * along[0] + (body[1] - rail.from[1]) * along[1];
        if (reach < resting.railEndMargin || reach > length - resting.railEndMargin) continue;

        const point = closestOnSegment(body, rail.from, rail.to);
        const distance = distanceBetween(point, body);
        if (distance < 0.05 || distance > bestDistance) continue;

        const outward: Vec2 = [(point[0] - body[0]) / distance, (point[1] - body[1]) / distance];
        if (outward[0] * facing[0] + outward[1] * facing[1] < resting.railFacing) continue;

        bestDistance = distance;
        best = { rail, point, outward };
    }
    return best;
};

/** Leaning on a rail with the forearms on its top, the head out over it, looking down past it. */
export const leaningOn = ({ rail, point, outward }: RailAhead, body: Vec2, gazeYaw: number): Rest => {
    const { up, out } = resting.leaningEye;
    const yaw = yawAlong(outward);
    const difference = Math.atan2(Math.sin(gazeYaw - yaw), Math.cos(gazeYaw - yaw));
    return {
        kind: 'lean',
        eye: [point[0] + outward[0] * out, rail.top + up, point[1] + outward[1] * out],
        yaw: yaw + difference * 0.5,
        turn: 1.4,
        pitch: -0.4,
        pitchRange: [-1.35, 0.9],
        standing: [body[0], rail.floor, body[1]],
    };
};

/** Whether the eyes look at the hand the statue holds out, or at whoever holds it out, from within reach. */
export const isHandAimed = (eye: Vec3, direction: Vec3, { feet: [x, y, z], turn }: Standing): boolean => {
    const { up, ahead, aside, aimRadius, reach } = resting.hand;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const hand: Vec3 = [x + sin * ahead - cos * aside, y + up, z + cos * ahead + sin * aside];
    if (distanceBetween([hand[0], hand[2]], [eye[0], eye[2]]) > reach) return false;

    const { distance, gap } = rayToSegment(eye, direction, hand, [x, y + 1.6, z]);
    // From behind it, its back is in the way.
    const isBefore = (eye[0] - x) * sin + (eye[2] - z) * cos > ahead * 0.5;
    return isBefore && distance > 0 && gap <= aimRadius;
};

/** Standing before the statue with its hand in theirs, the eyes on the two hands. */
export const holdingHandOf = ({ feet: [x, y, z], turn }: Standing): Rest => {
    const { apart, lean, drop } = resting.holding;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    return {
        kind: 'hold',
        eye: [x + sin * (apart - lean), y + worldConfig.eyeHeight - drop, z + cos * (apart - lean)],
        yaw: turn,
        turn: 1.3,
        pitch: -0.3,
        pitchRange: [-1.1, 0.8],
        standing: [x + sin * apart, y, z + cos * apart],
    };
};
