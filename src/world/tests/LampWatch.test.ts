import { lampBanksRound } from '../../rendering/structureStrikes';
import type { Vec3 } from '../../types/geometry';
import { LampWatch } from '../LampWatch';

const eye: Vec3 = [72, 51, 135];

/** Every bank heard as the hour goes from one light to another in so many seconds. */
const heardFrom = (from: number, to: number, seconds: number) => {
    const watch = new LampWatch();
    const frames = seconds * 30;
    return Array.from({ length: frames + 1 }, (_, frame) =>
        watch.update(1 / 30, from + ((to - from) * frame) / frames, eye),
    ).filter((bank) => bank !== undefined);
};

describe('the great lamps in the lid', () => {
    test('are heard one bank after another as the day comes, and again as it goes', () => {
        const near = lampBanksRound(eye);
        expect(near.length).toBeGreaterThan(3);
        for (const heard of [heardFrom(0, 1, 90), heardFrom(1, 0, 90)]) {
            expect(heard.length).toBeGreaterThan(near.length / 2);
            expect(heard.length).toBeLessThanOrEqual(near.length);
        }
    });

    test('are silent while the hour stands, and when it jumps', () => {
        expect(heardFrom(0.5, 0.5, 30)).toHaveLength(0);
        expect(heardFrom(0, 1, 1)).toHaveLength(0);
    });
});
