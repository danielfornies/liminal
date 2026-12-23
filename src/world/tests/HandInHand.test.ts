import { expect, test } from 'vitest';
import { statueConfig } from '../../design/dreamerStatue';
import type { Vec3 } from '../../types/geometry';
import { HandInHand } from '../HandInHand';
import { holdingHandOf, isHandAimed } from '../restingPlaces';

const { holds, quietens, returns } = statueConfig.hand;

test('the place falls quiet while the hand is held, and comes back slowly', () => {
    const hand = new HandInHand();
    const run = (seconds: number, holding: boolean) => {
        for (let t = 0; t < seconds; t += 0.05) hand.update(0.05, holding);
    };
    run(holds / 2, true);
    expect(hand.isTaken).toBe(false);
    expect(hand.holds).toBe(true);
    run(quietens + holds, true);
    expect(hand.isTaken).toBe(true);
    expect(hand.quiet).toBe(1);
    run(returns / 2, false);
    expect(hand.isTaken).toBe(false);
    expect(hand.quiet).toBeGreaterThan(0.3);
    expect(hand.holds).toBe(true);
    run(returns, false);
    expect(hand.quiet).toBe(0);
    expect(hand.holds).toBe(false);
});

test('the hand is offered to someone looking at it from before the statue, within reach', () => {
    const statue = { feet: [0, 0, 0] as Vec3, turn: 0 };
    const looking = (eye: Vec3, at: Vec3): [Vec3, Vec3] => {
        const to = eye.map((value, axis) => at[axis] - value);
        const length = Math.hypot(...to);
        return [eye, to.map((value) => value / length) as Vec3];
    };
    const hand: Vec3 = [-0.16, 1.12, 0.6];
    expect(isHandAimed(...looking([0, 1.62, 1.8], hand), statue)).toBe(true);
    expect(isHandAimed(...looking([0, 1.62, 1.8], [0, 1.6, 0]), statue)).toBe(true);
    expect(isHandAimed(...looking([0, 1.62, 4], hand), statue)).toBe(false);
    expect(isHandAimed(...looking([0, 1.62, 1.8], [3, 1.6, 0]), statue)).toBe(false);
    expect(isHandAimed(...looking([0, 1.62, -1], hand), statue)).toBe(false);
    const { eye, yaw, standing } = holdingHandOf(statue);
    expect(standing[2]).toBeGreaterThan(0.7);
    // It faces the statue: yaw 0 looks along -z.
    expect(eye[2]).toBeGreaterThan(0.6);
    expect(yaw).toBe(0);
});
