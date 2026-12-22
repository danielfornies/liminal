import { describe, expect, it } from 'vitest';
import { rectOf } from '../../shared/rect';
import type { SunBeam } from '../../types/chunk';
import type { Rect } from '../../types/geometry';
import type { Collider } from '../../types/world';
import { stopAtWalls } from '../beamWalls';

const square = rectOf(0, 0, 16, 16);

/** Falls 4 m from an opening 4 m square, sliding 2 m towards −x. */
const beam: SunBeam = {
    kind: 'sun',
    rect: rectOf(6, 6, 10, 10),
    top: 4,
    bottom: 0,
    shear: [-0.5, 0],
    within: square,
    material: 'sunShaft',
    shadowed: false,
};

const wall = (rect: Rect): Collider => ({ shape: 'box', ...rect, wall: true });

const withinOf = (...colliders: Collider[]) => stopAtWalls(beam, colliders).within;

describe('beams and the walls inside a chunk', () => {
    it('stops at the wall it slants into, a doorway in it or not', () => {
        expect(withinOf(wall(rectOf(4.9, 0, 5, 16)))).toEqual({ ...square, x0: 5 });
        expect(withinOf(wall(rectOf(4.9, 0, 5, 7)), wall(rectOf(4.9, 8.2, 5, 16)))).toEqual({ ...square, x0: 5 });
    });

    it('stops at the nearest of two walls', () => {
        const [near, far] = [wall(rectOf(5.4, 0, 5.5, 16)), wall(rectOf(4.4, 0, 4.5, 16))];
        expect(withinOf(near, far).x0).toBe(5.5);
        expect(withinOf(far, near).x0).toBe(5.5);
    });

    it('passes a pier, a wall out of its reach, a wall under its opening and anything that is no wall', () => {
        expect(withinOf(wall(rectOf(4.9, 7, 5, 8)))).toEqual(square);
        expect(withinOf(wall(rectOf(3, 0, 3.1, 16)))).toEqual(square);
        expect(withinOf(wall(rectOf(7.9, 0, 8, 16)))).toEqual(square);
        expect(withinOf({ shape: 'box', ...rectOf(4.9, 0, 5, 16) })).toEqual(square);
    });
});
