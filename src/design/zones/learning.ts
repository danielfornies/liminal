import type { ZoneDefinition } from '../../types/zones';

/**
 * A school after the last bell, every school at once: the infants' wing in cream and sky blue, an old
 * grammar school of parquet and dark panelling, and a university of terrazzo and raw concrete. Corridors of
 * lockers, classrooms with the chairs up on the desks, a gym, a dinner hall, lecture theatres and a quad
 * under the open sky, all lit by tubes that hum.
 */
export const learningZones = {
    school: {
        label: 'School',
        mapColor: '#c98f4a',
        enclosure: 'indoor',
        ceilingHeight: 3.3,
        wainscotHeight: 1.3,
        form: { trim: 'vinylBase', cornerRadius: 0.3, edgeRadius: 0.02, propEdgeRadius: 0.01 },
        materials: {
            floor: 'schoolVinyl',
            ceiling: 'schoolCeiling',
            wallLower: 'schoolDadoGreen',
            wallUpper: 'schoolBlockCream',
        },
        // An infants' wing in sky blue over primary-coloured tiles, an old school of parquet under panelling
        // and distemper gone honey in the shadows, a university of terrazzo between concrete walls, and three new primary schools of smooth plaster over a bright dado.
        finishes: [
            {
                floor: 'schoolVinylPrimary',
                ceiling: 'schoolCeiling',
                wallLower: 'schoolBlockSky',
                wallUpper: 'schoolBlockSky',
                grade: { tint: [1, 1.02, 1.04], shade: [0.9, 0.98, 1.04] },
            },
            {
                floor: 'officeParquet',
                ceiling: 'schoolDistemper',
                wallLower: 'officePanelling',
                wallUpper: 'schoolDistemper',
                grade: { tint: [1.06, 1, 0.88], shade: [1, 0.88, 0.68] },
            },
            {
                floor: 'schoolTerrazzo',
                ceiling: 'boardConcrete',
                wallLower: 'schoolDadoOchre',
                wallUpper: 'boardConcrete',
                grade: { tint: [1, 1, 0.98], shade: [0.94, 0.94, 0.9] },
            },
            {
                floor: 'schoolCarpetPurple',
                ceiling: 'schoolCeiling',
                wallLower: 'schoolDadoOrange',
                wallUpper: 'schoolPlasterWhite',
                grade: { tint: [1.03, 1.02, 1], shade: [1, 0.97, 0.96] },
            },
            {
                floor: 'schoolCarpetGrey',
                ceiling: 'schoolCeiling',
                wallLower: 'schoolDadoBlue',
                wallUpper: 'schoolPlasterWhite',
                grade: { tint: [1, 1.02, 1.04], shade: [0.95, 0.98, 1.02] },
            },
            {
                floor: 'schoolLinoOrange',
                ceiling: 'schoolCeiling',
                wallLower: 'schoolDadoYellow',
                wallUpper: 'schoolPlasterWhite',
                grade: { tint: [1.04, 1.02, 0.97], shade: [1, 0.96, 0.9] },
            },
        ],
        // Classrooms open off corridors through doors, and a corridor runs on into the next or opens wide into
        // a hall.
        edges: { door: 0.68, wide: 0.1, open: 0.04, wall: 0.18 },
        // Between two school chunks a door opens at the middle of the edge, where every corridor runs.
        centredDoorWidth: 2.2,
        footsteps: 'tile',
        soundscape: { beds: { hum: 0.75, drone: 0.12 }, reverb: 0.4, eventsPerMinute: 1.1 },
        atmosphere: {
            fog: { color: '#b4b29c', densityPerMeter: 0.022 },
            sky: { zenithColor: '#b4b29c', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#f4f6ea', groundColor: '#7a7460', intensity: 0.7 },
            sun: { intensity: 3, color: '#fff6e4' },
            environment: { intensity: 0.3 },
            exposure: 1.05,
            darkness: 0.5,
            reflection: { intensity: 0.2 },
            // Under the tubes the shadows go a faint institutional green.
            grade: {
                tint: [1.02, 1.03, 0.94],
                shade: [0.94, 1, 0.84],
                saturation: 0.92,
                contrast: 1.04,
                vignette: 0.5,
            },
            particles: { dust: 0.2 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
