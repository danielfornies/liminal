import { describe, expect, it } from 'vitest';
import { layBays } from '../coastBays';
import {
    type CliffWay,
    cliffWays,
    downBy,
    faceOf,
    isOnWay,
    legAcross,
    turnAlong,
    type WoundEnd,
    windingDown,
} from '../windingWay';

const ways: { end: WoundEnd; way: CliffWay; steepest: number }[] = [
    { end: 'winding', way: cliffWays.winding, steepest: 0.45 },
    // A stair, and on a stair a body gets up more than on a path.
    { end: 'carved', way: cliffWays.carved, steepest: 0.72 },
];

describe.each(ways)('the way down a cliff that is $end', ({ way, steepest }) => {
    const { legs, turns, lowest, top } = way;

    it('goes from the brink to its lowest turn leg by leg, each beginning where the last ends', () => {
        expect(downBy(way, 0, turnAlong(way, 0))).toBe(0);
        for (let leg = 0; leg + 1 < legs; leg++) {
            const turn = turnAlong(way, leg % 2 ? 2 : 1);
            expect(downBy(way, leg, turn)).toBeCloseTo(downBy(way, leg + 1, turn));
            expect(downBy(way, leg, turn)).toBeCloseTo((leg + 1) / legs);
        }
        expect(downBy(way, legs - 1, turnAlong(way, legs % 2 ? 1 : 0))).toBe(1);
    });

    it('is never too steep to walk, and never jumps', () => {
        for (let leg = 0; leg < legs; leg++)
            for (let along = -20 * turns; along < 20 * turns; along += 0.25) {
                const down = Math.abs(downBy(way, leg, along + 0.25) - downBy(way, leg, along)) * (top - lowest);
                expect(down / 0.25).toBeLessThan(steepest);
            }
    });

    it('lies level across each leg, and only ever goes down on the way out', () => {
        for (let along = 0; along < 2 * turns; along += 1.3) {
            for (let leg = 0; leg < legs; leg++) {
                const [inner, outer] = legAcross(way, leg);
                expect(windingDown(way, along, inner + 0.01).down).toBeCloseTo(
                    windingDown(way, along, outer - 0.01).down,
                );
                expect(isOnWay(way, along, (inner + outer) / 2)).toBe(true);
            }
            let last = 0;
            for (let across = 0; across < faceOf(way); across += 0.1) {
                const { down } = windingDown(way, along, across);
                expect(down).toBeGreaterThanOrEqual(last - 1e-9);
                last = down;
            }
        }
    });
});

it.each([
    ['driftWinding', 'winding'],
    ['driftCarved', 'carved'],
] as const)('is the second sight of the sea in a %s, and comes up once more past the cove', (lie, kind) => {
    for (let seed = 0; seed < 30; seed++) {
        const { kinds } = layBays(seed, 230, lie);
        expect(kinds.slice(0, 3)).toEqual(['glimpsed', kind, 'cove']);
        expect(kinds.filter((each) => each === kind).length).toBeLessThanOrEqual(2);
        expect(kinds[kinds.length - 1]).toBe('open');
    }
});
