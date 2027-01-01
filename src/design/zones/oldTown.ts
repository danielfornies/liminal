import type { ZoneDefinition } from '../../types/zones';

/**
 * The old town: a hill heaped with houses, every lane between them a stair and hardly wider than a door. It is night, and the
 * only light down there is what the oil lamps over the doors give, a few steps of it at a time.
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
        materials: { floor: 'riverCobble', ceiling: 'plaster', wallLower: 'fieldStone', wallUpper: 'fieldStone' },
        finishes: [
            {
                floor: 'riverCobble',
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
            fog: { color: '#0d0d15', densityPerMeter: 0.016 },
            sky: { zenithColor: '#0a0e20', stars: 0.8, clouds: 0.35 },
            // Starlight, and a moon that seldom gets down between the roofs: whatever else is seen by has a flame in it.
            hemisphere: { skyColor: '#5a668e', groundColor: '#23201d', intensity: 0.62 },
            sun: { intensity: 0.2, color: '#a9bce8' },
            environment: { intensity: 0.02 },
            exposure: 1.2,
            darkness: 0.76,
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
