import type { ChunkContext } from '../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../construction/edgeFrame';
import { type LaidCrossing, layCrossings } from '../construction/elements/crossings';
import { addMould } from '../construction/elements/mould';
import { addCreepingRoots } from '../construction/elements/overgrowth';
import { addDrift, addPuddle } from '../construction/elements/puddles';
import { placementOn, takeSpot, type WallFaces, type WallSpot, wallFacesOf } from '../construction/elements/wallFace';
import { markWall, type Papering, putUpPapers } from '../construction/elements/wallWorks';
import { addGrassTuft, addMossCushion } from '../construction/props/groundCover';
import { addLavaCracks } from '../construction/props/hellProps';
import { addSmallThing, type SmallThing } from '../construction/props/smallThings';
import { type MaterialKey, materialCatalog } from '../materials/materialCatalog';
import { graffitiPieces, graffitiTags, paperCells } from '../materials/wallSheets';
import { clamp } from '../shared/math';
import { hash, SeededRandom } from '../shared/random';
import { expandRect, rectAround } from '../shared/rect';
import type { PropPlacement, Vec2 } from '../types/geometry';
import { type Side, sides, type ZoneId } from '../types/world';
import { anyWay } from './archetypes/recipes';
import { finishedZone } from './finishes';
import { chunkStrangeness } from './strangeness';
import { type Stray, type StrayId, strays } from './strays';
import { transitionConfig } from './transitions';
import { zones } from './zones';

/**
 * How places leak into one another through their doorways. A few metres into a room, something of the place next
 * door has come in: wet footprints from the baths, sand blown in from the desert, its tiles showing through the
 * plaster round the door, a trolley left where no trolley belongs. And now and then a line runs on through the
 * wall from one to the other (`construction/elements/crossings.ts`).
 *
 * It all goes in after the room is finished and round whatever stands there, on streams of its own, and only in
 * a room whose record `mingles`, so no room visited before it did ever changes.
 */
export const minglingConfig = {
    /** The odds that a neighbour leaks in through a way between two places, by how open it is. */
    odds: { door: 0.8, wide: 0.92, open: 0.75 },
    /** How far in it reaches, in metres. */
    reach: { door: [2, 3.8], wide: [3, 5.5], open: [3.5, 6] },
    /** How many of its ways a place leaks by at once. */
    ways: [2, 4],
    /** Where the world frays, places stop leaking: the office door opens straight onto the desert. */
    fadesFrom: 0.55,
    /** A room already drawing this many triangles takes nothing more. */
    mostTriangles: 60_000,
} as const satisfies Record<string, unknown>;

/** What comes in underfoot, blown, trodden or washed in: patches of it, and what lies loose on them. */
type Drift = { lies: MaterialKey; bits?: readonly MaterialKey[] };

/** One way a place leaks into the next. */
type Leak = { odds?: number } & (
    | { by: 'tiles' }
    | { by: 'dado' }
    | { by: 'drift'; drift: Drift }
    | { by: 'bits'; bits: readonly MaterialKey[] }
    | { by: 'tracks'; print: MaterialKey }
    | { by: 'puddles' }
    | { by: 'tufts'; tuft: Extract<MaterialKey, 'grassTuft' | 'dryTuft' | 'flowerTuft' | 'poppyTuft'> }
    | { by: 'moss' }
    | { by: 'mould' }
    | { by: 'roots' }
    | { by: 'papers'; papers: Pick<Papering, 'material' | 'cells'> }
    | { by: 'sprayed' }
    | { by: 'cracks' }
    | { by: 'strays'; strays: readonly StrayId[] }
    | { by: 'smallThings'; things: readonly SmallThing[] }
);

const townPapers = { material: 'townPapers', cells: paperCells } as const satisfies Pick<
    Papering,
    'material' | 'cells'
>;
const housePapers = { material: 'housePapers', cells: paperCells } as const satisfies Pick<
    Papering,
    'material' | 'cells'
>;

const tiles: Leak = { by: 'tiles' };
const dado: Leak = { by: 'dado' };
const wetFeet: Leak = { by: 'tracks', print: 'wetFilm', odds: 2 };
const dusty = (print: MaterialKey): Leak => ({ by: 'tracks', print });
const left = (...ids: StrayId[]): Leak => ({ by: 'strays', strays: ids, odds: 1.8 });
const dropped = (...things: SmallThing[]): Leak => ({ by: 'smallThings', things });
const drifted = (lies: MaterialKey, ...bits: MaterialKey[]): Leak => ({
    by: 'drift',
    drift: { lies, ...(bits.length ? { bits } : {}) },
    odds: 2.2,
});

/** What each place leaks into its neighbours. The homes leak nothing, and nothing leaks into them. */
const leaks: Record<ZoneId, readonly Leak[]> = {
    spa: [
        wetFeet,
        { by: 'puddles' },
        tiles,
        dado,
        left('lounger', 'towelStand', 'spaStool', 'pottedPlant', 'wetFloorSign'),
        dropped('bottle', 'book', 'magazine'),
    ],
    nightPools: [
        wetFeet,
        { by: 'puddles', odds: 1.5 },
        tiles,
        dado,
        { by: 'mould', odds: 0.5 },
        left('lounger', 'poolRing', 'beachBall', 'towelStand'),
    ],
    sauna: [
        wetFeet,
        { by: 'puddles' },
        dado,
        { by: 'bits', bits: ['leafBirch', 'birchShade', 'birchLeaf'] },
        left('bucket', 'vihta', 'woodenTub', 'spaStool'),
    ],
    poolrooms: [
        tiles,
        { by: 'dado', odds: 2 },
        wetFeet,
        { by: 'puddles' },
        left('poolRing', 'beachBall', 'kickboard'),
        dropped('rubberDuck', 'paperBoat', 'seashell'),
    ],
    service: [
        dusty('wetFilm'),
        dado,
        { by: 'puddles', odds: 0.6 },
        left('mopBucket', 'wetFloorSign', 'cleaningTrolley', 'laundryCart', 'serviceDrum'),
        { by: 'papers', papers: housePapers, odds: 0.5 },
    ],
    office: [
        tiles,
        left('officeChair', 'paperSpill', 'boxStack', 'wasteBin', 'mailTrolley'),
        { by: 'bits', bits: ['parchment', 'plasticWhite'] },
        dropped('papers', 'folder', 'mug', 'takeawayCup', 'telephone'),
    ],
    school: [
        tiles,
        dado,
        left('stackedChairs', 'gymBench', 'gymMats', 'toyBlocks'),
        { by: 'papers', papers: housePapers },
        { by: 'bits', bits: ['parchment', 'plasticYellow', 'paintBlue'] },
        dropped('book', 'bookStack', 'apple', 'spinningTop', 'openBook'),
    ],
    hotel: [
        tiles,
        dado,
        left('luggageCart', 'roomTray', 'serviceTrolley', 'suitcases', 'giltChair'),
        dropped('cupAndSaucer', 'newspaper', 'letter', 'plate'),
    ],
    palace: [
        tiles,
        dado,
        left('giltChair', 'suitcases'),
        { by: 'bits', bits: ['petalPale', 'blossom', 'spireGold'] },
        dropped('cupAndSaucer', 'handMirror', 'mask', 'candle', 'letters'),
    ],
    amberHalls: [
        tiles,
        dado,
        drifted('amberSand'),
        dusty('amberSand'),
        left('rubble', 'galleryBench'),
        dropped('bowl', 'hourglass'),
    ],
    gallery: [
        tiles,
        dado,
        left('galleryBench', 'boxStack', 'giltChair'),
        { by: 'papers', papers: townPapers, odds: 0.5 },
        dropped('papers', 'takeawayCup', 'compass'),
    ],
    brutalist: [tiles, dado, { by: 'puddles' }, dusty('hellAsh'), left('rubble', 'stackedChairs')],
    megastructure: [tiles, dado, { by: 'puddles' }, left('serviceDrum', 'crates', 'trafficCones'), dusty('hellAsh')],
    mainframe: [
        { by: 'papers', papers: townPapers, odds: 0.3 },
        dado,
        left('officeChair', 'crates', 'paperSpill'),
        { by: 'bits', bits: ['punchCard', 'plasticWhite'], odds: 1.5 },
    ],
    // Oil trodden out of the shops, soot, and whatever fell off the machines.
    works: [
        { by: 'tracks', print: 'inkBlack', odds: 2 },
        { by: 'puddles' },
        dusty('hellAsh'),
        dado,
        { by: 'bits', bits: ['metalRust', 'metalDark'] },
        left('serviceDrum', 'crates', 'trafficCones', 'oilDrum'),
    ],
    // Cinders blown in over the sill, tyres, drums and black rain.
    gasworks: [
        { ...drifted('slagGround', 'charredWood', 'metalRust'), odds: 3 },
        dusty('hellAsh'),
        { by: 'puddles', odds: 1.4 },
        { by: 'cracks' },
        left('tyres', 'oilDrum', 'rubble', 'serviceDrum'),
        dropped('can'),
    ],
    parking: [
        dusty('inkBlack'),
        { by: 'puddles' },
        tiles,
        left('trafficCones', 'tyres', 'oilDrum', 'shopTrolley'),
        { by: 'sprayed', odds: 0.6 },
        dropped('can', 'takeawayCup'),
    ],
    furnitureStore: [
        tiles,
        dado,
        left('shopTrolley', 'mattresses', 'boxStack', 'pottedPlant'),
        { by: 'bits', bits: ['cardboard', 'plasticYellow'] },
        dropped('plush', 'mug', 'bowl'),
    ],
    arcade: [
        tiles,
        dado,
        left('cabinet', 'arcadeStool', 'foodTable'),
        { by: 'bits', bits: ['plasticRed', 'plasticYellow', 'paintTeal', 'gold'] },
        { by: 'papers', papers: townPapers },
        dropped('can', 'takeawayCup', 'plush'),
    ],
    club: [
        { by: 'papers', papers: townPapers, odds: 1.4 },
        { by: 'sprayed' },
        { by: 'puddles' },
        dado,
        left('arcadeStool', 'trashBags', 'crates'),
        { by: 'bits', bits: ['toyPink', 'chrome', 'paintTeal'] },
        dropped('bottle', 'tumbler', 'can'),
    ],
    street: [
        { by: 'puddles', odds: 1.4 },
        dusty('wetFilm'),
        { by: 'papers', papers: townPapers },
        { by: 'sprayed', odds: 0.7 },
        left('trafficCones', 'cafeChair', 'trashBags'),
        { by: 'bits', bits: ['autumnLeaf', 'parchment'] },
        dropped('newspaper', 'takeawayCup', 'can'),
    ],
    alley: [
        { by: 'puddles', odds: 1.6 },
        { by: 'sprayed', odds: 1.6 },
        { by: 'papers', papers: townPapers },
        { by: 'mould', odds: 0.6 },
        left('trashBags', 'crates', 'cafeChair', 'oilDrum'),
        dusty('wetFilm'),
        dropped('bottle', 'can', 'newspaper'),
    ],
    flats: [
        tiles,
        dado,
        { by: 'papers', papers: townPapers, odds: 0.6 },
        { by: 'mould', odds: 0.5 },
        left('trashBags', 'suitcases', 'boxStack'),
        dropped('newspaper', 'letter', 'bottle'),
    ],
    // What the garden sends in under the doors, and damp.
    houses: [
        { by: 'mould', odds: 1.2 },
        { by: 'moss', odds: 0.8 },
        { by: 'tufts', tuft: 'grassTuft', odds: 0.6 },
        { by: 'papers', papers: housePapers, odds: 0.4 },
        dropped('letter', 'newspaper'),
    ],
    megablock: [
        { by: 'puddles', odds: 2 },
        dusty('wetFilm'),
        { by: 'papers', papers: townPapers, odds: 1.4 },
        { by: 'sprayed' },
        tiles,
        left('crates', 'trashBags', 'arcadeStool'),
        dropped('takeawayCup', 'bowl', 'can'),
    ],
    sewer: [
        { by: 'puddles', odds: 2 },
        { by: 'mould', odds: 1.6 },
        { by: 'moss' },
        dusty('peat'),
        dado,
        left('oilDrum', 'rubble'),
    ],
    // Soot off the rails, tickets, and tiles off the walls.
    metro: [
        { by: 'tracks', print: 'inkBlack', odds: 1.2 },
        tiles,
        dado,
        { by: 'papers', papers: townPapers, odds: 0.8 },
        { by: 'puddles', odds: 0.6 },
        left('crates', 'serviceDrum'),
        dropped('papers', 'takeawayCup', 'can'),
    ],
    field: [
        drifted('grass'),
        { by: 'tufts', tuft: 'grassTuft', odds: 1.4 },
        dusty('peat'),
        { by: 'roots', odds: 0.6 },
        left('stones'),
    ],
    downs: [drifted('downsTurf'), { by: 'tufts', tuft: 'grassTuft', odds: 1.6 }, { by: 'roots', odds: 0.3 }],
    cornfield: [dusty('peat'), { by: 'tufts', tuft: 'dryTuft', odds: 1.6 }],
    // Nothing gets into a court: each is one thing between four walls.
    courtyard: [{ by: 'moss' }],
    backyards: [
        drifted('grass'),
        { by: 'tufts', tuft: 'grassTuft', odds: 1 },
        { by: 'puddles', odds: 0.6 },
        { by: 'moss' },
        left('lotChair', 'wheelbarrow'),
    ],
    desert: [{ ...drifted('sand'), odds: 4 }, dusty('sand'), { by: 'tufts', tuft: 'dryTuft' }, left('stones')],
    forest: [
        drifted('forestFloor', 'autumnLeaf', 'birchLeaf', 'leafOlive'),
        { by: 'roots', odds: 1.6 },
        { by: 'moss' },
        { by: 'tufts', tuft: 'grassTuft', odds: 0.6 },
        left('log', 'stump', 'fern', 'toadstools', 'boughs'),
    ],
    // Sand on the wind, and wet.
    sea: [
        { ...drifted('beachSand'), odds: 4 },
        { by: 'tracks', print: 'beachSand', odds: 2 },
        { by: 'puddles', odds: 3 },
        left('stones', 'log'),
    ],
    // Snow blown in over the sill and trodden further, frost still lying on it.
    winter: [
        { ...drifted('winterSnow'), odds: 4.5 },
        { by: 'tracks', print: 'winterSnow', odds: 2.5 },
        { by: 'puddles', odds: 1.2 },
        { by: 'bits', bits: ['winterSnow', 'fallIce'], odds: 0.8 },
        left('sled', 'snowshoes', 'log', 'boughs', 'stones'),
        dropped('can', 'mug', 'candle'),
    ],
    // Mud trodden in, and what drips off whoever trod it.
    swamp: [
        { ...drifted('swampMud'), odds: 4 },
        { by: 'tracks', print: 'swampMud', odds: 3 },
        { by: 'puddles', odds: 2 },
        { by: 'roots' },
    ],
    canyon: [
        { ...drifted('canyonSand'), odds: 3 },
        dusty('canyonSand'),
        { by: 'tufts', tuft: 'dryTuft' },
        left('stones', 'rockPile'),
    ],
    cave: [
        { by: 'puddles', odds: 1.6 },
        { by: 'moss', odds: 1.4 },
        dusty('peat'),
        { by: 'mould', odds: 0.6 },
        left('rockPile', 'stones', 'toadstools'),
    ],
    fair: [
        drifted('fairGround', 'fairRed', 'fairYellow', 'fairCream'),
        { by: 'papers', papers: townPapers },
        { by: 'tufts', tuft: 'grassTuft', odds: 0.7 },
        dusty('peat'),
        left('popcornCart', 'beachBall', 'crates', 'lotChair'),
        dropped('plush', 'puppet', 'apple'),
    ],
    ghostPark: [
        drifted('parkGround', 'birchLeaf', 'autumnLeaf', 'birchShade'),
        { by: 'roots' },
        { by: 'moss' },
        { by: 'tufts', tuft: 'grassTuft' },
        left('stump', 'boughs', 'toadstools', 'lotChair'),
        dropped('mask', 'plush'),
    ],
    nightFair: [
        { by: 'bits', bits: ['fairRed', 'fairYellow', 'fairTeal', 'fairCream'], odds: 2 },
        drifted('fairGround'),
        { by: 'papers', papers: townPapers },
        { by: 'puddles', odds: 0.6 },
        left('popcornCart', 'beachBall', 'crates', 'arcadeStool'),
        dropped('plush', 'puppet', 'takeawayCup'),
    ],
    fairHall: [
        { by: 'bits', bits: ['fairRed', 'fairYellow', 'fairBlue', 'fairCream'], odds: 2 },
        tiles,
        { by: 'papers', papers: townPapers },
        left('popcornCart', 'beachBall', 'crates', 'trafficCones'),
        dropped('plush', 'mask', 'takeawayCup'),
    ],
    japaneseGarden: [
        drifted('forestFloor', 'leafAutumn'),
        { by: 'moss', odds: 1.8 },
        { by: 'bits', bits: ['petalPale', 'blossomPink'], odds: 0.8 },
        left('fern', 'stones'),
    ],
    winterGarden: [
        drifted('forestFloor', 'leafOlive'),
        { by: 'puddles', odds: 1.2 },
        { by: 'roots' },
        { by: 'moss', odds: 1.6 },
        left('fern', 'toadstools'),
    ],
    cathedral: [
        tiles,
        dado,
        left('pew', 'votives', 'candles', 'rubble'),
        { by: 'bits', bits: ['stainedBlue', 'stainedRuby', 'stainedAmber'] },
        { by: 'moss', odds: 0.5 },
        dropped('candle', 'openBook'),
    ],
    celestial: [
        tiles,
        dado,
        { by: 'bits', bits: ['spireGold', 'blossom', 'petalPale'], odds: 2 },
        left('candles', 'giltChair'),
    ],
    meadow: [
        { by: 'tufts', tuft: 'flowerTuft', odds: 2 },
        drifted('heavenLawn', 'petalPale', 'blossomPink', 'petalBlue'),
        { by: 'bits', bits: ['petalPale', 'blossomPink'], odds: 1.4 },
        left('sunflower', 'stones'),
    ],
    skyway: [{ by: 'bits', bits: ['petalPale', 'spireGold'] }, dropped('paperBoat', 'compass', 'pocketWatch')],
    fallenSky: [drifted('hellAsh', 'hellBone'), dusty('hellAsh'), { by: 'cracks' }],
    catacombs: [
        dusty('catacombFloor'),
        drifted('catacombFloor', 'bone'),
        { by: 'mould', odds: 0.6 },
        left('boneHeap', 'candles', 'fallenSlab', 'rubble'),
        dado,
    ],
    cemetery: [
        drifted('grass', 'autumnLeaf', 'yewHedge'),
        { by: 'moss' },
        { by: 'roots' },
        dusty('peat'),
        left('graveLantern', 'stones', 'candles'),
        dropped('flowers', 'candle'),
    ],
    hell: [
        drifted('hellAsh', 'hellBone', 'charredWood'),
        { by: 'cracks', odds: 1.6 },
        dusty('hellAsh'),
        left('brazier', 'bonePile', 'rubble'),
    ],
    bedroom: [],
    realBedroom: [],
    house: [],
};

/** A way in from the place next door: what lies beyond, and how far in what has come through it reaches. */
type Way = { side: Side; from: ZoneId; finish: number; span: Vec2; reach: number };

type Site = { context: ChunkContext; way: Way; random: SeededRandom; walls: () => WallFaces };

/** Something of the way's, `depth` metres in at a place along the opening that spreads out with it. */
const inside = ({ way: { side, span }, random, context }: Site, depth: number): Vec2 => {
    const spread = depth * 0.35;
    const along = clamp(random.range(span[0] - spread, span[1] + spread), 0.4, context.size - 0.4);
    const [x, , z] = wallFacePoint(side, along, 0, depth);
    return [x, z];
};

const isBuilt = (context: ChunkContext): boolean => !context.info.ground;

/** Loose tiles of the next place's floor, close set at the door and further apart the further in. */
const tilesComeLoose = (site: Site): boolean => {
    const { context, way, random } = site;
    const material = finishedZone(zones[way.from], way.finish).materials.floor;
    if (zones[way.from].terrain || material === context.info.zone.materials.floor) return false;

    const size = random.pick([0.15, 0.2, 0.3, 0.45]);
    const reach = way.reach * 0.8;
    const middle = (way.span[0] + way.span[1]) / 2;
    const half = Math.min((way.span[1] - way.span[0]) / 2, 2.6);
    let laid = 0;
    for (let depth = size / 2 + 0.03; depth < reach && laid < 90; depth += size) {
        for (let along = middle - half + size / 2; along <= middle + half - size / 2 + 0.001; along += size) {
            const further = depth / reach;
            if (!random.chance(0.95 * (1 - further) ** 1.7)) continue;

            const [x, , z] = wallFacePoint(way.side, along, 0, depth);
            const position: Vec2 = [x + random.range(-0.04, 0.04) * further, z + random.range(-0.04, 0.04) * further];
            if (!context.isClear(rectAround(position, size * 0.7))) continue;

            const yaw = random.range(-0.5, 0.5) * further ** 2;
            const height = random.range(0.012, 0.02);
            context.mesh.orientedBox(
                material,
                [position[0], context.groundHeight(position) + height / 2, position[1]],
                [size - 0.012, height, size - 0.012],
                [0, yaw, 0],
            );
            laid++;
        }
    }
    return laid > 0;
};

/** The next place's wall coming through this one's beside the door, tile by tile, ragged at its edge. */
const wallShowsThrough = (site: Site): boolean => {
    const { context, way, random } = site;
    const material = finishedZone(zones[way.from], way.finish).materials.wallLower;
    if (material === context.info.zone.materials.wallLower || materialCatalog[material].kind !== 'standard')
        return false;

    const size: Vec2 = [random.range(1, 2.4), random.range(0.9, 2)];
    const spot = nearTheDoor(site, size, [0.12, 0.12]);
    if (!spot) return false;

    const cell = random.pick([0.1, 0.15, 0.2]);
    const doorward = towardsDoor(site, spot);
    const [columns, rows] = [Math.floor(size[0] / cell), Math.floor(size[1] / cell)];
    context.withFrame({ ...placementOn(spot.face, spot.x), elevation: 0, decay: 'whole' }, () => {
        for (let column = 0; column < columns; column++)
            for (let row = 0; row < rows; row++) {
                const away = (doorward > 0 ? columns - 1 - column : column) / columns;
                if (!random.chance(1.25 - Math.hypot(away, (row / rows) * 0.9) * 1.25)) continue;

                const x = -size[0] / 2 + column * cell;
                const y = spot.bottom + row * cell;
                const proud = random.range(0.007, 0.012);
                context.mesh.box(
                    material,
                    [x + 0.004, y + 0.004, 0],
                    [x + cell - 0.004, y + cell - 0.004, proud],
                    ['n'],
                );
            }
    });
    return true;
};

/** Bare wall beside the way in, `size` across, its foot somewhere in `bottom`. */
const nearTheDoor = ({ way, walls, random }: Site, size: Vec2, bottom: Vec2): WallSpot | undefined => {
    const doorway = wallFacePoint(way.side, (way.span[0] + way.span[1]) / 2, 0);
    const half = (way.span[1] - way.span[0]) / 2;
    return takeSpot(walls(), random, size, bottom, ({ face, x }) => {
        const { position } = placementOn(face, x);
        return (
            face.side === way.side &&
            Math.hypot(position[0] - doorway[0], position[1] - doorway[2]) < half + size[0] / 2 + way.reach * 0.6
        );
    });
};

/** Which way along a spot's face the door lies: to its right (`1`) or its left. */
const towardsDoor = ({ way }: Site, spot: WallSpot): 1 | -1 => {
    const doorway = wallFacePoint(way.side, (way.span[0] + way.span[1]) / 2, 0);
    const [here, right] = [placementOn(spot.face, spot.x).position, placementOn(spot.face, spot.x + 1).position];
    const along = (right[0] - here[0]) * (doorway[0] - here[0]) + (right[1] - here[1]) * (doorway[2] - here[1]);
    return along > 0 ? 1 : -1;
};

/** Little flat things strewn over the floor: leaves, petals, tickets, scraps of paper. */
const strew = (site: Site, bits: readonly MaterialKey[], count: number): boolean => {
    const { context, way, random } = site;
    let lying = 0;
    for (let bit = 0; bit < count; bit++) {
        const [x, z] = inside(site, 0.1 + way.reach * random.next() ** 1.4);
        if (!context.isClear(rectAround([x, z], 0.05))) continue;

        const [length, width] = [random.range(0.03, 0.075), random.range(0.02, 0.045)];
        const heading = random.range(0, Math.PI * 2);
        const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
        const ground = context.groundHeight([x, z]) + 0.024 + bit * 0.0001;
        const curl = random.range(0, 0.014);
        context.mesh.quad(
            random.pick(bits),
            [
                [x - ux * length, ground, z - uz * length],
                [x - uz * width, ground + curl, z + ux * width],
                [x + ux * length, ground, z + uz * length],
                [x + uz * width, ground + curl, z - ux * width],
            ],
            [0, 1, 0],
        );
        lying++;
    }
    return lying > 0;
};

/** How much wider than its heap a patch of ground runs out before the last of it is gone. */
const driftSpread = 1.7;

/** Ground blown or trodden in: heaped at the sill in ragged patches that thin out across the floor. */
const driftIn = (site: Site, { lies, bits }: Drift): boolean => {
    const { context, way, random } = site;
    if (!isBuilt(context)) return false;

    let lying = 0;
    for (let patch = random.integer(14, 26); patch > 0; patch--) {
        const further = random.next() ** 1.8;
        const radius = (0.75 - 0.6 * further) * random.range(0.5, 1);
        const at = inside(site, 0.1 + further * way.reach);
        if (!context.isClear(rectAround(at, radius * 1.7))) continue;

        addDrift(context, at, [radius * driftSpread, radius * random.range(0.5, 1) * driftSpread], lies, 0.012);
        lying++;
    }
    if (bits) strew(site, bits, random.integer(20, 50));
    return lying > 0;
};

/** Someone's footprints, in at the door and fading out as whatever was on their feet wore off. */
const walkIn = (site: Site, print: MaterialKey): boolean => {
    const { context, way, random } = site;
    if (!isBuilt(context)) return false;

    const barefoot = print === 'wetFilm' && random.chance(0.7);
    let printed = 0;
    for (let walker = random.integer(1, 3); walker > 0; walker--) {
        let [x, z] = inside(site, 0.15);
        const [ahead, , aheadZ] = wallFacePoint(way.side, 0, 0, 1);
        const [near, , nearZ] = wallFacePoint(way.side, 0, 0, 0);
        let heading = Math.atan2(aheadZ - nearZ, ahead - near) + random.range(-0.25, 0.25);
        const outward = random.chance(0.3);
        const steps = Math.round((way.reach * random.range(1, 1.7)) / 0.42);
        for (let step = 0; step < steps; step++) {
            const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
            const foot = step % 2 ? 1 : -1;
            const at: Vec2 = [x - uz * 0.09 * foot, z + ux * 0.09 * foot];
            if (!context.isClear(rectAround(at, 0.2))) break;

            const worn = 1 - (step / steps) * 0.65;
            const facing = outward ? -1 : 1;
            const oval = (along: number, [length, width]: Vec2) => {
                const middle: Vec2 = [at[0] + ux * along * facing, at[1] + uz * along * facing];
                context.mesh.polygon(
                    print,
                    Array.from({ length: 9 }, (_, corner): Vec2 => {
                        const angle = (corner / 9) * Math.PI * 2;
                        const [u, v] = [Math.cos(angle) * length * worn, Math.sin(angle) * width * worn];
                        return [middle[0] + ux * u - uz * v, middle[1] + uz * u + ux * v];
                    }),
                    0.026,
                );
            };
            oval(0.05, [0.085, 0.045]);
            oval(-0.085, [0.04, 0.034]);
            if (barefoot)
                for (let toe = 0; toe < 4; toe++) {
                    const across = (toe - 1.5) * 0.02;
                    const along = 0.155 - Math.abs(toe - 1) * 0.012;
                    const middle: Vec2 = [
                        at[0] + ux * along * facing - uz * across,
                        at[1] + uz * along * facing + ux * across,
                    ];
                    context.mesh.disc(print, middle, [0, 0.009 * worn], 0.026);
                }
            printed++;
            heading += random.range(-0.16, 0.16);
            [x, z] = [x + ux * 0.42, z + uz * 0.42];
        }
    }
    return printed > 0;
};

const puddlesStand = (site: Site): boolean => {
    const { context, way, random } = site;
    if (!isBuilt(context)) return false;

    let standing = 0;
    for (let puddle = random.integer(2, 5); puddle > 0; puddle--) {
        const depth = 0.4 + random.next() * way.reach * 0.8;
        const radius = random.range(0.15, 0.55) * (1 - depth / (way.reach * 1.6));
        const at = inside(site, depth);
        if (!context.isClear(rectAround(at, radius * 1.9))) continue;

        addPuddle(context, at, [radius, radius * random.range(0.45, 1)], { material: 'wetFilm', height: 0.03 });
        standing++;
    }
    return standing > 0;
};

/** What grows next door, come up on this side of the wall: thick by the door, and one or two further in. */
const growIn = (site: Site, count: number, grow: (at: Vec2, further: number) => void): boolean => {
    const { context, way, random } = site;
    let grown = 0;
    for (let plant = 0; plant < count; plant++) {
        const further = random.next() ** 1.6;
        const at = inside(site, 0.1 + further * way.reach);
        if (
            !context.isClear(rectAround(at, 0.15)) ||
            !context.placement.isFree(rectAround(at, 0.1), { ignoreDoorways: true, borderMargin: 0 })
        )
            continue;

        grow(at, further);
        grown++;
    }
    return grown > 0;
};

/** Sets something down in the open a little way in, with a walk left all round it. */
const setDown = (site: Site, half: Vec2, clearance: number): PropPlacement | undefined => {
    const { context, way, random } = site;
    const reach = Math.max(...half);
    for (let attempt = 0; attempt < 14; attempt++) {
        const at = inside(site, random.range(1.4, way.reach + 1.6));
        const footprint = rectAround(at, reach);
        const round = expandRect(footprint, clearance);
        if (Math.min(round.x0, round.z0, context.size - round.x1, context.size - round.z1) < 0.15) continue;
        if (!context.isClear(round) || !context.placement.isFree(footprint) || context.isKeptClear(at, reach)) continue;

        context.placement.reserve(footprint);
        return anyWay(random, at);
    }
    return undefined;
};

const mingleBy = (site: Site, leak: Leak): boolean => {
    const { context, random, way } = site;
    switch (leak.by) {
        case 'tiles':
            return tilesComeLoose(site);
        case 'dado':
            return wallShowsThrough(site);
        case 'drift':
            return driftIn(site, leak.drift);
        case 'bits':
            return strew(site, leak.bits, random.integer(16, 45));
        case 'tracks':
            return walkIn(site, leak.print);
        case 'puddles':
            return puddlesStand(site);
        case 'tufts':
            return growIn(site, random.integer(10, 26), (at, further) =>
                addGrassTuft(context, random, at, random.range(0.18, 0.5) * (1 - further * 0.5), leak.tuft),
            );
        case 'moss':
            return growIn(site, random.integer(4, 10), (at, further) =>
                addMossCushion(context, random, at, random.range(0.1, 0.28) * (1 - further * 0.5)),
            );
        case 'mould': {
            const radius = random.range(0.35, 0.8);
            const spot = nearTheDoor(site, [radius * 3, radius * 3], [0.1, 0.9]);
            if (!spot) return false;

            context.withFrame({ ...placementOn(spot.face, spot.x), elevation: 0, decay: 'whole' }, () =>
                addMould(context, [0, spot.bottom + radius * 1.5], radius, spot.face.top),
            );
            return true;
        }
        case 'roots': {
            const half = random.range(0.6, 1.3);
            const top = random.range(1.4, 2.6);
            const spot = nearTheDoor(site, [half * 2, top], [0.07, 0.07]);
            if (!spot) return false;

            context.withFrame({ ...placementOn(spot.face, spot.x), elevation: 0, decay: 'whole' }, () =>
                addCreepingRoots(context, half, top),
            );
            return true;
        }
        case 'papers':
            return putUpPapers(wallSite(site), {
                ...leak.papers,
                size: [0.42, 0.6],
                hung: random.pick(['row', 'pasted', 'row'] as const),
                count: [1, 3],
                bottom: [0.9, 1.3],
            });
        case 'sprayed':
            return random.chance(0.5)
                ? markWall(wallSite(site), 'graffiti', random.pick(graffitiTags), {
                      size: [0.9, 0.9],
                      bottom: [0.7, 1.2],
                      askew: 0.12,
                  })
                : markWall(wallSite(site), 'graffiti', random.pick(graffitiPieces), {
                      size: [2, 1],
                      bottom: [0.5, 1],
                      askew: 0.05,
                  });
        case 'cracks': {
            if (!isBuilt(context)) return false;

            const at = inside(site, random.range(0.6, way.reach * 0.6));
            if (!context.isClear(rectAround(at, 0.4))) return false;

            addLavaCracks(context, at, random.range(1, 2), random.integer(1, 2));
            return true;
        }
        case 'strays': {
            if (context.isSpokenFor) return false;

            const stray: Stray = strays[random.pick(leak.strays)];
            const placement = setDown(site, stray.half, 0.75);
            if (!placement) return false;

            stray.place(context, placement, random);
            return true;
        }
        case 'smallThings': {
            const placement = setDown(site, [0.12, 0.12], 0.05);
            if (!placement) return false;

            addSmallThing(context, placement, random.pick(leak.things), random);
            return true;
        }
    }
};

/** The site with only the wall beside the door to work on, for what the wall works put up. */
const wallSite = ({ context, way, random, walls }: Site) => ({
    context,
    random,
    walls: { ...walls(), faces: walls().faces.filter(({ side }) => side === way.side) },
});

/** The openings of a room that another place leaks in through, at its own floor's level. */
const waysIn = (context: ChunkContext, stream: (name: string) => SeededRandom): Way[] => {
    const { edges, record } = context.info;
    return sides.flatMap((side): Way[] => {
        const { shape, neighbor, level } = edges[side];
        const span = openSpanOf(shape);
        if (!span || shape.kind === 'wall' || neighbor.zone === record.zone) return [];
        if (isBuilt(context) && Math.abs(level) > 0.05) return [];
        if (!leaks[neighbor.zone].length || !leaks[record.zone].length) return [];

        const random = stream(`way ${side}`);
        if (!random.chance(minglingConfig.odds[shape.kind])) return [];

        const [least, most] = minglingConfig.reach[shape.kind];
        const reach = random.range(least, most);
        return [{ side, from: neighbor.zone, finish: neighbor.finish ?? 0, span, reach }];
    });
};

/** What came into a room from next door, for the checks. */
export type Mingled = { side: Side; from: ZoneId; by: Leak['by'] };

/**
 * Lets the places next door into a finished room through its ways in, and lays its half of whatever line runs on
 * through its walls. Draws only from streams of its own, after everything the room holds.
 */
export const mingle = (context: ChunkContext): { mingled: Mingled[]; crossings: LaidCrossing[] } => {
    const { record, coordinates, worldSeed } = context.info;
    if (!record.mingles || context.isHome || context.mesh.layoutTriangles > minglingConfig.mostTriangles)
        return { mingled: [], crossings: [] };

    const stream = (name: string) =>
        new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'mingling', name));
    const crossings = layCrossings(context, (side) => stream(`crossing ${side}`));
    for (const { side, along, reach } of crossings) {
        const [a, , b] = wallFacePoint(side, along, 0, 0);
        const [c, , d] = wallFacePoint(side, along, 0, reach);
        context.placement.reserve(
            expandRect({ x0: Math.min(a, c), z0: Math.min(b, d), x1: Math.max(a, c), z1: Math.max(b, d) }, 0.3),
        );
    }

    const { fadesFrom } = minglingConfig;
    const holds =
        1 -
        clamp(
            (chunkStrangeness(worldSeed, coordinates) - fadesFrom) / (transitionConfig.surrealFrom - fadesFrom),
            0,
            1,
        );
    if (holds <= 0) return { mingled: [], crossings };

    let found: WallFaces | undefined;
    const walls = () => (found ??= wallFacesOf(context, stream('walls')));
    const mingled = waysIn(context, stream).flatMap((way): Mingled[] => {
        const random = stream(`leaks ${way.side}`);
        if (!random.chance(holds)) return [];

        const site: Site = { context, way, random, walls };
        const left = new Map<number, Leak>(leaks[way.from].entries());
        const wanted = random.integer(minglingConfig.ways[0], minglingConfig.ways[1]);
        const done: Mingled[] = [];
        context.withRandom(random, () => {
            while (done.length < wanted && left.size) {
                const odds = Object.fromEntries([...left].map(([index, { odds: weight }]) => [index, weight ?? 1]));
                const index = Number(random.weighted(odds));
                const leak = left.get(index);
                left.delete(index);
                if (leak && mingleBy(site, leak)) done.push({ side: way.side, from: way.from, by: leak.by });
            }
        });
        return done;
    });
    return { mingled, crossings };
};
