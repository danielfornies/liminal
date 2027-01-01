import { Vector3 } from 'three';
import { dayLength, hourNames } from '../../design/hours';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { DayClock, type HoursKept } from '../DayClock';

const frame = 1 / 30;
const keepsAll: HoursKept = { keeps: 1, gold: 0, overhead: 0 };
const keepsNone: HoursKept = { keeps: 0, gold: 0, overhead: 0 };
/** A garden, where the evening stays. */
const staysGold: HoursKept = { keeps: 0, gold: 1, overhead: 0 };
/** A canyon, which the light only ever falls straight into. */
const fallsStraight: HoursKept = { keeps: 1, gold: 0, overhead: 1 };

const clockAt = (heldAt?: number, places = keepsAll) => {
    const shared = createSharedUniforms();
    const clock = new DayClock(shared, 7, [0, 1], heldAt);
    clock.update(frame, places, true);
    return { shared, clock };
};

/** Runs `clock` for `seconds`, and gives the most its light turned in one frame while any of it showed, in radians. */
const largestTurn = ({ shared, clock }: ReturnType<typeof clockAt>, seconds: number, places: HoursKept): number => {
    const before = new Vector3();
    let largest = 0;
    for (let at = 0; at < seconds; at += frame) {
        before.copy(clock.shining);
        const shone = Math.max(...shared.u_hourSun.value.toArray());
        clock.update(frame, places);
        if (shone > 0.03) largest = Math.max(largest, before.angleTo(clock.shining));
    }
    return largest;
};

describe('the clock of the open places', () => {
    test('turns the light a little every frame all day and night, and never at a leap', () => {
        const largest = largestTurn(clockAt(), dayLength, keepsAll);
        expect(largest).toBeGreaterThan(0);
        expect(largest).toBeLessThan(0.0003);
    });

    test('never lights the ground from beneath', () => {
        const { clock } = clockAt();
        for (let second = 0; second < dayLength; second++) {
            clock.update(1, keepsAll);
            expect(clock.shining.y).toBeGreaterThan(0);
        }
    });

    test('has the moon up by night, and the sun by day', () => {
        const [night, day] = [clockAt(hourNames.night + 60), clockAt(hourNames.day)];
        expect(night.shared.u_moon.value).toBeCloseTo(1);
        expect(night.shared.u_sunDirection.value.y).toBeGreaterThan(0.2);
        expect(day.shared.u_moon.value).toBe(0);
    });

    test('veils the light before it comes from elsewhere, on the way into a place that keeps no hours', () => {
        const there = clockAt(hourNames.gold);
        expect(largestTurn(there, 20, keepsNone)).toBe(0);
        expect(there.clock.shining.y).toBeCloseTo(0.88, 1);
        expect(there.shared.u_hourSun.value.x).toBeCloseTo(1, 1);
    });

    test('has the light fall straight into a canyon, from the sun by day and the moon by night, and no other way', () => {
        for (const hour of [hourNames.day, hourNames.night + 60]) {
            const { shared, clock } = clockAt(hour, fallsStraight);
            expect(clock.shining.y).toBeCloseTo(0.88, 1);
            expect(shared.u_moon.value).toBeCloseTo(hour === hourNames.day ? 0 : 1);
            expect(Math.max(...shared.u_hourSun.value.toArray())).toBeGreaterThan(0.5);
        }
        for (const hour of [hourNames.sunset, hourNames.dusk, hourNames.twilight])
            expect(Math.max(...clockAt(hour, fallsStraight).shared.u_hourSun.value.toArray())).toBe(0);
    });

    test('never turns the light in a canyon while it shows, all day and night', () => {
        expect(largestTurn(clockAt(undefined, fallsStraight), dayLength, fallsStraight)).toBe(0);
    });

    test('leaves the sun low over a garden at any hour, on the side it sets', () => {
        for (const hour of Object.values(hourNames)) {
            const { shared, clock } = clockAt(hour, staysGold);
            expect(clock.shining.y).toBeCloseTo(0.39, 1);
            expect(clock.shining.z).toBeGreaterThan(0.5);
            expect(shared.u_moon.value).toBe(0);
            expect(shared.u_hourSun.value.x).toBeGreaterThan(1);
        }
    });

    test('goes on from the evening of a garden on the way out of it, at whatever hour it was entered', () => {
        for (const waited of [0, 300, 700]) {
            const garden = clockAt();
            for (let second = 0; second < waited; second++) garden.clock.update(1, keepsAll);
            for (let at = 0; at < 40; at += frame) garden.clock.update(frame, staysGold);
            const evening = garden.shared.u_hourFill.value.clone();
            expect(largestTurn(garden, 20, keepsAll)).toBeLessThan(0.02);
            expect(garden.shared.u_hourFill.value.distanceTo(evening)).toBeLessThan(0.15);
            expect(garden.shared.u_hourSun.value.x).toBeGreaterThan(0.9);
        }
    });

    test('veils the moon before the evening of a garden comes up', () => {
        const garden = clockAt(hourNames.night + 60);
        expect(largestTurn(garden, 20, staysGold)).toBe(0);
        expect(garden.shared.u_moon.value).toBe(0);
        expect(garden.shared.u_hourSun.value.x).toBeGreaterThan(1.1);
    });
});
