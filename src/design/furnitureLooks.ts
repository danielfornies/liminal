import type { ChairKind } from '../construction/elements/surreal';
import type { TableLegs } from '../construction/props/homeProps';
import type { DeskStyle } from '../construction/props/officeProps';
import type { BenchKind } from '../construction/props/spaProps';
import type { MaterialKey } from '../materials/materialCatalog';
import type { ZoneId } from '../types/world';

/**
 * The odds of each kind of the furniture every place shares, in one zone: its benches and the wood their
 * seats are made of, the chairs round its tables, the legs of its tables and the build of its desks. A
 * bench in the forest is a split plank on two stumps, one in the megastructure a cast block lit along
 * its foot, and nowhere else either.
 */
export type FurnitureLook = {
    bench: Partial<Record<BenchKind, number>>;
    woods: readonly [MaterialKey, ...MaterialKey[]];
    chair: Partial<Record<ChairKind, number>>;
    table: Partial<Record<TableLegs, number>>;
    desk: Partial<Record<DeskStyle, number>>;
};

/** A home's furniture: anything a household might have gathered. */
const homely: FurnitureLook = {
    bench: { slats: 4, slab: 1.5, mesh: 1.5 },
    woods: ['teak', 'teak', 'saunaWood', 'saunaBench', 'woodPanel', 'plasticWhite'],
    chair: { joinery: 1 },
    table: { square: 2, turned: 1, trestle: 1, panel: 1 },
    desk: { pedestal: 5, twin: 1.4, panel: 2, teacher: 1.4, tube: 1.6 },
};

/** Offices, shops and the city: steel frames and moulded plastic. */
const institutional: FurnitureLook = {
    bench: { mesh: 3, slab: 1 },
    woods: ['plasticWhite', 'teak'],
    chair: { stacking: 1 },
    table: { tube: 3, square: 1 },
    desk: { pedestal: 5, twin: 1.4, panel: 2, tube: 1.6 },
};

/** Out of doors and down in the earth: rough timber. */
const rustic: FurnitureLook = {
    bench: { log: 3, park: 1 },
    woods: ['plankOld', 'bleachedWood'],
    chair: { rustic: 1 },
    table: { trestle: 3, square: 1 },
    desk: { teacher: 1 },
};

const furniture = {
    spa: { ...homely, bench: { slats: 4, slab: 1.5, changing: 1.5 }, woods: ['teak', 'teak', 'plasticWhite'] },
    service: { ...institutional, bench: { slats: 2, mesh: 2, changing: 1.5 } },
    nightPools: { ...homely, bench: { slab: 3, slats: 1, changing: 1 }, woods: ['teak'] },
    sauna: { ...rustic, bench: { slats: 4, changing: 1.5 }, woods: ['saunaWood', 'saunaBench'], chair: { joinery: 1 } },
    poolrooms: { ...institutional, bench: { slab: 3, changing: 1 } },
    street: { ...institutional, bench: { park: 3, mesh: 1 }, woods: ['plankOld', 'teak'] },
    alley: {
        ...institutional,
        bench: { park: 1, mesh: 1, slab: 1 },
        woods: ['plankOld'],
        chair: { stacking: 1, joinery: 1 },
    },
    oldTown: rustic,
    flats: homely,
    houses: homely,
    arcade: institutional,
    club: institutional,
    school: { ...institutional, bench: { slats: 1, mesh: 0.5 } },
    gallery: institutional,
    parking: { ...institutional, bench: { slab: 2, mesh: 1 } },
    megablock: institutional,
    sewer: { ...rustic, bench: { slab: 2, park: 1 }, woods: ['plankOld'] },
    metro: { ...institutional, bench: { slats: 2, park: 1.5 }, woods: ['teak', 'plankOld'] },
    hotel: {
        ...homely,
        bench: { slats: 2, slab: 1 },
        woods: ['woodPanel', 'teak'],
        table: { turned: 2, square: 1 },
        desk: { teacher: 1 },
    },
    palace: {
        ...homely,
        bench: { slab: 1, slats: 1 },
        woods: ['woodPanel'],
        chair: { gilt: 1 },
        table: { turned: 1 },
        desk: { teacher: 1 },
    },
    cathedral: {
        ...homely,
        bench: { slab: 1, slats: 1 },
        woods: ['pewOak'],
        chair: { joinery: 1 },
        table: { turned: 1 },
        desk: { teacher: 1 },
    },
    celestial: {
        ...homely,
        bench: { slab: 1, slats: 1 },
        woods: ['woodPanel'],
        chair: { gilt: 1 },
        table: { turned: 1 },
        desk: { teacher: 1 },
    },
    meadow: { ...homely, bench: { slab: 2, park: 1 }, woods: ['woodPanel'], chair: { gilt: 1 }, table: { turned: 1 } },
    skyway: { ...homely, bench: { slab: 1 }, woods: ['woodPanel'], chair: { gilt: 1 }, table: { turned: 1 } },
    fallenSky: { ...homely, bench: { slab: 1 }, woods: ['woodPanel'], chair: { gilt: 1 }, table: { turned: 1 } },
    brutalist: {
        ...institutional,
        bench: { slab: 4, slats: 1 },
        woods: ['teak'],
        chair: { cantilever: 2, joinery: 1 },
        table: { panel: 2, tube: 1 },
        desk: { panel: 2, tube: 1 },
    },
    amberHalls: {
        ...homely,
        bench: { slab: 3, slats: 1 },
        woods: ['teak'],
        table: { trestle: 1, panel: 1 },
        desk: { teacher: 1 },
    },
    bedroom: homely,
    realBedroom: homely,
    house: homely,
    megastructure: {
        bench: { monolith: 3, slab: 1 },
        woods: ['metalDark'],
        chair: { block: 1 },
        table: { plinth: 1 },
        desk: { console: 1 },
    },
    airport: { ...institutional, bench: { mesh: 2, slab: 1 } },
    mall: { ...institutional, bench: { slab: 2, mesh: 1 } },
    viaduct: { ...institutional, bench: { slab: 2, slats: 1 } },
    mainframe: { ...institutional, bench: { mesh: 2, slab: 1 } },
    office: { ...institutional, bench: { mesh: 1, slats: 1 } },
    field: { ...rustic, bench: { log: 2, park: 1 } },
    downs: { ...rustic, bench: { log: 2, park: 1 } },
    cornfield: { ...rustic, bench: { log: 2, park: 1 } },
    courtyard: { ...rustic, bench: { slab: 2, slats: 1 }, woods: ['teak'] },
    cliffTerraces: { ...rustic, bench: { slats: 3, slab: 1 }, woods: ['teak', 'walnut'] },
    backyards: { ...rustic, bench: { log: 2, park: 1 } },
    desert: { ...rustic, bench: { slab: 2, log: 1 }, woods: ['bleachedWood'] },
    furnitureStore: {
        ...homely,
        chair: { joinery: 2, stacking: 1, cantilever: 1 },
        table: { ...homely.table, tube: 1 },
    },
    forest: { ...rustic, bench: { log: 1 }, woods: ['plankOld'] },
    sea: { ...rustic, bench: { log: 1 }, woods: ['bleachedWood', 'plankOld'] },
    winter: { ...rustic, bench: { log: 1 }, woods: ['plankOld', 'cabinLog'] },
    swamp: { ...rustic, bench: { log: 1 }, woods: ['plankOld'] },
    works: { ...institutional, bench: { mesh: 2, slab: 1 }, woods: ['metalDark'] },
    gasworks: { ...institutional, bench: { slab: 2, mesh: 1 }, woods: ['plankOld'] },
    cemetery: { ...rustic, bench: { log: 1 }, woods: ['plankOld'] },
    fair: { ...rustic, bench: { park: 3, slats: 1 }, woods: ['plankOld', 'teak'], chair: { rustic: 1, stacking: 1 } },
    ghostPark: { ...rustic, bench: { park: 3, slats: 1 }, woods: ['plankOld'], chair: { rustic: 1, stacking: 1 } },
    nightFair: {
        ...rustic,
        bench: { park: 3, slats: 1 },
        woods: ['plankOld', 'teak'],
        chair: { rustic: 1, stacking: 1 },
    },
    fairHall: { ...rustic, bench: { park: 2, slats: 1 }, woods: ['teak'], chair: { stacking: 2, rustic: 1 } },
    japaneseGarden: { ...rustic, bench: { slab: 2, slats: 1 }, woods: ['pavilionTimber', 'teak'] },
    winterGarden: {
        ...rustic,
        bench: { park: 2, slats: 1 },
        woods: ['bleachedWood'],
        chair: { joinery: 1, rustic: 1 },
    },
    canyon: { ...rustic, bench: { log: 1, slab: 1 }, woods: ['bleachedWood'] },
    cave: { ...rustic, bench: { log: 1 }, woods: ['plankOld'] },
    catacombs: { ...rustic, bench: { log: 1 }, woods: ['plankOld'] },
    hell: { ...rustic, bench: { log: 1 }, woods: ['plankOld'] },
} as const satisfies Record<ZoneId, FurnitureLook>;

/** The furniture of the zone `zone`. */
export const furnitureOf = (zone: ZoneId): FurnitureLook => furniture[zone];
