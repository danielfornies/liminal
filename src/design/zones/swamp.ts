import type { ZoneDefinition } from '../../types/zones';

/**
 * The Swamps of Sadness: mud and standing water without an end, a dead wood sunk in it, and a fog that never lifts. All
 * that ever came here stopped, and is going down in it still.
 */
export const swampZones = {
    swamp: {
        label: 'Swamps of Sadness',
        mapColor: '#4a4a3c',
        enclosure: 'outdoor',
        ceilingHeight: 6,
        wainscotHeight: 1,
        form: { edgeRadius: 0.1, border: 'mire' },
        materials: { floor: 'swampMud', ceiling: 'plaster', wallLower: 'rootBank', wallUpper: 'rootBank' },
        // The same mud under a fog as blue as cold iron, or with the green of deep water in it.
        finishes: [
            {
                floor: 'swampMud',
                ceiling: 'plaster',
                wallLower: 'rootBank',
                wallUpper: 'rootBank',
                grade: { tint: [0.9, 0.97, 1.07], shade: [0.78, 0.92, 1.12] },
            },
            {
                floor: 'swampMud',
                ceiling: 'plaster',
                wallLower: 'rootBank',
                wallUpper: 'rootBank',
                grade: { tint: [0.93, 1, 1], shade: [0.8, 0.98, 0.98] },
            },
        ],
        terrain: { amplitude: 0, mire: true },
        edges: { open: 0.96, wide: 0.02, wall: 0.02 },
        footsteps: 'mud',
        soundscape: { beds: { wind: 0.4, drone: 0.42 }, reverb: 0.16, eventsPerMinute: 1.2 },
        // Dark at any hour: what light there is has no side to come from, and gives out a few trees away.
        atmosphere: {
            fog: { color: '#1f272f', densityPerMeter: 0.088 },
            sky: { zenithColor: '#1c242b', stars: 0, clouds: 0.35 },
            hemisphere: { skyColor: '#74848f', groundColor: '#2c2f30', intensity: 1.35 },
            sun: { intensity: 0.45, color: '#a9bccb' },
            environment: { intensity: 0.42 },
            exposure: 1.1,
            darkness: 0.4,
            reflection: { intensity: 0.7 },
            grade: {
                tint: [0.92, 0.98, 1.05],
                shade: [0.82, 0.94, 1.08],
                saturation: 0.55,
                contrast: 1.16,
                vignette: 0.75,
            },
            particles: { dust: 0.05 },
            weather: { wind: 0.35 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
