import type { ChunkCoordinates, ChunkRecord } from '../../types/world';
import { chunkKey, chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave, parseSave, type WorldSave } from '../../world/worldSave';
import { highWaterConfig, highWaterOf, takesHighWater } from '../highWater';
import type { DreamStep } from '../presets';

const seed = 7;
const steps = [{ zone: 'hotel' }, { zone: 'meadow' }, { zone: 'hotel' }, { zone: 'office' }] satisfies DreamStep[];

/** A walk that has come by its last shore, and seen the great wave from there unless `wave` says otherwise. */
const walked = (known: Partial<WorldSave> = {}): WorldLayout => {
    const bays = new WorldLayout(seed, { ...emptySave(), steps }).journey?.bays?.bays ?? [];
    return new WorldLayout(seed, {
        ...emptySave(),
        steps,
        wave: 1,
        bayMoods: { [bays.length - 1]: 'serene' },
        ...known,
    });
};

/** How far along the walk its last shore ends, in chunks. */
const lastShoreOf = ({ journey }: WorldLayout): number => journey?.bays?.bays.at(-1)?.to ?? 0;

/** The rooms of the band in the order they are walked, dead ends left out, each with how far past the last shore it lies. */
const roomsOf = (layout: WorldLayout): { chunk: ChunkCoordinates; past: number }[] => {
    const { places = new Map() } = layout.journey ?? {};
    const last = lastShoreOf(layout);
    return [...places]
        .filter(([, { deadEnd }]) => deadEnd === undefined)
        .map(([key, { along }]) => ({ chunk: chunkOfKey(key), past: along - last }))
        .sort((a, b) => a.past - b.past);
};

/** What is laid from the last shore on, a third of its rooms. */
const laid = (layout: WorldLayout): { chunk: ChunkCoordinates; past: number; record: ChunkRecord }[] =>
    roomsOf(layout)
        .filter(({ chunk, past }) => past > -2 && (chunk.x + chunk.z) % 3 === 0)
        .map((room) => ({ ...room, record: layout.commitInfo(room.chunk).record }));

describe('the line the sea has left', () => {
    test('stands on the walls of the first roofed rooms past the last shore, and of no others', () => {
        const layout = walked();
        const rooms = laid(layout);
        const marked = rooms.filter(({ record }) => record.highWater);
        expect(marked.length).toBeGreaterThan(4);
        expect(rooms.some(({ past, record }) => past > 0 && !record.highWater && takesHighWater(record.zone))).toBe(
            true,
        );
        expect(marked[0].past).toBeGreaterThan(0);
        const to = (layout.save.highWaterFrom ?? 0) + highWaterConfig.rooms - lastShoreOf(layout);
        for (const { past, record } of rooms) {
            const isMarked = past > 0 && past <= to && takesHighWater(record.zone);
            expect(record.highWater).toBe(isMarked ? 'over' : undefined);
        }
    });

    test.each(['faced', 'fled'] as const)('stands as the last shore answered someone who %s', (waveAnswer) => {
        const marked = laid(walked({ waveAnswer })).flatMap(({ record }) => record.highWater ?? []);
        expect(new Set(marked)).toEqual(new Set([highWaterOf(waveAnswer)]));
    });

    test('is nowhere for someone who never saw the wave, or never came by its last shore', () => {
        expect(laid(walked({ wave: 0 })).some(({ record }) => record.highWater)).toBe(false);
        for (const bayMoods of [undefined, {}]) {
            const layout = walked(bayMoods && { bayMoods });
            const furthest = roomsOf(layout).at(-1)?.chunk ?? { x: 0, z: 0 };
            expect(layout.commitInfo(furthest).record.highWater).toBe(bayMoods ? undefined : 'over');
        }
    });

    test('changes nothing else about a room, and never one already built', () => {
        const before = walked({ wave: 0 });
        const dry = laid(before);
        for (const [index, { record }] of laid(walked()).entries()) {
            const { highWater, ...rest } = record;
            expect(rest).toEqual(dry[index].record);
        }
        const again = new WorldLayout(seed, { ...before.save, wave: 1 });
        for (const { chunk, record } of dry) expect(again.commitInfo(chunk).record).toEqual(record);
    });

    test('is kept in the save, with where it begins', () => {
        const layout = walked();
        const marked = laid(layout).filter(({ record }) => record.highWater);
        const kept = parseSave(JSON.parse(JSON.stringify(layout.save)));
        expect(kept.highWaterFrom).toBe(layout.save.highWaterFrom);
        for (const { chunk } of marked) expect(kept.chunks[chunkKey(chunk)].highWater).toBe('over');
    });
});
