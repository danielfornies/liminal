import { expect } from 'vitest';
import { dealt } from '../../../scripts/tests/dealt';
import type { Dreamer } from '../../types/dreamer';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { dreamerConfig, freshDreamer } from '../dreamer';
import { journeyConfig, journeyPlan, nextStretch } from '../journey';
import { worldConfig } from '../worldConfig';

/** A dreamer who passes by what knocks and looks long at dreadful things. */
export const fleeing = (): Dreamer => ({
    ...freshDreamer(),
    knocks: [0, 1, 2, 3].map((index) => ({ door: `h:${index}:0`, answer: 'passed' })),
    looked: { dreadful: 60 },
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

const shareFiles = Object.keys(import.meta.glob('./dreamtWalk.*.test.ts'));

/** Walks the worlds dealt to the file at `fileUrl` from end to end. */
export const checkDreamtWalks = (fileUrl: string): void => {
    describe('the way ahead, chosen as the dream is walked', () => {
        test.each(dealt([4242, 17], fileUrl, shareFiles))(
            'world %i keeps every family, what is built, and the exit in reach',
            (seed) => {
                const layout = walk(seed, fleeing());
                const families = journeyPlan(seed).stretches.map(({ family }) => family);
                expect(new Set(families).size).toBe(families.length);
                expect(layout.save.stretches?.length).toBe(families.length - 1);
            },
            600_000,
        );
    });
};
