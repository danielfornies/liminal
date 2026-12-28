import type { Atmosphere, ZoneDefinition, ZoneForm } from '../../types/zones';

const enclosedSky = (color: string) => ({ zenithColor: color, stars: 0, clouds: 0 });

/** The hotel's own air: brass lamps in a burgundy dusk. */
const hotelAtmosphere = {
    fog: { color: '#3b2a1c', densityPerMeter: 0.035 },
    sky: enclosedSky('#2a1a10'),
    hemisphere: { skyColor: '#ffd9a8', groundColor: '#4a2a18', intensity: 0.4 },
    sun: { intensity: 0, color: '#fff1dc' },
    environment: { intensity: 0.1 },
    exposure: 1.15,
    darkness: 0.8,
    reflection: { intensity: 0 },
    grade: {
        tint: [1.06, 0.98, 0.88],
        shade: [1, 0.84, 0.76],
        saturation: 0.95,
        contrast: 1.05,
        vignette: 0.65,
    },
    particles: { dust: 0.1 },
} as const satisfies Atmosphere;

const hotelForm = {
    cornerRadius: 0.5,
    ceilingCove: 0.3,
    arches: true,
    order: 'panelled',
    edgeRadius: 0.02,
    propEdgeRadius: 0.015,
} as const satisfies ZoneForm;

/** At its best the hotel stands between pilasters under gilded capitals, as the palace does. */
const luxuryForm = { ...hotelForm, order: 'classical', edgeRadius: 0.03 } as const satisfies ZoneForm;

/** At its worst it is square rooms under a hung ceiling, with nothing run round them. */
const motelForm = { edgeRadius: 0.008, propEdgeRadius: 0.01 } as const satisfies ZoneForm;

type Grade = Atmosphere['grade'];

/** The hotel's air changed by `change`, under a light of its own. */
const hotelAir = (change: Partial<Atmosphere>, grade: Partial<Grade>): Atmosphere => ({
    ...hotelAtmosphere,
    ...change,
    grade: { ...hotelAtmosphere.grade, ...grade },
});

/** Clear and bright, its floors polished to a mirror. */
const luxuryAir = {
    fog: { color: '#4a3a28', densityPerMeter: 0.009 },
    hemisphere: { skyColor: '#ffeacb', groundColor: '#5e4a34', intensity: 0.34 },
    environment: { intensity: 0.22 },
    exposure: 0.84,
    darkness: 0.6,
    reflection: { intensity: 0.7 },
    particles: { dust: 0.04 },
} as const satisfies Partial<Atmosphere>;

/** Thick with what has been smoked in it, and lit no better than it has to be. */
const motelAir = {
    fog: { color: '#26241a', densityPerMeter: 0.034 },
    hemisphere: { skyColor: '#c9cba0', groundColor: '#26241a', intensity: 0.28 },
    environment: { intensity: 0.06 },
    darkness: 0.95,
    particles: { dust: 0.35 },
} as const satisfies Partial<Atmosphere>;

/** Nothing but what the lamps give. */
const lowLight = {
    fog: { color: '#161310', densityPerMeter: 0.04 },
    hemisphere: { skyColor: '#b9ad98', groundColor: '#1c1712', intensity: 0.2 },
} as const satisfies Partial<Atmosphere>;

const goldGrade: Partial<Grade> = {
    tint: [1.04, 1, 0.93],
    shade: [0.98, 0.9, 0.8],
    saturation: 1.08,
    contrast: 1.12,
    vignette: 0.45,
};
const coolGrade: Partial<Grade> = { tint: [0.99, 1, 1.02], shade: [0.88, 0.9, 0.98], contrast: 1.12, vignette: 0.48 };
const tobaccoGrade: Partial<Grade> = { tint: [1.06, 0.98, 0.82], shade: [0.98, 0.84, 0.62], saturation: 0.9 };
const sourGrade: Partial<Grade> = {
    tint: [1.02, 1, 0.8],
    shade: [0.84, 0.88, 0.66],
    saturation: 0.75,
    contrast: 1.12,
    vignette: 0.8,
};
const drownedGrade: Partial<Grade> = {
    tint: [0.92, 1.02, 0.9],
    shade: [0.68, 0.86, 0.78],
    saturation: 0.7,
    contrast: 1.12,
    vignette: 0.8,
};
const rawGrade: Partial<Grade> = {
    tint: [1.06, 0.96, 0.86],
    shade: [0.98, 0.7, 0.64],
    saturation: 0.82,
    contrast: 1.18,
    vignette: 0.85,
};
const ashGrade: Partial<Grade> = {
    tint: [1, 0.98, 0.95],
    shade: [0.78, 0.8, 0.86],
    saturation: 0.5,
    contrast: 1.2,
    vignette: 0.85,
};

/**
 * Grand interiors: an empty luxury hotel, a gilded palace, raw concrete halls, and the amber halls of
 * someone who builds on the scale of a god: smooth stone, still water and light the colour of honey.
 * Each sinks into a colour of its own, and so does each wing done out in another finish: the hotel into
 * burgundy, its tartan wings bottle green, its blue silk midnight, its fans sea green, one storey red all over and one black,
 * white and silver, its best ivory and gilt or emerald, and its worst whatever the damp has made of them; the palace into gilt, rose or plum;
 * the concrete into slate, warm sand or a cold green-grey; the amber halls into amber, pale gold or umber.
 */
export const grandZones = {
    hotel: {
        label: 'Grand Hotel',
        mapColor: '#8a3b3b',
        enclosure: 'indoor',
        ceilingHeight: 3.1,
        wainscotHeight: 1,
        form: hotelForm,
        materials: {
            floor: 'hotelCarpet',
            ceiling: 'hotelCeiling',
            wallLower: 'hotelMahogany',
            wallUpper: 'hotelBurgundySilk',
        },
        // Which of these a wing is done out in goes by its stars (`design/hotelStars.ts`), which names them by their place here.
        finishes: [
            {
                floor: 'grandTartan',
                ceiling: 'hotelCeiling',
                wallLower: 'hotelHoneyOak',
                wallUpper: 'grandStripe',
                grade: { tint: [1.02, 1, 0.92], shade: [0.86, 0.96, 0.8] },
            },
            {
                floor: 'grandParquet',
                ceiling: 'hotelCeiling',
                wallLower: 'hotelWalnut',
                wallUpper: 'hotelMidnightSilk',
                grade: { tint: [1, 0.99, 1.02], shade: [0.82, 0.88, 1.04] },
            },
            {
                floor: 'hotelFans',
                ceiling: 'hotelCeiling',
                wallLower: 'hotelBlackwood',
                wallUpper: 'hotelSeaStripe',
                grade: { tint: [0.96, 1.02, 0.97], shade: [0.72, 0.98, 0.98] },
            },
            {
                floor: 'hotelRedPile',
                ceiling: 'hotelRedCeiling',
                wallLower: 'hotelRedLacquer',
                wallUpper: 'hotelRedDamask',
                grade: { tint: [1.1, 0.94, 0.88], shade: [1.16, 0.72, 0.7] },
            },
            {
                floor: 'grandBlackMarbleFloor',
                ceiling: 'hotelCeiling',
                wallLower: 'hotelBlackwood',
                wallUpper: 'hotelSilverDamask',
                place: { form: luxuryForm, footsteps: 'tile', atmosphere: hotelAir(luxuryAir, coolGrade) },
            },
            // One star: a motel nobody has painted since the motorway moved.
            {
                floor: 'hotelMudPile',
                ceiling: 'hotelStainedTile',
                wallLower: 'hotelDarkPly',
                wallUpper: 'hotelYellowedPaper',
                place: { form: motelForm, atmosphere: hotelAir(motelAir, sourGrade) },
            },
            {
                floor: 'hotelGreenPile',
                ceiling: 'hotelStainedTile',
                wallLower: 'hotelDadoGloss',
                wallUpper: 'hotelAshenPaper',
                place: { form: motelForm, atmosphere: hotelAir(motelAir, drownedGrade) },
            },
            // Two stars: clean enough, and last done up in 1974.
            {
                floor: 'hotelRustPile',
                ceiling: 'ceilingTile',
                wallLower: 'hotelBrownPly',
                wallUpper: 'hotelLozenges',
                place: { form: motelForm, atmosphere: hotelAir({}, tobaccoGrade) },
            },
            // Five stars: ivory and gilt over marble, and emerald silk over walnut.
            {
                floor: 'hotelCreamMarble',
                ceiling: 'hotelCeiling',
                wallLower: 'hotelIvoryDado',
                wallUpper: 'hotelIvory',
                place: { form: luxuryForm, footsteps: 'tile', atmosphere: hotelAir(luxuryAir, goldGrade) },
            },
            {
                floor: 'hotelEmeraldPile',
                ceiling: 'hotelCeiling',
                wallLower: 'hotelWalnut',
                wallUpper: 'hotelEmeraldSilk',
                place: { form: luxuryForm, atmosphere: hotelAir(luxuryAir, goldGrade) },
            },
            // One star, and worse: flock that has come away from the wall like skin, and a storey that burned and was let again.
            {
                floor: 'hotelRawPile',
                ceiling: 'hotelStainedTile',
                wallLower: 'hotelDarkPly',
                wallUpper: 'hotelFlayedFlock',
                place: { form: motelForm, atmosphere: hotelAir({ ...motelAir, ...lowLight }, rawGrade) },
            },
            {
                floor: 'hotelCharredPile',
                ceiling: 'hotelScorchedTile',
                wallLower: 'hotelScorchedPly',
                wallUpper: 'hotelScorchedPaper',
                place: { form: motelForm, atmosphere: hotelAir({ ...motelAir, ...lowLight }, ashGrade) },
            },
        ],
        edges: { door: 0.55, wide: 0.2, open: 0.1, wall: 0.15 },
        footsteps: 'carpet',
        soundscape: { beds: { hum: 0.25, drone: 0.35 }, reverb: 0.2, eventsPerMinute: 1.5 },
        atmosphere: hotelAtmosphere,
    },
    palace: {
        label: 'Mirror Palace',
        mapColor: '#e2c46a',
        enclosure: 'indoor',
        ceilingHeight: 9,
        wainscotHeight: 1.2,
        // Its halls are vaulted over a cornice, between pilasters under gilded capitals.
        form: {
            cornerRadius: 1.4,
            ceilingCove: 1.3,
            arches: true,
            lean: { shape: 'barrel', rise: 3.6, reach: 2.6 },
            order: 'classical',
            edgeRadius: 0.03,
            propEdgeRadius: 0.015,
        },
        materials: {
            floor: 'marbleChecker',
            ceiling: 'palaceCeiling',
            wallLower: 'marbleWhite',
            wallUpper: 'palaceWall',
        },
        finishes: [
            {
                floor: 'grandGreenMarble',
                ceiling: 'grandCeilingBlue',
                wallLower: 'grandRoseMarble',
                wallUpper: 'grandStripeRose',
                grade: { tint: [1.03, 0.99, 0.97], shade: [1, 0.88, 0.9] },
            },
            {
                floor: 'grandBlackMarbleFloor',
                ceiling: 'palaceCeiling',
                wallLower: 'grandEbony',
                wallUpper: 'grandSilkRose',
                grade: { tint: [1.01, 0.97, 1], shade: [0.94, 0.84, 0.96] },
            },
        ],
        // A palace is a run of rooms one through the next: doorways and arches, now and then a gallery open
        // into the room beyond.
        edges: { open: 0.15, wide: 0.42, door: 0.35, wall: 0.08 },
        footsteps: 'tile',
        soundscape: { beds: { drone: 0.2 }, reverb: 0.95, eventsPerMinute: 0.8 },
        atmosphere: {
            fog: { color: '#e8d9c4', densityPerMeter: 0.012 },
            sky: enclosedSky('#f3e6d0'),
            hemisphere: { skyColor: '#fff4e0', groundColor: '#a08a6a', intensity: 0.7 },
            sun: { intensity: 5, color: '#fff1d8' },
            environment: { intensity: 0.5 },
            exposure: 0.9,
            darkness: 0.45,
            reflection: { intensity: 1 },
            grade: { tint: [1.03, 1, 0.95], shade: [1, 0.94, 0.8], saturation: 1.05, contrast: 1.05, vignette: 0.45 },
            particles: { dust: 0.35 },
        },
    },
    brutalist: {
        label: 'Concrete Halls',
        mapColor: '#8d8f8e',
        enclosure: 'indoor',
        ceilingHeight: 8,
        wainscotHeight: 0,
        // Its halls' walls rake in over them above a downstand beam, between deep cast fins.
        form: {
            cornerRadius: 2.6,
            ceilingCove: 1.2,
            lean: { shape: 'straight', rise: 4.6, reach: 1.7 },
            order: 'fins',
            edgeRadius: 0.03,
        },
        materials: {
            floor: 'polishedConcrete',
            ceiling: 'boardConcrete',
            wallLower: 'boardConcrete',
            wallUpper: 'boardConcrete',
        },
        finishes: [
            {
                floor: 'hallAggregate',
                ceiling: 'hallRibbed',
                wallLower: 'hallBush',
                wallUpper: 'hallRibbed',
                grade: { tint: [1.01, 1, 0.98], shade: [1, 0.95, 0.88] },
            },
            {
                floor: 'hallTerrazzo',
                ceiling: 'hallBushDark',
                wallLower: 'hallBushDark',
                wallUpper: 'hallBush',
                grade: { tint: [0.98, 1.01, 1], shade: [0.88, 0.96, 0.94] },
            },
        ],
        // Halls meet through wide gaps and doorways more often than they stand open into each other, so a
        // concourse and its rooms read as a building, not one endless floor.
        edges: { open: 0.25, wide: 0.38, door: 0.22, wall: 0.15 },
        footsteps: 'concrete',
        soundscape: { beds: { wind: 0.15, drone: 0.4 }, reverb: 0.9, eventsPerMinute: 1.2 },
        atmosphere: {
            fog: { color: '#8d8f8e', densityPerMeter: 0.016 },
            sky: enclosedSky('#c3c8ca'),
            hemisphere: { skyColor: '#d6dcdf', groundColor: '#55585a', intensity: 0.5 },
            sun: { intensity: 7, color: '#fff4e4' },
            environment: { intensity: 0.2 },
            exposure: 0.95,
            reflection: { intensity: 0.6 },
            grade: { tint: [0.98, 1, 1.02], shade: [0.9, 0.95, 1], saturation: 0.7, contrast: 1.12, vignette: 0.6 },
            particles: { dust: 0.3 },
        },
    },
    amberHalls: {
        label: 'Amber Halls',
        mapColor: '#c7852f',
        enclosure: 'indoor',
        ceilingHeight: 14,
        wainscotHeight: 0,
        // Nothing here is rounded off: every edge is cut clean, as if from one block. The walls batter in as
        // they rise, as a temple's do, over niches sunk between broad piers.
        form: { lean: { shape: 'straight', rise: 8.5, reach: 2.4 }, order: 'stepped' },
        materials: { floor: 'amberFloor', ceiling: 'amberCeiling', wallLower: 'amberStone', wallUpper: 'amberStone' },
        finishes: [
            {
                floor: 'amberSandFloor',
                ceiling: 'amberCeiling',
                wallLower: 'amberSand',
                wallUpper: 'amberSand',
                grade: { tint: [1.1, 1, 0.84], shade: [1, 0.93, 0.78] },
            },
            {
                floor: 'amberBasaltFloor',
                ceiling: 'amberCeiling',
                wallLower: 'amberDarkStone',
                wallUpper: 'amberDarkStone',
                grade: { tint: [1.12, 0.96, 0.78], shade: [1, 0.8, 0.66] },
            },
        ],
        edges: { wide: 0.45, open: 0.15, door: 0.25, wall: 0.15 },
        footsteps: 'tile',
        soundscape: { beds: { water: 0.3, drone: 0.45, hum: 0.08 }, reverb: 1, eventsPerMinute: 0.6 },
        atmosphere: {
            fog: { color: '#3d2612', densityPerMeter: 0.02 },
            sky: enclosedSky('#4a2c10'),
            hemisphere: { skyColor: '#ffb35a', groundColor: '#2a1508', intensity: 0.32 },
            sun: { intensity: 6, color: '#ffb050' },
            environment: { intensity: 0.12 },
            exposure: 0.95,
            darkness: 0.85,
            reflection: { intensity: 0.9 },
            grade: {
                tint: [1.12, 0.98, 0.78],
                shade: [1, 0.86, 0.62],
                saturation: 1.05,
                contrast: 1.2,
                vignette: 0.62,
            },
            particles: { dust: 0.28 },
            weather: { mist: 0.08 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
