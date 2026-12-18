import type { Vec3 } from '../types/geometry';
import type { ChunkCoordinates, ChunkRecord, EdgeKind, Side, ZoneId } from '../types/world';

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
     * Every world has one way out, this many chunks from the bedroom where a game starts. It lands on
     * ground nobody has visited yet, so it never appears inside a place already seen.
     */
    exit: { distanceChunks: [5, 8] satisfies [number, number] },
} as const;

/** Relative odds of zones within a region. */
export type ZoneOdds = Partial<Record<ZoneId, number>>;

/**
 * A family of themes that belong together: its districts take its `zones`, and the small rooms it
 * sometimes slips in take its `pockets`.
 */
export type ZoneFamily = { weight: number; zones: ZoneOdds; pockets: ZoneOdds };

/**
 * Where each zone lies. The spa sits at the origin inside a band of service corridors. Beyond them, very
 * large regions each belong to one family of related themes (baths, offices, grand interiors, raw
 * concrete, the city at night, open land and woods, the megastructure, a retail park, a fairground), and
 * large districts inside a region each take one theme of its family, so a theme lasts for a long walk and
 * gives way to a relative. Rarely, a pocket of a related theme sits inside a district, and anywhere at
 * all the tiled dream may leak through: a few white-tiled rooms of clear water in an office block, a
 * hotel, or out in the desert. Distances are in chunks.
 */
export const regionConfig = {
    spaRadius: 4.2,
    serviceBandWidth: 1.4,
    /** Slow noise bending every border, so regions are organic rather than polygonal. */
    warp: { amount: 3.2, frequency: 0.07 },
    regions: { cellSize: 26 },
    districts: { cellSize: 12 },
    pockets: { cellSize: 4, chance: 0.07 },
    families: {
        baths: {
            weight: 2,
            zones: { spa: 3, nightPools: 2, sauna: 1, poolrooms: 1.2 },
            pockets: { sauna: 2, nightPools: 1, poolrooms: 1.5 },
        },
        work: {
            weight: 3,
            zones: { office: 4, parking: 2, service: 1 },
            pockets: { service: 2, office: 1, poolrooms: 0.5 },
        },
        grand: {
            weight: 2.5,
            zones: { hotel: 3, palace: 2, arcade: 1.2 },
            pockets: { palace: 1, spa: 1, poolrooms: 0.5 },
        },
        raw: {
            weight: 1.6,
            zones: { brutalist: 3, parking: 1.5, service: 0.8 },
            pockets: { nightPools: 1, poolrooms: 0.8, megastructure: 0.8 },
        },
        city: { weight: 2.2, zones: { street: 3, alley: 2.5 }, pockets: { arcade: 1, poolrooms: 0.4 } },
        land: {
            weight: 1.9,
            zones: { field: 2, desert: 1.6, forest: 2.2 },
            pockets: { poolrooms: 1, fair: 0.6 },
        },
        megastructure: {
            weight: 1.6,
            zones: { megastructure: 4, brutalist: 1 },
            pockets: { service: 1, parking: 0.6, poolrooms: 0.4 },
        },
        retail: {
            weight: 1.5,
            zones: { furnitureStore: 3, parking: 1.2, arcade: 0.6 },
            pockets: { office: 1, service: 0.8, poolrooms: 0.5 },
        },
        fairground: {
            weight: 1.1,
            zones: { fair: 3, field: 1.2, forest: 1 },
            pockets: { arcade: 1, poolrooms: 0.4 },
        },
    },
} as const satisfies { families: Record<string, ZoneFamily>; [key: string]: unknown };

export type FamilyId = keyof typeof regionConfig.families;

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
    'poolrooms|spa': { wide: 0.45, door: 0.45, wall: 0.1 },
    'nightPools|poolrooms': { wide: 0.35, door: 0.5, wall: 0.15 },
    'alley|street': { open: 0.3, wide: 0.45, door: 0.15, wall: 0.1 },
    'desert|field': { open: 0.8, wide: 0.2 },
    'field|forest': { open: 0.85, wide: 0.15 },
    'fair|field': { open: 0.7, wide: 0.25, wall: 0.05 },
    'fair|forest': { open: 0.6, wide: 0.3, wall: 0.1 },
    'brutalist|megastructure': { wide: 0.5, open: 0.2, door: 0.25, wall: 0.05 },
    'furnitureStore|parking': { door: 0.5, wide: 0.3, wall: 0.2 },
};

/** Sizes of the openings that have a span. Heights are capped below the lower ceiling of the two chunks. */
export const openingConfig = {
    door: { widthRange: [1.3, 2.2], height: 2.25, sideMargin: 1 },
    wide: { widthRange: [4, 9], height: 3.4, sideMargin: 0.6 },
    /** How high an opening between two open-air chunks may reach: above any façade. */
    outdoorOpenHeight: 40,
} as const;

/**
 * Where every game starts: the player's bedroom, the same in every world. Its one door leads out into the
 * world on `door.side`, over `door.span` metres along that edge; every other side is a wall.
 */
export const bedroomConfig = {
    chunk: { x: 0, z: 0 } satisfies ChunkCoordinates,
    door: { side: 'n' satisfies Side, span: [4.1, 5.1] satisfies [number, number] },
    /** Its one window, where the birds are heard in the real bedroom: along the wall, and sill to head. */
    window: {
        side: 'w' satisfies Side,
        span: [1.4, 2.9] satisfies [number, number],
        heights: [0.95, 2.1] satisfies [number, number],
    },
} as const;

/** Hand-authored chunks, by `"x,z"`. They win over the procedural rules. */
export const fixedChunks: Record<string, ChunkRecord> = {
    '0,0': { zone: 'bedroom', archetype: 'bedroom', variant: 0 },
};
