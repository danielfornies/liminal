import type { ChunkContext } from '../construction/ChunkContext';
import type { FigureOutfit, FigurePose } from '../construction/props/figures';
import type { PlinthStyle } from '../construction/props/sculptureProps';
import type { StatueManner } from '../construction/props/statueManners';
import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import type { ZoneId } from '../types/world';
import { churchKindOf } from './churchWings';
import type { ScanId } from './scans';

/**
 * Whose hands made the statues of each place: what they carve and cast in, in which manners, which attitudes
 * they give a person, how they dress one and what they stand it on. Only the homes share a look, so a statue says
 * where you are: hooded in a cathedral, a lay figure in a store, a stalagmite in the caves.
 */
export type StatueLook = {
    stone: readonly MaterialKey[];
    metal: readonly MaterialKey[];
    plinth: readonly MaterialKey[];
    /** What people are cast in where they stood, as in a tableau. */
    cast: MaterialKey;
    /** The manners its people are carved in, by weight. A room keeps to one. */
    manners: Partial<Record<StatueManner, number>>;
    poses: readonly FigurePose[];
    plinths?: Partial<Record<PlinthStyle, number>>;
    /** The sculptures scanned in museums that may stand among the plain ones, or any of them. */
    scans?: readonly ScanId[];
    /** What its plain figures wear and carry, in place of anything at all. */
    outfits?: readonly FigureOutfit[];
    /** What has come down on its statues and stayed. */
    settled?: MaterialKey;
};

const classicalPoses: readonly FigurePose[] = [
    'standing',
    'standing',
    'mourning',
    'reaching',
    'armsOpen',
    'coveringEyes',
    'kneeling',
    'praying',
    'walking',
    'running',
    'bowing',
    'throwing',
    'crouching',
];

const devout: readonly FigurePose[] = ['praying', 'praying', 'kneeling', 'mourning', 'bowing', 'standing', 'armsOpen'];
const grieving: readonly FigurePose[] = ['mourning', 'mourning', 'coveringEyes', 'coveringEyes', 'kneeling', 'praying'];
const goingAbout: readonly FigurePose[] = ['standing', 'standing', 'walking', 'walking', 'reaching'];
const performing: readonly FigurePose[] = ['armsOpen', 'throwing', 'bowing', 'dancingSway', 'dancingTwist', 'reaching'];
const damned: readonly FigurePose[] = ['writhing', 'screaming', 'clawingUp', 'coveringEyes', 'crouching'];
const sinking: readonly FigurePose[] = ['clawingUp', 'reaching', 'coveringEyes', 'screaming', 'crouching', 'mourning'];
const enduring: readonly FigurePose[] = ['standing', 'standing', 'coveringEyes', 'crouching', 'walking', 'mourning'];

/** The people of an ordinary home, as nobody in particular carved them. */
const domestic: StatueLook = {
    stone: ['marbleStatuary', 'alabaster', 'plasterCast', 'porcelain', 'ivory'],
    metal: ['bronze', 'pewter'],
    plinth: ['marbleWhite', 'basalt'],
    cast: 'plasterCast',
    manners: { plain: 1 },
    poses: classicalPoses,
};

export const statueLooks = {
    // Bathers, wet and at ease.
    spa: {
        stone: ['marbleStatuary', 'marbleStatuary', 'celadon', 'alabaster', 'jade'],
        metal: ['verdigris', 'bronze'],
        plinth: ['marbleWhite', 'coping'],
        cast: 'celadon',
        manners: { plain: 1 },
        poses: ['standing', 'crouching', 'crouching', 'kneeling', 'reaching', 'bowing', 'diving'],
        plinths: { round: 3, moulded: 1 },
        scans: [
            'nymph',
            'aphrodite',
            'hermes',
            'salmacis',
            'spinario',
            'hermaphroditus',
            'sleepingVenus',
            'venusAndCupid',
        ],
        outfits: [{}],
    },
    // Whoever kept the boilers.
    service: {
        stone: ['concrete', 'plasterCast', 'limestone'],
        metal: ['metalRust', 'verdigris', 'pewter'],
        plinth: ['concrete', 'boardConcrete'],
        cast: 'concrete',
        manners: { plain: 1 },
        poses: goingAbout,
        plinths: { plain: 1 },
        scans: [],
        outfits: [
            { hat: 'cap', garment: 'apron', held: 'bucket' },
            { hat: 'cap', garment: 'coat', held: 'bag', hand: 0 },
            { garment: 'apron', held: 'lantern' },
        ],
    },
    // Divers on the edge of dark water.
    nightPools: {
        stone: ['obsidian', 'obsidian', 'marbleBlack', 'jade'],
        metal: ['chrome', 'verdigris'],
        plinth: ['marbleBlack', 'basalt'],
        cast: 'obsidian',
        manners: { plain: 1 },
        poses: ['diving', 'diving', 'diving', 'standing', 'reaching', 'crouching', 'armsOpen'],
        plinths: { round: 2, stepped: 1 },
        scans: ['youth', 'mercury', 'hermes', 'salmacis', 'sleepingVenus', 'hermaphroditus'],
        outfits: [{}],
    },
    // Pine gouged by whoever had an evening to spare.
    sauna: {
        stone: ['saunaWood', 'pineWood', 'charWood'],
        metal: ['grandCopper', 'bronze'],
        plinth: ['saunaWood', 'slateFloor'],
        cast: 'pineWood',
        manners: { hewn: 1 },
        poses: ['crouching', 'crouching', 'standing', 'bowing', 'coveringEyes', 'kneeling'],
        plinths: { round: 1 },
    },
    // Employees, on their way in or out.
    office: {
        stone: ['plasterCast', 'limestone', 'concrete'],
        metal: ['pewter', 'pewter', 'chrome', 'bronze'],
        plinth: ['deskWalnut', 'galleryGranite'],
        cast: 'pewter',
        manners: { plain: 1 },
        poses: ['walking', 'walking', 'standing', 'standing', 'coveringEyes'],
        plinths: { plain: 1 },
        scans: ['jenner', 'tennyson', 'goethe', 'socratesSeneca', 'napoleon'],
        outfits: [
            { hat: 'brim', garment: 'coat', held: 'suitcase' },
            { hat: 'brim', garment: 'coat', held: 'umbrella', hand: 0 },
            { garment: 'coat', held: 'suitcase', hand: 0 },
        ],
    },
    // Porters and guests with their luggage.
    hotel: {
        stone: ['ivory', 'alabaster', 'marbleBlack', 'porcelain'],
        metal: ['brass', 'gold', 'bronze'],
        plinth: ['marbleBlack', 'mahogany'],
        cast: 'ivory',
        manners: { plain: 1 },
        poses: ['standing', 'bowing', 'bowing', 'walking', 'reaching'],
        plinths: { round: 2, moulded: 1 },
        scans: ['cupidShepherd', 'mercury', 'puck', 'venusAndCupid', 'napoleonBosio'],
        outfits: [
            { hat: 'cap', garment: 'coat', held: 'suitcase' },
            { hat: 'cap', held: 'suitcase', hand: 0 },
            { hat: 'tall', garment: 'coat', held: 'cane' },
            { hat: 'brim', garment: 'skirt', held: 'bag' },
        ],
    },
    // Gods, heroes and an emperor.
    palace: {
        stone: ['marbleStatuary', 'marbleStatuary', 'marbleStatuary', 'alabaster', 'porcelain'],
        metal: ['gold', 'gold', 'bronze'],
        plinth: ['marbleChecker', 'marbleWhite'],
        cast: 'marbleStatuary',
        manners: { plain: 1 },
        poses: ['standing', 'armsOpen', 'throwing', 'reaching', 'running', 'kneeling'],
        plinths: { moulded: 1 },
        scans: ['mars', 'mercury', 'hermes', 'zenobia', 'napoleon', 'napoleonBosio', 'penelope', 'venusAndCupid'],
        outfits: [{}],
    },
    // Cut in planes, like the halls they stand in.
    brutalist: {
        stone: ['concrete', 'concrete', 'basalt'],
        metal: ['hallRust', 'metalDark'],
        plinth: ['boardConcrete', 'concrete'],
        cast: 'concrete',
        manners: { cubist: 1 },
        poses: ['standing', 'walking', 'reaching', 'mourning', 'coveringEyes', 'bowing', 'armsOpen', 'kneeling'],
        plinths: { plain: 1 },
    },
    // Dummies that have been driven into a wall before.
    parking: {
        stone: ['plasticYellow', 'plasticYellow', 'plasticWhite'],
        metal: ['metalPaint', 'chrome'],
        plinth: ['garageConcrete', 'concreteBlock'],
        cast: 'plasticYellow',
        manners: { jointed: 1 },
        poses: ['standing', 'crouching', 'armsOpen', 'coveringEyes', 'walking'],
        plinths: { plain: 1 },
    },
    // Players, at the resolution of their game.
    arcade: {
        stone: ['toyTeal', 'toyRed', 'toyYellow', 'plasticWhite'],
        metal: ['chrome', 'metalPaint'],
        plinth: ['metalDark', 'plasticBeige'],
        cast: 'toyTeal',
        manners: { pixelled: 1 },
        poses: ['running', 'running', 'throwing', 'armsOpen', 'standing', 'crouching', 'reaching'],
        plinths: { plain: 1, stepped: 1 },
    },
    // Worthies of the city, dressed for its weather.
    street: {
        stone: ['limestone', 'limestone', 'concrete'],
        metal: ['bronze', 'bronze', 'verdigris'],
        plinth: ['limestone', 'galleryGranite'],
        cast: 'bronze',
        manners: { plain: 1 },
        poses: ['standing', 'standing', 'walking', 'reaching', 'pointing'],
        plinths: { stepped: 2, moulded: 1 },
        scans: ['jenner', 'mars', 'goethe', 'tennyson', 'hunterAndDog'],
        outfits: [
            { hat: 'tall', garment: 'coat', held: 'cane' },
            { hat: 'brim', garment: 'coat', held: 'book' },
            { garment: 'coat', scarf: true, held: 'umbrella' },
        ],
    },
    // Something bound up in sheeting and left behind a door.
    alley: {
        stone: ['carCover', 'carCover', 'concrete'],
        metal: ['metalRust', 'verdigris'],
        plinth: ['brickDark', 'concreteBlock'],
        cast: 'carCover',
        manners: { bound: 1 },
        poses: ['standing', 'standing', 'crouching', 'armsOpen', 'coveringEyes'],
        plinths: { plain: 1 },
    },
    // The people of the house, in the plaster of its ceilings.
    houses: {
        stone: ['plasterCast', 'limestone'],
        metal: ['metalRust'],
        plinth: ['oakBeam'],
        cast: 'plasterCast',
        manners: { plain: 3, worn: 1 },
        poses: goingAbout,
        plinths: { plain: 1 },
        scans: [],
        outfits: [
            { garment: 'coat', scarf: true },
            { hat: 'cap', garment: 'coat' },
        ],
    },
    // Neighbours, met on the stairs.
    flats: {
        stone: ['plasterCast', 'concrete', 'limestone'],
        metal: ['metalRust', 'bronze'],
        plinth: ['brickDark', 'concrete'],
        cast: 'plasterCast',
        manners: { plain: 1 },
        poses: goingAbout,
        plinths: { plain: 1 },
        scans: [],
        outfits: [
            { hat: 'cap', garment: 'coat', held: 'bag', hand: 0 },
            { garment: 'coat', scarf: true, held: 'umbrella' },
        ],
    },
    // Machines in the shape of people, waiting in the rain.
    megablock: {
        stone: ['machineWhite', 'machineWhite', 'plasticWhite'],
        metal: ['chrome', 'chrome', 'pewter'],
        plinth: ['metalDark', 'blockConcrete'],
        cast: 'machineWhite',
        manners: { jointed: 1 },
        poses: ['standing', 'standing', 'reaching', 'walking', 'bowing'],
        plinths: { round: 1 },
    },
    // Grown over by what runs down the walls.
    sewer: {
        stone: ['sewerSlime', 'verdigris', 'concrete'],
        metal: ['verdigris', 'metalRust'],
        plinth: ['sewerSlab', 'sewerBrick'],
        cast: 'concrete',
        manners: { dripping: 3, worn: 1 },
        poses: enduring,
        plinths: { plain: 1 },
    },
    // People waiting, in hats and coats, for as long as it takes.
    metro: {
        stone: ['concrete', 'slate', 'galleryGranite'],
        metal: ['metalDark', 'pewter'],
        plinth: ['metroPaving', 'concrete'],
        cast: 'concrete',
        manners: { plain: 2, worn: 2 },
        outfits: [{ hat: 'tall', garment: 'coat' }, { garment: 'coat' }],
        poses: ['standing', 'standing', 'bowing', 'walking'],
        plinths: { plain: 1 },
    },
    // Kings of a people nobody remembers, looking straight ahead.
    amberHalls: {
        stone: ['amberClayPale', 'amberClay', 'basalt', 'sandstone'],
        metal: ['amberBronze'],
        plinth: ['amberDarkStone', 'amberStone'],
        cast: 'amberClay',
        manners: { archaic: 1 },
        poses: ['standing', 'walking', 'mourning', 'kneeling', 'praying'],
        plinths: { stepped: 2, plain: 1 },
    },
    // Scarecrows, arms out over the crop.
    field: {
        stone: ['bleachedWood', 'bleachedWood', 'deadwood'],
        metal: ['metalRust'],
        plinth: ['oakBeam', 'mossStone'],
        cast: 'bleachedWood',
        manners: { hewn: 2, plain: 1 },
        poses: ['armsOpen', 'armsOpen', 'armsOpen', 'bowing', 'standing'],
        plinths: { plain: 1 },
        scans: ['shepherdBoy', 'cupidShepherd', 'hunterAndDog'],
        outfits: [
            { hat: 'brim', garment: 'coat', scarf: true },
            { hat: 'tall', garment: 'coat' },
        ],
    },
    downs: {
        stone: ['marbleStatuary', 'mossStone'],
        metal: ['verdigris'],
        plinth: ['mossStone'],
        cast: 'marbleStatuary',
        manners: { plain: 2, hewn: 1 },
        poses: ['armsOpen', 'standing', 'standing', 'bowing'],
        plinths: { plain: 1 },
        scans: ['shepherdBoy', 'cupidShepherd'],
        outfits: [{ hat: 'brim', garment: 'coat', scarf: true }],
    },
    cornfield: {
        stone: ['deadwood', 'deadwood', 'bleachedWood'],
        metal: ['metalRust'],
        plinth: ['oakBeam'],
        cast: 'deadwood',
        manners: { hewn: 3, plain: 1 },
        poses: ['armsOpen', 'armsOpen', 'standing', 'bowing'],
        plinths: { plain: 1 },
        scans: ['hunterAndDog'],
        outfits: [
            { hat: 'brim', garment: 'coat', scarf: true },
            { hat: 'tall', garment: 'coat' },
        ],
    },
    // Saints from over the doors, worn down by the rain.
    oldTown: {
        stone: ['fieldStone', 'limestone'],
        metal: ['verdigris', 'bronze'],
        plinth: ['fieldStone', 'abbeyStone'],
        cast: 'limestone',
        manners: { robed: 2, worn: 2 },
        poses: ['standing', 'bowing', 'kneeling', 'coveringEyes'],
        plinths: { plain: 1 },
    },
    // Saints of the convent, out in the weather.
    cliffTerraces: {
        stone: ['conventStone', 'limestone', 'marbleStatuary'],
        metal: ['verdigris', 'bronze'],
        plinth: ['conventStone', 'conventWhite'],
        cast: 'conventStone',
        manners: { plain: 2, worn: 2 },
        poses: ['standing', 'bowing', 'kneeling', 'reaching'],
        plinths: { plain: 1 },
    },
    backyards: {
        stone: ['concrete', 'mossStone', 'limestone'],
        metal: ['metalRust'],
        plinth: ['concrete'],
        cast: 'concrete',
        manners: { plain: 3, hewn: 1 },
        poses: ['standing', 'standing', 'bowing', 'armsOpen'],
        plinths: { plain: 1 },
        scans: ['cupidShepherd', 'shepherdBoy'],
        outfits: [{ hat: 'brim', garment: 'coat' }],
    },
    courtyard: {
        stone: ['limestone', 'marbleWhite', 'limestone'],
        metal: ['bronze', 'verdigris'],
        plinth: ['limestone'],
        cast: 'limestone',
        manners: { plain: 3, worn: 1 },
        poses: ['standing', 'bowing', 'praying'],
        plinths: { plain: 1 },
        scans: ['cupidShepherd'],
        outfits: [{ garment: 'coat' }],
    },
    // The same kings, after the sand has had them.
    desert: {
        stone: ['sandstone', 'sandstone', 'adobe', 'limestone'],
        metal: ['verdigris'],
        plinth: ['sandstone'],
        cast: 'sandstone',
        manners: { worn: 2, archaic: 1 },
        poses: ['standing', 'walking', 'kneeling', 'praying', 'mourning'],
        plinths: { stepped: 1, plain: 1 },
    },
    // Smooth as an egg, in the tiles of the room.
    poolrooms: {
        stone: ['dreamWall', 'dreamWall', 'porcelain'],
        metal: ['porcelain'],
        plinth: ['dreamWall'],
        cast: 'dreamWall',
        manners: { faceless: 1 },
        poses: ['standing', 'standing', 'crouching', 'coveringEyes', 'diving', 'reaching'],
        plinths: { plain: 1 },
    },
    // People the wood is taking back.
    forest: {
        stone: ['bark', 'deadwood', 'mossStone'],
        metal: ['verdigris'],
        plinth: ['mossStone'],
        cast: 'deadwood',
        manners: { rooted: 1 },
        poses: ['standing', 'reaching', 'armsOpen', 'mourning', 'walking', 'kneeling'],
        plinths: { plain: 1 },
        settled: 'moss',
    },
    // Begun on the cliff, and never finished.
    canyon: {
        stone: ['canyonRock', 'canyonRockPale', 'sandstone'],
        metal: ['metalRust', 'verdigris'],
        plinth: ['canyonRock', 'sandstone'],
        cast: 'sandstone',
        manners: { unfreed: 1 },
        poses: ['standing', 'mourning', 'coveringEyes', 'reaching', 'kneeling'],
        plinths: { plain: 1 },
    },
    // Whoever waited long enough under the drip.
    cave: {
        stone: ['flowstone', 'flowstone', 'dripstone', 'caveLimestone'],
        metal: ['verdigris'],
        plinth: ['caveLimestone', 'caveBasalt'],
        cast: 'flowstone',
        manners: { dripping: 1 },
        poses: enduring,
        plinths: { round: 1 },
    },
    // Built of what the structure is built of.
    megastructure: {
        stone: ['megaPaleConcrete', 'megaConcrete', 'basalt'],
        metal: ['metalDark', 'megaPlate'],
        plinth: ['megaConcrete'],
        cast: 'megaPaleConcrete',
        manners: { stacked: 1 },
        poses: ['standing', 'standing', 'mourning', 'coveringEyes', 'crouching', 'bowing'],
        plinths: { plain: 1 },
    },
    viaduct: {
        stone: ['panelConcrete', 'concrete'],
        metal: ['metalDark', 'metalRust'],
        plinth: ['concrete'],
        cast: 'panelConcrete',
        manners: { stacked: 1 },
        poses: ['standing', 'standing', 'mourning', 'coveringEyes', 'crouching', 'bowing'],
        plinths: { plain: 1 },
    },
    mall: {
        stone: ['plasterCast', 'panelConcrete'],
        metal: ['metalDark', 'chrome'],
        plinth: ['mallBand'],
        cast: 'plasterCast',
        manners: { stacked: 1 },
        poses: ['standing', 'standing', 'reaching', 'mourning', 'coveringEyes'],
        plinths: { plain: 1 },
    },
    airport: {
        stone: ['panelConcrete', 'concrete'],
        metal: ['metalDark', 'metalRust'],
        plinth: ['concrete'],
        cast: 'panelConcrete',
        manners: { stacked: 1 },
        poses: ['standing', 'standing', 'mourning', 'coveringEyes', 'crouching', 'bowing'],
        plinths: { plain: 1 },
    },
    mainframe: {
        stone: ['framePanelPale', 'megaPaleConcrete', 'basalt'],
        metal: ['metalDark', 'chrome'],
        plinth: ['serverBlack'],
        cast: 'framePanelPale',
        manners: { stacked: 1 },
        poses: ['standing', 'standing', 'coveringEyes', 'crouching', 'bowing'],
        plinths: { plain: 1 },
    },
    // Hands cast from the scrap they fed the machines, bowed under them.
    works: {
        stone: ['sootyIron', 'sootyIron', 'worksConcrete', 'rustDeep'],
        metal: ['greasyIron', 'rustDeep', 'wornSteel'],
        plinth: ['worksPlate', 'worksConcrete'],
        cast: 'sootyIron',
        manners: { welded: 3, stacked: 1 },
        poses: ['standing', 'bowing', 'bowing', 'coveringEyes', 'crouching', 'reaching', 'walking'],
        plinths: { plain: 1 },
    },
    // Robots welded out of the scrap by whoever was left, from memory of what a person was.
    gasworks: {
        stone: ['rustBright', 'rustDeep', 'sootyIron', 'machineGreen'],
        metal: ['rustBright', 'rustDeep', 'machineGreen'],
        plinth: ['worksConcrete', 'basalt'],
        cast: 'rustDeep',
        manners: { welded: 1 },
        poses: ['standing', 'walking', 'reaching', 'armsOpen', 'coveringEyes', 'mourning', 'bowing'],
        plinths: { plain: 1 },
    },
    // Lay figures from the window displays.
    furnitureStore: {
        stone: ['storeBeech', 'storeBeech', 'birch', 'plasticWhite'],
        metal: ['chrome'],
        plinth: ['birch', 'showroomWall'],
        cast: 'storeBeech',
        manners: { jointed: 1 },
        poses: ['standing', 'armsOpen', 'reaching', 'walking', 'pointing', 'bowing'],
        plinths: { round: 1 },
    },
    // Players of the show, painted.
    fair: {
        stone: ['fairCream', 'fairTeal', 'fairRed'],
        metal: ['gold', 'bronze'],
        plinth: ['fairBoards', 'fairRed'],
        cast: 'fairCream',
        manners: { plain: 1 },
        poses: [...performing, 'standing', 'walking'],
        plinths: { round: 1 },
        scans: ['puck', 'panAndCubs', 'childWithGoose', 'cupidShepherd'],
        outfits: [
            { hat: 'tall', garment: 'coat', held: 'cane' },
            { hat: 'tall', scarf: true },
            { hat: 'cap', garment: 'skirt', held: 'flower' },
        ],
    },
    // The same players, long after the last show.
    ghostPark: {
        stone: ['fairBone', 'mossStone', 'plasterCast'],
        metal: ['metalRust', 'verdigris'],
        plinth: ['mossStone', 'fairBoards'],
        cast: 'fairBone',
        manners: { worn: 1 },
        poses: performing,
        plinths: { round: 1 },
        settled: 'moss',
    },
    // Clowns, caught mid turn.
    nightFair: {
        stone: ['clownWhite', 'clownWhite', 'fairPlum'],
        metal: ['fairMirror', 'gold'],
        plinth: ['fairSoot', 'fairLacquer'],
        cast: 'clownWhite',
        manners: { plain: 1 },
        poses: performing,
        plinths: { round: 1 },
        scans: ['puck', 'panAndCubs'],
        outfits: [
            { hat: 'cone', ruff: true },
            { hat: 'cone', ruff: true, held: 'flower' },
            { hat: 'tall', ruff: true, garment: 'coat' },
        ],
    },
    // Marionettes let down off their strings.
    fairHall: {
        stone: ['fairRed', 'fairTeal', 'fairCream'],
        metal: ['fairMirror', 'metalPaint'],
        plinth: ['fairLacquer'],
        cast: 'fairRed',
        manners: { jointed: 1 },
        poses: [...performing, 'dancingUp', 'crouching'],
        plinths: { round: 1 },
    },
    // Small and old, half gone back to the stone they were cut from.
    japaneseGarden: {
        stone: ['mossStone', 'mossStone', 'celadon'],
        metal: ['verdigris', 'bronze'],
        plinth: ['stonePath'],
        cast: 'celadon',
        manners: { robed: 3, plain: 1 },
        poses: ['praying', 'bowing', 'standing', 'kneeling'],
        plinths: { round: 1 },
    },
    // Weathered figures among the palms.
    winterGarden: {
        stone: ['marbleStatuary', 'alabaster', 'celadon'],
        metal: ['verdigris', 'bronze'],
        plinth: ['marbleWhite', 'coping'],
        cast: 'marbleStatuary',
        manners: { plain: 3, winged: 1 },
        poses: ['standing', 'bowing', 'reaching', 'dancingUp', 'armsOpen'],
        plinths: { round: 2, moulded: 1 },
        scans: ['puck', 'panAndCubs'],
    },
    bedroom: domestic,
    realBedroom: domestic,
    house: domestic,
    // Hooded, fluted like the piers behind them.
    cathedral: {
        stone: ['limestone', 'limestone', 'marbleStatuary', 'graveMarble'],
        metal: ['wroughtIron', 'bronze'],
        plinth: ['gothicStone'],
        cast: 'limestone',
        manners: { robed: 4, winged: 1 },
        poses: devout,
        plinths: { moulded: 1 },
    },
    // Angels in white and gold.
    celestial: {
        stone: ['spireMarble', 'marbleStatuary', 'alabaster'],
        metal: ['spireGold', 'gold'],
        plinth: ['spireMarble'],
        cast: 'spireMarble',
        manners: { winged: 1 },
        poses: ['armsOpen', 'reaching', 'praying', 'standing', 'bowing'],
        plinths: { round: 1 },
    },
    // Someone with a flower in their hand.
    meadow: {
        stone: ['heavenWhite', 'marbleStatuary', 'porcelain'],
        metal: ['gold'],
        plinth: ['heavenWhite', 'marbleWhite'],
        cast: 'heavenWhite',
        manners: { plain: 1 },
        poses: ['reaching', 'reaching', 'dancingSway', 'dancingTwist', 'running', 'kneeling'],
        plinths: { round: 1 },
        scans: ['venusAndCupid', 'cupidShepherd', 'childWithGoose', 'nymph', 'sleepingVenus', 'shepherdBoy'],
        outfits: [{ garment: 'skirt', held: 'flower' }, { held: 'flower' }],
    },
    // Winged, and about to step off.
    skyway: {
        stone: ['heavenWhite', 'heavenWhite', 'alabaster'],
        metal: ['chrome'],
        plinth: ['heavenWhite'],
        cast: 'heavenWhite',
        manners: { winged: 1 },
        poses: ['diving', 'armsOpen', 'walking', 'running', 'standing'],
        plinths: { plain: 1 },
    },
    // The ones who fell, a wing the less.
    fallenSky: {
        stone: ['hellStatue', 'basalt', 'marbleBlack'],
        metal: ['hellIron'],
        plinth: ['hellBasalt', 'basalt'],
        cast: 'hellStatue',
        manners: { brokenWinged: 1 },
        poses: ['coveringEyes', 'crouching', 'mourning', 'kneeling', 'screaming'],
        plinths: { plain: 1 },
    },
    // The dead, wound for burial.
    catacombs: {
        stone: ['bone', 'limestone', 'linen'],
        metal: ['verdigris'],
        plinth: ['cryptStone'],
        cast: 'bone',
        manners: { bound: 3, robed: 1, plain: 1 },
        poses: ['standing', 'mourning', 'praying', 'coveringEyes', 'kneeling'],
        plinths: { plain: 1 },
        scans: ['transi'],
        outfits: [{}],
    },
    // Weeping angels.
    cemetery: {
        stone: ['graveMarble', 'graveMarble', 'limestone'],
        metal: ['verdigris', 'verdigris', 'bronze'],
        plinth: ['graveStone'],
        cast: 'graveMarble',
        manners: { winged: 2, robed: 1 },
        poses: grieving,
        plinths: { stepped: 1, moulded: 1 },
    },
    hell: {
        stone: ['hellStatue', 'hellStatue', 'basalt'],
        metal: ['hellIron'],
        plinth: ['hellBasalt'],
        cast: 'hellStatue',
        manners: { tormented: 1 },
        poses: damned,
        plinths: { plain: 1 },
    },
    // Dancers who never went home.
    club: {
        stone: ['clubStatue', 'clubStatue', 'clubWax'],
        metal: ['chrome'],
        plinth: ['clubBlack'],
        cast: 'clubStatue',
        manners: { faceless: 1 },
        poses: ['dancingUp', 'dancingSway', 'dancingTwist', 'dancingHands'],
        plinths: { plain: 1 },
    },
    // Founders with a book, and the ones who won something.
    school: {
        stone: ['plasterCast', 'terracotta', 'limestone'],
        metal: ['bronze', 'bronze', 'brass'],
        plinth: ['limestone', 'oakBleached'],
        cast: 'plasterCast',
        manners: { plain: 1 },
        poses: ['standing', 'standing', 'reaching', 'pointing', 'throwing', 'running'],
        plinths: { stepped: 1, plain: 1 },
        scans: ['plato', 'socratesSeneca', 'thucydidesHerodotus', 'goethe', 'jenner', 'spinario'],
        outfits: [
            { garment: 'coat', held: 'book' },
            { garment: 'coat', held: 'book', hat: 'tall' },
            { garment: 'coat', scarf: true, held: 'book', hand: 0 },
        ],
    },
    // The whole museum.
    gallery: {
        stone: ['marbleStatuary', 'marbleStatuary', 'alabaster', 'plasterCast', 'marbleBlack', 'terracotta'],
        metal: ['bronze', 'bronze', 'verdigris'],
        plinth: ['marbleWhite', 'galleryWhite', 'basalt'],
        cast: 'plasterCast',
        manners: { plain: 1 },
        poses: classicalPoses,
    },
    sea: {
        stone: ['drownedStone', 'seaRock', 'bleachedWood'],
        metal: ['metalRust', 'pewter'],
        plinth: ['seaRock'],
        cast: 'drownedStone',
        manners: { hewn: 1, worn: 2 },
        poses: enduring,
    },
    // Left standing in the snow.
    winter: {
        stone: ['frostRockPale', 'bleachedWood', 'basalt'],
        metal: ['metalRust', 'pewter'],
        plinth: ['frostRock'],
        cast: 'bleachedWood',
        manners: { hewn: 1, worn: 1 },
        poses: enduring,
        plinths: { plain: 1 },
        settled: 'winterSnow',
    },
    // Whoever gave up here, gone pale, and going down.
    swamp: {
        stone: ['mireStone', 'mireStone', 'driedMud'],
        metal: ['verdigris', 'metalRust'],
        plinth: ['mossStone'],
        cast: 'mireStone',
        manners: { worn: 1 },
        poses: sinking,
    },
} as const satisfies Record<ZoneId, StatueLook>;

/** A basilica's: the same hooded people as in the rest of the church, and winged ones, in white marble or in gold. */
const basilicaStatues: StatueLook = {
    stone: ['marbleStatuary', 'alabaster'],
    metal: ['gold'],
    plinth: ['basilicaMarble'],
    cast: 'marbleStatuary',
    manners: { robed: 2, winged: 2 },
    poses: devout,
    plinths: { moulded: 1 },
};

export const statueLookOf = (context: ChunkContext): StatueLook => {
    const { zone, finish } = context.info.record;
    return zone === 'cathedral' && churchKindOf(finish) === 'basilica' ? basilicaStatues : statueLooks[zone];
};

/** A stream for what the statue at the current frame's origin is given, apart from the room's own. */
export const statueStream = (context: ChunkContext, purpose: string): SeededRandom => {
    const { worldSeed, coordinates } = context.info;
    const [x, , z] = context.mesh.toChunk([0, 0, 0]);
    return new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, purpose, x * 977, z * 131));
};

/** The one manner a room's statues are carved in, seeded by the room. */
export const statueMannerOf = (context: ChunkContext): StatueManner => {
    const { worldSeed, coordinates } = context.info;
    return new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'statue manner')).weighted(
        statueLookOf(context).manners,
    );
};
