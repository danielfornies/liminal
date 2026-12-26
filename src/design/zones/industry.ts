import type { ZoneDefinition } from '../../types/zones';

/** What the works are called and how they are mapped, under their roofs and in their yards alike. */
const theWorks = { label: 'The Works', mapColor: '#7a4a24' };

/**
 * Industry that has outlived whoever it worked for, and never been told to stop. Indoors the works go on without
 * end: presses, engines, gear trains and robots, warehouses past counting, cables slung from everything to
 * everything, lit by sodium lamps and by what is burning. Outdoors the yards burn: chimneys, flares, pipe racks and
 * transformers under a sky the colour of ash, on ground that nothing will grow in again.
 */
export const industryZones = {
    works: {
        ...theWorks,
        enclosure: 'indoor',
        ceilingHeight: 13,
        wainscotHeight: 3.2,
        form: { trim: 'kerb', edgeRadius: 0.02 },
        materials: {
            floor: 'worksFloor',
            ceiling: 'worksSheeting',
            wallLower: 'worksPlate',
            wallUpper: 'sootedConcrete',
        },
        finishes: [
            // The old shops, painted a hospital green once, under sick fluorescent light.
            {
                floor: 'worksFloor',
                ceiling: 'worksSheeting',
                wallLower: 'worksPlateGreen',
                wallUpper: 'sootedConcrete',
                grade: { tint: [0.96, 1.03, 0.92], shade: [0.74, 0.94, 0.84] },
            },
            // Floors of tread plate and walls of sheeting, black with oil, in a colder light.
            {
                floor: 'megaPlate',
                ceiling: 'worksSheeting',
                wallLower: 'worksPlate',
                wallUpper: 'worksSheeting',
                grade: { tint: [0.97, 1, 1.02], shade: [0.76, 0.9, 1.04] },
            },
        ],
        edges: { open: 0.26, wide: 0.42, door: 0.18, wall: 0.14 },
        footsteps: 'concrete',
        soundscape: { beds: { machines: 0.3, drone: 0.45, hum: 0.12 }, reverb: 0.8, eventsPerMinute: 2 },
        atmosphere: {
            fog: { color: '#111417', densityPerMeter: 0.026 },
            sky: { zenithColor: '#0c0e11', stars: 0, clouds: 0 },
            smog: 1,
            // Next to no light comes from nowhere: a hall is as bright as what burns in it.
            hemisphere: { skyColor: '#6f7a80', groundColor: '#1c1c1d', intensity: 0.1 },
            sun: { intensity: 2.4, color: '#eadfcd' },
            environment: { intensity: 0.04 },
            exposure: 1.1,
            darkness: 0.92,
            reflection: { intensity: 0.3 },
            grade: {
                tint: [1, 1, 0.99],
                shade: [0.84, 0.93, 0.99],
                saturation: 0.76,
                contrast: 1.2,
                vignette: 0.8,
            },
            particles: { dust: 0.3, ash: 0.16, embers: 0.03 },
        },
    },
    gasworks: {
        ...theWorks,
        partOf: 'works',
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
                grade: { tint: [0.94, 1.02, 0.92], shade: [0.78, 0.94, 0.86] },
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
            fog: { color: '#5b6062', densityPerMeter: 0.02 },
            sky: { zenithColor: '#22282c', stars: 0, clouds: 0.9 },
            smog: 1,
            hemisphere: { skyColor: '#979f9f', groundColor: '#2e2e2e', intensity: 0.95 },
            sun: { intensity: 1.8, color: '#d8d6cc' },
            environment: { intensity: 0.07 },
            exposure: 1.05,
            darkness: 0.35,
            reflection: { intensity: 0 },
            grade: {
                tint: [0.97, 1, 1.01],
                shade: [0.84, 0.94, 1],
                saturation: 0.76,
                contrast: 1.18,
                vignette: 0.7,
            },
            particles: { ash: 0.7, embers: 0.06, dust: 0.25, rain: 0.5 },
            weather: { wind: 0.6, heat: 0.25 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
