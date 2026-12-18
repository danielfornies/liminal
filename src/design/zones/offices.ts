import type { ZoneDefinition } from '../../types/zones';

/** The endless offices: carpet, wallpaper, the hum of fluorescent tubes. */
export const officeZones = {
    office: {
        label: 'Offices',
        mapColor: '#c9b67a',
        enclosure: 'indoor',
        ceilingHeight: 2.85,
        wainscotHeight: 0.12,
        form: { cornerRadius: 0.6 },
        materials: { floor: 'carpet', ceiling: 'ceilingTile', wallLower: 'baseboard', wallUpper: 'wallpaper' },
        edges: { open: 0.38, wide: 0.17, door: 0.33, wall: 0.12 },
        footsteps: 'carpet',
        soundscape: { beds: { hum: 1, drone: 0.1 }, reverb: 0.15, eventsPerMinute: 1 },
        atmosphere: {
            fog: { color: '#a89c74', densityPerMeter: 0.028 },
            sky: { zenithColor: '#a89c74', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#fff1c8', groundColor: '#7d7254', intensity: 0.7 },
            sun: { intensity: 0, color: '#fff1dc' },
            environment: { intensity: 0.25 },
            exposure: 1.1,
            reflection: { intensity: 0 },
            grade: { tint: [1.04, 1, 0.92], saturation: 0.9, contrast: 1.02, vignette: 0.5 },
            particles: { dust: 0.12 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
