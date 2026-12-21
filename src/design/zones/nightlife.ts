import type { ZoneDefinition } from '../../types/zones';

/**
 * A club that never closes and has no one in it: black rooms that throb with a beat from somewhere else,
 * corridors that double back, and halls so big the lasers lose themselves in the haze over a floor of
 * figures frozen mid-dance.
 */
export const nightlifeZones = {
    club: {
        label: 'Nightclub',
        mapColor: '#6a1f8a',
        enclosure: 'indoor',
        ceilingHeight: 6,
        wainscotHeight: 1.2,
        form: { trim: 'shadowGap', cornerRadius: 0.3, edgeRadius: 0.02 },
        materials: { floor: 'clubFloor', ceiling: 'clubBlack', wallLower: 'clubBlack', wallUpper: 'clubBlack' },
        // A warehouse rave of raw brick and board-marked concrete, and a plush eighties club of plum velvet.
        // The rest are an old arcade the club took over: its grimy or pink tile still round the foot of the
        // walls, raw brick or stained concrete above, and rusted sheet where the warehouse shows through.
        finishes: [
            {
                floor: 'clubSlab',
                ceiling: 'clubSlab',
                wallLower: 'clubBrick',
                wallUpper: 'clubBrick',
                grade: { tint: [1.02, 0.98, 0.96], shade: [1, 0.82, 0.8] },
            },
            {
                floor: 'clubCarpet',
                ceiling: 'clubBlack',
                wallLower: 'clubVelvet',
                wallUpper: 'clubVelvet',
                grade: { tint: [1.04, 0.94, 1.04], shade: [1.1, 0.74, 1] },
            },
            {
                floor: 'arcadeTerrazzo',
                ceiling: 'clubBlack',
                wallLower: 'grimeTileWall',
                wallUpper: 'clubBrick',
                grade: { tint: [1.02, 0.96, 1], shade: [1, 0.8, 0.9] },
            },
            {
                floor: 'clubSlab',
                ceiling: 'clubSlab',
                wallLower: 'pinkTile',
                wallUpper: 'streakedDark',
                grade: { tint: [1.04, 0.95, 1.03], shade: [1.05, 0.78, 0.98] },
            },
            {
                floor: 'clubSlab',
                ceiling: 'clubBlack',
                wallLower: 'corrugatedRust',
                wallUpper: 'clubBrick',
                grade: { tint: [1.05, 0.97, 0.92], shade: [1.04, 0.82, 0.72] },
            },
        ],
        edges: { door: 0.45, wide: 0.3, open: 0.1, wall: 0.15 },
        footsteps: 'concrete',
        soundscape: { beds: { hum: 0.3, drone: 0.35, buzz: 0.1, techno: 1 }, reverb: 0.55, eventsPerMinute: 1.4 },
        atmosphere: {
            fog: { color: '#120a1c', densityPerMeter: 0.04 },
            sky: { zenithColor: '#0a0610', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#6a40a0', groundColor: '#08040c', intensity: 0.18 },
            sun: { intensity: 0, color: '#ffffff' },
            environment: { intensity: 0.05 },
            exposure: 1.15,
            darkness: 0.95,
            reflection: { intensity: 0.5 },
            grade: { tint: [1, 0.95, 1.08], shade: [0.9, 0.78, 1.1], saturation: 1.15, contrast: 1.18, vignette: 0.75 },
            particles: { dust: 0.2, vapour: 0.25 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
