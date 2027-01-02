import type { ZoneDefinition } from '../../types/zones';

/**
 * A shopping mall on an afternoon when it is open and nobody has come: two storeys of shops either side of a long floor, glass down the
 * middle of the roof, and a grey day coming in through what has settled on it. The palms were real once. Some of the shops have a light on
 * at the back.
 */
export const mallZones = {
    mall: {
        label: 'Shopping Mall',
        mapColor: '#c9967c',
        enclosure: 'indoor',
        ceilingHeight: 8.6,
        wainscotHeight: 0.16,
        form: { trim: 'tiledBase', edgeRadius: 0.02, propEdgeRadius: 0.012 },
        materials: { floor: 'mallTile', ceiling: 'ceilingTile', wallLower: 'mallTeak', wallUpper: 'plaster' },
        finishes: [
            // As one was when it opened: brown quarry tile, oak and a great deal of brass.
            {
                floor: 'mallQuarry',
                ceiling: 'ceilingTile',
                wallLower: 'mallTeak',
                wallUpper: 'paintCream',
                grade: { tint: [1.05, 1, 0.9], shade: [0.96, 0.92, 0.84] },
            },
            // Done over in rose, peach and sea green, in the hope that it would help.
            {
                floor: 'mallTileRose',
                ceiling: 'ceilingTile',
                wallLower: 'mallSeaGreen',
                wallUpper: 'plaster',
                grade: { tint: [1.02, 0.99, 1.01], shade: [0.9, 0.96, 1] },
            },
        ],
        edges: { open: 0.2, wide: 0.3, door: 0.2, wall: 0.3 },
        footsteps: 'tile',
        soundscape: { beds: { hum: 0.32, drone: 0.1, rain: 0.35 }, reverb: 0.75, eventsPerMinute: 0.7 },
        atmosphere: {
            sunShafts: 0.4,
            fog: { color: '#a9afac', densityPerMeter: 0.009 },
            sky: { zenithColor: '#a5b4bd', stars: 0, clouds: 0.8 },
            hemisphere: { skyColor: '#c9d3d6', groundColor: '#5d564c', intensity: 0.75 },
            sun: { intensity: 3.6, color: '#f2efe4' },
            exposure: 1.05,
            darkness: 0.66,
            reflection: { intensity: 0.4 },
            grade: {
                tint: [1, 1, 0.98],
                shade: [0.9, 0.96, 0.96],
                saturation: 0.86,
                contrast: 1.05,
                vignette: 0.45,
            },
            particles: { dust: 0.1 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
