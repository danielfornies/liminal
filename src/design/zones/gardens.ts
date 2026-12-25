import type { ZoneDefinition } from '../../types/zones';

/**
 * The botanical gardens, where it is always the last gold hour of an evening: iron and glass kept warm and wet, and round
 * the glasshouses a Japanese garden under the open sky. Everything in them is alive but whoever tended it.
 */
export const gardenZones = {
    winterGarden: {
        label: 'Botanical Gardens',
        mapColor: '#4f8f5a',
        enclosure: 'indoor',
        ceilingHeight: 9,
        wainscotHeight: 0.9,
        materials: {
            floor: 'gardenFlags',
            ceiling: 'gardenIron',
            wallLower: 'yellowBrick',
            wallUpper: 'hothouseGlass',
        },
        // Red brick under the glass, on the far side of the gardens.
        finishes: [
            {
                floor: 'gardenFlags',
                ceiling: 'gardenIron',
                wallLower: 'brickRed',
                wallUpper: 'hothouseGlass',
            },
        ],
        // Each house keeps its own air, so few stand open to the next.
        edges: { open: 0.08, wide: 0.5, door: 0.26, wall: 0.16 },
        footsteps: 'concrete',
        soundscape: { beds: { rain: 0.3, drone: 0.08 }, reverb: 0.4, eventsPerMinute: 1 },
        // The sun low and gold through all the glass, and the air so wet that it hangs there in shafts.
        atmosphere: {
            hours: 'gold',
            sunShafts: 0.75,
            fog: { color: '#f0a466', densityPerMeter: 0.0035 },
            sky: { zenithColor: '#7a78b4', stars: 0, clouds: 0.35 },
            hemisphere: { skyColor: '#a8a8d8', groundColor: '#4c4a34', intensity: 0.95 },
            sun: { intensity: 8.5, color: '#ff9c46' },
            environment: { intensity: 0.2 },
            exposure: 1.1,
            darkness: 0.2,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.03, 1, 0.95],
                shade: [0.9, 0.94, 0.98],
                saturation: 1.2,
                contrast: 1.16,
                vignette: 0.4,
            },
            particles: { dust: 0.04, vapour: 0.16 },
        },
    },
    japaneseGarden: {
        label: 'Japanese Garden',
        mapColor: '#b8452f',
        enclosure: 'outdoor',
        ceilingHeight: 8,
        wainscotHeight: 0,
        form: { cornerRadius: 1, facade: 'garden', edgeRadius: 0.02 },
        // Where nothing of the garden shuts it in, bamboo does, over the top of its white wall.
        materials: { floor: 'gardenMoss', ceiling: 'plaster', wallLower: 'bambooThicket', wallUpper: 'bambooThicket' },
        edges: { open: 0.8, wide: 0.12, wall: 0.08 },
        footsteps: 'grass',
        soundscape: { beds: { rain: 0.6, wind: 0.35, drone: 0.05 }, reverb: 0.05, eventsPerMinute: 0.5 },
        // The same evening out of doors, the air under the trees thick enough to hold the sun.
        atmosphere: {
            hours: 'gold',
            sunShafts: 0.4,
            fog: { color: '#f0a060', densityPerMeter: 0.0045 },
            sky: { zenithColor: '#5570c0', stars: 0, clouds: 0.4 },
            hemisphere: { skyColor: '#c4c8e4', groundColor: '#5c5236', intensity: 0.85 },
            sun: { intensity: 5.5, color: '#ffc48a' },
            environment: { intensity: 0.25 },
            exposure: 1.05,
            darkness: 0.1,
            reflection: { intensity: 0.75 },
            grade: {
                tint: [1.03, 1, 0.96],
                shade: [0.92, 0.94, 1],
                saturation: 1.15,
                contrast: 1.12,
                vignette: 0.35,
            },
            particles: { rain: 1.2, dust: 0.04, mapleLeaves: 0.06 },
            weather: { wind: 0.3 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
