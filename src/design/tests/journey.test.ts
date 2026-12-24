import { ChunkContext } from '../../construction/ChunkContext';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunksOfEdge, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave, parseSave } from '../../world/worldSave';
import { districtOf, proceduralZone } from '../../world/zoneMap';
import { archetypes } from '../archetypes';
import { planDoor } from '../doors';
import {
    type JourneyPlan,
    journeyConfig,
    journeyEditions,
    journeyPlan,
    latestJourney,
    placeOf,
    useJourneyEdition,
} from '../journey';
import { addOddities } from '../oddities';
import { type DreamStep, defaultDream, defaultPreset, presetDream, presetIds, useDream, worldPreset } from '../presets';
import { transitionConfig } from '../transitions';
import { regionConfig } from '../worldConfig';

const seeds = [1, 7920, 15839, 23758, 31677, 39596, 47515, 55434];

/** The families of a plan's stretches, in order. */
const familiesOf = (plan: JourneyPlan) => plan.stretches.map(({ family }) => family);

const coordinatesOf = (key: string): ChunkCoordinates => {
    const [x, z] = key.split(',').map(Number);
    return { x, z };
};

describe('the journey', () => {
    test('sets off out of the bedroom door and runs a long way through every family to its far end', () => {
        for (const seed of seeds) {
            const plan = journeyPlan(seed);
            const { length } = journeyEditions[latestJourney];
            expect(plan.edition).toBe(latestJourney);
            expect(plan.length).toBeGreaterThanOrEqual(length[0]);
            expect(plan.length).toBeLessThanOrEqual(length[1]);
            expect(new Set(familiesOf(plan)).size).toBe(Object.keys(regionConfig.families).length);
            // The bedroom door faces north, towards -z.
            const end = plan.spine[plan.spine.length - 1];
            expect(end.z).toBeLessThan(-plan.length * 0.6);
        }
    });

    test('is wide enough for many ways through', () => {
        for (const seed of seeds) {
            const plan = journeyPlan(seed);
            const band = [...plan.places.values()].filter((place) => place.deadEnd === undefined);
            expect(band.length / plan.length).toBeGreaterThan(6);
        }
    });

    test('lays families of themes one after the other from the baths, each related to the one before', () => {
        const ignored = new Set<string>([...transitionConfig.connective, ...journeyConfig.leaksAnywhere]);
        const themesOf = (id: keyof typeof regionConfig.families) => {
            const { zones, pockets } = regionConfig.families[id];
            return new Set([...Object.keys(zones), ...Object.keys(pockets)].filter((zone) => !ignored.has(zone)));
        };
        for (const seed of seeds) {
            const families = familiesOf(journeyPlan(seed));
            expect(families[0]).toBe('baths');
            expect(new Set(families).size).toBe(families.length);
            for (let index = 1; index < families.length; index++) {
                const before = themesOf(families[index - 1]);
                expect([...themesOf(families[index])].some((zone) => before.has(zone))).toBe(true);
            }
        }
    });

    test('changes theme slowly: each stretch of the way lies further on through its families', () => {
        for (const seed of seeds) {
            const plan = journeyPlan(seed);
            const quarters = [0, 0, 0, 0].map(() => ({ sum: 0, count: 0 }));
            for (const [key, place] of plan.places) {
                if (place.deadEnd !== undefined || place.along < 6) continue;
                const index = familiesOf(plan).indexOf(districtOf(seed, coordinatesOf(key)).family);
                if (index < 0) continue;
                const quarter = quarters[Math.min(3, Math.floor((place.along / plan.length) * 4))];
                quarter.sum += index;
                quarter.count++;
            }
            const averages = quarters.filter(({ count }) => count).map(({ sum, count }) => sum / count);
            for (let index = 1; index < averages.length; index++)
                expect(averages[index], `seed ${seed}`).toBeGreaterThan(averages[index - 1]);
        }
    });
});

describe('dead ends', () => {
    test('hang off the band, each behind a single narrow door, always there and shut', () => {
        for (const seed of seeds) {
            const plan = journeyPlan(seed);
            const layout = new WorldLayout(seed, emptySave());
            expect(plan.deadEnds.length).toBeGreaterThanOrEqual(2);
            plan.deadEnds.forEach((deadEnd, index) => {
                const ways = new Set<string>();
                for (const chunk of deadEnd.chunks) {
                    for (const side of sides) {
                        const beyond = placeOf(plan, neighborOf(chunk, side));
                        const key = edgeKey(chunk, side);
                        if (beyond?.deadEnd !== index && layout.edge(key).kind !== 'wall') ways.add(key);
                    }
                }
                expect([...ways].every((key) => key === deadEnd.entrance)).toBe(true);
                const door = layout.edge(deadEnd.entrance);
                if (door.kind === 'wall') return;
                expect(door.kind).toBe('door');
                if (door.kind === 'door') expect(door.end - door.start).toBeLessThan(1.8);
                const [a, b] = chunksOfEdge(deadEnd.entrance).map((chunk) => layout.chunk(chunk).zone);
                expect(planDoor(seed, deadEnd.entrance, a, b)?.initial).toBe(0);
            });
        }
    }, 300_000);

    test('are one theme, walked to their last room, which is marked and always strange, and sometimes a glimpse ahead', () => {
        let glimpses = 0;
        for (const seed of seeds) {
            const plan = journeyPlan(seed);
            const layout = new WorldLayout(seed, emptySave());
            for (const deadEnd of plan.deadEnds) {
                const reached = new Set([chunkKey(deadEnd.from)]);
                const queue = [deadEnd.from];
                while (queue.length) {
                    const chunk = queue.pop() as ChunkCoordinates;
                    for (const side of sides) {
                        const neighbor = neighborOf(chunk, side);
                        if (placeOf(plan, neighbor)?.deadEnd === undefined || reached.has(chunkKey(neighbor))) continue;
                        if (layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
                        reached.add(chunkKey(neighbor));
                        queue.push(neighbor);
                    }
                }
                if (layout.edge(deadEnd.entrance).kind !== 'wall')
                    expect(reached.has(chunkKey(deadEnd.terminus)), `seed ${seed}`).toBe(true);

                for (const chunk of deadEnd.chunks) {
                    const last = chunk === deadEnd.terminus;
                    expect(layout.chunk(chunk).deadEnd === true).toBe(last);
                }
                // One theme throughout, but for a glimpse ahead in its last room.
                const theme = proceduralZone(seed, deadEnd.chunks[0]);
                for (const chunk of deadEnd.chunks.slice(0, -1)) expect(layout.chunk(chunk).zone).toBe(theme);
                if (layout.chunk(deadEnd.terminus).zone !== theme) glimpses++;
            }
            for (const { terminus } of plan.deadEnds) {
                const info = layout.commitInfo(terminus);
                const context = new ChunkContext(info);
                archetypes[info.record.archetype].build(context);
                expect(addOddities(context).length, `seed ${seed}, ${info.record.archetype}`).toBeGreaterThan(0);
            }
        }
        expect(glimpses).toBeGreaterThan(0);
    }, 300_000);
});

describe('worlds planned by an earlier edition of the journey', () => {
    test('keep the walk they were planned with, and new worlds of the same seed take the latest', () => {
        const seed = 7920;
        const save = emptySave();
        save.journey = 1;
        const earlier = new WorldLayout(seed, save);
        const exit = earlier.exit;
        const short = journeyPlan(seed);
        expect(short.edition).toBe(1);
        expect(short.stretches).toHaveLength(4);
        expect(short.length).toBeLessThanOrEqual(journeyEditions[1].length[1]);
        expect(placeOf(short, exit as ChunkCoordinates)?.along).toBeGreaterThan(short.length * 0.5);

        const stored = JSON.parse(JSON.stringify(save));
        new WorldLayout(seed, emptySave());
        expect(journeyPlan(seed).length).toBeGreaterThan(short.length * 2);

        const reopened = new WorldLayout(seed, parseSave(stored));
        expect(journeyPlan(seed)).toBe(short);
        expect(reopened.exit).toEqual(exit);
        useJourneyEdition(seed, latestJourney);
    }, 60_000);
});

describe('worlds from before there were journeys', () => {
    test('keep no bounds', () => {
        const seed = 15839;
        const save = emptySave();
        save.exit = { x: 5, z: -2 };
        const legacy = new WorldLayout(seed, save);
        const bounded = new WorldLayout(seed, emptySave());
        const plan = journeyPlan(seed);
        let walledOff = 0;
        let open = 0;
        for (const [key, place] of plan.places) {
            if (place.deadEnd !== undefined) continue;
            const chunk = coordinatesOf(key);
            for (const side of sides) {
                if (placeOf(plan, neighborOf(chunk, side))) continue;
                const edge = edgeKey(chunk, side);
                if (bounded.edge(edge).kind === 'wall') walledOff++;
                if (legacy.edge(edge).kind !== 'wall') open++;
            }
        }
        expect(walledOff).toBeGreaterThan(50);
        expect(open).toBeGreaterThan(10);
        expect(legacy.exit).toEqual({ x: 5, z: -2 });
    }, 60_000);
});

describe('worlds of a preset', () => {
    test('walk through every family of their preset and no other, from the one it starts with', () => {
        for (const preset of presetIds.filter((id) => id !== defaultPreset)) {
            const { start, families } = worldPreset(preset);
            const own = new Set(Object.keys(families));
            for (const seed of seeds) {
                useDream(seed, presetDream(preset));
                try {
                    const plan = journeyPlan(seed);
                    const families = familiesOf(plan);
                    expect(families[0]).toBe(start);
                    expect(new Set(families).size).toBe(families.length);
                    expect(families.every((family) => own.has(family))).toBe(true);
                    expect(families).toHaveLength(own.size);
                    for (const [key, place] of plan.places) {
                        if (place.along < 8) continue;
                        const { family } = districtOf(seed, coordinatesOf(key));
                        expect(own.has(family), `${preset} ${seed} ${key} ${family}`).toBe(true);
                    }
                } finally {
                    useDream(seed, defaultDream);
                }
            }
        }
    }, 60_000);

    test('leave out the themes their preset turns off', () => {
        for (const seed of seeds.slice(0, 4)) {
            useDream(seed, presetDream('stillWater'));
            try {
                const plan = journeyPlan(seed);
                for (const [key, place] of plan.places)
                    if (place.along >= 8) expect(districtOf(seed, coordinatesOf(key)).zone).not.toBe('desert');
            } finally {
                useDream(seed, defaultDream);
            }
        }
    }, 60_000);

    test('are laid by the preset their save names, and the same seed without one drifts', () => {
        const seed = 23758;
        const save = emptySave();
        save.preset = 'farWeather';
        const layout = new WorldLayout(seed, parseSave(JSON.parse(JSON.stringify(save))));
        expect(layout.dream).toEqual(presetDream('farWeather'));
        expect(familiesOf(journeyPlan(seed))[0]).toBe('land');

        expect(new WorldLayout(seed, emptySave()).dream).toEqual(defaultDream);
        expect(familiesOf(journeyPlan(seed))[0]).toBe('baths');
    });
});

describe('custom dreams', () => {
    const steps: DreamStep[] = [
        { zone: 'office' },
        { zone: 'spa', archetype: 'grandPool' },
        { zone: 'desert' },
        { zone: 'forest' },
    ];
    const customSave = () => {
        const save = emptySave();
        save.steps = steps;
        return parseSave(JSON.parse(JSON.stringify(save)));
    };

    test('walk through their places in order, each holding a stretch of the way', () => {
        for (const seed of seeds.slice(0, 4)) {
            const layout = new WorldLayout(seed, customSave());
            try {
                expect(layout.dream).toEqual({ kind: 'custom', steps });
                const plan = journeyPlan(seed);
                const { stepLength } = journeyEditions[latestJourney];
                expect(plan.length).toBe(steps.length * stepLength);
                const counts = steps.map(() => ({ own: 0, all: 0 }));
                for (const [key, place] of plan.places) {
                    if (place.deadEnd !== undefined) continue;
                    const index = Math.min(steps.length - 1, Math.floor(place.along / stepLength));
                    counts[index].all++;
                    if (districtOf(seed, coordinatesOf(key)).zone === steps[index].zone) counts[index].own++;
                }
                for (const [index, { own, all }] of counts.entries())
                    expect(own / all, `seed ${seed} step ${index}`).toBeGreaterThan(0.6);
            } finally {
                useDream(seed, defaultDream);
            }
        }
    }, 60_000);

    test('build the rooms of a step that names an archetype from it, but where they must climb', () => {
        const seed = seeds[1];
        const layout = new WorldLayout(seed, customSave());
        try {
            const plan = journeyPlan(seed);
            const rooms = [...plan.places.keys()]
                .map((key) => layout.chunk(coordinatesOf(key)))
                .filter(({ zone }) => zone === 'spa');
            const asked = rooms.filter(({ archetype }) => archetype === 'grandPool');
            expect(rooms.length).toBeGreaterThan(20);
            expect(asked.length / rooms.length).toBeGreaterThan(0.6);
        } finally {
            useDream(seed, defaultDream);
        }
    }, 60_000);
});
