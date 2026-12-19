import type { ZoneDefinition } from '../../types/zones';

/**
 * The megastructure: built by no one, for no one, and still being built. Concrete and steel go on in every
 * direction, floors stacked over voids too deep to see the bottom of, cables hanging through all of it,
 * and the only light is the cold one left burning in its depths.
 */
export const megastructureZones = {
    megastructure: {
        label: 'Megastructure',
        mapColor: '#4d5559',
        enclosure: 'indoor',
        ceilingHeight: 12,
        wainscotHeight: 3.6,
        materials: { floor: 'megaFloor', ceiling: 'megaConcrete', wallLower: 'megaPanel', wallUpper: 'megaConcrete' },
        finishes: [
            // A works of riveted plate and tread steel, rusting where the water gets in.
            { floor: 'megaPlate', ceiling: 'megaStained', wallLower: 'megaRivetedPlate', wallUpper: 'megaFluted' },
            // A pale sanatorium of the structure: tile and bleached slab, no one's idea of a place to live.
            {
                floor: 'megaPaleFloor',
                ceiling: 'megaPaleConcrete',
                wallLower: 'megaGreenTile',
                wallUpper: 'megaPaleConcrete',
            },
        ],
        edges: { open: 0.3, wide: 0.45, door: 0.15, wall: 0.1 },
        footsteps: 'concrete',
        soundscape: { beds: { hum: 0.3, wind: 0.4, drone: 0.65 }, reverb: 1, eventsPerMinute: 1.5 },
        atmosphere: {
            fog: { color: '#444c51', densityPerMeter: 0.022 },
            sky: { zenithColor: '#4b5054', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#87939b', groundColor: '#25282a', intensity: 0.3 },
            sun: { intensity: 3.2, color: '#e4eef4' },
            environment: { intensity: 0.1 },
            exposure: 1.05,
            darkness: 0.8,
            reflection: { intensity: 0.2 },
            grade: { tint: [0.95, 1, 1.04], saturation: 0.5, contrast: 1.14, vignette: 0.65 },
            particles: { dust: 0.22, ash: 0.04 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
