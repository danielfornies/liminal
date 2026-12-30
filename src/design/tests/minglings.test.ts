import { ChunkContext } from '../../construction/ChunkContext';
import { buildShell } from '../../construction/shell';
import { buildWalkGraph, flood, openingCells } from '../../construction/walkGraph';
import type { ChunkInfo } from '../../types/chunk';
import { type ChunkCoordinates, oppositeSide, type Side, sides, type ZoneId } from '../../types/world';
import { chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes, climbsIn } from '../archetypes';
import { journeyPlan } from '../journey';
import { meetingConfig, zonesSuiting } from '../meetings';
import { mingle } from '../minglings';
import { zones } from '../zones';

/** Every room of a world with a way into another place. */
const borderRooms = (layout: WorldLayout, seed: number): ChunkCoordinates[] =>
    [...journeyPlan(seed).places.keys()].map(chunkOfKey).filter((coordinates) => {
        const { zone } = layout.chunk(coordinates);
        return sides.some(
            (side) =>
                layout.chunk(neighborOf(coordinates, side)).zone !== zone &&
                layout.edge(edgeKey(coordinates, side)).kind !== 'wall',
        );
    });

/** Such rooms of a real world as they are built, `count` of them spread along its whole walk. */
const borders = (seed: number, count: number): ChunkInfo[] => {
    const layout = new WorldLayout(seed, emptySave());
    const rooms = borderRooms(layout, seed);
    const step = Math.max(1, rooms.length / count);
    return Array.from({ length: Math.min(count, rooms.length) }, (_, index) =>
        layout.commitInfo(rooms[Math.floor(index * step)]),
    );
};

const infos = [11, 4242].flatMap((seed) => borders(seed, 60));

const furnished = (info: ChunkInfo): ChunkContext => {
    const context = new ChunkContext(info);
    archetypes[info.record.archetype].build(context);
    return context;
};

const mingled = infos.map((info) => {
    const context = furnished(info);
    const before = context.mesh.triangleCount;
    const lights = context.lights.length;
    return { info, context, lights: context.lights.length - lights, before, ...mingle(context) };
});

const whereOf = ({ worldSeed, coordinates, record }: ChunkInfo) =>
    `${record.archetype} seed ${worldSeed} at ${coordinates.x},${coordinates.z}`;

describe('places leaking into one another', () => {
    test('a room laid before they did is left exactly as it was', () => {
        for (const info of infos.slice(0, 12)) {
            const { mingles: _, ...record } = info.record;
            const context = furnished({ ...info, record });
            const before = context.mesh.triangleCount;
            expect(mingle(context)).toEqual({ mingled: [], crossings: [] });
            expect(context.mesh.triangleCount).toBe(before);
        }
    });

    test('most borders leak, only through a way in, and only what lies behind it', () => {
        const leaking = mingled.filter((room) => room.mingled.length);
        expect(leaking.length).toBeGreaterThan(infos.length * 0.4);
        for (const { info, mingled: leaks } of leaking)
            for (const { side, from, steps } of leaks) {
                expect(info.edges[side].shape.kind, whereOf(info)).not.toBe('wall');
                // What is felt from further off comes by way of the room's own place.
                expect(steps ? info.record.zone : from).toBe(info.edges[side].neighbor.zone);
                expect(from).not.toBe(info.record.zone);
            }
    });

    test('they leak in many different ways', () => {
        const ways = new Set(mingled.flatMap((room) => room.mingled.map(({ by }) => by)));
        const pairs = new Set<`${ZoneId} ${ZoneId}`>(
            mingled.flatMap((room) => room.mingled.map(({ from }) => `${from} ${room.info.record.zone}` as const)),
        );
        expect(ways.size).toBeGreaterThanOrEqual(8);
        expect(pairs.size).toBeGreaterThanOrEqual(15);
    });

    test('the same room leaks the same way whenever it is built', () => {
        for (const { info, context, mingled: leaks, crossings } of mingled.slice(0, 15)) {
            const again = furnished(info);
            expect(mingle(again)).toEqual({ mingled: leaks, crossings });
            expect(again.mesh.triangleCount).toBe(context.mesh.triangleCount);
        }
    });

    test('what comes in never cuts a way through the room off', () => {
        for (const { info, context } of mingled) {
            const plain = furnished(info);
            for (const each of [plain, context]) buildShell(each);
            const reached = (each: ChunkContext): Side[] => {
                const graph = buildWalkGraph(each);
                const openings = openingCells(each, graph);
                if (!openings.length) return [];

                const seen = flood(graph, openings[0].cells);
                return openings
                    .filter(({ cells }) => cells.some(([cell, feet]) => seen.has(graph.landing(cell, feet))))
                    .map(({ side }) => side);
            };
            expect(reached(context), whereOf(info)).toEqual(reached(plain));
        }
    });
});

describe('lines running on through the wall', () => {
    test('either both rooms lay their half, of one kind and at one point, or the edge carries none', () => {
        let met = 0;
        const kinds = new Set<string>();
        for (const seed of [11, 4242]) {
            const layout = new WorldLayout(seed, emptySave());
            for (const { info, crossings } of mingled.filter(({ info }) => info.worldSeed === seed))
                for (const { side, kind, along } of crossings) {
                    kinds.add(kind);
                    const beyond = furnished(layout.commitInfo(neighborOf(info.coordinates, side)));
                    const other = mingle(beyond).crossings.find((line) => line.side === oppositeSide[side]);
                    // A half may be left out where something stands in its way, but never differ.
                    if (!other) continue;

                    met++;
                    expect(other.kind).toBe(kind);
                    expect(other.along).toBeCloseTo(along, 6);
                }
        }
        expect(met).toBeGreaterThan(3);
        expect(kinds.size).toBeGreaterThanOrEqual(3);
    });
});

describe('rooms on a border', () => {
    test('still climb to every neighbour above them, but on open land, which slopes', () => {
        for (const { edges, record, coordinates } of infos) {
            if (zones[record.zone].terrain) continue;

            for (const side of sides) {
                const { shape, level } = edges[side];
                if (shape.kind === 'wall' || level <= 0.5 || archetypes[record.archetype].connector !== undefined)
                    continue;
                expect(
                    climbsIn(record.archetype, record.zone),
                    `${record.archetype} at ${coordinates.x},${coordinates.z}`,
                ).toBe(true);
            }
        }
    });

    test('often suit what they border, and are of many kinds', () => {
        // A room is only drawn towards its neighbours, so it takes every border of several walks to show.
        const met = [11, 4242, 5, 77, 901].flatMap((seed) => {
            const layout = new WorldLayout(seed, emptySave());
            return borderRooms(layout, seed).map((room) => ({
                archetype: layout.chunk(room).archetype,
                beside: sides.map((side) => layout.chunk(neighborOf(room, side)).zone),
            }));
        });
        const suited = met.filter(({ archetype, beside }) => {
            // A court is made for the building round it.
            const suiting = [...zonesSuiting(archetype), ...(archetypes[archetype].courtOf ?? [])];
            return beside.some((zone) => suiting.includes(zone));
        });
        expect(suited.length / met.length).toBeGreaterThan(meetingConfig.share * 0.4);
        expect(new Set(suited.map(({ archetype }) => archetype)).size).toBeGreaterThan(12);
    });
});
