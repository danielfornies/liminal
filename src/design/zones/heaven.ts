import type { ZoneDefinition } from '../../types/zones';

/**
 * Heaven out of doors: hills thick with flowers under a sky going pink at its edges, pale paths winding over
 * their tops between walls and arches of glossy white; and above them, white stone ways and stairs climbing
 * on over a sea of cloud. Where the mood turns menacing the sky over those ways goes dark: a blood-red aurora
 * hangs over them, storms flash in the cloud below, and their lamps burn red (hell on earth).
 */
export const heavenZones = {
    meadow: {
        label: 'Flower Hills',
        mapColor: '#8fd06a',
        enclosure: 'outdoor',
        // The white walls that stand in the flowers, about twice a body's height.
        ceilingHeight: 4.2,
        wainscotHeight: 0,
        form: { cornerRadius: 1.6, arches: true, edgeRadius: 0.06, propEdgeRadius: 0.04, border: 'flowerbank' },
        materials: { floor: 'heavenLawn', ceiling: 'plaster', wallLower: 'heavenWhite', wallUpper: 'heavenWhite' },
        terrain: { amplitude: 2.8 },
        edges: { open: 0.85, wide: 0.15 },
        footsteps: 'grass',
        soundscape: { beds: { wind: 0.4, rain: 0.4 }, reverb: 0.04, eventsPerMinute: 0.3 },
        atmosphere: {
            hours: true,
            fog: { color: '#f6dcec', densityPerMeter: 0.011 },
            sky: { zenithColor: '#5d8fe6', stars: 0, clouds: 0.75 },
            hemisphere: { skyColor: '#fff2f8', groundColor: '#86b85a', intensity: 1.35 },
            sun: { intensity: 8, color: '#fff0d6' },
            environment: { intensity: 0.45 },
            exposure: 0.8,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.04, 1, 0.98],
                shade: [1.02, 0.9, 1.08],
                saturation: 1.22,
                contrast: 1.02,
                vignette: 0.3,
            },
            // Thistledown and motes of light drifting over the flowers.
            particles: { rain: 0.8, seeds: 0.12, fireflies: 0.03, dust: 0.08 },
            weather: { wind: 0.55 },
        },
    },
    skyway: {
        label: 'Above the Clouds',
        mapColor: '#cfe4ff',
        enclosure: 'outdoor',
        aloft: { land: 'heavenLawn', depth: 200 },
        // Only the glossy white of a wall where a way meets another place it cannot open onto.
        ceilingHeight: 3.2,
        wainscotHeight: 0,
        form: { cornerRadius: 1.2, arches: true, edgeRadius: 0.06, propEdgeRadius: 0.04 },
        materials: { floor: 'skyPaving', ceiling: 'plaster', wallLower: 'heavenWhite', wallUpper: 'heavenWhite' },
        // Half its neighbours left unjoined, so its ways run on in long lines rather than branching at every room.
        edges: { open: 0.5, wall: 0.5 },
        footsteps: 'tile',
        soundscape: { beds: { wind: 0.65, drone: 0.15 }, reverb: 0.02, eventsPerMinute: 0.15 },
        atmosphere: {
            // The horizon glows rose and apricot under a zenith deep enough for a few stars by day.
            fog: { color: '#f2b4c6', densityPerMeter: 0.0011 },
            sky: { zenithColor: '#1c3fc4', stars: 0.35, clouds: 0.26 },
            hemisphere: { skyColor: '#cfdcff', groundColor: '#f7d2e2', intensity: 0.6 },
            sun: { intensity: 6, color: '#ffd9a0' },
            environment: { intensity: 0.35 },
            exposure: 0.52,
            reflection: { intensity: 0.3 },
            grade: {
                tint: [1.03, 1, 0.98],
                shade: [0.9, 0.92, 1.12],
                saturation: 1.28,
                contrast: 1.16,
                vignette: 0.3,
            },
            particles: { dust: 0.1 },
            weather: { wind: 0.8 },
            cloudSea: 1,
        },
    },
    fallenSky: {
        label: 'Hell on Earth',
        mapColor: '#7a1c22',
        enclosure: 'outdoor',
        aloft: { land: 'heavenLawn', depth: 200 },
        ceilingHeight: 3.2,
        wainscotHeight: 0,
        form: { cornerRadius: 1.2, arches: true, edgeRadius: 0.06, propEdgeRadius: 0.04 },
        // A wall where a way meets another place it cannot open onto is a cliff of black rock.
        materials: { floor: 'skyPaving', ceiling: 'plaster', wallLower: 'hellBasalt', wallUpper: 'hellBasalt' },
        edges: { open: 0.5, wall: 0.5 },
        footsteps: 'tile',
        soundscape: { beds: { wind: 0.75, drone: 0.55, fire: 0.08 }, reverb: 0.03, eventsPerMinute: 0.5 },
        atmosphere: {
            fog: { color: '#1e0507', densityPerMeter: 0.0024 },
            sky: { zenithColor: '#050102', stars: 0.4, clouds: 0.08 },
            // Nothing lights the ways but the aurora over them.
            hemisphere: { skyColor: '#ff5a58', groundColor: '#2a0814', intensity: 0.42 },
            sun: { intensity: 0.3, color: '#ff4038' },
            environment: { intensity: 0.2 },
            exposure: 0.75,
            darkness: 0.75,
            reflection: { intensity: 0.35 },
            grade: {
                tint: [1.06, 0.92, 0.9],
                shade: [1, 0.66, 0.66],
                saturation: 1,
                contrast: 1.18,
                vignette: 0.6,
            },
            // Ash and sparks blown up out of the burning below.
            particles: { ash: 0.25, embers: 0.05 },
            weather: { wind: 0.9 },
            cloudSea: 1,
            aurora: 1,
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
