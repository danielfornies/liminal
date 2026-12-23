import { describe, expect, test } from 'vitest';
import { dreamerStatue } from '../../construction/props/dreamer/statue';
import { swingToward } from '../../shared/doorMath';
import type { Door } from '../../types/doors';
import type { Vec2 } from '../../types/geometry';
import { atHandle, placeAtDoor } from '../doorPlaces';
import type { StatueWorld } from '../statuePlaces';

/** A door a metre wide in a wall along x at z 8, opening into the room at +z, hinged at one end or the other. */
const door = (hingeAtStart: boolean): Door => {
    const closed: Vec2 = hingeAtStart ? [1, 0] : [-1, 0];
    const normal: Vec2 = [0, 1];
    const leaf = { hinge: [hingeAtStart ? 7.5 : 8.5, 8] as Vec2, closed, width: 0.99 };
    return {
        key: 'door',
        style: 'metal',
        motion: 'swing',
        leaves: [{ ...leaf, swing: swingToward(closed, normal), maxAngle: 1.6, travel: 0 }],
        height: 2.1,
        thickness: 0.05,
        bottom: 0,
        center: [8, 7.9],
        normal,
        halfWidth: 0.5,
        initial: 0,
    };
};

const hall: StatueWorld = {
    physics: {
        floorAt: () => ({ height: 0 }) as ReturnType<StatueWorld['physics']['floorAt']>,
        isAnyBlocked: () => false,
    },
    around: () => [],
    builtZone: () => 'office',
    wayOn: () => undefined,
    inSight: () => true,
    couldBeSeen: () => false,
};

describe.each([true, false])('the statue at a door hinged at its start: %s', (hingeAtStart) => {
    test.each([
        ['in the room it opens into', 16],
        ['on the other side', 0],
    ] as const)('has its hand on the handle, beside the doorway, %s', (_, z) => {
        const hung = door(hingeAtStart);
        const found = atHandle(hung, [8, z]);
        expect(found).toBeDefined();
        if (!found) return;

        const { feet, turn } = found.standing;
        expect(Math.sign(feet[2] - 8)).toBe(Math.sign(z - 8));
        expect(Math.abs(feet[0] - 8)).toBeGreaterThan(hung.halfWidth + 0.3);
        const face = z > 8 ? 8 : 7.95;
        const handle = [hingeAtStart ? 8.4 : 7.6, 1, face + Math.sign(z - 8) * 0.055];
        const { positions } = dreamerStatue(found.pose).corners;
        let [nearest, through] = [Number.POSITIVE_INFINITY, 0];
        for (let index = 0; index < positions.length; index += 3) {
            const [x, y, ahead] = positions.subarray(index, index + 3);
            const at = [
                feet[0] + x * Math.cos(turn) + ahead * Math.sin(turn),
                y,
                feet[2] - x * Math.sin(turn) + ahead * Math.cos(turn),
            ];
            nearest = Math.min(nearest, Math.hypot(at[0] - handle[0], at[1] - handle[1], at[2] - handle[2]));
            through = Math.max(through, (face - at[2]) * Math.sign(z - 8));
        }
        expect(nearest).toBeLessThan(0.05);
        // Its fingers may reach round the handle, and no further than the face of the door.
        expect(through).toBeLessThan(0.02);
    });
});

describe('a place at a door', () => {
    test('is found only out of view, and neither too near nor too far', () => {
        expect(placeAtDoor(hall, [door(true)], [8, 0, 15])).toMatchObject({ standing: { door: { key: 'door' } } });
        expect(placeAtDoor(hall, [door(true)], [8, 0, 10])).toBeUndefined();
        expect(placeAtDoor(hall, [door(true)], [8, 0, 60])).toBeUndefined();
        expect(placeAtDoor({ ...hall, couldBeSeen: () => true }, [door(true)], [8, 0, 15])).toBeUndefined();
    });

    test('is not sought at a pair of doors, or one that slides', () => {
        const single = door(true);
        expect(atHandle({ ...single, leaves: [single.leaves[0], single.leaves[0]] }, [8, 15])).toBeUndefined();
        expect(atHandle({ ...single, motion: 'slide' }, [8, 15])).toBeUndefined();
    });
});
