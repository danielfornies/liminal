import { typedEntries } from '../shared/objects';
import type { ZoneId } from '../types/world';
import type { EdgeOdds } from './worldConfig';

/**
 * How each place comes into the one beside it. No two borders are crossed alike: the snow takes over room after room, the
 * hotel sends a trolley and a newspaper two corridors ahead, the gallery stops dead at its sill, and the tiled dream is
 * laid in across a floor along a line as straight as a ruler. What comes in is each place's own (`leaks` in
 * `minglings.ts`); this says how far, how thick and in what order, and how wide the ways between are.
 *
 * It holds both ways apart: a wood swallows a street, and the street hardly reaches the wood.
 */

/** What a place may leak by (`Leak` in `minglings.ts`). */
export type LeakKind =
    | 'tiles'
    | 'dado'
    | 'drift'
    | 'bits'
    | 'tracks'
    | 'puddles'
    | 'tufts'
    | 'moss'
    | 'mould'
    | 'roots'
    | 'papers'
    | 'sprayed'
    | 'cracks'
    | 'strays'
    | 'smallThings';

/** One manner of coming in. */
type Manner = {
    /** How many rooms deep it is felt, the one at the border counted. */
    rooms: 1 | 2 | 3;
    /** How far in it reaches in that first room, against `minglingConfig.reach`; less in each room after. */
    reach: number;
    /** How many of the place's ways it comes by at once in the first room, from and to. */
    ways: readonly [number, number];
    /** The odds that it comes through an open way at all. */
    odds: number;
    /** The only ways it comes by, where not by any. */
    only?: readonly LeakKind[];
    /** The only ways it comes by past the first room. */
    ahead?: readonly LeakKind[];
    /** Its floor laid in whole, up to a straight line across the room. */
    isCut?: true;
    /** How much likelier it makes each kind of edge between the two. */
    edges: EdgeOdds;
};

export const manners = {
    /** Thinning over three rooms: damp, soot, whatever is carried on the feet or in the air. */
    seeps: {
        rooms: 3,
        reach: 1.25,
        ways: [2, 4],
        odds: 0.95,
        ahead: ['tracks', 'puddles', 'mould', 'moss', 'bits'],
        edges: { wide: 1.6, open: 1.1, door: 1, wall: 0.8 },
    },
    /** Blown in: heaped at the way in, and a little of it still underfoot a room further on. */
    drifts: {
        rooms: 2,
        reach: 1.7,
        ways: [2, 5],
        odds: 0.95,
        ahead: ['drift', 'bits', 'tracks', 'tufts'],
        edges: { open: 1.5, wide: 1.4, door: 0.8, wall: 0.8 },
    },
    /** Taking the place over: thick through the first room, plain in the second, and begun in the third. */
    swallows: {
        rooms: 3,
        reach: 2.6,
        ways: [4, 7],
        odds: 1,
        edges: { open: 1.8, wide: 1.8, door: 0.45, wall: 0.6 },
    },
    /** Run together: both places are in the rooms either side, and neither goes further. */
    mingles: { rooms: 1, reach: 1.5, ways: [3, 5], odds: 1, edges: { open: 1.6, wide: 1.8, door: 0.6, wall: 0.6 } },
    /** Told of ahead: its things turn up two rooms before it does, one at a time, and the border itself is a plain door. */
    heralds: {
        rooms: 3,
        reach: 1,
        ways: [1, 3],
        odds: 0.9,
        ahead: ['strays', 'smallThings', 'papers', 'bits'],
        edges: { door: 1.4, wide: 0.9, open: 0.6, wall: 1 },
    },
    /** Kept out: a shut door, and no more past it than would come in on somebody's shoes. */
    sill: {
        rooms: 1,
        reach: 0.3,
        ways: [1, 1],
        odds: 0.6,
        only: ['tracks', 'bits', 'tiles', 'drift', 'puddles'],
        edges: { door: 2.4, wide: 0.25, open: 0.15, wall: 1.1 },
    },
    /** Cut in: its floor and nothing else, whole and clean, to a line where it stops. */
    cuts: {
        rooms: 1,
        reach: 1.25,
        ways: [0, 1],
        odds: 0.9,
        isCut: true,
        edges: { wide: 2.2, open: 1.4, door: 0.5, wall: 0.7 },
    },
} as const satisfies Record<string, Manner>;

export type MannerId = keyof typeof manners;

/** How a place comes into those beside it: `as` a rule, and `into` each that it meets otherwise. */
type ComingIn = { as: MannerId; into?: Partial<Record<ZoneId, MannerId>> };

const comesIn: Record<ZoneId, ComingIn> = {
    // Water gets everywhere, but for where somebody minds the floor.
    spa: {
        as: 'seeps',
        into: {
            nightPools: 'mingles',
            poolrooms: 'mingles',
            cliffTerraces: 'mingles',
            palace: 'sill',
            gallery: 'sill',
            mainframe: 'sill',
            office: 'sill',
        },
    },
    nightPools: {
        as: 'seeps',
        into: { spa: 'mingles', poolrooms: 'mingles', cave: 'mingles', office: 'sill', gallery: 'sill' },
    },
    sauna: { as: 'mingles', into: { office: 'sill', hotel: 'heralds', winter: 'seeps', service: 'seeps' } },
    // It was never next door. It is only suddenly here.
    poolrooms: { as: 'cuts', into: { spa: 'mingles', nightPools: 'mingles', forest: 'swallows', sewer: 'seeps' } },
    service: {
        as: 'heralds',
        into: { hotel: 'sill', palace: 'sill', gallery: 'sill', works: 'mingles', sewer: 'mingles' },
    },
    office: {
        as: 'sill',
        into: {
            service: 'heralds',
            school: 'heralds',
            furnitureStore: 'heralds',
            street: 'heralds',
            parking: 'heralds',
        },
    },
    school: { as: 'heralds', into: { gallery: 'sill', palace: 'sill', field: 'drifts' } },
    hotel: { as: 'heralds', into: { palace: 'mingles', cliffTerraces: 'mingles', alley: 'sill', gallery: 'sill' } },
    palace: {
        as: 'sill',
        into: {
            hotel: 'mingles',
            amberHalls: 'mingles',
            celestial: 'mingles',
            gallery: 'mingles',
            cathedral: 'heralds',
        },
    },
    amberHalls: { as: 'drifts', into: { palace: 'mingles', gallery: 'sill', desert: 'mingles', catacombs: 'seeps' } },
    gallery: { as: 'sill', into: { palace: 'mingles', street: 'heralds', amberHalls: 'heralds' } },
    brutalist: { as: 'mingles', into: { palace: 'sill', gallery: 'sill', megastructure: 'swallows' } },
    megastructure: {
        as: 'swallows',
        into: { mainframe: 'sill', office: 'sill', fairHall: 'mingles', megablock: 'mingles' },
    },
    airport: { as: 'sill', into: { parking: 'heralds', office: 'heralds', hotel: 'heralds' } },
    mall: { as: 'sill', into: { parking: 'heralds', furnitureStore: 'heralds', arcade: 'heralds' } },
    viaduct: { as: 'cuts', into: { parking: 'mingles', megastructure: 'mingles' } },
    // Kept cold behind its doors. What gets out of it is only paper.
    mainframe: {
        as: 'sill',
        into: { megastructure: 'heralds', works: 'heralds', megablock: 'heralds', office: 'heralds' },
    },
    works: { as: 'seeps', into: { gasworks: 'mingles', mainframe: 'sill', hell: 'mingles', megastructure: 'mingles' } },
    gasworks: { as: 'drifts', into: { works: 'swallows', megastructure: 'swallows' } },
    parking: {
        as: 'seeps',
        into: { furnitureStore: 'heralds', office: 'sill', hotel: 'sill', street: 'mingles', alley: 'mingles' },
    },
    furnitureStore: { as: 'heralds', into: { parking: 'swallows', cornfield: 'sill' } },
    arcade: { as: 'heralds', into: { club: 'mingles', fairHall: 'mingles', palace: 'sill', megablock: 'mingles' } },
    club: { as: 'heralds', into: { arcade: 'mingles', alley: 'seeps', hotel: 'sill' } },
    street: {
        as: 'mingles',
        into: { hotel: 'sill', palace: 'sill', office: 'sill', gallery: 'sill', forest: 'heralds', flats: 'drifts' },
    },
    alley: { as: 'seeps', into: { street: 'mingles', hotel: 'sill', megablock: 'mingles' } },
    // Whoever comes in from it has only been out in the lane.
    oldTown: {
        as: 'heralds',
        into: { cemetery: 'mingles', cathedral: 'heralds', alley: 'mingles', street: 'mingles' },
    },
    megablock: {
        as: 'seeps',
        into: { street: 'mingles', alley: 'mingles', mainframe: 'sill', megastructure: 'mingles' },
    },
    flats: { as: 'heralds', into: { street: 'sill', megablock: 'mingles' } },
    houses: { as: 'heralds', into: { cornfield: 'sill', backyards: 'mingles' } },
    sewer: { as: 'seeps', into: { cave: 'mingles', catacombs: 'swallows', hell: 'sill' } },
    metro: { as: 'heralds', into: { sewer: 'seeps', works: 'mingles', club: 'seeps', cave: 'mingles' } },
    field: {
        as: 'drifts',
        into: { downs: 'mingles', cornfield: 'mingles', backyards: 'mingles', houses: 'swallows', fair: 'mingles' },
    },
    downs: { as: 'mingles', into: { houses: 'swallows', office: 'swallows', cemetery: 'drifts' } },
    cornfield: { as: 'drifts', into: { houses: 'seeps', backyards: 'swallows', furnitureStore: 'swallows' } },
    backyards: { as: 'mingles', into: { houses: 'swallows', flats: 'drifts', street: 'heralds' } },
    // Four walls keep it in.
    courtyard: { as: 'sill' },
    desert: { as: 'swallows', into: { forest: 'drifts', canyon: 'mingles', palace: 'drifts', downs: 'drifts' } },
    forest: {
        as: 'swallows',
        into: {
            field: 'mingles',
            downs: 'drifts',
            japaneseGarden: 'mingles',
            winterGarden: 'mingles',
            gallery: 'sill',
            winter: 'mingles',
        },
    },
    canyon: { as: 'drifts', into: { cave: 'mingles', desert: 'mingles' } },
    cave: {
        as: 'seeps',
        into: { sewer: 'swallows', catacombs: 'mingles', canyon: 'mingles', hell: 'mingles', palace: 'sill' },
    },
    fair: {
        as: 'drifts',
        into: { ghostPark: 'heralds', nightFair: 'mingles', fairHall: 'mingles', forest: 'heralds' },
    },
    ghostPark: { as: 'swallows', into: { forest: 'mingles', nightFair: 'drifts', field: 'drifts' } },
    nightFair: { as: 'heralds', into: { fair: 'mingles', fairHall: 'mingles', alley: 'drifts' } },
    fairHall: { as: 'heralds', into: { fair: 'mingles', nightFair: 'mingles', megastructure: 'mingles' } },
    winterGarden: { as: 'seeps', into: { gallery: 'sill', japaneseGarden: 'mingles', palace: 'heralds' } },
    japaneseGarden: { as: 'drifts', into: { winterGarden: 'mingles', forest: 'mingles', palace: 'heralds' } },
    cathedral: {
        as: 'heralds',
        into: { catacombs: 'mingles', cemetery: 'mingles', palace: 'mingles', hell: 'sill', cliffTerraces: 'mingles' },
    },
    // One house, and nobody has shut a door in it since the morning.
    cliffTerraces: {
        as: 'drifts',
        into: { hotel: 'mingles', spa: 'mingles', cathedral: 'mingles', cemetery: 'mingles', backyards: 'mingles' },
    },
    celestial: { as: 'heralds', into: { hell: 'cuts', palace: 'mingles', meadow: 'drifts', catacombs: 'cuts' } },
    meadow: { as: 'drifts', into: { hell: 'sill', cemetery: 'swallows', downs: 'mingles', field: 'mingles' } },
    skyway: { as: 'sill' },
    fallenSky: { as: 'drifts', into: { hell: 'mingles', skyway: 'sill' } },
    catacombs: { as: 'seeps', into: { cathedral: 'heralds', hell: 'mingles', palace: 'sill', gallery: 'sill' } },
    cemetery: { as: 'drifts', into: { cathedral: 'swallows', forest: 'mingles', street: 'heralds', palace: 'sill' } },
    // Heaven alone has a door it stops at.
    hell: { as: 'swallows', into: { celestial: 'cuts', skyway: 'sill', mainframe: 'seeps' } },
    sea: { as: 'swallows', into: { office: 'seeps', palace: 'drifts', gallery: 'drifts', mainframe: 'sill' } },
    winter: {
        as: 'swallows',
        into: {
            hotel: 'drifts',
            palace: 'drifts',
            sauna: 'drifts',
            spa: 'drifts',
            forest: 'mingles',
            mainframe: 'sill',
        },
    },
    swamp: { as: 'swallows', into: { palace: 'drifts', hotel: 'drifts', forest: 'seeps', ghostPark: 'seeps' } },
    bedroom: { as: 'sill' },
    realBedroom: { as: 'sill' },
    house: { as: 'sill' },
};

/** How the place `from` comes into the place `into` beside it. */
export const mannerOf = (from: ZoneId, into: ZoneId): Manner => {
    const coming: ComingIn = comesIn[from];
    return manners[coming.into?.[into] ?? coming.as];
};

/** The most rooms deep any place is felt in another. */
export const deepestSeep = Math.max(...Object.values(manners).map(({ rooms }) => rooms));

/** `odds` for the edge between two places, leaning to the kinds of way that suit how each of them comes into the other. */
export const thresholdOdds = (a: ZoneId, b: ZoneId, odds: EdgeOdds): EdgeOdds => {
    const [one, other] = [mannerOf(a, b).edges, mannerOf(b, a).edges];
    return Object.fromEntries(
        typedEntries(odds).map(([kind, weight = 0]) => [
            kind,
            weight * Math.sqrt((one[kind] ?? 1) * (other[kind] ?? 1)),
        ]),
    );
};
