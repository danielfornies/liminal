import { bedroomConfig, worldConfig } from '../../design/worldConfig';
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

    test('starts in the bedroom, walled in but for its one door', () => {
        for (const seed of [7, 8, 9]) {
            const layout = new WorldLayout(seed, emptySave());
            expect(layout.chunk({ x: 0, z: 0 })).toEqual({
                zone: 'bedroom',
                archetype: 'bedroom',
                variant: 0,
                elevation: 0,
            });
            const edges = layout.edgesOf({ x: 0, z: 0 });
            const { side: doorSide, span } = bedroomConfig.door;
            for (const side of sides) {
                const door = { kind: 'door', start: span[0], end: span[1] };
                expect(edges[side].shape).toEqual(side === doorSide ? door : { kind: 'wall' });
            }
        }
    });

    test('finds the bedroom real on coming home, walled in as before', () => {
        const layout = new WorldLayout(7, emptySave());
        const edges = layout.edgesOf({ x: 0, z: 0 });
        expect(layout.wakeBedroom()).toBe(true);
        expect(layout.chunk({ x: 0, z: 0 })).toEqual({
            zone: 'realBedroom',
            archetype: 'bedroom',
            variant: 0,
            elevation: 0,
        });
        expect(layout.edgesOf({ x: 0, z: 0 })).toEqual(edges);
        expect(layout.wakeBedroom()).toBe(false);
    });

    test('keeps the hall a world started in before there was a bedroom, never walled in', () => {
        const save = emptySave();
        save.chunks['0,0'] = { zone: 'spa', archetype: 'grandPool', variant: 0 };
        const edges = new WorldLayout(7, save).edgesOf({ x: 0, z: 0 });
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

describe('the exit', () => {
    const seeds = Array.from({ length: 40 }, (_, index) => index * 7919 + 1);

    test('each world has one, the same for the same seed, within reach of the start', () => {
        const [nearest, farthest] = worldConfig.exit.distanceChunks;
        for (const seed of seeds) {
            const exit = new WorldLayout(seed, emptySave()).exit;
            expect(exit).toEqual(new WorldLayout(seed, emptySave()).exit);
            if (!exit) throw new Error('no exit');
            const distance = Math.hypot(exit.x, exit.z);
            expect(distance).toBeGreaterThan(nearest - 1);
            expect(distance).toBeLessThan(farthest + 1);
        }
    });

    test('stands in its own room, never walled in', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            const exit = layout.exit;
            if (!exit) throw new Error('no exit');
            expect(layout.chunk(exit).archetype).toBe('exitDoor');
            for (const side of sides) expect(layout.edgesOf(exit)[side].shape.kind).not.toBe('wall');
        }
    });

    test('never lands on a place already visited, and stays where the save put it', () => {
        const save = emptySave();
        const first = new WorldLayout(11, emptySave());
        const planned = first.exit;
        if (!planned) throw new Error('no exit');
        const visited = new WorldLayout(11, save);
        visited.commitInfo(planned);
        delete save.exit;
        const moved = new WorldLayout(11, save).exit;
        expect(moved).not.toEqual(planned);
        expect(save.exit).toEqual(moved);
        expect(new WorldLayout(11, save).exit).toEqual(moved);
    });

    test('previews have none', () => {
        expect(new WorldLayout(3, emptySave(), { zone: 'desert' }).exit).toBeUndefined();
    });
});
