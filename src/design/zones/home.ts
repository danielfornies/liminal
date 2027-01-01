import type { Atmosphere, ZoneDefinition } from '../../types/zones';

const bedroomMaterials = {
    floor: 'floorboards',
    ceiling: 'bedroomCeiling',
    wallLower: 'doorFrame',
    wallUpper: 'bedroomWallpaper',
} as const;

/** The hallway home: the same paper, long past its best. */
const wornMaterials = { ...bedroomMaterials, wallUpper: 'bedroomWallpaperWorn' } as const;

/** The light of a clear morning through its windows. */
const morning = {
    fog: { color: '#d9d2c6', densityPerMeter: 0.004 },
    sky: { zenithColor: '#cfe0f0', stars: 0, clouds: 0 },
    hemisphere: { skyColor: '#fff6e8', groundColor: '#8a6a4c', intensity: 0.85 },
    sun: { intensity: 6, color: '#fff1dc' },
    exposure: 1,
    darkness: 0.3,
    reflection: { intensity: 0.3 },
    grade: { tint: [1.04, 1.01, 0.96], shade: [1, 0.94, 0.84], saturation: 1, contrast: 1, vignette: 0.3 },
} satisfies Omit<Atmosphere, 'particles'>;

/**
 * The calm of the day the dream sets off on, in a home on a street: the light of the street itself, come in by the windows, and
 * shade where none of them reaches.
 */
const settingOff = {
    ...morning,
    fog: { color: '#c4d3e2', densityPerMeter: 0.006 },
    sky: { zenithColor: '#3b78c8', stars: 0, clouds: 0.4 },
    hemisphere: { skyColor: '#dfe8f4', groundColor: '#8a765c', intensity: 0.3 },
    sun: { intensity: 4.6, color: '#fff0d6' },
    exposure: 1.18,
    darkness: 0.6,
    grade: { tint: [1.02, 1, 0.97], shade: [0.94, 0.94, 0.98], saturation: 0.98, contrast: 1.04, vignette: 0.38 },
    particles: { dust: 0.45 },
} satisfies Atmosphere;

const homeForm = { propEdgeRadius: 0.015, trim: 'timber' } as const;

/**
 * The bedroom every game starts in: a low, quiet room before dawn, the only place in the world that is
 * somebody's home. It never grows by the rules; the world holds it at the origin, and the hallways out of it
 * and home to the exit are of it too (`design/hallways.ts`), the one home done out in its worn finish. `realBedroom` is the
 * same room as it really is, found on coming home through the exit: broad daylight, the lamp off, and
 * none of the dream's sounds in the distance. `house` is the rest of the home beyond its door, there only
 * once the player has slept and woken: the same light, birds outside the windows, and a front door out.
 * Before dawn the bedroom's shadows are blue-grey; once home for real, they are the honey of a morning.
 */
export const homeZones = {
    bedroom: {
        label: 'Bedroom',
        mapColor: '#c9a27a',
        enclosure: 'indoor',
        ceilingHeight: 2.6,
        wainscotHeight: 0.12,
        form: homeForm,
        materials: bedroomMaterials,
        finishes: [wornMaterials, { ...bedroomMaterials, place: { atmosphere: settingOff } }],
        edges: { wall: 1 },
        footsteps: 'wood',
        // Hushed: no hum, no wind, nothing stirring in the distance, only the player's own steps in a small room.
        // The world's sounds start beyond the door at the end of its hallway.
        soundscape: { beds: {}, reverb: 0.03, eventsPerMinute: 0 },
        atmosphere: {
            fog: { color: '#2b2a2c', densityPerMeter: 0.01 },
            sky: { zenithColor: '#3a3a44', stars: 0, clouds: 0 },
            hemisphere: { skyColor: '#d9e2ef', groundColor: '#5a4636', intensity: 0.45 },
            sun: { intensity: 0, color: '#fff1dc' },
            exposure: 1.1,
            darkness: 0.75,
            reflection: { intensity: 0.25 },
            grade: {
                tint: [1.02, 1, 0.97],
                shade: [0.86, 0.92, 1.04],
                saturation: 0.92,
                contrast: 1.02,
                vignette: 0.55,
            },
            particles: { dust: 0.2 },
        },
    },
    realBedroom: {
        label: 'Bedroom',
        mapColor: '#e3c49a',
        enclosure: 'indoor',
        ceilingHeight: 2.6,
        wainscotHeight: 0.12,
        form: homeForm,
        materials: bedroomMaterials,
        edges: { wall: 1 },
        footsteps: 'wood',
        soundscape: { beds: { wind: 0.05, birds: 1, clock: 1 }, reverb: 0.04, eventsPerMinute: 0 },
        atmosphere: { ...morning, particles: { dust: 0.4 } },
    },
    house: {
        label: 'Home',
        mapColor: '#d8b88e',
        enclosure: 'indoor',
        ceilingHeight: 2.6,
        wainscotHeight: 0.12,
        form: homeForm,
        materials: bedroomMaterials,
        edges: { wall: 1 },
        footsteps: 'wood',
        soundscape: { beds: { wind: 0.04, birds: 0.6 }, reverb: 0.05, eventsPerMinute: 0 },
        atmosphere: { ...morning, particles: { dust: 0.3 } },
    },
} as const satisfies Record<string, ZoneDefinition>;
