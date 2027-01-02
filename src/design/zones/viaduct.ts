import type { ZoneDefinition } from '../../types/zones';

/**
 * The viaducts: roads on legs too long to see the feet of, one over another and none of them level with the next, in a fog that
 * never lifts. They were built to take the traffic round something. The lamps come on, and nothing uses them.
 */
export const viaductZones = {
    viaduct: {
        label: 'Viaducts',
        mapColor: '#6d6a5e',
        enclosure: 'indoor',
        // The walls are only those of whatever the roads run into; over the roads there is nothing but more of them.
        ceilingHeight: 30,
        wainscotHeight: 0,
        materials: {
            floor: 'wetAsphalt',
            ceiling: 'concrete',
            wallLower: 'concrete',
            wallUpper: 'concrete',
        },
        edges: { open: 0.5, wall: 0.5 },
        footsteps: 'concrete',
        soundscape: { beds: { wind: 0.6, drone: 0.35, buzz: 0.12 }, reverb: 0.35, eventsPerMinute: 0.7 },
        atmosphere: {
            fog: { color: '#23282b', densityPerMeter: 0.02 },
            sky: { zenithColor: '#14181c', stars: 0, clouds: 0, share: 1 },
            hemisphere: { skyColor: '#8f9ca6', groundColor: '#3a3c3c', intensity: 0.32 },
            sun: { intensity: 0, color: '#dfe6ef' },
            exposure: 1.1,
            darkness: 0.55,
            reflection: { intensity: 0.35 },
            grade: {
                tint: [1.02, 1, 0.97],
                shade: [0.9, 0.96, 1.02],
                saturation: 0.85,
                contrast: 1.08,
                vignette: 0.55,
            },
            particles: { dust: 0.08, veils: 0.25 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
