import type { ZoneDefinition } from '../../types/zones';

/**
 * The mainframe: the machines that were put in to run the place, and went on being added to after everyone had gone.
 * Floor on floor of racks, tape and screens, low and close where the halls round it are vast, kept cold, clean and
 * awake for nobody. What light there is comes off the machines: thousands of small lamps blinking out of step, and the
 * blue of whatever cools them, up through the slots in the floor.
 */
export const mainframeZones = {
    mainframe: {
        label: 'Mainframe',
        mapColor: '#2f7f9c',
        enclosure: 'indoor',
        ceilingHeight: 3.8,
        wainscotHeight: 0.14,
        form: { trim: 'shadowGap', edgeRadius: 0.01, propEdgeRadius: 0.006 },
        materials: { floor: 'raisedFloor', ceiling: 'frameCeiling', wallLower: 'serverBlack', wallUpper: 'framePanel' },
        finishes: [
            // A clean hall, all white panels, its corners the blue of a cold store.
            {
                floor: 'raisedFloorPale',
                ceiling: 'framePanelPale',
                wallLower: 'metalPaint',
                wallUpper: 'framePanelPale',
                grade: { tint: [0.97, 1.01, 1.05], shade: [0.84, 0.96, 1.08] },
            },
            // The first machines' own rooms, in the cream and the warm light of when they were new.
            {
                floor: 'raisedFloorPale',
                ceiling: 'ceilingTile',
                wallLower: 'frameTeak',
                wallUpper: 'frameEnamel',
                grade: { tint: [1.05, 1.01, 0.88], shade: [0.94, 0.96, 0.84] },
            },
        ],
        // Mostly shut in: one room is left by a door for the next, and nobody sees far.
        edges: { open: 0.04, wide: 0.16, door: 0.58, wall: 0.22 },
        footsteps: 'metal',
        soundscape: { beds: { hum: 0.75, drone: 0.3, buzz: 0.16, machines: 0.12 }, reverb: 0.3, eventsPerMinute: 1.2 },
        atmosphere: {
            fog: { color: '#0e1b24', densityPerMeter: 0.03 },
            sky: { zenithColor: '#0a1218', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#6f98ad', groundColor: '#1a262d', intensity: 0.3 },
            sun: { intensity: 0, color: '#dceaf5' },
            environment: { intensity: 0.1 },
            exposure: 1.15,
            darkness: 0.8,
            reflection: { intensity: 0.45 },
            // The neon rain's blue, drier and colder, so that every small lamp keeps its colour.
            grade: { tint: [0.93, 1, 1.07], shade: [0.8, 0.95, 1.05], saturation: 1.12, contrast: 1.1, vignette: 0.62 },
            particles: { dust: 0.08 },
        },
    },
} as const satisfies Record<string, ZoneDefinition>;
