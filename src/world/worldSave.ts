import { isArchetypeId } from '../design/archetypes';
import { isJourneyEdition, type JourneyEdition } from '../design/journey';
import type { Vec3 } from '../types/geometry';
import {
    type ChunkCoordinates,
    type ChunkRecord,
    type EdgeShape,
    edgeKinds,
    type ZoneId,
    zoneIds,
} from '../types/world';

/** Everything decided about a world so far. Together with the seed, it rebuilds the world exactly. */
export type WorldSave = {
    chunks: Record<string, ChunkRecord>;
    edges: Record<string, EdgeShape>;
    player?: { position: Vec3; yaw: number };
    /** The chunk holding the way out, chosen the first time the world is played. */
    exit?: ChunkCoordinates;
    /**
     * The edition of the journey rules the exit was chosen by (see `journeyEditions`): the world is a band
     * of places walled off from what lies beyond, as long as that edition lays it. Worlds whose exit was
     * chosen before there were journeys have none, and no bounds.
     */
    journey?: JourneyEdition;
    /** Time spent walking this world, in seconds. */
    playSeconds?: number;
    /** When the exit was first reached: after how long, and how many places had been walked through. */
    escaped?: { seconds: number; places: number };
    /**
     * Whether, home through the exit, the player has slept in the real bedroom and woken. Until they have,
     * its door stays locked on the dream.
     */
    awake?: boolean;
    /** Set once the player, awake, has gone out through the front door of their home: the game is over for good. */
    wentOut?: true;
    /** Doors someone moved, by key: how open each was left, from 0 (shut) to 1 (open). */
    doors?: Record<string, number>;
    /** The chunks the player has stood in, by key: all the map shows. */
    discovered?: string[];
};

/** A world as exported to a file: its seed and its save. */
export type WorldExport = WorldSave & { seed: number };

export const emptySave = (): WorldSave => ({ chunks: {}, edges: {} });

const storageKey = (seed: number) => `liminal.world.${seed}`;
const lastSeedKey = 'liminal.lastSeed';

const isZoneId = (value: unknown): value is ZoneId => zoneIds.some((zone) => zone === value);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isChunkRecord = (value: unknown): value is ChunkRecord =>
    isRecord(value) &&
    isZoneId(value.zone) &&
    typeof value.archetype === 'string' &&
    isArchetypeId(value.archetype) &&
    typeof value.variant === 'number';

const isEdgeShape = (value: unknown): value is EdgeShape => {
    if (!isRecord(value) || !edgeKinds.some((kind) => kind === value.kind)) return false;
    if (value.kind === 'wall' || value.kind === 'open') return true;
    return typeof value.start === 'number' && typeof value.end === 'number' && value.start < value.end;
};

const validEntries = <T>(value: unknown, isValid: (entry: unknown) => entry is T): Record<string, T> =>
    isRecord(value)
        ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, T] => isValid(entry[1])))
        : {};

const parsePlayer = (value: unknown): WorldSave['player'] => {
    if (!isRecord(value) || !Array.isArray(value.position) || typeof value.yaw !== 'number') return undefined;

    const [x, y, z] = value.position.map(Number);
    return [x, y, z].every(Number.isFinite) ? { position: [x, y, z], yaw: value.yaw } : undefined;
};

const finiteOrUndefined = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const parseCoordinates = (value: unknown): ChunkCoordinates | undefined => {
    if (!isRecord(value)) return undefined;

    const { x, z } = value;
    return typeof x === 'number' && typeof z === 'number' && Number.isInteger(x) && Number.isInteger(z)
        ? { x, z }
        : undefined;
};

const isOpenness = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;

const parseEscape = (value: unknown): WorldSave['escaped'] => {
    if (!isRecord(value)) return undefined;

    const [seconds, places] = [finiteOrUndefined(value.seconds), finiteOrUndefined(value.places)];
    return seconds === undefined || places === undefined ? undefined : { seconds, places };
};

/** Keeps what is valid in parsed JSON; entries naming archetypes that no longer exist are dropped. */
export const parseSave = (value: unknown): WorldSave => {
    if (!isRecord(value)) return emptySave();

    return {
        chunks: validEntries(value.chunks, isChunkRecord),
        edges: validEntries(value.edges, isEdgeShape),
        player: parsePlayer(value.player),
        exit: parseCoordinates(value.exit),
        journey: isJourneyEdition(value.journey) ? value.journey : undefined,
        playSeconds: finiteOrUndefined(value.playSeconds),
        escaped: parseEscape(value.escaped),
        awake: value.awake === true ? true : value.awake === false ? false : undefined,
        wentOut: value.wentOut === true ? true : undefined,
        doors: validEntries(value.doors, isOpenness),
        discovered: Array.isArray(value.discovered)
            ? value.discovered.filter((key): key is string => typeof key === 'string')
            : undefined,
    };
};

export const loadSave = (seed: number): WorldSave => {
    try {
        const stored = localStorage.getItem(storageKey(seed));
        return stored ? parseSave(JSON.parse(stored)) : emptySave();
    } catch {
        return emptySave();
    }
};

export const storeSave = (seed: number, save: WorldSave): void => {
    try {
        localStorage.setItem(storageKey(seed), JSON.stringify(save));
        localStorage.setItem(lastSeedKey, String(seed));
    } catch (error) {
        console.warn('The world could not be saved', error);
    }
};

export const lastPlayedSeed = (): number | undefined => {
    const stored = localStorage.getItem(lastSeedKey);
    return stored === null ? undefined : Number(stored) >>> 0;
};

export const forgetSave = (seed: number): void => localStorage.removeItem(storageKey(seed));

export const parseExport = (text: string): WorldExport | undefined => {
    try {
        const value: unknown = JSON.parse(text);
        if (!isRecord(value) || typeof value.seed !== 'number') return undefined;

        return { seed: value.seed >>> 0, ...parseSave(value) };
    } catch {
        return undefined;
    }
};
