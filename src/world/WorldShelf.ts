import type { Dream } from '../design/presets';
import { worldConfig } from '../design/worldConfig';
import type { ChunkRecord } from '../types/world';
import { chunkAt, chunkKey } from './chunkKeys';
import type { ShelfDatabase } from './shelfDatabase';
import {
    parseSave,
    parseWorld,
    savedDream,
    storedWorlds,
    storeSave,
    type WorldExport,
    type WorldSave,
    worldKey,
} from './worldSave';

/** A world kept, as the title card shows it. */
export type KeptWorld = {
    key: string;
    seed: number;
    dream: Dream;
    walkedSeconds: number;
    /** When it was left and the view there; none for a world last walked before pictures were taken. */
    left?: WorldSave['left'];
    /** The room it was left in. */
    room?: ChunkRecord;
    /** How far past the end of the dream it was left: home and yet to sleep, awake there, or gone out for good. */
    ending?: 'home' | 'awake' | 'out';
};

/** Whether anyone has walked the world: one left on the title card is not worth keeping. */
const isWalked = ({ player, playSeconds }: WorldSave): boolean => player !== undefined || !!playSeconds;

const roomLeft = ({ player, chunks }: WorldSave): [string, ChunkRecord] | undefined => {
    if (!player) return undefined;

    const key = chunkKey(chunkAt(player.position[0], player.position[2], worldConfig.chunkSize));
    return chunks[key] && [key, chunks[key]];
};

/** As much of a world as its card shows: all but its places, save the room it was left in. */
const cardOf = (seed: number, save: WorldSave): WorldExport => {
    const { preset, steps, curated, player, playSeconds, escaped, awake, wentOut, left } = save;
    const room = roomLeft(save);
    return {
        seed,
        chunks: room ? { [room[0]]: room[1] } : {},
        edges: {},
        preset,
        steps,
        curated,
        player,
        playSeconds,
        escaped,
        awake,
        wentOut,
        left,
    };
};

const endingOf = ({ escaped, awake, wentOut }: WorldSave): KeptWorld['ending'] => {
    if (wentOut) return 'out';
    if (!escaped) return undefined;
    return awake === false ? 'home' : 'awake';
};

const keptWorld = ({ seed, ...save }: WorldExport): KeptWorld => {
    const dream = savedDream(save);
    return {
        key: worldKey(seed, dream),
        seed,
        dream,
        walkedSeconds: save.playSeconds ?? 0,
        left: save.left,
        room: roomLeft(save)?.[1],
        ending: endingOf(save),
    };
};

/** A world as `localStorage` holds it, or undefined where it cannot be read. */
const readStored = ({ seed, text }: { seed: number; text: string }): WorldExport | undefined => {
    try {
        return { seed, ...parseSave(JSON.parse(text)) };
    } catch {
        return undefined;
    }
};

/** How long a world was walked, in seconds, or less than none where there is no save to say. */
const walkedIn = (seed: number, text: string | null): number =>
    text === null ? -1 : (readStored({ seed, text })?.playSeconds ?? 0);

/**
 * Every world the player has walked, each kept as it was left. The world being walked is in `localStorage`,
 * which is written at once but holds only a few, and the rest are in a database with room for hundreds. A world
 * in both is newer in `localStorage`: its copy on the shelf is overwritten when it is next put away. Where worlds
 * travel, the shelf's copy may have been walked on another computer, and the one walked longest is the newer.
 */
export class WorldShelf {
    constructor(private readonly database: ShelfDatabase) {}

    /** The worlds kept, the one left last first. */
    async list(): Promise<KeptWorld[]> {
        const cards = await this.database.cards().catch((error: unknown): unknown[] => {
            console.warn('The worlds on the shelf cannot be read', error);
            return [];
        });
        const shelved = cards.flatMap((card) => parseWorld(card) ?? []);
        const stored = storedWorlds().flatMap((world) => readStored(world) ?? []);
        const kept = [...shelved, ...stored].filter(isWalked).map(keptWorld);
        // Of a world in both, the later in the list is shown.
        const worlds = new Map(
            (this.database.travels ? kept.sort((a, b) => a.walkedSeconds - b.walkedSeconds) : kept).map((world) => [
                world.key,
                world,
            ]),
        );
        return [...worlds.values()].sort((a, b) => (b.left?.at ?? 0) - (a.left?.at ?? 0));
    }

    /** The world left last, wherever that was, or undefined where only this computer's own storage can say. */
    async lastLeft(): Promise<KeptWorld | undefined> {
        return this.database.travels ? (await this.list())[0] : undefined;
    }

    /** Lays the world being walked on the shelf too as the player leaves off, where worlds travel. */
    async layDown(seed: number, dream: Dream): Promise<void> {
        const key = worldKey(seed, dream);
        const text = this.database.travels ? localStorage.getItem(key) : null;
        const world = text === null ? undefined : readStored({ seed, text });
        if (!text || !world || !isWalked(world)) return;

        await this.database
            .put(key, cardOf(seed, world), text)
            .catch((error: unknown) => console.warn('The world could not be written to its file', error));
    }

    /**
     * Makes the world of this seed and dream the one in `localStorage`, taking it off the shelf if it is there,
     * and puts the others away. Returns false if the shelf could not be read, so the world may be there or not.
     */
    async bringOut(seed: number, dream: Dream): Promise<boolean> {
        const key = worldKey(seed, dream);
        await this.putAwayAllBut(key);
        const stored = localStorage.getItem(key);
        if (stored !== null && !this.database.travels) return true;

        try {
            const save = await this.database.save(key);
            if (save !== undefined && walkedIn(seed, save) > walkedIn(seed, stored)) localStorage.setItem(key, save);
            return true;
        } catch (error) {
            console.warn('The world could not be taken off the shelf', error);
            return stored !== null;
        }
    }

    /** Keeps a world read from a file, in place of any kept of the same seed and dream. */
    async keepCopy({ seed, ...save }: WorldExport): Promise<void> {
        const dream = savedDream(save);
        await this.putAwayAllBut(worldKey(seed, dream));
        storeSave(seed, save);
        await this.layDown(seed, dream);
    }

    /** A world written out for a file, as `parseExport` reads it, or undefined if it is no longer kept. */
    async copyOf({ key, seed }: KeptWorld): Promise<string | undefined> {
        const text = localStorage.getItem(key) ?? (await this.database.save(key));
        const world = text === undefined ? undefined : readStored({ seed, text });
        return world && JSON.stringify(world);
    }

    async forget({ key }: KeptWorld): Promise<void> {
        await this.database.delete(key);
        localStorage.removeItem(key);
    }

    /** Moves every other world to the shelf. One the shelf does not take stays where it is. */
    private async putAwayAllBut(kept: string): Promise<void> {
        for (const { key, seed, text } of storedWorlds()) {
            const world = key === kept ? undefined : readStored({ seed, text });
            if (!world) continue;

            try {
                if (isWalked(world)) await this.database.put(key, cardOf(seed, world), text);
                // Another tab may have walked on in it meanwhile.
                if (localStorage.getItem(key) === text) localStorage.removeItem(key);
            } catch (error) {
                console.warn('A world could not be put on the shelf', error);
            }
        }
    }
}
