import type { ChunkContext, Surface, SurfaceKind } from '../construction/ChunkContext';
import { addSmallThing, type SmallThing, smallThingReach } from '../construction/props/smallThings';
import { distanceBetween } from '../shared/geometry';
import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { Tone } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';
import type { ZoneId } from '../types/world';
import { evenedOdds, fullnessTraitsOf } from './fullness';
import { toneLean } from './moodBends';
import { wingRandom, wingStrangeness } from './moods';

/**
 * What people left behind on the tops of things: a mug by a keyboard, a coat across a chair, a towel
 * on a lounger, a newspaper on a bench. Every surface a prop offers (see {@link ChunkContext.addSurface})
 * may hold a few, chosen by what the zone is and what the top is.
 */

type Things = Partial<Record<SmallThing, number>>;

/**
 * What the things left behind that may hold the eye stir (see `design/dreamer.ts`): toys and keepsakes a
 * childhood, flowers and a cake warmth, a doll or a mask left alone dread, an hourglass or a medal sorrow.
 */
export const thingTones = {
    photoFrame: 'nostalgic',
    musicBox: 'nostalgic',
    snowGlobe: 'nostalgic',
    record: 'nostalgic',
    cassette: 'nostalgic',
    seashell: 'nostalgic',
    matryoshka: 'nostalgic',
    pocketWatch: 'nostalgic',
    toyBlocks: 'nostalgic',
    toyTrain: 'nostalgic',
    spinningTop: 'nostalgic',
    toyCar: 'nostalgic',
    tinSoldiers: 'nostalgic',
    rubberDuck: 'nostalgic',
    paperBoat: 'nostalgic',
    sewingBasket: 'nostalgic',
    woolBall: 'nostalgic',
    trophy: 'nostalgic',
    letters: 'nostalgic',
    plush: 'tender',
    flowers: 'tender',
    birthdayCake: 'tender',
    birdhouse: 'tender',
    hotWaterBottle: 'tender',
    letter: 'tender',
    cakeStand: 'tender',
    teapot: 'tender',
    hourglass: 'sombre',
    medal: 'sombre',
    handMirror: 'sombre',
    metronome: 'sombre',
    candle: 'sombre',
    doll: 'dreadful',
    puppet: 'dreadful',
    mask: 'dreadful',
    shards: 'dreadful',
    globe: 'wondrous',
    telescope: 'wondrous',
    compass: 'wondrous',
    cardHouse: 'wondrous',
    fishBowl: 'wondrous',
    terrarium: 'wondrous',
    crown: 'wondrous',
} as const satisfies Partial<Record<SmallThing, Tone>>;

/** What a zone leaves on tables, desks and counters, and what on seats and beds. */
type Leavings = { tops: Things; seats: Things; desks?: Things; shelves?: Things };

const office: Things = {
    mug: 3,
    papers: 3,
    folder: 2,
    clipboard: 1,
    notebook: 1.5,
    penCup: 1.5,
    stapler: 1,
    calculator: 0.7,
    laptop: 1,
    phone: 1,
    keys: 0.6,
    glasses: 0.6,
    takeawayCup: 1.5,
    pottedPlant: 1,
    parcel: 0.8,
    lunchbox: 0.6,
    tumbler: 0.7,
    bookStack: 0.8,
    apple: 0.6,
    plate: 0.4,
};
const officeSeat: Things = {
    jacket: 3,
    handbag: 1.5,
    backpack: 1.5,
    tote: 1,
    papers: 1,
    folder: 1,
    cushion: 1,
    scarf: 1,
    newspaper: 0.8,
    laptop: 0.5,
};
const homeTop: Things = {
    mug: 2,
    cupAndSaucer: 1.5,
    plate: 1.5,
    bowl: 1.5,
    vase: 2,
    candle: 1.5,
    book: 1.5,
    bookStack: 1.5,
    openBook: 1,
    magazine: 1.5,
    newspaper: 1,
    glasses: 0.8,
    remote: 0.8,
    keys: 0.8,
    phone: 0.6,
    tumbler: 1,
    bottle: 1,
    ashtray: 1,
    radio: 0.6,
    clock: 0.6,
    pottedPlant: 1.2,
    tray: 0.8,
    apple: 0.6,
    wallet: 0.4,
    cards: 0.4,
};
const homeSeat: Things = {
    cushion: 3,
    blanket: 1.5,
    book: 1,
    openBook: 1,
    magazine: 1,
    newspaper: 1,
    jacket: 1,
    handbag: 0.8,
    remote: 0.6,
    glasses: 0.4,
    scarf: 0.6,
    plush: 0.5,
    hat: 0.4,
};
const bathTop: Things = {
    tumbler: 2,
    bottle: 1.5,
    lotion: 2,
    towelFolded: 2,
    towelRolled: 1,
    sunglasses: 1,
    magazine: 1,
    plate: 0.6,
    bowl: 0.6,
    pottedPlant: 0.8,
    candle: 0.8,
    ashtray: 0.4,
    keys: 0.5,
    phone: 0.5,
};
const bathSeat: Things = {
    towelFolded: 3,
    towelRolled: 1.5,
    robe: 1.5,
    flipFlops: 1.5,
    sunglasses: 1,
    lotion: 1,
    magazine: 1,
    book: 0.8,
    tumbler: 0.6,
    hat: 0.6,
    tote: 0.8,
    phone: 0.5,
    keys: 0.4,
};
const streetTop: Things = {
    can: 2,
    bottle: 1.5,
    takeawayCup: 2,
    plate: 0.8,
    ashtray: 1.2,
    newspaper: 1,
    tray: 0.4,
    keys: 0.4,
    phone: 0.4,
    cards: 0.4,
};
const streetSeat: Things = {
    newspaper: 2,
    takeawayCup: 1.5,
    can: 1.5,
    bottle: 1,
    shoppingBag: 1.5,
    backpack: 1,
    umbrella: 1,
    hat: 0.6,
    cap: 0.6,
    scarf: 0.6,
    gloves: 0.8,
    phone: 0.4,
    plush: 0.4,
    leaves: 0.8,
};
const wildSeat: Things = {
    leaves: 3,
    thermos: 1.2,
    hat: 0.6,
    cap: 0.6,
    book: 0.6,
    blanket: 0.8,
    backpack: 0.8,
    bottle: 0.8,
    can: 0.6,
    pebbles: 1.2,
    gloves: 0.6,
    umbrella: 0.4,
};
const wildTop: Things = {
    leaves: 2,
    thermos: 1,
    bottle: 1,
    can: 0.8,
    pebbles: 1.5,
    mug: 0.6,
    lunchbox: 0.6,
    cards: 0.3,
};
/** What a gardener puts down and does not come back for. */
const gardenTop: Things = { ...wildTop, notebook: 1.5, gloves: 2, letter: 0.6 };
const fair: Things = {
    popcorn: 2.5,
    takeawayCup: 2,
    can: 1.5,
    plush: 1.5,
    cap: 1,
    backpack: 0.6,
    bottle: 0.6,
    tokens: 0.8,
    cards: 0.5,
    sunglasses: 0.5,
};
const arcade: Things = {
    takeawayCup: 2,
    can: 2,
    tokens: 3,
    phone: 1,
    cap: 0.6,
    backpack: 0.6,
    popcorn: 0.8,
    cards: 0.6,
    keys: 0.5,
};
const service: Things = {
    toolbox: 1.5,
    hardHat: 1,
    rag: 2,
    paintTin: 1,
    tapeRoll: 1.2,
    parcel: 1.2,
    clipboard: 1,
    takeawayCup: 1,
    thermos: 1,
    gloves: 1,
    lunchbox: 0.8,
    keys: 0.6,
    mug: 0.8,
    can: 0.6,
};
const hotelTop: Things = {
    tray: 1.5,
    cupAndSaucer: 1.5,
    tumbler: 1.2,
    bottle: 1,
    vase: 1.5,
    candle: 0.8,
    newspaper: 1,
    keycard: 1.5,
    magazine: 1,
    handbag: 0.6,
    glasses: 0.6,
    ashtray: 0.8,
    keys: 0.5,
    clock: 0.5,
    book: 0.6,
};
const hotelSeat: Things = {
    handbag: 1.5,
    jacket: 1.5,
    cushion: 1.5,
    newspaper: 1,
    magazine: 1,
    hat: 0.8,
    scarf: 0.8,
    tote: 0.6,
    shoppingBag: 0.6,
};
const palaceTop: Things = {
    vase: 3,
    candle: 2.5,
    cupAndSaucer: 1.5,
    openBook: 1.2,
    book: 1,
    glasses: 0.6,
    tumbler: 0.8,
    bottle: 0.6,
    clock: 0.6,
    tray: 0.6,
};
const palaceSeat: Things = { cushion: 3, openBook: 1, scarf: 1, hat: 0.6, gloves: 0.8, handbag: 0.6, blanket: 0.6 };
const study: Things = {
    papers: 3,
    book: 2,
    bookStack: 2,
    openBook: 1.5,
    notebook: 2,
    takeawayCup: 1.5,
    can: 1,
    folder: 1,
    laptop: 0.8,
    glasses: 0.6,
    phone: 0.6,
    apple: 0.5,
    bottle: 0.6,
};
const studySeat: Things = {
    backpack: 2.5,
    jacket: 1.5,
    papers: 1,
    book: 1,
    scarf: 0.8,
    tote: 1,
    cap: 0.5,
    umbrella: 0.5,
};
const showroom: Things = {
    vase: 2,
    bowl: 2,
    candle: 1.5,
    cushion: 1,
    book: 1.2,
    bookStack: 1,
    pottedPlant: 1.5,
    clock: 1,
    tray: 1,
    blanket: 0.8,
};
const showroomSeat: Things = { cushion: 4, blanket: 2, book: 0.5, magazine: 0.6 };
const bedroomTop: Things = {
    book: 1.5,
    mug: 1.5,
    glasses: 1,
    clock: 1.5,
    plush: 1,
    magazine: 1,
    phone: 0.8,
    keys: 0.6,
    candle: 0.6,
    tumbler: 0.8,
    pottedPlant: 0.6,
    radio: 0.6,
};
const bedroomSeat: Things = {
    plush: 2,
    cushion: 2,
    blanket: 1.5,
    book: 1,
    openBook: 1,
    magazine: 0.8,
    jacket: 0.8,
    scarf: 0.5,
};
const machine: Things = { rag: 2, toolbox: 1, hardHat: 1, can: 1.5, thermos: 1, tapeRoll: 0.8, gloves: 1, parcel: 0.8 };

const leavings: Record<ZoneId, Leavings> = {
    spa: { tops: bathTop, seats: bathSeat },
    nightPools: { tops: bathTop, seats: bathSeat },
    poolrooms: { tops: bathTop, seats: bathSeat },
    sauna: {
        tops: { towelFolded: 3, towelRolled: 1.5, tumbler: 1, bottle: 0.6, lotion: 0.6 },
        seats: { towelFolded: 3, towelRolled: 2, robe: 1, flipFlops: 1 },
    },
    service: { tops: service, seats: { ...service, jacket: 1.5, newspaper: 1 } },
    office: { tops: office, desks: office, seats: officeSeat },
    hotel: { tops: hotelTop, seats: hotelSeat },
    palace: { tops: palaceTop, seats: palaceSeat },
    cathedral: {
        tops: { candle: 3, book: 2, flowers: 1, matchbox: 0.8, oilLamp: 0.4, candelabra: 0.3 },
        seats: { book: 3, gloves: 0.6, hat: 0.4, cane: 0.3, letter: 0.4 },
    },
    celestial: { tops: palaceTop, seats: palaceSeat },
    meadow: { tops: wildTop, seats: wildSeat },
    skyway: { tops: palaceTop, seats: palaceSeat },
    fallenSky: { tops: palaceTop, seats: palaceSeat },
    amberHalls: { tops: palaceTop, seats: palaceSeat },
    brutalist: { tops: study, desks: study, seats: studySeat },
    parking: { tops: streetTop, seats: streetSeat },
    arcade: { tops: arcade, seats: { ...arcade, jacket: 1, backpack: 1.5 } },
    club: {
        tops: { bottle: 3, tumbler: 3, can: 1.5, takeawayCup: 1.5, phone: 1.5, sunglasses: 1, keys: 0.6 },
        seats: { jacket: 2.5, bottle: 1, tumbler: 1, sunglasses: 1, flipFlops: 1.2, backpack: 0.6, phone: 1 },
    },
    school: {
        tops: {
            notebook: 3,
            papers: 2.5,
            book: 2,
            penCup: 1.5,
            lunchbox: 1.2,
            apple: 1,
            bookStack: 1,
            calculator: 0.8,
        },
        desks: { notebook: 3, papers: 2, book: 1.5, penCup: 1.5, calculator: 1, apple: 0.6 },
        seats: { backpack: 3, jacket: 2, lunchbox: 1, cap: 0.6, scarf: 0.5, plush: 0.3 },
    },
    gallery: {
        tops: { papers: 2, clipboard: 1, folder: 1, glasses: 0.6, takeawayCup: 0.6, keys: 0.4 },
        seats: { papers: 1.5, scarf: 1, umbrella: 1, handbag: 0.8, tote: 0.8, gloves: 0.5 },
    },
    street: { tops: streetTop, seats: streetSeat },
    alley: { tops: streetTop, seats: streetSeat },
    oldTown: { tops: homeTop, seats: homeSeat },
    flats: { tops: homeTop, seats: homeSeat },
    houses: { tops: homeTop, seats: homeSeat },
    megablock: { tops: { ...streetTop, can: 1.5, takeawayCup: 1 }, seats: streetSeat },
    sewer: { tops: machine, seats: machine },
    metro: { tops: streetTop, seats: streetSeat },
    field: { tops: wildTop, seats: wildSeat },
    downs: { tops: wildTop, seats: wildSeat },
    cornfield: { tops: wildTop, seats: wildSeat },
    cliffTerraces: { tops: hotelTop, seats: hotelSeat },
    backyards: { tops: wildTop, seats: wildSeat },
    courtyard: { tops: wildTop, seats: wildSeat },
    desert: { tops: { ...wildTop, sunglasses: 1, hat: 1 }, seats: { ...wildSeat, sunglasses: 1, hat: 1.5 } },
    forest: { tops: wildTop, seats: wildSeat },
    sea: {
        tops: { ...wildTop, binoculars: 1.5, letter: 1 },
        seats: { ...wildSeat, hat: 1.5, scarf: 1 },
    },
    winter: {
        tops: { ...wildTop, can: 2, mug: 1.5, notebook: 0.8, thermos: 1.5, candle: 1 },
        seats: { ...wildSeat, gloves: 2, scarf: 2, hat: 1, jacket: 1 },
    },
    swamp: {
        tops: { ...wildTop, letter: 1, candle: 1, lantern: 0.8 },
        seats: { ...wildSeat, hat: 1, scarf: 1, gloves: 1 },
    },
    cemetery: {
        tops: { flowers: 3, candle: 2, leaves: 2, lantern: 0.6, letter: 0.5, photoFrame: 0.4 },
        seats: { leaves: 3, flowers: 1, hat: 0.5, gloves: 0.5, thermos: 0.4 },
    },
    canyon: { tops: { ...wildTop, sunglasses: 1, hat: 1 }, seats: { ...wildSeat, sunglasses: 1, hat: 1.5 } },
    cave: { tops: { ...machine, candle: 1 }, seats: machine },
    catacombs: {
        tops: { candle: 4, matchbox: 1, oilLamp: 0.8, flowers: 0.5, shards: 0.6, flashlight: 0.4 },
        seats: { candle: 1, rag: 1.5, flashlight: 0.6, boots: 0.3 },
    },
    hell: {
        tops: { candle: 2, shards: 1, rag: 1, padlock: 0.6, matchbox: 0.4 },
        seats: { rag: 2, boots: 1, gloves: 0.8, mask: 0.4, doll: 0.3 },
    },
    megastructure: { tops: machine, seats: machine },
    mainframe: { tops: office, desks: office, seats: officeSeat },
    viaduct: { tops: streetTop, seats: streetSeat },
    airport: { tops: office, desks: office, seats: officeSeat },
    mall: { tops: office, desks: office, seats: officeSeat },
    works: { tops: { ...service, ...machine }, seats: { ...service, jacket: 1.5, mask: 1 } },
    gasworks: {
        tops: { ...machine, can: 2, mask: 2 },
        seats: { rag: 2, boots: 1.5, gloves: 1.5, mask: 2, jacket: 1 },
    },
    furnitureStore: { tops: showroom, seats: showroomSeat, shelves: showroom },
    fair: { tops: fair, seats: fair },
    ghostPark: { tops: fair, seats: fair },
    nightFair: { tops: fair, seats: fair },
    fairHall: { tops: fair, seats: fair },
    japaneseGarden: { tops: gardenTop, seats: wildSeat },
    winterGarden: { tops: gardenTop, seats: { ...wildSeat, notebook: 1.2 } },
    bedroom: { tops: { ...homeTop, ...bedroomTop }, seats: { ...homeSeat, ...bedroomSeat } },
    realBedroom: { tops: { ...homeTop, ...bedroomTop }, seats: { ...homeSeat, ...bedroomSeat } },
    house: { tops: homeTop, seats: homeSeat },
};

/*
 * The wider run of things each kind of place lets lie about, folded into the sets above. Most are rare; a
 * room's mood and luck decide which few turn up.
 */
const homeCuriosTop: Things = {
    letter: 0.9,
    letters: 0.6,
    typewriter: 0.25,
    telephone: 0.5,
    photoFrame: 1.2,
    globe: 0.3,
    inkwell: 0.3,
    teapot: 0.8,
    kettle: 0.4,
    jug: 0.6,
    decanter: 0.5,
    wineGlass: 0.8,
    jamJar: 0.4,
    fruitBowl: 0.7,
    cakeStand: 0.3,
    flowers: 1.2,
    cactus: 0.6,
    seashell: 0.4,
    figurine: 0.6,
    animalFigurine: 0.9,
    trophy: 0.3,
    snowGlobe: 0.3,
    fishBowl: 0.3,
    tableLamp: 0.5,
    lantern: 0.3,
    oilLamp: 0.3,
    candelabra: 0.4,
    musicBox: 0.3,
    record: 0.5,
    metronome: 0.2,
    hourglass: 0.2,
    matryoshka: 0.2,
    compass: 0.15,
    pocketWatch: 0.2,
    chessBoard: 0.25,
    dominoes: 0.25,
    birthdayCake: 0.15,
    chocolates: 0.3,
    cardHouse: 0.1,
    binoculars: 0.15,
    camera: 0.25,
    pipe: 0.25,
    saltAndPepper: 0.3,
    breadLoaf: 0.3,
    cheeseDome: 0.2,
    eggs: 0.2,
    spill: 0.2,
    shards: 0.1,
    boardGame: 0.2,
    jigsaw: 0.2,
    woolBall: 0.2,
    sewingBasket: 0.2,
    cane: 0.15,
};
const homeSeatCuriosExtra: Things = {
    slippers: 0.6,
    necktie: 0.4,
    doll: 0.5,
    puppet: 0.2,
    hotWaterBottle: 0.4,
    shoes: 0.5,
    handFan: 0.2,
    mask: 0.15,
    headphones: 0.3,
    hairbrush: 0.3,
    handMirror: 0.2,
    woolBall: 0.3,
    toyBlocks: 0.2,
    rubberDuck: 0.1,
    hatbox: 0.2,
    cane: 0.15,
    sewingBasket: 0.2,
    cassette: 0.2,
};
const officeCuriosTop: Things = {
    telephone: 1,
    typewriter: 0.4,
    letter: 1,
    letters: 0.8,
    photoFrame: 1,
    globe: 0.3,
    inkwell: 0.2,
    scissors: 0.6,
    tableLamp: 0.7,
    cactus: 1,
    flowers: 0.6,
    kettle: 0.3,
    teapot: 0.3,
    metronome: 0.1,
    hourglass: 0.2,
    trophy: 0.3,
    medal: 0.15,
    headphones: 0.5,
    cassette: 0.3,
    camera: 0.2,
    padlock: 0.3,
    flashlight: 0.3,
    pocketWatch: 0.15,
    fishBowl: 0.3,
    record: 0.2,
    saltAndPepper: 0.2,
    wrench: 0.1,
    jamJar: 0.2,
    fruitBowl: 0.3,
    cardHouse: 0.1,
    spill: 0.3,
    shards: 0.1,
    chocolates: 0.2,
    birthdayCake: 0.1,
    compass: 0.1,
};
const officeSeatExtra: Things = {
    shoes: 0.3,
    necktie: 0.3,
    hatbox: 0.1,
    headphones: 0.4,
    slippers: 0.1,
    cane: 0.1,
    flashlight: 0.2,
};
const bathCuriosTop: Things = {
    soap: 1.2,
    hairbrush: 0.5,
    handMirror: 0.4,
    perfume: 0.6,
    rubberDuck: 0.5,
    flowers: 0.5,
    cactus: 0.3,
    seashell: 0.5,
    jug: 0.4,
    teapot: 0.2,
    wineGlass: 0.5,
    decanter: 0.2,
    fruitBowl: 0.4,
    paperBoat: 0.2,
    hotWaterBottle: 0.3,
    snowGlobe: 0.15,
    animalFigurine: 0.4,
    spill: 0.3,
    shards: 0.1,
    record: 0.1,
    headphones: 0.3,
    camera: 0.15,
    compass: 0.1,
    pocketWatch: 0.1,
    handFan: 0.3,
    lantern: 0.2,
    candelabra: 0.2,
    cheeseDome: 0.1,
};
const bathSeatExtra: Things = {
    slippers: 0.8,
    handFan: 0.4,
    hotWaterBottle: 0.2,
    shoes: 0.4,
    hairbrush: 0.3,
    rubberDuck: 0.2,
    woolBall: 0.1,
    headphones: 0.3,
    mask: 0.1,
    cane: 0.1,
};
const streetCuriosTop: Things = {
    shards: 0.8,
    spill: 0.8,
    letter: 0.5,
    toyCar: 0.4,
    ball: 0.4,
    dice: 0.4,
    paperBoat: 0.3,
    matchbox: 0.5,
    padlock: 0.3,
    flashlight: 0.3,
    pipe: 0.3,
    cassette: 0.4,
    record: 0.2,
    wineGlass: 0.2,
    animalFigurine: 0.2,
    lantern: 0.2,
    camera: 0.1,
    hammer: 0.2,
    oilCan: 0.2,
    compass: 0.1,
    tinSoldiers: 0.2,
    dominoes: 0.2,
    cardHouse: 0.1,
    doll: 0.2,
    birdhouse: 0.1,
};
const streetSeatExtra: Things = {
    shoes: 0.7,
    boots: 0.5,
    ball: 0.3,
    doll: 0.3,
    toyBlocks: 0.2,
    rubberDuck: 0.1,
    headphones: 0.3,
    cane: 0.2,
    necktie: 0.2,
    hatbox: 0.15,
    puppet: 0.15,
    mask: 0.1,
};
const wildCuriosTop: Things = {
    seashell: 0.8,
    compass: 0.4,
    binoculars: 0.4,
    telescope: 0.2,
    flashlight: 0.4,
    lantern: 0.4,
    matchbox: 0.4,
    pocketWatch: 0.2,
    camera: 0.2,
    shards: 0.4,
    spill: 0.3,
    animalFigurine: 0.4,
    birdhouse: 0.3,
    hourglass: 0.2,
    cane: 0.2,
    oilLamp: 0.3,
    tinSoldiers: 0.15,
    paperBoat: 0.2,
    jamJar: 0.2,
    kettle: 0.2,
    pipe: 0.2,
};
const wildSeatExtra: Things = { boots: 0.8, shoes: 0.4, cane: 0.3, doll: 0.15, mask: 0.15, ball: 0.2, necktie: 0.1 };
const workCuriosTop: Things = {
    hammer: 1.2,
    wrench: 1.2,
    padlock: 0.6,
    oilCan: 0.8,
    flashlight: 1,
    lantern: 0.5,
    scissors: 0.4,
    matchbox: 0.4,
    spill: 0.6,
    shards: 0.3,
    camera: 0.1,
    compass: 0.15,
    telephone: 0.3,
    cassette: 0.3,
    headphones: 0.3,
    kettle: 0.4,
    pipe: 0.3,
    animalFigurine: 0.1,
    oilLamp: 0.3,
};
const workSeatExtra: Things = { boots: 0.8, shoes: 0.3, necktie: 0.1, cane: 0.1 };
const fairCuriosTop: Things = {
    ball: 0.8,
    toyCar: 0.5,
    toyTrain: 0.4,
    spinningTop: 0.5,
    rubberDuck: 0.6,
    toyBlocks: 0.4,
    dice: 0.5,
    tinSoldiers: 0.3,
    doll: 0.3,
    puppet: 0.3,
    mask: 0.4,
    crown: 0.3,
    chocolates: 0.3,
    birthdayCake: 0.25,
    handFan: 0.2,
    medal: 0.3,
    trophy: 0.3,
    animalFigurine: 0.4,
    snowGlobe: 0.2,
    jigsaw: 0.15,
    boardGame: 0.15,
    cardHouse: 0.2,
    paperBoat: 0.15,
    shards: 0.2,
};
const fairSeatExtra: Things = { doll: 0.6, puppet: 0.4, mask: 0.3, crown: 0.2, ball: 0.5, toyBlocks: 0.3 };
const grandCuriosTop: Things = {
    candelabra: 1.5,
    decanter: 1,
    wineGlass: 1,
    flowers: 1.2,
    animalFigurine: 1,
    figurine: 0.8,
    trophy: 0.4,
    globe: 0.5,
    inkwell: 0.5,
    letter: 0.5,
    letters: 0.5,
    musicBox: 0.5,
    telescope: 0.2,
    pocketWatch: 0.3,
    cakeStand: 0.4,
    chessBoard: 0.4,
    handFan: 0.4,
    handMirror: 0.4,
    perfume: 0.4,
    photoFrame: 0.6,
    teapot: 0.6,
    fruitBowl: 0.4,
    crown: 0.15,
    mask: 0.25,
    hourglass: 0.3,
    oilLamp: 0.2,
    metronome: 0.2,
    snowGlobe: 0.15,
    cheeseDome: 0.2,
    spill: 0.1,
    shards: 0.2,
};
const grandSeatExtra: Things = {
    handFan: 0.4,
    mask: 0.2,
    necktie: 0.2,
    slippers: 0.2,
    cane: 0.3,
    hatbox: 0.3,
    shoes: 0.2,
};
const hotelCuriosTop: Things = {
    telephone: 1,
    flowers: 1,
    letter: 0.7,
    photoFrame: 0.5,
    wineGlass: 0.7,
    decanter: 0.4,
    chocolates: 0.6,
    fruitBowl: 0.6,
    tableLamp: 0.6,
    perfume: 0.3,
    camera: 0.3,
    animalFigurine: 0.3,
    pocketWatch: 0.15,
    teapot: 0.4,
    kettle: 0.2,
    cakeStand: 0.2,
    shoes: 0.2,
    spill: 0.2,
    shards: 0.1,
    musicBox: 0.1,
};
const hotelSeatExtra: Things = {
    shoes: 0.5,
    slippers: 0.5,
    necktie: 0.4,
    hatbox: 0.4,
    cane: 0.2,
    handFan: 0.2,
    mask: 0.1,
};
const storeCuriosTop: Things = {
    flowers: 1.2,
    cactus: 1,
    tableLamp: 1.2,
    photoFrame: 0.8,
    jug: 0.8,
    teapot: 0.6,
    kettle: 0.5,
    fruitBowl: 0.6,
    animalFigurine: 0.6,
    figurine: 0.4,
    globe: 0.3,
    wineGlass: 0.5,
    decanter: 0.3,
    saltAndPepper: 0.4,
    cuttingBoard: 0.4,
    breadLoaf: 0.2,
    record: 0.3,
    fishBowl: 0.3,
    cheeseDome: 0.2,
    hourglass: 0.2,
    snowGlobe: 0.15,
    seashell: 0.3,
    terrarium: 0.3,
    lantern: 0.3,
    jamJar: 0.3,
    cakeStand: 0.2,
    rollingPin: 0.15,
    hotWaterBottle: 0.2,
};
const storeSeatExtra: Things = {
    slippers: 0.3,
    hotWaterBottle: 0.4,
    woolBall: 0.3,
    doll: 0.2,
    headphones: 0.1,
    hairbrush: 0.1,
};
const sewerCuriosTop: Things = {
    shards: 0.8,
    spill: 0.8,
    matchbox: 0.4,
    flashlight: 0.6,
    lantern: 0.5,
    hammer: 0.4,
    wrench: 0.5,
    padlock: 0.4,
    oilCan: 0.4,
    paperBoat: 0.4,
    rubberDuck: 0.3,
    doll: 0.1,
    animalFigurine: 0.1,
    boots: 0.2,
    shoes: 0.2,
};

const merge = (base: Things, ...extras: Things[]): Things => Object.assign({}, ...extras, base);
const widened = (leaving: Leavings, tops: Things[], seats: Things[]): Leavings => ({
    tops: merge(leaving.tops, ...tops),
    seats: merge(leaving.seats, ...seats),
    desks: leaving.desks && merge(leaving.desks, ...tops),
    shelves: leaving.shelves && merge(leaving.shelves, ...tops),
});

const widenings: Partial<Record<ZoneId, [Things[], Things[]]>> = {
    spa: [[bathCuriosTop], [bathSeatExtra]],
    nightPools: [[bathCuriosTop], [bathSeatExtra]],
    poolrooms: [[bathCuriosTop], [bathSeatExtra]],
    sauna: [
        [{ soap: 0.8, hairbrush: 0.3, seashell: 0.3, hotWaterBottle: 0.3, jug: 0.4, flowers: 0.2 }],
        [{ slippers: 0.8, handFan: 0.3 }],
    ],
    service: [[workCuriosTop], [workSeatExtra]],
    office: [[officeCuriosTop], [officeSeatExtra]],
    hotel: [[hotelCuriosTop, homeCuriosTop], [hotelSeatExtra]],
    palace: [[grandCuriosTop], [grandSeatExtra]],
    cathedral: [[grandCuriosTop], [grandSeatExtra]],
    celestial: [[grandCuriosTop], [grandSeatExtra]],
    meadow: [[wildCuriosTop], [wildSeatExtra]],
    skyway: [[grandCuriosTop], [grandSeatExtra]],
    fallenSky: [[grandCuriosTop], [grandSeatExtra]],
    amberHalls: [[grandCuriosTop], [grandSeatExtra]],
    brutalist: [[officeCuriosTop, { chessBoard: 0.3, globe: 0.2, telescope: 0.1 }], [officeSeatExtra]],
    parking: [[streetCuriosTop], [streetSeatExtra]],
    arcade: [[fairCuriosTop], [fairSeatExtra]],
    club: [[fairCuriosTop], [fairSeatExtra]],
    school: [[officeCuriosTop], [officeSeatExtra]],
    gallery: [[grandCuriosTop], [grandSeatExtra]],
    street: [[streetCuriosTop], [streetSeatExtra]],
    alley: [[streetCuriosTop], [streetSeatExtra]],
    oldTown: [[homeCuriosTop], [homeSeatCuriosExtra]],
    flats: [[homeCuriosTop], [homeSeatCuriosExtra]],
    houses: [[homeCuriosTop], [homeSeatCuriosExtra]],
    megablock: [[streetCuriosTop], [streetSeatExtra]],
    sewer: [[sewerCuriosTop], [workSeatExtra]],
    metro: [[streetCuriosTop], [streetSeatExtra]],
    field: [[wildCuriosTop], [wildSeatExtra]],
    downs: [[wildCuriosTop], [wildSeatExtra]],
    cornfield: [[wildCuriosTop], [wildSeatExtra]],
    cliffTerraces: [[wildCuriosTop], [wildSeatExtra]],
    backyards: [[wildCuriosTop], [wildSeatExtra]],
    desert: [[wildCuriosTop], [wildSeatExtra]],
    forest: [[wildCuriosTop], [wildSeatExtra]],
    sea: [[wildCuriosTop], [wildSeatExtra]],
    winter: [[wildCuriosTop], [wildSeatExtra]],
    cemetery: [[wildCuriosTop], [wildSeatExtra]],
    canyon: [[wildCuriosTop], [wildSeatExtra]],
    cave: [[wildCuriosTop, sewerCuriosTop], [wildSeatExtra]],
    catacombs: [[wildCuriosTop, sewerCuriosTop], [wildSeatExtra]],
    hell: [[wildCuriosTop, sewerCuriosTop], [wildSeatExtra]],
    megastructure: [[workCuriosTop], [workSeatExtra]],
    mainframe: [[officeCuriosTop], [officeSeatExtra]],
    viaduct: [[streetCuriosTop], [streetSeatExtra]],
    airport: [[officeCuriosTop], [officeSeatExtra]],
    mall: [[officeCuriosTop], [officeSeatExtra]],
    works: [[workCuriosTop], [workSeatExtra]],
    gasworks: [[workCuriosTop, sewerCuriosTop], [workSeatExtra]],
    furnitureStore: [
        [storeCuriosTop, homeCuriosTop],
        [storeSeatExtra, homeSeatCuriosExtra],
    ],
    fair: [[fairCuriosTop], [fairSeatExtra]],
    ghostPark: [[fairCuriosTop], [fairSeatExtra]],
    nightFair: [[fairCuriosTop], [fairSeatExtra]],
    fairHall: [[fairCuriosTop], [fairSeatExtra]],
};
// The bedrooms stay as they are, whatever the world: only the zones of the dream grow wider.
for (const [zone, [tops, seats]] of Object.entries(widenings) as [ZoneId, [Things[], Things[]]][])
    leavings[zone] = widened(leavings[zone], tops, seats);

/** The odds a top of each kind holds anything, and the most it holds per square metre. */
const surfaceOdds: Record<SurfaceKind, { chance: number; density: number; most: number }> = {
    table: { chance: 0.6, density: 4, most: 6 },
    desk: { chance: 0.75, density: 5, most: 6 },
    counter: { chance: 0.45, density: 3, most: 5 },
    shelf: { chance: 0.35, density: 4, most: 4 },
    seat: { chance: 0.2, density: 2.5, most: 2 },
    bed: { chance: 0.35, density: 1.5, most: 3 },
};

/** The most things left on one chunk's tops, for the triangle budget. */
const mostPerChunk = 48;

const thingsFor = (leaving: Leavings, kind: SurfaceKind): Things => {
    if (kind === 'seat' || kind === 'bed') return leaving.seats;
    if (kind === 'desk') return leaving.desks ?? leaving.tops;
    if (kind === 'shelf') return leaving.shelves ?? leaving.tops;
    return leaving.tops;
};

/**
 * Up to a few things on `surface`, each clear of the others and of the top's edges, turned any way.
 * Returns how many went down.
 */
const leaveOn = (
    context: ChunkContext,
    random: SeededRandom,
    surface: Surface,
    things: Things,
    count: number,
): number => {
    const { center, half, yaw } = surface;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const placed: { at: Vec2; reach: number }[] = [];
    for (let attempt = 0; attempt < count * 4 && placed.length < count; attempt++) {
        const thing = random.weighted(things);
        const reach = smallThingReach[thing];
        // Things that are too big for this top are passed over, not hung over its edge.
        const room: Vec2 = [half[0] - reach * 0.8, half[1] - reach * 0.8];
        if (room[0] < 0 || room[1] < 0) continue;
        const local: Vec2 = [random.range(-room[0], room[0]), random.range(-room[1], room[1])];
        // The frame's turn: local x runs along (cos, -sin), local z along (sin, cos).
        const at: Vec2 = [center[0] + local[0] * c + local[1] * s, center[2] - local[0] * s + local[1] * c];
        if (placed.some((other) => distanceBetween(at, other.at) < (other.reach + reach) * 0.85)) continue;
        placed.push({ at, reach });
        addSmallThing(
            context,
            { position: at, turns: 0, elevation: center[1] + 0.002, pose: { yaw: random.range(-Math.PI, Math.PI) } },
            thing,
            random,
        );
        if (surface.kind === 'seat') context.strewSeat([at[0], center[1], at[1]]);
        const tones: Partial<Record<SmallThing, Tone>> = thingTones;
        const tone = tones[thing];
        if (tone) context.addLesserSight(at, reach, tone, { kind: 'thing', id: thing });
    }
    return placed.length;
};

/**
 * The few kinds of `things` a wing leaves about, the same in all its rooms, so a stretch of rooms is one of teapots
 * and gloves rather than of everything. The rarest are as likely as the plainest where the dream has frayed.
 */
const handful = (context: ChunkContext, things: Things, kinds: number, kind: SurfaceKind): Things => {
    const random = wingRandom(context.info, `leftBehind ${kind}`);
    const tones: Partial<Record<SmallThing, Tone>> = thingTones;
    const odds = evenedOdds<SmallThing>(things, wingStrangeness(context.info));
    for (const [thing, weight = 0] of typedEntries(odds))
        odds[thing] = weight * toneLean(context.info.record, tones[thing]);
    const chosen: Things = {};
    for (let index = 0; index < kinds && Object.keys(odds).length; index++) {
        const thing = random.weighted<SmallThing>(odds);
        chosen[thing] = things[thing];
        delete odds[thing];
    }
    return chosen;
};

/**
 * Leaves things on the tops of a finished room's furniture, as its zone would and as its wing is full
 * (`fullness.ts`). Draws from its own stream.
 */
export const leaveThingsBehind = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    const leaving = leavings[record.zone];
    if (coordinates.x === 0 && coordinates.z === 0) return;
    if (!leaving || !context.surfaces.length || context.standsAlone) return;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'leftBehind'));
    const { leftBehind, kinds } = fullnessTraitsOf(context.info);
    if (!leftBehind) return;
    // Every room its own mood: some tidied away, some left in a hurry.
    const mood = random.range(0.35, 1.5) * leftBehind;
    const things = (kind: SurfaceKind) => handful(context, thingsFor(leaving, kind), kinds, kind);
    let left = 0;
    // A room already near its triangle budget keeps fewer of them.
    const triangles = context.mesh.layoutTriangles;
    const allowed = triangles > 44_000 ? 0 : triangles > 36_000 ? 12 : mostPerChunk;
    for (const surface of random.shuffle([...context.surfaces])) {
        if (left >= allowed) break;
        const odds = surfaceOdds[surface.kind];
        if (!random.chance(Math.min(0.95, odds.chance * mood))) continue;
        if (surface.kind === 'seat' && context.isSeatTaken(surface.center)) continue;
        const area = 4 * surface.half[0] * surface.half[1];
        const most = Math.max(1, Math.min(odds.most, Math.round(area * odds.density * mood)));
        left += leaveOn(context, random, surface, things(surface.kind), random.integer(1, most));
    }
};
