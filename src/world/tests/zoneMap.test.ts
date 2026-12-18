import { zoneIds } from '../../types/world';
import { nearestCell, proceduralZone } from '../zoneMap';

describe('proceduralZone', () => {
    test('the origin is always spa', () => {
        for (const seed of [1, 2, 3, 99]) expect(proceduralZone(seed, { x: 0, z: 0 })).toBe('spa');
    });

    test('the same seed and chunk always give the same zone', () => {
        expect(proceduralZone(7, { x: 14, z: -9 })).toBe(proceduralZone(7, { x: 14, z: -9 }));
    });

    test('far away, many different zones appear', () => {
        const seen = new Set<string>();
        for (let x = -40; x <= 40; x += 2) {
            for (let z = -40; z <= 40; z += 2) seen.add(proceduralZone(12345, { x, z }));
        }
        expect(seen.size).toBeGreaterThanOrEqual(10);
        for (const zone of seen) expect(zoneIds).toContain(zone);
    });
});

describe('nearestCell', () => {
    test('neighbouring points mostly share a cell', () => {
        const a = nearestCell(10.2, 10.2, 5, 3);
        const b = nearestCell(10.3, 10.25, 5, 3);
        expect(a).toEqual(b);
    });
});
