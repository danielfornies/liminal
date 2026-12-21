import type { ZoneDefinition } from '../../types/zones';

/**
 * An art gallery closed for the night, or for good: white rooms with one thing in each, salons hung to the
 * ceiling with old masters, halls of marble and bronze, and halls of contemporary work too big to have come
 * in through any door. The light is even and comes from nowhere, and the floors give back every step.
 */
export const artZones = {
    gallery: {
        label: 'Art Gallery',
        mapColor: '#e8e4da',
        enclosure: 'indoor',
        ceilingHeight: 6,
        wainscotHeight: 0.1,
        // The white cube: every edge cut clean, every wall plain.
        form: { trim: 'shadowGap', edgeRadius: 0.01, propEdgeRadius: 0.008 },
        materials: {
            floor: 'galleryOak',
            ceiling: 'galleryCeiling',
            wallLower: 'galleryGrey',
            wallUpper: 'galleryWhite',
        },
        // A museum's old wings of dark boards under claret or green silk, and contemporary halls of grey resin
        // and grey walls.
        finishes: [
            {
                floor: 'galleryDarkOak',
                ceiling: 'galleryCeiling',
                wallLower: 'galleryDarkOak',
                wallUpper: 'gallerySalonRed',
                grade: { tint: [1.04, 0.99, 0.94], shade: [1, 0.86, 0.82] },
            },
            {
                floor: 'galleryDarkOak',
                ceiling: 'galleryCeiling',
                wallLower: 'galleryDarkOak',
                wallUpper: 'gallerySalonGreen',
                grade: { tint: [1.02, 1, 0.94], shade: [0.88, 0.96, 0.88] },
            },
            {
                floor: 'galleryResin',
                ceiling: 'galleryCeiling',
                wallLower: 'galleryGrey',
                wallUpper: 'galleryGrey',
                grade: { tint: [0.99, 1, 1.02], shade: [0.94, 0.96, 1] },
            },
        ],
        // One room gives onto the next through a wide opening, as a gallery is walked; a door is rare.
        edges: { wide: 0.5, open: 0.2, door: 0.15, wall: 0.15 },
        footsteps: 'wood',
        soundscape: { beds: { hum: 0.15, drone: 0.2 }, reverb: 0.7, eventsPerMinute: 0.6 },
        atmosphere: {
            fog: { color: '#d8d6d0', densityPerMeter: 0.004 },
            sky: { zenithColor: '#e4e2dc', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#ffffff', groundColor: '#a09c94', intensity: 0.75 },
            sun: { intensity: 4, color: '#fffaf0' },
            environment: { intensity: 0.45 },
            exposure: 0.95,
            darkness: 0.35,
            reflection: { intensity: 0.5 },
            grade: { tint: [1, 1, 1], shade: [0.96, 0.96, 0.98], saturation: 1, contrast: 1.04, vignette: 0.4 },
            particles: { dust: 0.15 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
