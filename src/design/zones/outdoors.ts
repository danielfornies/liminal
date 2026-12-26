import type { ZoneDefinition } from '../../types/zones';

/** Open ground under the sky: empty urban lots between panel blocks, and a desert of dunes and ruins. */
export const outdoorZones = {
    field: {
        label: 'Empty Lots',
        mapColor: '#7d9a5a',
        enclosure: 'outdoor',
        ceilingHeight: 9,
        wainscotHeight: 0,
        form: { cornerRadius: 2.4, facade: 'estate', edgeRadius: 0.02 },
        materials: { floor: 'grass', ceiling: 'plaster', wallLower: 'panelConcrete', wallUpper: 'panelConcrete' },
        // The blocks that wall the lots in: pebbledash under a cold grey-blue, or old brick under a warm brown.
        // The panel blocks' own lots sink into an overcast grey-green.
        finishes: [
            {
                floor: 'grass',
                ceiling: 'plaster',
                wallLower: 'fieldRender',
                wallUpper: 'fieldRender',
                grade: { tint: [0.98, 0.99, 1.01], shade: [0.88, 0.93, 1] },
            },
            {
                floor: 'grass',
                ceiling: 'plaster',
                wallLower: 'fieldBrick',
                wallUpper: 'fieldBrick',
                grade: { tint: [1.02, 0.99, 0.95], shade: [1, 0.9, 0.82] },
            },
        ],
        terrain: { amplitude: 0.7 },
        edges: { open: 0.9, wide: 0.1 },
        footsteps: 'grass',
        soundscape: { beds: { rain: 0.7, wind: 0.7, city: 0.25, drone: 0.2 }, reverb: 0.05, eventsPerMinute: 0.8 },
        atmosphere: {
            hours: true,
            fog: { color: '#8f9496', densityPerMeter: 0.03 },
            sky: { zenithColor: '#59646e', stars: 0, clouds: 0.8 },
            hemisphere: { skyColor: '#b8c0c6', groundColor: '#4a4a3a', intensity: 0.9 },
            sun: { intensity: 1.2, color: '#ffd6b0' },
            environment: { intensity: 0.25 },
            exposure: 1,
            darkness: 0.15,
            reflection: { intensity: 0 },
            grade: { tint: [1, 0.99, 0.97], shade: [0.9, 0.97, 0.9], saturation: 0.75, contrast: 1, vignette: 0.5 },
            // Dead leaves and litter tumbling across the lots in the gusts.
            particles: { rain: 1.8, dust: 0.05, leaves: 0.025, seeds: 0.05, veils: 0.08 },
            weather: { wind: 1 },
        },
    },
    desert: {
        label: 'Desert',
        mapColor: '#d8b06a',
        enclosure: 'outdoor',
        ceilingHeight: 7,
        wainscotHeight: 0,
        form: { cornerRadius: 3, arches: true, facade: 'souk', edgeRadius: 0.11 },
        materials: { floor: 'sand', ceiling: 'plaster', wallLower: 'sandstone', wallUpper: 'sandstone' },
        // Mud walls, whitewashed or brown, their shade gone rust, or the crust of a salt flat, its shade gone
        // a cold blue. The dunes' own shade is ochre.
        finishes: [
            {
                floor: 'sand',
                ceiling: 'plaster',
                wallLower: 'adobe',
                wallUpper: 'adobeWhite',
                grade: { tint: [1.05, 0.99, 0.92], shade: [1.02, 0.84, 0.74] },
            },
            {
                floor: 'sand',
                ceiling: 'plaster',
                wallLower: 'saltCrust',
                wallUpper: 'saltCrust',
                grade: { tint: [1, 1, 1.02], shade: [0.86, 0.94, 1.05] },
            },
        ],
        terrain: { amplitude: 0.9, erg: true },
        edges: { open: 1 },
        footsteps: 'sand',
        soundscape: { beds: { rain: 0.5, wind: 0.9, drone: 0.1 }, reverb: 0.02, eventsPerMinute: 0.5 },
        atmosphere: {
            hours: true,
            fog: { color: '#e3c9a0', densityPerMeter: 0.0125 },
            sky: { zenithColor: '#3f78c4', stars: 0, clouds: 0.3 },
            hemisphere: { skyColor: '#cfe2ff', groundColor: '#b08a5a', intensity: 1.3 },
            sun: { intensity: 9, color: '#fff0d2' },
            environment: { intensity: 0.35 },
            exposure: 0.72,
            reflection: { intensity: 0 },
            grade: { tint: [1.04, 1, 0.94], shade: [1, 0.9, 0.76], saturation: 1, contrast: 1.06, vignette: 0.4 },
            particles: { rain: 1.2, sand: 0.4, veils: 0.3, dust: 0.12 },
            weather: { wind: 1, heat: 1 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
