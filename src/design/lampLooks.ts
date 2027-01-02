import type { LampFitting } from '../construction/elements/lighting';
import type { MaterialKey } from '../materials/materialCatalog';
import type { ZoneId } from '../types/world';

/**
 * How a lamp looks in its place: the `fitting` round its light, the `frame` it is made of, and the `glow`
 * of its lit part where it is not the warm white of an opal globe or a bulb.
 */
export type LampLook = { fitting: LampFitting; frame: MaterialKey; glow?: MaterialKey };

/**
 * Each zone's own lamps: its `pendant`, hung from the ceiling of a tall hall, and its `bulb`, the small
 * light over a balcony, in a stairwell or along a passage. A palace hangs lanterns where the back-of-house
 * hangs enamel shades and caged bulbs, and the megastructure rings of cold light.
 */
const lamps = {
    spa: { pendant: { fitting: 'globe', frame: 'brass' }, bulb: { fitting: 'globe', frame: 'brass' } },
    service: { pendant: { fitting: 'enamel', frame: 'enamelGreen' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    nightPools: {
        pendant: { fitting: 'rod', frame: 'chrome', glow: 'poolLightDim' },
        bulb: { fitting: 'rod', frame: 'chrome', glow: 'poolLightDim' },
    },
    sauna: { pendant: { fitting: 'slatted', frame: 'saunaWood' }, bulb: { fitting: 'slatted', frame: 'saunaWood' } },
    poolrooms: { pendant: { fitting: 'globe', frame: 'chrome' }, bulb: { fitting: 'globe', frame: 'chrome' } },
    street: { pendant: { fitting: 'enamel', frame: 'metalPaint' }, bulb: { fitting: 'enamel', frame: 'metalPaint' } },
    alley: { pendant: { fitting: 'enamel', frame: 'metalRust' }, bulb: { fitting: 'cage', frame: 'metalRust' } },
    oldTown: { pendant: { fitting: 'lantern', frame: 'metalDark' }, bulb: { fitting: 'lantern', frame: 'metalDark' } },
    flats: { pendant: { fitting: 'globe', frame: 'metalDark' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    houses: { pendant: { fitting: 'globe', frame: 'brass' }, bulb: { fitting: 'globe', frame: 'brass' } },
    arcade: {
        pendant: { fitting: 'rod', frame: 'chrome', glow: 'neonCyan' },
        bulb: { fitting: 'rod', frame: 'chrome', glow: 'neonPink' },
    },
    club: {
        pendant: { fitting: 'rod', frame: 'chrome', glow: 'neonCyan' },
        bulb: { fitting: 'rod', frame: 'chrome', glow: 'neonPink' },
    },
    school: { pendant: { fitting: 'drum', frame: 'plasticWhite' }, bulb: { fitting: 'globe', frame: 'plasticWhite' } },
    gallery: { pendant: { fitting: 'drum', frame: 'plasticWhite' }, bulb: { fitting: 'drum', frame: 'chrome' } },
    parking: { pendant: { fitting: 'enamel', frame: 'paintYellow' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    megablock: {
        pendant: { fitting: 'rod', frame: 'metalDark', glow: 'neonPink' },
        bulb: { fitting: 'enamel', frame: 'metalPaint' },
    },
    sewer: { pendant: { fitting: 'cage', frame: 'metalRust' }, bulb: { fitting: 'cage', frame: 'metalRust' } },
    metro: { pendant: { fitting: 'enamel', frame: 'metalDark' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    hotel: { pendant: { fitting: 'lantern', frame: 'brass' }, bulb: { fitting: 'lantern', frame: 'brass' } },
    palace: { pendant: { fitting: 'lantern', frame: 'gold' }, bulb: { fitting: 'lantern', frame: 'gold' } },
    cathedral: {
        pendant: { fitting: 'lantern', frame: 'wroughtIron' },
        bulb: { fitting: 'lantern', frame: 'wroughtIron' },
    },
    celestial: {
        pendant: { fitting: 'lantern', frame: 'spireGold' },
        bulb: { fitting: 'lantern', frame: 'spireGold' },
    },
    meadow: { pendant: { fitting: 'lantern', frame: 'spireGold' }, bulb: { fitting: 'lantern', frame: 'spireGold' } },
    skyway: { pendant: { fitting: 'lantern', frame: 'spireGold' }, bulb: { fitting: 'lantern', frame: 'spireGold' } },
    fallenSky: {
        pendant: { fitting: 'lantern', frame: 'spireGold' },
        bulb: { fitting: 'lantern', frame: 'spireGold' },
    },
    brutalist: { pendant: { fitting: 'drum', frame: 'boardConcrete' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    amberHalls: {
        pendant: { fitting: 'lantern', frame: 'amberBronze' },
        bulb: { fitting: 'lantern', frame: 'amberBronze' },
    },
    bedroom: { pendant: { fitting: 'drum', frame: 'lampShadeLinen' }, bulb: { fitting: 'globe', frame: 'brass' } },
    realBedroom: { pendant: { fitting: 'drum', frame: 'lampShadeLinen' }, bulb: { fitting: 'globe', frame: 'brass' } },
    house: { pendant: { fitting: 'drum', frame: 'lampShadeLinen' }, bulb: { fitting: 'globe', frame: 'brass' } },
    megastructure: {
        pendant: { fitting: 'halo', frame: 'cable', glow: 'lightSeam' },
        bulb: { fitting: 'halo', frame: 'cable', glow: 'lightSeam' },
    },
    airport: { pendant: { fitting: 'rod', frame: 'metalPaint' }, bulb: { fitting: 'rod', frame: 'metalPaint' } },
    mall: { pendant: { fitting: 'rod', frame: 'metalPaint' }, bulb: { fitting: 'rod', frame: 'metalPaint' } },
    viaduct: { pendant: { fitting: 'enamel', frame: 'metalDark' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    mainframe: {
        pendant: { fitting: 'rod', frame: 'metalDark', glow: 'lightSeam' },
        bulb: { fitting: 'rod', frame: 'metalDark', glow: 'lightSeam' },
    },
    office: { pendant: { fitting: 'drum', frame: 'plasticWhite' }, bulb: { fitting: 'drum', frame: 'plasticWhite' } },
    field: { pendant: { fitting: 'lantern', frame: 'metalDark' }, bulb: { fitting: 'lantern', frame: 'metalDark' } },
    downs: { pendant: { fitting: 'lantern', frame: 'metalDark' }, bulb: { fitting: 'lantern', frame: 'metalDark' } },
    cornfield: {
        pendant: { fitting: 'lantern', frame: 'metalDark' },
        bulb: { fitting: 'lantern', frame: 'metalDark' },
    },
    courtyard: {
        pendant: { fitting: 'lantern', frame: 'metalDark' },
        bulb: { fitting: 'lantern', frame: 'metalDark' },
    },
    cliffTerraces: {
        pendant: { fitting: 'enamel', frame: 'metalDark' },
        bulb: { fitting: 'enamel', frame: 'metalDark' },
    },
    backyards: {
        pendant: { fitting: 'lantern', frame: 'metalDark' },
        bulb: { fitting: 'lantern', frame: 'metalDark' },
    },
    desert: { pendant: { fitting: 'lantern', frame: 'brass' }, bulb: { fitting: 'lantern', frame: 'brass' } },
    furnitureStore: {
        pendant: { fitting: 'drum', frame: 'lampShadeBlack' },
        bulb: { fitting: 'drum', frame: 'lampShadeBlack' },
    },
    forest: { pendant: { fitting: 'lantern', frame: 'metalRust' }, bulb: { fitting: 'lantern', frame: 'metalRust' } },
    sea: { pendant: { fitting: 'lantern', frame: 'metalRust' }, bulb: { fitting: 'lantern', frame: 'metalRust' } },
    winter: { pendant: { fitting: 'lantern', frame: 'metalRust' }, bulb: { fitting: 'lantern', frame: 'metalRust' } },
    swamp: { pendant: { fitting: 'lantern', frame: 'metalRust' }, bulb: { fitting: 'lantern', frame: 'metalRust' } },
    works: { pendant: { fitting: 'enamel', frame: 'machineGreen' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    gasworks: { pendant: { fitting: 'enamel', frame: 'metalRust' }, bulb: { fitting: 'cage', frame: 'metalRust' } },
    cemetery: { pendant: { fitting: 'lantern', frame: 'metalRust' }, bulb: { fitting: 'lantern', frame: 'metalRust' } },
    fair: { pendant: { fitting: 'enamel', frame: 'enamelCream' }, bulb: { fitting: 'globe', frame: 'metalRust' } },
    ghostPark: { pendant: { fitting: 'enamel', frame: 'enamelCream' }, bulb: { fitting: 'globe', frame: 'metalRust' } },
    nightFair: { pendant: { fitting: 'enamel', frame: 'enamelCream' }, bulb: { fitting: 'globe', frame: 'metalRust' } },
    fairHall: { pendant: { fitting: 'enamel', frame: 'enamelCream' }, bulb: { fitting: 'globe', frame: 'metalDark' } },
    japaneseGarden: {
        pendant: { fitting: 'lantern', frame: 'pavilionTimber' },
        bulb: { fitting: 'lantern', frame: 'pavilionTimber' },
    },
    winterGarden: {
        pendant: { fitting: 'globe', frame: 'gardenIron' },
        bulb: { fitting: 'globe', frame: 'gardenIron' },
    },
    canyon: { pendant: { fitting: 'lantern', frame: 'metalRust' }, bulb: { fitting: 'lantern', frame: 'metalRust' } },
    cave: { pendant: { fitting: 'cage', frame: 'metalDark' }, bulb: { fitting: 'cage', frame: 'metalDark' } },
    catacombs: {
        pendant: { fitting: 'lantern', frame: 'metalDark', glow: 'candleFlame' },
        bulb: { fitting: 'lantern', frame: 'metalDark', glow: 'candleFlame' },
    },
    hell: {
        pendant: { fitting: 'cage', frame: 'hellIron', glow: 'fireGlow' },
        bulb: { fitting: 'cage', frame: 'hellIron', glow: 'fireGlow' },
    },
} as const satisfies Record<ZoneId, { pendant: LampLook; bulb: LampLook }>;

/** The pendant and the bulb of `zone`. */
export const lampsOf = (zone: ZoneId): { pendant: LampLook; bulb: LampLook } => lamps[zone];
