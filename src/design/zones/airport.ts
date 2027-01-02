import type { ZoneDefinition } from '../../types/zones';

/**
 * The airport, at the hour when nothing flies: halls as long as streets, belts that have stopped, boards with nothing on them, and a wall
 * of glass with the field behind it, blue lamps going off into the haze on both sides of a runway. The lights have been turned down
 * for somebody who was going to sleep here.
 */
export const airportZones = {
    airport: {
        label: 'Airport',
        mapColor: '#51708c',
        enclosure: 'indoor',
        ceilingHeight: 6.4,
        wainscotHeight: 0.12,
        form: { trim: 'shadowGap', edgeRadius: 0.02, propEdgeRadius: 0.01 },
        materials: {
            floor: 'galleryGranite',
            ceiling: 'officeSlatCeiling',
            wallLower: 'metalPaint',
            wallUpper: 'plaster',
        },
        finishes: [
            // As it was when flying was an occasion: rust carpet and teak.
            {
                floor: 'officeCarpetTilesRust',
                ceiling: 'officeSlatCeiling',
                wallLower: 'teak',
                wallUpper: 'paintCream',
                grade: { tint: [1.05, 1, 0.9], shade: [0.94, 0.93, 0.9] },
            },
        ],
        edges: { open: 0.3, wide: 0.3, door: 0.2, wall: 0.2 },
        footsteps: 'tile',
        soundscape: { beds: { hum: 0.5, wind: 0.12, drone: 0.14 }, reverb: 0.7, eventsPerMinute: 0.6 },
        atmosphere: {
            fog: { color: '#141b24', densityPerMeter: 0.011 },
            sky: { zenithColor: '#0a0f18', stars: 0.25, clouds: 0.35, share: 1 },
            hemisphere: { skyColor: '#8fa4bc', groundColor: '#2a2d33', intensity: 0.26 },
            sun: { intensity: 0, color: '#cfdcf0' },
            exposure: 1.1,
            darkness: 0.72,
            reflection: { intensity: 0.5 },
            grade: {
                tint: [0.97, 1, 1.05],
                shade: [0.84, 0.94, 1.06],
                saturation: 0.9,
                contrast: 1.08,
                vignette: 0.55,
            },
            particles: { dust: 0.05 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
