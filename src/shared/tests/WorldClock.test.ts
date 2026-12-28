import { WorldClock } from '../WorldClock';

const sum = (steps: readonly number[]): number => steps.reduce((total, step) => total + step, 0);

/** The steps of every frame of a machine whose frames come after these gaps, in seconds. */
const stepsOver = (gaps: readonly number[]): number[][] => {
    const clock = new WorldClock();
    return gaps.map((gap) => clock.stepsOver(gap));
};

describe('the time of the world', () => {
    test.each([60, 30, 15, 10, 6])('is that of the clock at %i pictures a second', (rate) => {
        const steps = stepsOver(new Array<number>(rate * 10).fill(1 / rate));
        expect(sum(steps.flat())).toBeCloseTo(10, 0);
        expect(Math.max(...steps.flat())).toBeLessThanOrEqual(0.05 + 1e-9);
    });

    test('goes on by one step a frame at thirty pictures a second or more', () => {
        for (const gap of [1 / 144, 1 / 60, 1 / 30])
            expect(stepsOver(new Array<number>(20).fill(gap)).at(-1)).toEqual([gap]);
    });

    test('does not jump after one long frame, nor after a page put away', () => {
        for (const long of [0.2, 0.6, 3600]) {
            const steps = stepsOver([...new Array<number>(10).fill(1 / 60), long, 1 / 60]);
            expect(sum(steps[10])).toBeCloseTo(0.05);
            expect(steps[11]).toEqual([1 / 60]);
        }
    });

    test('slows down with the pictures where they come too slowly to be made up for', () => {
        expect(sum(stepsOver(new Array<number>(10).fill(1)).at(-1) ?? [])).toBeCloseTo(0.2);
    });

    test('stands still where no time went by', () => {
        expect(stepsOver([0])).toEqual([[0]]);
    });
});
