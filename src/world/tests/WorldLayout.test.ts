import { journeyConfig, journeyPlan, placeOf } from '../../design/journey';
import { moodConfig } from '../../design/moods';
import { bedroomConfig } from '../../design/worldConfig';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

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
        const shapes = () => sides.map((side) => layout.edgesOf({ x: 0, z: 0 })[side].shape);
        const edges = shapes();
        expect(layout.wakeHome()).toBe(true);
        expect(layout.chunk({ x: 0, z: 0 })).toEqual({
            zone: 'realBedroom',
            archetype: 'bedroom',
            variant: 0,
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
            expect(layout.chunk(house)).toEqual({ zone: 'house', archetype: 'house', variant: 0, elevation: 0 });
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
        const layout = new WorldLayout(31, emptySave());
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

    test('each world has one, the same for the same seed, most often at the far end of its journey', () => {
        let atFarEnd = 0;
        for (const seed of seeds) {
            const { exit, save } = new WorldLayout(seed, emptySave());
            expect(exit).toEqual(new WorldLayout(seed, emptySave()).exit);
            if (!save.exitFrom) throw new Error('no hallway home');
            const plan = journeyPlan(seed);
            const along = placeOf(plan, save.exitFrom)?.along ?? 0;
            expect(along).toBeGreaterThanOrEqual(journeyConfig.exit.elsewhereFrom * plan.length - 1);
            if (along >= plan.length - journeyConfig.exit.tipDepth - 1) atFarEnd++;
        }
        expect(atFarEnd / seeds.length).toBeGreaterThan(0.65);
    }, 360_000);

    test('stands at the end of the hallway home, walled off from everything else beside it', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            const exit = layout.exit;
            if (!exit) throw new Error('no exit');
            expect(layout.chunk(exit).archetype).toBe('exitDoor');
            const ways = sides.filter((side) => layout.edgesOf(exit)[side].shape.kind !== 'wall');
            expect(ways).toHaveLength(1);
            expect(layout.chunk(neighborOf(exit, ways[0])).archetype).toBe('homeHallway');
        }
    }, 180_000);

    test('is near only within so many rooms on foot, and nowhere in a world without one', () => {
        const layout = new WorldLayout(seeds[0] ?? 1, emptySave());
        const exit = layout.exit;
        if (!exit) throw new Error('no exit');
        expect(layout.isNearExit(exit, 0)).toBe(true);
        expect(layout.isNearExit(bedroomConfig.chunk, 10)).toBe(false);
        const beside = sides.filter((side) => layout.edgesOf(exit)[side].shape.kind !== 'wall');
        expect(beside.length).toBeGreaterThan(0);
        for (const side of beside) {
            expect(layout.isNearExit(neighborOf(exit, side), 0)).toBe(false);
            expect(layout.isNearExit(neighborOf(exit, side), 1)).toBe(true);
        }

        const endless = new WorldLayout(1, emptySave(), { zone: 'spa' });
        expect(endless.exit).toBeUndefined();
        expect(endless.isNearExit(bedroomConfig.chunk, 10)).toBe(false);
    });

    test('is walked to from the bedroom, inside a world walled off from what lies beyond', () => {
        // 229658 meets a cliff on its way that no room can climb.
        for (const seed of [...seeds.slice(0, 12), 229658]) {
            const layout = new WorldLayout(seed, emptySave());
            const exit = layout.exit;
            if (!exit) throw new Error('no exit');
            const plan = journeyPlan(seed);
            const reached = new Set([chunkKey(bedroomConfig.chunk)]);
            const queue = [bedroomConfig.chunk];
            while (queue.length) {
                const chunk = queue.pop() as ChunkCoordinates;
                for (const side of sides) {
                    const neighbor = neighborOf(chunk, side);
                    if (reached.has(chunkKey(neighbor)) || layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
                    // The coast alone lies open, and the sea off it goes on for ever.
                    if (layout.isSea(neighbor)) continue;

                    const isInside = placeOf(plan, neighbor) || layout.chunk(neighbor).zone === 'bedroom';
                    expect(isInside, `seed ${seed}: ${chunkKey(neighbor)} lies outside`).toBeTruthy();
                    reached.add(chunkKey(neighbor));
                    queue.push(neighbor);
                }
            }
            expect(reached.has(chunkKey(exit)), `seed ${seed}`).toBe(true);
        }
    }, 180_000);

    test('meets a cliff no room can climb by moving the way ahead to the height of the way in, and keeps the move', () => {
        const seed = 4;
        const save = emptySave();
        const layout = new WorldLayout(seed, save);
        const exit = layout.exit;
        if (!exit) throw new Error('no exit');
        const plan = journeyPlan(seed);
        expect(save.rises?.length).toBeGreaterThan(0);
        expect(Object.keys(save.chunks)).toHaveLength(0);
        const reached = new Set([chunkKey(bedroomConfig.chunk)]);
        const queue = [bedroomConfig.chunk];
        while (queue.length) {
            const chunk = queue.pop() as ChunkCoordinates;
            for (const side of sides) {
                const neighbor = neighborOf(chunk, side);
                if (reached.has(chunkKey(neighbor)) || !placeOf(plan, neighbor)) continue;
                if (layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
                reached.add(chunkKey(neighbor));
                queue.push(neighbor);
            }
        }
        const furthest = Math.max(...[...reached].map((key) => plan.places.get(key)?.along ?? 0));
        expect(furthest).toBeGreaterThanOrEqual(plan.length - journeyConfig.exit.tipDepth - 1);

        const reopened = new WorldLayout(seed, parseSave(JSON.parse(JSON.stringify(save))));
        expect(reopened.exit).toEqual(exit);
        const [rise] = save.rises ?? [];
        const around = [...plan.places.entries()].filter(([, place]) => Math.abs(place.along - rise.along) < 3);
        for (const [key] of around) {
            const [x, z] = key.split(',').map(Number);
            expect(reopened.elevation({ x, z }), key).toBe(layout.elevation({ x, z }));
        }
    }, 180_000);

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

    test.each([3, 7, 41, 977])(
        'points every room of the way on, and following it reaches the exit (seed %i)',
        (seed) => {
            const layout = new WorldLayout(seed, emptySave());
            const { door, house } = bedroomConfig;
            expect(layout.commitInfo(bedroomConfig.chunk).onward).toBe(door.side);
            let chunk = house;
            for (let step = 0; step < 900 && !layout.isExit(chunk); step++) {
                layout.dreamAhead(chunk);
                const { onward, edges } = layout.commitInfo(chunk);
                if (!onward) throw new Error(`Nothing leads on from ${chunkKey(chunk)}`);
                expect(edges[onward].shape.kind).not.toBe('wall');
                chunk = neighborOf(chunk, onward);
            }
            expect(layout.isExit(chunk)).toBe(true);
            expect(layout.commitInfo(chunk).onward).toBeUndefined();
        },
    );

    test('points nowhere from a dead end, nor in a preview, and keeps the way a room pointed', () => {
        const save = emptySave();
        const layout = new WorldLayout(7, save);
        const plan = journeyPlan(7);
        const [blind] = plan.deadEnds[0].chunks;
        expect(layout.commitInfo(blind).onward).toBeUndefined();
        expect(new WorldLayout(7, emptySave(), { zone: 'spa' }).commitInfo({ x: 1, z: 1 }).onward).toBeUndefined();

        const { onward } = layout.commitInfo(bedroomConfig.house);
        const kept = parseSave(JSON.parse(JSON.stringify(save)));
        expect(kept.chunks[chunkKey(bedroomConfig.house)].onward).toBe(onward);
        expect(new WorldLayout(7, kept).commitInfo(bedroomConfig.house).onward).toBe(onward);
    });
});
