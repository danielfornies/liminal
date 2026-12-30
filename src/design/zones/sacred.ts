import type { Atmosphere, ZoneDefinition, ZoneForm } from '../../types/zones';

const enclosedSky = (color: string) => ({ zenithColor: color, stars: 0, clouds: 0 });

/** A church with its roof coming in: a cold grey day that stops short of the corners, and a mist lying in them. */
const ruinAir = {
    fog: { color: '#262d2c', densityPerMeter: 0.026 },
    sky: { zenithColor: '#6c7880', stars: 0, clouds: 0.85 },
    hemisphere: { skyColor: '#93a8a6', groundColor: '#20261f', intensity: 0.3 },
    sun: { intensity: 5.5, color: '#d2e0dc' },
    environment: { intensity: 0.07 },
    exposure: 1.12,
    darkness: 0.82,
    reflection: { intensity: 0.15 },
    grade: { tint: [0.92, 1.01, 0.97], shade: [0.7, 0.88, 0.86], saturation: 0.74, contrast: 1.2, vignette: 0.9 },
    particles: { dust: 0.7, veils: 0.2 },
} as const satisfies Atmosphere;

/** A basilica at the hour the sun comes straight in at its high windows. */
const basilicaAir = {
    fog: { color: '#a87a3c', densityPerMeter: 0.004 },
    sky: enclosedSky('#f6e6c4'),
    hemisphere: { skyColor: '#ffe6bc', groundColor: '#a06a38', intensity: 0.26 },
    sun: { intensity: 6, color: '#ffe8bc' },
    environment: { intensity: 0.85 },
    exposure: 0.84,
    darkness: 0.58,
    reflection: { intensity: 0.55 },
    grade: { tint: [1.05, 1, 0.92], shade: [1.03, 0.92, 0.78], saturation: 1.22, contrast: 1.26, vignette: 0.7 },
    particles: { dust: 0.5 },
} as const satisfies Atmosphere;

/** What a basilica is under either marble: round vaults where the rest of the church is pointed, and pilasters as tall as it. */
const basilica = {
    wainscotHeight: 1.5,
    form: {
        cornerRadius: 0.4,
        arches: true,
        lean: { shape: 'barrel', rise: 7, reach: 5.5 },
        order: 'colossal',
        edgeRadius: 0.03,
        propEdgeRadius: 0.015,
    } satisfies ZoneForm,
    soundscape: { beds: { drone: 0.25 }, reverb: 1, eventsPerMinute: 0.5 },
} as const;

/** The church of the convent on the cliff, which has no height of its own and no coloured glass. */
const friarsChurch = {
    ceilingHeight: 8.8,
    form: {
        cornerRadius: 0.3,
        ceilingCove: 0.4,
        arches: true,
        edgeRadius: 0.04,
        propEdgeRadius: 0.015,
    } satisfies ZoneForm,
    atmosphere: {
        ...basilicaAir,
        fog: { color: '#cfc8ba', densityPerMeter: 0.003 },
        hemisphere: { skyColor: '#f2ece0', groundColor: '#8d6a50', intensity: 1.15 },
        darkness: 0.25,
        grade: { tint: [1.02, 1, 0.97], shade: [0.98, 0.97, 1], saturation: 1.05, contrast: 1.05, vignette: 0.35 },
        particles: { dust: 0.35 },
    } satisfies Atmosphere,
    soundscape: { beds: { drone: 0.06, wind: 0.12, birds: 0.12 }, reverb: 0.85, eventsPerMinute: 0.4 },
} as const;

/**
 * Holy ground, from the grave to the heavens: a gothic cathedral of grey stone under pointed vaults, lit
 * through coloured glass; the catacombs beneath it, walled with the bones of the dead; an old cemetery at
 * dusk round a ruined abbey; and spires of white stone and gold, slender as something grown, in a light
 * that has no source.
 */
export const sacredZones = {
    cathedral: {
        label: 'Cathedral',
        mapColor: '#6d6a78',
        enclosure: 'indoor',
        ceilingHeight: 22,
        wainscotHeight: 0,
        // Pointed vaults spring from the walls high overhead, between bays of clustered shafts.
        form: {
            cornerRadius: 0.4,
            arches: true,
            lean: { shape: 'pointed', rise: 9, reach: 4.5 },
            order: 'gothic',
            edgeRadius: 0.04,
            propEdgeRadius: 0.02,
        },
        materials: {
            floor: 'gothicFloor',
            ceiling: 'gothicVault',
            wallLower: 'gothicStone',
            wallUpper: 'gothicStone',
        },
        // Pale limestone, stone blackened by smoke, and a ruin the weather has had. Then a ruin out in the cold with the wind in it,
        // and a basilica in porphyry or in serpentine. What a wing is dealt goes by what has become of it (`design/churchWings.ts`),
        // which names them by their place here.
        finishes: [
            {
                floor: 'gothicFloorSoot',
                ceiling: 'gothicVaultSoot',
                wallLower: 'gothicSoot',
                wallUpper: 'gothicSoot',
                grade: { tint: [1.04, 0.98, 0.9], shade: [0.95, 0.84, 0.76] },
            },
            {
                floor: 'gothicFloorRuin',
                ceiling: 'gothicVault',
                wallLower: 'gothicRuin',
                wallUpper: 'gothicRuin',
                grade: { tint: [0.94, 1.02, 0.96], shade: [0.8, 0.92, 0.9] },
            },
            {
                floor: 'gothicFloorRuin',
                ceiling: 'gothicVaultSoot',
                wallLower: 'gothicRuin',
                wallUpper: 'gothicRuin',
                place: {
                    atmosphere: ruinAir,
                    soundscape: { beds: { drone: 0.75, wind: 0.6, water: 0.1 }, reverb: 0.8, eventsPerMinute: 2.4 },
                },
            },
            {
                floor: 'basilicaFloor',
                ceiling: 'giltCoffers',
                wallLower: 'basilicaPorphyry',
                wallUpper: 'basilicaMosaic',
                place: { ...basilica, atmosphere: basilicaAir },
            },
            {
                floor: 'basilicaFloorVerde',
                ceiling: 'giltCoffersBlue',
                wallLower: 'basilicaVerde',
                wallUpper: 'basilicaMosaicVerde',
                place: {
                    ...basilica,
                    atmosphere: {
                        ...basilicaAir,
                        fog: { color: '#a08048', densityPerMeter: 0.004 },
                        grade: { ...basilicaAir.grade, tint: [1.03, 1.01, 0.93], shade: [0.98, 0.95, 0.82] },
                    },
                },
            },
            // The friars' church in the convent on the cliff: low, white and full of day (`design/convent.ts`).
            {
                floor: 'conventCotto',
                ceiling: 'conventWhite',
                wallLower: 'conventWhite',
                wallUpper: 'conventWhite',
                place: friarsChurch,
            },
        ],
        edges: { wide: 0.45, door: 0.3, open: 0.1, wall: 0.15 },
        footsteps: 'tile',
        soundscape: { beds: { drone: 0.45, wind: 0.15 }, reverb: 1, eventsPerMinute: 0.9 },
        atmosphere: {
            fog: { color: '#1e1a1e', densityPerMeter: 0.012 },
            sky: enclosedSky('#1c1a22'),
            hemisphere: { skyColor: '#c8b4b8', groundColor: '#5a4030', intensity: 0.5 },
            sun: { intensity: 5, color: '#ffe6c4' },
            environment: { intensity: 0.14 },
            exposure: 1.1,
            darkness: 0.68,
            reflection: { intensity: 0.5 },
            grade: {
                tint: [1.03, 0.99, 0.95],
                shade: [0.98, 0.88, 0.94],
                saturation: 1.12,
                contrast: 1.08,
                vignette: 0.55,
            },
            particles: { dust: 0.6 },
        },
    },
    celestial: {
        label: 'Golden Spires',
        mapColor: '#f0d48a',
        enclosure: 'indoor',
        ceilingHeight: 30,
        wainscotHeight: 0,
        form: {
            cornerRadius: 2.4,
            ceilingCove: 3,
            arches: true,
            lean: { shape: 'pointed', rise: 14, reach: 5 },
            order: 'aureate',
            edgeRadius: 0.06,
            propEdgeRadius: 0.03,
        },
        materials: {
            floor: 'spireFloor',
            ceiling: 'spireVault',
            wallLower: 'spireMarble',
            wallUpper: 'spireMarble',
        },
        // White stone shot with gold, and now and then a wing gilded from floor to vault.
        finishes: [
            {
                floor: 'spireFloor',
                ceiling: 'spireVault',
                wallLower: 'spireGold',
                wallUpper: 'spireGold',
                grade: { tint: [1.08, 1, 0.84], shade: [1.06, 0.94, 0.7] },
            },
        ],
        edges: { open: 0.3, wide: 0.45, door: 0.15, wall: 0.1 },
        footsteps: 'tile',
        soundscape: { beds: { drone: 0.25, wind: 0.1 }, reverb: 1, eventsPerMinute: 0.4 },
        atmosphere: {
            fog: { color: '#fff1d0', densityPerMeter: 0.016 },
            sky: enclosedSky('#fff6e0'),
            hemisphere: { skyColor: '#fff6e2', groundColor: '#c8a060', intensity: 0.9 },
            sun: { intensity: 7, color: '#fff0c8' },
            environment: { intensity: 0.6 },
            exposure: 0.85,
            darkness: 0.2,
            reflection: { intensity: 0.9 },
            grade: { tint: [1.06, 1.01, 0.9], shade: [1.04, 0.96, 0.8], saturation: 1.05, contrast: 1, vignette: 0.35 },
            particles: { dust: 0.5 },
        },
    },
    catacombs: {
        label: 'Catacombs',
        mapColor: '#5a4c3a',
        enclosure: 'indoor',
        ceilingHeight: 3.2,
        wainscotHeight: 2.3,
        // Galleries cut from the soft rock under barrel vaults, their corners worn round.
        form: { cornerRadius: 0.6, ceilingCove: 1.2, arches: true, edgeRadius: 0.06 },
        materials: {
            floor: 'catacombFloor',
            ceiling: 'catacombRock',
            wallLower: 'catacombLoculi',
            wallUpper: 'catacombRock',
        },
        // Walls of burial niches, walls of stacked bones and skulls, and bare cut tufa over flagstones.
        finishes: [
            {
                floor: 'catacombFloor',
                ceiling: 'catacombRock',
                wallLower: 'boneStack',
                wallUpper: 'catacombRock',
                grade: { tint: [1.04, 0.98, 0.88], shade: [0.98, 0.84, 0.68] },
            },
            {
                floor: 'cryptFlags',
                ceiling: 'catacombRock',
                wallLower: 'cryptStone',
                wallUpper: 'catacombRock',
                grade: { tint: [0.98, 0.98, 1], shade: [0.86, 0.84, 0.8] },
            },
        ],
        edges: { door: 0.45, wide: 0.25, wall: 0.3 },
        footsteps: 'gravel',
        soundscape: { beds: { drone: 0.55, water: 0.12 }, reverb: 0.75, eventsPerMinute: 1.6 },
        atmosphere: {
            fog: { color: '#120d08', densityPerMeter: 0.06 },
            sky: enclosedSky('#0c0906'),
            hemisphere: { skyColor: '#6a5038', groundColor: '#0c0806', intensity: 0.14 },
            sun: { intensity: 0, color: '#ffd8a0' },
            environment: { intensity: 0.03 },
            exposure: 1.25,
            darkness: 0.95,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.08, 0.97, 0.84],
                shade: [1, 0.84, 0.66],
                saturation: 0.75,
                contrast: 1.15,
                vignette: 0.88,
            },
            particles: { dust: 0.25 },
        },
    },
    cemetery: {
        label: 'Old Cemetery',
        mapColor: '#4f5a4a',
        enclosure: 'outdoor',
        ceilingHeight: 4.2,
        wainscotHeight: 1.2,
        form: { cornerRadius: 1.6, edgeRadius: 0.05, border: 'railings' },
        // Toward a building, an old stone wall under a clipped yew hedge.
        materials: { floor: 'grass', ceiling: 'plaster', wallLower: 'mossStone', wallUpper: 'yewHedge' },
        finishes: [
            {
                floor: 'grass',
                ceiling: 'plaster',
                wallLower: 'abbeyStone',
                wallUpper: 'yewHedge',
                grade: { tint: [0.97, 1, 1.03], shade: [0.8, 0.9, 1] },
            },
            {
                floor: 'grass',
                ceiling: 'plaster',
                wallLower: 'mossStone',
                wallUpper: 'forestThicket',
                grade: { tint: [1.02, 0.99, 0.95], shade: [0.9, 0.9, 0.96] },
            },
        ],
        terrain: { amplitude: 0.9 },
        edges: { open: 0.6, door: 0.18, wide: 0.12, wall: 0.1 },
        footsteps: 'grass',
        soundscape: { beds: { wind: 0.6, rain: 0.6, drone: 0.25 }, reverb: 0.08, eventsPerMinute: 1.2 },
        atmosphere: {
            hours: true,
            fog: { color: '#4a5058', densityPerMeter: 0.05 },
            sky: { zenithColor: '#1e2230', stars: 0.15, clouds: 0.8 },
            hemisphere: { skyColor: '#7a8494', groundColor: '#22261e', intensity: 0.5 },
            sun: { intensity: 0.7, color: '#c4cce0' },
            environment: { intensity: 0.1 },
            exposure: 1.1,
            darkness: 0.45,
            reflection: { intensity: 0 },
            grade: { tint: [0.95, 0.99, 1.04], shade: [0.84, 0.92, 1], saturation: 0.6, contrast: 1.1, vignette: 0.7 },
            particles: { rain: 1.2, leaves: 0.04, dust: 0.05, veils: 0.3 },
            weather: { wind: 0.7 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
