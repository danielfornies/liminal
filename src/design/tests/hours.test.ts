import { dayLength, firstSecond, hourAt, hourKept, hourNames, moonWay, type SkyBody, skyBodyAt } from '../hours';

const seconds = Array.from({ length: Math.floor(dayLength) }, (_, second) => second);

const heightOf = (body: SkyBody): number => (body.body === 'sun' ? body.elevation : Number.NaN);

describe('the hours of the dream', () => {
    test('go round without a jump, noon to noon', () => {
        for (const second of seconds) {
            const [now, next] = [hourAt(second).light, hourAt(second + 1).light];
            for (const part of ['sun', 'fill', 'haze', 'zenith', 'glow', 'blush', 'rays'] as const)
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
        expect(heightOf(skyBodyAt(hourNames.day))).toBeGreaterThan(35);
        expect(heightOf(skyBodyAt(hourNames.gold))).toBeCloseTo(18);
        expect(heightOf(skyBodyAt(hourNames.sunset))).toBeLessThan(5);
        expect(Math.max(...hourAt(hourNames.dusk).light.sun)).toBe(0);
        expect(hourAt(hourNames.night).light.stars).toBeGreaterThan(1);
        expect(skyBodyAt(hourNames.night).body).toBe('moon');
        expect(hourAt(hourNames.dawn).rising).toBe(true);
        expect(heightOf(skyBodyAt(hourNames.morning))).toBeCloseTo(3.5);
    });

    test('the sun never stands still nor leaps, but goes up to noon and down again', () => {
        const byDay = seconds.filter((second) => second < hourNames.dusk - 1 || second >= hourNames.morning);
        for (const second of byDay) {
            const moves = heightOf(skyBodyAt(second + 1)) - heightOf(skyBodyAt(second));
            expect(Math.abs(moves)).toBeLessThan(0.3);
            const isClimbing = second < 170 || second >= hourNames.morning;
            expect(isClimbing ? moves : -moves).toBeGreaterThan(0);
        }
    });

    test('the moon and the sun change places while neither shines', () => {
        for (const second of [moonWay.rises, moonWay.sets]) expect(hourAt(second).light.sun).toEqual([0, 0, 0]);
    });

    test('no rays fan out while the moon and the sun change places, or they would leap across the sky', () => {
        for (const second of [moonWay.rises, moonWay.sets]) expect(hourAt(second).light.rays).toEqual([0, 0, 0]);
    });

    test('the evening burns red, and neither the day nor the night does', () => {
        for (const hour of ['gold', 'sunset', 'dusk', 'twilight', 'dawn', 'morning'] as const) {
            const [red, green, blue] = hourAt(hourNames[hour]).light.glow;
            expect(red).toBeGreaterThan(green * 2);
            expect(green).toBeGreaterThan(blue);
        }
        for (const hour of ['day', 'night'] as const) {
            const { glow, blush, rays, wisps, vivid } = hourAt(hourNames[hour]).light;
            expect([...glow, ...blush, ...rays, wisps, vivid].every((amount) => amount === 0)).toBe(true);
        }
    });

    test('the heat of the day is gone by night', () => {
        expect(hourAt(hourNames.day).light.heat).toBe(1);
        expect(hourAt(hourNames.night).light.heat).toBe(0);
    });

    test('a place that keeps none stays at its own time, and a walk begins by day', () => {
        expect(hourKept(hourAt(hourNames.night).light, 0)).toEqual(hourAt(0).light);
        for (let seed = 0; seed < 40; seed++) expect(hourAt(firstSecond(seed)).light.fill).toEqual([1, 1, 1]);
    });
});
