import type { ZoneDefinition } from '../../types/zones';

/**
 * The metro: tunnels of iron rings that go on under the city, one long slow bend after another, and stations nobody waits
 * in. The lamps are on, the doors in the walls open, and there is a wind along the line now and then as if something were
 * coming. Further in, whoever was left down here has lived in it, and has gone too.
 */
export const metroZones = {
    metro: {
        label: 'Metro',
        mapColor: '#8c4038',
        enclosure: 'indoor',
        ceilingHeight: 4.4,
        wainscotHeight: 1.25,
        form: { cornerRadius: 0.5, ceilingCove: 0.7, trim: 'tiledBase', edgeRadius: 0.05 },
        materials: {
            floor: 'metroPaving',
            ceiling: 'creamPaint',
            wallLower: 'metroTileRed',
            wallUpper: 'metroTile',
        },
        finishes: [
            {
                floor: 'metroPaving',
                ceiling: 'creamPaint',
                wallLower: 'metroTileGreen',
                wallUpper: 'metroTile',
                grade: { tint: [0.97, 1.02, 0.95], shade: [0.88, 1, 0.9] },
            },
            // Given up, and lived in: soot, damp and firelight.
            {
                floor: 'grimeConcrete',
                ceiling: 'streakedDark',
                wallLower: 'metroTileBlack',
                wallUpper: 'metroTileBlack',
                grade: { tint: [1.04, 0.99, 0.86], shade: [0.88, 0.94, 0.8] },
            },
            // After a city by the sea: white tile, terrazzo, bare concrete, and a dado of broken mosaic.
            {
                floor: 'schoolTerrazzo',
                ceiling: 'panelConcrete',
                wallLower: 'metroShards',
                wallUpper: 'metroTileWhite',
                grade: { tint: [1.03, 1, 0.95], shade: [0.93, 0.97, 1] },
            },
            // As they are built now: granite, white panels to over a head, and concrete as it came out of its moulds.
            {
                floor: 'galleryGranite',
                ceiling: 'panelConcrete',
                wallLower: 'stationPanel',
                wallUpper: 'panelConcrete',
                grade: { tint: [0.97, 1, 1.05], shade: [0.9, 0.97, 1.05] },
            },
        ],
        // Between lines a door, or a wall. What runs on open is laid by the lines themselves (`metroLines.ts`).
        edges: { door: 0.74, wall: 0.26 },
        footsteps: 'concrete',
        soundscape: { beds: { drone: 0.45, wind: 0.3, hum: 0.22, water: 0.06 }, reverb: 0.85, eventsPerMinute: 1.7 },
        atmosphere: {
            fog: { color: '#14130f', densityPerMeter: 0.03 },
            sky: { zenithColor: '#0c0b09', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#8a8472', groundColor: '#1a1713', intensity: 0.16 },
            sun: { intensity: 0, color: '#dfe6ef' },
            exposure: 1.05,
            darkness: 0.92,
            reflection: { intensity: 0.4 },
            grade: {
                tint: [1.02, 1, 0.93],
                shade: [0.92, 0.94, 0.88],
                saturation: 0.88,
                contrast: 1.1,
                vignette: 0.7,
            },
            particles: { dust: 0.14 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
