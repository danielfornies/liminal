import { describe, expect, test } from 'vitest';
import { statueConfig } from '../../design/dreamerStatue';
import type { Vec2 } from '../../types/geometry';
import type { Seat } from '../../types/world';
import { besideOn, isBeside, type StatueWorld, seatsLeft, turnedToWayOn } from '../statuePlaces';

const { apart, elbow } = statueConfig.beside;
const bench = (span: number, x = 0, yaw = 0): Seat => ({
    hips: [x, 0.45, 0],
    yaw,
    span,
    posture: 'upright',
    backless: true,
    floor: 0,
});

describe('sitting beside an empty place', () => {
    test('leaves a chair, and a bench too short for two, alone', () => {
        expect(besideOn(bench(0), [], [0, -5])).toEqual([]);
        expect(besideOn(bench(0.4), [], [0, -5])).toEqual([]);
    });

    test.each([0, 1, Math.PI / 2])('keeps to its end, clear of the arm, with room for one more, facing %f', (yaw) => {
        const seat = bench(0.9, 0, yaw);
        const standings = besideOn(seat, [seat], [0, -5]);
        expect(standings).toHaveLength(2);
        for (const { feet, seat: taken } of standings) {
            const free = taken?.free;
            expect(free).toBeDefined();
            if (!free) continue;

            const between = Math.hypot(feet[0] - free.hips[0], feet[2] - free.hips[2]);
            expect(between - free.span).toBeCloseTo(apart);
            expect(Math.hypot(feet[0], feet[2]) + elbow).toBeCloseTo(seat.span + 0.3);
            expect(Math.hypot(free.hips[0], free.hips[2]) + free.span).toBeCloseTo(seat.span);
        }
    });

    test('takes the two halves of one bench together, and leaves only the free part of it', () => {
        const halves = [bench(0.2, -0.5), bench(0.2, 0.5)];
        const chair = bench(0, 3);
        const [standing] = besideOn(halves[0], halves, [0, -5]);
        const left = seatsLeft([...halves, chair], standing.seat);
        expect(left).toEqual([chair, standing.seat?.free]);
        expect(isBeside(standing, [standing.seat?.free?.hips[0] ?? 0, 0])).toBe(true);
        expect(isBeside(standing, [standing.feet[0], 0])).toBe(false);
        expect(seatsLeft([chair], standing.seat)).toEqual([chair]);
    });

    test('keeps away from things left lying on the bench', () => {
        const seat = { ...bench(1.4), strewn: [[1.3, 0]] satisfies Vec2[] };
        expect(besideOn(seat, [seat], [0, -5])).toEqual([]);
        const aside = { ...bench(1.4), strewn: [[2.2, 0]] satisfies Vec2[] };
        expect(besideOn(aside, [aside], [0, -5])).toHaveLength(2);
    });

    test('faces whoever comes, on a bench with no back', () => {
        const seat = bench(0.9);
        expect(Math.cos(besideOn(seat, [seat], [0, -5])[0].turn)).toBeCloseTo(-1);
        expect(Math.cos(besideOn(seat, [seat], [0, 5])[0].turn)).toBeCloseTo(1);
    });
});

describe('looking at the way on', () => {
    const standing = { feet: [8, 0, 8] satisfies [number, number, number], turn: 0 };
    /** A room at the origin left by the middle of its north side, at (8, 0). */
    const world = (inSight = true): StatueWorld => ({
        physics: { floorAt: () => ({ height: 0 }) as never, isAnyBlocked: () => false },
        around: () => [],
        builtZone: () => 'office',
        wayOn: () => ({ side: 'n', shape: { kind: 'open' }, height: 0 }),
        // Like the game's, a look is stopped by the statue where it starts, not where it ends.
        inSight: ([x, z]) => inSight && !(x === standing.feet[0] && z === standing.feet[2]),
        couldBeSeen: () => false,
    });

    test('faces the opening where they stand aside of the way there', () => {
        const turned = turnedToWayOn(world(), standing, [12, 0, 4]);
        expect(Math.cos(turned?.turn ?? 0)).toBeCloseTo(-1);
        expect(turned?.feet).toEqual(standing.feet);
    });

    test.each([
        ['they are already going there', [8, 0, 3]],
        ['they would see only its back', [12, 0, 12]],
    ] as const)('stays as it is where %s', (_, from) =>
        expect(turnedToWayOn(world(), standing, [...from])).toBeUndefined(),
    );

    test('stays as it is where a wall hides the opening from it', () =>
        expect(turnedToWayOn(world(false), standing, [12, 0, 4])).toBeUndefined());
});
