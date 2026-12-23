import type { ChunkContext } from '../construction/ChunkContext';
import type { GuardOptions } from '../construction/elements/organic';
import type { StairFinish, StairTurn } from '../construction/elements/stairs';
import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import type { ChunkEdge } from '../types/chunk';
import { sides, type ZoneId } from '../types/world';

/**
 * How the stairs of a room look: what they are made of, their form, how they turn and their guard. Every zone has a
 * handful of looks a builder of its kind might have chosen, so no two stair halls need match: a palace
 * stair in white marble with brass nosings in one room, red-carpeted black marble behind iron balusters in
 * the next. A room keeps one look for all its stairs, drawn from its own seed so picking it disturbs
 * nothing else the room decides.
 */
export type StairLook = {
    /** The steps' mass and treads. */
    material: MaterialKey;
    /** Their sides and soffits, where they differ. */
    sideMaterial?: MaterialKey;
    finish: StairFinish;
    guard: GuardOptions;
};

type Weighted = StairLook & { weight?: number };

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
const generic: Weighted[] = [
    { material: 'concrete', finish: { form: 'block' }, guard: railing('metalDark') },
    {
        material: 'concrete',
        finish: { form: 'nosed', trim: 'metalDark', soffit: 'raked' },
        guard: railing('metalPaint'),
    },
    {
        material: 'grating',
        sideMaterial: 'metalDark',
        finish: { form: 'open', trim: 'metalPaint' },
        guard: bars('metalPaint'),
    },
    {
        material: 'teak',
        sideMaterial: 'metalDark',
        finish: { form: 'spine', trim: 'metalDark' },
        guard: glass('metalDark'),
    },
    {
        material: 'terracotta',
        sideMaterial: 'plaster',
        finish: { form: 'nosed', trim: 'teak', soffit: 'raked' },
        guard: railing('metalDark'),
    },
    {
        material: 'concrete',
        finish: { form: 'boxed', trim: 'metalDark', soffit: 'raked' },
        guard: railing('metalPaint'),
    },
    {
        material: 'teak',
        sideMaterial: 'metalDark',
        finish: { form: 'sawtooth', trim: 'metalDark' },
        guard: glass('metalDark'),
    },
];

/** The ways above the clouds, fair or fallen: glass and gilt, or white stone. */
const skywayStairs = (tread: MaterialKey): Weighted[] => [
    {
        material: tread,
        sideMaterial: 'spireGold',
        finish: { form: 'spine', trim: 'spireGold' },
        guard: glass('spireGold'),
        weight: 4,
    },
    {
        material: tread,
        sideMaterial: 'heavenWhite',
        finish: { form: 'open', trim: 'heavenWhite' },
        guard: glass('heavenWhite'),
        weight: 3,
    },
    {
        material: 'skyPaving',
        sideMaterial: 'heavenWhite',
        finish: { form: 'nosed', trim: 'spireGold' },
        guard: glass('spireGold'),
        weight: 2,
    },
    {
        material: 'skyPaving',
        sideMaterial: 'heavenWhite',
        finish: { form: 'nosed', trim: 'spireGold' },
        guard: balusters('spireGold'),
    },
];

const looks: Partial<Record<ZoneId, Weighted[]>> = {
    spa: [
        {
            material: 'marbleWhite',
            finish: { form: 'bullnose', trim: 'marbleWhite', soffit: 'raked' },
            guard: tube('brass'),
            weight: 3,
        },
        {
            material: 'spaFloor',
            sideMaterial: 'marbleWhite',
            finish: { form: 'bullnose', trim: 'marbleWhite', soffit: 'raked' },
            guard: tube('chrome'),
            weight: 2,
        },
        {
            material: 'poolTile',
            sideMaterial: 'plaster',
            finish: { form: 'bullnose', trim: 'coping', soffit: 'raked' },
            guard: tube('chrome'),
            weight: 2,
        },
        {
            material: 'celadon',
            sideMaterial: 'marbleWhite',
            finish: { form: 'bullnose', trim: 'marbleWhite' },
            guard: balusters('verdigris'),
        },
        { material: 'marbleWhite', finish: { form: 'cantilever' }, guard: glass('brass') },
        {
            material: 'basalt',
            sideMaterial: 'marbleWhite',
            finish: { form: 'bullnose', trim: 'basalt', soffit: 'raked' },
            guard: tube('brass'),
        },
        { material: 'alabaster', finish: { form: 'bullnose', trim: 'alabaster' }, guard: tube('brass') },
    ],
    service: [
        {
            material: 'concrete',
            finish: { form: 'nosed', trim: 'paintYellow' },
            guard: railing('paintYellow'),
            weight: 2,
        },
        {
            material: 'grating',
            sideMaterial: 'paintYellow',
            finish: { form: 'open', trim: 'paintYellow' },
            guard: bars('paintYellow'),
            weight: 2,
        },
        {
            material: 'grating',
            sideMaterial: 'metalDark',
            finish: { form: 'open', trim: 'metalPaint' },
            guard: railing('metalPaint'),
        },
        {
            material: 'concrete',
            finish: { form: 'nosed', trim: 'rubber', soffit: 'raked' },
            guard: railing('paintGreen'),
        },
        { material: 'serviceFloor', sideMaterial: 'concrete', finish: { form: 'block' }, guard: bars('metalRust') },
        { material: 'concrete', finish: { form: 'boxed', trim: 'paintYellow' }, guard: railing('paintYellow') },
        {
            material: 'grating',
            sideMaterial: 'metalPaint',
            finish: { form: 'sawtooth', trim: 'metalPaint' },
            guard: bars('metalPaint'),
        },
    ],
    nightPools: [
        {
            material: 'nightTile',
            sideMaterial: 'nightTile',
            finish: { form: 'nosed', trim: 'poolLightDim' },
            guard: glass('metalDark'),
            weight: 3,
        },
        {
            material: 'nightDeck',
            finish: { form: 'bullnose', trim: 'nightTile', soffit: 'raked' },
            guard: tube('chrome'),
            weight: 2,
        },
        { material: 'obsidian', sideMaterial: 'nightTile', finish: { form: 'cantilever' }, guard: glass('chrome') },
        {
            material: 'basalt',
            sideMaterial: 'nightTile',
            finish: { form: 'nosed', trim: 'poolLightDim', soffit: 'raked' },
            guard: tube('chrome'),
        },
    ],
    office: [
        {
            material: 'concrete',
            finish: { form: 'nosed', trim: 'metalPaint' },
            guard: railing('metalPaint'),
            weight: 2,
        },
        {
            material: 'carpet',
            sideMaterial: 'plaster',
            finish: { form: 'nosed', trim: 'metalPaint', soffit: 'raked' },
            guard: glass('metalPaint'),
            weight: 2,
        },
        {
            material: 'laminate',
            sideMaterial: 'metalPaint',
            finish: { form: 'spine', trim: 'metalPaint' },
            guard: glass('chrome'),
        },
        {
            material: 'grating',
            sideMaterial: 'metalDark',
            finish: { form: 'open', trim: 'metalPaint' },
            guard: bars('metalPaint'),
        },
        {
            material: 'polishedConcrete',
            sideMaterial: 'plaster',
            finish: { form: 'nosed', trim: 'rubber', soffit: 'raked' },
            guard: railing('chrome'),
        },
        {
            material: 'terracotta',
            sideMaterial: 'plaster',
            finish: { form: 'nosed', trim: 'metalDark' },
            guard: balusters('metalDark'),
        },
        {
            material: 'birch',
            sideMaterial: 'metalDark',
            finish: { form: 'sawtooth', trim: 'metalDark' },
            guard: glass('chrome'),
        },
        {
            material: 'carpet',
            sideMaterial: 'plaster',
            finish: { form: 'boxed', trim: 'metalPaint', soffit: 'raked' },
            guard: railing('metalPaint'),
        },
    ],
    hotel: [
        {
            material: 'woodPanel',
            finish: { form: 'runner', trim: 'hotelCarpet', soffit: 'raked' },
            guard: balusters('brass'),
            weight: 2,
        },
        {
            material: 'hotelCarpet',
            sideMaterial: 'woodPanel',
            finish: { form: 'curtail', trim: 'brass', soffit: 'raked' },
            guard: balusters('woodPanel'),
            weight: 2,
        },
        {
            material: 'marbleBlack',
            sideMaterial: 'woodPanel',
            finish: { form: 'runner', trim: 'velvet', soffit: 'raked' },
            guard: balusters('gold'),
        },
        {
            material: 'marbleWhite',
            sideMaterial: 'woodPanel',
            finish: { form: 'runner', trim: 'hotelCarpet' },
            guard: balusters('metalDark'),
        },
        {
            material: 'marbleChecker',
            sideMaterial: 'woodPanel',
            finish: { form: 'curtail', trim: 'woodPanel' },
            guard: balusters('brass'),
        },
    ],
    palace: [
        {
            material: 'marbleWhite',
            finish: { form: 'curtail', trim: 'marbleWhite', soffit: 'raked' },
            guard: balustrade('marbleWhite'),
            weight: 3,
        },
        {
            material: 'marbleWhite',
            finish: { form: 'runner', trim: 'velvet', soffit: 'raked' },
            guard: balustrade('marbleWhite'),
            weight: 2,
        },
        {
            material: 'marbleBlack',
            sideMaterial: 'marbleWhite',
            finish: { form: 'curtail', trim: 'gold', soffit: 'raked' },
            guard: balusters('gold'),
        },
        {
            material: 'marbleStatuary',
            finish: { form: 'curtail', trim: 'marbleStatuary' },
            guard: balustrade('marbleStatuary'),
        },
        {
            material: 'marbleChecker',
            sideMaterial: 'marbleWhite',
            finish: { form: 'curtail', trim: 'marbleBlack' },
            guard: balustrade('marbleWhite'),
        },
        {
            material: 'alabaster',
            finish: { form: 'runner', trim: 'velvet', soffit: 'raked' },
            guard: balustrade('alabaster'),
        },
        {
            material: 'porcelain',
            sideMaterial: 'marbleWhite',
            finish: { form: 'curtail', trim: 'gold', soffit: 'raked' },
            guard: balusters('gold'),
        },
    ],
    cathedral: [
        {
            material: 'gothicStone',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('gothicStone', 1),
            weight: 3,
        },
        {
            material: 'gothicStone',
            sideMaterial: 'gothicSoot',
            finish: { form: 'nosed', trim: 'gothicVault' },
            guard: railing('wroughtIron', 1),
            weight: 2,
        },
        {
            material: 'pewOak',
            sideMaterial: 'gothicStone',
            finish: { form: 'open', trim: 'pewOak' },
            guard: timber('pewOak'),
        },
    ],
    celestial: [
        {
            material: 'spireMarble',
            finish: { form: 'curtail', trim: 'spireGold', soffit: 'raked' },
            guard: balustrade('spireMarble'),
            weight: 3,
        },
        {
            material: 'spireMarble',
            finish: { form: 'curtail', trim: 'spireMarble', soffit: 'raked' },
            guard: balusters('spireGold'),
            weight: 2,
        },
        {
            material: 'spireFloor',
            sideMaterial: 'spireMarble',
            finish: { form: 'nosed', trim: 'spireGold' },
            guard: balusters('spireGold'),
        },
    ],
    meadow: [
        {
            material: 'heavenWhite',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('heavenWhite', 0.95),
            weight: 2,
        },
        {
            material: 'skyPaving',
            sideMaterial: 'heavenWhite',
            finish: { form: 'nosed', trim: 'spireGold' },
            guard: balusters('spireGold'),
        },
    ],
    skyway: skywayStairs('skyGlass'),
    fallenSky: skywayStairs('skyGlassRuby'),
    brutalist: [
        {
            material: 'boardConcrete',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('boardConcrete', 0.95),
            weight: 3,
        },
        { material: 'boardConcrete', finish: { form: 'cantilever' }, guard: railing('metalDark'), weight: 2 },
        {
            material: 'polishedConcrete',
            sideMaterial: 'boardConcrete',
            finish: { form: 'block' },
            guard: parapet('boardConcrete', 0.95),
        },
        {
            material: 'polishedConcrete',
            sideMaterial: 'boardConcrete',
            finish: { form: 'spine', trim: 'boardConcrete' },
            guard: railing('metalDark'),
        },
    ],
    parking: [
        {
            material: 'concrete',
            finish: { form: 'nosed', trim: 'paintYellow' },
            guard: parapet('garageConcrete'),
            weight: 2,
        },
        { material: 'garageConcrete', finish: { form: 'block', soffit: 'raked' }, guard: railing('paintYellow') },
        {
            material: 'grating',
            sideMaterial: 'metalRust',
            finish: { form: 'open', trim: 'metalRust' },
            guard: bars('metalRust'),
        },
        { material: 'concrete', finish: { form: 'nosed', trim: 'metalDark' }, guard: railing('metalPaint') },
        { material: 'concrete', finish: { form: 'boxed', trim: 'paintYellow' }, guard: railing('paintYellow') },
    ],
    poolrooms: [
        {
            material: 'dreamFloor',
            sideMaterial: 'dreamWall',
            finish: { form: 'bullnose', trim: 'dreamPoolTile' },
            guard: parapet('dreamWall'),
            weight: 3,
        },
        {
            material: 'dreamPoolTile',
            sideMaterial: 'dreamWall',
            finish: { form: 'bullnose', trim: 'dreamPoolTile', soffit: 'raked' },
            guard: tube('chrome'),
            weight: 2,
        },
        { material: 'dreamFloor', finish: { form: 'block' }, guard: parapet('dreamWall') },
    ],
    sewer: [
        { material: 'sewerConcrete', finish: { form: 'block' }, guard: railing('metalRust'), weight: 2 },
        {
            material: 'grating',
            sideMaterial: 'metalRust',
            finish: { form: 'open', trim: 'metalRust' },
            guard: bars('metalRust'),
            weight: 2,
        },
        {
            material: 'sewerBrick',
            sideMaterial: 'sewerBrick',
            finish: { form: 'nosed', trim: 'sewerConcrete' },
            guard: railing('metalRust'),
        },
        {
            material: 'sewerConcrete',
            finish: { form: 'nosed', trim: 'metalRust', soffit: 'raked' },
            guard: parapet('sewerBrick', 0.9),
        },
        { material: 'sewerConcrete', finish: { form: 'hewn' }, guard: railing('metalRust') },
        {
            material: 'sewerBrick',
            sideMaterial: 'sewerBrick',
            finish: { form: 'boxed', trim: 'sewerConcrete' },
            guard: railing('metalRust'),
        },
    ],
    cave: [
        { material: 'caveRock', finish: { form: 'block' }, guard: parapet('caveRock', 0.85) },
        {
            material: 'caveFloor',
            sideMaterial: 'caveRock',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('caveRock', 0.85),
        },
        {
            material: 'plankOld',
            sideMaterial: 'caveRock',
            finish: { form: 'open', trim: 'plankOld' },
            guard: railing('plankOld'),
        },
        {
            material: 'grating',
            sideMaterial: 'metalRust',
            finish: { form: 'open', trim: 'metalRust' },
            guard: bars('metalRust'),
        },
        {
            material: 'dripstone',
            sideMaterial: 'caveRock',
            finish: { form: 'cantilever' },
            guard: parapet('caveRock', 0.85),
        },
        { material: 'caveRock', finish: { form: 'hewn' }, guard: parapet('caveRock', 0.85), weight: 4 },
        { material: 'mossStone', sideMaterial: 'caveRock', finish: { form: 'hewn' }, guard: parapet('caveRock', 0.85) },
        {
            material: 'plankOld',
            sideMaterial: 'caveRock',
            finish: { form: 'sawtooth', trim: 'plankOld' },
            guard: railing('plankOld'),
        },
    ],
    hell: [
        { material: 'hellBasalt', finish: { form: 'hewn' }, guard: rock, weight: 3 },
        { material: 'hellFloor', sideMaterial: 'hellBasalt', finish: { form: 'hewn' }, guard: rock, weight: 2 },
        { material: 'hellBasaltRed', sideMaterial: 'hellBasalt', finish: { form: 'hewn' }, guard: rock },
    ],
    canyon: [
        { material: 'canyonRock', finish: { form: 'block' }, guard: parapet('canyonRock', 0.85) },
        {
            material: 'canyonRockPale',
            sideMaterial: 'canyonRock',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('canyonRock', 0.85),
        },
        {
            material: 'bleachedWood',
            sideMaterial: 'canyonRock',
            finish: { form: 'open', trim: 'bleachedWood' },
            guard: railing('bleachedWood'),
        },
        {
            material: 'sandstone',
            sideMaterial: 'canyonRock',
            finish: { form: 'cantilever' },
            guard: parapet('canyonRock', 0.85),
        },
        { material: 'canyonRock', finish: { form: 'hewn' }, guard: parapet('canyonRock', 0.85), weight: 4 },
        {
            material: 'sandstone',
            sideMaterial: 'canyonRock',
            finish: { form: 'hewn' },
            guard: parapet('canyonRock', 0.85),
        },
        {
            material: 'bleachedWood',
            sideMaterial: 'canyonRock',
            finish: { form: 'sawtooth', trim: 'bleachedWood' },
            guard: railing('bleachedWood'),
        },
    ],
    megastructure: [
        {
            material: 'megaConcrete',
            finish: { form: 'monolith', trim: 'lightSeam' },
            guard: seamed('megaConcrete'),
            weight: 4,
        },
        {
            material: 'megaStone',
            sideMaterial: 'megaConcrete',
            finish: { form: 'monolith', trim: 'lightSeam', soffit: 'raked' },
            guard: seamed('megaConcrete'),
            weight: 2,
        },
        { material: 'megaConcrete', finish: { form: 'cantilever' }, guard: seamed('megaConcrete') },
        {
            material: 'megaPlate',
            sideMaterial: 'megaRivetedPlate',
            finish: { form: 'open', trim: 'metalDark' },
            guard: bars('metalDark'),
        },
    ],
    amberHalls: [
        {
            material: 'amberStone',
            finish: { form: 'curtail', trim: 'amberStone', soffit: 'raked' },
            guard: balustrade('amberStone'),
            weight: 2,
        },
        {
            material: 'amberWood',
            sideMaterial: 'amberStone',
            finish: { form: 'runner', trim: 'velvet' },
            guard: balusters('amberBronze'),
        },
        {
            material: 'amberFloor',
            sideMaterial: 'amberStone',
            finish: { form: 'nosed', trim: 'amberBronze' },
            guard: parapet('amberStone', 0.95),
        },
        { material: 'amberStone', finish: { form: 'hewn' }, guard: parapet('amberStone', 0.95), weight: 2 },
    ],
    sauna: [
        {
            material: 'saunaBench',
            sideMaterial: 'saunaWood',
            finish: { form: 'slatted', trim: 'saunaWood' },
            guard: timber('saunaWood'),
            weight: 3,
        },
        {
            material: 'saunaWood',
            sideMaterial: 'saunaWood',
            finish: { form: 'slatted', trim: 'saunaBench' },
            guard: timber('saunaBench'),
            weight: 2,
        },
        { material: 'saunaWood', finish: { form: 'block' }, guard: timber('saunaWood') },
        {
            material: 'saunaFloor',
            sideMaterial: 'saunaWood',
            finish: { form: 'nosed', trim: 'saunaBench' },
            guard: timber('saunaWood'),
        },
    ],
    furnitureStore: [
        {
            material: 'showroomFloor',
            sideMaterial: 'showroomWall',
            finish: { form: 'block', soffit: 'raked' },
            guard: glass('chrome'),
            weight: 2,
        },
        {
            material: 'laminate',
            sideMaterial: 'metalPaint',
            finish: { form: 'spine', trim: 'metalPaint' },
            guard: glass('chrome'),
        },
        {
            material: 'bleachedWood',
            sideMaterial: 'plasticWhite',
            finish: { form: 'open', trim: 'plasticWhite' },
            guard: bars('plasticWhite'),
        },
        {
            material: 'grating',
            sideMaterial: 'paintYellow',
            finish: { form: 'open', trim: 'paintYellow' },
            guard: railing('paintYellow'),
        },
        {
            material: 'birch',
            sideMaterial: 'plasticWhite',
            finish: { form: 'sawtooth', trim: 'plasticWhite' },
            guard: glass('chrome'),
        },
        {
            material: 'birch',
            sideMaterial: 'showroomWall',
            finish: { form: 'boxed', trim: 'birch', soffit: 'raked' },
            guard: balusters('plasticWhite'),
        },
    ],
    arcade: [
        {
            material: 'grimeTile',
            sideMaterial: 'darkPaint',
            finish: { form: 'nosed', trim: 'neonPink' },
            guard: railing('chrome'),
            weight: 2,
        },
        { material: 'darkPaint', finish: { form: 'nosed', trim: 'neonCyan' }, guard: glass('chrome') },
        {
            material: 'grating',
            sideMaterial: 'darkPaint',
            finish: { form: 'open', trim: 'metalDark' },
            guard: bars('chrome'),
        },
        {
            material: 'rubber',
            sideMaterial: 'darkPaint',
            finish: { form: 'nosed', trim: 'neonAmber', soffit: 'raked' },
            guard: railing('metalDark'),
        },
        { material: 'darkPaint', finish: { form: 'boxed', trim: 'neonViolet' }, guard: railing('chrome') },
        {
            material: 'grating',
            sideMaterial: 'darkPaint',
            finish: { form: 'sawtooth', trim: 'neonCyan' },
            guard: bars('metalDark'),
        },
    ],
    club: [
        {
            material: 'clubFloor',
            sideMaterial: 'clubBlack',
            finish: { form: 'nosed', trim: 'ledStrip' },
            guard: railing('chrome'),
            weight: 2,
        },
        {
            material: 'grating',
            sideMaterial: 'clubBlack',
            finish: { form: 'open', trim: 'clubTruss' },
            guard: bars('chrome'),
        },
        {
            material: 'clubSlab',
            sideMaterial: 'clubBrick',
            finish: { form: 'nosed', trim: 'neonCyan' },
            guard: railing('metalDark'),
        },
        {
            material: 'clubFloor',
            sideMaterial: 'clubBlack',
            finish: { form: 'boxed', trim: 'neonViolet' },
            guard: glass('chrome'),
        },
    ],
    school: [
        {
            material: 'schoolTerrazzo',
            sideMaterial: 'schoolBlockCream',
            finish: { form: 'nosed', trim: 'metalPaint' },
            guard: railing('metalPaint'),
            weight: 3,
        },
        {
            material: 'schoolVinyl',
            sideMaterial: 'schoolBlockCream',
            finish: { form: 'nosed', trim: 'paintYellow', soffit: 'raked' },
            guard: bars('metalPaint'),
            weight: 2,
        },
        {
            material: 'officeParquet',
            sideMaterial: 'officePanelling',
            finish: { form: 'boxed', trim: 'grandOak' },
            guard: balusters('grandOak'),
        },
        {
            material: 'birch',
            sideMaterial: 'birch',
            finish: { form: 'boxed', trim: 'plasticWhite' },
            guard: railing('plasticWhite'),
            weight: 1.5,
        },
    ],
    gallery: [
        {
            material: 'galleryOak',
            sideMaterial: 'galleryWhite',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('galleryWhite', 1),
            weight: 3,
        },
        {
            material: 'galleryOak',
            sideMaterial: 'galleryWhite',
            finish: { form: 'cantilever' },
            guard: glass('chrome'),
            weight: 2,
        },
        {
            material: 'galleryResin',
            sideMaterial: 'galleryGrey',
            finish: { form: 'spine', trim: 'metalDark' },
            guard: glass('metalDark'),
        },
        {
            material: 'marbleWhite',
            sideMaterial: 'galleryWhite',
            finish: { form: 'bullnose' },
            guard: balusters('marbleWhite'),
        },
    ],
    house: [
        {
            material: 'floorboards',
            sideMaterial: 'plaster',
            finish: { form: 'runner', trim: 'bedroomRug', soffit: 'raked' },
            guard: balusters('woodPanel'),
            weight: 2,
        },
        {
            material: 'floorboards',
            sideMaterial: 'plaster',
            finish: { form: 'block', soffit: 'raked' },
            guard: balusters('plasticWhite'),
        },
        {
            material: 'teak',
            sideMaterial: 'metalDark',
            finish: { form: 'spine', trim: 'metalDark' },
            guard: glass('metalDark'),
        },
        {
            material: 'carpet',
            sideMaterial: 'plaster',
            finish: { form: 'nosed', trim: 'floorboards', soffit: 'raked' },
            guard: railing('woodPanel'),
        },
        {
            material: 'floorboards',
            sideMaterial: 'plaster',
            finish: { form: 'boxed', trim: 'woodPanel', soffit: 'raked' },
            guard: balusters('woodPanel'),
        },
        {
            material: 'birch',
            sideMaterial: 'metalDark',
            finish: { form: 'sawtooth', trim: 'metalDark' },
            guard: glass('metalDark'),
        },
    ],
    street: [
        {
            material: 'concrete',
            finish: { form: 'block', soffit: 'raked' },
            guard: railing('metalPaint', 1.1),
            weight: 2,
        },
        {
            material: 'grating',
            sideMaterial: 'metalPaint',
            finish: { form: 'open', trim: 'metalPaint' },
            guard: bars('metalPaint'),
        },
        {
            material: 'blockPaving',
            sideMaterial: 'concrete',
            finish: { form: 'nosed', trim: 'metalDark', soffit: 'raked' },
            guard: railing('metalDark', 1.1),
        },
        {
            material: 'concrete',
            finish: { form: 'boxed', trim: 'concrete', soffit: 'raked' },
            guard: railing('metalPaint', 1.1),
        },
        {
            material: 'grating',
            sideMaterial: 'metalPaint',
            finish: { form: 'sawtooth', trim: 'metalPaint' },
            guard: railing('metalPaint', 1.1),
        },
    ],
    megablock: [
        {
            material: 'blockConcrete',
            finish: { form: 'block', soffit: 'raked' },
            guard: railing('metalPaint'),
            weight: 2,
        },
        {
            material: 'grating',
            sideMaterial: 'blockPanel',
            finish: { form: 'open', trim: 'metalDark' },
            guard: bars('metalDark'),
        },
        {
            material: 'concrete',
            sideMaterial: 'blockConcrete',
            finish: { form: 'nosed', trim: 'paintYellow' },
            guard: railing('paintYellow'),
        },
        {
            material: 'blockConcrete',
            finish: { form: 'boxed', trim: 'blockPanel', soffit: 'raked' },
            guard: railing('metalPaint'),
        },
    ],
    alley: [
        { material: 'concrete', finish: { form: 'block' }, guard: railing('metalRust'), weight: 2 },
        { material: 'grimeConcrete', finish: { form: 'nosed', trim: 'metalRust' }, guard: railing('metalRust') },
        {
            material: 'brickRed',
            sideMaterial: 'grimeConcrete',
            finish: { form: 'nosed', trim: 'concrete' },
            guard: bars('metalRust'),
        },
        { material: 'grimeConcrete', finish: { form: 'hewn' }, guard: railing('metalRust') },
        {
            material: 'grating',
            sideMaterial: 'metalRust',
            finish: { form: 'sawtooth', trim: 'metalRust' },
            guard: bars('metalRust'),
        },
    ],
    catacombs: [
        { material: 'cryptStone', finish: { form: 'block' }, guard: railing('metalDark', 0.9), weight: 3 },
        {
            material: 'cryptFlags',
            sideMaterial: 'cryptStone',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('cryptStone', 0.8),
            weight: 2,
        },
        { material: 'catacombRock', finish: { form: 'hewn' }, guard: railing('metalRust', 0.9) },
    ],
    cemetery: [
        { material: 'abbeyStone', finish: { form: 'block' }, guard: railing('metalDark', 0.9), weight: 2 },
        { material: 'mossStone', finish: { form: 'hewn' }, guard: railing('metalRust', 0.9) },
    ],
    forest: [
        {
            material: 'plankOld',
            finish: { form: 'slatted', trim: 'plankOld' },
            guard: timber('plankOld'),
            weight: 2,
        },
        { material: 'mossStone', finish: { form: 'hewn' }, guard: timber('plankOld') },
    ],
    winter: [
        {
            material: 'plankOld',
            finish: { form: 'slatted', trim: 'cabinLog' },
            guard: timber('cabinLog'),
            weight: 2,
        },
        { material: 'frostRock', finish: { form: 'hewn' }, guard: timber('plankOld') },
    ],
    field: [
        { material: 'concrete', finish: { form: 'block' }, guard: timber('bleachedWood') },
        {
            material: 'bleachedWood',
            finish: { form: 'open', trim: 'bleachedWood' },
            guard: timber('bleachedWood'),
        },
    ],
    fair: [
        { material: 'plankOld', finish: { form: 'slatted', trim: 'metalRust' }, guard: timber('plankOld'), weight: 2 },
        {
            material: 'grating',
            sideMaterial: 'metalRust',
            finish: { form: 'open', trim: 'metalRust' },
            guard: bars('metalRust'),
        },
    ],
    ghostPark: [
        { material: 'plankOld', finish: { form: 'slatted', trim: 'metalRust' }, guard: timber('plankOld'), weight: 2 },
        {
            material: 'grating',
            sideMaterial: 'metalRust',
            finish: { form: 'open', trim: 'metalRust' },
            guard: bars('metalRust'),
        },
    ],
    nightFair: [
        { material: 'plankOld', finish: { form: 'slatted', trim: 'metalRust' }, guard: timber('plankOld'), weight: 2 },
        {
            material: 'grating',
            sideMaterial: 'metalRust',
            finish: { form: 'open', trim: 'metalRust' },
            guard: bars('metalRust'),
        },
    ],
    fairHall: [
        {
            material: 'grating',
            sideMaterial: 'metalDark',
            finish: { form: 'open', trim: 'metalDark' },
            guard: bars('metalDark'),
            weight: 2,
        },
        { material: 'concrete', finish: { form: 'block' }, guard: bars('metalDark') },
    ],
    desert: [
        { material: 'sandstone', finish: { form: 'block' }, guard: parapet('sandstone', 0.85) },
        {
            material: 'canyonRockPale',
            sideMaterial: 'sandstone',
            finish: { form: 'block' },
            guard: parapet('sandstone', 0.85),
        },
        {
            material: 'terracotta',
            sideMaterial: 'sandstone',
            finish: { form: 'nosed', trim: 'sandstone' },
            guard: parapet('sandstone', 0.85),
        },
        { material: 'sandstone', finish: { form: 'hewn' }, guard: parapet('sandstone', 0.85), weight: 3 },
        {
            material: 'canyonRock',
            sideMaterial: 'sandstone',
            finish: { form: 'hewn' },
            guard: parapet('sandstone', 0.85),
        },
    ],
};

/** How often a room's stairs turn on a landing, on winders, or on a landing rounded at its end. */
const turns: readonly [StairTurn, number][] = [
    ['landing', 0.45],
    ['winders', 0.35],
    ['rounded', 0.2],
];

const pickTurn = (random: SeededRandom): StairTurn => {
    let remaining = random.next();
    for (const [turn, share] of turns) {
        remaining -= share;
        if (remaining <= 0) return turn;
    }
    return 'landing';
};

const pickLook = (random: SeededRandom, palette: readonly Weighted[]): StairLook => {
    const total = palette.reduce((sum, look) => sum + (look.weight ?? 1), 0);
    let remaining = random.next() * total;
    for (const look of palette) {
        remaining -= look.weight ?? 1;
        if (remaining <= 0) return look;
    }
    return palette[palette.length - 1];
};

/** The looks a zone's stairs may take. */
export const stairLooksOf = (zone: ZoneId): readonly StairLook[] => looks[zone] ?? generic;

/** Forms that keep a solid mass under their steps, for stairs sunk in wells or wading into water. */
export const solidForms = [
    'block',
    'nosed',
    'runner',
    'boxed',
    'hewn',
    'monolith',
    'bullnose',
    'curtail',
] as const satisfies readonly NonNullable<StairFinish['form']>[];

const isSolid = (look: StairLook): boolean => solidForms.some((form) => form === (look.finish.form ?? 'block'));

const climbsAt = ({ shape, level }: ChunkEdge): boolean => shape.kind !== 'wall' && level > 0.05;

/** How far the odds of open and floating stairs fall in a room that climbs. */
const skeletalShare = 0.2;

/**
 * The look of a room's stairs, the same for every stair it builds. `salt` asks for another look, for a
 * stair that is a thing of its own rather than the room's way up. Looks are kept to `allowed` forms
 * where a stair cannot take every form, such as one sunk in a solid well.
 */
export const stairLookFor = (
    context: ChunkContext,
    options: { salt?: string; allowed?: readonly NonNullable<StairFinish['form']>[] } = {},
): StairLook => {
    const { info } = context;
    const seed = hash(
        info.sameInEveryWorld ? 0 : info.worldSeed,
        info.coordinates.x,
        info.coordinates.z,
        'stairLook',
        options.salt ?? '',
    );
    const own: readonly Weighted[] = stairLooksOf(info.record.zone).filter(
        (look) => !options.allowed || options.allowed.includes(look.finish.form ?? 'block'),
    );
    // A room with a doorway to climb to mostly takes steps of solid mass, which can be cut into its walls.
    const climbs = !context.isOutdoor && sides.some((side) => climbsAt(info.edges[side]));
    const palette = climbs
        ? own.map((look) => (isSolid(look) ? look : { ...look, weight: (look.weight ?? 1) * skeletalShare }))
        : own;
    const random = new SeededRandom(seed);
    const look = pickLook(random, palette.length ? palette : stairLooksOf(info.record.zone));
    // Drawn after the look, so a room's stairs turn their own way whatever they are made of.
    const turn = look.finish.turn ?? pickTurn(random);
    return { ...look, finish: { ...look.finish, turn } };
};

/** A look as the material, sides and finish a stair builder takes. */
export const stairOf = (look: StairLook) => ({
    material: look.material,
    ...(look.sideMaterial ? { sideMaterial: look.sideMaterial } : {}),
    finish: look.finish,
});

/** A look as a spiral stair takes it: its treads and finish, and the guard round it. */
export const spiralOf = (look: StairLook) => ({ material: look.material, finish: look.finish, guard: look.guard });
