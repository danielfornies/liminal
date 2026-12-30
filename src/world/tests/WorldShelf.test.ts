import { vi } from 'vitest';
import { defaultDream, presetDream } from '../../design/presets';
import type { ShelfDatabase } from '../shelfDatabase';
import { WorldShelf } from '../WorldShelf';
import { emptySave, loadSave, parseExport, storeSave, type WorldSave, worldKey } from '../worldSave';
import { stubStorage } from './fakeStorage';

const picture = 'data:image/jpeg;base64,AAAA';

/** A world walked for `playSeconds` and left at `at`, in an office one chunk east of the bedroom. */
const walked = (playSeconds: number, at: number): WorldSave => ({
    ...emptySave(),
    chunks: {
        '0,0': { zone: 'spa', archetype: 'steamHall', variant: 0 },
        '1,0': { zone: 'office', archetype: 'openOffice', variant: 3 },
    },
    player: { position: [20, 0, 8], yaw: 1 },
    playSeconds,
    left: { at, picture },
});

const memoryDatabase = () => {
    const cards = new Map<string, unknown>();
    const saves = new Map<string, string>();
    const database: ShelfDatabase = {
        travels: false,
        cards: async () => [...cards.values()],
        save: async (key) => saves.get(key),
        put: async (key, card, save) => {
            cards.set(key, structuredClone(card));
            saves.set(key, save);
        },
        delete: async (key) => {
            cards.delete(key);
            saves.delete(key);
        },
    };
    return { database, saves, cards };
};

const brokenDatabase: ShelfDatabase = {
    travels: false,
    cards: () => Promise.reject(new Error('broken')),
    save: () => Promise.reject(new Error('broken')),
    put: () => Promise.reject(new Error('broken')),
    delete: () => Promise.reject(new Error('broken')),
};

describe('WorldShelf', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test('puts the world walked last away for another, and brings it back whole', async () => {
        const items = stubStorage();
        const shelf = new WorldShelf(memoryDatabase().database);
        storeSave(1, walked(60, 100));
        const before = items.get(worldKey(1));

        expect(await shelf.bringOut(2, defaultDream)).toBe(true);
        expect(items.has(worldKey(1))).toBe(false);
        expect(loadSave(1).player).toBeUndefined();
        storeSave(2, walked(5, 200));

        expect(await shelf.bringOut(1, defaultDream)).toBe(true);
        expect(items.get(worldKey(1))).toBe(before);
        expect(items.has(worldKey(2))).toBe(false);
    });

    test('lists every world once, the one left last first, with its picture and the room it was left in', async () => {
        stubStorage();
        const { database, cards } = memoryDatabase();
        const shelf = new WorldShelf(database);
        storeSave(1, walked(60, 100));
        await shelf.bringOut(2, presetDream('greyHours'));
        storeSave(2, { ...walked(5, 200), preset: 'greyHours', escaped: { seconds: 5, places: 2 }, awake: false });
        await shelf.bringOut(1, defaultDream);
        // Walked on since it was on the shelf: the newer of the two is the one shown.
        storeSave(1, walked(90, 300));

        const [first, second, ...rest] = await shelf.list();
        expect(rest).toEqual([]);
        expect(first).toMatchObject({ seed: 1, walkedSeconds: 90, left: { at: 300, picture }, ending: undefined });
        expect(first.room).toMatchObject({ zone: 'office', archetype: 'openOffice' });
        expect(second).toMatchObject({ seed: 2, dream: presetDream('greyHours'), ending: 'home' });
        expect(second.room?.archetype).toBe('openOffice');
        // Its card holds the one room it shows, not the world.
        expect(Object.keys((cards.get(second.key) as WorldSave).chunks)).toEqual(['1,0']);
    });

    test('keeps no world nobody walked', async () => {
        const items = stubStorage();
        const { database, saves } = memoryDatabase();
        const shelf = new WorldShelf(database);
        storeSave(1, emptySave());
        expect(await shelf.list()).toEqual([]);
        await shelf.bringOut(2, defaultDream);
        expect(items.has(worldKey(1))).toBe(false);
        expect(saves.size).toBe(0);
    });

    test('leaves a world where it is until the shelf has it', async () => {
        const items = stubStorage();
        const shelf = new WorldShelf(brokenDatabase);
        storeSave(1, walked(60, 100));
        expect(await shelf.bringOut(2, defaultDream)).toBe(false);
        expect(items.has(worldKey(1))).toBe(true);
        expect((await shelf.list()).map(({ seed }) => seed)).toEqual([1]);
        await expect(shelf.forget((await shelf.list())[0])).rejects.toThrow('broken');
        expect(items.has(worldKey(1))).toBe(true);
    });

    test('keeps what another tab walked on while the world was being put away', async () => {
        const items = stubStorage();
        const { database } = memoryDatabase();
        const shelf = new WorldShelf({
            ...database,
            put: async (...world) => {
                await database.put(...world);
                storeSave(1, walked(65, 150));
            },
        });
        storeSave(1, walked(60, 100));
        await shelf.bringOut(2, defaultDream);
        expect(items.has(worldKey(1))).toBe(true);
        expect((await shelf.list())[0].walkedSeconds).toBe(65);
    });

    test('forgets a world for good, on the shelf or off it', async () => {
        stubStorage();
        const shelf = new WorldShelf(memoryDatabase().database);
        storeSave(1, walked(60, 100));
        await shelf.bringOut(2, defaultDream);
        storeSave(2, walked(5, 200));
        for (const world of await shelf.list()) await shelf.forget(world);
        expect(await shelf.list()).toEqual([]);
        await shelf.bringOut(1, defaultDream);
        expect(loadSave(1).player).toBeUndefined();
    });

    test('writes a world out and reads it back, from the shelf or off it, putting away the one walked', async () => {
        stubStorage();
        const shelf = new WorldShelf(memoryDatabase().database);
        storeSave(1, walked(60, 100));
        const offShelf = await shelf.copyOf((await shelf.list())[0]);
        await shelf.bringOut(2, defaultDream);
        const [kept] = await shelf.list();
        const copy = await shelf.copyOf(kept);
        expect(copy).toBe(offShelf);

        const world = parseExport(copy ?? '');
        expect(world).toMatchObject({ seed: 1, playSeconds: 60, left: { at: 100, picture } });
        storeSave(2, walked(5, 200));
        await shelf.forget(kept);
        if (world) await shelf.keepCopy(world);
        expect(loadSave(1).chunks).toEqual(walked(60, 100).chunks);
        expect((await shelf.list()).map(({ seed }) => seed)).toEqual([2, 1]);
    });

    describe('where worlds travel between computers', () => {
        test('lays the world being walked on the shelf too, once it was walked', async () => {
            const items = stubStorage();
            const { database, saves } = memoryDatabase();
            const shelf = new WorldShelf({ ...database, travels: true });
            storeSave(1, emptySave());
            await shelf.layDown(1, defaultDream);
            expect(saves.size).toBe(0);
            storeSave(1, walked(60, 100));
            await shelf.layDown(1, defaultDream);
            expect(saves.get(worldKey(1))).toBe(items.get(worldKey(1)));
            expect((await shelf.lastLeft())?.walkedSeconds).toBe(60);
        });

        test('takes up a world where it was walked longest', async () => {
            stubStorage();
            const { database } = memoryDatabase();
            const shelf = new WorldShelf({ ...database, travels: true });
            storeSave(1, walked(90, 300));
            await shelf.layDown(1, defaultDream);
            storeSave(1, walked(60, 100));
            expect(await shelf.list()).toMatchObject([{ seed: 1, walkedSeconds: 90 }]);
            await shelf.bringOut(1, defaultDream);
            expect(loadSave(1).playSeconds).toBe(90);

            storeSave(1, walked(120, 400));
            await shelf.bringOut(1, defaultDream);
            expect(loadSave(1).playSeconds).toBe(120);
        });

        test('lets a copy read from a file take the place of a longer walk', async () => {
            stubStorage();
            const { database } = memoryDatabase();
            const shelf = new WorldShelf({ ...database, travels: true });
            storeSave(1, walked(90, 300));
            await shelf.layDown(1, defaultDream);
            await shelf.keepCopy({ seed: 1, ...walked(60, 100) });
            await shelf.bringOut(1, defaultDream);
            expect(loadSave(1).playSeconds).toBe(60);
        });

        test('goes on from this computer where the files cannot be read', async () => {
            stubStorage();
            const shelf = new WorldShelf({ ...brokenDatabase, travels: true });
            storeSave(1, walked(60, 100));
            expect(await shelf.bringOut(1, defaultDream)).toBe(true);
            expect(loadSave(1).playSeconds).toBe(60);
        });
    });
});
