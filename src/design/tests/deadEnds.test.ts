import { ChunkContext } from '../../construction/ChunkContext';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunksOfEdge, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { proceduralZone } from '../../world/zoneMap';
import { archetypes } from '../archetypes';
import { planDoor } from '../doors';
import { journeyPlan, placeOf } from '../journey';
import { addOddities } from '../oddities';

const seeds = [1, 7920, 15839, 23758, 31677, 39596, 47515, 55434];

/** World `seed`, planned once for the tests that only read it. */
const worlds = new Map<number, WorldLayout>();
const worldOf = (seed: number): WorldLayout => {
    const world = worlds.get(seed) ?? new WorldLayout(seed, emptySave());
    worlds.set(seed, world);
    return world;
};

describe('dead ends', () => {
    test('hang off the band, each behind a single narrow door, always there and shut', () => {
        for (const seed of seeds) {
            const plan = journeyPlan(seed);
            const layout = worldOf(seed);
            expect(plan.deadEnds.length).toBeGreaterThanOrEqual(2);
            plan.deadEnds.forEach((deadEnd, index) => {
                const ways = new Set<string>();
                for (const chunk of deadEnd.chunks) {
                    for (const side of sides) {
                        const beyond = placeOf(plan, neighborOf(chunk, side));
                        const key = edgeKey(chunk, side);
                        if (beyond?.deadEnd !== index && layout.edge(key).kind !== 'wall') ways.add(key);
                    }
                }
                expect([...ways].every((key) => key === deadEnd.entrance)).toBe(true);
                const door = layout.edge(deadEnd.entrance);
                if (door.kind === 'wall') return;
                expect(door.kind).toBe('door');
                if (door.kind === 'door') expect(door.end - door.start).toBeLessThan(1.8);
                const [a, b] = chunksOfEdge(deadEnd.entrance).map((chunk) => layout.chunk(chunk).zone);
                expect(planDoor(seed, deadEnd.entrance, a, b)?.initial).toBe(0);
            });
        }
    }, 300_000);

    test('are one theme, walked to their last room, which is marked and strange but over the clouds, and sometimes a glimpse ahead', () => {
        let glimpses = 0;
        for (const seed of seeds) {
            const plan = journeyPlan(seed);
            const layout = worldOf(seed);
            for (const deadEnd of plan.deadEnds) {
                const reached = new Set([chunkKey(deadEnd.from)]);
                const queue = [deadEnd.from];
                while (queue.length) {
                    const chunk = queue.pop() as ChunkCoordinates;
                    for (const side of sides) {
                        const neighbor = neighborOf(chunk, side);
                        if (placeOf(plan, neighbor)?.deadEnd === undefined || reached.has(chunkKey(neighbor))) continue;
                        if (layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
                        reached.add(chunkKey(neighbor));
                        queue.push(neighbor);
                    }
                }
                if (layout.edge(deadEnd.entrance).kind !== 'wall')
                    expect(reached.has(chunkKey(deadEnd.terminus)), `seed ${seed}`).toBe(true);

                for (const chunk of deadEnd.chunks) {
                    const last = chunk === deadEnd.terminus;
                    expect(layout.chunk(chunk).deadEnd === true).toBe(last);
                }
                // One theme throughout, but for a glimpse ahead in its last room.
                const theme = proceduralZone(seed, deadEnd.chunks[0]);
                for (const chunk of deadEnd.chunks.slice(0, -1)) expect(layout.chunk(chunk).zone).toBe(theme);
                if (layout.chunk(deadEnd.terminus).zone !== theme) glimpses++;
            }
            for (const { terminus } of plan.deadEnds) {
                const info = layout.commitInfo(terminus);
                const context = new ChunkContext(info);
                archetypes[info.record.archetype].build(context);
                const strange = addOddities(context).length > 0;
                // Over the clouds nothing stands on the ways and nothing floats beside them.
                expect(strange, `seed ${seed}, ${info.record.archetype}`).toBe(!info.zone.aloft);
            }
        }
        expect(glimpses).toBeGreaterThan(0);
    }, 300_000);
});
