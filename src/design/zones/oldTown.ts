import type { ZoneDefinition } from '../../types/zones';

/**
 * The old town: a hill heaped with houses, every lane between them a stair and hardly wider than a door. It is the hour when
 * the lamps are lit and the sky is not dark yet, which is the only light that comes down so far.
 */
export const oldTownZones = {
    oldTown: {
        label: 'The Old Town',
        mapColor: '#b98a4e',
        enclosure: 'outdoor',
        // As high as the wall over a way through; the houses themselves go up twice and three times as far.
        ceilingHeight: 7,
        wainscotHeight: 0,
        form: { arches: true, edgeRadius: 0.05, cornerRadius: 0 },
        materials: { floor: 'cobbleAlley', ceiling: 'plaster', wallLower: 'fieldStone', wallUpper: 'fieldStone' },
        finishes: [
            {
                floor: 'cobbleStreet',
                ceiling: 'plaster',
                wallLower: 'estateStone',
                wallUpper: 'estateStone',
                grade: { tint: [1.05, 0.99, 0.92], shade: [1.02, 0.9, 0.86] },
            },
        ],
        edges: { open: 0.4, wide: 0, door: 0.45, wall: 0.15 },
        footsteps: 'concrete',
        soundscape: { beds: { rain: 0.7, wind: 0.24, drone: 0.1, water: 0.08 }, reverb: 0.5, eventsPerMinute: 1 },
        atmosphere: {
            fog: { color: '#4a4660', densityPerMeter: 0.014 },
            sky: { zenithColor: '#26305c', stars: 0.35, clouds: 0.4 },
            hemisphere: { skyColor: '#8088b8', groundColor: '#3a2c26', intensity: 0.66 },
            sun: { intensity: 0.5, color: '#ffb48a' },
            environment: { intensity: 0.12 },
            exposure: 1.1,
            darkness: 0.75,
            reflection: { intensity: 0.12 },
            grade: {
                tint: [1.05, 1, 0.94],
                shade: [0.92, 0.9, 1.06],
                saturation: 1.12,
                contrast: 1.08,
                vignette: 0.34,
            },
            particles: { rain: 1.1, dust: 0.05 },
            weather: { wind: 0.4 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
