import type { ZoneDefinition } from '../../types/zones';

/**
 * A furniture store after closing: room sets that nobody lives in, one after another along a path marked
 * on the floor, a warehouse of flat-packed boxes, and the hum of the lights left on overnight.
 */
export const storeZones = {
    furnitureStore: {
        label: 'Furniture Store',
        mapColor: '#d0a04a',
        enclosure: 'indoor',
        ceilingHeight: 4.6,
        wainscotHeight: 0.1,
        form: { cornerRadius: 0.4 },
        materials: { floor: 'showroomFloor', ceiling: 'darkPaint', wallLower: 'baseboard', wallUpper: 'showroomWall' },
        // Done out in oak boards and whitewashed brick, in terrazzo and kitchen tile, in grey boards and plaster.
        finishes: [
            { floor: 'storeOakFloor', ceiling: 'darkPaint', wallLower: 'storeSkirtOak', wallUpper: 'storeWhiteBrick' },
            {
                floor: 'storeTerrazzo',
                ceiling: 'storeCeilingBoard',
                wallLower: 'storeSkirtGrey',
                wallUpper: 'storeSageTile',
            },
            {
                floor: 'storeGreyFloor',
                ceiling: 'storeCeilingBoard',
                wallLower: 'storeSkirtGrey',
                wallUpper: 'storeMustardTile',
            },
        ],
        edges: { open: 0.4, wide: 0.4, door: 0.1, wall: 0.1 },
        footsteps: 'tile',
        soundscape: { beds: { hum: 0.7, drone: 0.12 }, reverb: 0.35, eventsPerMinute: 0.8 },
        atmosphere: {
            fog: { color: '#c4c0b6', densityPerMeter: 0.02 },
            sky: { zenithColor: '#c4c0b6', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#fff8ea', groundColor: '#857f74', intensity: 0.8 },
            sun: { intensity: 0, color: '#fff1dc' },
            environment: { intensity: 0.3 },
            exposure: 1.05,
            reflection: { intensity: 0.35 },
            grade: { tint: [1.01, 1, 0.97], saturation: 0.85, contrast: 1, vignette: 0.45 },
            particles: { dust: 0.08 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
