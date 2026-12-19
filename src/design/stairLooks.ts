import type { ChunkContext } from '../construction/ChunkContext';
import type { GuardOptions } from '../construction/elements/organic';
import type { StairFinish } from '../construction/elements/stairs';
import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import type { ZoneId } from '../types/world';

/**
 * How the stairs of a room look: what they are made of, their form and their guard. Every zone has a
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
    ],
    cave: [
        { material: 'caveRock', finish: { form: 'block' }, guard: parapet('caveRock', 0.85), weight: 3 },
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
    ],
    canyon: [
        { material: 'canyonRock', finish: { form: 'block' }, guard: parapet('canyonRock', 0.85), weight: 3 },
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
    ],
    desert: [
        { material: 'sandstone', finish: { form: 'block' }, guard: parapet('sandstone', 0.85), weight: 2 },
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
    ],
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
    return pickLook(new SeededRandom(seed), palette.length ? palette : stairLooksOf(info.record.zone));
};

/** Forms that keep a solid mass under their steps, for stairs sunk in wells or wading into water. */
export const solidForms = ['block', 'nosed', 'runner'] as const satisfies readonly NonNullable<StairFinish['form']>[];

/** A look as the material, sides and finish a stair builder takes. */
export const stairOf = (look: StairLook) => ({
    material: look.material,
    ...(look.sideMaterial ? { sideMaterial: look.sideMaterial } : {}),
    finish: look.finish,
});

/** A look as a spiral stair takes it: its treads and finish, and the guard round it. */
export const spiralOf = (look: StairLook) => ({ material: look.material, finish: look.finish, guard: look.guard });
