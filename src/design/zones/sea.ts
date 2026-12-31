import type { Atmosphere, Soundscape, ZoneDefinition, ZoneFinish, ZoneForm } from '../../types/zones';
import { conventShingle } from '../clifftops';
import { type ShoreStyle, shoreStyles } from '../shores';
import { cityZones } from './city';
import { cliffZones } from './cliffs';
import { fairZones } from './fairs';
import { heavenZones } from './heaven';
import { northZones } from './north';
import { outdoorZones } from './outdoors';
import { sacredZones } from './sacred';
import { swampZones } from './swamp';
import { wildZones } from './wilds';

/**
 * The air over a sea of water in `color` beside a place whose own air is `ashore`: the same light, the haze thinned out
 * until a horizon shows.
 */
const overWater = (
    ashore: Atmosphere,
    color: string,
    densityPerMeter: number,
    changes: Partial<Atmosphere> = {},
): Atmosphere => ({
    ...ashore,
    ...changes,
    fog: { color: changes.fog?.color ?? ashore.fog.color, densityPerMeter },
    weather: { wind: 1 },
    hours: true,
    // Whatever stands in the sky of the place, or lies below it, is not seen from its shore.
    beyond: 0,
    cloudSea: 0,
    sea: { color },
});

/** Sounds of the shore besides the surf: the wind off the water, and `more` of the place's own. */
const ashore = (more: Soundscape['beds'] = {}): Soundscape => ({
    beds: { wind: 0.5, rain: 0.7, ...more },
    reverb: 0.08,
    eventsPerMinute: 0.7,
});

const strandAir: Atmosphere = {
    fog: { color: '#aab4ba', densityPerMeter: 0.0065 },
    sky: { zenithColor: '#6b7c8c', stars: 0, clouds: 0.85 },
    hemisphere: { skyColor: '#c3cfd8', groundColor: '#6d685a', intensity: 1 },
    sun: { intensity: 2, color: '#ffeeda' },
    environment: { intensity: 0.2 },
    exposure: 0.95,
    reflection: { intensity: 0 },
    grade: { tint: [0.98, 1, 1.02], shade: [0.86, 0.95, 1], saturation: 0.75, contrast: 1.04, vignette: 0.5 },
    particles: { rain: 1.4, dust: 0.03, veils: 0.1 },
    weather: { wind: 1 },
    hours: true,
    sunBreaks: 0.6,
    sea: { color: '#2f4f4c' },
};

const cragged: ZoneForm = { edgeRadius: 0.1, crags: { height: [5, 16] } };

/** Every shore but the zone's own, as the finish that makes the sea its place. */
const shores: Record<Exclude<ShoreStyle, 'strand'>, ZoneFinish> = {
    mudflat: {
        floor: 'swampMud',
        ceiling: 'plaster',
        wallLower: 'cragDark',
        wallUpper: 'cragDark',
        place: {
            form: { edgeRadius: 0.1, crags: { height: [3, 9] } },
            footsteps: 'mud',
            atmosphere: overWater(swampZones.swamp.atmosphere, '#2c332c', 0.024),
            soundscape: ashore({ drone: 0.35 }),
        },
    },
    dunes: {
        floor: 'sand',
        ceiling: 'plaster',
        wallLower: 'sandstone',
        wallUpper: 'sandstone',
        place: {
            form: { cornerRadius: 1.2, edgeRadius: 0.11, crags: { height: [4, 13] } },
            atmosphere: overWater(outdoorZones.desert.atmosphere, '#2b5558', 0.0055),
            soundscape: ashore(),
        },
    },
    wood: {
        floor: 'seaShingle',
        ceiling: 'plaster',
        wallLower: 'cragDark',
        wallUpper: 'cragDark',
        place: {
            form: { edgeRadius: 0.1, crags: { height: [6, 17] } },
            footsteps: 'gravel',
            atmosphere: overWater(wildZones.forest.atmosphere, '#2b403e', 0.012, {
                fog: { color: '#3d4a49', densityPerMeter: 0.012 },
                sky: { zenithColor: '#26302f', stars: 0, clouds: 1 },
            }),
            soundscape: ashore({ drone: 0.2 }),
        },
    },
    ice: {
        floor: 'blackSand',
        ceiling: 'plaster',
        wallLower: 'frostRockBlack',
        wallUpper: 'frostRockBlack',
        place: {
            form: { edgeRadius: 0.1, crags: { height: [6, 19] } },
            footsteps: 'sand',
            atmosphere: overWater(northZones.winter.atmosphere, '#243f47', 0.0075),
            soundscape: ashore({ wind: 0.95, drone: 0.2 }),
        },
    },
    city: {
        floor: 'seaShingle',
        ceiling: 'plaster',
        wallLower: 'seaConcrete',
        wallUpper: 'seaConcrete',
        place: {
            ceilingHeight: 14,
            form: { edgeRadius: 0.03, facade: 'city' },
            footsteps: 'gravel',
            atmosphere: overWater(cityZones.street.atmosphere, '#35524f', 0.011),
            soundscape: ashore({ city: 0.4, rain: 0.7 }),
        },
    },
    seawall: {
        floor: 'blackSand',
        ceiling: 'plaster',
        wallLower: 'seaConcrete',
        wallUpper: 'seaConcrete',
        place: {
            // As high as an opening between two open-air chunks reaches: any higher and it is bridged over.
            ceilingHeight: 36,
            form: { edgeRadius: 0.06, facade: 'seawall' },
            footsteps: 'concrete',
            atmosphere: {
                ...strandAir,
                fog: { color: '#7f7a70', densityPerMeter: 0.0085 },
                sky: { zenithColor: '#4c4e50', stars: 0, clouds: 1 },
                hemisphere: { skyColor: '#a7a498', groundColor: '#35342f', intensity: 0.75 },
                sun: { intensity: 1.6, color: '#ffe0b8' },
                exposure: 1,
                grade: {
                    tint: [1.03, 1, 0.94],
                    shade: [0.92, 0.94, 0.96],
                    saturation: 0.6,
                    contrast: 1.14,
                    vignette: 0.6,
                },
                particles: { rain: 1.8, ash: 0.04, veils: 0.1 },
                sunBreaks: 0,
                sea: { color: '#3c4a43' },
            },
            soundscape: ashore({ drone: 0.35 }),
        },
    },
    resort: {
        floor: 'beachSand',
        ceiling: 'plaster',
        wallLower: 'seaConcrete',
        wallUpper: 'fieldRender',
        place: {
            ceilingHeight: 12,
            form: { cornerRadius: 0.6, edgeRadius: 0.04, facade: 'city' },
            atmosphere: {
                ...strandAir,
                fog: { color: '#c9bcc0', densityPerMeter: 0.0055 },
                sky: { zenithColor: '#7d8fb0', stars: 0, clouds: 0.5 },
                hemisphere: { skyColor: '#d8d6e4', groundColor: '#8a7c6c', intensity: 0.95 },
                sun: { intensity: 3.4, color: '#ffd9b4' },
                grade: {
                    tint: [1.03, 0.99, 1],
                    shade: [0.94, 0.92, 1],
                    saturation: 0.85,
                    contrast: 1.02,
                    vignette: 0.45,
                },
            },
            soundscape: ashore(),
        },
    },
    riviera: {
        floor: conventShingle,
        ceiling: 'plaster',
        wallLower: 'cragPale',
        wallUpper: 'cragPale',
        place: {
            form: { edgeRadius: 0.05 },
            footsteps: 'gravel',
            // Bluer and clearer than any other, since it is looked down on from high up and far back.
            atmosphere: overWater(cliffZones.cliffTerraces.atmosphere, '#0c5478', 0.0019),
            soundscape: ashore({ wind: 0.4, water: 0.2 }),
        },
    },
    pier: {
        floor: 'beachSand',
        ceiling: 'plaster',
        wallLower: 'seaRock',
        wallUpper: 'seaRock',
        place: {
            ceilingHeight: 5,
            form: { cornerRadius: 1.4, crags: { height: [4, 11] } },
            atmosphere: overWater(fairZones.fair.atmosphere, '#2c4c4c', 0.008),
            soundscape: ashore(),
        },
    },
    graves: {
        floor: 'seaShingle',
        ceiling: 'plaster',
        wallLower: 'seaRock',
        wallUpper: 'seaRock',
        place: {
            form: cragged,
            footsteps: 'gravel',
            atmosphere: overWater(sacredZones.cemetery.atmosphere, '#2f4a45', 0.013, {
                fog: { color: '#6a737c', densityPerMeter: 0.013 },
            }),
            soundscape: ashore({ drone: 0.2 }),
        },
    },
    black: {
        floor: 'blackSand',
        ceiling: 'plaster',
        wallLower: 'hellBasalt',
        wallUpper: 'hellBasalt',
        place: {
            form: { edgeRadius: 0.1, crags: { height: [7, 21] } },
            atmosphere: overWater(heavenZones.fallenSky.atmosphere, '#6e2a1c', 0.009, {
                fog: { color: '#2a1210', densityPerMeter: 0.009 },
                hemisphere: { skyColor: '#5a2a24', groundColor: '#180808', intensity: 0.28 },
                exposure: 1.05,
            }),
            soundscape: ashore({ drone: 0.4 }),
        },
    },
};

/**
 * The coast, wherever the walk comes to it. The sea takes the light of whatever place lies ashore, and its beach, its
 * cliffs or its walls with it. It is walked down into and along the bottom of, as far as the lip of the abyss.
 */
export const seaZones = {
    sea: {
        label: 'The Sea',
        mapColor: '#2f5d74',
        enclosure: 'outdoor',
        ceilingHeight: 7,
        wainscotHeight: 0,
        form: cragged,
        materials: { floor: 'beachSand', ceiling: 'plaster', wallLower: 'seaRock', wallUpper: 'seaRock' },
        finishes: shoreStyles.flatMap((style) => (style === 'strand' ? [] : [shores[style]])),
        terrain: { amplitude: 0.25 },
        edges: { open: 1 },
        footsteps: 'sand',
        soundscape: ashore(),
        atmosphere: strandAir,
    },
} as const satisfies Record<string, ZoneDefinition>;
