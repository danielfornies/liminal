import { homeStreetsAt, journeyPlan, placeOf } from '../../design/journey';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, edgeKey, neighborOf } from '../chunkKeys';
import { pocketsOf } from '../pockets';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const roomsOf = (chunks: [number, number][]) =>
    new Map(chunks.map(([x, z]): [string, ChunkCoordinates] => [chunkKey({ x, z }), { x, z }]));

describe('pockets', () => {
    // A square of four rooms, and a room hanging off one corner of it.
    const rooms = roomsOf([
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [2, 0],
    ]);

    test('are the rooms with a single way in', () => {
        const pockets = pocketsOf(rooms, () => true);
        const alone = pockets.find(({ inside }) => inside.size === 1);
        expect([...(alone?.inside ?? [])]).toEqual(['2,0']);
        expect(alone?.way).toBe(edgeKey({ x: 1, z: 0 }, 'e'));
    });

    test('are none where every room lies on a loop', () => {
        rooms.delete('2,0');
        expect(pocketsOf(rooms, () => true)).toEqual([]);
        // One wall across the square leaves a chain, a pocket at each end.
        const wall = edgeKey({ x: 0, z: 0 }, 'e');
        const ends = pocketsOf(rooms, (edge) => edge !== wall).map(({ inside }) => [...inside].join());
        expect(ends.sort()).toEqual(['0,0', '1,0']);
    });

    test('are all but gone from a world: only the journey itself ends a way blind', () => {
        for (const seed of [15839, 977]) {
            const layout = new WorldLayout(seed, emptySave());
            const { exit } = layout;
            const plan = journeyPlan(seed);
            const start = { x: 0, z: 0 };
            const reached = new Map([[chunkKey(start), start]]);
            for (const chunk of reached.values())
                for (const side of sides) {
                    const neighbor = neighborOf(chunk, side);
                    const place = placeOf(plan, neighbor);
                    // The hallway home lies outside the band, and leads to the exit alone.
                    if (place ? place.deadEnd !== undefined : layout.chunk(neighbor).zone !== 'bedroom') continue;
                    if (layout.edge(edgeKey(chunk, side)).kind !== 'wall') reached.set(chunkKey(neighbor), neighbor);
                }
            const kinds = new Map<string, boolean>();
            const isOpen = (edge: string) => {
                const known = kinds.get(edge) ?? layout.edge(edge).kind !== 'wall';
                kinds.set(edge, known);
                return known;
            };
            expect(exit && reached.has(chunkKey(exit))).toBe(true);
            // A street of the estate may end, as streets do.
            const isStreets = (key: string) => homeStreetsAt(seed, chunkOfKey(key)) !== undefined;
            const pockets = pocketsOf(reached, isOpen).filter(
                ({ inside }) => inside.size < 12 && !inside.has(chunkKey(start)) && ![...inside].every(isStreets),
            );
            expect(pockets.length, `seed ${seed}`).toBeLessThanOrEqual(6);
        }
    }, 300_000);
});
