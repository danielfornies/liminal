import { createSharedUniforms, vectorsOf } from '../../materials/sharedUniforms';
import { WaterRipples } from '../WaterRipples';

const frame = 1 / 60;

/** The rings set so far: those with a strength, as `[x, z, start, strength]`. */
const ringsOf = (shared: ReturnType<typeof createSharedUniforms>) =>
    vectorsOf(shared.u_ripples)
        .filter((ring) => ring.w > 0)
        .map((ring) => ring.toArray());

describe('water ripples', () => {
    test('a splash rings where it went in, then where its drops fall back around it a moment later', () => {
        const shared = createSharedUniforms();
        new WaterRipples(shared).splash([2, 3], 10, 1);
        const rings = ringsOf(shared);
        expect(rings[0]).toEqual([2, 3, 10, 1]);
        expect(rings.length).toBeGreaterThan(3);
        for (const [x, z, start, strength] of rings.slice(1)) {
            expect(Math.hypot(x - 2, z - 3)).toBeGreaterThan(0.2);
            expect(start).toBeGreaterThan(10);
            expect(strength).toBeLessThan(0.5);
        }
    });

    test('the water driven ahead lags the body, and runs on when it stops', () => {
        const shared = createSharedUniforms();
        const ripples = new WaterRipples(shared);
        let seconds = 0;
        const wade = (velocity: [number, number], duration: number) => {
            for (let t = 0; t < duration; t += frame) {
                seconds += frame;
                ripples.update({ position: [0, 0], velocity, depth: 0.6 }, seconds, frame);
            }
        };
        wade([0.85, 0], 0.2);
        // Setting off, the water lags behind: nothing surges on ahead.
        expect(ringsOf(shared).every(([x]) => x < 0.3)).toBe(true);
        expect(shared.u_waderFlow.value.x).toBeGreaterThan(0.1);
        expect(shared.u_waderFlow.value.x).toBeLessThan(0.6);
        wade([0.85, 0], 3);
        expect(shared.u_waderFlow.value.x).toBeCloseTo(0.85, 2);

        const before = ringsOf(shared).length;
        const stoppedAt = seconds;
        wade([0, 0], 0.4);
        expect(shared.u_waderFlow.value.x).toBeGreaterThan(0.2);
        const surge = ringsOf(shared).find(([x, , start]) => start > stoppedAt && x > 0.3);
        expect(surge).toBeDefined();
        expect(ringsOf(shared).length).toBeGreaterThan(before);
    });

    test('settles completely once out of the water, so the shader can skip it', () => {
        const shared = createSharedUniforms();
        const ripples = new WaterRipples(shared);
        let seconds = 0;
        for (let i = 0; i < 60; i++)
            ripples.update({ position: [0, 0], velocity: [1, 0], depth: 0.5 }, (seconds += frame), frame);
        expect(shared.u_wader.value.z).toBeGreaterThan(0);
        for (let i = 0; i < 600; i++)
            ripples.update({ position: [0, 0], velocity: [1, 0], depth: 0 }, (seconds += frame), frame);
        expect(shared.u_wader.value.z).toBe(0);
        expect(Math.hypot(shared.u_waderFlow.value.x, shared.u_waderFlow.value.y)).toBeLessThan(0.01);
    });
});
