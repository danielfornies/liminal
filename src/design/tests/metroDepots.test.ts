import { ChunkContext } from '../../construction/ChunkContext';
import { buildWalkGraph, flood, openingCells } from '../../construction/walkGraph';
import { oppositeSide, type Side } from '../../types/world';
import { chunkOfKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { axisFrame } from '../archetypes/recipes';
import { parseSteps } from '../dreamSteps';
import { carOn, depotConfig, depotRooms } from '../metroDepots';
import { metroPlaceAt } from '../metroLines';

describe('the depots of the metro', () => {
    const { steps } = parseSteps('street,metro,metro,megablock');
    const layout = new WorldLayout(3, { ...emptySave(), steps });
    void layout.exit;
    const rooms = [...(layout.journey?.places.keys() ?? [])]
        .map(chunkOfKey)
        .filter((chunk) => layout.zoneOf(chunk) === 'metro' && layout.chunk(chunk).archetype === 'metroDepot')
        .map((chunk) => layout.commitInfo(chunk));
    type Room = (typeof rooms)[number];
    const tracks = Array.from({ length: depotConfig.tracks }, (_, track) => track);
    const endsOf = (info: Room): readonly [Side, Side] => {
        const { startSide, endSide } = axisFrame(metroPlaceAt(3, info.coordinates).axis);
        return [startSide, endSide];
    };
    const carIn = (info: Room, track: number) => carOn(info, metroPlaceAt(3, info.coordinates), track, endsOf(info));

    test('hold trains, several cars long', () => {
        expect(rooms.length).toBeGreaterThan(40);
        const cars = rooms.flatMap((info) => tracks.flatMap((track) => carIn(info, track) ?? []));
        expect(cars.length).toBeGreaterThan(40);
        expect(cars.filter(({ isJoined }) => isJoined.some(Boolean)).length / cars.length).toBeGreaterThan(0.6);
        expect(cars.some(({ isOpen }) => isOpen)).toBe(true);
    });

    test('join every car to one in the next room that is joined to it', () => {
        let joins = 0;
        for (const info of rooms)
            for (const track of tracks)
                for (const [index, side] of endsOf(info).entries()) {
                    if (!carIn(info, track)?.isJoined[index]) continue;

                    joins++;
                    const next = layout.commitInfo(neighborOf(info.coordinates, side));
                    const back = endsOf(next).indexOf(oppositeSide[side]);
                    expect(carIn(next, track)?.isJoined[back]).toBe(true);
                }
        expect(joins).toBeGreaterThan(20);
    });

    test('keep the ends of a shed and the ways across it clear', () => {
        for (const info of rooms) {
            const isClear = info.record.variant === depotRooms.clear || metroPlaceAt(3, info.coordinates).past === 0;
            if (isClear) expect(tracks.some((track) => carIn(info, track))).toBe(false);
        }
    });

    test('let whoever goes up into an open train walk on through it into the next room', () => {
        let walked = 0;
        for (const info of rooms) {
            const through = tracks.filter(
                (track) => carIn(info, track)?.isOpen && carIn(info, track)?.isJoined.some(Boolean),
            );
            if (!through.length) continue;

            const context = new ChunkContext(info);
            archetypes.metroDepot.build(context);
            const graph = buildWalkGraph(context);
            const ways = openingCells(context, graph);
            // From wherever the shed is come into along its tracks, between any two of them.
            const along = ways.filter(({ side, cells }) => endsOf(info).includes(side) && cells.length > 100);
            const reached = flood(
                graph,
                along.flatMap(({ cells }) => cells),
            );
            const raised = ways.slice(-context.raisedWays.length);
            expect(context.raisedWays.length).toBeGreaterThan(0);
            for (const { cells } of raised)
                expect(
                    cells.some(([cell, feet]) => reached.has(graph.landing(cell, feet))),
                    `${info.coordinates.x},${info.coordinates.z}`,
                ).toBe(true);
            walked += raised.length;
        }
        expect(walked).toBeGreaterThan(10);
    });

    // A world is laid by one edition at a time, so this one looks back last.
    test('are in no world planned before them', () => {
        const older = new WorldLayout(3, { ...emptySave(), steps, journey: 58 });
        expect(rooms.some(({ coordinates }) => older.chunk(coordinates).archetype === 'metroDepot')).toBe(false);
    });
});
