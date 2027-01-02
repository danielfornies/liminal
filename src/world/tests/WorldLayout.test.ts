import { streetHome } from '../../design/homeWindows';
import { moodConfig } from '../../design/moods';
import { bedroomConfig } from '../../design/worldConfig';
import { sides } from '../../types/world';
import { edgeKey, neighborOf } from '../chunkKeys';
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
                variant: streetHome.variant,
                finish: streetHome.daylight,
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
        const shapes = () => sides.map((side) => layout.edgesOf({ x: 0, z: 0 })[side].shape);
        const edges = shapes();
        expect(layout.wakeHome()).toBe(true);
        expect(layout.chunk({ x: 0, z: 0 })).toEqual({
            zone: 'realBedroom',
            archetype: 'bedroom',
            variant: streetHome.variant,
            elevation: 0,
        });
        expect(shapes()).toEqual(edges);
        expect(layout.wakeHome()).toBe(false);
    });

    test('finds the house beyond the bedroom door on waking at home, walled off from all else', () => {
        for (const seed of [7, 41, 977]) {
            const layout = new WorldLayout(seed, emptySave());
            const { house, door } = bedroomConfig;
            // The dream beyond the door was walked through first, and saved as it was.
            layout.commitInfo(house);
            layout.wakeHome();
            expect(layout.chunk(house)).toEqual({
                zone: 'house',
                archetype: 'house',
                variant: streetHome.variant,
                elevation: 0,
            });
            const edges = layout.edgesOf(house);
            for (const side of sides) {
                const toBedroom = edgeKey(house, side) === edgeKey(bedroomConfig.chunk, door.side);
                expect(edges[side].shape).toEqual(
                    toBedroom ? { kind: 'door', start: door.span[0], end: door.span[1] } : { kind: 'wall' },
                );
            }
        }
    });

    test('lets the player back into the house at night, by no other way than the bedroom door', () => {
        for (const seed of [7, 41, 977]) {
            const layout = new WorldLayout(seed, emptySave());
            const { chunk, house, door, frontDoor } = bedroomConfig;
            const outside = neighborOf(house, frontDoor.side);
            layout.commitInfo(house);
            layout.save.escaped = { seconds: 0, places: 0 };
            layout.returnHome();
            expect(layout.chunk(chunk).zone).toBe('bedroom');
            expect(layout.chunk(house)).toMatchObject({ zone: 'bedroom', archetype: 'house' });
            expect(layout.commitInfo(house).returned).toBe(true);
            for (const side of sides) {
                const toBedroom = edgeKey(house, side) === edgeKey(chunk, door.side);
                expect(layout.edgesOf(house)[side].shape.kind).toBe(toBedroom ? 'door' : 'wall');
            }
            expect(layout.isGone(house)).toBe(false);
            expect(layout.isGone(outside)).toBe(true);
            layout.wakeHome();
            expect(layout.commitInfo(house).returned).toBeUndefined();
            expect([chunk, house].map((each) => layout.isGone(each))).toEqual([false, false]);
            expect([outside, { x: 5, z: -20 }].map((each) => layout.isGone(each))).toEqual([true, true]);
        }
    });

    test('loses none of the dream before the player is home', () => {
        const layout = new WorldLayout(41, emptySave());
        for (const chunk of area) expect(layout.isGone(chunk)).toBe(false);
    });

    test('gives every place a mood, and a room its own where it brings one', () => {
        const layout = new WorldLayout(31, { ...emptySave(), preset: 'greyHours' });
        const ruled = area.filter((chunk) => Math.abs(chunk.x) + Math.abs(chunk.z) > 1);
        for (const chunk of ruled) {
            const { archetype, mood } = layout.chunk(chunk);
            expect(mood).toBeDefined();
            const own = moodConfig.rooms[archetype];
            if (own) expect(mood).toBe(own);
        }
        expect(new Set(ruled.map((chunk) => layout.chunk(chunk).mood)).size).toBeGreaterThan(1);
    });

    test('previews one mood everywhere', () => {
        const layout = new WorldLayout(31, emptySave(), { mood: 'creepy' });
        for (const chunk of area.filter((each) => Math.abs(each.x) + Math.abs(each.z) > 1))
            expect(layout.chunk(chunk).mood).toBe('creepy');
    });

    test('leaves a world without a bedroom as it is on coming home', () => {
        const layout = new WorldLayout(7, emptySave());
        layout.save.chunks['0,0'] = { zone: 'spa', archetype: 'grandPool', variant: 0 };
        expect(layout.wakeHome()).toBe(false);
        expect(layout.chunk(bedroomConfig.house).archetype).not.toBe('house');
    });

    test('keeps the hall a world started in before there was a bedroom, never walled in', () => {
        const save = emptySave();
        save.chunks['0,0'] = { zone: 'spa', archetype: 'grandPool', variant: 0 };
        save.journey = 1;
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
