import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { drownedConfig, takesTheSea } from '../../design/drowned';
import { worldConfig } from '../../design/worldConfig';
import { typedKeys } from '../../shared/objects';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { WorldPhysics } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { worldLandWater } from '../terrain';
import { flood, isEntered, openingCells } from '../walkGraph';
import { walkGraph } from './archetypeChecks';

const [waist] = drownedConfig.depths;
const { chunkSize: size } = worldConfig;

const drowned = (archetype: ArchetypeId, seed = 11): ChunkInfo =>
    new WorldLayout(seed, emptySave(), { zone: archetypes[archetype].zone, archetype, drowned: waist }).commitInfo({
        x: 2,
        z: -7,
    });

const rooms = typedKeys(archetypes).filter((archetype) =>
    takesTheSea({ zone: archetypes[archetype].zone, archetype, finish: 6 }),
);

test.each(rooms)('%s stands in the sea with no floor lower than its doors, and is waded from door to door', (id) => {
    const info = drowned(id);
    // Some hotels are too good for it.
    if (!info.record.drowned) return;

    const context = assembleChunk(info);
    const { floorRegions, elevation, seats } = context.contents();
    expect(info.ground).toBeUndefined();
    for (const { height, water, surface } of floorRegions) {
        expect(water || surface !== undefined).toBe(false);
        expect(height - elevation).toBeGreaterThan(-0.03);
    }
    for (const { posture, hips } of seats)
        if (posture !== 'upright') expect(hips[1] - elevation).toBeGreaterThan(waist);

    const graph = walkGraph(context);
    const [first, ...others] = openingCells(context, graph);
    if (!first) return;

    const reached = flood(graph, first.cells);
    for (const other of others) expect(isEntered(graph, reached, other.cells)).toBe(true);
});

test('the water closes round whoever walks in, up to where it stands', () => {
    const context = assembleChunk(drowned('openPlan'));
    const { terrain } = context;
    const contents = { ...context.contents(), landWater: (at: Vec2) => worldLandWater(terrain, at) };
    const physics = new WorldPhysics({ around: () => [contents], chunkAt: () => contents });
    const { height, water, surface } = physics.floorAt([2.5 * size, -6.5 * size]);
    expect(water).toBe(true);
    expect(surface - height).toBeCloseTo(waist);
});
