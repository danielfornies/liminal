import type { ZoneDefinition } from '../../types/zones';

/**
 * Fairgrounds, from day into night. A park left for decades in pale spring daylight, its rides rusted among
 * the birches grown up through it; a fair left to the weather at dusk, its rides stopped and its bulbs dead;
 * a fair still running at night, every bulb lit and no one there; and, standing in all three, halls of striped canvas and
 * glasshouses of iron (`design/precincts.ts`). The families keep them in that order (`regionConfig.families`), so the day
 * never gives way straight to the night.
 */
export const fairZones = {
    ghostPark: {
        label: 'Overgrown Park',
        mapColor: '#8f8a52',
        enclosure: 'outdoor',
        ceilingHeight: 8,
        wainscotHeight: 0,
        form: { cornerRadius: 2.4, facade: 'estate', edgeRadius: 0.02 },
        // Walled in by the empty panel blocks of the town it was built for, their pebbledash in shadows of faded
        // olive, or their bare concrete under a cold grey-blue.
        materials: { floor: 'parkGround', ceiling: 'plaster', wallLower: 'fieldRender', wallUpper: 'fieldRender' },
        finishes: [
            {
                floor: 'parkGround',
                ceiling: 'plaster',
                wallLower: 'panelConcrete',
                wallUpper: 'panelConcrete',
                grade: { tint: [0.98, 0.99, 1.02], shade: [0.88, 0.93, 1] },
            },
        ],
        terrain: { amplitude: 0.35 },
        edges: { open: 0.8, wide: 0.15, wall: 0.05 },
        footsteps: 'grass',
        soundscape: { beds: { rain: 0.65, wind: 0.65, drone: 0.12 }, reverb: 0.06, eventsPerMinute: 0.9 },
        atmosphere: {
            hours: true,
            fog: { color: '#a3a59c', densityPerMeter: 0.022 },
            sky: { zenithColor: '#6f8fb4', stars: 0, clouds: 0.55 },
            hemisphere: { skyColor: '#c9d3dc', groundColor: '#5a5440', intensity: 0.85 },
            sun: { intensity: 3.2, color: '#fff1da' },
            environment: { intensity: 0.25 },
            exposure: 1,
            darkness: 0.1,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.01, 1, 0.97],
                shade: [0.94, 0.95, 0.86],
                saturation: 0.7,
                contrast: 1.04,
                vignette: 0.45,
            },
            particles: { rain: 1.6, dust: 0.05, leaves: 0.05, seeds: 0.06 },
            weather: { wind: 0.7 },
        },
    },
    fair: {
        label: 'Abandoned Fair',
        mapColor: '#b5574a',
        enclosure: 'outdoor',
        ceilingHeight: 6,
        wainscotHeight: 0,
        form: { cornerRadius: 1.4, facade: 'fair' },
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
            hours: true,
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
    nightFair: {
        label: 'Night Fair',
        mapColor: '#c23b7a',
        enclosure: 'outdoor',
        ceilingHeight: 6,
        wainscotHeight: 0,
        form: { cornerRadius: 1.4, facade: 'fair' },
        // Hoardings in red under a warm night, or black lacquer and tin, gone magenta.
        materials: { floor: 'fairGround', ceiling: 'plaster', wallLower: 'fairBoards', wallUpper: 'fairBoards' },
        finishes: [
            {
                floor: 'fairGround',
                ceiling: 'plaster',
                wallLower: 'fairLacquer',
                wallUpper: 'fairTin',
                grade: { tint: [1.03, 0.95, 1.05], shade: [1, 0.78, 1.04] },
            },
        ],
        terrain: { amplitude: 0.2 },
        edges: { open: 0.75, wide: 0.2, wall: 0.05 },
        footsteps: 'gravel',
        soundscape: {
            beds: { rain: 0.7, buzz: 0.35, wind: 0.35, drone: 0.25, city: 0.12 },
            reverb: 0.1,
            eventsPerMinute: 1.4,
        },
        atmosphere: {
            fog: { color: '#1a1020', densityPerMeter: 0.03 },
            sky: { zenithColor: '#05040c', stars: 0.3, clouds: 0.6 },
            hemisphere: { skyColor: '#3a2a52', groundColor: '#0c0808', intensity: 0.3 },
            sun: { intensity: 0.2, color: '#a8b4ff' },
            environment: { intensity: 0.05 },
            exposure: 1.15,
            darkness: 0.8,
            reflection: { intensity: 0.15 },
            grade: {
                tint: [1.04, 0.96, 1.03],
                shade: [0.95, 0.82, 1.02],
                saturation: 1.15,
                contrast: 1.12,
                vignette: 0.65,
            },
            particles: { rain: 2, dust: 0.06, vapour: 0.08 },
            weather: { wind: 0.5 },
        },
    },
    fairHall: {
        label: 'Fair Under the Roof',
        mapColor: '#8a2f8f',
        enclosure: 'indoor',
        ceilingHeight: 14,
        wainscotHeight: 3,
        // Painted hoarding under canvas walls, over the boards of a travelling floor.
        materials: { floor: 'floorboards', ceiling: 'fairCanvas', wallLower: 'fairBoards', wallUpper: 'fairCanvas' },
        // The same in teal under red.
        finishes: [
            {
                floor: 'floorboards',
                ceiling: 'fairCanvasRed',
                wallLower: 'fairBoardsTeal',
                wallUpper: 'fairCanvasRed',
                grade: { tint: [1, 0.97, 1.03], shade: [0.9, 0.86, 1.02] },
            },
        ],
        edges: { open: 0.5, wide: 0.35, door: 0.08, wall: 0.07 },
        footsteps: 'wood',
        soundscape: { beds: { hum: 0.3, buzz: 0.25, drone: 0.35 }, reverb: 0.6, eventsPerMinute: 1.3 },
        atmosphere: {
            fog: { color: '#2a161c', densityPerMeter: 0.012 },
            sky: { zenithColor: '#0a0610', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#7a5058', groundColor: '#1c100c', intensity: 0.55 },
            sun: { intensity: 0, color: '#c8b8ff' },
            environment: { intensity: 0.08 },
            exposure: 1.2,
            darkness: 0.65,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.05, 0.97, 0.98],
                shade: [0.94, 0.82, 0.98],
                saturation: 1.15,
                contrast: 1.12,
                vignette: 0.65,
            },
            particles: { dust: 0.1, vapour: 0.06 },
        },
    },
    winterGarden: {
        label: 'Winter Garden',
        mapColor: '#5f9a82',
        enclosure: 'indoor',
        ceilingHeight: 9,
        wainscotHeight: 1.1,
        materials: { floor: 'checkerFloor', ceiling: 'creamPaint', wallLower: 'emeraldTile', wallUpper: 'creamPaint' },
        // Green glazed brick under sage plaster, over old terrazzo.
        finishes: [
            {
                floor: 'hallTerrazzo',
                ceiling: 'creamPaint',
                wallLower: 'emeraldTile',
                wallUpper: 'seaPlaster',
                grade: { tint: [1.03, 1, 0.94], shade: [0.9, 0.96, 0.92] },
            },
        ],
        edges: { open: 0.62, wide: 0.3, wall: 0.08 },
        footsteps: 'tile',
        soundscape: { beds: { rain: 0.35, wind: 0.2, drone: 0.12 }, reverb: 0.62, eventsPerMinute: 1 },
        // The late sun through a roof of glass.
        atmosphere: {
            fog: { color: '#b9a68f', densityPerMeter: 0.012 },
            sky: { zenithColor: '#7d8fb8', stars: 0, clouds: 0.45 },
            hemisphere: { skyColor: '#f2dcc0', groundColor: '#4a5240', intensity: 0.95 },
            sun: { intensity: 1.2, color: '#ffd7a0' },
            environment: { intensity: 0.2 },
            exposure: 1.05,
            darkness: 0.2,
            reflection: { intensity: 0 },
            grade: {
                tint: [1.03, 1, 0.95],
                shade: [0.92, 0.94, 0.9],
                saturation: 0.9,
                contrast: 1.06,
                vignette: 0.45,
            },
            particles: { dust: 0.12 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
