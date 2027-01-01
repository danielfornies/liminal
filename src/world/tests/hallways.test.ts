import { archetypes } from '../../design/archetypes';
import { parseSteps } from '../../design/dreamSteps';
import { firstRooms } from '../../design/firstRooms';
import { hallwayConfig } from '../../design/hallways';
import { streetHome } from '../../design/homeWindows';
import { journeyPlan, latestJourney, placeOf } from '../../design/journey';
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

/** Whether the front door of a world opens straight onto a street of home. */
const isOnStreet = (layout: WorldLayout): boolean => layout.chunk(outside).zone !== 'bedroom';

/** What lies outside the house's front door: the first room of a hallway, or the street. */
const outside = neighborOf(bedroomConfig.house, bedroomConfig.frontDoor.side);

describe('the house at night', () => {
    test('lies between the bedroom and the hallway into the dream, or its own street, walled off from all else', () => {
        const { house, door, frontDoor } = bedroomConfig;
        for (const { layout, where } of worlds) {
            expect(layout.startsInHouse, where).toBe(true);
            expect(layout.chunk(house), where).toEqual({
                zone: 'bedroom',
                archetype: 'house',
                ...(isOnStreet(layout) ? { variant: streetHome.variant, finish: streetHome.daylight } : { variant: 0 }),
                elevation: 0,
                mood: 'serene',
            });
            const edges = layout.edgesOf(house);
            expect(edges.s.shape, where).toEqual({ kind: 'door', start: door.span[0], end: door.span[1] });
            expect(edges.w.shape, where).toEqual({ kind: 'door', start: frontDoor.span[0], end: frontDoor.span[1] });
            for (const side of ['n', 'e'] as const) expect(edges[side].shape, where).toEqual({ kind: 'wall' });
        }
    });

    test('gives way to the house by day on waking at home, its front door no way back into the dream', () => {
        const layout = new WorldLayout(4101, { ...emptySave(), preset: defaultPreset });
        layout.commitInfo(bedroomConfig.house);
        layout.commitInfo(outside);
        expect(layout.wakeHome()).toBe(true);
        expect(layout.chunk(bedroomConfig.house)).toMatchObject({ zone: 'house', archetype: 'house' });
        expect(layout.edge(edgeKey(bedroomConfig.house, bedroomConfig.frontDoor.side))).toEqual({ kind: 'wall' });
        expect(layout.isGone(outside)).toBe(false);
        expect(layout.wakeHome()).toBe(false);
    });

    test('is not there in worlds planned before it was, whose hallway leaves by the bedroom door', () => {
        const layout = new WorldLayout(4102, { ...emptySave(), preset: defaultPreset, journey: 14 });
        expect(layout.startsInHouse).toBe(false);
        expect(layout.chunk(bedroomConfig.house).archetype).toBe('homeHallway');
        const { rooms } = walkHallway(layout, bedroomConfig.chunk, bedroomConfig.house);
        expect(rooms).toHaveLength(hallwayConfig.rooms);
    });
});

describe('the hallway out of the house', () => {
    test('has one way through, at the level of the bedroom, to a large first room', () => {
        let small = 0;
        for (const { layout, where } of worlds) {
            if (isOnStreet(layout)) continue;

            const { rooms, beyond } = walkHallway(layout, bedroomConfig.house, outside);
            expect(rooms, where).toHaveLength(hallwayConfig.rooms);
            for (const room of rooms) {
                expect(layout.elevation(room), where).toBe(0);
                expect(layout.chunk(room), where).not.toHaveProperty('finish');
            }
            const { zone, archetype } = layout.chunk(beyond);
            const large = firstRooms[zone];
            if (!large || large.some((id) => id === archetype)) continue;

            // Only where every way out ends beside a higher room is the first one of those that climb to it.
            small++;
            const higher = sides.filter(
                (side) => layout.elevation(neighborOf(beyond, side)) > layout.elevation(beyond),
            );
            expect(higher, where).not.toHaveLength(0);
        }
        expect(small).toBeLessThanOrEqual(1);
    });

    test('names rooms of their own places, and some for each built place Drift starts in', () => {
        for (const [zone, rooms = []] of typedEntries(firstRooms))
            for (const id of rooms) expect(archetypes[id].zone, id).toBe(zone);
        for (const zone of Object.keys(regionConfig.families.baths.zones).filter((id) => id === 'spa'))
            expect(firstRooms).toHaveProperty(zone);
    });
});

describe('custom dreams that begin over the clouds', () => {
    const dreams = ['skyway', 'fallenSky', 'skyway,forest', 'meadow,skyway,fallenSky,forest'];
    // The first three seeds had no way crossing to the hallway's last door, the others one that ran back into the home.
    const seeds = [8, 9, 10, 1, 61, 118];

    test.each(dreams)('lead out of the hallway and on to an exit far from home: %s', (dream) => {
        for (const seed of seeds) {
            const save = { ...emptySave(), steps: parseSteps(dream).steps };
            const layout = new WorldLayout(seed, save);
            const { exit } = layout;
            const where = `${dream} ${seed}`;
            if (!exit) throw new Error(`no exit in ${where}`);
            const { rooms, beyond } = walkHallway(layout, bedroomConfig.house, outside);
            expect(rooms, where).toHaveLength(hallwayConfig.rooms);
            const plan = journeyPlan(seed);
            expect(homeOf(layout, exit).beyond, where).toEqual(layout.save.exitFrom);
            expect(placeOf(plan, homeOf(layout, exit).beyond)?.along, where).toBeGreaterThan(plan.length * 0.5);
            const onward = sides.filter((side) => layout.edge(edgeKey(beyond, side)).kind !== 'wall');
            expect(onward.length, where).toBeGreaterThan(1);
        }
    });
});

describe('custom dreams that cross the clouds', () => {
    test.each([
        { lanes: 'step by more than a room climbs', journey: 25, steps: true },
        { lanes: 'keep one level', journey: latestJourney, steps: false },
    ] as const)('reach their far end and its hallway home where the lanes $lanes', ({ journey, steps }) => {
        for (const seed of [17, 123]) {
            const save = { ...emptySave(), journey, steps: parseSteps('meadow,skyway,fallenSky,forest').steps };
            const layout = new WorldLayout(seed, save);
            const { exit } = layout;
            if (!exit) throw new Error(`no exit in ${seed}`);
            const plan = journeyPlan(seed);
            const { rooms, beyond } = homeOf(layout, exit);
            expect(rooms, `${seed}`).toHaveLength(hallwayConfig.rooms);
            expect(placeOf(plan, beyond)?.along, `${seed}`).toBeGreaterThan(plan.length * 0.5);
            expect(layout.save.rises?.some(({ step }) => step) ?? false, `${seed}`).toBe(steps);

            const reopened = new WorldLayout(seed, parseSave(JSON.parse(JSON.stringify(layout.save))));
            for (const { x, z } of plan.spine.map((point) => ({ x: Math.floor(point.x), z: Math.floor(point.z) })))
                expect(reopened.elevation({ x, z }), `${seed} ${x},${z}`).toBe(layout.elevation({ x, z }));
        }
    });

    test('have their hallway home through the open air where no room has space beside it out of the band', () => {
        for (const seed of [17, 74]) {
            const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps('skyway,skyway,skyway').steps });
            const { exit } = layout;
            if (!exit) throw new Error(`no exit in ${seed}`);
            const plan = journeyPlan(seed);
            const { rooms, beyond } = homeOf(layout, exit);
            expect(rooms, `${seed}`).toHaveLength(hallwayConfig.rooms);
            expect(
                rooms.some((room) => placeOf(plan, room)),
                `${seed}`,
            ).toBe(true);
            expect(new Set(rooms.map((room) => layout.elevation(room))).size, `${seed}`).toBe(1);
            expect(placeOf(plan, beyond)?.along, `${seed}`).toBeGreaterThan(plan.length * 0.5);
        }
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

describe('the doors onto the dream', () => {
    test('stand at the far end of both hallways, between their last room and the place beyond, or are the front door itself', () => {
        for (const { layout, exit, where } of worlds) {
            const out = isOnStreet(layout)
                ? { rooms: [bedroomConfig.house], beyond: outside }
                : walkHallway(layout, bedroomConfig.house, outside);
            const home = homeOf(layout, exit);
            const doors = [out, home].map(({ rooms, beyond }) => {
                const room = rooms[rooms.length - 1];
                return { room, beyond, key: edgeKey(room, sideToward(room, beyond)) };
            });
            expect(layout.dreamDoors, where).toEqual(doors);
            for (const { key } of layout.dreamDoors) expect(layout.edge(key).kind, where).toBe('door');
        }
    });
});
