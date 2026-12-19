import type { ZoneDefinition } from '../../types/zones';

/**
 * Places past the edge of town: forest paths under a canopy that never lets the day in, a fairground
 * left to the weather at dusk, its rides stopped and its bulbs dead, slot canyons cut so deep and narrow
 * that the sky is a seam of light overhead, and the caves beneath them, going down further than anyone
 * has followed them.
 */
export const wildZones = {
    forest: {
        label: 'Forest Paths',
        mapColor: '#2f4a2a',
        enclosure: 'outdoor',
        ceilingHeight: 7,
        wainscotHeight: 1.4,
        form: { cornerRadius: 3.2, edgeRadius: 0.08 },
        materials: { floor: 'forestFloor', ceiling: 'plaster', wallLower: 'mossStone', wallUpper: 'forestThicket' },
        // Birch trunks packed shoulder to shoulder under autumn leaf, sinking into amber and rust, or a bank
        // of roots under fern, into a deep blue-green. The forest's own shadows are moss.
        finishes: [
            {
                floor: 'forestFloor',
                ceiling: 'plaster',
                wallLower: 'birchWall',
                wallUpper: 'thicketAutumn',
                grade: { tint: [1.03, 0.99, 0.92], shade: [1.02, 0.88, 0.72] },
            },
            {
                floor: 'forestFloor',
                ceiling: 'plaster',
                wallLower: 'rootBank',
                wallUpper: 'thicketFern',
                grade: { tint: [0.92, 1.02, 0.97], shade: [0.76, 1, 0.9] },
            },
        ],
        terrain: { amplitude: 1.1 },
        edges: { open: 0.9, wide: 0.1 },
        footsteps: 'grass',
        soundscape: { beds: { rain: 0.75, wind: 0.55, drone: 0.3 }, reverb: 0.12, eventsPerMinute: 1.6 },
        atmosphere: {
            fog: { color: '#192017', densityPerMeter: 0.065 },
            sky: { zenithColor: '#10150f', stars: 0, clouds: 1 },
            hemisphere: { skyColor: '#435539', groundColor: '#120e09', intensity: 0.38 },
            sun: { intensity: 0.45, color: '#c7d4ad' },
            environment: { intensity: 0.05 },
            exposure: 1.2,
            darkness: 0.85,
            reflection: { intensity: 0 },
            grade: { tint: [0.93, 1.02, 0.94], shade: [0.82, 1, 0.8], saturation: 0.68, contrast: 1.12, vignette: 0.8 },
            // Leaves let go by the canopy, and a few fireflies in the dark under it.
            particles: { rain: 1.4, dust: 0.18, leaves: 0.05, fireflies: 0.06, seeds: 0.07 },
            // The canopy breaks the wind: it moves the tops of the trees more than the air on the path.
            weather: { wind: 0.45 },
        },
    },
    fair: {
        label: 'Abandoned Fair',
        mapColor: '#b5574a',
        enclosure: 'outdoor',
        ceilingHeight: 6,
        wainscotHeight: 0,
        form: { cornerRadius: 1.4, facade: 'town' },
        materials: { floor: 'fairGround', ceiling: 'plaster', wallLower: 'fairFence', wallUpper: 'fairFence' },
        // Hoardings in chalky paint, gone a faded rose in the dusk, or in teal and rusted tin, gone teal. The
        // fair's own shadows are lilac.
        finishes: [
            {
                floor: 'fairGround',
                ceiling: 'plaster',
                wallLower: 'fairBoards',
                wallUpper: 'fairBoards',
                grade: { tint: [1.05, 0.97, 0.97], shade: [1, 0.86, 0.88] },
            },
            {
                floor: 'fairGround',
                ceiling: 'plaster',
                wallLower: 'fairTin',
                wallUpper: 'fairBoardsTeal',
                grade: { tint: [0.99, 0.99, 1.02], shade: [0.8, 0.95, 1] },
            },
        ],
        terrain: { amplitude: 0.25 },
        edges: { open: 0.75, wide: 0.2, wall: 0.05 },
        footsteps: 'gravel',
        soundscape: { beds: { rain: 0.7, wind: 0.65, drone: 0.2, buzz: 0.06 }, reverb: 0.08, eventsPerMinute: 1.1 },
        atmosphere: {
            fog: { color: '#6a5a62', densityPerMeter: 0.03 },
            sky: { zenithColor: '#2f2a45', stars: 0.1, clouds: 0.7 },
            hemisphere: { skyColor: '#a08aa0', groundColor: '#3a2e28', intensity: 0.55 },
            sun: { intensity: 1.4, color: '#ffab78' },
            environment: { intensity: 0.15 },
            exposure: 1.05,
            darkness: 0.55,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.05, 0.97, 0.97],
                shade: [0.96, 0.84, 1],
                saturation: 0.78,
                contrast: 1.06,
                vignette: 0.6,
            },
            particles: { rain: 2, dust: 0.08, leaves: 0.035, seeds: 0.03 },
            weather: { wind: 0.75 },
        },
    },
    canyon: {
        label: 'Narrow Canyons',
        mapColor: '#b4643a',
        enclosure: 'outdoor',
        // Walls of rock so tall the sun reaches the floor only for a moment at midday.
        ceilingHeight: 28,
        wainscotHeight: 0,
        form: { cornerRadius: 2.6, edgeRadius: 0.11 },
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
            sky: { zenithColor: '#3f74b4', stars: 0, clouds: 0.12 },
            // The shade between the walls is lit by sun glancing off the sandstone above, warm and growing
            // fainter towards the sand (`skyRim` in the canyon's rooms).
            hemisphere: { skyColor: '#f6b47c', groundColor: '#7a3e20', intensity: 0.6 },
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
