import { Vector3 } from 'three';
import { dayLength, hourNames } from '../../design/hours';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { DayClock } from '../DayClock';

const frame = 1 / 30;

const clockAt = (heldAt?: number) => {
    const shared = createSharedUniforms();
    const clock = new DayClock(shared, 7, [0, 1], heldAt);
    clock.update(frame, 1, true);
    return { shared, clock };
};

/** Runs `clock` for `seconds`, and gives the most its light turned in one frame while any of it showed, in radians. */
const largestTurn = ({ shared, clock }: ReturnType<typeof clockAt>, seconds: number, keeps: number): number => {
    const before = new Vector3();
    let largest = 0;
    for (let at = 0; at < seconds; at += frame) {
        before.copy(clock.shining);
        const shone = Math.max(...shared.u_hourSun.value.toArray());
        clock.update(frame, keeps);
        if (shone > 0.03) largest = Math.max(largest, before.angleTo(clock.shining));
    }
    return largest;
};

describe('the clock of the open places', () => {
    test('turns the light a little every frame all day and night, and never at a leap', () => {
        const largest = largestTurn(clockAt(), dayLength, 1);
        expect(largest).toBeGreaterThan(0);
        expect(largest).toBeLessThan(0.0003);
    });

    test('never lights the ground from beneath', () => {
        const { clock } = clockAt();
        for (let second = 0; second < dayLength; second++) {
            clock.update(1, 1);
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
        expect(largestTurn(there, 20, 0)).toBe(0);
        expect(there.clock.shining.y).toBeCloseTo(0.88, 1);
        expect(there.shared.u_hourSun.value.x).toBeCloseTo(1, 1);
    });
});
