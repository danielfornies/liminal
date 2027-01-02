import type { ZoneDefinition } from '../../types/zones';

/**
 * The convent on the cliff: a house of friars that is a very good hotel now, or was, on ledges cut in a wall of pale rock
 * high over the sea. Colonnades under leaves, lemons on terraces, a church, a ruin with armchairs set out in it, and paths
 * that wind from one to the next. It is a bright winter noon, everything is laid out, and nobody has come down.
 */
export const cliffZones = {
    cliffTerraces: {
        label: 'The Convent on the Cliff',
        mapColor: '#d9b36a',
        enclosure: 'outdoor',
        ceilingHeight: 7.5,
        wainscotHeight: 0,
        form: { facade: 'souk', edgeRadius: 0.05, crags: { height: [6, 15] }, border: 'terraceRail' },
        materials: { floor: 'grass', ceiling: 'plaster', wallLower: 'cragPale', wallUpper: 'cragPale' },
        terrain: { amplitude: 0 },
        edges: { open: 0.6, wide: 0.2, door: 0.02, wall: 0.18 },
        footsteps: 'gravel',
        soundscape: { beds: { rain: 0.6, wind: 0.36, water: 0.14 }, reverb: 0.12, eventsPerMinute: 0.6 },
        atmosphere: {
            hours: true,
            fog: { color: '#c3d6ea', densityPerMeter: 0.0055 },
            sky: { zenithColor: '#2a62b8', stars: 0, clouds: 0.34 },
            hemisphere: { skyColor: '#bcd6f7', groundColor: '#a8946c', intensity: 0.92 },
            sun: { intensity: 6.6, color: '#ffe6bd' },
            environment: { intensity: 0.25 },
            exposure: 1.3,
            darkness: 0,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.03, 1, 0.96],
                shade: [0.93, 0.96, 1.03],
                saturation: 1.14,
                contrast: 1.1,
                vignette: 0.26,
            },
            particles: { rain: 1.2, seeds: 0.05, dust: 0.03 },
            weather: { wind: 0.5 },
            // Whatever grows over the ways cuts the noon into beams.
            sunShafts: 0.035,
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
