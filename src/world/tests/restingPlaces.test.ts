import type { Vec2, Vec3 } from '../../types/geometry';
import type { Rail, Seat } from '../../types/world';
import { aimedSeat, approachTo, leaningOn, railAhead, rayToSegment, sittingOn } from '../restingPlaces';

/** A unit vector from `from` towards `to`. */
const toward = (from: Vec3, to: Vec3): Vec3 => {
    const delta: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const length = Math.hypot(...delta);
    return [delta[0] / length, delta[1] / length, delta[2] / length];
};

/** A chair at the origin facing +z (yaw π), with its seat at 0.47 m. */
const chair: Seat = { hips: [0, 0.47, 0], yaw: Math.PI, span: 0, posture: 'upright', backless: false, floor: 0 };

/** A backless bench along x at z = 4, facing -z (yaw 0), 1.8 m long. */
const bench: Seat = { hips: [0, 0.43, 4], yaw: 0, span: 0.6, posture: 'upright', backless: true, floor: 0 };

/** A railing along x at z = -2, its top at 1 m. */
const rail: Rail = { from: [-3, -2], to: [3, -2], floor: 0, top: 1 };

const eyeAt = (x: number, z: number, feet = 0): Vec3 => [x, feet + 1.62, z];

describe('rayToSegment', () => {
    test('finds where a ray crosses a segment', () => {
        const hit = rayToSegment([0, 0, 0], [1, 0, 0], [2, -1, 0], [2, 1, 0]);
        expect(hit.distance).toBeCloseTo(2);
        expect(hit.fraction).toBeCloseTo(0.5);
        expect(hit.gap).toBeCloseTo(0);
    });

    test('measures the gap to a segment the ray passes by, and never looks behind', () => {
        const passing = rayToSegment([0, 0, 0], [1, 0, 0], [3, 0.5, -1], [3, 0.5, 1]);
        expect(passing.gap).toBeCloseTo(0.5);
        const behind = rayToSegment([0, 0, 0], [1, 0, 0], [-2, 0, 0], [-2, 0, 1]);
        expect(behind.distance).toBe(0);
        expect(behind.gap).toBeCloseTo(2);
    });
});

describe('seats', () => {
    test('a chair looked at within reach is offered; one looked away from is not', () => {
        const eye = eyeAt(0, 1.4);
        expect(aimedSeat(eye, toward(eye, [0, 0.6, 0]), 0, [chair])?.seat).toBe(chair);
        expect(aimedSeat(eye, [0, 0, 1], 0, [chair])).toBeUndefined();
    });

    test('a chair out of reach, or on another floor, is not offered', () => {
        const far = eyeAt(0, 4);
        expect(aimedSeat(far, toward(far, [0, 0.6, 0]), 0, [chair])).toBeUndefined();
        const below = eyeAt(0, 1.4, 3);
        expect(aimedSeat(below, toward(below, [0, 0.6, 0]), 3, [chair])).toBeUndefined();
    });

    test('of two seats in the gaze, the nearer is offered', () => {
        const nearer: Seat = { ...chair, hips: [0, 0.47, 1] };
        const eye = eyeAt(0, 2);
        expect(aimedSeat(eye, toward(eye, [0, 0.55, 0]), 0, [chair, nearer])?.seat).toBe(nearer);
    });

    test('sitting on a chair faces its way, eyes at seated height, and gets up in front of it', () => {
        const eye = eyeAt(0.3, 1.2);
        const aimed = aimedSeat(eye, toward(eye, [0, 0.6, 0]), 0, [chair]);
        if (!aimed) throw new Error('no seat');
        const rest = sittingOn(aimed, [0.3, 1.2]);
        expect(rest.kind).toBe('sit');
        expect(rest.yaw).toBeCloseTo(Math.PI);
        expect(rest.eye[1]).toBeGreaterThan(1.1);
        expect(rest.eye[1]).toBeLessThan(1.3);
        expect(rest.standing[2]).toBeGreaterThan(0.5);
    });

    test('a backless bench is sat on facing the side one came from, where one looked along it', () => {
        const eye = eyeAt(0.5, 5.2);
        const aimed = aimedSeat(eye, toward(eye, [0.5, 0.58, 4]), 0, [bench]);
        if (!aimed) throw new Error('no seat');
        expect(aimed.along).toBeGreaterThan(0.3);
        const rest = sittingOn(aimed, [0.5, 5.2]);
        expect(Math.cos(rest.yaw)).toBeCloseTo(-1);
        expect(rest.eye[0]).toBeCloseTo(0.5, 1);
        expect(rest.standing[2]).toBeGreaterThan(4.5);
    });

    test('lying back on a lounger puts the eyes low, towards its head end, getting up beside it', () => {
        const lounger: Seat = { ...chair, hips: [0, 0.3, 0], posture: 'reclined' };
        const eye = eyeAt(1, 0.5);
        const aimed = aimedSeat(eye, toward(eye, [0, 0.4, 0.2]), 0, [lounger]);
        if (!aimed) throw new Error('no seat');
        const rest = sittingOn(aimed, [1, 0.5]);
        expect(rest.kind).toBe('recline');
        expect(rest.eye[1]).toBeLessThan(1);
        expect(rest.eye[2]).toBeLessThan(0);
        expect(rest.standing[0]).toBeGreaterThan(0.5);
    });

    test('the way up to a seat leaves out the seat itself', () => {
        const points = approachTo(chair, [0, 3]);
        expect(points.length).toBeGreaterThan(5);
        expect(points.every(([, z]) => z > 0.5 && z < 2.7)).toBe(true);
    });
});

describe('rails', () => {
    const facingRail = 0;
    const body: Vec2 = [0.5, -1.4];

    test('a rail close in front, faced squarely, can be leant on', () => {
        expect(railAhead(body, 0, facingRail, [rail])?.rail).toBe(rail);
    });

    test('a rail behind, too far, at its very end or on another floor cannot', () => {
        expect(railAhead(body, 0, Math.PI, [rail])).toBeUndefined();
        expect(railAhead([0.5, 0], 0, facingRail, [rail])).toBeUndefined();
        expect(railAhead([2.95, -1.4], 0, facingRail, [rail])).toBeUndefined();
        expect(railAhead(body, 2.5, facingRail, [rail])).toBeUndefined();
    });

    test('leaning puts the head out over the rail, looking down past it, and stands back where one was', () => {
        const ahead = railAhead(body, 0, facingRail, [rail]);
        if (!ahead) throw new Error('no rail');
        const rest = leaningOn(ahead, body, facingRail);
        expect(rest.eye[2]).toBeLessThan(-2);
        expect(rest.eye[1]).toBeGreaterThan(rail.top);
        expect(rest.pitch).toBeLessThan(0);
        expect(rest.standing).toEqual([body[0], 0, body[1]]);
    });
});
