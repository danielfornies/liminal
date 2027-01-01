import { archetypes } from '../../design/archetypes';
import { colliderBounds } from '../../shared/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { buffersOf, drawChunk, drawStatue, transferablesOf } from '../buildChunk';
import { drawHuntingWolf } from '../props/huntingWolf';
import { roomsUnderTest } from './roomsUnderTest';

/** Loads the scans into whatever module of them is imported by then. Named apart, since `tsc` knows nothing of Node here. */
const loadsScans: string = '../../../scripts/tests/loadScans.ts';

/**
 * Workers draw the chunks the player walks towards, so what a chunk asks of a worker and what the worker
 * answers must cross between threads whole: plain data, with no functions and no class instances.
 */
describe('drawing a chunk in a worker', () => {
    test.each(roomsUnderTest)('%s crosses between threads unchanged', (id) => {
        const layout = new WorldLayout(5, emptySave(), { zone: archetypes[id].zone, archetype: id });
        const info = layout.commitInfo({ x: 2, z: 3 });
        expect(structuredClone(info)).toStrictEqual(info);

        const drawn = drawChunk(info, 1, { always: true });
        expect(structuredClone(drawn)).toStrictEqual(drawn);
        const buffers = transferablesOf(drawn);
        expect(buffers.length).toBeGreaterThan(0);
        expect(new Set(buffers).size).toBe(buffers.length);
    });

    test.each(['sculptureHall', 'sleepingGiant'] as const)(
        '%s breaks off where its scans are missing, and comes out whole once they are loaded',
        async (id) => {
            const layout = new WorldLayout(5, emptySave(), { zone: archetypes[id].zone, archetype: id });
            const info = layout.commitInfo({ x: 2, z: 3 });
            const whole = drawChunk(structuredClone(info), 1);

            vi.resetModules();
            const [worker, scans] = await Promise.all([import('../buildChunk'), import('../sculpt/scans')]);
            expect(() => worker.drawChunk(structuredClone(info), 1)).toThrow(scans.MissingScan);
            await import(/* @vite-ignore */ loadsScans);
            expect(worker.drawChunk(info, 1)).toEqual(whole);
        },
    );

    test('draws the beasts that may wake apart, each with the collider where it stands', () => {
        const layout = new WorldLayout(7, emptySave(), { zone: 'winter' });
        const places = Array.from({ length: 36 }, (_, index) => ({ x: index % 6, z: Math.floor(index / 6) }));
        const drawn = places.map((place) => drawChunk(layout.commitInfo(place)));
        const beasts = drawn.flatMap(({ contents }) =>
            contents.beasts.map(({ feet, collider }) => ({ feet, collider: contents.colliders[collider] })),
        );
        expect(beasts.length).toBeGreaterThan(2);
        for (const { feet, collider } of beasts) {
            const { x0, x1, z0, z1 } = colliderBounds(collider);
            expect(Math.hypot((x0 + x1) / 2 - feet[0], (z0 + z1) / 2 - feet[2])).toBeLessThan(0.05);
        }
        for (const { contents, beasts: pieces } of drawn) expect(pieces).toHaveLength(contents.beasts.length);
    });
});

describe('carving the statue in a worker', () => {
    test('crosses between threads unchanged, and is coarser where the picture is', () => {
        const statue = drawStatue('waiting', 1);
        expect(structuredClone(statue)).toStrictEqual(statue);
        expect(buffersOf([statue]).length).toBe(4);
        expect(drawStatue('waiting', 0.5).indices.length).toBeLessThan(statue.indices.length / 2);
    });
});

describe('carving the wolf that hunts in a worker', () => {
    test('crosses between threads unchanged, a piece at a time', () => {
        const wolf = drawHuntingWolf('basalt', 'old');
        expect(structuredClone(wolf)).toStrictEqual(wolf);
        expect(new Set(wolf.map(({ piece }) => piece))).toContain('jaw');
        const buffers = buffersOf(wolf.map(({ mesh }) => mesh));
        expect(new Set(buffers).size).toBe(buffers.length);
    });
});
