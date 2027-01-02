import type { Mood } from '../types/moods';
import type { MusicMood } from '../types/music';
import type { ZoneId } from '../types/world';

/**
 * When and how the music plays. The world is mostly left to its own ambience. Only at a moment that asks
 * for it (`musicMoments`) does a piece come in, play a stretch of one recording, and fade into silence
 * again; a long rest follows before any moment can bring another. Times are in seconds.
 */
export const musicConfig = {
    /** Overall level of the music against the ambience. */
    volume: 0.55,
    /** Each passage is brought towards this level in dBFS, by `levelling` of the difference (1 = fully). */
    targetLoudness: -20,
    levelling: 0.6,
    /** Silence at the start of a session before any moment can bring a piece. */
    firstPiece: 90,
    /** How long a piece plays before it fades, unless its passage ends first or carries on into the next. */
    piece: [90, 180] as [number, number],
    /**
     * Silence after a piece before any moment brings another, unless the moment has a shorter `rest` of its
     * own (`musicMoments`). Strange wings shorten it by up to `strangeRest`.
     */
    rest: [200, 420] as [number, number],
    strangeRest: 0.4,
    fadeIn: 10,
    fadeOut: 12,
    /**
     * How near the best suited passage another must come, in score, to have a chance of playing in its place.
     * Wide enough to take in recordings of a kindred mood, and narrower than what a clash costs
     * (`hintWeights`). Of those near enough, the better suited are likelier.
     */
    choiceSpread: 0.3,
    /** The fewest recordings a place turns between: the next best suited join until there are as many, never a clash. */
    fewestSuited: 6,
    /** How many of the passages heard last are remembered, from one session to the next. */
    remembered: 60,
    /** Seconds in a new place before it counts as reached, so passing through a doorway changes nothing. */
    settle: 18,
    /** How far the playback slows (and its pitch sinks) in the strangest wings, like a tape running slow. */
    strangeSlowdown: 0.06,
    /** Minutes over which a session's music opens out from quiet towards the full range of intensity. */
    openingMinutes: 10,
    /** Intensity taken off every place's mood at the start of a session, fading over `openingMinutes`. */
    openingCalm: 0.2,
    /**
     * How the music gives way to the recorded sounds close by (`design/samples.ts`): a whisper, a set left
     * playing, statues murmuring. It sinks towards `floor` of its level as far as they are present, over about
     * `seconds`. While their presence is above `threshold`, no moment brings a piece. A piece that has given
     * way for `patience` seconds fades out.
     */
    giveWay: { floor: 0.1, seconds: 1, threshold: 0.3, patience: 12 },
} as const;

/**
 * The music under the title card, from the page's opening until the player first steps into the world: the
 * first, stillest passage of `track` (an id in `design/musicLibrary.ts`), coming round again and again. It
 * fades in over `fadeIn` seconds, dips over `seam` seconds where the passage comes round, and fades out over
 * `fadeOut` as the player enters, just before the knock at the front door. `volume` is from 0 to 1.
 */
export const titleMusic = { track: 'equilibrium-1-1-9-696', volume: 0.5, fadeIn: 6, seam: 8, fadeOut: 2 } as const;

/**
 * What is heard on walking through the exit: a low, sour stretch of `track` (an id in `design/musicLibrary.ts`),
 * from `from` seconds into it, breaking in over `fadeIn` seconds, held for `hold` and dying away over `fadeOut`,
 * in the dark of the house. It is part of the ending, so it plays with the music switched off too. `volume` is from 0 to 1, and `reverb` how much of it rings in the hall left behind.
 */
export const homecomingMusic = {
    track: 'the-void-52-510',
    from: 346,
    volume: 0.8,
    fadeIn: 0.35,
    hold: 7,
    fadeOut: 9,
    reverb: 0.5,
} as const;

/**
 * The moments that may bring a piece, each at its `chance` times the place's mood's `music` trait, and only
 * once the rest after the last piece is over, or `rest` seconds of it where a moment gives its own:
 *
 * - `resting`: sitting, lying back, leaning on a rail, or standing still (slower than `stillSpeed` metres a
 *   second), for `after` seconds;
 * - `newZone`: reaching a zone not reached before this session;
 * - `moodShift`: a zone turning to a mood whose music lies at least `least` away (`moodDistance`);
 * - `lingering`: wandering one zone for `after` seconds with no music.
 */
export const musicMoments = {
    resting: { chance: 0.85, after: 10, stillSpeed: 0.1 },
    newZone: { chance: 0.9, rest: 90 },
    moodShift: { chance: 0.7, least: 0.1 },
    lingering: { chance: 0.75, after: 240 },
} as const;

export type MusicMoment = keyof typeof musicMoments;

/**
 * What music suits each zone. See `MusicMood` for the axes; 0.5 is the middle of the library. A place's mood
 * shifts it (see `design/moods.ts`).
 */
export const zoneMusic: Record<ZoneId, MusicMood> = {
    spa: { brightness: 0.5, depth: 0.55, motion: 0.3, intensity: 0.45, texture: 0.3 },
    service: { brightness: 0.3, depth: 0.7, motion: 0.65, intensity: 0.4, texture: 0.2 },
    nightPools: { brightness: 0.15, depth: 0.9, motion: 0.2, intensity: 0.7, texture: 0.6 },
    sauna: { brightness: 0.3, depth: 0.85, motion: 0.3, intensity: 0.8, texture: 0.4 },
    poolrooms: { brightness: 0.9, depth: 0.1, motion: 0.5, intensity: 0.25, texture: 0.4 },
    office: { brightness: 0.6, depth: 0.4, motion: 0.75, intensity: 0.3, texture: 0.1 },
    hotel: { brightness: 0.7, depth: 0.35, motion: 0.4, intensity: 0.5, texture: 0.4 },
    palace: { brightness: 0.85, depth: 0.2, motion: 0.6, intensity: 0.6, texture: 0.85 },
    cathedral: { brightness: 0.35, depth: 0.9, motion: 0.15, intensity: 0.7, texture: 0.5 },
    celestial: { brightness: 1, depth: 0.6, motion: 0.25, intensity: 0.55, texture: 0.35 },
    meadow: { brightness: 1, depth: 0.45, motion: 0.35, intensity: 0.5, texture: 0.4 },
    skyway: { brightness: 1, depth: 0.7, motion: 0.2, intensity: 0.5, texture: 0.3 },
    fallenSky: { brightness: 0.05, depth: 0.95, motion: 0.3, intensity: 0.95, texture: 0.7 },
    brutalist: { brightness: 0.1, depth: 0.9, motion: 0.3, intensity: 0.85, texture: 0.65 },
    parking: { brightness: 0.25, depth: 0.8, motion: 0.8, intensity: 0.4, texture: 0.15 },
    arcade: { brightness: 0.4, depth: 0.65, motion: 0.65, intensity: 0.7, texture: 0.9 },
    club: { brightness: 0.3, depth: 0.7, motion: 0.95, intensity: 0.85, texture: 0.7 },
    school: { brightness: 0.65, depth: 0.35, motion: 0.5, intensity: 0.35, texture: 0.3 },
    gallery: { brightness: 0.7, depth: 0.6, motion: 0.2, intensity: 0.4, texture: 0.25 },
    street: { brightness: 0.35, depth: 0.65, motion: 0.5, intensity: 0.6, texture: 0.7 },
    alley: { brightness: 0.2, depth: 0.8, motion: 0.45, intensity: 0.5, texture: 0.7 },
    oldTown: { brightness: 0.45, depth: 0.6, motion: 0.2, intensity: 0.4, texture: 0.6 },
    flats: { brightness: 0.25, depth: 0.6, motion: 0.25, intensity: 0.35, texture: 0.6 },
    houses: { brightness: 0.4, depth: 0.45, motion: 0.15, intensity: 0.25, texture: 0.6 },
    megablock: { brightness: 0.3, depth: 0.75, motion: 0.55, intensity: 0.7, texture: 0.8 },
    sewer: { brightness: 0.1, depth: 0.9, motion: 0.45, intensity: 0.6, texture: 0.5 },
    metro: { brightness: 0.15, depth: 0.85, motion: 0.5, intensity: 0.5, texture: 0.45 },
    amberHalls: { brightness: 0.55, depth: 0.85, motion: 0.15, intensity: 0.75, texture: 0.6 },
    field: { brightness: 0.75, depth: 0.35, motion: 0.3, intensity: 0.4, texture: 0.5 },
    downs: { brightness: 0.95, depth: 0.25, motion: 0.45, intensity: 0.35, texture: 0.3 },
    cornfield: { brightness: 0.55, depth: 0.55, motion: 0.3, intensity: 0.5, texture: 0.65 },
    courtyard: { brightness: 0.55, depth: 0.5, motion: 0.2, intensity: 0.2, texture: 0.4 },
    cliffTerraces: { brightness: 0.8, depth: 0.45, motion: 0.2, intensity: 0.3, texture: 0.4 },
    backyards: { brightness: 0.45, depth: 0.5, motion: 0.2, intensity: 0.3, texture: 0.55 },
    desert: { brightness: 0.8, depth: 0.3, motion: 0.15, intensity: 0.4, texture: 0.4 },
    forest: { brightness: 0.2, depth: 0.75, motion: 0.25, intensity: 0.55, texture: 0.75 },
    sea: { brightness: 0.35, depth: 0.85, motion: 0.15, intensity: 0.4, texture: 0.6 },
    winter: { brightness: 0.4, depth: 0.7, motion: 0.12, intensity: 0.45, texture: 0.7 },
    swamp: { brightness: 0.12, depth: 0.9, motion: 0.1, intensity: 0.45, texture: 0.75 },
    works: { brightness: 0.05, depth: 1, motion: 0.7, intensity: 1, texture: 0.75 },
    gasworks: { brightness: 0.1, depth: 0.95, motion: 0.4, intensity: 0.85, texture: 0.85 },
    cemetery: { brightness: 0.2, depth: 0.8, motion: 0.15, intensity: 0.5, texture: 0.6 },
    canyon: { brightness: 0.85, depth: 0.45, motion: 0.2, intensity: 0.45, texture: 0.55 },
    cave: { brightness: 0.05, depth: 0.95, motion: 0.15, intensity: 0.65, texture: 0.45 },
    catacombs: { brightness: 0.05, depth: 0.95, motion: 0.1, intensity: 0.7, texture: 0.55 },
    hell: { brightness: 0, depth: 1, motion: 0.4, intensity: 1, texture: 0.9 },
    megastructure: { brightness: 0.05, depth: 1, motion: 0.35, intensity: 0.9, texture: 0.55 },
    airport: { brightness: 0.4, depth: 0.7, motion: 0.2, intensity: 0.2, texture: 0.25 },
    mall: { brightness: 0.5, depth: 0.6, motion: 0.25, intensity: 0.2, texture: 0.35 },
    viaduct: { brightness: 0.2, depth: 0.9, motion: 0.3, intensity: 0.35, texture: 0.5 },
    mainframe: { brightness: 0.2, depth: 0.8, motion: 0.75, intensity: 0.6, texture: 0.3 },
    furnitureStore: { brightness: 0.75, depth: 0.3, motion: 0.6, intensity: 0.2, texture: 0.15 },
    fair: { brightness: 0.45, depth: 0.55, motion: 0.4, intensity: 0.55, texture: 0.8 },
    ghostPark: { brightness: 0.6, depth: 0.45, motion: 0.25, intensity: 0.3, texture: 0.6 },
    nightFair: { brightness: 0.35, depth: 0.6, motion: 0.6, intensity: 0.6, texture: 0.75 },
    fairHall: { brightness: 0.25, depth: 0.75, motion: 0.55, intensity: 0.7, texture: 0.7 },
    japaneseGarden: { brightness: 0.7, depth: 0.5, motion: 0.2, intensity: 0.2, texture: 0.35 },
    winterGarden: { brightness: 0.55, depth: 0.55, motion: 0.3, intensity: 0.3, texture: 0.5 },
    bedroom: { brightness: 0.55, depth: 0.4, motion: 0.15, intensity: 0.15, texture: 0.3 },
    realBedroom: { brightness: 0.85, depth: 0.25, motion: 0.15, intensity: 0.1, texture: 0.2 },
    house: { brightness: 0.85, depth: 0.25, motion: 0.2, intensity: 0.1, texture: 0.2 },
};

/**
 * What the recordings are, on top of what they sound like: zones a recording belongs in, and the moods it
 * carries (see `types/moods.ts`). Recordings that are `dreamy` belong where the world frays, too. Keyed by
 * recording (the file name, lower-case and dashed). Hints for recordings with nothing still enough to keep
 * are unused until the import keeps some.
 */
export const trackHints: Record<string, { zones?: readonly ZoneId[]; moods?: readonly Mood[] }> = {
    'a-new-day-drone': {
        zones: ['nightPools', 'cave', 'sauna', 'cathedral', 'megastructure', 'sea', 'winter', 'swamp'],
        moods: ['solitary', 'dreamy', 'eerie'],
    },
    'a-new-day-undertow': {
        zones: [
            'oldTown',
            'sea',
            'nightPools',
            'street',
            'flats',
            'houses',
            'parking',
            'service',
            'cemetery',
            'forest',
            'winter',
            'swamp',
        ],
        moods: ['melancholy', 'lonely', 'eerie'],
    },
    'a-new-day-falling': {
        zones: [
            'oldTown',
            'catacombs',
            'sewer',
            'metro',
            'viaduct',
            'alley',
            'forest',
            'brutalist',
            'fairHall',
            'hell',
            'fallenSky',
            'works',
            'swamp',
        ],
        moods: ['menacing', 'creepy', 'eerie'],
    },
    'a-new-day-turning': {
        zones: [
            'megastructure',
            'megablock',
            'brutalist',
            'cathedral',
            'canyon',
            'cemetery',
            'club',
            'gasworks',
            'mainframe',
        ],
        moods: ['solitary', 'eerie', 'menacing'],
    },
    alienscape: {
        zones: [
            'megastructure',
            'brutalist',
            'parking',
            'viaduct',
            'cave',
            'catacombs',
            'hell',
            'fallenSky',
            'club',
            'works',
            'gasworks',
            'mainframe',
        ],
        moods: ['dreamy', 'eerie', 'menacing'],
    },
    'equilibrium-1-1': {
        zones: [
            'spa',
            'hotel',
            'airport',
            'mall',
            'field',
            'downs',
            'celestial',
            'meadow',
            'skyway',
            'bedroom',
            'realBedroom',
            'house',
        ],
        moods: ['serene', 'hopeful'],
    },
    reflect: {
        zones: [
            'sea',
            'poolrooms',
            'spa',
            'palace',
            'nightPools',
            'sauna',
            'celestial',
            'skyway',
            'bedroom',
            'gallery',
        ],
        moods: ['dreamy', 'serene', 'melancholy'],
    },
    solar1: {
        zones: ['desert', 'field', 'downs', 'palace', 'celestial', 'meadow', 'house', 'courtyard'],
        moods: ['hopeful', 'solitary'],
    },
    'artemis-iii': {
        zones: [
            'sea',
            'nightPools',
            'street',
            'field',
            'backyards',
            'houses',
            'cornfield',
            'cemetery',
            'arcade',
            'megablock',
            'winter',
        ],
        moods: ['solitary', 'lonely'],
    },
    'ascent-climb': {
        zones: ['skyway', 'canyon', 'winter', 'field', 'desert', 'downs', 'cathedral'],
        moods: ['serene', 'dreamy', 'solitary', 'hopeful'],
    },
    'ascent-plateau': {
        zones: ['skyway', 'celestial', 'canyon', 'amberHalls', 'desert', 'sauna', 'winter'],
        moods: ['serene', 'dreamy', 'solitary'],
    },
    'ascent-descent': {
        zones: ['winter', 'sea', 'field', 'backyards', 'houses', 'ghostPark', 'house', 'gallery', 'swamp', 'courtyard'],
        moods: ['solitary', 'melancholy', 'lonely', 'serene'],
    },
    atbassphere1: {
        zones: ['parking', 'viaduct', 'airport', 'mall', 'service', 'office', 'furnitureStore'],
        moods: ['lonely', 'curious'],
    },
    atbassphere2: {
        zones: [
            'parking',
            'service',
            'brutalist',
            'megastructure',
            'club',
            'hell',
            'fallenSky',
            'works',
            'gasworks',
            'mainframe',
        ],
        moods: ['menacing', 'eerie'],
    },
    atbassphere3: {
        zones: ['parking', 'viaduct', 'airport', 'service', 'office', 'club', 'alley', 'flats', 'school', 'mainframe'],
        moods: ['lonely', 'eerie'],
    },
    atbassphere4: {
        zones: [
            'parking',
            'service',
            'brutalist',
            'megastructure',
            'sewer',
            'metro',
            'viaduct',
            'alley',
            'catacombs',
            'hell',
            'works',
        ],
        moods: ['creepy', 'menacing'],
    },
    atbassphere5: {
        zones: ['parking', 'viaduct', 'airport', 'service', 'office', 'school'],
        moods: ['lonely', 'solitary'],
    },
    cathedral: {
        zones: [
            'palace',
            'amberHalls',
            'hotel',
            'poolrooms',
            'cathedral',
            'celestial',
            'skyway',
            'gallery',
            'courtyard',
        ],
        moods: ['serene', 'hopeful', 'dreamy'],
    },
    'cathedral-ii': {
        zones: [
            'oldTown',
            'sea',
            'palace',
            'amberHalls',
            'canyon',
            'poolrooms',
            'cathedral',
            'cemetery',
            'winter',
            'courtyard',
        ],
        moods: ['dreamy', 'melancholy', 'solitary'],
    },
    'cave-of-poetry': {
        zones: ['oldTown', 'sauna', 'service', 'spa', 'cave', 'gallery'],
        moods: ['serene', 'curious'],
    },
    'elsewhere-part-i': {
        zones: [
            'oldTown',
            'poolrooms',
            'furnitureStore',
            'office',
            'field',
            'downs',
            'backyards',
            'houses',
            'arcade',
            'realBedroom',
            'school',
        ],
        moods: ['dreamy', 'curious', 'lonely'],
    },
    'my-road-leads-into-the-desert': {
        zones: ['desert', 'canyon', 'field', 'cornfield'],
        moods: ['solitary', 'hopeful', 'melancholy'],
    },
    h: { zones: ['poolrooms', 'spa'], moods: ['dreamy', 'serene'] },
    'red-sun': { zones: ['desert', 'field', 'cornfield', 'canyon'], moods: ['solitary', 'melancholy'] },
    'terra-synthwave': {
        zones: ['arcade', 'street', 'alley', 'fair', 'nightFair', 'fairHall', 'megablock', 'mainframe'],
        moods: ['curious', 'lonely', 'melancholy'],
    },
    'she-saw-crest': {
        zones: ['celestial', 'skyway', 'cathedral', 'palace', 'canyon', 'amberHalls', 'megastructure'],
        moods: ['hopeful', 'curious', 'solitary'],
    },
    'she-saw-swell': {
        zones: ['sea', 'amberHalls', 'cathedral', 'skyway', 'nightPools', 'megablock', 'megastructure', 'winter'],
        moods: ['dreamy', 'solitary', 'melancholy'],
    },
    'she-saw-ebb': {
        zones: ['sea', 'street', 'flats', 'megablock', 'cemetery', 'ghostPark', 'hotel', 'winter', 'gasworks'],
        moods: ['melancholy', 'lonely'],
    },
    'she-saw-afterglow': {
        zones: ['poolrooms', 'gallery', 'school', 'furnitureStore', 'desert', 'ghostPark'],
        moods: ['solitary', 'lonely', 'dreamy'],
    },
    'she-saw-deep': {
        zones: [
            'sea',
            'cave',
            'catacombs',
            'nightPools',
            'sewer',
            'metro',
            'viaduct',
            'brutalist',
            'megastructure',
            'forest',
            'fallenSky',
            'hell',
            'works',
            'gasworks',
        ],
        moods: ['eerie', 'menacing', 'creepy'],
    },
    'staring-at-the-world-haze': {
        zones: ['spa', 'sauna', 'bedroom', 'nightPools', 'gallery', 'winterGarden', 'meadow', 'japaneseGarden'],
        moods: ['serene', 'dreamy'],
    },
    'staring-at-the-world-rocking': {
        zones: ['celestial', 'skyway', 'meadow', 'downs', 'amberHalls', 'spa', 'canyon', 'japaneseGarden'],
        moods: ['serene', 'dreamy', 'curious'],
    },
    'staring-at-the-world-thinning': {
        zones: [
            'oldTown',
            'sea',
            'poolrooms',
            'winter',
            'winterGarden',
            'cathedral',
            'gallery',
            'hotel',
            'japaneseGarden',
        ],
        moods: ['serene', 'solitary', 'dreamy'],
    },
    'the-breeze-above-the-horizon': {
        zones: [
            'sea',
            'cliffTerraces',
            'field',
            'cornfield',
            'backyards',
            'desert',
            'canyon',
            'winter',
            'japaneseGarden',
        ],
        moods: ['hopeful', 'serene', 'solitary'],
    },
    'the-end-of-summer': {
        zones: [
            'oldTown',
            'sea',
            'field',
            'downs',
            'backyards',
            'houses',
            'desert',
            'hotel',
            'fair',
            'ghostPark',
            'winterGarden',
            'house',
            'cemetery',
            'school',
        ],
        moods: ['melancholy', 'hopeful'],
    },
    'the-void': {
        zones: [
            'oldTown',
            'sea',
            'brutalist',
            'nightPools',
            'megastructure',
            'cave',
            'forest',
            'amberHalls',
            'cathedral',
            'catacombs',
            'winter',
            'mainframe',
        ],
        moods: ['eerie', 'dreamy', 'menacing'],
    },
    'third-encounter': {
        zones: ['brutalist', 'palace', 'nightPools', 'megastructure', 'amberHalls', 'nightFair', 'mainframe'],
        moods: ['curious', 'eerie', 'dreamy'],
    },
    us: {
        zones: ['oldTown', 'airport', 'mall', 'hotel', 'palace', 'poolrooms', 'winterGarden'],
        moods: ['melancholy', 'lonely'],
    },
};

/**
 * Moods near enough to each other that a recording of one sits well in a place of the other, both ways
 * round. A recording that carries neither the place's mood nor one of these clashes with it.
 */
export const kindredMoods = {
    serene: ['dreamy', 'hopeful', 'solitary'],
    dreamy: ['serene', 'curious', 'melancholy', 'eerie'],
    curious: ['dreamy', 'hopeful', 'solitary', 'eerie'],
    hopeful: ['serene', 'curious', 'solitary'],
    solitary: ['serene', 'curious', 'hopeful', 'lonely', 'melancholy'],
    lonely: ['solitary', 'melancholy', 'eerie'],
    melancholy: ['lonely', 'solitary', 'dreamy'],
    eerie: ['creepy', 'menacing', 'dreamy', 'curious', 'lonely'],
    creepy: ['eerie', 'menacing'],
    menacing: ['creepy', 'eerie'],
} satisfies Record<Mood, readonly Mood[]> as Record<Mood, readonly Mood[]>;

/**
 * How much a hint is worth in a passage's score, against a mood distance that runs from 0 to about 1: a
 * recording of the place's zone, and a dreamy one where the world frays fully. A recording carrying the
 * place's mood gains `mood`, one carrying only a kindred mood gains `kindred`, and one that clashes loses
 * `clash`, so the music keeps to the mood of the place before anything else.
 */
export const hintWeights = { zone: 0.16, mood: 0.3, kindred: 0.1, clash: 0.35, dream: 0.18 } as const;
