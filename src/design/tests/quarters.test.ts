import { describe, expect, it } from 'vitest';
import { typedEntries } from '../../shared/objects';
import type { ZoneId } from '../../types/world';
import { type ArchetypeId, archetypes, archetypeWeights } from '../archetypes';
import { wingCellOf } from '../moods';
import { crowdsCabin, greatSights, quarterConfig, quarterOdds, variedOdds } from '../quarters';

const span = Array.from({ length: 21 }, (_, index) => index - 10);
const chunks = span.flatMap((x) => span.map((z) => ({ x, z })));
const sum = (odds: Partial<Record<ArchetypeId, number>>, rooms: readonly ArchetypeId[]) =>
    rooms.reduce((total, id) => total + (odds[id] ?? 0), 0);

describe('quarters', () => {
    it('are made of rooms of their own zone, none of them a great sight', () => {
        for (const [zone, quarters = []] of typedEntries<ZoneId, readonly (readonly ArchetypeId[])[]>(
            quarterConfig.zones,
        ))
            for (const id of quarters.flat()) {
                expect(archetypes[id].zone, id).toBe(zone);
                expect(greatSights as readonly ArchetypeId[]).not.toContain(id);
            }
    });

    it('keep every chunk of a wing to one part of the zone, and different wings to different ones', () => {
        const byWing = new Map<string, number>();
        for (const chunk of chunks) {
            const odds = quarterOdds(3, chunk, 'field', archetypeWeights('field'), 'lonely');
            const shares = quarterConfig.zones.field.map((rooms) => sum(odds, rooms));
            const kept = shares.indexOf(Math.max(...shares));
            const { cell } = wingCellOf(3, chunk);
            const key = `${cell.x},${cell.z}`;
            expect(byWing.get(key) ?? kept).toBe(kept);
            byWing.set(key, kept);
        }
        expect(new Set(byWing.values()).size).toBe(quarterConfig.zones.field.length);
    });

    it('leave a room of no quarter as likely as it was', () => {
        const odds = archetypeWeights('school');
        for (const chunk of chunks) {
            const kept = quarterOdds(3, chunk, 'school', odds, 'lonely');
            expect(kept.classroomWing).toBe(odds.classroomWing);
            expect(sum(kept, quarterConfig.zones.school.flat())).toBeCloseTo(
                sum(odds, quarterConfig.zones.school.flat()),
            );
        }
    });

    it("set one great sight at a wing's heart, never the one of a wing beside it", () => {
        const odds = archetypeWeights('cornfield');
        const bySight = new Map<string, string>();
        for (const chunk of chunks) {
            const kept = quarterOdds(3, chunk, 'cornfield', odds, 'eerie');
            const favoured = greatSights.filter((id) => (kept[id] ?? 0) > (odds[id] ?? 0));
            expect(favoured.length).toBeLessThan(2);
            const { cell } = wingCellOf(3, chunk);
            if (favoured[0]) bySight.set(`${cell.x},${cell.z}`, favoured[0]);
        }
        expect(new Set(bySight.values()).size).toBeGreaterThan(1);
        for (const [key, sight] of bySight) {
            const [x, z] = key.split(',').map(Number);
            for (const [dx, dz] of [
                [1, 0],
                [0, 1],
                [1, 1],
                [1, -1],
            ])
                expect(bySight.get(`${x + dx},${z + dz}`)).not.toBe(sight);
        }
    });

    it('make a room beside another of its kind less likely, but not where nothing else is at home', () => {
        const { leaves } = quarterConfig.repeats;
        const beside = new Set<ArchetypeId>(['gardens']);
        const odds = { gardens: 2, washingLines: 1, backLane: 1 };
        expect(variedOdds(odds, 'gardens', beside)).toEqual({ ...odds, gardens: 2 * leaves });
        const rows = { cornRows: 2, cornMaze: 0.1 };
        expect(variedOdds(rows, 'cornRows', new Set<ArchetypeId>(['cornRows']))).toEqual(rows);
    });

    it('keep a cabin in the snow clear of other cabins and of whatever anybody else left', () => {
        const { apart } = quarterConfig.lone;
        expect(crowdsCabin('trapperCabin', [{ room: 'woodCabin', chunks: apart - 1 }])).toBe(true);
        expect(crowdsCabin('trapperCabin', [{ room: 'trapperCabin', chunks: apart }])).toBe(false);
        expect(crowdsCabin('trapperCabin', [{ room: 'watchtower', chunks: 1 }])).toBe(true);
        expect(crowdsCabin('trapperCabin', [{ room: 'watchtower', chunks: 2 }])).toBe(false);
        expect(crowdsCabin('watchtower', [{ room: 'trapperCabin', chunks: 1 }])).toBe(true);
        expect(crowdsCabin('deadWood', [{ room: 'trapperCabin', chunks: 1 }])).toBe(false);
    });

    it('never cost a wing its great sight for the sake of a cabin', () => {
        expect(crowdsCabin('planeWreck', [{ room: 'trapperCabin', chunks: 1 }])).toBe(false);
    });
});
