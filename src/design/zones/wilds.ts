import type { ZoneDefinition } from '../../types/zones';

/**
 * Places past the edge of town: forest paths under a canopy that never lets the day in, and a fairground
 * left to the weather at dusk, its rides stopped and its bulbs dead.
 */
export const wildZones = {
    forest: {
        label: 'Forest Paths',
        mapColor: '#2f4a2a',
        enclosure: 'outdoor',
        ceilingHeight: 7,
        wainscotHeight: 1.4,
        form: { cornerRadius: 3.2 },
        materials: { floor: 'forestFloor', ceiling: 'plaster', wallLower: 'mossStone', wallUpper: 'forestThicket' },
        terrain: { amplitude: 1.1 },
        edges: { open: 0.9, wide: 0.1 },
        footsteps: 'grass',
        soundscape: { beds: { wind: 0.55, drone: 0.3 }, reverb: 0.12, eventsPerMinute: 1.6 },
        atmosphere: {
            fog: { color: '#192017', densityPerMeter: 0.065 },
            sky: { zenithColor: '#10150f', stars: 0, clouds: 1 },
            hemisphere: { skyColor: '#435539', groundColor: '#120e09', intensity: 0.38 },
            sun: { intensity: 0.45, color: '#c7d4ad' },
            environment: { intensity: 0.05 },
            exposure: 1.2,
            darkness: 0.2,
            reflection: { intensity: 0 },
            grade: { tint: [0.93, 1.02, 0.94], saturation: 0.68, contrast: 1.12, vignette: 0.8 },
            // Leaves let go by the canopy, and a few fireflies in the dark under it.
            particles: { dust: 0.18, leaves: 0.05, fireflies: 0.06 },
            // The canopy breaks the wind: it moves the tops of the trees more than the air on the path.
            weather: { wind: 0.45 },
        },
    },
    fair: {
        label: 'Abandoned Fair',
        mapColor: '#b5574a',
        enclosure: 'outdoor',
        ceilingHeight: 6,
        wainscotHeight: 0,
        form: { cornerRadius: 1.4 },
        materials: { floor: 'fairGround', ceiling: 'plaster', wallLower: 'fairFence', wallUpper: 'fairFence' },
        terrain: { amplitude: 0.25 },
        edges: { open: 0.75, wide: 0.2, wall: 0.05 },
        footsteps: 'gravel',
        soundscape: { beds: { wind: 0.65, drone: 0.2, buzz: 0.06 }, reverb: 0.08, eventsPerMinute: 1.1 },
        atmosphere: {
            fog: { color: '#6a5a62', densityPerMeter: 0.03 },
            sky: { zenithColor: '#2f2a45', stars: 0.1, clouds: 0.7 },
            hemisphere: { skyColor: '#a08aa0', groundColor: '#3a2e28', intensity: 0.55 },
            sun: { intensity: 1.4, color: '#ffab78' },
            environment: { intensity: 0.15 },
            exposure: 1.05,
            darkness: 0.55,
            reflection: { intensity: 0 },
            grade: { tint: [1.05, 0.97, 0.97], saturation: 0.78, contrast: 1.06, vignette: 0.6 },
            particles: { dust: 0.08, leaves: 0.035 },
            weather: { wind: 0.75 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
