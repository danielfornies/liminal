import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { drainConfig, drainedMost } from '../../design/draining';
import { drownedConfig, takesTheSea } from '../../design/drowned';
import { drawConfig, roomsOfDoor } from '../../design/seaCurrents';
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

/** The middle of a drowned office, and what walks in it. */
const office = () => {
    const context = assembleChunk(drowned('openPlan'));
    const { terrain } = context;
    const contents = { ...context.contents(), landWater: (at: Vec2) => worldLandWater(terrain, at) };
    return new WorldPhysics({ around: () => [contents], chunkAt: () => contents });
};

test('the water closes round whoever walks in, up to where it stands', () => {
    const physics = office();
    const { height, water, surface } = physics.floorAt([2.5 * size, -6.5 * size]);
    expect(water).toBe(true);
    expect(surface - height).toBeCloseTo(waist);
});

test('let out, it stands lower and draws whoever wades there to the door it goes by, until the floor is dry', () => {
    const physics = office();
    const middle: Vec2 = [2.5 * size, -6.5 * size];
    physics.drained = 0.5;
    const { height, surface } = physics.floorAt(middle);
    expect(surface - height).toBeCloseTo(waist - 0.5);

    const to: Vec2 = [middle[0] + 3, middle[1]];
    physics.seaDraws = { to, pace: drainConfig.pace, felt: drawConfig.reach, within: roomsOfDoor(to) };
    const [east, south] = physics.currentAt(middle);
    expect(east).toBeGreaterThan(0.2);
    expect(south).toBeCloseTo(0);

    physics.drained = drainedMost;
    expect(physics.floorAt(middle).water).toBe(false);
});

test('a room that drains by the way on pulls less as less of the sea is left in it', () => {
    const [elevation, level]: [number, number] = [3, 3 + waist];
    const room = {
        ...assembleChunk(drowned('openPlan')).contents(),
        elevation,
        current: { to: [40, 0] as Vec2, pace: 0.4 },
        landWater: () => level,
    };
    const physics = new WorldPhysics({ around: () => [], chunkAt: () => ({ ...room, ground: () => elevation }) });
    expect(physics.currentAt([0, 0])[0]).toBeCloseTo(0.4);
    physics.drained = waist / 2;
    expect(physics.currentAt([0, 0])[0]).toBeCloseTo(0.2);
    physics.drained = drainedMost;
    expect(physics.currentAt([0, 0])[0]).toBeCloseTo(0);
});
