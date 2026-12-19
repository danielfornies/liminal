import { isArchetypeId } from '../design/archetypes';
import { isJourneyEdition, type JourneyEdition } from '../design/journey';
import { defaultPreset, isPresetId, type PresetId } from '../design/presets';
import { type UneaseKind, uneaseKinds } from '../design/unease';
import type { Vec3 } from '../types/geometry';
import { isMood } from '../types/moods';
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
    /** The kind of dream the world is (see `presets.ts`), chosen when it was made; worlds without one drift. */
    preset?: PresetId;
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
    /** How many times each kind of uneasy moment has played in this world, for those that may only play so often. */
    unease?: Partial<Record<UneaseKind, number>>;
};

/** A world as exported to a file: its seed and its save. */
export type WorldExport = WorldSave & { seed: number };

export const emptySave = (): WorldSave => ({ chunks: {}, edges: {} });

/** Where a world is kept. Worlds that drift keep the key they had before there were presets. */
const storageKey = (seed: number, preset: PresetId = defaultPreset) =>
    preset === defaultPreset ? `liminal.world.${seed}` : `liminal.world.${seed}.${preset}`;
const lastSeedKey = 'liminal.lastSeed';
const lastPresetKey = 'liminal.lastPreset';

const isZoneId = (value: unknown): value is ZoneId => zoneIds.some((zone) => zone === value);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isChunkRecord = (value: unknown): value is ChunkRecord =>
    isRecord(value) &&
    isZoneId(value.zone) &&
    typeof value.archetype === 'string' &&
    isArchetypeId(value.archetype) &&
    typeof value.variant === 'number';

/** A chunk record as saved, less a mood this build does not know, which reads as none. */
const knownMood = (record: ChunkRecord): ChunkRecord =>
    record.mood === undefined || isMood(record.mood) ? record : { ...record, mood: undefined };

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** How often each kind of uneasy moment has played, less kinds this build does not know. */
const parseUneaseCounts = (value: unknown): WorldSave['unease'] => {
    const counts = validEntries(value, isCount);
    return Object.fromEntries(uneaseKinds.filter((kind) => kind in counts).map((kind) => [kind, counts[kind]]));
};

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
        chunks: Object.fromEntries(
            Object.entries(validEntries(value.chunks, isChunkRecord)).map(([key, record]) => [key, knownMood(record)]),
        ),
        edges: validEntries(value.edges, isEdgeShape),
        player: parsePlayer(value.player),
        exit: parseCoordinates(value.exit),
        journey: isJourneyEdition(value.journey) ? value.journey : undefined,
        preset: isPresetId(value.preset) && value.preset !== defaultPreset ? value.preset : undefined,
        playSeconds: finiteOrUndefined(value.playSeconds),
        escaped: parseEscape(value.escaped),
        awake: value.awake === true ? true : value.awake === false ? false : undefined,
        wentOut: value.wentOut === true ? true : undefined,
        doors: validEntries(value.doors, isOpenness),
        discovered: Array.isArray(value.discovered)
            ? value.discovered.filter((key): key is string => typeof key === 'string')
            : undefined,
        unease: isRecord(value.unease) ? parseUneaseCounts(value.unease) : undefined,
    };
};

/** The save of the world of this seed and preset, or a new one, naming its preset, if it was never played. */
export const loadSave = (seed: number, preset: PresetId = defaultPreset): WorldSave => {
    const named = (save: WorldSave): WorldSave => ({
        ...save,
        preset: preset === defaultPreset ? undefined : preset,
    });
    try {
        const stored = localStorage.getItem(storageKey(seed, preset));
        return named(stored ? parseSave(JSON.parse(stored)) : emptySave());
    } catch {
        return named(emptySave());
    }
};

export const storeSave = (seed: number, save: WorldSave): void => {
    try {
        localStorage.setItem(storageKey(seed, save.preset), JSON.stringify(save));
        localStorage.setItem(lastSeedKey, String(seed));
        localStorage.setItem(lastPresetKey, save.preset ?? defaultPreset);
    } catch (error) {
        console.warn('The world could not be saved', error);
    }
};

/** The world played last, if any: its seed and its preset. */
export const lastPlayedWorld = (): { seed: number; preset: PresetId } | undefined => {
    const stored = localStorage.getItem(lastSeedKey);
    if (stored === null) return undefined;

    const preset = localStorage.getItem(lastPresetKey);
    return { seed: Number(stored) >>> 0, preset: isPresetId(preset) ? preset : defaultPreset };
};

export const forgetSave = (seed: number, preset: PresetId = defaultPreset): void =>
    localStorage.removeItem(storageKey(seed, preset));

export const parseExport = (text: string): WorldExport | undefined => {
    try {
        const value: unknown = JSON.parse(text);
        if (!isRecord(value) || typeof value.seed !== 'number') return undefined;

        return { seed: value.seed >>> 0, ...parseSave(value) };
    } catch {
        return undefined;
    }
};
