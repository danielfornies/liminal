import type { ZoneDefinition } from '../../types/zones';

/**
 * Below the deepest caves, the rock gets hot. Rivers of lava run in channels between ledges of black
 * basalt, fires burn in pits no one tends, and the passages squeeze down and down towards something no
 * one has seen.
 */
export const underworldZones = {
    hell: {
        label: 'Hell',
        mapColor: '#8a2410',
        enclosure: 'indoor',
        ceilingHeight: 11,
        wainscotHeight: 0,
        form: { cornerRadius: 3, ceilingCove: 2.4, floorCove: 0.8, edgeRadius: 0.12 },
        materials: { floor: 'hellFloor', ceiling: 'hellBasalt', wallLower: 'hellBasaltHot', wallUpper: 'hellBasalt' },
        finishes: [
            { floor: 'hellAsh', ceiling: 'hellBasaltRed', wallLower: 'hellBasaltRedHot', wallUpper: 'hellBasaltRed' },
            {
                floor: 'hellFloor',
                ceiling: 'hellSulphur',
                wallLower: 'hellSulphur',
                wallUpper: 'hellSulphur',
                grade: { tint: [1.12, 1.02, 0.7], shade: [1.04, 0.82, 0.5] },
            },
        ],
        edges: { wide: 0.45, door: 0.25, open: 0.1, wall: 0.2 },
        footsteps: 'concrete',
        soundscape: { beds: { fire: 0.7, drone: 0.7, wind: 0.2 }, reverb: 0.9, eventsPerMinute: 2 },
        atmosphere: {
            fog: { color: '#2a0a04', densityPerMeter: 0.032 },
            sky: { zenithColor: '#1a0604', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#ff6a2a', groundColor: '#200604', intensity: 0.22 },
            sun: { intensity: 0, color: '#ff8040' },
            environment: { intensity: 0.04 },
            exposure: 1.15,
            darkness: 0.9,
            reflection: { intensity: 0.2 },
            grade: {
                tint: [1.14, 0.94, 0.8],
                shade: [1.06, 0.7, 0.55],
                saturation: 1.05,
                contrast: 1.22,
                vignette: 0.9,
            },
            particles: { ash: 0.6, embers: 0.09, dust: 0.05 },
            weather: { heat: 0.6 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
