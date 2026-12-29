import { archetypes } from '../../design/archetypes';
import { floodableRooms, floodConfig } from '../../design/floods';
import { worldConfig } from '../../design/worldConfig';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { WorldPhysics } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { worldLandWater } from '../terrain';
import { flood, isEntered, openingCells } from '../walkGraph';
import { build, checkRooms, walkGraph } from './archetypeChecks';

const [, deepest] = floodConfig.depth;
const { chunkSize: size } = worldConfig;

/** A room of its kind under water as deep as it comes, with the same water beyond every edge that `runsOn` names. */
const flooded = (id: (typeof floodableRooms)[number], seed: number, runsOn: readonly Side[]): ChunkInfo => {
    const { zone } = archetypes[id];
    const info = new WorldLayout(seed, emptySave(), { zone, archetype: id }).commitInfo({ x: 2, z: -7 });
    const edges = { ...info.edges };
    for (const side of sides) {
        const edge = edges[side];
        const isOpen = runsOn.includes(side) && edge.shape.kind !== 'wall';
        edges[side] = {
            ...edge,
            ...(isOpen ? { shape: { kind: 'open' as const } } : {}),
            neighbor: { ...edge.neighbor, ...(isOpen ? { flood: 0.7 } : {}) },
        };
    }
    return { ...info, edges, record: { ...info.record, flood: deepest } };
};

describe.each(floodableRooms)('%s under water', (id) => {
    const rooms = () =>
        [3, 11, 47, 208].flatMap((seed) =>
            [[], ['n', 's'], ['e', 'w']].map((runsOn) => flooded(id, seed, runsOn as Side[])),
        );

    checkRooms(id, () => rooms().map((info) => ({ info, context: build(info) })));

    test('is waded from every way in to every other, dry in its doorways and as deep as it should be between', () => {
        for (const info of rooms()) {
            const where = `${id} of seed ${info.worldSeed}`;
            const context = build(info);
            const graph = walkGraph(context);
            const [first, ...others] = openingCells(context, graph);
            if (!first) continue;

            const reached = flood(graph, first.cells);
            for (const other of others) expect(isEntered(graph, reached, other.cells), where).toBe(true);
            const waded = [...reached].filter(({ bare }) => bare).map(({ height }) => context.info.elevation - height);
            expect(Math.max(...waded), where).toBeGreaterThan(deepest * 0.7);
            expect(Math.max(...waded), where).toBeLessThanOrEqual(deepest + 0.01);
            for (const { key, shape } of Object.values(info.edges))
                if (shape.kind === 'door') {
                    const side = sides.find((each) => info.edges[each].key === key) ?? 'n';
                    const middle = (shape.start + shape.end) / 2;
                    const inside = {
                        n: [middle, 0.6],
                        s: [middle, size - 0.6],
                        w: [0.6, middle],
                        e: [size - 0.6, middle],
                    };
                    expect(context.groundHeight(inside[side] as Vec2), where).toBeCloseTo(0);
                }
        }
    });

    test('takes whoever walks in down to its bed, with the water round them', () => {
        for (const info of rooms()) {
            const context = build(info);
            const { terrain } = context;
            const contents = {
                ...context.contents(),
                landWater: (position: Vec2) => worldLandWater(terrain, position),
            };
            const physics = new WorldPhysics({ around: () => [contents], chunkAt: () => contents });
            const steps = Array.from({ length: size - 1 }, (_, index) => index + 1);
            const floors = steps.flatMap((x) =>
                steps.map((z) => physics.floorAt([info.coordinates.x * size + x, info.coordinates.z * size + z])),
            );
            const waded = floors.filter(({ water }) => water);
            const deepestStood = Math.max(...waded.map(({ height, surface }) => surface - height));
            expect(deepestStood).toBeGreaterThan(deepest * 0.8);
            expect(deepestStood).toBeLessThan(worldConfig.crouch.eyeHeight);
        }
    });
});
