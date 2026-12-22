import type { ChunkCoordinates } from '../../types/world';
import * as loadedScans from '../sculpt/scans';
import { chunkFingerprint } from './fingerprint';

/**
 * Walking back to a room, or coming back to a world another day, finds it as it was: a chunk taken down
 * once out of reach is built again from its saved record and the seed alone, the same to the last vertex.
 */

/** A fresh copy of everything a world is built by, as on a new page load: no rules worked out yet. */
const freshModules = async () => {
    vi.resetModules();
    // Files, not rules: the scans stay loaded, since a room that draws one does not build without them.
    vi.doMock('../sculpt/scans', () => loadedScans);
    const [{ WorldLayout }, { parseSave, emptySave }, { journeyPlan }, { assembleChunk }] = await Promise.all([
        import('../../world/WorldLayout'),
        import('../../world/worldSave'),
        import('../../design/journey'),
        import('../buildChunk'),
    ]);
    return { WorldLayout, parseSave, emptySave, journeyPlan, assembleChunk };
};

type Modules = Awaited<ReturnType<typeof freshModules>>;
type Layout = InstanceType<Modules['WorldLayout']>;

/** Everything a chunk gives the scene and the player, as built at `coordinates`. */
const builtChunk = ({ assembleChunk }: Modules, layout: Layout, coordinates: ChunkCoordinates): string =>
    chunkFingerprint(assembleChunk(layout.commitInfo(coordinates)));

/** Rooms spread along a world's whole band, from the spa to the far end, and the last room of its dead ends. */
const roomsAlong = ({ journeyPlan }: Modules, seed: number, count: number): ChunkCoordinates[] => {
    const plan = journeyPlan(seed);
    const rooms = Array.from({ length: count }, (_, index) => {
        const sample = plan.spine[Math.round((index / (count - 1)) * (plan.spine.length - 1))];
        return { x: Math.floor(sample.x), z: Math.floor(sample.z) };
    });
    return [...rooms, ...plan.deadEnds.slice(0, 3).map(({ terminus }) => terminus)];
};

const around = ({ x, z }: ChunkCoordinates): ChunkCoordinates[] =>
    [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => ({ x: x + dx, z: z + dz })));

describe('revisiting', () => {
    test.each([31, 4096])(
        'a room is built the same walking back to it, and after the world is closed and opened again (seed %i)',
        async (seed) => {
            const first = await freshModules();
            const layout = new first.WorldLayout(seed, first.emptySave());
            expect(layout.exit).toBeDefined();
            const rooms = roomsAlong(first, seed, 14);

            const walkingOut = rooms.map((room) => builtChunk(first, layout, room));
            // Walking on, the rooms round each come into reach and are decided too.
            for (const room of rooms) for (const near of around(room)) layout.commitInfo(near);
            const walkingBack = [...rooms].reverse().map((room) => builtChunk(first, layout, room));
            expect(walkingBack.reverse()).toEqual(walkingOut);

            const stored = JSON.stringify(layout.save);
            const again = await freshModules();
            const reopened = new again.WorldLayout(seed, again.parseSave(JSON.parse(stored)));
            expect(reopened.exit).toEqual(layout.exit);
            const order = rooms.map((_, index) => index).sort((a, b) => ((a * 7) % 5) - ((b * 7) % 5) || b - a);
            const comingBack: string[] = [];
            for (const index of order) comingBack[index] = builtChunk(again, reopened, rooms[index]);
            expect(comingBack).toEqual(walkingOut);
        },
        120_000,
    );
});
