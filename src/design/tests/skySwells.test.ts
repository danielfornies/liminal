import { build, walkGraph } from '../../construction/tests/archetypeChecks';
import { flood, isEntered, openingCells } from '../../construction/walkGraph';
import { swellAt } from '../../shared/swell';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { parseSteps } from '../dreamSteps';
import { isSkyway, skyLineConfig, skyThresholds, standsOnLand } from '../skyLines';
import { worldConfig } from '../worldConfig';

const { chunkSize } = worldConfig;

/** Dreams over the clouds, among them two whose lanes used to break off in the air: into hell on seeds 15 and 16. */
const dreams = [
    { dream: 'fallenSky,hell', seed: 15 },
    { dream: 'fallenSky,hell', seed: 16 },
    { dream: 'fallenGate,hell', seed: 5 },
    { dream: 'meadow,skyway,forest', seed: 2 },
];

describe.each(dreams)('the ways over the clouds in $dream, world $seed', ({ dream, seed }) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(dream).steps });
    void layout.exit;
    const openTo = (room: ChunkCoordinates) =>
        sides.filter((side) => layout.edge(edgeKey(room, side)).kind !== 'wall').map((side) => neighborOf(room, side));
    const isAloft = (room: ChunkCoordinates) => isSkyway(layout.zoneOf(room));
    const walked = [...(layout.journey?.places ?? [])]
        .filter(([, { deadEnd }]) => deadEnd === undefined)
        .map(([key]) => chunkOfKey(key))
        .filter((room) => isAloft(room) && openTo(room).length);
    const isClimbed = (room: ChunkCoordinates) => {
        const record = layout.chunk(room);
        return standsOnLand(record) || Object.values<string>(skyThresholds).includes(record.archetype);
    };
    const inTheAir = walked.filter((room) => !isClimbed(room));

    test('never end in the air', () => {
        expect(inTheAir.length).toBeGreaterThan(8);
        for (const room of walked) expect(openTo(room).length, chunkKey(room)).toBeGreaterThan(1);
    });

    test('are all one walk, with more than one way on from its foot', () => {
        const [first] = inTheAir;
        const reached = new Set([chunkKey(first)]);
        const rooms = [first];
        for (const room of rooms)
            for (const beyond of openTo(room))
                if (isAloft(beyond) && !reached.has(chunkKey(beyond))) {
                    reached.add(chunkKey(beyond));
                    rooms.push(beyond);
                }
        const leavingBy = walked.filter((room) => openTo(room).some((beyond) => !isAloft(beyond)));
        expect(leavingBy.filter((room) => reached.has(chunkKey(room))).length).toBeGreaterThan(1);
        for (const room of inTheAir) expect(reached.has(chunkKey(room)), chunkKey(room)).toBe(true);
    });

    test('keep one level, but for the great climbs to them', () => {
        expect(new Set(inTheAir.map((room) => layout.elevation(room))).size).toBe(1);
        const climbs = walked.filter(isClimbed).map((foot) => layout.elevation(inTheAir[0]) - layout.elevation(foot));
        for (const climb of climbs) {
            expect(climb).toBeGreaterThan(20);
            expect(climb).toBeLessThanOrEqual(skyLineConfig.ascentToSwells);
        }
    });

    test('climb and fall gently, and meet at every border', () => {
        const heights = inTheAir.flatMap((room) => {
            const { swell } = layout.plannedInfo(room);
            expect(swell).toBeDefined();
            for (const beyond of openTo(room).filter(isAloft)) {
                const other = layout.plannedInfo(beyond).swell;
                const [dx, dz] = [beyond.x - room.x, beyond.z - room.z];
                for (const along of [3, 8, 13]) {
                    const here: Vec2 = dx ? [dx > 0 ? chunkSize : 0, along] : [along, dz > 0 ? chunkSize : 0];
                    const there: Vec2 = [here[0] - dx * chunkSize, here[1] - dz * chunkSize];
                    expect(swellAt(swell, here)).toBeCloseTo(swellAt(other, there), 6);
                }
            }
            return [swellAt(swell, [8, 8])];
        });
        expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1.5);
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(6);
    });

    test('are walked from every way in to every other', () => {
        for (const room of inTheAir) {
            const context = build(layout.commitInfo(room));
            const graph = walkGraph(context);
            // Off the paved way lies open air, which only the railings keep anyone from.
            const [first, ...others] = openingCells(context, graph).map(({ side, cells }) => ({
                side,
                cells: cells.filter(([cell, feet]) => !graph.landing(cell, feet).bare),
            }));
            const reached = flood(graph, first.cells);
            expect([...reached].some((surface) => surface.bare)).toBe(false);
            for (const { side, cells } of others)
                expect(
                    isEntered(graph, reached, cells),
                    `${chunkKey(room)} ${layout.chunk(room).archetype}: ${side} cut off from ${first.side}`,
                ).toBe(true);
        }
    });
});
