import { sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { proceduralZone } from '../../world/zoneMap';
import type { ArchetypeId } from '../archetypes';
import { estatePlaceAt, goesOnOver, hillEstateConfig, isEstateRoom, streetTwin } from '../hillEstate';
import { homeStreetsAt, journeyPlan, placeOf } from '../journey';
import { moodConfig } from '../moods';
import { chunkStrangeness, strangenessConfig } from '../strangeness';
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

/** The rooms of a world's band on the streets of home, on the way out or on the way back. */
const streetsOf = ({ seed, plan }: (typeof worlds)[number], way: 'leaving' | 'returning') =>
    [...plan.places].flatMap(([key, place]) => {
        const [x, z] = key.split(',').map(Number);
        const isHome = Math.abs(x) + Math.abs(z) <= 1;
        return place.deadEnd === undefined && !isHome && homeStreetsAt(seed, { x, z }) === way ? [{ x, z }] : [];
    });

/** Whether a room is one of the estate's own on the level, rather than one that climbs. */
const isLevelRoom = (archetype: ArchetypeId) => isEstateRoom(archetype) && archetype !== hillEstateConfig.climb.room;

describe('the streets of home', () => {
    test('are where every drift sets off, down the middle of a street', () => {
        for (const { seed, layout } of worlds) {
            const [door] = layout.dreamDoors;
            const where = `${seed} ${chunkKey(door.beyond)}`;
            expect(homeStreetsAt(seed, door.beyond), where).toBe('leaving');
            expect(['street', 'avenue'], where).toContain(estatePlaceAt(seed, door.beyond));
            const onward = neighborOf(door.beyond, bedroomConfig.door.side);
            expect(layout.edge(edgeKey(door.beyond, bedroomConfig.door.side)).kind, where).toBe('open');
            expect(homeStreetsAt(seed, onward), where).toBe('leaving');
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

    test('are the way home, where the exit always stands, at the end of a street', () => {
        for (const { seed, layout, exit, plan } of worlds) {
            const from = layout.save.exitFrom;
            if (!exit || !from) throw new Error(`no hallway home in ${seed}`);

            expect(homeStreetsAt(seed, from), `${seed}`).toBe('returning');
            expect(placeOf(plan, from)?.along, `${seed}`).toBeGreaterThan(plan.length - 5);
            const [way] = sides.filter((side) => layout.chunk(neighborOf(from, side)).zone === 'bedroom');
            expect(goesOnOver(seed, from, way), `${seed}`).toBe(true);
        }
    });

    test('have the same houses on the way back, each where it stood on the way out', () => {
        let met = 0;
        for (const world of worlds)
            for (const chunk of streetsOf(world, 'returning')) {
                const twin = streetTwin(world.seed, chunk);
                const [there, here] = [twin, chunk].map((each) => world.layout.chunk(each));
                if (homeStreetsAt(world.seed, twin) !== 'leaving') continue;
                if (here.zone !== hillEstateConfig.zone || there.zone !== hillEstateConfig.zone) continue;
                if (Math.abs(twin.x) + Math.abs(twin.z) <= 1) continue;

                // The walk comes back to them over open ground, whatever stood there.
                if (estatePlaceAt(world.seed, chunk) === 'green') continue;

                expect(estatePlaceAt(world.seed, chunk)).toBe(estatePlaceAt(world.seed, twin));
                // A room beside another place may have to climb to it.
                if ([here, there].every(({ archetype }) => isLevelRoom(archetype)))
                    expect(here.archetype, `${world.seed} ${chunkKey(chunk)}`).toBe(there.archetype);
                met++;
            }
        expect(met / seeds.length).toBeGreaterThan(40);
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
