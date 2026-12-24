import { archetypes } from '../../design/archetypes';
import { firstRooms } from '../../design/firstRooms';
import { hallwayConfig } from '../../design/hallways';
import { journeyPlan, placeOf } from '../../design/journey';
import { defaultPreset, type PresetId, presetIds } from '../../design/presets';
import { bedroomConfig, regionConfig } from '../../design/worldConfig';
import { typedEntries } from '../../shared/objects';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf, sideToward } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

const worldOf = (seed: number, preset: PresetId = defaultPreset) => {
    const layout = new WorldLayout(seed, { ...emptySave(), preset });
    const { exit } = layout;
    if (!exit) throw new Error(`no exit in ${seed}`);
    return { layout, exit };
};

/** The rooms walked through from `from`, by its one way on each time, until a room that is no hallway. */
const walkHallway = (layout: WorldLayout, from: ChunkCoordinates, first: ChunkCoordinates) => {
    const rooms: ChunkCoordinates[] = [];
    let [previous, here] = [from, first];
    while (layout.chunk(here).zone === 'bedroom') {
        rooms.push(here);
        const ways = sides
            .filter((side) => layout.edge(edgeKey(here, side)).kind !== 'wall')
            .map((side) => neighborOf(here, side))
            .filter((next) => chunkKey(next) !== chunkKey(previous));
        expect(ways, chunkKey(here)).toHaveLength(1);
        [previous, here] = [here, ways[0]];
    }
    return { rooms, beyond: here };
};

const homeOf = (layout: WorldLayout, exit: ChunkCoordinates) => {
    const [way, ...others] = sides.filter((side) => layout.edge(edgeKey(exit, side)).kind !== 'wall');
    expect(others).toHaveLength(0);
    const { rooms, beyond } = walkHallway(layout, exit, neighborOf(exit, way));
    return { rooms: [exit, ...rooms], beyond };
};

type World = ReturnType<typeof worldOf> & { seed: number; where: string };

/** Worlds of every dream, each of a seed of its own: what a seed is laid by is kept by the seed. */
const worlds: World[] = [];

beforeAll(() => {
    const dreams = [defaultPreset, defaultPreset, ...presetIds];
    dreams.forEach((preset, index) => {
        const seed = 4101 + index * 7919;
        worlds.push({ ...worldOf(seed, preset), seed, where: `${preset} ${seed}` });
    });
}, 300_000);

describe('the hallway out of the bedroom', () => {
    test('has one way through, at the level of the bedroom, to a large first room', () => {
        for (const { layout, where } of worlds) {
            const { rooms, beyond } = walkHallway(layout, bedroomConfig.chunk, bedroomConfig.house);
            expect(rooms, where).toHaveLength(hallwayConfig.rooms);
            for (const room of rooms) {
                expect(layout.elevation(room), where).toBe(0);
                expect(layout.chunk(room), where).not.toHaveProperty('finish');
            }
            const { zone, archetype } = layout.chunk(beyond);
            const large = firstRooms[zone];
            if (large) expect(large, where).toContain(archetype);
        }
    });

    test('names rooms of their own places, and some for each built place Drift starts in', () => {
        for (const [zone, rooms = []] of typedEntries(firstRooms))
            for (const id of rooms) expect(archetypes[id].zone, id).toBe(zone);
        for (const zone of Object.keys(regionConfig.families.baths.zones).filter((id) => id === 'spa'))
            expect(firstRooms).toHaveProperty(zone);
    });
});

describe('the hallway home', () => {
    test('runs straight out of the last room of the dream to the exit, on one floor and out of the band', () => {
        for (const { layout, exit, seed, where } of worlds) {
            const { rooms, beyond } = homeOf(layout, exit);
            expect(rooms, where).toHaveLength(hallwayConfig.rooms);
            expect(beyond, where).toEqual(layout.save.exitFrom);
            expect(new Set(rooms.map((room) => layout.elevation(room))).size, where).toBe(1);
            expect(Math.min(new Set(rooms.map(({ x }) => x)).size, new Set(rooms.map(({ z }) => z)).size)).toBe(1);
            expect(layout.chunk(exit), where).toMatchObject({ archetype: 'exitDoor', finish: 1 });
            const plan = journeyPlan(seed);
            for (const room of rooms) expect(placeOf(plan, room), where).toBeUndefined();
            expect(placeOf(plan, beyond)?.along, where).toBeGreaterThan(plan.length * 0.5);
            for (const room of [beyond, ...rooms.slice(1)])
                expect(layout.commitInfo(room).onward, where).toBe(sideToward(beyond, rooms[2]));
        }
    });

    test('is found again as it was when the world is opened another day', () => {
        const [{ layout, exit, seed }] = worlds;
        const reopened = new WorldLayout(seed, parseSave(JSON.parse(JSON.stringify(layout.save))));
        expect(homeOf(reopened, exit)).toEqual(homeOf(layout, exit));
    });
});

describe('worlds planned before there were hallways', () => {
    test('open from the bedroom straight into the dream, their exit in a room of its own', () => {
        const save = { ...emptySave(), preset: defaultPreset, journey: 7 as const };
        const layout = new WorldLayout(7, save);
        const { exit } = layout;
        expect(layout.chunk(bedroomConfig.house).zone).not.toBe('bedroom');
        expect(save).not.toHaveProperty('exitFrom');
        expect(exit && layout.chunk(exit).zone).not.toBe('bedroom');
    });
});
