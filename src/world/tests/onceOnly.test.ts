import { build, walkGraph } from '../../construction/tests/archetypeChecks';
import { buildWalkGraph, flood, isEntered, openingCells } from '../../construction/walkGraph';
import { greatHallRooms, hallPlaceOf, hallVariantOf } from '../../design/greatHall';
import { onceOnlyRooms } from '../../design/onceOnly';
import type { DreamStep } from '../../design/presets';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, edgeKey, neighborOf, sideToward } from '../chunkKeys';
import { blocksRound, pairsRound, squaresRound } from '../roomBlocks';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

const steps: DreamStep[] = [{ zone: 'hotel' }, { zone: 'palace' }, { zone: 'gallery' }];

/** The rooms someone passes through who goes the shortest way from the bedroom to the exit, each built as they come to it. */
const walkedOut = (layout: WorldLayout, most = 400): ChunkCoordinates[] => {
    let here: ChunkCoordinates = { x: 0, z: 0 };
    const way = [here];
    while (!layout.isExit(here) && way.length < most) {
        layout.dreamAhead(here);
        layout.commitInfo(here);
        for (const side of sides) layout.commitInfo(neighborOf(here, side));
        const side = layout.wayOn(here);
        if (!side) break;

        here = neighborOf(here, side);
        way.push(here);
    }
    return way;
};

const swamps: DreamStep[] = [{ zone: 'forest' }, { zone: 'swamp' }, { zone: 'field' }];

const lionHallsOf = ({ save }: WorldLayout) =>
    Object.entries(save.chunks).flatMap(([key, { archetype }]) => (archetype === 'lionHall' ? [chunkOfKey(key)] : []));

/** The hall of the lion: nine rooms or four in a square, or two in a row, the first of them where the save says it stands. */
const hallOf = (layout: WorldLayout) => {
    const first = layout.save.once?.lionHall as ChunkCoordinates;
    const hall = [...blocksRound(first, greatHallRooms), ...squaresRound(first), ...pairsRound(first)].find(
        ({ rooms }) =>
            chunkKey(rooms[0]) === chunkKey(first) &&
            rooms.every((room) => layout.chunk(room).archetype === 'lionHall'),
    );
    if (!hall) throw new Error(`seed ${layout.seed} has no wide hall`);
    return hall;
};

/** The lions of marble in a room, and not one that strayed in, as an oddity these tests let into every room may be. */
const lionsIn = (context: ReturnType<typeof build>) =>
    context
        .contents()
        .sights.filter(
            ({ tone, motif }) => tone === 'wondrous' && motif?.kind === 'animal' && motif.species === 'lion',
        );

describe('rooms a world holds once', () => {
    const palaces = [3, 5, 8, 21, 40, 77].map((seed) => {
        const layout = new WorldLayout(seed, { ...emptySave(), steps });
        return { layout, way: walkedOut(layout) };
    });

    it('stand once in every dream with their place in it, in that place, over several rooms of one floor', () => {
        for (const { layout } of palaces) {
            const { rooms, within } = hallOf(layout);
            expect(lionHallsOf(layout).map(chunkKey).sort(), `seed ${layout.seed}`).toEqual(rooms.map(chunkKey).sort());
            for (const room of rooms) {
                expect(layout.zoneOf(room)).toBe('palace');
                expect(layout.elevation(room)).toBe(layout.elevation(rooms[0]));
            }
            for (const edge of within) expect(layout.edge(edge)).toEqual({ kind: 'open' });
        }
        const great = palaces.filter(({ layout }) => hallOf(layout).rooms.length === greatHallRooms ** 2);
        expect(great.length).toBeGreaterThanOrEqual(palaces.length / 2);
    });

    it('are walked through by nearly everyone who keeps to the way on', () => {
        const met = palaces.filter(({ layout, way }) => {
            const rooms = hallOf(layout).rooms.map(chunkKey);
            return way.some((room) => rooms.includes(chunkKey(room)));
        });
        expect(met.length).toBeGreaterThanOrEqual(palaces.length - 1);
    });

    it('open by doors alone where they are dark, and can be walked through from any to any other', () => {
        for (const { layout } of palaces) {
            const { rooms, within } = hallOf(layout);
            const doors = rooms.flatMap((room) => {
                const context = build(layout.commitInfo(room));
                const graph = walkGraph(context);
                const [first, ...others] = openingCells(context, graph);
                const reached = flood(graph, first.cells);
                for (const { side, cells } of others)
                    expect(isEntered(graph, reached, cells), `seed ${layout.seed}, ${side}`).toBe(true);
                return sides.filter((side) => !within.includes(edgeKey(room, side))).map((side) => edgeKey(room, side));
            });
            const kinds = doors.map((edge) => layout.edge(edge).kind);
            expect(kinds.filter((kind) => kind !== 'wall' && kind !== 'door')).toEqual([]);
            expect(kinds).toContain('door');
        }
    });

    it('hold one lion, which looks towards a side with a door in it', () => {
        for (const { layout } of palaces) {
            const { rooms } = hallOf(layout);
            const looks = new Set(rooms.map((room) => hallPlaceOf(layout.chunk(room).variant).looks));
            expect(looks.size).toBe(1);
            const [towards] = looks;
            const isDoor = rooms.some((room) => layout.edge(edgeKey(room, towards)).kind === 'door');
            expect(isDoor, `seed ${layout.seed}`).toBe(true);
            expect(rooms.flatMap((room) => lionsIn(build(layout.commitInfo(room)))).length).toBe(1);
        }
    });

    it('are come to on foot from every room beside them, up or down to their floor', () => {
        for (const { layout } of palaces) {
            const { rooms } = hallOf(layout);
            const own = new Set(rooms.map(chunkKey));
            const beside = rooms.flatMap((room) =>
                sides
                    .filter((side) => layout.edge(edgeKey(room, side)).kind !== 'wall')
                    .map((side) => neighborOf(room, side))
                    .filter((room) => !own.has(chunkKey(room))),
            );
            expect(beside.length).toBeGreaterThan(0);
            for (const room of beside) {
                const context = build(layout.commitInfo(room));
                const graph = walkGraph(context);
                const [first, ...others] = openingCells(context, graph);
                const reached = flood(graph, first.cells);
                for (const { side, cells } of others)
                    expect(isEntered(graph, reached, cells), `seed ${layout.seed}, ${chunkKey(room)} ${side}`).toBe(
                        true,
                    );
            }
        }
    });

    it('lose nobody their way: whoever sets out still comes to the exit', () => {
        for (const { layout, way } of palaces)
            expect(layout.isExit(way[way.length - 1]), `seed ${layout.seed}`).toBe(true);
    });

    it('tell each of nine rooms its place, and read it back', () => {
        for (const looks of sides)
            for (const cell of [undefined, [0, 0], [2, 0], [1, 1], [0, 2], [2, 2]] as const) {
                const place = cell ? { looks, cell: [...cell] as Vec2 } : { looks };
                expect(hallPlaceOf(hallVariantOf(place))).toEqual(place);
            }
    });

    it('keep every light in the room it burns in, whichever way the lion looks', () => {
        const { rooms, layout } = palaces.map((palace) => ({ ...hallOf(palace.layout), ...palace }))[1];
        for (const room of rooms)
            for (const looks of sides) {
                const info = layout.commitInfo(room);
                const variant = hallVariantOf({ ...hallPlaceOf(info.record.variant), looks });
                const { fixtures } = build({ ...info, record: { ...info.record, variant } }).contents();
                for (const { position } of fixtures) {
                    const at = [position[0], position[2]].map((value) => Math.floor(value / worldConfig.chunkSize));
                    expect(at).toEqual([room.x, room.z]);
                }
            }
    });

    it('keep to the one room they were built in, in a save from before the hall grew', () => {
        const [{ layout }] = palaces;
        const alone = layout.commitInfo(hallOf(layout).rooms[0]);
        const library = { zone: 'palace', archetype: 'library', variant: 0 } as const;
        const doorway = { shape: { kind: 'door', start: 7, end: 9 }, neighbor: library } as const;
        const shut = Object.fromEntries(
            sides.map((side) => [side, { ...alone.edges[side], ...doorway }]),
        ) as typeof alone.edges;
        const context = build({ ...alone, record: { ...alone.record, variant: 0 }, edges: shut });
        const graph = walkGraph(context);
        const [first, ...others] = openingCells(context, graph);
        const reached = flood(graph, first.cells);
        for (const { cells } of others) expect(isEntered(graph, reached, cells)).toBe(true);
        expect(lionsIn(context).length).toBe(1);
    });

    it('stand nowhere in a dream without their place', () => {
        const layout = new WorldLayout(5, { ...emptySave(), steps: [{ zone: 'sewer' }, { zone: 'cave' }] });
        walkedOut(layout, 60);
        for (const room of onceOnlyRooms) expect(layout.save.once?.[room]).toBeUndefined();
        expect(lionHallsOf(layout)).toEqual([]);
    });

    it('stay where they were settled, read back from the save', () => {
        const [{ layout }] = palaces;
        const again = new WorldLayout(layout.seed, parseSave(JSON.parse(JSON.stringify(layout.save))));
        expect(again.save.once).toEqual(layout.save.once);
        walkedOut(again);
        expect(lionHallsOf(again)).toEqual(lionHallsOf(layout));
    });
});

/** The closed edges between two rooms of the swamp that were built, as the first of the two sees them. */
const banksOf = (layout: WorldLayout) =>
    Object.keys(layout.save.chunks).flatMap((key) => {
        const room = chunkOfKey(key);
        if (layout.zoneOf(room) !== 'swamp') return [];

        const { edges } = layout.commitInfo(room);
        return (['e', 's'] as const)
            .filter((side) => edges[side].shape.kind === 'wall' && edges[side].neighbor.zone === 'swamp')
            .map((side) => ({ room, side, beyond: neighborOf(room, side), isSheer: !!edges[side].isSheer }));
    });

describe('the tunnel out of the swamp', () => {
    const walks = [1, 2, 3, 4, 5, 6, 7, 11].map((seed) => {
        const layout = new WorldLayout(seed, { ...emptySave(), steps: swamps });
        return { layout, way: walkedOut(layout) };
    });
    const tunnelOf = ({ save }: WorldLayout) => save.once?.wolfTunnel as ChunkCoordinates;
    const standsAt = (tunnel: ChunkCoordinates) => (room: ChunkCoordinates) =>
        room.x === tunnel.x && room.z === tunnel.z;

    it('is come through by everyone on the way to the exit', () => {
        for (const { layout, way } of walks) {
            const tunnel = tunnelOf(layout);
            expect(tunnel, `seed ${layout.seed}`).toBeDefined();
            expect(way.some(standsAt(tunnel)), `seed ${layout.seed}`).toBe(true);
            expect(layout.isExit(way[way.length - 1])).toBe(true);
            expect(layout.chunk(tunnel).archetype).toBe('wolfTunnel');
        }
    });

    it('stands late in the swamp, and leads out by the side the way does', () => {
        for (const { layout, way } of walks) {
            const at = way.findIndex(standsAt(tunnelOf(layout)));
            const { onward, edges } = layout.commitInfo(way[at]);
            expect(onward && neighborOf(way[at], onward)).toEqual(way[at + 1]);
            expect(onward && edges[onward].shape.kind).toBe('wide');
        }
    });

    it('can be crawled through from every way in, whatever land it stands on', () => {
        for (const { layout } of walks) {
            const context = build(layout.commitInfo(tunnelOf(layout)));
            const graph = walkGraph(context);
            const [first, ...others] = openingCells(context, graph);
            const reached = flood(graph, first.cells);
            for (const { side, cells } of others)
                expect(isEntered(graph, reached, cells), `seed ${layout.seed}, ${side}`).toBe(true);
            // Nobody walks through it upright.
            const upright = buildWalkGraph(context, worldConfig.bodyHeight);
            const standing = flood(upright, openingCells(context, upright)[0].cells);
            const ways = openingCells(context, upright).filter(({ cells }) => isEntered(upright, standing, cells));
            expect(ways.length, `seed ${layout.seed}`).toBeLessThanOrEqual(others.length);
        }
    });

    it('is not got round over a bank of mud: whoever climbs one could have walked round it, short of the tunnel', () => {
        const banks = walks.flatMap(({ layout }) => banksOf(layout).map((bank) => ({ layout, ...bank })));
        const low = banks.filter(({ isSheer }) => !isSheer);
        expect(low.length).toBeGreaterThan(0);
        expect(low.length).toBeLessThan(banks.length);
        for (const { layout, room, side } of low) {
            const tunnel = tunnelOf(layout);
            const shut = sides.map((each) => edgeKey(tunnel, each));
            expect(layout.meetsWithout(edgeKey(room, side), shut), `seed ${layout.seed}`).toBe(true);
        }
    });

    it('is the only way on: with it shut, nobody comes to the far side of it', () => {
        for (const { layout, way } of walks) {
            const at = way.findIndex(standsAt(tunnelOf(layout)));
            const [room, next] = [way[at], way[at + 1]];
            expect(layout.meetsWithout(edgeKey(room, sideToward(room, next)), [], 14), `seed ${layout.seed}`).toBe(
                false,
            );
        }
    });
});
