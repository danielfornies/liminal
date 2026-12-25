import { describe, expect, test } from 'vitest';
import { typedEntries, typedKeys } from '../../shared/objects';
import type { Dreamer } from '../../types/dreamer';
import { type ChunkCoordinates, sides, type ZoneId } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { dreamerConfig, freshDreamer, leaningOf } from '../dreamer';
import { dreamtStretch } from '../dreamtJourney';
import { familyOddsAt, journeyConfig, journeyPlan, nextStretch } from '../journey';
import { moodConfig } from '../moods';
import { type FamilyId, regionConfig, worldConfig } from '../worldConfig';

const fleeing = (): Dreamer => ({
    ...freshDreamer(),
    knocks: [0, 1, 2, 3].map((index) => ({ door: `h:${index}:0`, answer: 'passed' })),
    looked: { dreadful: 60 },
});

const facing = (): Dreamer => ({
    ...freshDreamer(),
    knocks: [0, 1, 2, 3].map((index) => ({ door: `h:${index}:0`, answer: 'opened' })),
    looked: { tender: 60 },
    lingering: 200,
});

/** The rooms reached from `from` through every edge but walls, within the journey's places and the hallway home. */
const reachedFrom = (layout: WorldLayout, from: ChunkCoordinates): Set<string> => {
    const plan = journeyPlan(layout.seed);
    const reached = new Set([chunkKey(from)]);
    const queue = [from];
    for (let chunk = queue.pop(); chunk; chunk = queue.pop()) {
        for (const side of sides) {
            const neighbor = neighborOf(chunk, side);
            if (reached.has(chunkKey(neighbor)) || layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
            if (!plan.places.has(chunkKey(neighbor)) && layout.chunk(neighbor).zone !== 'bedroom') continue;

            reached.add(chunkKey(neighbor));
            queue.push(neighbor);
        }
    }
    return reached;
};

/** Whether a room is walled on every side, as the storm between two ways over the clouds is, so nobody ever stands in it. */
const isWalledIn = (layout: WorldLayout, chunk: ChunkCoordinates): boolean =>
    sides.every((side) => layout.edge(edgeKey(chunk, side)).kind === 'wall');

/**
 * Walks world `seed` down the middle of its band as `dreamer`, building the rooms round each step as the
 * streamer does, and checks at each choice that nothing built changed and the exit is still in reach.
 */
const walk = (seed: number, dreamer: Dreamer) => {
    const layout = new WorldLayout(seed, emptySave());
    layout.save.dreamer = dreamer;
    void layout.exit;
    const spine = journeyPlan(seed).spine;
    const built = new Map<string, string>();
    let last = '';
    for (const sample of spine) {
        const here = { x: Math.floor(sample.x), z: Math.floor(sample.z) };
        if (chunkKey(here) === last) continue;
        last = chunkKey(here);
        const border = nextStretch(seed)?.border ?? 0;
        if (!isWalledIn(layout, here) && layout.dreamAhead(here)) {
            for (const [key, record] of built) expect(JSON.stringify(layout.save.chunks[key])).toBe(record);
            const plan = journeyPlan(seed);
            const furthest = Math.max(...[...reachedFrom(layout, here)].map((key) => plan.places.get(key)?.along ?? 0));
            const goal = Math.min(border + dreamerConfig.choosing.reach, plan.length) - journeyConfig.exit.tipDepth;
            expect(furthest).toBeGreaterThanOrEqual(goal - 1);
        }
        const radius = worldConfig.loadRadius;
        for (let dx = -radius; dx <= radius; dx++)
            for (let dz = -radius; dz <= radius; dz++) {
                const chunk = { x: here.x + dx, z: here.z + dz };
                if (Math.hypot(dx, dz) > radius + 0.5 || built.has(chunkKey(chunk))) continue;
                layout.commitInfo(chunk);
                built.set(chunkKey(chunk), JSON.stringify(layout.save.chunks[chunkKey(chunk)]));
            }
    }
    const exit = layout.exit;
    expect(
        exit && reachedFrom(layout, { x: Math.floor(spine[0].x), z: Math.floor(spine[0].z) }).has(chunkKey(exit)),
    ).toBe(true);
    return layout;
};

/** How much of a family's places lean dark: the share of its wings' odds that are creepy, eerie or menacing. */
const darkness = (family: FamilyId): number => {
    const zones = typedEntries(regionConfig.families[family].zones);
    const total = zones.reduce((sum, [, weight = 0]) => sum + weight, 0);
    const darkShare = (zone: ZoneId) => {
        const odds = moodConfig.zones[zone];
        const all = Object.values(odds).reduce((sum: number, value) => sum + (value ?? 0), 0);
        return ((odds.creepy ?? 0) + (odds.eerie ?? 0) + (odds.menacing ?? 0)) / all;
    };
    return zones.reduce((sum, [zone, weight = 0]) => sum + weight * darkShare(zone), 0) / total;
};

describe('the way ahead, chosen as the dream is walked', () => {
    test.each([4242, 17])(
        'world %i keeps every family, what is built, and the exit in reach',
        (seed) => {
            const layout = walk(seed, fleeing());
            const families = journeyPlan(seed).stretches.map(({ family }) => family);
            expect(new Set(families).size).toBe(families.length);
            expect(layout.save.stretches?.length).toBe(families.length - 1);
        },
        600_000,
    );

    test('a dreamer who leans nowhere walks the journey the rules laid', () => {
        const ruled = journeyPlan(90210).stretches.map(({ family }) => family);
        const layout = new WorldLayout(90210, emptySave());
        void layout.exit;
        for (const { x, z } of journeyPlan(90210).spine)
            expect(layout.dreamAhead({ x: Math.floor(x), z: Math.floor(z) })).toBe(false);
        expect(layout.save.stretches?.map(({ family }) => family)).toEqual(ruled.slice(1));
        expect(journeyPlan(90210).stretches.map(({ family }) => family)).toEqual(ruled);
    });

    test('one who flees is led into darker places than one who faces what knocks', () => {
        const darker = (dreamer: Dreamer) => {
            let sum = 0;
            for (let seed = 1; seed <= 40; seed++) {
                new WorldLayout(seed, emptySave());
                const ruled = journeyPlan(seed).stretches[3].family;
                sum += darkness(dreamtStretch(seed, 3, familyOddsAt(seed, 3), ruled, leaningOf(dreamer)).family);
            }
            return sum;
        };
        expect(darker(fleeing())).toBeGreaterThan(darker(facing()) * 1.2);
    });

    test('within a family, the themes that suit the leaning come up more', () => {
        const { themes } = dreamtStretch(5, 3, { depths: 1 }, 'depths', leaningOf(fleeing()));
        const { themes: faced } = dreamtStretch(5, 3, { depths: 1 }, 'depths', leaningOf(facing()));
        expect(themes).toBeDefined();
        expect(faced).toBeDefined();
        expect(themes).not.toEqual(faced);
    });

    test('however hard the dream leans, every theme of every family still comes up', () => {
        const [lowest, highest] = dreamerConfig.choosing.themes;
        for (const dreamer of [fleeing(), facing()]) {
            for (const family of typedKeys(regionConfig.families)) {
                const { themes = {} } = dreamtStretch(5, 3, { [family]: 1 }, family, leaningOf(dreamer));
                for (const [zone, weight = 1] of typedEntries(themes)) {
                    expect(weight, `${family} ${zone}`).toBeGreaterThanOrEqual(lowest);
                    expect(weight, `${family} ${zone}`).toBeLessThanOrEqual(highest);
                }
            }
        }
    });
});
