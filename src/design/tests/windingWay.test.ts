import { describe, expect, it } from 'vitest';
import { layBays } from '../coastBays';
import { coastConfig } from '../coastLand';
import { downBy, isOnWay, legAcross, windingDown, windingFace, windingWay } from '../windingWay';

const { legs, turns, lowest } = windingWay;
const high = coastConfig.winding.top - lowest;

describe('the path down a cliff', () => {
    it('goes from the brink to its lowest turn leg by leg, each beginning where the last ends', () => {
        expect(downBy(0, 0)).toBe(0);
        for (let leg = 0; leg + 1 < legs; leg++) {
            const turn = (leg % 2 ? 2 : 1) * turns;
            expect(downBy(leg, turn)).toBeCloseTo(downBy(leg + 1, turn));
            expect(downBy(leg, turn)).toBeCloseTo((leg + 1) / legs);
        }
        expect(downBy(legs - 1, legs % 2 ? turns : 0)).toBe(1);
    });

    it('is never too steep to walk, and never jumps', () => {
        for (let leg = 0; leg < legs; leg++)
            for (let along = -2 * turns; along < 2 * turns; along += 0.25)
                expect((Math.abs(downBy(leg, along + 0.25) - downBy(leg, along)) * high) / 0.25).toBeLessThan(0.45);
    });

    it('lies level across each leg, and only ever goes down on the way out', () => {
        for (let along = 0; along < 2 * turns; along += 1.3) {
            for (let leg = 0; leg < legs; leg++) {
                const [inner, outer] = legAcross(leg);
                expect(windingDown(along, inner + 0.01).down).toBeCloseTo(windingDown(along, outer - 0.01).down);
                expect(isOnWay(along, (inner + outer) / 2)).toBe(true);
            }
            let last = 0;
            for (let across = 0; across < windingFace; across += 0.1) {
                const { down } = windingDown(along, across);
                expect(down).toBeGreaterThanOrEqual(last - 1e-9);
                last = down;
            }
        }
    });

    it('is the second sight of the sea in a drift, and comes up once more past the cove', () => {
        for (let seed = 0; seed < 30; seed++) {
            const { kinds } = layBays(seed, 230, 'driftWinding');
            expect(kinds.slice(0, 3)).toEqual(['glimpsed', 'winding', 'cove']);
            expect(kinds.filter((kind) => kind === 'winding').length).toBeLessThanOrEqual(2);
            expect(kinds[kinds.length - 1]).toBe('open');
        }
    });
});
