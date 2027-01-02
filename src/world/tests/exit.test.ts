import { journeyConfig, journeyPlan, placeOf } from '../../design/journey';
import { bedroomConfig } from '../../design/worldConfig';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

describe('the exit', () => {
    const seeds = Array.from({ length: 40 }, (_, index) => index * 7919 + 1);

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
        // Worlds that keep streets and gardens on the ground (`keepsLevels`) seldom meet one: this is the last before them.
        const seed = 4;
        const save = { ...emptySave(), journey: 26 as const };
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
        // Of another seed, which is what says what world is walked.
        expect(new WorldLayout(8, emptySave(), { zone: 'spa' }).commitInfo({ x: 1, z: 1 }).onward).toBeUndefined();

        const { onward } = layout.commitInfo(bedroomConfig.house);
        const kept = parseSave(JSON.parse(JSON.stringify(save)));
        expect(kept.chunks[chunkKey(bedroomConfig.house)].onward).toBe(onward);
        expect(new WorldLayout(7, kept).commitInfo(bedroomConfig.house).onward).toBe(onward);
    });
});
