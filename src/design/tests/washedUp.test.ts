import { archetypes } from '../archetypes';
import type { Archetype } from '../archetypes/archetype';
import { shoreStyles } from '../shores';
import { type MetTheWave, ownRooms, washedUpAt } from '../washedUp';

const met = (how: Partial<MetTheWave> = {}): MetTheWave => ({ watched: 0.3, from: 2, to: 2, ...how });

test('someone who stared at it until it struck is left at the edge of the abyss, however they had walked', () => {
    for (const fled of [true, false]) expect(washedUpAt(met({ watched: 1 }), fled)).toBe('lip');
});

test('someone who ran and all but got away is thrown inland, and nobody who only stood far back', () => {
    expect(washedUpAt(met({ from: 1, to: 32 }), true)).toBe('inland');
    expect(washedUpAt(met({ from: 30, to: 32 }), false)).toBe('shore');
    // Running up out of the sea gets nobody far.
    expect(washedUpAt(met({ from: -30, to: 3 }), false)).toBe('shore');
});

test('someone who fled the dream comes round among those going down, and anyone else in what the shore has', () => {
    expect(washedUpAt(met(), true)).toBe('descent');
    expect(washedUpAt(met(), false)).toBe('shore');
});

test('every shore has a room of its own on its bed, one that may lie off it', () => {
    for (const shore of shoreStyles) {
        const { zone, offshore, shores }: Archetype = archetypes[ownRooms[shore]];
        expect(zone).toBe('sea');
        expect(offshore?.deep?.[0]).toBeGreaterThan(10);
        expect(shores).toContain(shore);
    }
});
