import type { ZoneId } from '../types/world';

/**
 * What the coast is like beside each kind of place, in the order of the sea's finishes (`zones/sea.ts`): the first is
 * the zone's own, and each after it one of its `finishes`.
 */
export const shoreStyles = [
    /** A pale, empty beach under an overcast sky. */
    'strand',
    /** Dunes sliding into a bright sea. */
    'dunes',
    /** A dark wood that goes on down to the water, and under it. */
    'wood',
    /** Snow to the edge of black water. */
    'ice',
    /** The last street of a city, its lamps lit on under the sea. */
    'city',
    /** Walls of concrete hundreds of metres long, with the ocean against them. */
    'seawall',
    /** The terraces of a grand hotel out of season. */
    'resort',
    /** A pier and its rides, half of them sunk. */
    'pier',
    /** Graves down to the tide line. */
    'graves',
    /** Black sand under black rock. */
    'black',
    /** Flats of mud the tide has cut into creeks, dead trees standing out into it. */
    'mudflat',
    /** Pale rock straight down into clear green water, at noon. */
    'riviera',
] as const;

export type ShoreStyle = (typeof shoreStyles)[number];

/** The shore each kind of place has where the sea reaches it. */
export const shoreOf = {
    field: 'strand',
    downs: 'strand',
    cornfield: 'strand',
    meadow: 'strand',
    school: 'strand',
    house: 'strand',
    bedroom: 'strand',
    realBedroom: 'strand',
    sea: 'strand',
    desert: 'dunes',
    canyon: 'dunes',
    amberHalls: 'dunes',
    poolrooms: 'dunes',
    forest: 'wood',
    winter: 'ice',
    swamp: 'mudflat',
    street: 'city',
    alley: 'city',
    oldTown: 'city',
    flats: 'city',
    houses: 'city',
    backyards: 'city',
    courtyard: 'city',
    megablock: 'city',
    arcade: 'city',
    club: 'city',
    parking: 'city',
    furnitureStore: 'city',
    megastructure: 'seawall',
    mainframe: 'seawall',
    viaduct: 'seawall',
    airport: 'seawall',
    mall: 'seawall',
    brutalist: 'seawall',
    service: 'seawall',
    works: 'seawall',
    gasworks: 'seawall',
    sewer: 'seawall',
    metro: 'seawall',
    spa: 'resort',
    nightPools: 'resort',
    sauna: 'resort',
    office: 'resort',
    hotel: 'resort',
    cliffTerraces: 'riviera',
    palace: 'resort',
    gallery: 'resort',
    fair: 'pier',
    ghostPark: 'pier',
    nightFair: 'pier',
    fairHall: 'pier',
    japaneseGarden: 'wood',
    winterGarden: 'resort',
    cathedral: 'graves',
    cemetery: 'graves',
    catacombs: 'graves',
    celestial: 'graves',
    skyway: 'graves',
    cave: 'black',
    hell: 'black',
    fallenSky: 'black',
} as const satisfies Record<ZoneId, ShoreStyle>;

/** The shore a chunk of the sea has, by its finish. */
export const shoreOfFinish = (finish = 0): ShoreStyle => shoreStyles[finish] ?? 'strand';

export const finishOfShore = (style: ShoreStyle): number => shoreStyles.indexOf(style);

/** How many chunks of the coast each shore has in a preview of the sea, one after another eastwards from the middle of the first. */
const chunksPreviewed = 5;

/** The shore a preview of the sea has at a chunk's `x`, by its finish. */
export const previewedShore = (x: number): number => {
    const { length } = shoreStyles;
    return ((Math.floor((x + (chunksPreviewed - 1) / 2) / chunksPreviewed) % length) + length) % length;
};

/** The `x` of the chunk in the middle of a shore of that preview. */
export const previewedShoreAt = (style: ShoreStyle): number => finishOfShore(style) * chunksPreviewed;

export const isShoreStyle = (name: string): name is ShoreStyle => shoreStyles.some((style) => style === name);
