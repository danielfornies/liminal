import { afterEach, describe, expect, test } from 'vitest';
import { typedEntries, typedKeys } from '../../shared/objects';
import { chunkOfKey } from '../../world/chunkKeys';
import { districtOf } from '../../world/zoneMap';
import { journeyPlan, latestJourney, useJourneyEdition } from '../journey';
import { type DealtGround, dealPlaces, mayFollow, mayLieByHome, nextFamilies, placeOrderConfig } from '../placeOrder';
import { defaultDream, presetDream, useDream } from '../presets';
import { regionConfig } from '../worldConfig';
import { zones } from '../zones';

const seeds = Array.from({ length: 24 }, (_, index) => index * 7919 + 1);

const groundOf = (seed: number): DealtGround => ({
    seed,
    from: 16,
    to: 254 + (seed % 46),
    held: [
        { from: 32, to: 47 },
        { from: 128, to: 148 },
    ],
    beaches: [
        { from: 64, to: 74 },
        { from: 90, to: 112 },
        { from: 168, to: 190 },
    ],
});

const families = typedKeys(placeOrderConfig.lengths);
const allPlaces = families.flatMap((family) => Object.keys(placeOrderConfig.lengths[family])).sort();
const placesOf = (walk: ReturnType<typeof dealPlaces>) => walk.flatMap(({ places }) => places);

describe('a walk through every place there is', () => {
    test('comes through each of them once, one right after the other, from home to home', () => {
        for (const seed of seeds) {
            const ground = groundOf(seed);
            const places = placesOf(dealPlaces(ground));
            expect(places.map(({ zone }) => zone).sort()).toEqual(allPlaces);
            expect(places[0].from).toBe(ground.from);
            expect(places[places.length - 1].to).toBe(ground.to);
            for (const [index, { from, to }] of places.entries()) {
                if (index) expect(from).toBe(places[index - 1].to);
                expect(to - from, `seed ${seed} place ${index}`).toBeGreaterThan(placeOrderConfig.least.any - 1e-6);
            }
        }
    });

    test('never changes but to a place that may lie beside the last, and lies by home at either end', () => {
        for (const seed of seeds) {
            const zonesMet = placesOf(dealPlaces(groundOf(seed))).map(({ zone }) => zone);
            expect(mayLieByHome(zonesMet[0])).toBe(true);
            expect(mayLieByHome(zonesMet[zonesMet.length - 1])).toBe(true);
            for (const [index, zone] of zonesMet.slice(1).entries())
                expect(mayFollow(zonesMet[index], zone), `${seed}: ${zonesMet[index]} to ${zone}`).toBe(true);
        }
    });

    test('goes another way in nearly every world, even by one coast', () => {
        const orders = seeds.map((seed) => dealPlaces(groundOf(seed)).map(({ family }) => family));
        expect(new Set(orders.map(String)).size).toBeGreaterThan(seeds.length * 0.9);
        expect(new Set(orders.map(([first]) => first)).size).toBeGreaterThan(3);
    });

    test('passes no place by behind a convent, and lays no way over the clouds by one', () => {
        for (const seed of seeds) {
            const ground = groundOf(seed);
            for (const { zone, from, to } of placesOf(dealPlaces(ground)))
                for (const convent of ground.held) {
                    expect(from >= convent.from && to <= convent.to, `${seed} ${zone}`).toBe(false);
                    if (zones[zone].aloft)
                        expect(from < convent.to && to > convent.from, `${seed} ${zone}`).toBe(false);
                }
        }
    });

    test('keeps what is behind a dreamer who turns, and still comes through all the rest', () => {
        for (const seed of seeds.slice(0, 8)) {
            const ground = groundOf(seed);
            const ruled = dealPlaces(ground);
            const kept = ruled.slice(0, 5);
            expect(dealPlaces(ground, ruled.slice(1, 9))).toEqual(ruled);

            const [other] = typedEntries(nextFamilies(ground, kept)).flatMap(([family]) =>
                family === ruled[5].family ? [] : [family],
            );
            if (!other) continue;

            const turned = dealPlaces(ground, [...kept.slice(1), { family: other }]);
            expect(turned.slice(0, 5)).toEqual(kept);
            expect(turned[5].family).toBe(other);
            expect(
                placesOf(turned)
                    .map(({ zone }) => zone)
                    .sort(),
            ).toEqual(allPlaces);
            expect(dealPlaces(ground, turned.slice(1, 7)).slice(0, 7)).toEqual(turned.slice(0, 7));
        }
    });

    test('leaves out no district of any family, but the back-of-house and the convent, which has its own cliffs', () => {
        const districts = new Set(Object.values(regionConfig.families).flatMap((family) => Object.keys(family.zones)));
        for (const elsewhere of ['service', 'cliffTerraces']) districts.delete(elsewhere);
        expect([...districts].sort()).toEqual(allPlaces);
    });

    test('holds no place its family does not', () => {
        for (const family of families) {
            const own = Object.keys(regionConfig.families[family].zones);
            for (const [zone] of typedEntries(placeOrderConfig.lengths[family])) expect(own).toContain(zone);
        }
    });
});

describe('a Drift', () => {
    const seed = 7920;
    afterEach(() => {
        useJourneyEdition(seed, latestJourney);
        useDream(seed, defaultDream);
    });

    test('has every place as a district of its own right across the walk, so that no way through misses one', () => {
        const plan = journeyPlan(seed);
        const sides = new Map<string, Set<number>>();
        for (const [key, { deadEnd }] of plan.places) {
            if (deadEnd !== undefined) continue;

            const chunk = chunkOfKey(key);
            const { zone } = districtOf(seed, chunk);
            sides.set(zone, (sides.get(zone) ?? new Set()).add(chunk.x));
        }
        for (const zone of allPlaces) expect(sides.get(zone)?.size ?? 0, zone).toBeGreaterThan(3);
    });

    test('is laid so only from the sixty-third edition on, and no other dream is', () => {
        expect(journeyPlan(seed).dealt).toBeDefined();
        useJourneyEdition(seed, 62);
        expect(journeyPlan(seed).dealt).toBeUndefined();
        useJourneyEdition(seed, latestJourney);
        useDream(seed, presetDream('fever'));
        expect(journeyPlan(seed).dealt).toBeUndefined();
    });
});
