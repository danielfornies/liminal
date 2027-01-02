import { borderPoint, openSpanOf } from '../../construction/edgeFrame';
import { build, walkGraph } from '../../construction/tests/archetypeChecks';
import { flood, isEntered, openingCells } from '../../construction/walkGraph';
import { dipConfig } from '../../design/dips';
import { parseSteps } from '../../design/dreamSteps';
import { worldConfig } from '../../design/worldConfig';
import { swellAt } from '../../shared/swell';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, oppositeSide, type Side, sides } from '../../types/world';
import { chunkKey, chunkOfKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave, type WorldSave } from '../worldSave';

const { chunkSize: size } = worldConfig;

const worldOf = (seed: number): { save: WorldSave; layout: WorldLayout } => {
    const save = { ...emptySave(), steps: parseSteps('street,metro,metro').steps };
    return { save, layout: new WorldLayout(seed, save) };
};

/** The rooms along the walk that lie in a tunnel that dips. */
const dippedIn = (layout: WorldLayout): ChunkCoordinates[] =>
    [...(layout.journey?.places ?? [])].map(([key]) => chunkOfKey(key)).filter((room) => layout.dipAt(room));

/** A point on a side of a room, `along` metres down it. */
const pointOn = (side: Side, along: number): Vec2 => borderPoint(size, side, along);

describe.each([1, 2])('the tunnels that dip under water in world %i', (seed) => {
    const { layout } = worldOf(seed);
    const rooms = dippedIn(layout);

    test('come in runs, level at either end and under water between', () => {
        expect(rooms.length).toBeGreaterThanOrEqual(dipConfig.run.least);
        const heights = rooms.flatMap((room) => layout.dipAt(room)?.heights ?? []);
        // Where two rooms of even the shortest run meet, most of the way down.
        expect(Math.min(...heights)).toBeLessThan(-0.7 * dipConfig.run.least * size * dipConfig.fall);
        const deepest = rooms.map((room) => {
            const { swell, waterline = 0 } = layout.plannedInfo(room);
            return waterline - Math.min(...(swell?.heights ?? []));
        });
        expect(Math.max(...deepest)).toBeGreaterThan(dipConfig.depth[0] * 0.8);
        expect(Math.max(...deepest)).toBeLessThanOrEqual(dipConfig.depth[1] + 0.01);
    });

    test('meet the next room at every way out, and never slope steeply', () => {
        for (const room of rooms) {
            const info = layout.plannedInfo(room);
            const { swell } = info;
            for (const side of sides) {
                const { shape } = info.edges[side];
                const span = openSpanOf(shape);
                if (!span) continue;

                const beyond = layout.plannedInfo(neighborOf(room, side));
                for (const along of [span[0], (span[0] + span[1]) / 2, span[1]])
                    expect(swellAt(swell, pointOn(side, along)), chunkKey(room)).toBeCloseTo(
                        swellAt(beyond.swell, pointOn(oppositeSide[side], along)),
                        4,
                    );
            }
            for (let along = 0; along < size; along++) {
                const [x, z] = [along, along + 1].map((at) => swellAt(swell, [8, at]));
                expect(Math.abs(x - z)).toBeLessThan(0.14);
            }
        }
    });

    test('are walked from one end to the other', () => {
        for (const room of rooms) {
            const context = build(layout.plannedInfo(room));
            const graph = walkGraph(context);
            const [first, second] = openingCells(context, graph);
            expect(isEntered(graph, flood(graph, first.cells), second.cells), chunkKey(room)).toBe(true);
        }
    });
});

test('a tunnel cut to its slope stays within what a room may cost', () => {
    const { layout } = worldOf(1);
    for (const room of dippedIn(layout)) {
        const triangles = build(layout.plannedInfo(room))
            .mesh.entries()
            .reduce((sum, entry) => sum + entry.positions.length / 9, 0);
        expect(triangles, chunkKey(room)).toBeLessThan(100_000);
    }
});

test('a run is settled whole as its first room is built, and read back as it was', () => {
    const { layout, save } = worldOf(2);
    const [first] = dippedIn(layout);
    const before = dippedIn(layout).map((room) => layout.dipAt(room));
    layout.commitInfo(first);
    expect(Object.keys(save.dips ?? {}).length).toBeGreaterThanOrEqual(dipConfig.run.least);
    const again = new WorldLayout(2, parseSave(JSON.parse(JSON.stringify(save))));
    expect(dippedIn(again).map((room) => again.dipAt(room))).toEqual(before);
});
