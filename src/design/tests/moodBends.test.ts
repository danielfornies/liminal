import { assembleChunk } from '../../construction/buildChunk';
import { ChunkContext } from '../../construction/ChunkContext';
import { MeshBatcher } from '../../construction/MeshBatcher';
import type { Mood } from '../../types/moods';
import type { ChunkRecord } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { crookednessOf, posturesOf, tallnessOf, toneLean } from '../moodBends';
import { leaveMark } from '../moodMarks';
import { standingHeight } from '../standingHeights';

const roomOf = (record: Partial<ChunkRecord>, x = 3, seed = 9) => {
    const layout = new WorldLayout(seed, emptySave(), { zone: 'office', archetype: 'openPlan' });
    const info = layout.commitInfo({ x, z: 2 });
    return { ...info, record: { ...info.record, ...record } };
};

const trianglesOf = (mesh: MeshBatcher) => mesh.entries().reduce((sum, { positions }) => sum + positions.length / 9, 0);

describe('how a mood bends a room', () => {
    test('a room it has no hold of is built as it always was', () => {
        for (const mood of ['eerie', 'dreamy', 'menacing'] as const) {
            expect(tallnessOf({ zone: 'office', mood }, false)).toBe(1);
            expect(posturesOf({ mood }).odds).toBe(0);
            expect(crookednessOf({ mood })).toEqual({ odds: 0, far: 1 });
            expect(toneLean({ mood }, 'dreadful')).toBe(1);
            expect(leaveMark(new ChunkContext(roomOf({ mood }), 1))).toBeUndefined();
        }
    });

    test('the firmer its hold, the taller a dreamy room stands, and never lower than its zone', () => {
        const height = (hold: number) => standingHeight(roomOf({ mood: 'dreamy', hold }));
        expect(height(0.5)).toBeGreaterThan(height(0));
        expect(height(1)).toBeGreaterThan(height(0.5));
        for (const mood of ['serene', 'creepy', 'eerie', 'menacing', 'lonely'] satisfies Mood[])
            expect(standingHeight(roomOf({ mood, hold: 1 }))).toBeGreaterThanOrEqual(height(0));
    });

    test('things leave their places, and the room costs hardly more to draw', () => {
        let [plain, held, moved] = [0, 0, 0];
        for (let x = 1; x < 9; x++) {
            const own = assembleChunk(roomOf({ mood: 'dreamy' }, x)).mesh;
            const bent = assembleChunk(roomOf({ mood: 'dreamy', hold: 1 }, x)).mesh;
            plain += trianglesOf(own);
            held += trianglesOf(bent);
            if (
                JSON.stringify(own.entries().map(({ positions }) => positions.slice(0, 9))) !==
                JSON.stringify(bent.entries().map(({ positions }) => positions.slice(0, 9)))
            )
                moved++;
        }
        expect(moved).toBeGreaterThan(5);
        expect(held).toBeLessThan(plain * 1.1);
    });

    test('dread comes sooner in a creepy place, and wonder in a dreamy one', () => {
        expect(toneLean({ mood: 'creepy', hold: 1 }, 'dreadful')).toBeGreaterThan(3);
        expect(toneLean({ mood: 'dreamy', hold: 1 }, 'dreadful')).toBeLessThan(0.3);
        expect(toneLean({ mood: 'dreamy', hold: 1 }, 'wondrous')).toBeGreaterThan(2);
    });

    test('places that hold little are left something of the mood', () => {
        for (const zone of ['cave', 'canyon', 'sewer', 'works', 'cornfield', 'desert'] as const) {
            const left = new Set<string | undefined>();
            for (const mood of ['dreamy', 'eerie', 'menacing', 'creepy'] as const)
                for (let seed = 1; seed < 7; seed++) {
                    const layout = new WorldLayout(seed, emptySave(), { zone, mood, hold: 1 });
                    for (let x = 1; x < 5; x++)
                        left.add(leaveMark(new ChunkContext(layout.commitInfo({ x, z: 4 }), 1)));
                }
            left.delete(undefined);
            expect(left.size, zone).toBeGreaterThan(0);
        }
    });
});
