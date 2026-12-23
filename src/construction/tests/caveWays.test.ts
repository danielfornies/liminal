import { expect, test } from 'vitest';
import { archetypes } from '../../design/archetypes';
import { openingConfig } from '../../design/worldConfig';
import type { ChunkInfo } from '../../types/chunk';
import { type EdgeShape, sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { buildShell } from '../shell';
import { buildWalkGraph, flood, openingCells } from '../walkGraph';

const seeds = [300, 301, 302, 304, 402, 450];

const narrowest = (shape: EdgeShape): EdgeShape =>
    shape.kind === 'door' ? { ...shape, end: shape.start + openingConfig.door.widthRange[0] } : shape;

/** Caves in a world of `archetype` alone, each of their doors as narrow as a door may be. */
const cavesBehindNarrowDoors = (archetype: 'cavern' | 'caveCrawlway'): ChunkInfo[] =>
    seeds.flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: 'cave', archetype });
        return Array.from({ length: 6 }, (_, index) => {
            const info = layout.commitInfo({ x: 3 + (index % 3) * 2, z: -5 + Math.floor(index / 3) * 3 });
            const [n, s, w, e] = (['n', 's', 'w', 'e'] as const).map((side) => ({
                ...info.edges[side],
                shape: narrowest(info.edges[side].shape),
            }));
            return { ...info, edges: { n, s, w, e } };
        });
    });

/** The openings of each room that cannot be reached on foot from its first. */
const cutOffIn = (infos: readonly ChunkInfo[]): string[] =>
    infos.flatMap((info) => {
        const context = new ChunkContext(info);
        archetypes[info.record.archetype].build(context);
        buildShell(context);
        const graph = buildWalkGraph(context);
        const [first, ...others] = openingCells(context, graph);
        if (!first) return [];

        const reached = flood(graph, first.cells);
        return others
            .filter(({ cells }) => !cells.some(([cell, feet]) => reached.has(graph.landing(cell, feet))))
            .map(({ side }) => `seed ${info.worldSeed} at ${info.coordinates.x},${info.coordinates.z}: ${side}`);
    });

test.each(['cavern', 'caveCrawlway'] as const)('lets a body through the narrowest doors of a %s', (id) => {
    const infos = cavesBehindNarrowDoors(id);
    expect(infos.some(({ edges }) => sides.some((side) => edges[side].shape.kind === 'door'))).toBe(true);
    expect(cutOffIn(infos)).toEqual([]);
});

/** Rooms whose trails come to the bank well away from the bridge, over a bank the rock or a prop could close. */
const bridgeRooms = [
    { archetype: 'chasm', seed: 6109 },
    { archetype: 'ropeGorge', seed: 6110 },
    { archetype: 'lavaAbyss', seed: 5019 },
] as const;

test.each(bridgeRooms)('leaves a way along the bank to the bridge of a $archetype', ({ archetype, seed }) => {
    const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[archetype].zone, archetype });
    const infos = Array.from({ length: 6 }, (_, index) =>
        layout.commitInfo({ x: 3 + (index % 3) * 2, z: -5 + Math.floor(index / 3) * 3 }),
    );
    expect(cutOffIn(infos)).toEqual([]);
});
