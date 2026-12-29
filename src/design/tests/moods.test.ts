import { describe, expect, it } from 'vitest';
import { typedKeys } from '../../shared/objects';
import { hash } from '../../shared/random';
import { type Mood, moods } from '../../types/moods';
import { zoneIds } from '../../types/world';
import { voronoiCell } from '../../world/zoneMap';
import { archetypes } from '../archetypes';
import { churchConfig } from '../churchWings';
import { elevationConfig } from '../elevation';
import { moodConfig, moodedOdds, moodOf, roomMood, wingMood } from '../moods';

const span = Array.from({ length: 25 }, (_, index) => index - 12);
const chunks = span.flatMap((x) => span.map((z) => ({ x, z })));

describe('moods', () => {
    it('gives every chunk of one wing one mood, the same every time', () => {
        const wings = hash(5, 'wings');
        const byWing = new Map<string, string>();
        for (const chunk of chunks) {
            const mood = wingMood(5, chunk, 'office', false);
            expect(wingMood(5, chunk, 'office', false)).toBe(mood);
            const { cell } = voronoiCell(chunk.x + 0.5, chunk.z + 0.5, elevationConfig.wingCellSize, wings);
            const key = `${cell.x},${cell.z}`;
            expect(byWing.get(key) ?? mood).toBe(mood);
            byWing.set(key, mood);
        }
    });

    it("gives each zone's wings only moods its odds allow, and more than one of them", () => {
        for (const zone of zoneIds) {
            const allowed = Object.keys(moodConfig.zones[zone]);
            const seen = new Set(chunks.map((chunk) => wingMood(9, chunk, zone, false)));
            if (allowed.length > 1) expect(seen.size).toBeGreaterThan(1);
            if (zone === 'bedroom' || zone === 'house') expect([...seen]).toEqual(allowed);
        }
    });

    it('leans dead ends to uneasy moods', () => {
        const uneasy = (deadEnd: boolean) =>
            chunks.filter((chunk) => moodConfig.traits[wingMood(4, chunk, 'street', deadEnd)].unease > 0).length;
        expect(uneasy(true)).toBeGreaterThan(uneasy(false));
    });

    it('favours the rooms that suit a mood, and leaves the others as they were', () => {
        const odds = { backrooms: 1, openOffice: 2 };
        expect(moodedOdds(odds, 'eerie')).toEqual({ backrooms: moodConfig.favour, openOffice: 2 });
        expect(moodedOdds(odds, 'hopeful')).toEqual(odds);
    });

    it('lets rooms bring their own mood, whatever the wing', () => {
        expect(roomMood('crawlDucts', 'serene')).toBe('creepy');
        expect(roomMood('openOffice', 'serene')).toBe('serene');
    });

    it("reads a chunk saved without a mood as its zone's commonest", () => {
        expect(moodOf({ zone: 'bedroom', archetype: 'bedroom', variant: 0 })).toBe('serene');
        expect(moodOf({ zone: 'office', archetype: 'openOffice', variant: 0 })).toBe('lonely');
        expect(moodOf({ zone: 'office', archetype: 'openOffice', variant: 0, mood: 'eerie' })).toBe('eerie');
    });

    it('names only rooms of zones whose wings can have the mood they suit', () => {
        for (const mood of moods)
            for (const id of moodConfig.suits[mood]) {
                const { zone } = archetypes[id];
                const wings: Partial<Record<Mood, number>>[] =
                    zone === 'cathedral' ? Object.values(churchConfig.moods) : [];
                expect(
                    [moodConfig.zones[zone], ...wings].some((odds) => (odds[mood] ?? 0) > 0),
                    `${id} in a ${mood} wing`,
                ).toBe(true);
            }
        for (const id of typedKeys(archetypes)) {
            const own = moodConfig.rooms[id];
            if (own) expect(moods).toContain(own);
        }
    });
});
