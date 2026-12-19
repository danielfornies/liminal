import type { ChunkContext } from '../construction/ChunkContext';
import type { GuardOptions } from '../construction/elements/organic';
import type { StairFinish, StairTurn } from '../construction/elements/stairs';
import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import type { ZoneId } from '../types/world';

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

const looks: Partial<Record<ZoneId, Weighted[]>> = {
    spa: [
        { material: 'marbleWhite', finish: { form: 'block', soffit: 'raked' }, guard: railing('brass'), weight: 2 },
        {
            material: 'spaFloor',
            sideMaterial: 'marbleWhite',
            finish: { form: 'nosed', trim: 'brass', soffit: 'raked' },
            guard: balusters('brass'),
        },
        { material: 'teak', sideMaterial: 'brass', finish: { form: 'open', trim: 'brass' }, guard: railing('brass') },
        { material: 'marbleWhite', finish: { form: 'cantilever' }, guard: glass('brass') },
        {
            material: 'poolTile',
            sideMaterial: 'plaster',
            finish: { form: 'nosed', trim: 'coping', soffit: 'raked' },
            guard: railing('chrome'),
        },
        {
            material: 'celadon',
            sideMaterial: 'marbleWhite',
            finish: { form: 'nosed', trim: 'marbleWhite' },
            guard: balusters('verdigris'),
        },
        { material: 'alabaster', finish: { form: 'block', soffit: 'raked' }, guard: balusters('brass') },
        {
            material: 'basalt',
            sideMaterial: 'marbleWhite',
            finish: { form: 'nosed', trim: 'brass', soffit: 'raked' },
            guard: glass('brass'),
        },
        {
            material: 'teak',
            sideMaterial: 'brass',
            finish: { form: 'sawtooth', trim: 'brass' },
            guard: railing('brass'),
        },
        {
            material: 'spaFloor',
            sideMaterial: 'marbleWhite',
            finish: { form: 'boxed', trim: 'marbleWhite', soffit: 'raked' },
            guard: balusters('marbleWhite'),
        },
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
        { material: 'nightDeck', finish: { form: 'block', soffit: 'raked' }, guard: glass('metalDark'), weight: 2 },
        {
            material: 'nightTile',
            sideMaterial: 'nightTile',
            finish: { form: 'nosed', trim: 'poolLightDim' },
            guard: glass('metalDark'),
        },
        { material: 'obsidian', sideMaterial: 'nightTile', finish: { form: 'cantilever' }, guard: railing('chrome') },
        {
            material: 'nightDeck',
            sideMaterial: 'metalDark',
            finish: { form: 'spine', trim: 'metalDark' },
            guard: bars('metalDark'),
        },
        {
            material: 'nightDeck',
            sideMaterial: 'metalDark',
            finish: { form: 'sawtooth', trim: 'metalDark' },
            guard: glass('metalDark'),
        },
        {
            material: 'basalt',
            sideMaterial: 'nightTile',
            finish: { form: 'boxed', trim: 'nightTile', soffit: 'raked' },
            guard: glass('chrome'),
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
            material: 'marbleBlack',
            sideMaterial: 'woodPanel',
            finish: { form: 'runner', trim: 'velvet', soffit: 'raked' },
            guard: balusters('gold'),
        },
        {
            material: 'hotelCarpet',
            sideMaterial: 'woodPanel',
            finish: { form: 'nosed', trim: 'brass' },
            guard: railing('brass'),
        },
        {
            material: 'teak',
            sideMaterial: 'woodPanel',
            finish: { form: 'block', soffit: 'raked' },
            guard: glass('brass'),
        },
        {
            material: 'marbleWhite',
            sideMaterial: 'woodPanel',
            finish: { form: 'runner', trim: 'hotelCarpet' },
            guard: balusters('metalDark'),
        },
        {
            material: 'hotelCarpet',
            sideMaterial: 'woodPanel',
            finish: { form: 'boxed', trim: 'woodPanel', soffit: 'raked' },
            guard: balusters('woodPanel'),
        },
        {
            material: 'marbleChecker',
            sideMaterial: 'woodPanel',
            finish: { form: 'boxed', trim: 'woodPanel' },
            guard: balusters('brass'),
        },
    ],
    palace: [
        {
            material: 'marbleWhite',
            finish: { form: 'block', soffit: 'raked' },
            guard: balusters('marbleWhite'),
            weight: 2,
        },
        {
            material: 'marbleWhite',
            finish: { form: 'runner', trim: 'velvet', soffit: 'raked' },
            guard: balusters('gold'),
            weight: 2,
        },
        {
            material: 'marbleBlack',
            sideMaterial: 'marbleWhite',
            finish: { form: 'nosed', trim: 'gold', soffit: 'raked' },
            guard: balusters('brass'),
        },
        { material: 'marbleStatuary', finish: { form: 'block' }, guard: parapet('marbleWhite', 0.95) },
        {
            material: 'marbleChecker',
            sideMaterial: 'marbleWhite',
            finish: { form: 'nosed', trim: 'marbleBlack' },
            guard: railing('brass'),
        },
        { material: 'alabaster', finish: { form: 'block', soffit: 'raked' }, guard: balusters('alabaster') },
        {
            material: 'marbleWhite',
            finish: { form: 'boxed', trim: 'marbleBlack', soffit: 'raked' },
            guard: balusters('gold'),
        },
        {
            material: 'porcelain',
            sideMaterial: 'marbleWhite',
            finish: { form: 'nosed', trim: 'gold', soffit: 'raked' },
            guard: railing('gold'),
        },
    ],
    brutalist: [
        {
            material: 'boardConcrete',
            finish: { form: 'block', soffit: 'raked' },
            guard: parapet('boardConcrete', 0.95),
            weight: 3,
        },
        { material: 'boardConcrete', finish: { form: 'cantilever' }, guard: railing('metalDark') },
        {
            material: 'polishedConcrete',
            sideMaterial: 'boardConcrete',
            finish: { form: 'block' },
            guard: parapet('boardConcrete', 0.95),
        },
        {
            material: 'boardConcrete',
            finish: { form: 'nosed', trim: 'metalDark', soffit: 'raked' },
            guard: bars('metalDark'),
        },
        {
            material: 'polishedConcrete',
            sideMaterial: 'boardConcrete',
            finish: { form: 'boxed', trim: 'boardConcrete', soffit: 'raked' },
            guard: railing('metalDark'),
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
        { material: 'dreamFloor', finish: { form: 'block' }, guard: parapet('dreamWall'), weight: 2 },
        {
            material: 'dreamFloor',
            sideMaterial: 'dreamWall',
            finish: { form: 'cantilever' },
            guard: parapet('dreamWall'),
        },
        {
            material: 'dreamPoolTile',
            sideMaterial: 'dreamWall',
            finish: { form: 'block', soffit: 'raked' },
            guard: railing('chrome'),
        },
        {
            material: 'dreamFloor',
            sideMaterial: 'dreamWall',
            finish: { form: 'nosed', trim: 'dreamPoolTile' },
            guard: parapet('dreamWall'),
        },
        {
            material: 'dreamPoolTile',
            sideMaterial: 'dreamWall',
            finish: { form: 'boxed', trim: 'dreamWall', soffit: 'raked' },
            guard: railing('chrome'),
        },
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
        { material: 'megaConcrete', finish: { form: 'block' }, guard: parapet('megaConcrete'), weight: 2 },
        {
            material: 'megaConcrete',
            finish: { form: 'nosed', trim: 'metalDark', soffit: 'raked' },
            guard: railing('metalDark'),
        },
        {
            material: 'grating',
            sideMaterial: 'megaPanel',
            finish: { form: 'open', trim: 'metalDark' },
            guard: bars('metalDark'),
            weight: 2,
        },
        {
            material: 'megaStone',
            sideMaterial: 'megaConcrete',
            finish: { form: 'cantilever' },
            guard: parapet('megaConcrete'),
        },
        {
            material: 'megaFloor',
            sideMaterial: 'megaConcrete',
            finish: { form: 'spine', trim: 'megaPanel' },
            guard: railing('metalPaint'),
        },
        {
            material: 'megaConcrete',
            finish: { form: 'boxed', trim: 'megaPanel', soffit: 'raked' },
            guard: railing('metalDark'),
        },
        {
            material: 'grating',
            sideMaterial: 'megaPanel',
            finish: { form: 'sawtooth', trim: 'metalDark' },
            guard: bars('metalDark'),
        },
    ],
    amberHalls: [
        {
            material: 'amberStone',
            finish: { form: 'block', soffit: 'raked' },
            guard: balusters('amberBronze'),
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
        {
            material: 'amberWood',
            sideMaterial: 'amberBronze',
            finish: { form: 'open', trim: 'amberBronze' },
            guard: railing('amberBronze'),
        },
        {
            material: 'amberWood',
            sideMaterial: 'amberStone',
            finish: { form: 'boxed', trim: 'amberWood', soffit: 'raked' },
            guard: balusters('amberBronze'),
        },
        { material: 'amberStone', finish: { form: 'hewn' }, guard: parapet('amberStone', 0.95) },
    ],
    sauna: [
        { material: 'saunaWood', finish: { form: 'block' }, guard: railing('saunaWood'), weight: 2 },
        {
            material: 'saunaBench',
            sideMaterial: 'saunaWood',
            finish: { form: 'open', trim: 'saunaWood' },
            guard: railing('saunaWood'),
        },
        {
            material: 'saunaFloor',
            sideMaterial: 'saunaWood',
            finish: { form: 'nosed', trim: 'saunaBench' },
            guard: bars('saunaWood'),
        },
        { material: 'saunaWood', finish: { form: 'boxed', trim: 'saunaBench' }, guard: railing('saunaWood') },
        {
            material: 'saunaBench',
            sideMaterial: 'saunaWood',
            finish: { form: 'sawtooth', trim: 'saunaWood' },
            guard: railing('saunaWood'),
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
    const palette = stairLooksOf(info.record.zone).filter(
        (look) => !options.allowed || options.allowed.includes(look.finish.form ?? 'block'),
    );
    const random = new SeededRandom(seed);
    const look = pickLook(random, palette.length ? palette : stairLooksOf(info.record.zone));
    // Drawn after the look, so a room's stairs turn their own way whatever they are made of.
    const turn = look.finish.turn ?? pickTurn(random);
    return { ...look, finish: { ...look.finish, turn } };
};

/** Forms that keep a solid mass under their steps, for stairs sunk in wells or wading into water. */
export const solidForms = ['block', 'nosed', 'runner', 'boxed', 'hewn'] as const satisfies readonly NonNullable<
    StairFinish['form']
>[];

/** A look as the material, sides and finish a stair builder takes. */
export const stairOf = (look: StairLook) => ({
    material: look.material,
    ...(look.sideMaterial ? { sideMaterial: look.sideMaterial } : {}),
    finish: look.finish,
});

/** A look as a spiral stair takes it: its treads and finish, and the guard round it. */
export const spiralOf = (look: StairLook) => ({ material: look.material, finish: look.finish, guard: look.guard });
