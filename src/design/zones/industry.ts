import type { ZoneDefinition } from '../../types/zones';

/**
 * Industry that has outlived whoever it worked for, and never been told to stop. Indoors the works go on without
 * end: presses, engines, gear trains and robots, warehouses past counting, cables slung from everything to
 * everything, lit by sodium lamps and by what is burning. Outdoors the yards burn: chimneys, flares, pipe racks and
 * transformers under a brown sky, on ground that nothing will grow in again.
 */
export const industryZones = {
    works: {
        label: 'The Works',
        mapColor: '#7a4a24',
        enclosure: 'indoor',
        ceilingHeight: 13,
        wainscotHeight: 3.2,
        form: { trim: 'kerb', edgeRadius: 0.02 },
        materials: {
            floor: 'worksFloor',
            ceiling: 'worksSheeting',
            wallLower: 'worksPlate',
            wallUpper: 'worksConcrete',
        },
        finishes: [
            // The old shops, painted a hospital green once, under sick fluorescent light.
            {
                floor: 'worksFloor',
                ceiling: 'worksSheeting',
                wallLower: 'worksPlateGreen',
                wallUpper: 'worksConcrete',
                grade: { tint: [0.96, 1.03, 0.9], shade: [0.8, 0.96, 0.78] },
            },
            // Floors of tread plate and walls of sheeting, black with oil, in a colder light.
            {
                floor: 'megaPlate',
                ceiling: 'worksSheeting',
                wallLower: 'worksPlate',
                wallUpper: 'worksSheeting',
                grade: { tint: [0.96, 1, 1.03], shade: [0.88, 0.92, 0.98] },
            },
        ],
        edges: { open: 0.42, wide: 0.38, door: 0.12, wall: 0.08 },
        footsteps: 'concrete',
        soundscape: { beds: { machines: 0.85, drone: 0.4, hum: 0.25 }, reverb: 0.8, eventsPerMinute: 2 },
        atmosphere: {
            fog: { color: '#3a2c1c', densityPerMeter: 0.02 },
            sky: { zenithColor: '#1c140c', stars: 0, clouds: 0 },
            smog: 1,
            hemisphere: { skyColor: '#a8835a', groundColor: '#2a1d14', intensity: 0.32 },
            sun: { intensity: 2.4, color: '#ffcf96' },
            environment: { intensity: 0.09 },
            exposure: 1.1,
            darkness: 0.8,
            reflection: { intensity: 0.3 },
            grade: {
                tint: [1.07, 1, 0.86],
                shade: [1.04, 0.86, 0.66],
                saturation: 0.82,
                contrast: 1.18,
                vignette: 0.75,
            },
            particles: { dust: 0.3, ash: 0.16, embers: 0.03 },
        },
    },
    gasworks: {
        label: 'Burning Yards',
        mapColor: '#b0601c',
        enclosure: 'outdoor',
        ceilingHeight: 10,
        wainscotHeight: 2.4,
        form: { edgeRadius: 0.03, facade: 'plant' },
        materials: {
            floor: 'slagGround',
            ceiling: 'worksSheeting',
            wallLower: 'worksConcrete',
            wallUpper: 'worksSheeting',
        },
        finishes: [
            // The dead yards: a sallow green light, as after an accident no one speaks of.
            {
                floor: 'slagGround',
                ceiling: 'worksSheeting',
                wallLower: 'worksConcrete',
                wallUpper: 'worksConcrete',
                grade: { tint: [0.94, 1.03, 0.84], shade: [0.8, 0.94, 0.7] },
            },
        ],
        terrain: { amplitude: 0.35 },
        edges: { open: 0.62, wide: 0.22, wall: 0.16 },
        footsteps: 'gravel',
        soundscape: {
            beds: { machines: 0.12, fire: 0.3, wind: 0.55, drone: 0.6, rain: 0.6 },
            reverb: 0.25,
            eventsPerMinute: 2,
        },
        atmosphere: {
            fog: { color: '#7a6647', densityPerMeter: 0.02 },
            sky: { zenithColor: '#3a2c20', stars: 0, clouds: 0.9 },
            smog: 1,
            hemisphere: { skyColor: '#b9a07a', groundColor: '#38302a', intensity: 0.95 },
            sun: { intensity: 1.8, color: '#ffc693' },
            environment: { intensity: 0.07 },
            exposure: 1.05,
            darkness: 0.35,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.04, 1, 0.88],
                shade: [1, 0.92, 0.76],
                saturation: 0.86,
                contrast: 1.18,
                vignette: 0.7,
            },
            particles: { ash: 0.7, embers: 0.06, dust: 0.25, rain: 0.5 },
            weather: { wind: 0.6, heat: 0.25 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
