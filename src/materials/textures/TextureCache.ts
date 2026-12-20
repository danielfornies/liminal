import { textureVersion } from 'virtual:texture-version';
import type { TextureSet } from './TexelCanvas';

const databaseName = 'wake-up-textures';
const storeName = 'textures';
/** The key under which the store names the version of the recipes that baked what it holds. */
const versionKey = '#version';

const settled = <Result>(request: IDBRequest<Result>): Promise<Result> =>
    new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

const committed = (transaction: IDBTransaction): Promise<void> =>
    new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });

/**
 * Textures baked on an earlier visit, kept in the browser's IndexedDB so the next visit, or the next world,
 * reads them back instead of baking them again. Everything in it is thrown away once the recipes change
 * (`textureVersion`). A texture worker opens it; the page never does.
 */
export class TextureCache {
    private constructor(private readonly database: IDBDatabase) {}

    /** The cache, emptied first if it holds what other recipes baked; undefined where the browser keeps none. */
    static async open(): Promise<TextureCache | undefined> {
        try {
            const opening = indexedDB.open(databaseName, 1);
            opening.onupgradeneeded = () => opening.result.createObjectStore(storeName);
            const database = await settled(opening);
            // Workers opening it at once take turns, so only the first to find it stale empties it.
            const transaction = database.transaction(storeName, 'readwrite');
            const store = transaction.objectStore(storeName);
            if ((await settled(store.get(versionKey))) !== textureVersion) {
                store.clear();
                store.put(textureVersion, versionKey);
            }
            await committed(transaction);
            return new TextureCache(database);
        } catch (error) {
            console.warn('Textures will be baked afresh each visit: the browser keeps no cache', error);
            return undefined;
        }
    }

    async get(key: string): Promise<TextureSet | undefined> {
        try {
            return await settled<TextureSet | undefined>(
                this.database.transaction(storeName).objectStore(storeName).get(key),
            );
        } catch {
            return undefined;
        }
    }

    /**
     * Keeps a set under `key`. It is copied before this returns, so its pixels may be handed to another thread
     * at once. A set the browser has no room for is not kept.
     */
    put(key: string, set: TextureSet): void {
        try {
            this.database.transaction(storeName, 'readwrite').objectStore(storeName).put(set, key);
        } catch {
            // Baked again next time.
        }
    }
}
