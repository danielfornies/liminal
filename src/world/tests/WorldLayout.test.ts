import { sides } from '../../types/world';
import { neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const area = Array.from({ length: 81 }, (_, index) => ({ x: (index % 9) - 4, z: Math.floor(index / 9) - 4 }));

describe('WorldLayout', () => {
    test('the same seed plans the same world', () => {
        const first = new WorldLayout(1234, emptySave());
        const second = new WorldLayout(1234, emptySave());
        for (const chunk of area) {
            expect(second.chunk(chunk)).toEqual(first.chunk(chunk));
            expect(second.edgesOf(chunk)).toEqual(first.edgesOf(chunk));
        }
    });

    test('neighbours see the same edge from both sides', () => {
        const layout = new WorldLayout(99, emptySave());
        for (const chunk of area) {
            const east = layout.edgesOf(chunk).e;
            const fromNeighbor = layout.edgesOf(neighborOf(chunk, 'e')).w;
            expect(fromNeighbor.key).toBe(east.key);
            expect(fromNeighbor.shape).toEqual(east.shape);
        }
    });

    test('starts in a grand pool hall that is never walled in', () => {
        const layout = new WorldLayout(7, emptySave());
        expect(layout.chunk({ x: 0, z: 0 })).toEqual({ zone: 'spa', archetype: 'grandPool', variant: 0 });
        const edges = layout.edgesOf({ x: 0, z: 0 });
        for (const side of sides) expect(edges[side].shape.kind).not.toBe('wall');
    });

    test('openings stay inside their edge', () => {
        const layout = new WorldLayout(5, emptySave());
        for (const chunk of area) {
            for (const side of sides) {
                const { shape } = layout.edgesOf(chunk)[side];
                if (shape.kind !== 'door' && shape.kind !== 'wide') continue;

                expect(shape.start).toBeGreaterThan(0);
                expect(shape.end).toBeLessThan(16);
                expect(shape.end).toBeGreaterThan(shape.start);
            }
        }
    });

    test('a committed chunk keeps its plan whatever the rules or seed say', () => {
        const save = emptySave();
        const original = new WorldLayout(1, save);
        const chunk = { x: 6, z: -3 };
        const info = original.commitInfo(chunk);
        expect(original.dirty).toBe(true);

        const elsewhere = new WorldLayout(2, save);
        expect(elsewhere.chunk(chunk)).toEqual(info.record);
        for (const side of sides) expect(elsewhere.edgesOf(chunk)[side].shape).toEqual(info.edges[side].shape);
    });

    test('architect edits change only what they target and reset restores the rules', () => {
        const layout = new WorldLayout(3, emptySave());
        const chunk = { x: 2, z: 2 };
        const before = layout.chunk(chunk);
        layout.reroll(chunk);
        expect(layout.chunk(chunk)).toEqual({ ...before, variant: before.variant + 1 });

        const key = layout.edgesOf(chunk).n.key;
        const kind = layout.edge(key).kind;
        layout.cycleEdge(key, 1);
        expect(layout.edge(key).kind).not.toBe(kind);

        layout.reset(chunk);
        expect(layout.chunk(chunk)).toEqual(before);
        expect(layout.edge(key).kind).toBe(kind);
    });
});
