import type { MaterialKey } from '../materials/materialCatalog';
import type { ChunkRecord, ZoneId } from '../types/world';
import { churchKindOf } from './churchWings';

/**
 * How a place frames what it opens through, the same round a doorway and round a window:
 * - `architrave`: a moulded casing on plinth blocks under a corniced head, and windows of small panes;
 * - `steel`: a pressed-steel frame, and windows split by slim mullions and a transom;
 * - `reveal`: nothing but the bare reveal, and windows set deep in a box standing out of the wall;
 * - `lintel`: a bare reveal under a heavy cast lintel running past it on both sides;
 * - `stone`: a broad flat surround of stone under a lintel, over a projecting sill;
 * - `tiled`: a band of tile rounded over at its edges, as round a pool;
 * - `timber`: plain boards, the head board running past the jambs, and a window cross of timber;
 * - `seam`: a bare reveal lined by a seam of cold light.
 */
export type OpeningStyle = 'architrave' | 'steel' | 'reveal' | 'lintel' | 'stone' | 'tiled' | 'timber' | 'seam';

/**
 * A zone's openings: their `style`, what doorway casings are made of (`casing`), and the frames its windows
 * draw from (`frames`), one picked per room.
 */
export type OpeningLook = {
    style: OpeningStyle;
    casing: MaterialKey;
    frames: readonly [MaterialKey, ...MaterialKey[]];
};

const openings = {
    spa: { style: 'tiled', casing: 'coping', frames: ['coping', 'chrome'] },
    service: { style: 'steel', casing: 'metalPaint', frames: ['metalPaint', 'metalDark'] },
    nightPools: { style: 'tiled', casing: 'nightTile', frames: ['nightTile', 'chrome'] },
    sauna: { style: 'timber', casing: 'saunaBench', frames: ['saunaBench'] },
    poolrooms: { style: 'tiled', casing: 'dreamWall', frames: ['dreamWall'] },
    street: { style: 'steel', casing: 'metalDark', frames: ['metalDark', 'metalPaint'] },
    alley: { style: 'steel', casing: 'metalRust', frames: ['metalRust', 'metalDark'] },
    flats: { style: 'architrave', casing: 'doorFrame', frames: ['doorFrame', 'metalDark'] },
    houses: { style: 'architrave', casing: 'doorFrame', frames: ['doorFrame', 'plasticWhite'] },
    arcade: { style: 'steel', casing: 'chrome', frames: ['chrome', 'metalDark'] },
    club: { style: 'steel', casing: 'metalDark', frames: ['metalDark', 'chrome'] },
    school: { style: 'steel', casing: 'metalPaint', frames: ['metalPaint', 'frame'] },
    gallery: { style: 'lintel', casing: 'galleryWhite', frames: ['chrome', 'metalDark'] },
    parking: { style: 'steel', casing: 'paintYellow', frames: ['metalPaint', 'paintYellow'] },
    megablock: { style: 'steel', casing: 'metalDark', frames: ['metalDark'] },
    sewer: { style: 'reveal', casing: 'sewerBrick', frames: ['sewerBrick'] },
    metro: { style: 'steel', casing: 'metroIron', frames: ['metalDark', 'paintCream'] },
    hotel: { style: 'architrave', casing: 'woodPanel', frames: ['woodPanel', 'doorFrame'] },
    palace: { style: 'architrave', casing: 'doorFrame', frames: ['doorFrame', 'gold'] },
    cathedral: { style: 'stone', casing: 'gothicStone', frames: ['gothicStone'] },
    celestial: { style: 'architrave', casing: 'spireMarble', frames: ['spireGold', 'spireMarble'] },
    meadow: { style: 'reveal', casing: 'heavenWhite', frames: ['heavenWhite'] },
    skyway: { style: 'reveal', casing: 'heavenWhite', frames: ['spireGold', 'heavenWhite'] },
    fallenSky: { style: 'reveal', casing: 'heavenWhite', frames: ['spireGold', 'heavenWhite'] },
    brutalist: { style: 'lintel', casing: 'boardConcrete', frames: ['boardConcrete', 'concrete'] },
    amberHalls: { style: 'stone', casing: 'amberStone', frames: ['amberStone', 'amberBronze'] },
    bedroom: { style: 'architrave', casing: 'doorFrame', frames: ['doorFrame'] },
    realBedroom: { style: 'architrave', casing: 'doorFrame', frames: ['doorFrame'] },
    house: { style: 'architrave', casing: 'doorFrame', frames: ['doorFrame'] },
    megastructure: { style: 'seam', casing: 'megaConcrete', frames: ['megaConcrete', 'megaPanel'] },
    airport: { style: 'steel', casing: 'metalPaint', frames: ['metalPaint', 'metalDark'] },
    mall: { style: 'steel', casing: 'metalPaint', frames: ['metalPaint', 'metalDark'] },
    viaduct: { style: 'steel', casing: 'concrete', frames: ['metalDark', 'metalPaint'] },
    mainframe: { style: 'steel', casing: 'serverBlack', frames: ['serverBlack', 'metalPaint'] },
    office: { style: 'steel', casing: 'metalPaint', frames: ['metalPaint', 'frame'] },
    field: { style: 'timber', casing: 'bleachedWood', frames: ['bleachedWood'] },
    downs: { style: 'timber', casing: 'bleachedWood', frames: ['bleachedWood'] },
    cornfield: { style: 'timber', casing: 'bleachedWood', frames: ['bleachedWood'] },
    courtyard: { style: 'architrave', casing: 'limestone', frames: ['metalDark'] },
    oldTown: { style: 'stone', casing: 'estateStone', frames: ['plankOld', 'estateStone'] },
    cliffTerraces: { style: 'reveal', casing: 'conventStone', frames: ['plankOld', 'conventStone'] },
    backyards: { style: 'timber', casing: 'plankOld', frames: ['plankOld'] },
    desert: { style: 'stone', casing: 'sandstone', frames: ['sandstone'] },
    furnitureStore: { style: 'steel', casing: 'frame', frames: ['frame', 'metalPaint'] },
    forest: { style: 'timber', casing: 'plankOld', frames: ['plankOld'] },
    sea: { style: 'timber', casing: 'bleachedWood', frames: ['bleachedWood', 'plankOld'] },
    winter: { style: 'timber', casing: 'plankOld', frames: ['plankOld'] },
    swamp: { style: 'timber', casing: 'plankOld', frames: ['plankOld'] },
    works: { style: 'steel', casing: 'metalRust', frames: ['metalRust', 'metalDark'] },
    gasworks: { style: 'steel', casing: 'metalRust', frames: ['metalRust'] },
    cemetery: { style: 'timber', casing: 'plankOld', frames: ['plankOld'] },
    fair: { style: 'timber', casing: 'plankOld', frames: ['plankOld', 'metalRust'] },
    ghostPark: { style: 'timber', casing: 'plankOld', frames: ['plankOld', 'metalRust'] },
    nightFair: { style: 'timber', casing: 'plankOld', frames: ['plankOld', 'metalRust'] },
    fairHall: { style: 'timber', casing: 'plankOld', frames: ['plankOld', 'metalRust'] },
    japaneseGarden: { style: 'timber', casing: 'pavilionTimber', frames: ['pavilionTimber'] },
    winterGarden: { style: 'lintel', casing: 'gardenIron', frames: ['gardenIron', 'gardenIron'] },
    canyon: { style: 'reveal', casing: 'canyonRock', frames: ['canyonRock'] },
    cave: { style: 'timber', casing: 'plankOld', frames: ['plankOld'] },
    catacombs: { style: 'timber', casing: 'plankOld', frames: ['plankOld'] },
    hell: { style: 'reveal', casing: 'hellBasalt', frames: ['hellBasalt'] },
} as const satisfies Record<ZoneId, OpeningLook>;

/** A basilica's, which has nothing of the Gothic about it (`churchWings.ts`). */
const basilicaOpenings: OpeningLook = { style: 'architrave', casing: 'basilicaMarble', frames: ['basilicaGold'] };

/** How a room, as its record keeps it, frames its doorways and windows: as its zone does, or as its wing of the church. */
export const openingsOf = ({ zone, finish }: Pick<ChunkRecord, 'zone' | 'finish'>): OpeningLook =>
    zone === 'cathedral' && churchKindOf(finish) === 'basilica' ? basilicaOpenings : openings[zone];
