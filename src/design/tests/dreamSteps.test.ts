import { parseStep, parseSteps, stepWords } from '../dreamSteps';

describe('the steps of a custom dream', () => {
    test('are zones or archetypes, written in any case and separated by commas, spaces or arrows', () => {
        expect(parseSteps('Spa, grandpool → desert>forest nowhere')).toEqual({
            steps: [{ zone: 'spa' }, { zone: 'spa', archetype: 'grandPool' }, { zone: 'desert' }, { zone: 'forest' }],
            unknown: ['nowhere'],
        });
    });

    test('never name home, the exit, or anything that is not a place', () => {
        for (const word of ['bedroom', 'realBedroom', 'house', 'exitDoor', 'constructor', ''])
            expect(parseStep(word), word).toBeUndefined();
    });

    test('offer every word they can be written as, each naming a step', () => {
        expect(stepWords.length).toBeGreaterThan(200);
        for (const word of stepWords) expect(parseStep(word), word).toBeDefined();
    });
});
