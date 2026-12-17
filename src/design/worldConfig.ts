import type { ChunkRecord, EdgeKind, ZoneId } from '../types/world';

/** Fixed dimensions every builder shares. Lengths in metres. */
export const worldConfig = {
    chunkSize: 16,
    /** Chunks kept built around the player, as a radius in chunks. */
    loadRadius: 3,
    /** Every pool's surface sits here, so one planar reflection serves them all. */
    waterLevel: -0.12,
    /** Half of a wall between two chunks; each chunk builds its own half, in its own finish. */
    wallHalfThickness: 0.12,
    fountain: { rimHeight: 0.55, waterLevel: 0.45 },
    eyeHeight: 1.62,
} as const;

/** Where each zone lies. Distances are in chunks from the origin, before noise warps them. */
export const regionConfig = {
    spaRadius: 3.6,
    serviceBandWidth: 1.15,
    warp: { amount: 1.7, frequency: 0.33 },
    /** Far away, rare noise pockets open back into spa halls. */
    pockets: { frequency: 0.11, threshold: 0.62, serviceMargin: 0.09 },
} as const;

/** Key of an unordered zone pair: the two ids sorted and joined by `|`. */
export type ZonePairKey = `${ZoneId}|${ZoneId}`;

export const zonePairKey = (a: ZoneId, b: ZoneId): ZonePairKey => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Odds of each opening kind on the edge between two zones. */
export const edgeRules: Partial<Record<ZonePairKey, Partial<Record<EdgeKind, number>>>> = {
    'spa|spa': { open: 0.42, wide: 0.33, door: 0.15, wall: 0.1 },
    'service|spa': { wide: 0.25, door: 0.65, wall: 0.1 },
    'office|spa': { door: 0.75, wall: 0.25 },
    'service|service': { open: 0.15, wide: 0.2, door: 0.5, wall: 0.15 },
    'office|service': { door: 0.85, wall: 0.15 },
    'office|office': { open: 0.38, wide: 0.17, door: 0.33, wall: 0.12 },
};

/** Sizes of the openings that have a span. Heights are capped below the lower ceiling of the two chunks. */
export const openingConfig = {
    door: { widthRange: [1.3, 2.2], height: 2.25, sideMargin: 1 },
    wide: { widthRange: [4, 9], height: 3.4, sideMargin: 0.6 },
} as const;

/** Hand-authored chunks, by `"x,z"`. They win over the procedural rules. */
export const fixedChunks: Record<string, ChunkRecord> = {
    '0,0': { zone: 'spa', archetype: 'grandPool', variant: 0 },
};
