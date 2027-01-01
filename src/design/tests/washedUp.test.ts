import { wadingPace } from '../../player/wading';
import { moods } from '../../types/moods';
import { archetypes } from '../archetypes';
import type { Archetype } from '../archetypes/archetype';
import { comesIn } from '../drowned';
import { shoreStyles } from '../shores';
import {
    climbOf,
    type MetTheWave,
    ownRooms,
    roomsLeftIn,
    undertowAt,
    type WalkedSoFar,
    washedUpAt,
    washedUpConfig,
} from '../washedUp';

const met = (how: Partial<MetTheWave> = {}): MetTheWave => ({
    watched: 0.3,
    seated: 0,
    from: 2,
    to: 2,
    ...how,
});
const walked = (how: Partial<WalkedSoFar> = {}): WalkedSoFar => ({
    fled: false,
    beds: 1,
    strayed: 0,
    kept: 0,
    awaited: false,
    ...how,
});

test('someone who stared at it until it struck is left at the edge of the abyss, however they had walked', () => {
    for (const fled of [true, false]) expect(washedUpAt(met({ watched: 1 }), walked({ fled }))).toBe('lip');
});

test('someone who ran and all but got away is thrown inland, and nobody who only stood far back', () => {
    expect(washedUpAt(met({ from: 1, to: 32 }), walked({ fled: true }))).toBe('inland');
    expect(washedUpAt(met({ from: 30, to: 32 }), walked())).toBe('shore');
    // Running up out of the sea gets nobody far.
    expect(washedUpAt(met({ from: -30, to: 3 }), walked())).toBe('shore');
});

test('someone who fled the dream comes round among those going down, and anyone else in what the shore has', () => {
    expect(washedUpAt(met(), walked({ fled: true }))).toBe('descent');
    expect(washedUpAt(met(), walked())).toBe('shore');
});

test('someone who went out to meet it is set down by the bell, and someone who sat through it halfway up, whatever they looked at', () => {
    expect(washedUpAt(met({ from: 4, to: -9, watched: 1 }), walked({ fled: true }))).toBe('bell');
    expect(washedUpAt(met({ seated: 0.9, watched: 1 }), walked({ fled: true }))).toBe('slope');
    expect(washedUpAt(met({ seated: 0.2 }), walked())).toBe('shore');
});

test('someone who has slept through the dream wakes in their own bed, and someone who went down its dead ends by a door', () => {
    expect(washedUpAt(met(), walked({ beds: 3, strayed: 9 }))).toBe('bed');
    expect(washedUpAt(met(), walked({ strayed: 4, kept: 1 }))).toBe('door');
    expect(washedUpAt(met(), walked({ strayed: 4, kept: 6 }))).toBe('shore');
});

test('the lion waits only for someone who would be left in what the shore has', () => {
    expect(washedUpAt(met(), walked({ awaited: true }))).toBe('lion');
    expect(washedUpAt(met({ watched: 1 }), walked({ awaited: true }))).toBe('lip');
    expect(washedUpAt(met(), walked({ awaited: true, beds: 4 }))).toBe('bed');
});

test('there is a room of the deep sea for every place that has one', () => {
    for (const room of Object.values(roomsLeftIn)) {
        const { zone, offshore }: Archetype = archetypes[room];
        expect(zone).toBe('sea');
        expect(offshore?.deep).toBeDefined();
    }
});

test('every shore has a room of its own on its bed, one that may lie off it', () => {
    for (const shore of shoreStyles) {
        const { zone, offshore, shores }: Archetype = archetypes[ownRooms[shore]];
        expect(zone).toBe('sea');
        expect(offshore?.deep?.[0]).toBeGreaterThan(10);
        expect(shores).toContain(shore);
    }
});

test('the two moods the wave comes in with have each their own climb', () => {
    expect(moods.filter(comesIn).map(climbOf)).toEqual(['lamps', 'undertow']);
});

test('the undertow pulls and lets go, never so hard that nobody could climb against it, and not at the shore', () => {
    const { every } = washedUpConfig.undertow;
    const pulls = Array.from({ length: 200 }, (_, index) => undertowAt((index / 200) * every, 30));
    expect(Math.min(...pulls)).toBe(0);
    // Someone walks at 1.45 m/s, times what the water leaves of it.
    expect(Math.max(...pulls)).toBeLessThan(1.45 * wadingPace(30, false) * 0.6);
    expect(pulls.filter((pull) => pull === 0).length).toBeGreaterThan(80);
    for (let at = 0; at < every; at += 0.5) expect(undertowAt(at, 1)).toBe(0);
});
