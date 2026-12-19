import { drying, WetFeet } from '../WetFeet';

const walk = (feet: WetFeet, steps: number) => {
    const heard: number[] = [];
    for (let i = 0; i < steps; i++) {
        feet.update(0, 0.5);
        heard.push(feet.step(false));
    }
    return heard;
};

describe('wet feet', () => {
    test('start dry, and stay dry on dry floors', () => {
        const feet = new WetFeet();
        expect(walk(feet, 5)).toEqual([0, 0, 0, 0, 0]);
    });

    test('come out of the water soaked, and the steps after sound wet, then less and less', () => {
        const feet = new WetFeet();
        feet.update(0.6, 1 / 60);
        const heard = walk(feet, 12);
        expect(heard[0]).toBe(1);
        for (let i = 1; i < heard.length; i++) expect(heard[i]).toBeLessThanOrEqual(heard[i - 1]);
        expect(heard[11]).toBeLessThan(heard[2]);
        expect(heard[11]).toBeGreaterThan(0.3);
    });

    test('dry off entirely after a long enough walk', () => {
        const feet = new WetFeet();
        feet.update(1, 1 / 60);
        walk(feet, 80);
        expect(feet.wetness).toBe(0);
    });

    test('stay wet longer for deeper water', () => {
        const shallow = new WetFeet();
        const deep = new WetFeet();
        shallow.update(0.1, 1 / 60);
        deep.update(0.9, 1 / 60);
        const [shallowSteps, deepSteps] = [walk(shallow, 10), walk(deep, 10)];
        expect(deepSteps[9]).toBeGreaterThan(shallowSteps[9]);
    });

    test('dry slowly standing still', () => {
        const feet = new WetFeet();
        feet.update(0.5, 1 / 60);
        feet.update(0, 10);
        expect(feet.wetness).toBeGreaterThan(0.8);
        feet.update(0, drying.seconds * 5);
        expect(feet.wetness).toBe(0);
    });

    test('a puddle wets dry feet a little, and never dries soaked ones', () => {
        const feet = new WetFeet();
        expect(feet.step(true)).toBe(drying.puddle);
        const soaked = new WetFeet();
        soaked.update(0.5, 1 / 60);
        expect(soaked.step(true)).toBe(1);
    });
});
