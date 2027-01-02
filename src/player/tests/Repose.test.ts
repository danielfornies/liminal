import { worldConfig } from '../../design/worldConfig';
import type { Rest } from '../../world/restingPlaces';
import { Repose } from '../Repose';

const standing = { position: [0, worldConfig.eyeHeight, 1] as [number, number, number], yaw: 0.4, pitch: -0.3 };

const rest: Rest = {
    kind: 'sit',
    eye: [0, 1.2, 0],
    yaw: Math.PI,
    turn: 1.5,
    pitch: -0.1,
    pitchRange: [-1, 1],
    standing: [0, 0, 0.8],
};

/** The difference between two angles, the short way round. */
const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

const settle = (repose: Repose) => {
    for (let step = 0; step < 600 && !repose.settled; step++) repose.advance(1 / 60);
};

/** Asks the head to turn, and gives it the time to come round. */
const turnHead = (repose: Repose, yaw: number, pitch: number) => {
    repose.look(yaw, pitch);
    for (let step = 0; step < 300; step++) repose.advance(1 / 60);
};

describe('Repose', () => {
    test('settles into the rest from where the eye stood', () => {
        const repose = new Repose(standing, rest);
        expect(repose.pose.position).toEqual(standing.position);
        expect(repose.settled).toBe(false);
        settle(repose);
        expect(repose.settled).toBe(true);
        const { position, yaw, pitch } = repose.pose;
        expect(
            Math.hypot(position[0] - rest.eye[0], position[1] - rest.eye[1], position[2] - rest.eye[2]),
        ).toBeLessThan(0.01);
        expect(Math.cos(yaw - rest.yaw)).toBeCloseTo(1);
        expect(pitch).toBeCloseTo(rest.pitch);
    });

    test('lets the head turn and tilt only as far as the body allows', () => {
        const repose = new Repose(standing, rest);
        settle(repose);
        turnHead(repose, 10, 10);
        expect(turnBetween(repose.pose.yaw, rest.yaw + rest.turn)).toBeCloseTo(0);
        expect(repose.pose.pitch).toBeCloseTo(rest.pitchRange[1]);
        turnHead(repose, -20, -20);
        expect(turnBetween(repose.pose.yaw, rest.yaw - rest.turn)).toBeCloseTo(0);
        expect(repose.pose.pitch).toBeCloseTo(rest.pitchRange[0]);
    });

    test('turns a heavier head lying down than sitting, and a little late in either', () => {
        const turnedAfter = (kind: Rest['kind'], seconds: number) => {
            const repose = new Repose(standing, { ...rest, kind });
            settle(repose);
            const from = repose.pose.yaw;
            repose.look(0.4, 0);
            for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) repose.advance(1 / 60);
            return turnBetween(from, repose.pose.yaw);
        };
        expect(turnedAfter('sit', 0.1)).toBeLessThan(turnedAfter('sit', 2) * 0.8);
        expect(turnedAfter('lie', 0.1)).toBeLessThan(turnedAfter('sit', 0.1));
        expect(turnedAfter('lie', 2)).toBeLessThan(turnedAfter('sit', 2));
    });

    test('gets up onto the standing spot, keeping the way the head was turned, smoothly', () => {
        const repose = new Repose(standing, rest);
        settle(repose);
        turnHead(repose, 0.5, 0);
        const turned = repose.pose.yaw;
        expect(turnBetween(rest.yaw, turned)).toBeGreaterThan(0.2);
        repose.rise();
        expect(repose.rising).toBe(true);
        let last = repose.pose;
        while (!repose.done) {
            repose.advance(1 / 60);
            const { position } = repose.pose;
            expect(Math.hypot(...position.map((value, axis) => value - last.position[axis]))).toBeLessThan(0.05);
            last = repose.pose;
        }
        const [x, y, z] = repose.pose.position;
        expect([x, y, z].map((value) => Math.round(value * 1000) / 1000)).toEqual([
            rest.standing[0],
            worldConfig.eyeHeight,
            rest.standing[2],
        ]);
        expect(turnBetween(repose.standing.yaw, turned)).toBeCloseTo(0);
    });

    test('sinks a little past the seat as it takes the weight, then comes to rest on it', () => {
        const repose = new Repose(standing, rest);
        let lowest = Number.POSITIVE_INFINITY;
        for (let step = 0; step < 600 && !repose.settled; step++) {
            repose.advance(1 / 60);
            lowest = Math.min(lowest, repose.pose.position[1]);
        }
        expect(lowest).toBeLessThan(rest.eye[1] - 0.01);
        expect(repose.pose.position[1]).toBeCloseTo(rest.eye[1], 1);
    });

    test('getting up, pushes down and leans forward before it rises', () => {
        const repose = new Repose(standing, rest);
        settle(repose);
        const seated = repose.pose.position;
        repose.rise();
        let lowest = Number.POSITIVE_INFINITY;
        for (let step = 0; step < 20; step++) {
            repose.advance(1 / 60);
            lowest = Math.min(lowest, repose.pose.position[1]);
        }
        expect(lowest).toBeLessThan(seated[1]);
    });
});
