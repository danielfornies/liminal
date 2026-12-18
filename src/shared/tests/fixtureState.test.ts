import { fixtureState } from '../../design/archetypes/recipes';
import { SeededRandom } from '../random';

const deadShare = (blackout: number): number => {
    const random = new SeededRandom(5);
    const states = Array.from({ length: 2000 }, () => fixtureState(random, { flickering: 0.1, dead: 0.1 }, blackout));
    return states.filter((state) => state === 'dead').length / states.length;
};

describe('fixtureState', () => {
    test('a failing wing has far more dead lights', () => {
        expect(deadShare(0)).toBeCloseTo(0.1, 1);
        expect(deadShare(1)).toBeGreaterThan(0.85);
    });
});
