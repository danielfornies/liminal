import type { ChunkCoordinates } from '../../types/world';

/**
 * Walking back to a room, or coming back to a world another day, finds it as it was: a chunk taken down
 * once out of reach is built again from its saved record and the seed alone, the same to the last vertex.
 */

/** A fresh copy of everything a world is built by, as on a new page load: no rules worked out yet. */
const freshModules = async () => {
    vi.resetModules();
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

/** A 64-bit FNV-1a hash of a value's every number, string and flag, objects by sorted key, functions skipped. */
const fingerprint = (value: unknown): string => {
    let low = 0x811c9dc5;
    let high = 0x01000193;
    const bytes = new Uint8Array(8);
    const view = new DataView(bytes.buffer);
    const feed = (byte: number) => {
        low = Math.imul(low ^ byte, 0x01000193);
        high = Math.imul(high ^ byte ^ (low >>> 24), 0x01000193);
    };
    const text = (string: string) => {
        for (let i = 0; i < string.length; i++) feed(string.charCodeAt(i) & 0xff);
        feed(0);
    };
    const primitive = (item: number | string | boolean) => {
        if (typeof item === 'number') {
            view.setFloat64(0, item);
            for (const byte of bytes) feed(byte);
        } else if (typeof item === 'boolean') feed(item ? 1 : 2);
        else text(String(item));
    };
    const visit = (item: unknown): void => {
        if (item === undefined || item === null) return feed(3);
        if (typeof item === 'function') return;
        if (typeof item !== 'object') return primitive(item as number | string | boolean);
        if (ArrayBuffer.isView(item) || Array.isArray(item)) {
            feed(4);
            for (const element of Array.from(item as ArrayLike<unknown>)) visit(element);
            return feed(5);
        }
        feed(6);
        for (const key of Object.keys(item).sort()) {
            text(key);
            visit((item as Record<string, unknown>)[key]);
        }
        feed(7);
    };
    visit(value);
    return `${(high >>> 0).toString(16)}${(low >>> 0).toString(16)}`;
};

/** Everything a chunk gives the scene and the player, as built at `coordinates`. */
const builtChunk = ({ assembleChunk }: Modules, layout: Layout, coordinates: ChunkCoordinates): string => {
    const info = layout.commitInfo(coordinates);
    const context = assembleChunk(info);
    const { ground, ...contents } = context.contents();
    const [ox, oz] = context.origin;
    const heights = [1, 5, 8, 11, 15].flatMap((x) => [1, 5, 8, 11, 15].map((z) => ground([ox + x, oz + z])));
    return fingerprint({
        record: info.record,
        elevation: info.elevation,
        batches: context.mesh.entries(),
        doors: context.hungDoors,
        beams: context.beams,
        contents,
        heights,
    });
};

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
