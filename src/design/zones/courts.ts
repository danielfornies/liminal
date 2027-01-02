import type { ZoneDefinition } from '../../types/zones';

/**
 * The open middle of a building, with its own walls on all four sides: a school's playground, a cathedral's cloister, the
 * pool of a hotel. Each room of it is the court of one kind of building (`Archetype.courtOf`), and brings its fronts.
 */
export const courtZones = {
    courtyard: {
        label: 'Courtyards',
        mapColor: '#9aa88a',
        enclosure: 'outdoor',
        ceilingHeight: 11.4,
        wainscotHeight: 0,
        form: { facade: 'court', edgeRadius: 0.03 },
        materials: { floor: 'gardenFlags', ceiling: 'plaster', wallLower: 'limestone', wallUpper: 'limestone' },
        edges: { open: 1 },
        footsteps: 'concrete',
        soundscape: { beds: { rain: 0.7, wind: 0.2 }, reverb: 0.35, eventsPerMinute: 0.8 },
        atmosphere: {
            hours: true,
            fog: { color: '#a9b2b8', densityPerMeter: 0.012 },
            sky: { zenithColor: '#5f7da6', stars: 0.4, clouds: 0.5 },
            hemisphere: { skyColor: '#c6d4e6', groundColor: '#5a564c', intensity: 0.95 },
            sun: { intensity: 3.2, color: '#ffe0b0' },
            environment: { intensity: 0.25 },
            exposure: 1,
            darkness: 0.1,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.01, 1, 0.97],
                shade: [0.9, 0.94, 1],
                saturation: 0.98,
                contrast: 1.08,
                vignette: 0.5,
            },
            particles: { rain: 1.6, leaves: 0.015, dust: 0.03 },
            weather: { wind: 0.35 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
