import { describe, expect, test } from 'vitest';
import { ChunkContext } from '../../construction/ChunkContext';
import { buildWalkGraph, flood, openingCells } from '../../construction/walkGraph';
import { type ChunkCoordinates, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { parseSteps } from '../dreamSteps';
import { concourseRunsOn, mallConfig, mallPlaceAt, mallWay } from '../mallHalls';

const around: ChunkCoordinates[] = Array.from({ length: 30 * 30 }, (_, index) => ({
    x: (index % 30) - 20,
    z: Math.floor(index / 30) - 36,
}));

describe('the shopping mall', () => {
    const { steps } = parseSteps('office,mall,mall,parking');
    const layout = new WorldLayout(7, { ...emptySave(), steps });
    const rooms = around
        .filter((chunk) => layout.zoneOf(chunk) === 'mall')
        .map((chunk) => ({ chunk, info: layout.commitInfo(chunk) }));

    test('has every row it is laid in, each of its own rooms', () => {
        expect(rooms.length).toBeGreaterThan(80);
        const { concourse, court, shops, store, back } = mallConfig.rooms;
        const own = { concourse: { ...concourse, ...court }, shops: { ...shops, ...store }, back };
        for (const row of ['concourse', 'shops', 'back'] as const) {
            const laid = rooms.filter(({ chunk }) => mallPlaceAt(7, chunk).row === row);
            expect(laid.length, row).toBeGreaterThan(8);
            expect(
                laid.filter(({ info }) => info.record.archetype in own[row]).length / laid.length,
                row,
            ).toBeGreaterThan(0.7);
        }
    });

    test('has shops that can be walked into from its concourse', () => {
        const fronts = rooms.flatMap(({ chunk, info }) =>
            sides.filter((side) => {
                const beyond = neighborOf(chunk, side);
                const way = layout.zoneOf(beyond) === 'mall' ? mallWay(7, [chunk, beyond]) : undefined;
                return (way === 'front' || way === 'store') && info.edges[side].shape.kind === 'wide';
            }),
        );
        expect(fronts.length).toBeGreaterThan(10);
    });

    test('runs its concourse on the same from both sides', () => {
        let meetings = 0;
        for (const { chunk, info } of rooms)
            for (const side of sides) {
                if (!concourseRunsOn(info, side)) continue;

                meetings++;
                const beyond = layout.commitInfo(neighborOf(chunk, side));
                const back = sides.find((each) => {
                    const next = neighborOf(beyond.coordinates, each);
                    return next.x === chunk.x && next.z === chunk.z;
                });
                expect(back && concourseRunsOn(beyond, back)).toBe(true);
            }
        expect(meetings).toBeGreaterThan(10);
    });

    test('has escalators that can be walked up, and both galleries to walk round', () => {
        const courts = rooms.filter(({ info }) => info.record.archetype === 'mallEscalators');
        expect(courts.length).toBeGreaterThan(0);
        for (const { info } of courts) {
            const context = new ChunkContext(info);
            archetypes.mallEscalators.build(context);
            const graph = buildWalkGraph(context);
            const reached = flood(
                graph,
                openingCells(context, graph).flatMap(({ cells }) => cells),
            );
            const upstairs = graph.surfaces.flat().filter(({ height, free }) => free && height > 4.4);
            expect(upstairs.length).toBeGreaterThan(500);
            expect(upstairs.filter((surface) => reached.has(surface)).length / upstairs.length).toBeGreaterThan(0.9);
        }
    });

    // A world is laid by one edition at a time, so the one that looks back comes last.
    test('is laid in no world planned before it', () => {
        const older = new WorldLayout(7, { ...emptySave(), journey: 63 });
        expect(around.filter((chunk) => older.zoneOf(chunk) === 'mall')).toEqual([]);
    });
});
