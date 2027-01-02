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
    /**
     * Crouching: how tall the body stands and where the eyes are. A ceiling lower than `bodyHeight` but
     * above this, such as a crawlway's, is passed crouched.
     */
    crouch: { bodyHeight: 1.12, eyeHeight: 0.98 },
    /** Unit vector towards the sun (or moon); skylight beams slant along it. */
    sunDirection: [0.27, 0.883, 0.384] satisfies Vec3,
} as const;

/** Relative odds of zones within a region. */
export type ZoneOdds = Partial<Record<ZoneId, number>>;

/**
 * A family of themes that belong together: its districts take its `zones`, and the small rooms it
 * sometimes slips in take its `pockets`.
 */
export type ZoneFamily = { weight: number; zones: ZoneOdds; pockets: ZoneOdds };

/**
 * Where each zone lies. In a dream that starts in the baths, the spa sits at the origin inside a band of
 * service corridors; in any other, the dream's own places reach the bedroom door. Beyond them, the
 * journey (`journey.ts`) lays families of related themes (baths, offices, grand interiors, raw concrete,
 * the city at night, the megacity in the rain, open land and woods, canyons and the caves under them, the
 * megastructure and the machines in it, a retail park, fairgrounds by day, at dusk and at night, botanical gardens, a cathedral and its graves, golden
 * spires, hell, the clubs, a school, the galleries, the far north, the swamps, the works) one after the
 * other along the way to the exit, and districts each take one theme of the family, or families, where
 * they lie, so a theme lasts for a stretch of the walk and gives way to a relative. `weight` sets how often
 * a family comes up on a journey. Rarely, a pocket of a related theme sits inside a district, and anywhere
 * at all the tiled dream may leak through: a few white-tiled rooms of clear water in an office block, a
 * hotel, or out in the desert. Distances are in chunks.
 */
export const regionConfig = {
    spaRadius: 4.2,
    serviceBandWidth: 1.4,
    /** Slow noise bending every border, so regions are organic rather than polygonal. */
    warp: { amount: 3.2, frequency: 0.07 },
    districts: { cellSize: 8 },
    pockets: { cellSize: 4, chance: 0.07 },
    families: {
        baths: {
            weight: 2,
            zones: { spa: 3, nightPools: 2, sauna: 1, poolrooms: 1.2, cliffTerraces: 0.8 },
            pockets: { sauna: 2, nightPools: 1, poolrooms: 1.5 },
        },
        work: {
            weight: 3,
            zones: { office: 4, parking: 2, service: 1, airport: 2 },
            pockets: { service: 2, office: 1, school: 0.4, poolrooms: 0.5, mainframe: 0.4 },
        },
        grand: {
            weight: 2.5,
            zones: { hotel: 3, palace: 2, arcade: 1.2, amberHalls: 1.8, cliffTerraces: 1.5 },
            pockets: { oldTown: 0.5, palace: 1, spa: 1, amberHalls: 0.8, gallery: 0.6, poolrooms: 0.5 },
        },
        raw: {
            weight: 1.6,
            zones: { brutalist: 3, parking: 1.5, service: 0.8 },
            pockets: { nightPools: 1, poolrooms: 0.8, megastructure: 0.8, amberHalls: 0.6, gallery: 0.5, works: 0.5 },
        },
        // The flats here and the houses in the land stand only within their hosts (`precincts.ts`), never as pockets.
        city: {
            weight: 2.2,
            zones: { street: 3, alley: 2.5, metro: 2, oldTown: 1.8, mall: 1 },
            pockets: { arcade: 1, club: 0.8, sewer: 0.8, megablock: 0.6, poolrooms: 0.4, flats: 0 },
        },
        /** The city grown past all reason: blocks without end in the rain, and the sewers and the metro under them. */
        sprawl: {
            weight: 1.8,
            zones: { megablock: 4, sewer: 1.8, alley: 1, metro: 1.6, viaduct: 1.5 },
            pockets: {
                arcade: 1.2,
                club: 1,
                sewer: 1,
                parking: 0.5,
                fairHall: 0.4,
                poolrooms: 0.3,
                gasworks: 0.7,
                mainframe: 0.8,
            },
        },
        land: {
            weight: 1.9,
            zones: { field: 1.6, downs: 1.8, cornfield: 1.2, backyards: 1.2, desert: 1.4, forest: 2, canyon: 1.1 },
            pockets: { poolrooms: 1, ghostPark: 0.6, cave: 0.5, winter: 0.5, swamp: 0.7, houses: 0, cliffTerraces: 0 },
        },
        megastructure: {
            weight: 1.6,
            zones: { megastructure: 4, brutalist: 1, mainframe: 1.8, viaduct: 1.5 },
            pockets: { service: 1, parking: 0.6, fairHall: 0.5, poolrooms: 0.4, works: 0.8, mainframe: 1, metro: 0.5 },
        },
        retail: {
            weight: 1.5,
            zones: { furnitureStore: 3, parking: 1.2, arcade: 0.6, airport: 1.4, mall: 3.2 },
            pockets: { office: 1, service: 0.8, poolrooms: 0.5 },
        },
        /**
         * The fairs, from day into night, in three families that follow one another only through what they share,
         * so the day gives way to the night by way of the dusk: a park left for decades among the birches and the
         * empty blocks it was built for, in pale daylight; a fair left to the weather at dusk; and a fair still
         * running at night, out under the sky or in halls under a roof lost overhead, which opens onto the arcades,
         * the blocks in the rain and the megastructure. No family of the day takes a pocket of the night.
         */
        overgrown: {
            weight: 0.9,
            zones: { ghostPark: 3, forest: 1.4, field: 1.2, backyards: 0.8 },
            pockets: { poolrooms: 0.4, swamp: 0.6 },
        },
        fairground: {
            weight: 1.1,
            zones: { fair: 3, field: 1.2, forest: 1, cornfield: 0.6, downs: 0.6 },
            pockets: { arcade: 1, poolrooms: 0.4, swamp: 0.4 },
        },
        /**
         * Botanical gardens where it is always the last hour of sun: Japanese gardens with
         * glasshouses standing in them (`precincts.ts`), among woods and hills of flowers. The park the birches took has glasshouses of its own.
         */
        gardens: {
            weight: 1.5,
            zones: { japaneseGarden: 5, winterGarden: 1, forest: 0.6, ghostPark: 0.4, meadow: 0.3 },
            pockets: { poolrooms: 0.4, winterGarden: 0.6, cave: 0.3 },
        },
        nightFair: {
            weight: 1.1,
            zones: { nightFair: 3, fairHall: 1.8, fair: 0.6 },
            pockets: { arcade: 1, club: 0.5, megablock: 0.4 },
        },
        /** Slot canyons through the rock, and the caves that open off them and go down into the dark. */
        depths: {
            weight: 1.5,
            zones: { canyon: 3, cave: 3.2, desert: 0.6 },
            pockets: { cave: 1.2, nightPools: 0.5, poolrooms: 0.5, hell: 0.4, winter: 0.4, swamp: 0.7 },
        },
        /**
         * The far north: snow over dead woods, crags and frozen rivers, the caves of ice under it, and now and then
         * a sauna's warmth or a door into the tiled dream.
         */
        frozen: {
            weight: 1.6,
            zones: { winter: 4, forest: 1, cave: 0.8 },
            pockets: { cave: 0.8, winter: 0.5, sauna: 0.6, poolrooms: 0.4, cemetery: 0.4, swamp: 0.6 },
        },
        /**
         * The Swamps of Sadness: mud, standing water and drowned trees in a fog that never lifts, and whatever is as
         * dark beside them: old woods, caves, graves, the thaw at the edge of the north.
         */
        mire: {
            weight: 1.4,
            zones: { swamp: 4.4, forest: 1, cave: 0.7, winter: 0.6, cemetery: 0.6 },
            pockets: { swamp: 0.8, cave: 0.8, cemetery: 0.6, ghostPark: 0.4, gasworks: 0.4, poolrooms: 0.3 },
        },
        /**
         * Industry without end or owner: the works and the burning yards round them, running into the megastructure,
         * the raw concrete and the back-of-house they grew out of, and now and then down into hell.
         */
        industry: {
            weight: 1.8,
            zones: { works: 4, gasworks: 3.4, megastructure: 0.6, brutalist: 0.4 },
            pockets: {
                gasworks: 1.2,
                works: 1,
                service: 0.8,
                sewer: 0.5,
                metro: 0.4,
                hell: 0.4,
                poolrooms: 0.3,
                swamp: 0.5,
            },
        },
        /** A gothic cathedral, the catacombs under it and the graves round it, kin to the palace. */
        sacred: {
            weight: 1.6,
            zones: { cathedral: 3, cemetery: 1.6, catacombs: 1.4, palace: 0.4, cliffTerraces: 1, oldTown: 2.4 },
            pockets: { catacombs: 1.2, celestial: 0.6, cemetery: 0.8, poolrooms: 0.3, swamp: 0.5 },
        },
        /**
         * Hills of flowers under a pink-edged sky, white walls and arches standing in them, and white ways and
         * stairs climbing on above the clouds to spires of white stone and gold; the cathedral below.
         */
        heaven: {
            weight: 1.2,
            zones: { meadow: 4, skyway: 2.6, celestial: 1.4, cathedral: 0.5, palace: 0.3 },
            pockets: { celestial: 0.8, skyway: 0.6, cathedral: 0.5, poolrooms: 0.3, fallenSky: 0.2 },
        },
        /**
         * Down past the catacombs and the deepest caves, where the rock burns; and above, hell on earth, the
         * ways over the clouds gone dark, which joins it to heaven.
         */
        underworld: {
            weight: 1.2,
            zones: { hell: 4, cave: 1.2, catacombs: 0.8, fallenSky: 0.8 },
            pockets: { catacombs: 1, cave: 0.8, sewer: 0.3, works: 0.5, swamp: 0.4 },
        },
        /** Black rooms and huge halls that throb with a beat, next door to the arcades and the night streets. */
        nightlife: {
            weight: 1.6,
            zones: { club: 3.5, arcade: 1.6, alley: 0.8 },
            pockets: { arcade: 1, service: 0.8, sewer: 0.3, poolrooms: 0.4, metro: 0.5 },
        },
        /** A school after the last bell, from the infants' wing to the lecture theatres, and the playing fields. */
        learning: {
            weight: 1.4,
            zones: { school: 4, office: 0.6, field: 0.6 },
            pockets: { gallery: 0.6, service: 0.8, poolrooms: 0.3 },
        },
        /** Galleries of art old and new, opening onto the palace, the amber halls and the concrete halls. */
        art: {
            weight: 1.3,
            zones: { gallery: 4, palace: 0.8, amberHalls: 0.6, brutalist: 0.5 },
            pockets: { palace: 0.6, amberHalls: 0.5, school: 0.3, poolrooms: 0.4 },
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
    // The way into a tenement is its street door, or the arch the carts went in by.
    'flats|street': { door: 0.6, wide: 0.22, wall: 0.18 },
    'alley|flats': { door: 0.62, wide: 0.2, wall: 0.18 },
    'flats|megablock': { door: 0.62, wide: 0.2, wall: 0.18 },
    'flats|parking': { door: 0.7, wide: 0.1, wall: 0.2 },
    'desert|field': { open: 0.8, wide: 0.2 },
    'downs|field': { open: 0.9, wide: 0.1 },
    'cornfield|field': { open: 0.85, wide: 0.15 },
    'backyards|field': { open: 0.55, wide: 0.35, wall: 0.1 },
    'cornfield|downs': { open: 0.95, wide: 0.05 },
    'backyards|downs': { open: 0.6, wide: 0.3, wall: 0.1 },
    'backyards|cornfield': { open: 0.6, wide: 0.3, wall: 0.1 },
    'downs|forest': { open: 0.9, wide: 0.1 },
    'desert|forest': { open: 0.9, wide: 0.1 },
    'field|forest': { open: 0.85, wide: 0.15 },
    'fair|field': { open: 0.7, wide: 0.25, wall: 0.05 },
    'fair|forest': { open: 0.6, wide: 0.3, wall: 0.1 },
    'fair|ghostPark': { open: 0.7, wide: 0.25, wall: 0.05 },
    'field|ghostPark': { open: 0.75, wide: 0.25 },
    'forest|ghostPark': { open: 0.75, wide: 0.2, wall: 0.05 },
    'fair|nightFair': { open: 0.7, wide: 0.25, wall: 0.05 },
    // The halls stand open to the fair round them, through hangar doors and tent flaps.
    'fair|fairHall': { wide: 0.88, door: 0.04, wall: 0.08 },
    'fairHall|ghostPark': { wide: 0.88, door: 0.04, wall: 0.08 },
    'ghostPark|winterGarden': { wide: 0.86, door: 0.06, wall: 0.08 },
    // A glasshouse is gone into by its doors, from the woods and the hills as from anywhere.
    'forest|winterGarden': { wide: 0.55, door: 0.33, wall: 0.12 },
    'meadow|winterGarden': { wide: 0.55, door: 0.33, wall: 0.12 },
    'japaneseGarden|winterGarden': { wide: 0.66, door: 0.26, wall: 0.08 },
    'forest|japaneseGarden': { open: 0.65, wide: 0.27, wall: 0.08 },
    'ghostPark|japaneseGarden': { open: 0.5, wide: 0.35, wall: 0.15 },
    'japaneseGarden|meadow': { open: 0.65, wide: 0.27, wall: 0.08 },
    'fairHall|nightFair': { wide: 0.88, door: 0.04, wall: 0.08 },
    'arcade|fairHall': { wide: 0.35, door: 0.45, wall: 0.2 },
    'fairHall|megastructure': { wide: 0.5, open: 0.15, door: 0.3, wall: 0.05 },
    'brutalist|megastructure': { wide: 0.5, open: 0.2, door: 0.25, wall: 0.05 },
    'airport|parking': { wide: 0.45, door: 0.4, wall: 0.15 },
    'airport|office': { door: 0.75, wall: 0.25 },
    'airport|service': { door: 0.75, wall: 0.25 },
    'airport|furnitureStore': { wide: 0.5, door: 0.3, wall: 0.2 },
    // A road comes in off the viaducts wherever there was ever a use for one, and by a small door everywhere else.
    'parking|viaduct': { wide: 0.7, door: 0.15, wall: 0.15 },
    'megastructure|viaduct': { wide: 0.65, door: 0.2, wall: 0.15 },
    'brutalist|viaduct': { wide: 0.35, door: 0.45, wall: 0.2 },
    'street|viaduct': { door: 0.8, wall: 0.2 },
    'megablock|viaduct': { door: 0.8, wall: 0.2 },
    'alley|viaduct': { door: 0.75, wall: 0.25 },
    // The machines are kept cold behind their doors, whatever stands round them.
    'mainframe|megastructure': { door: 0.6, wide: 0.25, wall: 0.15 },
    'mainframe|megablock': { door: 0.62, wide: 0.2, wall: 0.18 },
    'mainframe|office': { door: 0.82, wall: 0.18 },
    'furnitureStore|parking': { door: 0.5, wide: 0.3, wall: 0.2 },
    'megablock|street': { open: 0.45, wide: 0.35, wall: 0.2 },
    'alley|megablock': { open: 0.3, wide: 0.45, door: 0.1, wall: 0.15 },
    'megablock|sewer': { door: 0.7, wall: 0.3 },
    'sewer|street': { door: 0.65, wall: 0.35 },
    'alley|sewer': { door: 0.7, wall: 0.3 },
    // The metro is gone down to by a door in a front, and meets the sewers by one nobody was meant to use.
    'metro|street': { door: 0.8, wall: 0.2 },
    'alley|metro': { door: 0.75, wall: 0.25 },
    'megablock|metro': { door: 0.8, wall: 0.2 },
    'metro|sewer': { door: 0.7, wall: 0.3 },
    'amberHalls|palace': { wide: 0.45, door: 0.4, wall: 0.15 },
    'amberHalls|brutalist': { wide: 0.5, door: 0.35, wall: 0.15 },
    'amberHalls|hotel': { door: 0.75, wall: 0.25 },
    'canyon|desert': { wide: 0.55, open: 0.25, wall: 0.2 },
    'canyon|field': { wide: 0.5, open: 0.2, wall: 0.3 },
    'cave|forest': { wide: 0.75, wall: 0.25 },
    'forest|winter': { open: 0.88, wide: 0.12 },
    'field|winter': { open: 0.8, wide: 0.2 },
    'desert|winter': { open: 0.7, wide: 0.3 },
    'canyon|winter': { wide: 0.5, open: 0.2, wall: 0.3 },
    'cave|winter': { wide: 0.72, door: 0.08, wall: 0.2 },
    'cemetery|winter': { open: 0.6, wide: 0.25, wall: 0.15 },
    'canyon|forest': { wide: 0.45, open: 0.15, wall: 0.4 },
    'canyon|cave': { wide: 0.55, door: 0.25, wall: 0.2 },
    'cave|nightPools': { wide: 0.45, door: 0.35, wall: 0.2 },
    // What stands in the convent on the cliff has ways of its own (`precincts.convent`).
    'cliffTerraces|palace': { door: 0.5, wide: 0.3, wall: 0.2 },
    'cemetery|cliffTerraces': { open: 0.6, wide: 0.3, wall: 0.1 },
    'backyards|cliffTerraces': { open: 0.4, wide: 0.45, wall: 0.15 },
    // The town shuts out whatever it stands beside: it is gone into by an arch, or by a door in the back of something.
    'alley|oldTown': { wide: 0.5, door: 0.35, wall: 0.15 },
    'oldTown|street': { wide: 0.5, door: 0.3, wall: 0.2 },
    'cemetery|oldTown': { wide: 0.6, door: 0.25, wall: 0.15 },
    'cathedral|oldTown': { door: 0.75, wall: 0.25 },
    'catacombs|oldTown': { door: 0.75, wall: 0.25 },
    'metro|oldTown': { door: 0.75, wall: 0.25 },
    'oldTown|palace': { door: 0.75, wall: 0.25 },
    'hotel|oldTown': { door: 0.75, wall: 0.25 },
    'cliffTerraces|oldTown': { wide: 0.7, door: 0.15, wall: 0.15 },
    'cathedral|cemetery': { door: 0.7, wide: 0.1, wall: 0.2 },
    'catacombs|cathedral': { door: 0.75, wall: 0.25 },
    'catacombs|cemetery': { door: 0.6, wall: 0.4 },
    'catacombs|cave': { door: 0.5, wide: 0.3, wall: 0.2 },
    'catacombs|hell': { door: 0.5, wide: 0.3, wall: 0.2 },
    'cave|hell': { wide: 0.55, open: 0.15, door: 0.15, wall: 0.15 },
    'cathedral|celestial': { wide: 0.5, door: 0.35, wall: 0.15 },
    'cathedral|palace': { door: 0.6, wide: 0.2, wall: 0.2 },
    'celestial|palace': { wide: 0.4, door: 0.4, wall: 0.2 },
    'meadow|skyway': { open: 0.9, wide: 0.1 },
    'celestial|meadow': { door: 0.65, wall: 0.35 },
    'celestial|skyway': { door: 0.7, wall: 0.3 },
    'fallenSky|skyway': { open: 0.5, wall: 0.5 },
    'fallenSky|hell': { door: 0.6, wall: 0.4 },
    'cathedral|meadow': { door: 0.6, wall: 0.4 },
    'arcade|club': { door: 0.6, wide: 0.25, wall: 0.15 },
    'alley|club': { door: 0.75, wall: 0.25 },
    'office|school': { door: 0.75, wide: 0.1, wall: 0.15 },
    'field|school': { door: 0.7, wall: 0.3 },
    'gallery|palace': { wide: 0.5, door: 0.35, wall: 0.15 },
    'amberHalls|gallery': { wide: 0.5, door: 0.3, wall: 0.2 },
    'brutalist|gallery': { wide: 0.5, door: 0.3, wall: 0.2 },
    'gallery|school': { door: 0.75, wall: 0.25 },
    // The works stand open to their yards: great doorways, no doors left in most of them.
    'gasworks|works': { wide: 0.68, door: 0.14, wall: 0.18 },
    'megastructure|works': { wide: 0.5, open: 0.25, door: 0.2, wall: 0.05 },
    'brutalist|works': { wide: 0.45, door: 0.4, wall: 0.15 },
    'service|works': { door: 0.6, wide: 0.3, wall: 0.1 },
    'hell|works': { wide: 0.6, door: 0.2, wall: 0.2 },
    'parking|works': { wide: 0.5, door: 0.35, wall: 0.15 },
    'club|works': { door: 0.75, wall: 0.25 },
    'sewer|works': { door: 0.7, wall: 0.3 },
    'gasworks|megablock': { wide: 0.5, open: 0.2, wall: 0.3 },
    'desert|gasworks': { open: 0.75, wide: 0.25 },
    'field|gasworks': { open: 0.65, wide: 0.3, wall: 0.05 },
    'gasworks|winter': { open: 0.65, wide: 0.3, wall: 0.05 },
    // Mud runs on into whatever lies beside it.
    'forest|swamp': { open: 0.96, wide: 0.04 },
    'swamp|winter': { open: 0.96, wide: 0.04 },
    'field|swamp': { open: 0.94, wide: 0.06 },
    'downs|swamp': { open: 0.94, wide: 0.06 },
    'cornfield|swamp': { open: 0.92, wide: 0.08 },
    'backyards|swamp': { open: 0.6, wide: 0.3, wall: 0.1 },
    'desert|swamp': { open: 0.92, wide: 0.08 },
    'cemetery|swamp': { open: 0.9, wide: 0.1 },
    'ghostPark|swamp': { open: 0.92, wide: 0.08 },
    'fair|swamp': { open: 0.9, wide: 0.1 },
    'gasworks|swamp': { open: 0.88, wide: 0.12 },
    'canyon|swamp': { wide: 0.5, open: 0.2, wall: 0.3 },
    'cave|swamp': { wide: 0.78, wall: 0.22 },
    'hell|swamp': { wide: 0.7, wall: 0.3 },
    'sewer|swamp': { wide: 0.55, door: 0.2, wall: 0.25 },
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
    /** The chunk beyond its door, where the rest of the home stands. */
    house: { x: 0, z: -1 } satisfies ChunkCoordinates,
    /** The house's front door, in the west wall of its entrance hall. */
    frontDoor: { side: 'w' satisfies Side, span: [8.4, 9.4] satisfies [number, number] },
    /** Where someone home through the exit finds themselves, in the world: just inside the front door, their back to it. */
    comesIn: { position: [1.45, -7.4] satisfies [number, number], yaw: -Math.PI / 2 },
    /** Its one window, where the birds are heard in the real bedroom: along the wall, and sill to head. */
    window: {
        side: 'w' satisfies Side,
        span: [1.4, 2.9] satisfies [number, number],
        heights: [0.95, 2.1] satisfies [number, number],
    },
} as const;

/** The doors of the player's home a dream may set off from, by the chunk each one opens out of. */
export const homeDoors = {
    bedroom: { chunk: bedroomConfig.chunk, door: bedroomConfig.door },
    house: { chunk: bedroomConfig.house, door: bedroomConfig.frontDoor },
} as const;

export type HomeDoor = keyof typeof homeDoors;

/** Hand-authored chunks, by `"x,z"`. They win over the procedural rules. */
export const fixedChunks: Record<string, ChunkRecord> = {
    '0,0': { zone: 'bedroom', archetype: 'bedroom', variant: 0 },
};
