import { Drowsiness, drowsyConfig } from '../Drowsiness';

/** The eyes of someone up for as long as there is no sleeping, a frame at a time. */
const night = () => {
    const drowsiness = new Drowsiness();
    const frames: { seconds: number; open: number; hang: number; heard: number }[] = [];
    for (let seconds = 0; !drowsiness.isAsleep; seconds += 1 / 60) {
        frames.push({ seconds, open: drowsiness.eyesOpen, hang: drowsiness.lidsHang, heard: drowsiness.heard });
        drowsiness.update(1 / 60);
    }
    return frames;
};

describe('growing drowsy at home', () => {
    test('leaves the player wide awake for a while', () => {
        for (const { open, hang, heard } of night().filter(({ seconds }) => seconds < drowsyConfig.comesOver))
            expect([open, hang, heard]).toEqual([1, 1, 1]);
    });

    test('never opens the eyes wider or lets more be heard as it goes on', () => {
        const frames = night();
        for (const [index, { hang, heard }] of frames.slice(1).entries()) {
            expect(hang).toBeLessThanOrEqual(frames[index].hang);
            expect(heard).toBeLessThanOrEqual(frames[index].heard);
        }
        const last = frames[frames.length - 1];
        expect(last.hang).toBeCloseTo(drowsyConfig.heaviest, 1);
        expect(last.heard).toBeCloseTo(drowsyConfig.quietest, 1);
    });

    test('shuts them for longer and longer, and lets the player see where they go in between', () => {
        const frames = night();
        const shutFor = (from: number, to: number) =>
            frames.filter(({ seconds, open }) => seconds >= from && seconds < to && open < 0.05).length / 60;
        const { comesOver, asleepBy } = drowsyConfig;
        const middle = (comesOver + asleepBy) / 2;
        expect(shutFor(middle, asleepBy)).toBeGreaterThan(shutFor(comesOver, middle) * 2);
        expect(shutFor(comesOver, asleepBy)).toBeLessThan((asleepBy - comesOver) / 4);
    });

    test('is over once they have slept', () => {
        const drowsiness = new Drowsiness();
        drowsiness.update(drowsyConfig.asleepBy);
        expect(drowsiness.isAsleep).toBe(true);
        drowsiness.reset();
        expect(drowsiness.isAsleep).toBe(false);
        expect(drowsiness.eyesOpen).toBe(1);
    });
});
