import { Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { zones } from '../../design/zones';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { steadyLight } from '../../types/lights';
import type { LightFixture, ZoneId } from '../../types/world';
import { ambientOf, lampLight, lampsOn, StatueEyes } from '../StatueEyes';

const lamp = (position: LightFixture['position']): { fixture: LightFixture; seed: number } => ({
    fixture: { position, color: 0xffffff, candela: 12, behavior: steadyLight },
    seed: 1,
});
const face: [number, number, number] = [0, 1.6, 0];

describe('the eyes of the statue', () => {
    /** How far they are open after `seconds` of being `lit` so brightly. */
    const eyes = () => {
        const drawn = new StatueEyes(createSharedUniforms(), 0);
        drawn.settle([
            [0, 1.6, 0.1],
            [0.06, 1.6, 0.1],
        ]);
        const wait = (seconds: number, lit: number): boolean => {
            for (let i = 0; i < seconds * 20; i++) drawn.update(0.05, lit, new Vector3(0, 1.6, 4));
            return drawn.group.visible;
        };
        return { wait };
    };

    test('open in the dark, slowly, and shut at once in the light', () => {
        const { wait } = eyes();
        expect(wait(0.04, 0.05)).toBe(false);
        expect(wait(3, 0.05)).toBe(true);
        expect(wait(0.5, 2)).toBe(false);
    });

    test('never show where it is lit', () => {
        expect(eyes().wait(10, 1)).toBe(false);
    });
});

describe('the light on the statue', () => {
    test('is far less from a lamp far off, behind a wall or gone out', () => {
        const near = lampsOn(face, [lamp([0, 3, 2])], () => true);
        const far = lampsOn(face, [lamp([0, 3, 9])], () => true);
        const lit = (lamps: typeof near, power = 1) => lampLight(lamps, 0, () => power);
        expect(lit(near)).toBeGreaterThan(1);
        expect(lit(far)).toBeLessThan(lit(near) / 5);
        expect(lit(near, 0)).toBe(0);
        expect(lampsOn(face, [lamp([0, 3, 2])], () => false)).toEqual([]);
    });

    test('is little in a place left to the night, and enough by day', () => {
        const light = (zone: ZoneId) => ambientOf(zones[zone].atmosphere, zones[zone].enclosure === 'outdoor');
        for (const zone of ['catacombs', 'street', 'forest', 'sewer'] as const) expect(light(zone)).toBeLessThan(0.3);
        for (const zone of ['meadow', 'desert', 'realBedroom'] as const) expect(light(zone)).toBeGreaterThan(0.75);
    });
});
