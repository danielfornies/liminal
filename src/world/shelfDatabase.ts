import { desktop } from '../shared/desktop';
import { committed, settled } from '../shared/indexedDb';

/** Where the worlds not being walked are kept, each under its key. */
export type ShelfDatabase = {
    /** What the title card shows of every world kept, without reading the worlds themselves. */
    cards: () => Promise<unknown[]>;
    /** A world's save, as `localStorage` held it, or undefined if none is kept under the key. */
    save: (key: string) => Promise<string | undefined>;
    put: (key: string, card: unknown, save: string) => Promise<void>;
    delete: (key: string) => Promise<void>;
    /**
     * Whether the worlds travel between computers, as files a store copies. Then the shelf holds the world being walked
     * too, and any of its worlds may have been walked further elsewhere than here.
     */
    travels: boolean;
};

const databaseName = 'wake-up-worlds';
const storeNames = ['cards', 'saves'] as const;

type Stores = Record<(typeof storeNames)[number], IDBObjectStore>;

/** Opens the database for one transaction, and resolves with what it read once all it wrote is kept. */
const transact = async <Result>(
    mode: IDBTransactionMode,
    work: (stores: Stores) => IDBRequest<Result>,
): Promise<Result> => {
    const opening = indexedDB.open(databaseName, 1);
    opening.onupgradeneeded = () => {
        for (const name of storeNames) opening.result.createObjectStore(name);
    };
    const database = await settled(opening);
    try {
        const transaction = database.transaction(storeNames, mode);
        const done = committed(transaction);
        const request = work({ cards: transaction.objectStore('cards'), saves: transaction.objectStore('saves') });
        await done;
        return request.result;
    } finally {
        database.close();
    }
};

/** The shelf in the browser's IndexedDB, on the player's own disk, which it gives a site without asking them. */
const browserDatabase: ShelfDatabase = {
    travels: false,
    cards: () => transact('readonly', ({ cards }) => cards.getAll()),
    save: (key) => transact('readonly', ({ saves }): IDBRequest<string | undefined> => saves.get(key)),
    put: async (key, card, save) => {
        await transact('readwrite', ({ cards, saves }) => {
            cards.put(card, key);
            return saves.put(save, key);
        });
    },
    delete: async (key) => {
        await transact('readwrite', ({ cards, saves }) => {
            cards.delete(key);
            return saves.delete(key);
        });
    },
};

/** Where this player's worlds are kept: in the browser, or in the desktop version as files. */
export const shelfDatabase: ShelfDatabase = desktop ? { ...desktop.dreams, travels: true } : browserDatabase;
