import type { ChunkContext } from '../construction/ChunkContext';
import type { GuardOptions } from '../construction/elements/organic';
import { signatureFormNames, signatureForms } from '../construction/elements/stairForms';
import type { StairFinish, StairTurn } from '../construction/elements/stairs';
import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import type { ChunkEdge } from '../types/chunk';
import { sides, type ZoneId } from '../types/world';
import { isModernThrough } from './metroLines';

/**
 * How the stairs of a room look: what they are made of, their form, how they turn and their guard. Every zone has a
 * handful of looks only a builder of its kind would have chosen, and every room recipe of a zone takes one of its own,
 * so no two kinds of room share a stair.
 */
export type StairLook = {
    /** The steps' mass and treads. */
    material: MaterialKey;
    /** Their sides and soffits, where they differ. */
    sideMaterial?: MaterialKey;
    finish: StairFinish;
    guard: GuardOptions;
};

type Form = NonNullable<StairFinish['form']>;

/** A look, as the tables below set it down: its form, what it is made of and its guard. */
const made = (
    form: Form,
    material: MaterialKey,
    guard: GuardOptions,
    { side, trim, raked }: { side?: MaterialKey; trim?: MaterialKey; raked?: true } = {},
): StairLook => ({
    material,
    ...(side ? { sideMaterial: side } : {}),
    finish: { form, ...(trim ? { trim } : {}), ...(raked ? { soffit: 'raked' } : {}) },
    guard,
});

/** For {@link made}: under a floating flight, one smooth slope. */
const raked = true;

const railing = (material: MaterialKey, height?: number): GuardOptions => ({
    style: 'railing',
    material,
    ...(height ? { height } : {}),
});
const balusters = (material: MaterialKey): GuardOptions => ({ style: 'balusters', material });
const bars = (material: MaterialKey): GuardOptions => ({ style: 'bars', material });
const glass = (material: MaterialKey): GuardOptions => ({ style: 'glass', material });
const parapet = (material: MaterialKey, height?: number): GuardOptions => ({
    style: 'parapet',
    material,
    ...(height ? { height } : {}),
});
const seamed = (material: MaterialKey): GuardOptions => ({ style: 'seamed', material });
const tube = (material: MaterialKey): GuardOptions => ({ style: 'tube', material });
/** A lip of hell's own rock, left standing where its stairs and balconies were hewn. */
const rock: GuardOptions = { style: 'rock', material: 'hellBasalt', height: 0.9 };
const balustrade = (material: MaterialKey): GuardOptions => ({ style: 'balustrade', material });
const timber = (material: MaterialKey): GuardOptions => ({ style: 'timber', material });

/** Looks for stairs in any room of a zone without its own: plain, functional, many-made. */
const generic: StairLook[] = [
    made('block', 'concrete', railing('metalDark')),
    made('nosed', 'concrete', railing('metalPaint'), { trim: 'metalDark', raked }),
    made('open', 'grating', bars('metalPaint'), { side: 'metalDark', trim: 'metalPaint' }),
    made('spine', 'teak', glass('metalDark'), { side: 'metalDark', trim: 'metalDark' }),
    made('boxed', 'concrete', railing('metalPaint'), { trim: 'metalDark', raked }),
];

/**
 * Each zone's looks, its own first. Every zone has forms no other builds in (the signature forms of
 * `construction/elements/stairForms.ts`, or one of the plain ones that is left to it), then a few of the plain ones in
 * its own materials. A zone's first room recipe takes the first look, its second the second, and so on round
 * ({@link seatedLook}).
 */
const looks: Partial<Record<ZoneId, StairLook[]>> = {
    spa: [
        made('bullnose', 'marbleWhite', tube('brass'), { trim: 'marbleWhite', raked }),
        made('bullnose', 'spaFloor', tube('chrome'), { side: 'marbleWhite', trim: 'marbleWhite', raked }),
        made('bullnose', 'poolTile', tube('chrome'), { side: 'plaster', trim: 'coping', raked }),
        made('bullnose', 'celadon', balusters('verdigris'), { side: 'marbleWhite', trim: 'marbleWhite' }),
        made('cantilever', 'marbleWhite', glass('brass')),
        made('bullnose', 'basalt', glass('brass'), { side: 'marbleWhite', trim: 'basalt', raked }),
        made('bullnose', 'alabaster', balusters('brass'), { trim: 'alabaster' }),
    ],
    service: [
        made('panned', 'grating', railing('paintYellow'), { side: 'concrete', trim: 'paintYellow' }),
        made('panned', 'megaPlate', bars('metalPaint'), { side: 'metalPaint', trim: 'metalPaint', raked }),
        made('panned', 'serviceFloor', railing('paintGreen'), { side: 'concrete', trim: 'paintGreen' }),
        made('open', 'grating', bars('paintYellow'), { side: 'paintYellow', trim: 'paintYellow' }),
        made('nosed', 'concrete', railing('paintYellow'), { trim: 'paintYellow' }),
        made('panned', 'concrete', bars('metalRust'), { trim: 'metalRust' }),
    ],
    nightPools: [
        made('lanterned', 'nightTile', glass('metalDark'), { side: 'nightTile', trim: 'poolLightDim' }),
        made('lanterned', 'nightDeck', tube('chrome'), { side: 'nightTile', trim: 'poolLightDim', raked }),
        made('lanterned', 'basalt', tube('chrome'), { side: 'nightTile', trim: 'poolLightDim' }),
        made('cantilever', 'obsidian', glass('chrome'), { side: 'nightTile' }),
    ],
    office: [
        made('inlaid', 'carpet', glass('metalPaint'), { side: 'plaster', trim: 'metalPaint', raked }),
        made('inlaid', 'laminate', glass('chrome'), { side: 'metalPaint', trim: 'chrome', raked }),
        made('inlaid', 'polishedConcrete', railing('chrome'), { side: 'plaster', trim: 'metalDark', raked }),
        made('spine', 'laminate', glass('chrome'), { side: 'metalPaint', trim: 'metalPaint' }),
        made('inlaid', 'terracotta', balusters('metalDark'), { side: 'plaster', trim: 'metalDark' }),
        made('sawtooth', 'birch', glass('chrome'), { side: 'metalDark', trim: 'metalDark' }),
        made('nosed', 'concrete', railing('metalPaint'), { trim: 'metalPaint' }),
    ],
    hotel: [
        made('rodded', 'woodPanel', balusters('brass'), { trim: 'hotelCarpet', raked }),
        made('rodded', 'marbleBlack', balusters('gold'), { side: 'woodPanel', trim: 'velvet', raked }),
        made('rodded', 'marbleWhite', balusters('metalDark'), { side: 'woodPanel', trim: 'hotelCarpet' }),
        made('rodded', 'marbleChecker', balusters('woodPanel'), { side: 'woodPanel', trim: 'velvet' }),
        made('nosed', 'hotelCarpet', balusters('woodPanel'), { side: 'woodPanel', trim: 'brass', raked }),
    ],
    palace: [
        made('curtail', 'marbleWhite', balustrade('marbleWhite'), { trim: 'marbleWhite', raked }),
        made('bracketed', 'marbleWhite', balusters('gold'), { trim: 'gold', raked }),
        made('curtail', 'marbleBlack', balusters('gold'), { side: 'marbleWhite', trim: 'gold', raked }),
        made('bracketed', 'marbleStatuary', balustrade('marbleStatuary'), { trim: 'marbleStatuary' }),
        made('curtail', 'marbleChecker', balustrade('marbleWhite'), { side: 'marbleWhite', trim: 'marbleBlack' }),
        made('bracketed', 'alabaster', balustrade('alabaster'), { trim: 'bronze', raked }),
        made('curtail', 'porcelain', balusters('gold'), { side: 'marbleWhite', trim: 'gold', raked }),
    ],
    cathedral: [
        made('worn', 'gothicStone', parapet('gothicStone', 1), { raked }),
        made('worn', 'gothicStone', railing('wroughtIron', 1), { side: 'gothicSoot' }),
        made('open', 'pewOak', timber('pewOak'), { side: 'gothicStone', trim: 'pewOak' }),
        made('worn', 'gothicVault', railing('wroughtIron', 1), { side: 'gothicStone' }),
    ],
    celestial: [
        made('rayed', 'spireMarble', balustrade('spireMarble'), { trim: 'spireGold', raked }),
        made('rayed', 'spireFloor', balusters('spireGold'), { side: 'spireMarble', trim: 'spireGold' }),
        made('rayed', 'spireMarble', balusters('spireGold'), { side: 'spireGold', trim: 'spireGoldDeep', raked }),
    ],
    meadow: [
        made('turfed', 'heavenWhite', parapet('heavenWhite', 0.95), { trim: 'grass', raked }),
        made('turfed', 'skyPaving', balusters('spireGold'), { side: 'heavenWhite', trim: 'moss' }),
        made('block', 'heavenWhite', parapet('heavenWhite', 0.95)),
    ],
    skyway: [
        made('pinned', 'skyGlass', glass('spireGold'), { side: 'spireGold', trim: 'spireGold' }),
        made('pinned', 'skyGlass', glass('heavenWhite'), { side: 'heavenWhite', trim: 'heavenWhite' }),
        made('nosed', 'skyPaving', glass('spireGold'), { side: 'heavenWhite', trim: 'spireGold' }),
        made('spine', 'skyGlass', balusters('spireGold'), { side: 'spireGold', trim: 'spireGold' }),
    ],
    fallenSky: [
        made('splintered', 'skyGlassRuby', glass('spireGold'), { side: 'spireGold', trim: 'spireGold' }),
        made('splintered', 'skyGlassRuby', glass('heavenWhite'), { side: 'heavenWhite', trim: 'heavenWhite' }),
        made('nosed', 'skyPaving', glass('spireGold'), { side: 'heavenWhite', trim: 'spireGold' }),
        made('splintered', 'skyPaving', balusters('spireGold'), { side: 'heavenWhite', trim: 'spireGoldDeep' }),
    ],
    brutalist: [
        made('folded', 'boardConcrete', railing('metalDark')),
        made('block', 'boardConcrete', parapet('boardConcrete', 0.95), { raked }),
        made('folded', 'polishedConcrete', glass('metalDark'), { side: 'boardConcrete' }),
        made('cantilever', 'boardConcrete', railing('metalDark')),
        made('block', 'polishedConcrete', parapet('boardConcrete', 0.95), { side: 'boardConcrete' }),
        made('boxed', 'polishedConcrete', railing('metalDark'), {
            side: 'boardConcrete',
            trim: 'boardConcrete',
            raked,
        }),
    ],
    parking: [
        made('hatched', 'concrete', parapet('garageConcrete'), { side: 'garageConcrete', trim: 'paintYellow' }),
        made('hatched', 'garageConcrete', railing('paintYellow'), { trim: 'plasticWhite', raked }),
        made('open', 'grating', bars('metalRust'), { side: 'metalRust', trim: 'metalRust' }),
        made('hatched', 'concrete', railing('metalPaint'), { trim: 'paintRed' }),
    ],
    poolrooms: [
        made('banded', 'dreamFloor', parapet('dreamWall'), { side: 'dreamWall', trim: 'dreamPoolTile' }),
        made('banded', 'dreamPoolTile', tube('chrome'), { side: 'dreamWall', trim: 'dreamFloor', raked }),
        made('banded', 'dreamFloor', tube('chrome'), { trim: 'celadon' }),
        made('block', 'dreamFloor', parapet('dreamWall')),
    ],
    sewer: [
        made('gullied', 'sewerConcrete', railing('metalRust'), { trim: 'metalRust' }),
        made('gullied', 'sewerBrick', bars('metalRust'), { side: 'sewerBrick', trim: 'metalDark' }),
        made('open', 'grating', bars('metalRust'), { side: 'metalRust', trim: 'metalRust' }),
        made('gullied', 'sewerConcrete', parapet('sewerBrick', 0.9), { side: 'sewerBrick', trim: 'metalRust', raked }),
    ],
    metro: [
        made('combed', 'metroPaving', railing('metalPaint'), { side: 'grimeConcrete', trim: 'metalPaint' }),
        made('open', 'grating', bars('metalDark'), { side: 'metalDark', trim: 'metalDark' }),
        made('block', 'grimeConcrete', parapet('metroTile', 0.95), { side: 'metroTile', trim: 'metalDark', raked }),
        made('open', 'grating', railing('metalRust'), { side: 'metalRust', trim: 'metalRust' }),
    ],
    cave: [
        made('dripped', 'caveRock', parapet('caveRock', 0.85), { trim: 'dripstone' }),
        made('hewn', 'caveRock', parapet('caveRock', 0.85)),
        made('open', 'plankOld', railing('plankOld'), { side: 'caveRock', trim: 'plankOld' }),
        made('dripped', 'caveFloor', parapet('caveRock', 0.85), { side: 'caveRock', trim: 'flowstone' }),
        made('open', 'grating', bars('metalRust'), { side: 'metalRust', trim: 'metalRust' }),
        made('hewn', 'mossStone', parapet('caveRock', 0.85), { side: 'caveRock' }),
    ],
    hell: [
        made('fanged', 'hellBasalt', rock, { trim: 'ember' }),
        made('fanged', 'hellFloor', parapet('hellBasalt', 0.85), { side: 'hellBasalt', trim: 'ember' }),
        made('hewn', 'hellBasalt', rock),
        made('fanged', 'hellBasaltRed', railing('hellIron', 0.9), { side: 'hellBasalt', trim: 'ember' }),
        made('hewn', 'hellBasaltRed', rock, { side: 'hellBasalt' }),
    ],
    canyon: [
        made('shelved', 'canyonRock', parapet('canyonRock', 0.85), { trim: 'canyonRockPale' }),
        made('shelved', 'canyonRockPale', railing('bleachedWood'), { side: 'canyonRock', trim: 'sandstone' }),
        made('hewn', 'canyonRock', parapet('canyonRock', 0.85)),
        made('open', 'bleachedWood', railing('bleachedWood'), { side: 'canyonRock', trim: 'bleachedWood' }),
        made('shelved', 'sandstone', parapet('canyonRock', 0.85), { side: 'canyonRock', trim: 'canyonRockPale' }),
    ],
    works: [
        made('racked', 'worksPlate', bars('metalRust'), { side: 'sootyIron', trim: 'wornSteel' }),
        made('open', 'grating', bars('hazardYellow'), { side: 'metalDark', trim: 'metalDark' }),
        made('racked', 'worksConcrete', railing('hazardYellow'), { side: 'greasyIron', trim: 'rustBright' }),
        made('open', 'megaPlate', railing('metalRust'), { side: 'metalRust', trim: 'metalDark' }),
        made('racked', 'worksPlateGreen', bars('metalDark'), { side: 'machineGreen', trim: 'wornSteel' }),
        made('block', 'worksConcrete', bars('metalRust')),
    ],
    gasworks: [
        made('patched', 'worksPlate', bars('metalRust'), { side: 'rustDeep', trim: 'rustBright' }),
        made('open', 'megaPlate', railing('metalRust'), { side: 'metalRust', trim: 'metalDark' }),
        made('patched', 'worksConcrete', railing('hazardYellow'), { trim: 'metalRust' }),
        made('patched', 'worksSheeting', bars('sootyIron'), { side: 'sootyIron', trim: 'hazardYellow' }),
        made('nosed', 'worksConcrete', railing('metalRust'), { trim: 'metalRust' }),
    ],
    megastructure: [
        made('monolith', 'megaConcrete', seamed('megaConcrete'), { trim: 'lightSeam' }),
        made('strata', 'megaStone', seamed('megaConcrete'), { side: 'megaConcrete', trim: 'lightSeam' }),
        made('vertebrae', 'megaPaleConcrete', bars('metalDark'), { side: 'megaConcrete', trim: 'lightSeam' }),
        made('hovering', 'megaConcrete', parapet('megaConcrete', 0.95), { trim: 'lightSeam' }),
        made('ribbed', 'megaPlate', railing('metalDark'), { side: 'megaRivetedPlate', trim: 'lightSeam' }),
        made('strata', 'megaPlate', bars('metalDark'), { side: 'megaRivetedPlate', trim: 'veiledWarm' }),
        made('monolith', 'megaStone', glass('metalDark'), { side: 'megaConcrete', trim: 'lightSeam', raked }),
        made('hovering', 'megaPaleConcrete', glass('metalDark'), { trim: 'veiledWarm', raked }),
        made('ribbed', 'megaConcrete', seamed('megaConcrete'), { side: 'megaPaleConcrete', trim: 'lightSeam' }),
        made('vertebrae', 'megaPlate', railing('metalDark'), { side: 'megaRivetedPlate', trim: 'veiledWarm' }),
    ],
    mainframe: [
        made('ported', 'raisedFloor', railing('chrome'), { side: 'serverBlack', trim: 'coolantGlow' }),
        made('ribbed', 'megaPlate', glass('metalDark'), { side: 'serverBlack', trim: 'coolantGlow' }),
        made('open', 'grating', bars('metalDark'), { side: 'metalDark', trim: 'lightSeam' }),
        made('ported', 'megaPlate', glass('metalDark'), { side: 'framePanel', trim: 'coolantGlow' }),
        made('hovering', 'raisedFloor', glass('chrome'), { side: 'serverBlack', trim: 'coolantGlow', raked }),
        made('open', 'megaPlate', railing('chrome'), { side: 'metalPaint', trim: 'metalPaint' }),
        made('strata', 'raisedFloor', railing('metalDark'), { side: 'serverBlack', trim: 'lightSeam' }),
        made('ribbed', 'grating', tube('chrome'), { side: 'serverBlack', trim: 'lightSeam' }),
    ],
    amberHalls: [
        made('inlined', 'amberStone', balustrade('amberStone'), { trim: 'amberBronze', raked }),
        made('inlined', 'amberFloor', parapet('amberStone', 0.95), { side: 'amberStone', trim: 'amberBronze' }),
        made('inlined', 'amberWood', balusters('amberBronze'), { side: 'amberStone', trim: 'amberBronze' }),
        made('block', 'amberStone', parapet('amberStone', 0.95), { raked }),
        made('inlined', 'amberDarkStone', balusters('amberBronze'), { side: 'amberStone', trim: 'amberBronze' }),
    ],
    sauna: [
        made('slatted', 'saunaBench', timber('saunaWood'), { side: 'saunaWood', trim: 'saunaWood' }),
        made('nosed', 'saunaFloor', timber('saunaWood'), { side: 'saunaWood', trim: 'saunaBench' }),
        made('slatted', 'saunaWood', timber('saunaBench'), { side: 'saunaWood', trim: 'saunaBench' }),
        made('block', 'saunaWood', timber('saunaWood')),
    ],
    furnitureStore: [
        made('drawers', 'birch', glass('chrome'), { side: 'plasticWhite', trim: 'birch' }),
        made('drawers', 'showroomFloor', balusters('plasticWhite'), { side: 'showroomWall', trim: 'plasticWhite' }),
        made('spine', 'laminate', glass('chrome'), { side: 'metalPaint', trim: 'metalPaint' }),
        made('drawers', 'bleachedWood', bars('plasticWhite'), { side: 'plasticWhite', trim: 'laminate' }),
        made('open', 'grating', railing('paintYellow'), { side: 'paintYellow', trim: 'paintYellow' }),
    ],
    arcade: [
        made('pixelled', 'darkPaint', railing('chrome')),
        made('pixelled', 'grimeTile', glass('chrome'), { side: 'darkPaint' }),
        made('nosed', 'rubber', railing('metalDark'), { side: 'darkPaint', trim: 'neonAmber', raked }),
        made('open', 'grating', bars('chrome'), { side: 'darkPaint', trim: 'metalDark' }),
    ],
    club: [
        made('chevroned', 'clubFloor', railing('chrome'), { side: 'clubBlack', trim: 'ledStrip' }),
        made('chevroned', 'clubSlab', railing('metalDark'), { side: 'clubBrick', trim: 'neonCyan' }),
        made('open', 'grating', bars('chrome'), { side: 'clubBlack', trim: 'clubTruss' }),
        made('chevroned', 'clubFloor', glass('chrome'), { side: 'clubBlack', trim: 'neonViolet' }),
        made('boxed', 'clubSlab', bars('metalDark'), { side: 'clubBlack', trim: 'neonPink' }),
    ],
    school: [
        made('coloured', 'schoolTerrazzo', railing('metalPaint'), { side: 'schoolBlockCream', trim: 'metalPaint' }),
        made('coloured', 'schoolVinyl', bars('metalPaint'), { side: 'schoolBlockCream', trim: 'plasticWhite', raked }),
        made('boxed', 'officeParquet', balusters('grandOak'), { side: 'officePanelling', trim: 'grandOak' }),
        made('coloured', 'birch', railing('plasticWhite'), { side: 'birch', trim: 'rubber' }),
    ],
    gallery: [
        made('shadowed', 'galleryWhite', glass('chrome'), { raked }),
        made('cantilever', 'galleryOak', glass('chrome'), { side: 'galleryWhite' }),
        made('shadowed', 'galleryOak', parapet('galleryWhite', 1), { side: 'galleryWhite', raked }),
        made('spine', 'galleryResin', glass('metalDark'), { side: 'galleryGrey', trim: 'metalDark' }),
        made('shadowed', 'marbleWhite', balusters('marbleWhite'), { side: 'galleryWhite' }),
    ],
    house: [
        made('runner', 'floorboards', balusters('woodPanel'), { side: 'plaster', trim: 'bedroomRug', raked }),
        made('skirted', 'floorboards', balusters('plasticWhite'), { side: 'plaster', trim: 'plasticWhite', raked }),
        made('skirted', 'teak', balusters('woodPanel'), { side: 'plaster', trim: 'creamPaint', raked }),
    ],
    // The paint worn through where the carpet was, or a strip of it still up the middle of the boards.
    houses: [
        made('uncarpeted', 'creamPaint', balusters('creamPaint'), { side: 'plaster', trim: 'plankOld', raked }),
        made('uncarpeted', 'woodPanel', balusters('woodPanel'), { side: 'plaster', trim: 'plankOld', raked }),
        made('runner', 'plankOld', balusters('creamPaint'), { side: 'plaster', trim: 'greenRug', raked }),
    ],
    street: [
        made('coursed', 'blockPaving', railing('metalDark', 1.1), { side: 'concrete' }),
        made('coursed', 'concrete', railing('metalPaint', 1.1), { raked }),
        made('open', 'grating', bars('metalPaint'), { side: 'metalPaint', trim: 'metalPaint' }),
        made('coursed', 'stonePath', bars('metalDark'), { side: 'concrete' }),
    ],
    megablock: [
        made('piped', 'blockConcrete', railing('metalPaint'), { trim: 'paintYellow', raked }),
        made('piped', 'concrete', railing('paintYellow'), { side: 'blockConcrete', trim: 'paintRed' }),
        made('open', 'grating', bars('metalDark'), { side: 'blockPanel', trim: 'metalDark' }),
        made('piped', 'grimeTile', bars('metalDark'), { side: 'blockConcrete', trim: 'neonCyan' }),
    ],
    alley: [
        made('barred', 'metalRust', bars('metalRust'), { side: 'metalRust', trim: 'metalRust' }),
        made('nosed', 'brickRed', bars('metalRust'), { side: 'grimeConcrete', trim: 'concrete' }),
        made('nosed', 'grimeConcrete', railing('metalRust'), { trim: 'metalRust' }),
        made('barred', 'metalDark', railing('metalDark'), { side: 'metalDark', trim: 'metalDark' }),
        made('block', 'concrete', railing('metalRust')),
    ],
    flats: [
        made('whitened', 'grimeConcrete', bars('metalDark'), { side: 'plaster', trim: 'whitewash', raked }),
        made('whitened', 'schoolTerrazzo', balusters('enamelGreen'), { side: 'plaster', trim: 'whitewash', raked }),
        made('nosed', 'grimeConcrete', railing('metalDark'), { side: 'plaster', trim: 'metalDark' }),
        made('whitened', 'brickRed', bars('metalRust'), { side: 'whitewash', trim: 'whitewash' }),
    ],
    catacombs: [
        made('boned', 'cryptStone', railing('metalDark', 0.9), { trim: 'bone' }),
        made('boned', 'cryptFlags', parapet('cryptStone', 0.8), { side: 'cryptStone', trim: 'bone', raked }),
        made('block', 'cryptStone', railing('metalDark', 0.9)),
        made('boned', 'catacombRock', railing('metalRust', 0.9), { trim: 'lichenBone' }),
    ],
    cemetery: [
        made('ledgered', 'abbeyStone', railing('metalDark', 0.9), { trim: 'moss' }),
        made('ledgered', 'graveStone', railing('metalRust', 0.9), { trim: 'moss' }),
        made('ledgered', 'mossStone', parapet('abbeyStone', 0.85), { trim: 'moss' }),
    ],
    forest: [
        made('logged', 'mossStone', timber('plankOld'), { trim: 'bark' }),
        made('logged', 'plankOld', railing('plankOld'), { trim: 'bark' }),
        made('logged', 'gravel', railing('bark'), { trim: 'birchWood' }),
        made('open', 'plankOld', timber('plankOld'), { trim: 'plankOld' }),
    ],
    winter: [
        made('snowed', 'frostRock', timber('cabinLog'), { trim: 'winterSnow' }),
        made('snowed', 'plankOld', timber('plankOld'), { trim: 'winterSnow' }),
        made('snowed', 'frostRockBlack', railing('cabinLog'), { trim: 'winterSnow' }),
    ],
    field: [
        made('sleepers', 'gravel', timber('bleachedWood'), { trim: 'plankOld' }),
        made('sleepers', 'concrete', railing('bleachedWood'), { trim: 'bleachedWood' }),
        made('open', 'bleachedWood', timber('bleachedWood'), { trim: 'bleachedWood' }),
    ],
    fair: [
        made('striped', 'fairCream', timber('plankOld'), { side: 'plankOld', trim: 'fairRed' }),
        made('striped', 'fairCream', bars('metalRust'), { side: 'metalRust', trim: 'fairTeal' }),
        made('block', 'fairDeck', timber('fairCream')),
    ],
    ghostPark: [
        made('broken', 'plankOld', timber('plankOld'), { trim: 'metalRust' }),
        made('broken', 'fairBoards', bars('metalRust'), { trim: 'metalRust' }),
        made('block', 'plankOld', timber('plankOld')),
    ],
    nightFair: [
        made('bulbed', 'fairDeck', timber('fairRed'), { side: 'metalRust', trim: 'fairRed' }),
        made('bulbed', 'fairBoards', bars('metalDark'), { side: 'metalDark', trim: 'fairPlum' }),
        made('block', 'fairDeck', timber('fairPlum')),
    ],
    fairHall: [
        made('trussed', 'grating', bars('metalDark'), { side: 'metalDark', trim: 'metalDark' }),
        made('trussed', 'megaPlate', railing('metalPaint'), { side: 'metalPaint', trim: 'metalPaint' }),
        made('block', 'concrete', bars('metalDark')),
    ],
    winterGarden: [
        made('wrought', 'grating', railing('gardenIron'), { side: 'gardenIron', trim: 'gardenIron' }),
        made('wrought', 'gardenIron', bars('gardenIron'), { side: 'gardenIron', trim: 'verdigris' }),
        made('block', 'coping', railing('gardenIron')),
    ],
    desert: [
        made('sanded', 'sandstone', parapet('sandstone', 0.85), { trim: 'sand' }),
        made('sanded', 'canyonRockPale', parapet('sandstone', 0.85), { side: 'sandstone', trim: 'sand' }),
        made('sanded', 'terracotta', railing('bleachedWood'), { side: 'sandstone', trim: 'sand' }),
        made('hewn', 'sandstone', parapet('sandstone', 0.85)),
        made('sanded', 'canyonRock', railing('bleachedWood'), { side: 'sandstone', trim: 'canyonSand' }),
    ],
};

/** A station of the metro built lately climbs on granite and steel, past glass. */
const modernMetro: readonly StairLook[] = [
    made('combed', 'galleryGranite', glass('chrome'), { side: 'panelConcrete', trim: 'metalPaint' }),
    made('block', 'galleryGranite', glass('metalDark'), { side: 'panelConcrete' }),
    made('block', 'galleryGranite', bars('chrome'), { side: 'stationPanel', raked }),
    made('open', 'grating', glass('chrome'), { side: 'metalPaint', trim: 'metalPaint' }),
];

/** The ways a stair turns, on a landing first. */
const stairTurns: readonly StairTurn[] = ['landing', 'winders', 'rounded'];

/** The looks a zone's stairs may take. */
export const stairLooksOf = (zone: ZoneId): readonly StairLook[] => looks[zone] ?? generic;

/** The guards among `palette`, each once. */
const guardsOf = (palette: readonly StairLook[]): GuardOptions[] => [
    ...new Map(palette.map(({ guard }) => [JSON.stringify(guard), guard])).values(),
];

/**
 * The look of the stairs of a zone's room recipe number `seat`, out of `palette`. The first recipes take the looks as
 * they stand; once every look has gone round, each takes the next guard along, then the next way of turning, and at last the
 * other underside. So no two recipes of a zone share a stair, unless there are more of them than ways to combine the
 * zone's own pieces.
 */
export const seatedLook = (palette: readonly StairLook[], seat: number): StairLook => {
    const guards = guardsOf(palette);
    const own = seat % palette.length;
    const round = Math.floor(seat / palette.length);
    const look = palette[own];
    const guard = guards.findIndex((each) => JSON.stringify(each) === JSON.stringify(look.guard)) + round;
    const turn = stairTurns[(own + (round % guards.length) + Math.floor(round / guards.length)) % stairTurns.length];
    const isSpent = Math.floor(round / (guards.length * stairTurns.length)) % 2 === 1;
    const soffit = isSpent === (look.finish.soffit === 'raked') ? 'stepped' : 'raked';
    return { ...look, guard: guards[guard % guards.length], finish: { ...look.finish, turn, soffit } };
};

/** Forms that keep a solid mass under their steps, for stairs sunk in wells or wading into water. */
export const solidForms: readonly NonNullable<StairFinish['form']>[] = [
    'block',
    'nosed',
    'runner',
    'boxed',
    'hewn',
    'monolith',
    'bullnose',
    'curtail',
    ...signatureFormNames.filter((form) => signatureForms[form].body === 'solid'),
];

const isSolid = (look: StairLook): boolean => solidForms.some((form) => form === (look.finish.form ?? 'block'));

const climbsAt = ({ shape, level }: ChunkEdge): boolean => shape.kind !== 'wall' && level > 0.05;

/** How often a room that climbs keeps an open or floating stair, where its recipe has one. */
const skeletalShare = 0.2;

/**
 * The look of a room's stairs, the same for every stair it builds and for every room of its recipe
 * ({@link seatedLook}). `salt` asks for another look, for a stair that is a thing of its own rather than the
 * room's way up: that one is drawn by lot. Looks are kept to `allowed` forms where a stair cannot take every form, such as one
 * sunk in a solid well.
 */
export const stairLookFor = (
    context: ChunkContext,
    options: { salt?: string; allowed?: readonly Form[] } = {},
): StairLook => {
    const { info } = context;
    const random = new SeededRandom(
        hash(
            info.sameInEveryWorld ? 0 : info.worldSeed,
            info.coordinates.x,
            info.coordinates.z,
            'stairLook',
            options.salt ?? '',
        ),
    );
    const zoneLooks = isModernThrough(info) ? modernMetro : stairLooksOf(info.record.zone);
    const allowed = zoneLooks.filter((look) => options.allowed?.includes(look.finish.form ?? 'block') ?? true);
    const palette = allowed.length ? allowed : zoneLooks;
    const seat = options.salt ? random.integer(0, palette.length * stairTurns.length - 1) : info.stairSeat;
    const look = seatedLook(palette, seat);
    // A room with a doorway to climb to mostly takes steps of solid mass, which can be cut into its walls.
    const climbs = !context.isOutdoor && sides.some((side) => climbsAt(info.edges[side]));
    if (!climbs || isSolid(look) || random.chance(skeletalShare)) return look;

    const solid = palette.filter(isSolid);
    return solid.length ? seatedLook(solid, seat) : look;
};

/** A look as the material, sides and finish a stair builder takes. */
export const stairOf = (look: StairLook) => ({
    material: look.material,
    ...(look.sideMaterial ? { sideMaterial: look.sideMaterial } : {}),
    finish: look.finish,
});

/** A look as a spiral stair takes it: its treads and finish, and the guard round it. */
export const spiralOf = (look: StairLook) => ({ material: look.material, finish: look.finish, guard: look.guard });
