import type { ZoneDefinition } from '../../types/zones';

/**
 * The bedroom every game starts in: a low, quiet room in the early morning, the only place in the world
 * that is somebody's home. It never grows anywhere else; the world holds it at the origin.
 */
export const homeZones = {
    bedroom: {
        label: 'Bedroom',
        mapColor: '#c9a27a',
        enclosure: 'indoor',
        ceilingHeight: 2.6,
        wainscotHeight: 0.12,
        materials: {
            floor: 'floorboards',
            ceiling: 'bedroomCeiling',
            wallLower: 'doorFrame',
            wallUpper: 'bedroomWallpaper',
        },
        edges: { wall: 1 },
        footsteps: 'wood',
        soundscape: { beds: { hum: 0.05, wind: 0.08 }, reverb: 0.04, eventsPerMinute: 0.4 },
        atmosphere: {
            fog: { color: '#2b2a2c', densityPerMeter: 0.01 },
            sky: { zenithColor: '#3a3a44', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#d9e2ef', groundColor: '#5a4636', intensity: 0.45 },
            sun: { intensity: 0, color: '#fff1dc' },
            environment: { intensity: 0.12 },
            exposure: 1.1,
            reflection: { intensity: 0.25 },
            grade: { tint: [1.02, 1, 0.97], saturation: 0.92, contrast: 1.02, vignette: 0.55 },
            particles: { dust: 0.2 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
