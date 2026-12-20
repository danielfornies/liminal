import { describe, expect, test } from 'vitest';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addBulb, addPendant } from '../elements/lighting';

const info = new WorldLayout(7, emptySave(), { zone: 'office', archetype: 'cellular' }).commitInfo({ x: 3, z: -5 });

describe('hanging lamps', () => {
    test('a bulb on a cable swings, its light hanging from the same hook', () => {
        const context = new ChunkContext(info);
        addBulb(context, [8, 2, 8], { cableTop: 3.5 });
        const [fixture] = context.contents().fixtures;
        const hang = fixture.hang;
        expect(hang?.length).toBeCloseTo(1.5, 6);
        const above = hang ? hang.pivot.map((value, axis) => value - fixture.position[axis]) : [];
        expect(above[0]).toBeCloseTo(0, 6);
        expect(above[1]).toBeCloseTo(1.7, 6);
        expect(above[2]).toBeCloseTo(0, 6);
        expect(context.mesh.entries().every((entry) => entry.hangs)).toBe(true);
    });

    test('a bulb fixed where it is does not swing', () => {
        const context = new ChunkContext(info);
        addBulb(context, [8, 2, 8]);
        expect(context.contents().fixtures[0].hang).toBeUndefined();
        expect(context.mesh.entries().some((entry) => entry.hangs)).toBe(false);
    });

    test('a pendant swings from its ceiling rose, which stays put', () => {
        const context = new ChunkContext(info);
        addPendant(context, [8, 8], context.ceilingHeight - 1.2);
        expect(context.contents().fixtures[0].hang?.length).toBeCloseTo(1.14, 6);
        const entries = context.mesh.entries();
        expect(entries.some((entry) => entry.hangs)).toBe(true);
        expect(entries.some((entry) => !entry.hangs)).toBe(true);
    });
});
