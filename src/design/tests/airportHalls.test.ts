import { describe, expect, test } from 'vitest';
import { ChunkContext } from '../../construction/ChunkContext';
import { buildWalkGraph, flood, openingCells } from '../../construction/walkGraph';
import { type ChunkCoordinates, type Side, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { airportConfig, airportPlaceAt, airportSide, bridgeDoorOf, isField, standOf } from '../airportHalls';
import { archetypes, isConnector } from '../archetypes';
import { parseSteps } from '../dreamSteps';

const around: ChunkCoordinates[] = Array.from({ length: 24 * 24 }, (_, index) => ({
    x: (index % 24) - 18,
    z: Math.floor(index / 24) - 36,
}));

describe('the airport', () => {
    const { steps } = parseSteps('office,airport,airport,parking');
    const layout = new WorldLayout(7, { ...emptySave(), steps });
    const rooms = around
        .filter((chunk) => layout.zoneOf(chunk) === 'airport')
        .map((chunk) => ({ chunk, info: layout.commitInfo(chunk) }));

    test('has every row it is laid in, each of its own rooms', () => {
        expect(rooms.length).toBeGreaterThan(100);
        for (const row of airportConfig.rows) {
            const laid = rooms.filter(({ chunk }) => airportPlaceAt(7, chunk).row === row);
            const own = Object.keys(airportConfig.rooms[row]);
            expect(laid.length, row).toBeGreaterThan(8);
            expect(
                laid.filter(({ info }) => own.includes(info.record.archetype)).length / laid.length,
                row,
            ).toBeGreaterThan(0.7);
        }
    });

    test('looks out on its field through glass, the same from both sides', () => {
        let panes = 0;
        for (const { chunk, info } of rooms)
            for (const side of sides) {
                if (airportSide(info, side) !== 'glass') continue;

                panes++;
                const beyond = layout.commitInfo(neighborOf(chunk, side));
                const back = sides.find((each): each is Side => {
                    const next = neighborOf(beyond.coordinates, each);
                    return next.x === chunk.x && next.z === chunk.z;
                });
                expect(back && airportSide(beyond, back)).toBe('glass');
            }
        expect(panes).toBeGreaterThan(20);
    });

    test('has no stair out on the field from one airport to the next', () => {
        const stairs = rooms.filter(({ chunk, info }) => {
            const { row } = airportPlaceAt(7, chunk);
            const isAmong = sides.every((side) => info.edges[side].neighbor.zone === 'airport');
            return isAmong && !['concourse', 'gates'].includes(row) && isConnector(info.record.archetype);
        });
        expect(stairs.map(({ chunk }) => `${chunk.x},${chunk.z}`)).toEqual([]);
        expect(rooms.some(({ info }) => isField(info.record.archetype))).toBe(true);
    });

    const planes = rooms.filter(({ info }) => info.record.archetype === 'airportPlane');

    test('has the whole of any plane it has, its nose to the glass', () => {
        expect(planes.length).toBeGreaterThan(8);
        for (const { info } of planes) {
            const stand = standOf(info);
            const { middle } = stand ?? expect.fail('a plane stands on no stand');
            const nine = [-1, 0, 1].flatMap((dx) =>
                [-1, 0, 1].map((dz) => layout.commitInfo({ x: middle.x + dx, z: middle.z + dz })),
            );
            expect(nine.every(({ record }) => record.archetype === 'airportPlane')).toBe(true);
            expect(new Set(nine.map(({ record }) => record.variant)).size).toBe(9);
            expect(new Set(nine.map((other) => standOf(other)?.cell.join())).size).toBe(9);
            const { deep } = airportPlaceAt(7, info.coordinates);
            expect(stand?.cell[1]).toBe(deep - 1);
        }
    });

    test('has one mood through the whole of a plane, so that it is as far gone at its tail as at its nose', () => {
        for (const { info } of planes) {
            const { middle } = standOf(info) ?? expect.fail('a plane stands on no stand');
            expect(info.record.mood).toBe(layout.commitInfo(middle).record.mood);
        }
    });

    test('has an aisle that runs on through the three rooms a cabin lies in', () => {
        const cabins = planes.filter(({ info }) => standOf(info)?.cell[0] === 0);
        expect(cabins.length).toBeGreaterThan(0);
        for (const { info } of cabins) {
            const context = new ChunkContext(info);
            archetypes.airportPlane.build(context);
            const aisles = context.raisedWays.filter(
                ({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1]) < 1,
            );
            const isMiddle = standOf(info)?.cell[1] === 0;
            expect(aisles.length).toBe(isMiddle ? 2 : 1);
            expect(aisles.every(({ passesOver }) => passesOver === isMiddle)).toBe(true);
        }
    });

    test('can be walked through from a gate to a seat in the plane', () => {
        const build = (info: (typeof rooms)[number]['info']) => {
            const context = new ChunkContext(info);
            archetypes[info.record.archetype].build(context);
            return context;
        };
        const bridges = planes.filter(({ info }) => bridgeDoorOf(info) !== undefined);
        expect(bridges.length).toBeGreaterThan(0);
        for (const { info } of bridges) {
            const glass = sides.filter((side) => airportSide(info, side) === 'glass');
            for (const side of glass) expect(info.edges[side].shape.kind).toBe('door');
            const first = build(info);
            const graph = buildWalkGraph(first);
            const ways = openingCells(first, graph);
            const on = ways[ways.length - 1];
            expect(on.cells[0][1] - info.elevation).toBeCloseTo(3.41);
            for (const side of glass) {
                const from = ways.find((way) => way.side === side) ?? expect.fail('no door in the glass');
                const reached = flood(graph, from.cells);
                expect(on.cells.some(([cell, feet]) => reached.has(graph.landing(cell, feet)))).toBe(true);
            }
            const beside = planes.find(({ chunk }) => {
                const next = neighborOf(info.coordinates, on.side);
                return chunk.x === next.x && chunk.z === next.z;
            });
            const second = build(beside?.info ?? expect.fail('the bridge runs to no plane'));
            const cabin = buildWalkGraph(second);
            const inside = openingCells(second, cabin);
            const aboard = flood(cabin, inside[inside.length - 1].cells);
            // The aisle beside the last row before the curtain, in the middle of the room and at its far end.
            const { turns } = standOf(second.info) ?? expect.fail('no stand');
            const across = Math.round(Math.sin((turns * Math.PI) / 2));
            const along = Math.round(Math.cos((turns * Math.PI) / 2));
            const [x, z] = [8 + across * 6.7, 8 + along * 6.7];
            const cell = Math.floor(z / 0.2) * cabin.count + Math.floor(x / 0.2);
            expect(aboard.has(cabin.landing(cell, second.info.elevation + 3.41))).toBe(true);
        }
    });

    test('has the halls before its gates on its concourse and nowhere else', () => {
        for (const id of ['airportCheckIn', 'airportSecurity'] as const) {
            const halls = rooms.filter(({ info }) => info.record.archetype === id);
            expect(halls.length, id).toBeGreaterThan(0);
            expect(halls.every(({ chunk }) => airportPlaceAt(7, chunk).row === 'concourse')).toBe(true);
        }
    });

    // A world is laid by one edition at a time, so those that look back come last.
    test('has no check-in in worlds planned before there was one', () => {
        const older = new WorldLayout(7, { ...emptySave(), steps, journey: 59 });
        const halls = around.filter((chunk) => older.zoneOf(chunk) === 'airport').map((chunk) => older.chunk(chunk));
        expect(halls.length).toBeGreaterThan(100);
        expect(halls.some(({ archetype }) => archetype === 'airportCheckIn' || archetype === 'airportSecurity')).toBe(
            false,
        );
    });

    test('has the narrow field it had in worlds planned before it was wide', () => {
        const older = new WorldLayout(7, { ...emptySave(), steps, journey: 57 });
        const field = around.filter((chunk) => older.zoneOf(chunk) === 'airport').map((chunk) => older.chunk(chunk));
        expect(field.length).toBeGreaterThan(100);
        expect(field.every(({ variant }) => variant === 0)).toBe(true);
    });

    test('is laid in no world planned before it', () => {
        const older = new WorldLayout(7, { ...emptySave(), journey: 56 });
        expect(around.filter((chunk) => older.zoneOf(chunk) === 'airport')).toEqual([]);
    });
});
