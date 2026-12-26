import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Doorway, doorwayLight, doorwayLightConfig, lampFill, pointBeyond } from '../DoorwayLight';
import type { SeededFixture } from '../FixtureLights';

/** A door in the north wall of a hallway, the place beyond it to the north. */
const doorway: Doorway = { sill: [8, 2, -16], inwards: [0, 1] };
const dusk: Vec3 = [0.8, 0.5, 0.3];
/** Someone in the hallway, a few metres from its door. */
const inside: Vec2 = [8, -12];

const candelaAt = (light: Vec3, openness: number, eye = inside): number => {
    const spot = doorwayLight(doorway, light, openness, eye);
    return spot?.kind === 'flood' ? spot.candela : 0;
};

describe('the light through the door of a hallway', () => {
    test('comes from beyond the doorway, over its sill, and falls inwards', () => {
        const spot = doorwayLight(doorway, dusk, 1, inside);
        if (spot?.kind !== 'flood') throw new Error('no light through an open door');

        expect(spot.apex[2]).toBeLessThan(doorway.sill[2]);
        expect(spot.apex[1]).toBeGreaterThan(doorway.sill[1]);
        expect(spot.axis[2]).toBeGreaterThan(0);
        expect(spot.axis[1]).toBeLessThan(0);
        expect(Math.hypot(...spot.axis)).toBeCloseTo(1);
        expect(pointBeyond(doorway)[2]).toBeLessThan(doorway.sill[2]);
    });

    test('grows as the door opens, and is gone when it is shut or the place is dark', () => {
        expect(doorwayLight(doorway, dusk, 0, inside)).toBeUndefined();
        expect(doorwayLight(doorway, [0, 0, 0], 1, inside)).toBeUndefined();
        expect(candelaAt(dusk, 0.3)).toBeGreaterThan(0);
        expect(candelaAt(dusk, 0.3)).toBeLessThan(candelaAt(dusk, 1) * 0.3);
    });

    test('never grows past what the brightest place counts for', () => {
        const { brightest, strength } = doorwayLightConfig;
        expect(candelaAt([40, 40, 40], 1)).toBeCloseTo(brightest * strength);
    });

    test('goes as the player steps out over the sill, so the wall outside is never lit', () => {
        expect(candelaAt(dusk, 1, [8, -20])).toBe(0);
        expect(candelaAt(dusk, 1, [8, -16])).toBeCloseTo(candelaAt(dusk, 1) / 2);
    });

    test('takes the colour of the lamps beyond', () => {
        const red: SeededFixture = {
            fixture: { position: [8, 4, -19], color: 0xff0000, candela: 9, behavior: steadyLight },
            seed: 1,
        };
        const [r, g, b] = lampFill(pointBeyond(doorway), [red], 0, () => 1);
        expect(r).toBeGreaterThan(0);
        expect([g, b]).toEqual([0, 0]);
        expect(lampFill(pointBeyond(doorway), [red], 0, () => 0)).toEqual([0, 0, 0]);
    });
});
