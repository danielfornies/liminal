import { build, walkGraph } from '../../construction/tests/archetypeChecks';
import { buildWalkGraph, flood, isEntered, openingCells } from '../../construction/walkGraph';
import { onceOnlyRooms } from '../../design/onceOnly';
import type { DreamStep } from '../../design/presets';
import { worldConfig } from '../../design/worldConfig';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkOfKey, edgeKey, neighborOf, sideToward } from '../chunkKeys';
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

describe('rooms a world holds once', () => {
    const palaces = [3, 5, 8, 21, 40, 77].map((seed) => {
        const layout = new WorldLayout(seed, { ...emptySave(), steps });
        return { layout, way: walkedOut(layout) };
    });

    it('stand once in every dream with their place in it, in that place', () => {
        for (const { layout } of palaces) {
            const [hall, ...others] = lionHallsOf(layout);
            expect(others).toEqual([]);
            expect(layout.save.once?.lionHall).toEqual(hall);
            expect(layout.zoneOf(hall)).toBe('palace');
        }
    });

    it('are walked through by nearly everyone who keeps to the way on', () => {
        const met = palaces.filter(({ layout, way }) => {
            const [hall] = lionHallsOf(layout);
            return way.some(({ x, z }) => x === hall.x && z === hall.z);
        });
        expect(met.length).toBeGreaterThanOrEqual(palaces.length - 1);
    });

    it('open by doors alone where they are dark, and can be walked into', () => {
        for (const { layout } of palaces) {
            const kinds = Object.values(layout.commitInfo(lionHallsOf(layout)[0]).edges).map(({ shape }) => shape.kind);
            expect(kinds.filter((kind) => kind !== 'wall' && kind !== 'door')).toEqual([]);
            expect(kinds).toContain('door');
        }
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
