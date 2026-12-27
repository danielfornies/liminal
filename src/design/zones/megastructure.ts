import type { ZoneDefinition } from '../../types/zones';

/**
 * The megastructure: built by no one, for no one, and still being built. Concrete and steel go on in every
 * direction at a scale no person was meant for: halls thirty metres and more to a ceiling lost in the haze,
 * floors stacked over voids too deep to see the bottom of, chunk after chunk open into one another, cables
 * hanging through all of it. Seams of cold light are cut into its parapets, pylons and stairs, and the only
 * other light is the bulbs left burning in its depths. Its shadows are the blue of cold steel. Where a hall
 * opens up, its storeys and pylons go on overhead and underfoot, out past the last hall, into the haze.
 */
export const megastructureZones = {
    megastructure: {
        label: 'Megastructure',
        mapColor: '#4d5559',
        enclosure: 'indoor',
        ceilingHeight: 30,
        wainscotHeight: 3.6,
        // Its walls rake in over the halls from far overhead, held by buttresses slit with cold light.
        form: { lean: { shape: 'straight', rise: 20, reach: 4.5 }, order: 'buttressed' },
        materials: { floor: 'megaFloor', ceiling: 'megaConcrete', wallLower: 'megaPanel', wallUpper: 'megaConcrete' },
        finishes: [
            // A works of riveted plate and tread steel, rusting where the water gets in, its shadows rust.
            {
                floor: 'megaPlate',
                ceiling: 'megaStained',
                wallLower: 'megaRivetedPlate',
                wallUpper: 'megaFluted',
                grade: { tint: [1, 0.99, 0.96], shade: [1, 0.88, 0.76] },
            },
            // A pale sanatorium of the structure: tile and bleached slab, no one's idea of a place to live, its
            // shadows a hospital green.
            {
                floor: 'megaPaleFloor',
                ceiling: 'megaPaleConcrete',
                wallLower: 'megaGreenTile',
                wallUpper: 'megaPaleConcrete',
                grade: { tint: [0.98, 1.02, 1], shade: [0.88, 1, 0.92] },
            },
        ],
        edges: { open: 0.55, wide: 0.33, door: 0.07, wall: 0.05 },
        footsteps: 'concrete',
        // Its own weight, low down, and long quiets over it: nothing in the middle of hearing holds on.
        soundscape: { beds: { hum: 0.1, wind: 0.4, drone: 0.65 }, reverb: 1, eventsPerMinute: 1.5 },
        atmosphere: {
            fog: { color: '#434e56', densityPerMeter: 0.0125 },
            sky: { zenithColor: '#4b5054', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#87939b', groundColor: '#25282a', intensity: 0.3 },
            sun: { intensity: 3.2, color: '#e4eef4' },
            environment: { intensity: 0.1 },
            exposure: 1.05,
            // Dark, though never so dark that a hall is lost altogether past its last lamp.
            darkness: 0.68,
            reflection: { intensity: 0.2 },
            grade: { tint: [0.95, 1, 1.04], shade: [0.86, 0.94, 1], saturation: 0.5, contrast: 1.14, vignette: 0.65 },
            particles: { dust: 0.22, ash: 0.04 },
            beyond: 1,
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
