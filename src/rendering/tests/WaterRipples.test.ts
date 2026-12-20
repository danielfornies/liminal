import { createSharedUniforms } from '../../materials/sharedUniforms';
import { WaterRipples } from '../WaterRipples';

const frame = 1 / 60;

describe('water ripples', () => {
    test('a fall punches a hole where it went in, then a jet falls back into it and drops around it', () => {
        const ripples = new WaterRipples(createSharedUniforms());
        ripples.splash([2, 3], 10, 1);
        const [hole, ...early] = ripples.due(10, 16);
        expect(hole.position).toEqual([2, 3]);
        expect(hole.height).toBeLessThan(-0.03);
        expect(hole.radius).toBeGreaterThan(0.3);
        expect(early).toEqual([]);

        const later = ripples.due(12, 16);
        const jet = later.find(({ position: [x, z] }) => x === 2 && z === 3);
        expect(jet?.radius).toBeLessThan(hole.radius);
        const drops = later.filter((impulse) => impulse !== jet);
        expect(drops.length).toBeGreaterThan(5);
        for (const { position, height } of drops) {
            expect(Math.hypot(position[0] - 2, position[1] - 3)).toBeGreaterThan(hole.radius);
            expect(Math.abs(height)).toBeLessThan(Math.abs(hole.height) / 4);
        }
        expect(ripples.due(20, 16)).toEqual([]);
    });

    test('hands the water its dips oldest first, no more than it takes in a frame', () => {
        const ripples = new WaterRipples(createSharedUniforms());
        for (let i = 0; i < 5; i++) ripples.add([i, 0], 1 + i * 0.01, 1);
        expect(ripples.due(2, 3).map(({ position }) => position[0])).toEqual([0, 1, 2]);
        expect(ripples.due(2, 3).map(({ position }) => position[0])).toEqual([3, 4]);
    });

    test('the body pushes the water while wading, and settles completely once out of it', () => {
        const shared = createSharedUniforms();
        const ripples = new WaterRipples(shared);
        let seconds = 0;
        let body = ripples.update({ position: [0, 0], velocity: [1, 0], depth: 0.5 }, seconds, frame);
        for (let i = 0; i < 60; i++)
            body = ripples.update({ position: [0, 0], velocity: [1, 0], depth: 0.5 }, (seconds += frame), frame);
        expect(body.velocity).toEqual([1, 0]);
        expect(body.amount).toBeGreaterThan(0.5);
        expect(shared.u_wader.value.z).toBeGreaterThan(0);
        for (let i = 0; i < 600; i++)
            body = ripples.update({ position: [0, 0], velocity: [1, 0], depth: 0 }, (seconds += frame), frame);
        expect(body.amount).toBe(0);
        expect(body.velocity).toEqual([0, 0]);
        expect(shared.u_wader.value.z).toBe(0);
    });

    test('a body standing still in the water stirs it now and then', () => {
        const ripples = new WaterRipples(createSharedUniforms());
        let seconds = 0;
        for (let i = 0; i < 600; i++)
            ripples.update({ position: [0, 0], velocity: [0, 0], depth: 0.6 }, (seconds += frame), frame);
        const stirs = ripples.due(seconds, 16);
        expect(stirs.length).toBeGreaterThanOrEqual(3);
        expect(stirs.length).toBeLessThanOrEqual(5);
    });
});
