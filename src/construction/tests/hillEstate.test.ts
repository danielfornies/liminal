import { describe, expect, it } from 'vitest';
import { parseSteps } from '../../design/dreamSteps';
import { estatePlaceAt, hillEstateConfig, isEstateRoom, liesOnEstate, streetAxisAt } from '../../design/hillEstate';
import type { ChunkInfo } from '../../types/chunk';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { flood, openingCells } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

const { zone, climb, rooms } = hillEstateConfig;

/** Every room of the back gardens in a stretch of a dream that walks through nothing else. */
const gardensOf = (seed: number): ChunkInfo[] => {
    const layout = new WorldLayout(seed, {
        ...emptySave(),
        steps: parseSteps('backyards,backyards,backyards').steps,
    });
    const span = Array.from({ length: 25 }, (_, index) => index - 12);
    return span
        .flatMap((x) => span.map((z) => layout.commitInfo({ x, z })))
        .filter(({ record }) => record.zone === zone && !record.deadEnd);
};

const gardens = [21, 44].flatMap(gardensOf);
const estate = gardens.filter(({ worldSeed, coordinates }) => liesOnEstate(worldSeed, coordinates));

describe('the estate on the hill', () => {
    it('has every room where its plan puts it, and none of them out in the other gardens', () => {
        expect(estate.length).toBeGreaterThan(50);
        for (const { worldSeed, coordinates, record } of estate) {
            const here: readonly string[] = [...rooms[estatePlaceAt(worldSeed, coordinates)], climb.room, 'terraces'];
            expect(here, `${coordinates.x},${coordinates.z}`).toContain(record.archetype);
        }
        for (const { worldSeed, coordinates, record } of gardens)
            if (!liesOnEstate(worldSeed, coordinates)) expect(isEstateRoom(record.archetype)).toBe(false);
    });

    it('runs its streets on from one room to the next with nothing across them', () => {
        for (const { worldSeed, coordinates, record, edges } of estate) {
            if (record.archetype !== 'villaStreet') continue;

            const ends = streetAxisAt(worldSeed, coordinates) === 'x' ? (['w', 'e'] as const) : (['n', 's'] as const);
            for (const side of ends) {
                const { neighbor, shape } = edges[side];
                // The rules may still seal a way off where the walk is not to go.
                if (!isEstateRoom(neighbor.archetype) || shape.kind === 'wall') continue;

                expect(shape.kind).toBe('open');
                expect(['villaStreet', 'villaCrossing', climb.room]).toContain(neighbor.archetype);
            }
        }
    });

    it('climbs to its next part by a street that can be walked from its foot to its head', () => {
        const climbs = estate.filter(({ record }) => record.archetype === climb.room);
        expect(climbs.length).toBeGreaterThan(1);
        for (const info of climbs) {
            const context = build(info);
            const graph = walkGraph(context);
            const openings = openingCells(context, graph);
            const [head] = sides.filter((side) => info.edges[side].level > 0.05);
            const low = openings.find(({ side }) => side !== head);
            const high = openings.find(({ side }) => side === head);
            if (!low || !high) continue;

            const reached = flood(graph, low.cells);
            const top = info.elevation + info.edges[head].level;
            const isUp = graph.surfaces.flat().some((surface) => reached.has(surface) && surface.height > top - 0.1);
            expect(isUp, `${info.coordinates.x},${info.coordinates.z}`).toBe(true);
        }
    });
});
