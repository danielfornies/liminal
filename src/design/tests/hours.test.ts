import { dayLength, firstSecond, hourAt, hourKept, hourNames } from '../hours';

const seconds = Array.from({ length: Math.floor(dayLength) }, (_, second) => second);

describe('the hours of the dream', () => {
    test('go round without a jump, noon to noon', () => {
        for (const second of seconds) {
            const [now, next] = [hourAt(second).light, hourAt(second + 1).light];
            for (const part of ['sun', 'fill', 'haze', 'zenith', 'glow'] as const)
                now[part].forEach((value, index) => expect(Math.abs(next[part][index] - value)).toBeLessThan(0.05));
        }
    });

    test('the sun is out of the sky while it crosses from where it sets to where it rises', () => {
        const crossings = seconds.filter((second) => hourAt(second).rising !== hourAt(second + 1).rising);
        const risesAt = crossings.filter((second) => hourAt(second + 1).rising);
        expect(risesAt).toHaveLength(1);
        for (const second of risesAt) expect(Math.max(...hourAt(second).light.sun)).toBeLessThan(0.06);
    });

    test('each named hour is what it is called', () => {
        expect(hourAt(hourNames.day).light.elevation).toBeGreaterThan(50);
        expect(hourAt(hourNames.gold).light.elevation).toBeCloseTo(15);
        expect(hourAt(hourNames.sunset).light.elevation).toBeLessThan(5);
        expect(Math.max(...hourAt(hourNames.dusk).light.sun)).toBe(0);
        expect(hourAt(hourNames.night).light.stars).toBeGreaterThan(1);
        expect(hourAt(hourNames.dawn).rising).toBe(true);
        expect(hourAt(hourNames.morning).light.elevation).toBeCloseTo(5);
    });

    test('a place that keeps none stays at its own time, and a walk begins by day', () => {
        expect(hourKept(hourAt(hourNames.night).light, 0)).toEqual(hourAt(0).light);
        for (let seed = 0; seed < 40; seed++) expect(hourAt(firstSecond(seed)).light.fill).toEqual([1, 1, 1]);
    });
});
