import { archetypes } from '../archetypes';
import { parseStep, parseSteps, roomsOf, roomsOfPlace, stepLabel, stepPlaces, stepZones } from '../dreamSteps';
import { homeFamily } from '../journey';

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

    test('offer every place, kin together, and every room of each, each a step in its own place', () => {
        expect(stepZones).toHaveLength(new Set(stepZones).size);
        const families = stepZones.map(homeFamily);
        for (const family of new Set(families)) {
            const first = families.indexOf(family);
            expect(families.lastIndexOf(family) - first + 1, family).toBe(families.filter((f) => f === family).length);
        }
        for (const zone of stepZones) {
            expect(roomsOf(zone).length, zone).toBeGreaterThan(0);
            expect(parseStep(zone)).toEqual({ zone });
            for (const room of roomsOf(zone)) expect(parseStep(room)).toEqual({ zone, archetype: room });
        }
    });

    test('offer the works and their yards as one place, with the rooms of both', () => {
        expect(stepPlaces).toContain('works');
        expect(stepPlaces).not.toContain('gasworks');
        expect(new Set(roomsOfPlace('works'))).toEqual(new Set([...roomsOf('works'), ...roomsOf('gasworks')]));
        expect(stepLabel({ zone: 'gasworks' })).toEqual(stepLabel({ zone: 'works' }));
    });

    test('offer every room but the retired ones, which still have a name', () => {
        const offered = new Set(stepPlaces.flatMap(roomsOfPlace));
        const retired = stepZones.flatMap(roomsOf).filter((room) => !offered.has(room));
        expect(retired).toEqual(expect.arrayContaining(['skyAnchor', 'balloonField', 'kiteMeadow']));
        for (const room of stepZones.flatMap(roomsOf))
            expect(archetypes[room].isRetired === true, room).toBe(!offered.has(room));
        for (const room of retired) {
            expect(archetypes[room].weight, room).toBe(0);
            expect(parseStep(room)).toEqual({ zone: archetypes[room].zone, archetype: room });
        }
    });
});
