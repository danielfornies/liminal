import type { ZoneDefinition } from '../../types/zones';

/**
 * The far north, where it has been winter for as long as anyone has been gone: snow lying on everything that faces
 * the sky, dead trees and birches, crags and frozen rivers, in a dusk that never ends in either night or day. Its
 * nights are lit by the aurora, and its blizzards shut the world down to a few white steps.
 */
export const northZones = {
    winter: {
        label: 'Barren Winter',
        mapColor: '#c3d3e4',
        enclosure: 'outdoor',
        ceilingHeight: 9,
        wainscotHeight: 1.2,
        form: { edgeRadius: 0.1, crags: { height: [6, 21] } },
        materials: {
            floor: 'winterSnow',
            ceiling: 'plaster',
            wallLower: 'frostRock',
            wallUpper: 'frostRock',
        },
        // Black rock under a harder, bluer cold, or pale granite in the rose and lilac of a sun just gone.
        finishes: [
            {
                floor: 'winterSnow',
                ceiling: 'plaster',
                wallLower: 'frostRockBlack',
                wallUpper: 'frostRockBlack',
                grade: { tint: [0.93, 1, 1.07], shade: [0.76, 0.9, 1.08] },
            },
            {
                floor: 'winterSnow',
                ceiling: 'plaster',
                wallLower: 'frostRockPale',
                wallUpper: 'frostRockPale',
                grade: { tint: [1.05, 0.98, 1.01], shade: [0.98, 0.88, 1.06] },
            },
        ],
        // Rugged: the snow lies over rock that was never level.
        terrain: { amplitude: 1.7 },
        edges: { open: 0.68, wide: 0.17, wall: 0.15 },
        footsteps: 'snow',
        soundscape: { beds: { wind: 0.95, drone: 0.22 }, reverb: 0.1, eventsPerMinute: 1.2 },
        atmosphere: {
            hours: true,
            fog: { color: '#62778f', densityPerMeter: 0.017 },
            sky: { zenithColor: '#14233f', stars: 0.8, clouds: 0.42 },
            // Snow throws nearly as much light back up as falls on it.
            hemisphere: { skyColor: '#7f9cc4', groundColor: '#61758f', intensity: 0.85 },
            sun: { intensity: 1.9, color: '#d3def5' },
            environment: { intensity: 0.08 },
            exposure: 1.05,
            darkness: 0.3,
            reflection: { intensity: 0.4 },
            grade: {
                tint: [0.97, 1, 1.05],
                shade: [0.82, 0.92, 1.08],
                saturation: 0.8,
                contrast: 1.12,
                vignette: 0.7,
            },
            particles: { snow: 1, spindrift: 0.35, dust: 0.06 },
            weather: { wind: 1 },
            snowCover: 1,
            polarAurora: 0.85,
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
