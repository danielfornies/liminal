import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { proceduralZone } from '../../world/zoneMap';
import type { ArchetypeId } from '../archetypes';
import { estatePlaceAt, hillEstateConfig, isEstateRoom, opensHomeOn, streetArmsAt, streetTwin } from '../hillEstate';
import { railTunnelAt } from '../homeRailway';
import { homeStreetsAt, journeyPlan, placeOf } from '../journey';
import { moodConfig } from '../moods';
import { chunkStrangeness, strangenessConfig } from '../strangeness';
import { villaBuildingAt } from '../villaBuildings';
import { weatherOdds } from '../weather';
import { bedroomConfig } from '../worldConfig';

/**
 * The last set off so far to one side that a street could run off the walk before its first crossing (977 and 209471), or come
 * home straight down from over the clouds (47725).
 */
const seeds = [...Array.from({ length: 10 }, (_, index) => 211 + index * 7919), 977, 209471, 47725];
const worlds = seeds.map((seed) => {
    const layout = new WorldLayout(seed, emptySave());
    return { seed, layout, exit: layout.exit, plan: journeyPlan(seed) };
});

/** Whether a building among the villas, or the tunnel of the railway, takes the place of a room of the estate. */
const isBuiltOver = (seed: number, chunk: ChunkCoordinates): boolean =>
    !!villaBuildingAt(seed, chunk) || !!railTunnelAt(seed, chunk);

/** The rooms of a world's band on the streets of home, on the way out or on the way back, but for those built over. */
const streetsOf = ({ seed, plan }: (typeof worlds)[number], way: 'leaving' | 'returning') =>
    [...plan.places].flatMap(([key, place]) => {
        const [x, z] = key.split(',').map(Number);
        const isHome = Math.abs(x) + Math.abs(z) <= 1;
        const isStreets = homeStreetsAt(seed, { x, z }) === way && !isBuiltOver(seed, { x, z });
        return place.deadEnd === undefined && !isHome && isStreets ? [{ x, z }] : [];
    });

/** Whether a room is one of the estate's own on the level, rather than one that climbs. */
const isLevelRoom = (archetype: ArchetypeId) => isEstateRoom(archetype) && archetype !== hillEstateConfig.climb.room;

describe('the streets of home', () => {
    test('are where every drift sets off, out of the front door onto a street that goes on both ways', () => {
        for (const { seed, layout } of worlds) {
            const [door] = layout.dreamDoors;
            const where = `${seed} ${chunkKey(door.beyond)}`;
            expect(homeStreetsAt(seed, door.beyond), where).toBe('leaving');
            expect(door.room, where).toEqual(bedroomConfig.house);
            expect(estatePlaceAt(seed, door.beyond), where).toBe('street');
            for (const side of ['n', 's'] as const) {
                expect(layout.edge(edgeKey(door.beyond, side)).kind, where).toBe('open');
                expect(homeStreetsAt(seed, neighborOf(door.beyond, side)), where).toBe('leaving');
            }
        }
    });

    test('are nothing but the estate, all at the level of home on the way out', () => {
        for (const world of worlds)
            for (const chunk of streetsOf(world, 'leaving')) {
                if (world.layout.chunk(chunk).zone === 'bedroom') continue;

                expect(proceduralZone(world.seed, chunk)).toBe(hillEstateConfig.zone);
                expect(world.layout.elevation(chunk)).toBe(0);
            }
    });

    test('have nothing wrong with them on the way out, and everything on the way back', () => {
        for (const world of worlds) {
            const { seed, layout } = world;
            for (const chunk of streetsOf(world, 'leaving')) {
                const record = layout.chunk(chunk);
                if (record.zone === 'bedroom') continue;

                expect(chunkStrangeness(seed, chunk)).toBe(0);
                expect(record.mood).toBe(moodConfig.homeStreets.leaving);
                expect(record.mingles).toBeUndefined();
            }
            for (const chunk of streetsOf(world, 'returning')) {
                const record = layout.chunk(chunk);
                if (record.zone === 'bedroom') continue;

                expect(chunkStrangeness(seed, chunk)).toBeGreaterThanOrEqual(strangenessConfig.homecoming[0]);
                expect(record.mood).toBe(moodConfig.homeStreets.returning);
            }
        }
    });

    test('lie under a clear sky for as long as anyone stays', () => {
        const place = { zone: 'backyards', archetype: 'villaStreet', mood: 'serene' } as const;
        expect(weatherOdds({ ...place, isStill: true })).toEqual({ clear: 1 });
        expect(Object.keys(weatherOdds(place) ?? {}).length).toBeGreaterThan(1);
    });

    test('never end at a wall, and all of them are come to on foot', () => {
        for (const world of worlds)
            for (const way of ['leaving', 'returning'] as const) {
                const { seed, layout } = world;
                const streets = streetsOf(world, way).filter((chunk) => streetArmsAt(seed, chunk)?.length);
                expect(streets.length, `${seed}`).toBeGreaterThan(way === 'leaving' ? 90 : 40);
                const first = way === 'leaving' ? layout.dreamDoors[0].beyond : layout.save.exitFrom;
                const walked = first ? [first] : [];
                const reached = new Set(walked.map(chunkKey));
                for (const chunk of walked)
                    for (const side of streetArmsAt(seed, chunk)?.length ? sides : []) {
                        const next = neighborOf(chunk, side);
                        const isShut = layout.edge(edgeKey(chunk, side)).kind === 'wall';
                        if (streetArmsAt(seed, chunk)?.includes(side))
                            expect(isShut, `${seed} ${chunkKey(chunk)} ${side}`).toBe(false);
                        if (isShut || reached.has(chunkKey(next)) || homeStreetsAt(seed, next) !== way) continue;

                        reached.add(chunkKey(next));
                        walked.push(next);
                    }
                for (const chunk of streets) {
                    expect(streetArmsAt(seed, chunk)?.length, `${seed} ${chunkKey(chunk)}`).toBeGreaterThan(1);
                    expect(reached.has(chunkKey(chunk)), `${seed} ${chunkKey(chunk)}`).toBe(true);
                }
            }
    });

    test('lead out by several ways, to places of more than one family', () => {
        for (const world of worlds) {
            const { seed, layout } = world;
            const ways = streetsOf(world, 'leaving').flatMap((chunk) =>
                sides.flatMap((side) => {
                    const beyond = neighborOf(chunk, side);
                    const isOut =
                        homeStreetsAt(seed, beyond) === undefined && streetArmsAt(seed, chunk)?.includes(side);
                    return isOut && placeOf(journeyPlan(seed), beyond) ? [layout.chunk(beyond).zone] : [];
                }),
            );
            expect(ways.length, `${seed}`).toBeGreaterThanOrEqual(4);
            expect(new Set(ways).size, `${seed}`).toBeGreaterThanOrEqual(2);
        }
    });

    test('are the way home, where the exit always stands, off a street', () => {
        for (const { seed, layout, exit, plan } of worlds) {
            const from = layout.save.exitFrom;
            if (!exit || !from) throw new Error(`no hallway home in ${seed}`);

            expect(homeStreetsAt(seed, from), `${seed}`).toBe('returning');
            expect(placeOf(plan, from)?.along, `${seed}`).toBeGreaterThan(plan.length - 5);
            const [way] = sides.filter((side) => layout.chunk(neighborOf(from, side)).zone === 'bedroom');
            expect(opensHomeOn(seed, from, way), `${seed}`).toBe(true);
        }
    });

    test('have the same houses on the way back, each where it stood on the way out', () => {
        let met = 0;
        let turned = 0;
        for (const world of worlds)
            for (const chunk of streetsOf(world, 'returning')) {
                const twin = streetTwin(world.seed, chunk);
                const [there, here] = [twin, chunk].map((each) => world.layout.chunk(each));
                if (homeStreetsAt(world.seed, twin) !== 'leaving') continue;
                if (here.zone !== hillEstateConfig.zone || there.zone !== hillEstateConfig.zone) continue;
                if (Math.abs(twin.x) + Math.abs(twin.z) <= 1) continue;

                // The walk comes back to them over open ground, whatever stood there.
                if (estatePlaceAt(world.seed, chunk) === 'green') continue;

                // At the edge of the land the streets turn where that does, which is not the same on both ways.
                if (estatePlaceAt(world.seed, chunk) !== estatePlaceAt(world.seed, twin)) {
                    turned++;
                    continue;
                }
                // A room beside another place may have to climb to it.
                if ([here, there].every(({ archetype }) => isLevelRoom(archetype)))
                    expect(here.archetype, `${world.seed} ${chunkKey(chunk)}`).toBe(there.archetype);
                met++;
            }
        expect(met / seeds.length).toBeGreaterThan(40);
        expect(turned / met).toBeLessThan(0.4);
    });

    test('can be left on foot, and the exit reached', () => {
        for (const { seed, layout, exit, plan } of worlds) {
            const first = layout.dreamDoors[0].beyond;
            const reached = new Set([chunkKey(first)]);
            const queue = [first];
            for (const chunk of queue)
                for (const side of sides) {
                    const next = neighborOf(chunk, side);
                    if (reached.has(chunkKey(next)) || layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
                    if (!placeOf(plan, next) && layout.chunk(next).zone !== 'bedroom') continue;

                    reached.add(chunkKey(next));
                    queue.push(next);
                }
            expect(exit && reached.has(chunkKey(exit)), `${seed}`).toBe(true);
            const { chunk, door } = bedroomConfig;
            for (const side of sides.filter((each) => each !== door.side))
                expect(layout.edge(edgeKey(chunk, side)).kind, `${seed} ${side}`).toBe('wall');
        }
    });

    test('are not there in worlds planned before them, nor in a preview', () => {
        const earlier = new WorldLayout(5150, { ...emptySave(), journey: 44 });
        expect(homeStreetsAt(5150, earlier.dreamDoors[0].beyond)).toBeUndefined();
        new WorldLayout(5151, emptySave(), { zone: 'backyards' });
        expect(homeStreetsAt(5151, { x: 0, z: -4 })).toBeUndefined();
    });
});
