import { describe, expect, it } from 'vitest';
import { parseSteps } from '../../design/dreamSteps';
import {
    estatePlaceAt,
    hillEstateConfig,
    isEstateRoom,
    isHousePlot,
    isStreetRoom,
    liesOnEstate,
    streetAxisAt,
} from '../../design/hillEstate';
import { recordOf } from '../../shared/objects';
import type { ChunkInfo } from '../../types/chunk';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import type { ChunkContext } from '../ChunkContext';
import { flood, isEntered, openingCells } from '../walkGraph';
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
            // A dead end off a street keeps to no plan, but no street and no house stands there.
            if (!isStreetRoom(record.archetype) && !isHousePlot(record.archetype)) continue;

            const here: readonly string[] = [...rooms[estatePlaceAt(worldSeed, coordinates)], climb.room];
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
                if (!isStreetRoom(neighbor.archetype) || shape.kind === 'wall') continue;

                expect(shape.kind).toBe('open');
                expect(['villaStreet', 'villaCrossing', climb.room, ...rooms.avenueCrossing]).toContain(
                    neighbor.archetype,
                );
            }
        }
    });

    it('runs its avenue on under its planes, from one crossing with a side street to the next', () => {
        const stretches = estate.filter(({ record }) => record.archetype === 'planeAvenue');
        expect(stretches.length).toBeGreaterThan(8);
        for (const { worldSeed, coordinates, edges } of stretches) {
            const ends = streetAxisAt(worldSeed, coordinates) === 'x' ? (['w', 'e'] as const) : (['n', 's'] as const);
            for (const side of ends) {
                const { neighbor, shape } = edges[side];
                if (!isStreetRoom(neighbor.archetype) || shape.kind === 'wall') continue;

                expect(shape.kind).toBe('open');
                expect(['planeAvenue', climb.room, ...rooms.avenueCrossing]).toContain(neighbor.archetype);
            }
        }
    });

    it('lets nobody into the garden of a house, by its gate, from the gardens beside it or from the green next door', () => {
        const fenced = estate.filter(
            ({ record, edges }) => !isHousePlot(record.archetype) && sides.some((side) => edges[side].isFenced),
        );
        expect(fenced.length).toBeGreaterThan(50);
        for (const info of fenced) {
            const context = build(info);
            const graph = walkGraph(context);
            const ways = openingCells(context, graph);
            if (!ways.length) continue;

            // From the middle of an opening, which on a street is its road.
            const [{ cells }] = ways;
            const reached = flood(graph, cells.slice(Math.floor(cells.length * 0.45), Math.ceil(cells.length * 0.55)));
            const looked = {
                ...info,
                edges: recordOf(sides, (side) => ({ ...info.edges[side], isFenced: undefined })),
            };
            const beyond = openingCells(
                { info: looked, raisedWays: [] as ChunkContext['raisedWays'] } as ChunkContext,
                graph,
            );
            for (const { side, cells: gate } of beyond)
                if (info.edges[side].isFenced)
                    expect(
                        isEntered(graph, reached, gate),
                        `${info.record.archetype} ${info.coordinates.x},${info.coordinates.z} ${side}`,
                    ).toBe(false);
        }
    });

    it('climbs to its next part by a street that can be walked from its foot to its head', () => {
        const climbs = estate.filter(({ record }) => record.archetype === climb.room);
        expect(climbs.length).toBeGreaterThan(0);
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
