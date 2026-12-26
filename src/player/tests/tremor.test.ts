import { describe, expect, test } from 'vitest';
import type { Jolt } from '../../types/machinery';
import { tremorAt, tremorConfig } from '../tremor';

const press = (x: number): Jolt => ({ position: [x, 0, 0], rate: 0.2, phase: 0, weight: 1 });
/** The furthest the eye is thrown over one turn of a press `x` metres off, `from` seconds after its blow. */
const furthest = (jolts: readonly Jolt[], from = 0) =>
    Math.max(
        ...Array.from({ length: 400 }, (_, step) =>
            Math.max(...tremorAt(jolts, [0, 0, 0], from + (step / 400) * (5 - from)).map(Math.abs)),
        ),
    );

describe('the ground shaking under a heavy blow', () => {
    test('is felt beside a press, less far from it, and not at all across the yard', () => {
        expect(furthest([press(2)])).toBeGreaterThan(0.002);
        expect(furthest([press(8)])).toBeLessThan(furthest([press(2)]) / 2);
        expect(furthest([press(30)])).toBe(0);
    });

    test('has died away long before the next', () => {
        expect(furthest([press(2)], 1.5)).toBeLessThan(0.0001);
    });

    test('never throws the eye far, however many land at once', () => {
        expect(furthest(Array.from({ length: 40 }, () => press(1)))).toBeLessThanOrEqual(tremorConfig.most);
    });
});
