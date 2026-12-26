import type { ZoneDefinition } from '../../types/zones';

/**
 * Places past the edge of town: forest paths under a canopy that never lets the day in, slot canyons cut so
 * deep and narrow that the sky is a seam of light overhead, and the caves beneath them, going down further
 * than anyone has followed them.
 */
export const wildZones = {
    forest: {
        label: 'Forest Paths',
        mapColor: '#2f4a2a',
        enclosure: 'outdoor',
        ceilingHeight: 7,
        wainscotHeight: 1.4,
        form: { edgeRadius: 0.08, crags: { height: [6, 17] } },
        materials: { floor: 'forestFloor', ceiling: 'plaster', wallLower: 'cragRock', wallUpper: 'cragRock' },
        // Pale crags under dry turf, sinking into amber and rust, or blue-black ones under fern, into a deep
        // blue-green. The forest's own shadows are moss.
        finishes: [
            {
                floor: 'forestFloor',
                ceiling: 'plaster',
                wallLower: 'cragPale',
                wallUpper: 'cragPale',
                grade: { tint: [1.03, 0.99, 0.92], shade: [1.02, 0.88, 0.72] },
            },
            {
                floor: 'forestFloor',
                ceiling: 'plaster',
                wallLower: 'cragDark',
                wallUpper: 'cragDark',
                grade: { tint: [0.92, 1.02, 0.97], shade: [0.76, 1, 0.9] },
            },
        ],
        terrain: { amplitude: 1.1 },
        edges: { open: 0.74, wide: 0.17, wall: 0.09 },
        footsteps: 'grass',
        soundscape: { beds: { rain: 0.75, wind: 0.55, drone: 0.3 }, reverb: 0.12, eventsPerMinute: 1.6 },
        atmosphere: {
            fog: { color: '#192017', densityPerMeter: 0.065 },
            sky: { zenithColor: '#10150f', stars: 0, clouds: 1 },
            hemisphere: { skyColor: '#50644a', groundColor: '#1d1a12', intensity: 1.1 },
            sun: { intensity: 0.45, color: '#c7d4ad' },
            sunBreaks: 1,
            environment: { intensity: 0.05 },
            exposure: 1.2,
            // The shade keeps enough light to show the rock and the trunks in it, no more.
            darkness: 0.6,
            reflection: { intensity: 0 },
            grade: { tint: [0.93, 1.02, 0.94], shade: [0.82, 1, 0.8], saturation: 0.68, contrast: 1.12, vignette: 0.8 },
            // Leaves let go by the canopy, and a few fireflies in the dark under it.
            particles: { rain: 1.4, dust: 0.18, leaves: 0.05, fireflies: 0.06, seeds: 0.07 },
            // The canopy breaks the wind: it moves the tops of the trees more than the air on the path.
            weather: { wind: 0.45 },
        },
    },
    canyon: {
        label: 'Narrow Canyons',
        mapColor: '#b4643a',
        enclosure: 'outdoor',
        // Walls of rock so tall the sun reaches the floor only for a moment at midday.
        ceilingHeight: 28,
        wainscotHeight: 0,
        form: { cornerRadius: 2.6, edgeRadius: 0.11, border: 'cliff' },
        materials: { floor: 'canyonSand', ceiling: 'plaster', wallLower: 'canyonRock', wallUpper: 'canyonRock' },
        // The same cliffs in violet and buff sandstone, their shade lavender or a dusty rose. The red rock's own
        // shade is rust.
        finishes: [
            {
                floor: 'canyonSand',
                ceiling: 'plaster',
                wallLower: 'canyonRockViolet',
                wallUpper: 'canyonRockBuff',
                grade: { tint: [1.04, 0.98, 0.95], shade: [0.94, 0.86, 1] },
            },
            {
                floor: 'canyonSand',
                ceiling: 'plaster',
                wallLower: 'canyonRockBuff',
                wallUpper: 'canyonRockViolet',
                grade: { tint: [1.06, 0.97, 0.93], shade: [1, 0.86, 0.88] },
            },
        ],
        terrain: { amplitude: 0.5 },
        // The canyon runs on through slots in the rock, and only rarely opens out.
        edges: { wide: 0.62, door: 0.2, open: 0.08, wall: 0.1 },
        footsteps: 'sand',
        soundscape: { beds: { rain: 0.55, wind: 0.75, drone: 0.15 }, reverb: 0.6, eventsPerMinute: 0.9 },
        atmosphere: {
            fog: { color: '#c08a60', densityPerMeter: 0.011 },
            sky: { zenithColor: '#3f74b4', stars: 0, clouds: 0.12, share: 0.05 },
            // The shade between the walls is lit by sun glancing off the sandstone above, warm and growing
            // fainter towards the sand (`skyRim` in the canyon's rooms).
            hemisphere: { skyColor: '#f6b47c', groundColor: '#9a5630', intensity: 0.95 },
            sun: { intensity: 6, color: '#ffe0b4' },
            environment: { intensity: 0.25 },
            exposure: 1,
            darkness: 0.35,
            reflection: { intensity: 0 },
            grade: { tint: [1.07, 0.98, 0.9], shade: [1, 0.9, 0.8], saturation: 1, contrast: 1.12, vignette: 0.55 },
            particles: { rain: 1.2, dust: 0.22, sand: 0.1, veils: 0.12 },
            // Funnelled between the walls, the wind blows hard down the slot.
            weather: { wind: 0.65, heat: 0.15 },
        },
    },
    cave: {
        label: 'Caves',
        mapColor: '#40382f',
        enclosure: 'indoor',
        ceilingHeight: 9,
        wainscotHeight: 0,
        // Rock curves into rock: no corner, no edge where a wall meets the roof or the floor.
        form: { cornerRadius: 3.2, ceilingCove: 2.6, floorCove: 0.8, edgeRadius: 0.11 },
        materials: { floor: 'caveFloor', ceiling: 'caveRock', wallLower: 'caveRockWet', wallUpper: 'caveRock' },
        // Banded limestone, going a cold grey-blue in the dark, or dark blocky basalt, blue-black. The caves'
        // own rock sinks into earth brown.
        finishes: [
            {
                floor: 'caveFloor',
                ceiling: 'caveLimestone',
                wallLower: 'caveLimestone',
                wallUpper: 'caveLimestone',
                grade: { tint: [0.99, 1, 1.01], shade: [0.88, 0.94, 1] },
            },
            {
                floor: 'caveFloor',
                ceiling: 'caveBasalt',
                wallLower: 'caveBasalt',
                wallUpper: 'caveBasalt',
                grade: { tint: [0.97, 0.99, 1.03], shade: [0.82, 0.88, 1] },
            },
        ],
        // Caverns give onto one another through gaps in the rock, or squeeze down to a crawl.
        edges: { wide: 0.5, door: 0.2, open: 0.15, wall: 0.15 },
        footsteps: 'gravel',
        soundscape: { beds: { water: 0.3, drone: 0.55, wind: 0.12 }, reverb: 1, eventsPerMinute: 1.4 },
        atmosphere: {
            fog: { color: '#0f0e0c', densityPerMeter: 0.05 },
            sky: { zenithColor: '#0a0908', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#5a5048', groundColor: '#0a0807', intensity: 0.16 },
            // Only where the roof has fallen in does the day reach down.
            sun: { intensity: 1.6, color: '#dce8ff' },
            environment: { intensity: 0.03 },
            exposure: 1.25,
            darkness: 0.95,
            reflection: { intensity: 0.35 },
            grade: { tint: [1, 0.98, 0.95], shade: [1, 0.92, 0.82], saturation: 0.72, contrast: 1.15, vignette: 0.85 },
            particles: { dust: 0.12, drips: 0.5 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
