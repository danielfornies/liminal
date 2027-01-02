import { Uncovering } from '../Uncovering';

/** Walks straight on into the place, `depth` rooms from its border all the way, and returns what is made out at each metre. */
const walkIn = (uncovering: Uncovering, metres: number, depth = 1) =>
    Array.from({ length: metres }, (_, along) => uncovering.update(1, [along, 0], depth));

describe('the vastness of the megastructure', () => {
    test('is hidden at its border and comes out step by step on the way in', () => {
        const uncovering = new Uncovering();
        expect(uncovering.update(1, [0, 0], undefined)).toBe(0);
        const shown = walkIn(uncovering, 200);
        expect(shown[10]).toBeLessThan(0.05);
        for (let along = 1; along < shown.length; along++) {
            expect(shown[along]).toBeGreaterThanOrEqual(shown[along - 1]);
            expect(shown[along] - shown[along - 1]).toBeLessThan(0.05);
        }
        expect(shown.at(-1)).toBeGreaterThan(0.95);
    });

    test('shows at once to whoever wakes in its heart', () => {
        expect(new Uncovering().update(1, [500, 500], 4)).toBe(1);
    });

    test('closes again behind whoever leaves', () => {
        const uncovering = new Uncovering();
        walkIn(uncovering, 200);
        for (let second = 0; second < 60; second++) uncovering.update(1, [200, 0], undefined);
        expect(uncovering.update(1, [200, 0], 1)).toBeLessThan(0.01);
    });
});
