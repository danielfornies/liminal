import type { Vec3 } from '../types/geometry';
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
    /** The tallest rise the player climbs without stairs, in metres. */
    maximumStep: 0.45,
    /** How tall the player's body is, for colliders and floors at other heights. */
    bodyHeight: 1.75,
    /** Unit vector towards the sun (or moon); skylight beams slant along it. */
    sunDirection: [0.27, 0.883, 0.384] satisfies Vec3,
    /**
     * Every world has one way out, this many chunks from the origin hall where a game starts. It lands on
     * ground nobody has visited yet, so it never appears inside a place already seen.
     */
    exit: { distanceChunks: [5, 8] satisfies [number, number] },
} as const;

/**
 * Where each zone lies. The spa sits at the origin inside a band of service corridors; beyond them, large
 * jittered cells each take a theme, and small cells sprinkle pockets (a sauna, a dark pool) into them.
 * Distances are in chunks.
 */
export const regionConfig = {
    spaRadius: 3.2,
    serviceBandWidth: 1.1,
    warp: { amount: 1.6, frequency: 0.33 },
    /** Large cells: one theme each, chosen indoors or outdoors by a slow noise. */
    districts: { cellSize: 5.5, outdoorFrequency: 0.06, outdoorThreshold: 0.15 },
    /** Small cells that may override an indoor district with a pocket zone. */
    pockets: { cellSize: 2.2, chance: 0.18 },
    indoorZones: { office: 5, hotel: 3, brutalist: 2.5, palace: 1.5, parking: 2, arcade: 2, spa: 2, nightPools: 1.5 },
    outdoorZones: { street: 3, alley: 2.5, field: 2, desert: 1.5 },
    pocketZones: { sauna: 3, nightPools: 2, service: 2, spa: 1, arcade: 1 },
} as const satisfies {
    indoorZones: Partial<Record<ZoneId, number>>;
    outdoorZones: Partial<Record<ZoneId, number>>;
    pocketZones: Partial<Record<ZoneId, number>>;
    [key: string]: unknown;
};

/** Key of an unordered zone pair: the two ids sorted and joined by `|`. */
export type ZonePairKey = `${ZoneId}|${ZoneId}`;

export const zonePairKey = (a: ZoneId, b: ZoneId): ZonePairKey => (a < b ? `${a}|${b}` : `${b}|${a}`);

export type EdgeOdds = Partial<Record<EdgeKind, number>>;

/**
 * Odds of each opening kind between two different zones, by how enclosed they are. Inside and outside
 * never meet without a wall, so no ceiling ever ends in mid-air.
 */
export const enclosureEdgeRules = {
    indoor: { door: 0.62, wide: 0.2, wall: 0.18 },
    mixed: { door: 0.6, wide: 0.12, wall: 0.28 },
    outdoor: { open: 0.55, wide: 0.25, door: 0.1, wall: 0.1 },
} as const satisfies Record<string, EdgeOdds>;

/** Pairs of zones whose meeting is designed by hand. Same-zone edges come from each zone's own odds. */
export const edgeOverrides: Partial<Record<ZonePairKey, EdgeOdds>> = {
    'service|spa': { wide: 0.25, door: 0.65, wall: 0.1 },
    'office|spa': { door: 0.75, wall: 0.25 },
    'office|service': { door: 0.85, wall: 0.15 },
    'nightPools|spa': { wide: 0.4, door: 0.5, wall: 0.1 },
    'alley|street': { open: 0.3, wide: 0.45, door: 0.15, wall: 0.1 },
    'desert|field': { open: 0.8, wide: 0.2 },
};

/** Sizes of the openings that have a span. Heights are capped below the lower ceiling of the two chunks. */
export const openingConfig = {
    door: { widthRange: [1.3, 2.2], height: 2.25, sideMargin: 1 },
    wide: { widthRange: [4, 9], height: 3.4, sideMargin: 0.6 },
    /** How high an opening between two open-air chunks may reach: above any façade. */
    outdoorOpenHeight: 40,
} as const;

/** Hand-authored chunks, by `"x,z"`. They win over the procedural rules. */
export const fixedChunks: Record<string, ChunkRecord> = {
    '0,0': { zone: 'spa', archetype: 'grandPool', variant: 0 },
};
