import { valueNoise } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, type Side, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave, parseSave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { layCoast, middleOf } from '../coast';
import { bayConfig, headlandsBy, layBays, seawardWidthAt, standoffAt } from '../coastBays';
import { bedDepth, coastConfig, coastLand, type SeaProfile, seaProfiles, waterlineOf } from '../coastLand';
import { coastRoadConfig, roadSoil } from '../coastRoads';
import { dreamerPresets, freshDreamer } from '../dreamer';
import { parseSteps } from '../dreamSteps';
import { waveMannerOf } from '../greatWave';
import { journeyEditions, latestJourney, useJourneyEdition } from '../journey';
import { bedSoil } from '../seaFloors';
import { shoreStyles } from '../shores';
import { worldConfig } from '../worldConfig';

const seeds = [7, 11, 23];
const size = 16;
const profiles = Object.keys(seaProfiles) as SeaProfile[];

/** The chunks of the sea within `reach` of the band, sampled along a world's walk. */
const seaAlong = (layout: WorldLayout, reach = 9): ChunkCoordinates[] => {
    const found = new Map<string, ChunkCoordinates>();
    for (const { x, z } of (layout.journey?.spine ?? []).filter((_, index) => index % 4 === 0))
        for (let dx = -reach; dx <= reach; dx++)
            for (let dz = -reach; dz <= reach; dz++) {
                const chunk = { x: Math.floor(x) + dx, z: Math.floor(z) + dz };
                if (layout.isSea(chunk)) found.set(`${chunk.x},${chunk.z}`, chunk);
            }
    return [...found.values()];
};

describe('the coast', () => {
    test('the open sea lies the one way from every beach of a walk', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            const [x, z] = layout.outToSea;
            expect(Math.hypot(x, z)).toBeCloseTo(1);
            const ways = seaAlong(layout)
                .filter((chunk) => layout.chunk(chunk).archetype === 'seaBeach')
                .map((chunk) => {
                    const level = layout.seaLevelNear(chunk) ?? 0;
                    const middle: Vec2 = [(chunk.x + 0.5) * size, (chunk.z + 0.5) * size];
                    const further: Vec2 = [middle[0] + x * 60, middle[1] + z * 60];
                    return layout.seaAt(further, level).out - layout.seaAt(middle, level).out;
                });
            expect(ways.length).toBeGreaterThan(10);
            expect(ways.filter((gained) => gained > 10).length / ways.length).toBeGreaterThan(0.9);
        }
    });

    test('the sea goes on for ever beside the shortest dream, and is the abyss far out', () => {
        const layout = new WorldLayout(7, { ...emptySave(), steps: [{ zone: 'gasworks' }] });
        const far = Array.from({ length: 30 }, (_, index) => ({ x: -38 + index, z: -90 })).filter((chunk) =>
            layout.isSea(chunk),
        );
        expect(far.length).toBeGreaterThan(0);
        for (const chunk of far) expect(layout.chunk(chunk).archetype).toBe('seaAbyss');
    });

    test('every walk of a drift comes by the sea, some way out from the bedroom', () => {
        for (let seed = 0; seed < 60; seed++) {
            const { bays } = layBays(seed, 120, 'drift');
            expect(bays.length).toBeGreaterThan(0);
            expect(bays[0].from).toBeGreaterThanOrEqual(bayConfig.lies.drift.from[0]);
            for (const [index, bay] of bays.entries()) if (index) expect(bay.from).toBeGreaterThan(bays[index - 1].to);
        }
    });

    test('a custom dream of any length comes by the sea, soon after the bedroom', () => {
        const { from } = bayConfig.lies.customInlets;
        for (const steps of [1, 2, 3, 6])
            for (let seed = 0; seed < 60; seed++) {
                const { bays } = layBays(seed, steps * journeyEditions[latestJourney].stepLength, 'customInlets');
                expect(bays.length).toBeGreaterThan(0);
                expect(bays[0].from).toBeLessThanOrEqual(from[1]);
            }
    });

    test('a custom dream whose beaches end at headlands comes by the sea later, and still always does', () => {
        const { from, atLeast } = bayConfig.lies.customHeadlands;
        const { stepLength } = journeyEditions[latestJourney];
        for (const steps of [1, 2, 3, 6])
            for (let seed = 0; seed < 60; seed++) {
                const laid = layBays(seed, steps * stepLength, 'customHeadlands');
                const [first] = laid.bays;
                expect(first.from).toBeLessThanOrEqual(from[1]);
                expect(first.from).toBeGreaterThanOrEqual(steps > 1 ? from[0] : 4);
                expect(first.to - first.from).toBeGreaterThanOrEqual(atLeast);
                for (const [bay, { from: near, to: far }] of laid.bays.entries()) {
                    const [nearer, further] = headlandsBy(laid, bay) ?? [0, steps * stepLength];
                    expect(nearer).toBeLessThan(near);
                    expect(nearer).toBeGreaterThanOrEqual(0);
                    expect(further).toBeGreaterThan(far);
                }
            }
    });

    test.each(['hotel', 'forest', 'cave'] as const)('a dream of the %s alone has ways down to a beach', (zone) => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, { ...emptySave(), steps: [{ zone }] });
            const ways = [...(layout.journey?.places ?? [])].flatMap(([key]) => {
                const [x, z] = key.split(',').map(Number);
                return sides.filter(
                    (side) =>
                        layout.isSea(neighborOf({ x, z }, side)) &&
                        layout.edgesOf({ x, z })[side].shape.kind !== 'wall',
                );
            });
            expect(ways.length).toBeGreaterThan(0);
        }
    });

    test('a walk that unveils the sea glimpses it first, looks down at it next, and is let down to it after', () => {
        for (let seed = 0; seed < 40; seed++) {
            const { kinds, bays } = layBays(seed, 230, 'driftUnveiled');
            expect(kinds.length).toBe(bays.length);
            expect(kinds.slice(0, 2)).toEqual(['glimpsed', 'clifftop']);
            expect(new Set(kinds.slice(2))).toEqual(new Set(['open']));
            // The first beach to be walked on is no more than about a third of the way.
            expect(bays[2].from).toBeLessThan(75);
        }
        // A short dream, whose sea is come to but once or twice, is let down to it at once.
        expect(new Set(layBays(7, 24, 'customUnveiled').kinds)).toEqual(new Set(['open']));
    });

    test('a bay cuts into the band on its seaward side, but only in walks planned since it did', () => {
        const inlets = layBays(7, 120, 'driftInlets');
        const before = layBays(7, 120, 'drift');
        const [{ from, to }] = inlets.bays;
        expect(before.bays).toEqual(inlets.bays);
        expect(seawardWidthAt(inlets, (from + to) / 2, 6)).toBe(bayConfig.lies.driftInlets.shoulder);
        expect(seawardWidthAt(inlets, 0, 6)).toBe(6);
        expect(seawardWidthAt(before, (from + to) / 2, 6)).toBe(6);
        const beneathSky = layBays(7, 120, 'driftInlets', [{ from, to }]);
        expect(seawardWidthAt(beneathSky, (from + to) / 2, 6)).toBe(6);
    });

    test('headlands hold the sea off between the bays, and in them it comes up to the walk', () => {
        const bays = layBays(7, 120, 'drift');
        const [{ from, to }] = bays.bays;
        expect(standoffAt(7, bays, (from + to) / 2)).toBeLessThan(1.5);
        expect(standoffAt(7, bays, to + 3)).toBe(bayConfig.reach);
    });

    test.each(profiles)('the land goes down to the water, under it, and off the lip of the %s’s abyss', (profile) => {
        const { lip } = seaProfiles[profile];
        const at = (out: number) => {
            const offshore = waterlineOf(coastConfig.backshore, 0) + out;
            return coastLand(
                3,
                { offshore, wild: 0, level: 0, shores: [['strand', 1]], profile, end: 'beach', outward: [0, 1] },
                [40, 40],
            );
        };
        expect(at(-8)).toBeGreaterThan(0.5);
        expect(at(4)).toBeLessThan(0);
        for (let out = 4; out < lip + 55; out += 6) expect(at(out + 6)).toBeLessThan(at(out) + 2.5);
        expect(at(lip - 6)).toBeGreaterThan(-bedDepth(lip, profile) - 1);
        expect(at(lip + 40)).toBeLessThan(-bedDepth(lip, profile) - 40);
    });

    test('a walk begun before there was a deep keeps the bed it had', () => {
        const saved = new WorldLayout(7, { ...emptySave(), journey: 10 });
        expect(saved.seaProfile).toBe('shelf');
        useJourneyEdition(7, 11);
        expect(new WorldLayout(7, emptySave()).seaProfile).toBe('deep');
        for (let out = 0; out <= 74; out += 2) expect(bedDepth(out, 'deep')).toBe(bedDepth(out, 'shelf'));
    });

    const beds = profiles.flatMap((profile) =>
        shoreStyles.flatMap((style) => [false, true].map((formed) => ({ profile, style, formed }))),
    );
    test.each(beds)(
        'the bed of the $profile off the $style shore, formed: $formed, can be walked down, stays under water, and is of several grounds',
        ({ profile, style, formed }) => {
            const waterline = waterlineOf(coastConfig.backshore, 0);
            const heightAt = (x: number, out: number) =>
                coastLand(
                    3,
                    {
                        offshore: waterline + out,
                        wild: 0,
                        level: 0,
                        shores: [[style, 1]],
                        profile,
                        end: 'beach',
                        outward: [0, 1],
                        ...(formed ? { formed } : {}),
                    },
                    [x, out],
                );
            const stride = 0.2;
            const across = 300;
            // Everywhere on the way down that can be stepped to from the beach, a stride at a time.
            let reached = Array.from({ length: across }, () => true);
            for (let step = 0; step * stride < seaProfiles[profile].lip - 8; step++) {
                const out = 2 + step * stride;
                const [here, next] = [out, out + stride].map((at) => reached.map((_, i) => heightAt(i * stride, at)));
                if (out > 6) expect(Math.max(...here)).toBeLessThan(-0.1);
                const down = reached.map((free, i) => free && Math.abs(next[i] - here[i]) <= worldConfig.maximumStep);
                for (let i = 1; i < across; i++)
                    down[i] ||= down[i - 1] && Math.abs(next[i] - next[i - 1]) <= worldConfig.maximumStep;
                for (let i = across - 2; i >= 0; i--)
                    down[i] ||= down[i + 1] && Math.abs(next[i] - next[i + 1]) <= worldConfig.maximumStep;
                reached = down;
            }
            expect(reached.filter(Boolean).length).toBeGreaterThan(across * 0.7);

            const soils = new Set<string | undefined>();
            for (let x = 0; x < 120; x += 3)
                for (let out = 15; out < 85; out += 3)
                    soils.add(bedSoil(style, { x, z: out, out, along: -x, deep: 6 }, formed));
            expect(soils.size).toBeGreaterThan(1);
        },
    );

    test.each([...shoreStyles])('nobody is held by any hole or canyon in the bed off the %s shore', (style) => {
        const waterline = waterlineOf(coastConfig.backshore, 0);
        // Half a metre from one place to the next, and as steep between them as somebody walks.
        const [apart, across, down] = [0.5, 480, 440];
        const climbs = (worldConfig.maximumStep / 0.2) * apart;
        const heights = Float64Array.from({ length: across * down }, (_, index) => {
            const [x, out] = [(index % across) * apart, 2 + Math.floor(index / across) * apart];
            const coast = { offshore: waterline + out, wild: 0, level: 0, shores: [[style, 1]] as const };
            return coastLand(3, { ...coast, profile: 'deep', end: 'beach', outward: [0, 1], formed: true }, [x, out]);
        });
        /** Every place that is come to from the beach, by whoever may get from one height to the next as `can` says. */
        const reachedBy = (can: (from: number, to: number) => boolean): Uint8Array => {
            const reached = new Uint8Array(across * down);
            const ahead = Array.from({ length: across }, (_, index) => index);
            for (const at of ahead) reached[at] = 1;
            for (let at = ahead.pop(); at !== undefined; at = ahead.pop())
                for (const [dx, dz] of [
                    [1, 0],
                    [-1, 0],
                    [0, 1],
                    [0, -1],
                ]) {
                    const [x, z] = [(at % across) + dx, Math.floor(at / across) + dz];
                    const next = z * across + x;
                    if (x < 0 || z < 0 || x >= across || z >= down || reached[next]) continue;
                    if (!can(heights[at], heights[next])) continue;

                    reached[next] = 1;
                    ahead.push(next);
                }
            return reached;
        };
        const fallenTo = reachedBy((from, to) => to - from <= climbs);
        const climbedFrom = reachedBy((from, to) => from - to <= climbs);
        const held = fallenTo.filter((there, at) => there && !climbedFrom[at]);
        expect(held.length).toBe(0);
        expect(fallenTo.filter(Boolean).length / fallenTo.length).toBeGreaterThan(0.93);
    });

    test('great shapes lie on the bed only of worlds planned since there were any', () => {
        const at: Vec2 = [40, 0];
        const bedOf = (journey: 46 | 47) => {
            const layout = new WorldLayout(7, { ...emptySave(), journey }, { zone: 'sea' });
            return Array.from({ length: 240 }, (_, step) => layout.seaAt([at[0], step], 0).depth);
        };
        expect(bedOf(47)).not.toEqual(bedOf(46));
        useJourneyEdition(7, latestJourney);
    });

    test('a road runs along the top of the beach by the streets and the snow, level enough to drive, and nowhere else', () => {
        const { out, over, dips, half } = coastRoadConfig;
        const offshore = waterlineOf(coastConfig.backshore, 0) + out;
        const places = Array.from({ length: 1500 }, (_, index) => index * 2);
        for (const style of shoreStyles) {
            const paved = places.filter((x) => roadSoil(style, { x, z: 40, out }) !== undefined);
            const share = paved.length / places.length;
            if (style !== 'city' && style !== 'ice') {
                expect(share).toBe(0);
                continue;
            }

            expect(share).toBeGreaterThan(0.8);
            expect(share).toBeLessThan(1);
            const whole = paved.filter((x) => valueNoise(x / 37, 40 / 37, 5211) < 0.6);
            for (const x of whole) {
                const height = coastLand(
                    3,
                    {
                        offshore,
                        wild: 0,
                        level: 0,
                        shores: [[style, 1]],
                        profile: 'deep',
                        end: 'beach',
                        outward: [0, 1],
                    },
                    [x, 40],
                );
                expect(Math.abs(height - over)).toBeLessThanOrEqual(dips + 0.01);
            }
        }
        expect(roadSoil('city', { x: 0, z: 40, out: out + half + 0.1 })).toBeUndefined();
    });

    test.each(seeds)('seed %i: the sea takes nothing of the walk, and is one level within a bay', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const levels = new Map<number, number>();
        for (const chunk of seaAlong(layout)) {
            expect(layout.chunk(chunk).zone).toBe('sea');
            const level = layout.seaLevelNear(chunk);
            expect(level).toBeDefined();
            levels.set(level ?? 0, (levels.get(level ?? 0) ?? 0) + 1);
        }
        expect(levels.size).toBeGreaterThan(0);
        expect(levels.size).toBeLessThanOrEqual(layout.journey?.bays?.bays.length ?? 0);
    });

    test.each(seeds)('seed %i: a whole bay has one mood, which the save keeps', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const shore = seaAlong(layout);
        const waves = shore.map((chunk) => layout.waveBy(chunk).manner);
        const kept = parseSave(JSON.parse(JSON.stringify(layout.save)));
        const settled = Object.values(kept.bayMoods ?? {});
        expect(settled.length).toBe(layout.journey?.bays?.bays.length);
        expect(new Set(waves)).toEqual(new Set(settled.map((mood) => waveMannerOf[mood])));

        // Walked another way since, the dream leans elsewhere, but not where a mood is settled.
        const again = new WorldLayout(seed, { ...kept, dreamer: dreamerPresets.fleeing() });
        expect(shore.map((chunk) => again.waveBy(chunk).manner)).toEqual(waves);
    });

    test.each([
        ['facing', 'radiant'],
        ['fleeing', 'looming'],
    ] as const)('the last shore alone answers someone %s, and goes on doing so', (walked, manner) => {
        const layout = new WorldLayout(7, { ...emptySave(), dreamer: dreamerPresets[walked]() });
        const last = (layout.journey?.bays?.bays.length ?? 0) - 1;
        const shore = seaAlong(layout);
        const answering = shore.filter((chunk) => layout.waveBy(chunk).manner === manner);
        expect(answering.length).toBeGreaterThan(0);
        expect(answering.length).toBeLessThan(shore.length / 2);
        expect(waveMannerOf[layout.save.bayMoods?.[last] ?? 'lonely']).toBe(walked === 'facing' ? 'glassy' : 'black');

        const kept = parseSave(JSON.parse(JSON.stringify(layout.save)));
        const again = new WorldLayout(7, { ...kept, dreamer: freshDreamer() });
        const ship = walked === 'facing' ? 'home' : 'gone';
        for (const chunk of answering) expect(again.waveBy(chunk)).toMatchObject({ manner, ship });
        for (const chunk of shore) if (!answering.includes(chunk)) expect(layout.waveBy(chunk).ship).toBe('out');
    });

    test('no sea lies beside the ways over the clouds, but where a walk already holds it', () => {
        const steps = parseSteps('skyway').steps;
        const layout = new WorldLayout(8, { ...emptySave(), steps });
        const { journey } = layout;
        if (!journey?.bays) throw new Error('no coast');

        const coast = layCoast(8, journey, journey.bays);
        const beside = [...journey.places.keys()].flatMap((key) => {
            const [x, z] = key.split(',').map(Number);
            return [-1, 1].flatMap((step) => [
                { x: x + step, z },
                { x, z: z + step },
            ]);
        });
        const offshore = beside.filter(coast.isSea);
        expect(offshore.length).toBeGreaterThan(0);
        for (const chunk of offshore) {
            expect(layout.isSea(chunk)).toBe(false);
            expect(layout.seaAt(middleOf(chunk), 0).depth).toBeLessThan(0);
        }

        const [built] = offshore;
        const held = {
            ...layout.save,
            chunks: { [chunkKey(built)]: { zone: 'sea', archetype: 'seaBeach', variant: 0 } },
        };
        expect(new WorldLayout(8, parseSave(held)).isSea(built)).toBe(true);
    });

    test.each(seeds)('seed %i: the shore can be walked to from the band', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const beside: [Side, Vec2][] = [
            ['n', [0, -1]],
            ['s', [0, 1]],
            ['w', [-1, 0]],
            ['e', [1, 0]],
        ];
        const ways = seaAlong(layout, 7).flatMap((chunk) =>
            beside.filter(([side, [dx, dz]]) => {
                const neighbour = { x: chunk.x + dx, z: chunk.z + dz };
                return !layout.isSea(neighbour) && layout.edge(edgeKey(chunk, side)).kind !== 'wall';
            }),
        );
        expect(ways.length).toBeGreaterThan(2);
    });

    test('the water is deep where the ground is far under its level, and nowhere on the band', () => {
        const layout = new WorldLayout(7, emptySave());
        for (const chunk of seaAlong(layout).slice(0, 80)) {
            const middle: Vec2 = [(chunk.x + 0.5) * size, (chunk.z + 0.5) * size];
            const level = layout.seaLevelNear(chunk) ?? 0;
            const { depth, out } = layout.seaAt(middle, level);
            if (out > 20) expect(depth).toBeGreaterThan(1);
            if (out < -4) expect(depth).toBeLessThan(0);
        }
        const [first] = layout.journey?.spine ?? [];
        expect(layout.seaAt([first.x * size, first.z * size], 0).depth).toBeLessThan(0);
    });

    test('a door in the deep comes out as deep as it stands, off a shore well along the coast', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            const from = seaAlong(layout).find((chunk) => {
                if (layout.landsEndBy(chunk) !== 'beach') return false;

                const middle: Vec2 = [(chunk.x + 0.5) * size, (chunk.z + 0.5) * size];
                return layout.seaAt(middle, layout.seaLevelNear(chunk) ?? 0).depth > 15;
            });
            if (!from) throw new Error(`no deep in ${seed}`);

            const shore = layout.otherShore(from);
            if (!shore) throw new Error(`no other shore in ${seed}`);

            const [x, z] = shore.position;
            const stands = layout.seaAt([(from.x + 0.5) * size, (from.z + 0.5) * size], layout.seaLevelNear(from) ?? 0);
            const { depth } = layout.seaAt(
                [x, z],
                layout.seaLevelNear({ x: Math.floor(x / size), z: Math.floor(z / size) }) ?? 0,
            );
            expect(Math.abs(depth - stands.depth)).toBeLessThan(6);
            expect(Math.hypot(x / size - from.x, z / size - from.z)).toBeGreaterThan(7);
            expect(Math.hypot(...shore.outward)).toBeGreaterThan(0.5);
        }
    });
});

describe('washed up on the shore', () => {
    test('wherever the bed ends off a shore that can be walked, a dry beach lies within reach', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            const lips = seaAlong(layout, 30).filter((chunk) => {
                if (!layout.leadsAshore(chunk)) return false;

                const middle: Vec2 = [(chunk.x + 0.5) * size, (chunk.z + 0.5) * size];
                const { out } = layout.seaAt(middle, layout.seaLevelNear(chunk) ?? 0);
                return Math.abs(out - seaProfiles[layout.seaProfile].lip) < size;
            });
            expect(lips.length).toBeGreaterThan(5);
            for (const lip of lips.filter((_, index) => index % 7 === 0)) {
                const beach = layout.beachNear(lip);
                if (!beach) throw new Error(`no beach from ${lip.x},${lip.z} in ${seed}`);

                const [x, z] = beach.position;
                const shore = { x: Math.floor(x / size), z: Math.floor(z / size) };
                expect(layout.seaAt(beach.position, layout.seaLevelNear(shore) ?? 0).out).toBeLessThan(0);
                expect(Math.hypot(...beach.outward)).toBeCloseTo(1);
            }
        }
    });
});

/** The rooms of a world's walk that have their front on the sea, each with the side it is on. */
const frontsAlong = (layout: WorldLayout): { chunk: ChunkCoordinates; side: Side }[] =>
    [...(layout.journey?.places.keys() ?? [])].flatMap((key) => {
        const [x, z] = key.split(',').map(Number);
        const chunk = { x, z };
        const seaward = sides.filter((side) => layout.isSea(neighborOf(chunk, side)));
        if (!seaward.length || !archetypes[layout.chunk(chunk).archetype].seafront) return [];

        const side = seaward.find((each) => layout.edgesOf(chunk)[each].shape.kind === 'open');
        return side ? [{ chunk, side }] : [];
    });

describe('rooms with their front on the sea', () => {
    const walks = [7, 11, 23, 42].map((seed) => {
        const layout = new WorldLayout(seed, emptySave());
        return { seed, layout, fronts: frontsAlong(layout) };
    });

    test('stand along every other walk or more, one to a stretch of the shore', () => {
        expect(walks.filter(({ fronts }) => fronts.length > 0).length).toBeGreaterThanOrEqual(walks.length / 2);
        for (const { fronts } of walks) {
            for (const [index, { chunk }] of fronts.entries())
                for (const { chunk: other } of fronts.slice(index + 1))
                    expect(Math.abs(chunk.x - other.x) + Math.abs(chunk.z - other.z)).toBeGreaterThan(3);
        }
    });

    test('belong to the place they stand in, and meet the beach on the level', () => {
        for (const { layout, fronts } of walks)
            for (const { chunk, side } of fronts) {
                const { archetype, zone } = layout.chunk(chunk);
                expect(archetypes[archetype].zone).toBe(zone);
                expect(layout.edgesOf(chunk)[side].level).toBe(0);
            }
    });

    test('stand nowhere else', () => {
        for (const { layout, fronts } of walks) {
            const laid = [...(layout.journey?.places.keys() ?? [])].filter((key) => {
                const [x, z] = key.split(',').map(Number);
                return archetypes[layout.chunk({ x, z }).archetype].seafront;
            });
            expect(laid.sort()).toEqual(fronts.map(({ chunk }) => chunkKey(chunk)).sort());
        }
    });

    test('leave an edge that a walk already holds as it is', () => {
        for (const { seed, fronts } of walks)
            for (const { chunk, side } of fronts) {
                const save = emptySave();
                save.edges[edgeKey(chunk, side)] = { kind: 'wall' };
                const layout = new WorldLayout(seed, save);
                expect(layout.edgesOf(chunk)[side].shape.kind, chunkKey(chunk)).toBe('wall');
                expect(archetypes[layout.chunk(chunk).archetype].seafront).toBeUndefined();
            }
    });
});
