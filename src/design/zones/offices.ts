import type { ZoneDefinition } from '../../types/zones';

/** The endless offices: carpet, wallpaper, the hum of fluorescent tubes. */
export const officeZones = {
    office: {
        label: 'Offices',
        mapColor: '#c9b67a',
        enclosure: 'indoor',
        ceilingHeight: 2.85,
        wainscotHeight: 0.12,
        form: { trim: 'skirting', cornerRadius: 0.6, edgeRadius: 0.025, propEdgeRadius: 0.01 },
        materials: { floor: 'carpet', ceiling: 'ceilingTile', wallLower: 'baseboard', wallUpper: 'wallpaper' },
        // Other buildings of the same offices, each under a yellow of its own: green lino under painted block
        // in a sickly yellow-green, carpet tiles under fabric panels in a paler cream, parquet under panelling
        // in honey.
        finishes: [
            {
                floor: 'officeLino',
                ceiling: 'officePlasterCeiling',
                wallLower: 'officeSkirtGrey',
                wallUpper: 'officeBlockGreen',
                grade: { tint: [1.05, 1.03, 0.84], shade: [0.97, 1, 0.62] },
            },
            {
                floor: 'officeCarpetTiles',
                ceiling: 'ceilingTile',
                wallLower: 'officeSkirtGrey',
                wallUpper: 'officeFabricPanel',
                grade: { tint: [1.03, 1.01, 0.9], shade: [0.98, 0.96, 0.8] },
            },
            {
                floor: 'officeParquet',
                ceiling: 'officeSlatCeiling',
                wallLower: 'officeSkirtOak',
                wallUpper: 'officePanelling',
                grade: { tint: [1.08, 0.99, 0.82], shade: [1, 0.86, 0.6] },
            },
        ],
        // Open floors run on into the next now and then, but most wings meet through a door or a gap in a
        // partition, so a floor is a run of places rather than one plain of carpet.
        edges: { open: 0.2, wide: 0.25, door: 0.42, wall: 0.13 },
        footsteps: 'carpet',
        soundscape: { beds: { hum: 1, drone: 0.1 }, reverb: 0.15, eventsPerMinute: 1 },
        atmosphere: {
            fog: { color: '#a89c74', densityPerMeter: 0.028 },
            sky: { zenithColor: '#a89c74', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#fff1c8', groundColor: '#7d7254', intensity: 0.7 },
            sun: { intensity: 0, color: '#fff1dc' },
            environment: { intensity: 0.25 },
            exposure: 1.1,
            reflection: { intensity: 0 },
            // The wallpapered wings sink into mustard in their corners while the ceiling panels stay white.
            grade: { tint: [1.07, 1.03, 0.8], shade: [1, 0.93, 0.56], saturation: 0.9, contrast: 1.02, vignette: 0.5 },
            particles: { dust: 0.12 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
