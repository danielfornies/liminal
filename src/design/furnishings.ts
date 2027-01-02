import type { ChunkContext } from '../construction/ChunkContext';
import { addPlainChair } from '../construction/elements/surreal';
import { addArmchair, addLampTable, addUrn } from '../construction/props/grandProps';
import {
    addAquarium,
    addBeanBag,
    addCardTable,
    addChairStack,
    addClawBath,
    addCot,
    addDaybed,
    addDeckchair,
    addDesk,
    addEasel,
    addFireplace,
    addFourPoster,
    addHarp,
    addHatStand,
    addMusicStand,
    addPianoStool,
    addRadiator,
    addSafe,
    addScreen,
    addSewingMachine,
    addSideboard,
    addStepLadder,
    addTallboy,
    addTrolley,
    addVitrine,
} from '../construction/props/homeFurniture';
import {
    addBirdcage,
    addBookcase,
    addCoatStand,
    addDresser,
    addDressForm,
    addFloorLamp,
    addFootstool,
    addGramophone,
    addGrandfatherClock,
    addIronBed,
    addMannequin,
    addRockingChair,
    addSideTable,
    addSofa,
    addStandingMirror,
    addSuitcases,
    addTelephoneTable,
    addTelevision,
    addTrunk,
    addUprightPiano,
    addWardrobe,
    addWheelchair,
} from '../construction/props/homeProps';
import { addBoxStack, addFilingCabinet, addWaterCooler } from '../construction/props/officeProps';
import { addPram, addRockingHorse } from '../construction/props/sculptureProps';
import { addBench, addLounger, addPlant } from '../construction/props/spaProps';
import { type PropDecayKind, randomPropDecay } from '../construction/sculpt/propDecay';
import { typedKeys } from '../shared/objects';
import type { SeededRandom } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { Tone } from '../types/dreamer';
import type { PropPlacement, Rect, Vec2 } from '../types/geometry';
import type { Side } from '../types/world';
import { claimAgainstRoomWall, claimFreeSpot, type FreeSpotOptions, randomTurns, twinsIn } from './archetypes/recipes';
import { againstAWall, placeSeat, turnsToMiddle } from './seating';

/**
 * Furniture chosen piece by piece from a pool, so no two rooms of a kind are furnished alike: a wardrobe
 * in one hotel room and a television in the next, a sofa dumped on one street corner and a piano on another.
 */

/** A piece of furniture: its footprint (width along its x, depth along its z) and how to set it down. */
type Furnishing = { size: Vec2; draw: (context: ChunkContext, placement: PropPlacement) => void };

/** Draws a piece as the dream has got at it: `kind` of decay from low on it, or any kind when none is named. */
const dreaming =
    (draw: Furnishing['draw'], kind?: PropDecayKind): Furnishing['draw'] =>
    (context, placement) => {
        const decay = randomPropDecay(context.random);
        draw(context, {
            ...placement,
            decay: kind ? { ...decay, kind, from: Math.min(decay.from, 0.4), to: Math.max(decay.to, 0.7) } : decay,
        });
    };

const pieces = {
    sofa: {
        size: [2, 0.95],
        draw: (context, placement) =>
            addSofa(
                context,
                placement,
                context.random.pick(['fabric', 'velvet', 'damask', 'fabricDark', 'sofaGrey', 'sofaOat'] as const),
            ),
    },
    loveseat: {
        size: [1.4, 0.95],
        draw: (context, placement) =>
            addSofa(context, placement, context.random.pick(['fabric', 'velvet', 'damask', 'sofaOat'] as const), 1.4),
    },
    dresser: { size: [1.1, 0.58], draw: (context, placement) => addDresser(context, placement) },
    sideTable: { size: [0.6, 0.6], draw: (context, placement) => addSideTable(context, placement) },
    trunk: { size: [1, 0.6], draw: addTrunk },
    footstool: { size: [0.6, 0.6], draw: (context, placement) => addFootstool(context, placement) },
    armchair: {
        size: [0.9, 0.9],
        draw: (context, placement) =>
            addArmchair(
                context,
                placement,
                context.random.pick(['velvet', 'damask', 'fabric', 'fabricDark', 'sofaGrey', 'sofaOat'] as const),
            ),
    },
    floorLamp: {
        size: [0.5, 0.5],
        draw: (context, placement) => addFloorLamp(context, placement, context.random.chance(0.5)),
    },
    lampTable: {
        size: [0.7, 0.7],
        draw: (context, placement) => addLampTable(context, placement, context.random.chance(0.5)),
    },
    clock: { size: [0.6, 0.45], draw: (context, placement) => addGrandfatherClock(context, placement) },
    piano: { size: [1.6, 1.25], draw: (context, placement) => addUprightPiano(context, placement) },
    wardrobe: { size: [1.2, 0.65], draw: (context, placement) => addWardrobe(context, placement) },
    mirror: { size: [0.8, 0.55], draw: (context, placement) => addStandingMirror(context, placement) },
    television: {
        size: [0.75, 0.5],
        draw: (context, placement) => {
            addTelevision(context, placement, context.random.chance(0.3));
            context.addSight(placement.position, 0.4);
        },
    },
    telephone: { size: [0.5, 0.4], draw: addTelephoneTable },
    birdcage: { size: [0.75, 0.45], draw: addBirdcage },
    rockingChair: { size: [0.6, 0.85], draw: (context, placement) => addRockingChair(context, placement) },
    dressForm: { size: [0.6, 0.6], draw: (context, placement) => addDressForm(context, placement) },
    coatStand: { size: [0.6, 0.6], draw: addCoatStand },
    gramophone: { size: [0.5, 0.5], draw: addGramophone },
    ironBed: { size: [1, 2.1], draw: (context, placement) => addIronBed(context, placement) },
    bookcase: { size: [1.2, 0.35], draw: (context, placement) => addBookcase(context, placement, 1.2) },
    wheelchair: { size: [0.7, 0.9], draw: addWheelchair },
    mannequin: { size: [0.6, 0.6], draw: (context, placement) => addMannequin(context, placement) },
    suitcases: { size: [0.85, 0.55], draw: addSuitcases },
    rockingHorse: { size: [0.5, 1.2], draw: (context, placement) => addRockingHorse(context, placement) },
    pram: { size: [0.65, 1.15], draw: (context, placement) => addPram(context, placement) },
    chair: { size: [0.55, 0.55], draw: (context, placement) => addPlainChair(context, placement) },
    plant: {
        size: [0.7, 0.7],
        draw: (context, placement) => addPlant(context, placement, context.random.range(1.1, 1.7)),
    },
    urn: {
        size: [0.75, 0.75],
        draw: (context, placement) => addUrn(context, placement, context.random.range(1.3, 1.6)),
    },
    bench: { size: [1.8, 0.5], draw: (context, placement) => addBench(context, placement) },
    lounger: { size: [0.7, 2], draw: addLounger },
    filingCabinet: { size: [0.5, 0.65], draw: addFilingCabinet },
    waterCooler: { size: [0.4, 0.4], draw: addWaterCooler },
    boxes: { size: [0.6, 0.45], draw: addBoxStack },
    sideboard: { size: [1.5, 0.5], draw: (context, placement) => addSideboard(context, placement) },
    desk: { size: [1.3, 0.7], draw: (context, placement) => addDesk(context, placement) },
    pianoStool: { size: [0.45, 0.45], draw: addPianoStool },
    hatStand: { size: [0.45, 0.45], draw: addHatStand },
    aquarium: { size: [1.05, 0.42], draw: addAquarium },
    radiator: { size: [0.9, 0.18], draw: addRadiator },
    trolley: { size: [1, 0.5], draw: addTrolley },
    screen: { size: [1.6, 0.4], draw: addScreen },
    cot: { size: [0.8, 1.4], draw: addCot },
    daybed: { size: [1, 2.1], draw: addDaybed },
    fourPoster: { size: [1.7, 2.2], draw: addFourPoster },
    vitrine: { size: [1.1, 0.45], draw: addVitrine },
    tallboy: { size: [0.95, 0.5], draw: (context, placement) => addTallboy(context, placement) },
    cardTable: { size: [0.85, 0.85], draw: addCardTable },
    harp: {
        size: [0.75, 0.3],
        draw: (context, placement) =>
            context.withFrame(placement, () =>
                context.withFrame({ position: [-0.2, 0], turns: 0 }, () =>
                    addHarp(context, { position: [0, 0], turns: 0 }),
                ),
            ),
    },
    musicStand: { size: [0.6, 0.6], draw: addMusicStand },
    easel: { size: [0.95, 0.95], draw: addEasel },
    clawBath: { size: [0.8, 1.75], draw: addClawBath },
    chairStack: { size: [0.55, 0.5], draw: addChairStack },
    stepLadder: { size: [0.6, 0.9], draw: addStepLadder },
    sewingMachine: { size: [1.05, 0.55], draw: addSewingMachine },
    deckchair: { size: [0.6, 0.95], draw: addDeckchair },
    beanBag: { size: [1, 1], draw: addBeanBag },
    fireplace: { size: [1.75, 0.45], draw: addFireplace },
    safe: { size: [0.65, 0.65], draw: addSafe },
    // Things as the dream has got at them, forced rather than left to the strange wings alone.
    meltedClock: {
        size: [0.6, 0.45],
        draw: dreaming((context, placement) => addGrandfatherClock(context, placement), 'melted'),
    },
    twistedWardrobe: {
        size: [1.2, 0.65],
        draw: dreaming((context, placement) => addWardrobe(context, placement), 'twisted'),
    },
    hollowPiano: {
        size: [1.6, 1.25],
        draw: dreaming((context, placement) => addUprightPiano(context, placement), 'hollow'),
    },
    stretchedLamp: {
        size: [0.5, 0.5],
        draw: dreaming((context, placement) => addFloorLamp(context, placement, false), 'stretched'),
    },
    doubledArmchair: {
        size: [0.9, 0.9],
        draw: dreaming((context, placement) => addArmchair(context, placement, 'velvet'), 'doubled'),
    },
    slicedSofa: {
        size: [2, 0.95],
        draw: dreaming((context, placement) => addSofa(context, placement, 'fabricDark'), 'sliced'),
    },
    pixelatedBed: {
        size: [1, 2.1],
        draw: dreaming((context, placement) => addIronBed(context, placement), 'pixelated'),
    },
    grownBookcase: {
        size: [1.2, 0.35],
        draw: dreaming((context, placement) => addBookcase(context, placement, 1.2), 'growth'),
    },
    dreamAny: {
        size: [0.9, 0.9],
        draw: dreaming((context, placement) =>
            context.random.pick([addArmchair, addSideTable, addSideboard, addTrolley, addDesk, addVitrine, addTallboy])(
                context,
                placement as never,
            ),
        ),
    },
} satisfies Record<string, Furnishing>;

export type FurnishingId = keyof typeof pieces;

export const furnishingIds = typedKeys(pieces);

/**
 * What the pieces that may hold the eye stir (see `design/dreamer.ts`): a piano or a rocking horse a
 * childhood, a fire warmth, an empty pram or a mannequin dread, a stopped clock or an iron bed sorrow.
 */
export const furnishingTones = {
    clock: 'sombre',
    piano: 'nostalgic',
    mirror: 'sombre',
    birdcage: 'sombre',
    rockingChair: 'nostalgic',
    dressForm: 'dreadful',
    gramophone: 'nostalgic',
    ironBed: 'sombre',
    wheelchair: 'dreadful',
    mannequin: 'dreadful',
    suitcases: 'sombre',
    rockingHorse: 'nostalgic',
    pram: 'dreadful',
    cot: 'tender',
    fourPoster: 'wondrous',
    harp: 'wondrous',
    easel: 'wondrous',
    aquarium: 'wondrous',
    fireplace: 'tender',
    sewingMachine: 'nostalgic',
    trunk: 'nostalgic',
    vitrine: 'wondrous',
    meltedClock: 'wondrous',
    twistedWardrobe: 'dreadful',
    hollowPiano: 'sombre',
    stretchedLamp: 'wondrous',
    doubledArmchair: 'wondrous',
    slicedSofa: 'wondrous',
    pixelatedBed: 'wondrous',
    grownBookcase: 'wondrous',
} as const satisfies Partial<Record<FurnishingId, Tone>>;

/** Draws `id` at `placement`, and marks it as worth a look where it stirs anything. */
const drawPiece = (context: ChunkContext, id: FurnishingId, placement: PropPlacement): void => {
    pieces[id].draw(context, placement);
    const tones: Partial<Record<FurnishingId, Tone>> = furnishingTones;
    const tone = tones[id];
    if (tone)
        context.addLesserSight(placement.position, Math.max(...pieces[id].size) / 2, tone, { kind: 'furnishing', id });
};

/**
 * `count` of `id` side by side in a row, all alike and all turned one way, on free floor: one piece of furniture over and
 * over where it should stand once, kept `room` clear. Returns whether the row found room.
 */
export const furnishingRow = (
    context: ChunkContext,
    random: SeededRandom,
    id: FurnishingId,
    count: number,
    room: FreeSpotOptions = { clearance: 0.7 },
): boolean => {
    const [width, depth] = pieces[id].size;
    const gap = 0.25;
    const length = count * width + (count - 1) * gap;
    const turns = randomTurns(random);
    const half: Vec2 = turns % 2 ? [depth / 2, length / 2] : [length / 2, depth / 2];
    const center = claimFreeSpot(context, random, half, room);
    if (!center) return false;

    const alike = twinsIn(context);
    context.withFrame({ position: center, turns }, () => {
        for (let index = 0; index < count; index++)
            alike(() => drawPiece(context, id, { position: [(index - (count - 1) / 2) * (width + gap), 0], turns: 0 }));
    });
    return true;
};

/**
 * Where a piece belongs: a seat where it looks at something (see {@link placeSeat}), a cabinet, a bed or a
 * clock with its back to a wall, anything else free on the floor.
 */
type Role = 'seat' | 'wall' | 'free';

const roles: Record<FurnishingId, Role> = {
    sofa: 'seat',
    loveseat: 'seat',
    armchair: 'seat',
    rockingChair: 'seat',
    chair: 'seat',
    bench: 'seat',
    lounger: 'seat',
    clock: 'wall',
    piano: 'wall',
    wardrobe: 'wall',
    mirror: 'wall',
    television: 'wall',
    telephone: 'wall',
    bookcase: 'wall',
    ironBed: 'wall',
    filingCabinet: 'wall',
    waterCooler: 'wall',
    coatStand: 'wall',
    boxes: 'wall',
    dresser: 'wall',
    trunk: 'wall',
    sideTable: 'free',
    footstool: 'free',
    floorLamp: 'free',
    lampTable: 'free',
    birdcage: 'free',
    dressForm: 'free',
    gramophone: 'free',
    wheelchair: 'free',
    mannequin: 'free',
    suitcases: 'free',
    rockingHorse: 'free',
    pram: 'free',
    plant: 'free',
    urn: 'free',
    sideboard: 'wall',
    desk: 'wall',
    pianoStool: 'free',
    hatStand: 'free',
    aquarium: 'wall',
    radiator: 'wall',
    trolley: 'free',
    screen: 'wall',
    cot: 'wall',
    daybed: 'wall',
    fourPoster: 'wall',
    vitrine: 'wall',
    tallboy: 'wall',
    cardTable: 'free',
    harp: 'free',
    musicStand: 'free',
    easel: 'free',
    clawBath: 'wall',
    chairStack: 'wall',
    stepLadder: 'free',
    sewingMachine: 'wall',
    deckchair: 'seat',
    beanBag: 'seat',
    fireplace: 'wall',
    safe: 'wall',
    meltedClock: 'wall',
    twistedWardrobe: 'wall',
    hollowPiano: 'wall',
    stretchedLamp: 'free',
    doubledArmchair: 'seat',
    slicedSofa: 'seat',
    pixelatedBed: 'wall',
    grownBookcase: 'wall',
    dreamAny: 'free',
};

/** The odds of each piece turning up, by the kind of place. */
export const furnishingPools = {
    /** What a hotel room holds besides its bed. */
    guestRoom: {
        wardrobe: 3,
        armchair: 2,
        television: 2,
        telephone: 1.5,
        mirror: 1.5,
        suitcases: 1.5,
        coatStand: 1,
        floorLamp: 1.2,
        rockingChair: 0.6,
        bookcase: 0.6,
        dressForm: 0.4,
        birdcage: 0.3,
        pram: 0.2,
        chair: 0.8,
        lampTable: 0.6,
        plant: 0.4,
        gramophone: 0.2,
        dresser: 1.4,
        sideTable: 1,
        trunk: 0.7,
        footstool: 0.6,
        loveseat: 0.4,
        sofa: 0.2,
        ironBed: 0.1,
    },
    /** What stands about a lobby or a ballroom. */
    lobby: {
        clock: 2,
        piano: 1.4,
        plant: 2,
        floorLamp: 1.2,
        sofa: 1.2,
        birdcage: 0.8,
        gramophone: 0.8,
        coatStand: 0.8,
        suitcases: 1,
        mirror: 0.6,
        armchair: 1.2,
        lampTable: 0.6,
        urn: 0.6,
        bench: 0.5,
        chair: 0.4,
        loveseat: 0.8,
        sideTable: 1,
        trunk: 0.5,
        footstool: 0.5,
        dresser: 0.3,
        telephone: 0.5,
        television: 0.2,
        rockingChair: 0.2,
        bookcase: 0.4,
        dressForm: 0.2,
        mannequin: 0.2,
    },
    /** A palace's state rooms. */
    palace: {
        clock: 1.5,
        piano: 1,
        mirror: 1.5,
        urn: 2,
        armchair: 1.5,
        birdcage: 0.8,
        dressForm: 0.6,
        rockingHorse: 0.3,
        sofa: 0.6,
        chair: 0.8,
        lampTable: 0.5,
        floorLamp: 0.5,
        gramophone: 0.3,
        plant: 0.4,
        dresser: 0.6,
        sideTable: 1,
        trunk: 0.5,
        footstool: 0.8,
        loveseat: 0.6,
        bookcase: 0.6,
        telephone: 0.3,
        suitcases: 0.2,
        wardrobe: 0.4,
        coatStand: 0.3,
    },
    /** Corners of an office. */
    office: {
        filingCabinet: 3,
        waterCooler: 1.5,
        plant: 2,
        coatStand: 1.5,
        boxes: 2,
        bookcase: 1.2,
        television: 0.4,
        telephone: 0.6,
        mannequin: 0.2,
        wheelchair: 0.15,
        chair: 1,
        floorLamp: 0.3,
        suitcases: 0.3,
        sideTable: 0.4,
        trunk: 0.3,
        dresser: 0.2,
        footstool: 0.3,
        loveseat: 0.2,
        clock: 0.3,
        mirror: 0.2,
        armchair: 0.3,
        gramophone: 0.1,
        birdcage: 0.1,
    },
    /** The baths and their service rooms. */
    baths: {
        plant: 3,
        bench: 2,
        lounger: 1.5,
        wheelchair: 0.6,
        ironBed: 0.5,
        coatStand: 0.8,
        mirror: 0.8,
        chair: 1,
        waterCooler: 0.4,
        suitcases: 0.3,
        sideTable: 0.8,
        footstool: 0.6,
        trunk: 0.5,
        dresser: 0.2,
        floorLamp: 0.2,
        dressForm: 0.1,
        telephone: 0.2,
    },
    /** Somewhere to lie or sit by the water. */
    poolside: {
        lounger: 3,
        bench: 1.5,
        chair: 1,
        plant: 0.5,
        suitcases: 0.15,
        sideTable: 1,
        footstool: 0.3,
        trunk: 0.2,
        floorLamp: 0.1,
    },
    /** Furniture put out on the street, or left behind in a field or the desert. */
    dumped: {
        sofa: 3,
        armchair: 2.4,
        wardrobe: 1.4,
        television: 1.6,
        ironBed: 1,
        piano: 0.8,
        rockingChair: 1,
        mirror: 0.8,
        pram: 0.6,
        suitcases: 1,
        chair: 1.4,
        clock: 0.4,
        lampTable: 0.6,
        boxes: 0.8,
        floorLamp: 0.5,
        bookcase: 0.4,
        wheelchair: 0.3,
        mannequin: 0.3,
        coatStand: 0.3,
        birdcage: 0.2,
        rockingHorse: 0.15,
        loveseat: 1.4,
        dresser: 1,
        sideTable: 0.8,
        trunk: 0.7,
        footstool: 0.8,
        telephone: 0.3,
        dressForm: 0.2,
        gramophone: 0.3,
        lounger: 0.3,
        bench: 0.3,
    },
    /** What people set down while they waited for something to leave, and went without. */
    waiting: {
        suitcases: 4,
        trolley: 1.6,
        bench: 1.6,
        chair: 1.4,
        trunk: 1,
        wheelchair: 0.9,
        boxes: 0.6,
        pram: 0.5,
        coatStand: 0.3,
    },
    /** A study, a library or a morning room: somewhere to write and to keep things. */
    study: {
        desk: 3,
        bookcase: 3,
        vitrine: 1,
        armchair: 1.5,
        chair: 1,
        sideboard: 1,
        floorLamp: 1,
        lampTable: 0.8,
        clock: 1,
        safe: 0.5,
        fireplace: 0.6,
        trunk: 0.6,
        easel: 0.3,
        musicStand: 0.2,
        harp: 0.1,
        cardTable: 0.8,
        trolley: 0.5,
        screen: 0.5,
        tallboy: 0.5,
        sewingMachine: 0.1,
        plant: 0.6,
        hatStand: 0.5,
        aquarium: 0.3,
        radiator: 0.7,
        meltedClock: 0.2,
        grownBookcase: 0.2,
    },
    /** A drawing room: for sitting, for talking, for music. */
    parlour: {
        sofa: 2,
        armchair: 2,
        rockingChair: 0.8,
        piano: 1,
        pianoStool: 0.8,
        harp: 0.5,
        fireplace: 1,
        vitrine: 1,
        sideboard: 1,
        cardTable: 1,
        trolley: 1,
        screen: 0.8,
        floorLamp: 1,
        lampTable: 1,
        mirror: 1,
        clock: 1,
        plant: 1,
        birdcage: 0.6,
        aquarium: 0.4,
        footstool: 0.8,
        gramophone: 0.5,
        radiator: 0.6,
        musicStand: 0.4,
        easel: 0.3,
        hatStand: 0.4,
        tallboy: 0.4,
        slicedSofa: 0.2,
        doubledArmchair: 0.2,
        hollowPiano: 0.1,
    },
    /** Where things are made and mended: the service halls, the machine floors. */
    workshop: {
        boxes: 3,
        filingCabinet: 1.5,
        chairStack: 1.5,
        stepLadder: 1.5,
        radiator: 1.5,
        safe: 0.8,
        trolley: 1,
        sewingMachine: 0.8,
        desk: 1,
        chair: 1,
        waterCooler: 0.8,
        wheelchair: 0.5,
        trunk: 0.5,
        coatStand: 0.6,
        hatStand: 0.4,
        plant: 0.4,
        mannequin: 0.4,
        clock: 0.3,
        screen: 0.3,
        aquarium: 0.1,
        stretchedLamp: 0.2,
    },
    /** A bedroom of the dream: not the one you wake in. */
    bedchamber: {
        fourPoster: 1.5,
        daybed: 1.2,
        cot: 0.8,
        ironBed: 1,
        wardrobe: 2,
        tallboy: 1.5,
        dresser: 1.5,
        mirror: 1.2,
        screen: 1,
        trunk: 1,
        rockingChair: 0.8,
        armchair: 0.8,
        radiator: 1,
        clawBath: 0.5,
        footstool: 0.8,
        floorLamp: 0.6,
        lampTable: 0.8,
        sideTable: 1,
        dressForm: 0.5,
        suitcases: 0.5,
        hatStand: 0.5,
        pixelatedBed: 0.3,
        twistedWardrobe: 0.3,
        slicedSofa: 0.1,
    },
    /** A showroom's staged corners. */
    showroom: {
        sofa: 2,
        armchair: 2,
        loveseat: 1.5,
        sideboard: 1.5,
        desk: 1,
        tallboy: 1,
        vitrine: 1,
        bookcase: 1.5,
        daybed: 1,
        beanBag: 1,
        deckchair: 0.6,
        floorLamp: 1.5,
        lampTable: 1,
        plant: 1.5,
        cot: 0.5,
        screen: 0.8,
        trolley: 0.6,
        cardTable: 0.6,
        footstool: 1,
        mirror: 0.8,
        wardrobe: 1,
        dresser: 1,
        fourPoster: 0.3,
        aquarium: 0.4,
        dreamAny: 0.3,
        doubledArmchair: 0.3,
        meltedClock: 0.2,
    },
    /** What the dream sets down where nothing belongs. */
    dreamlike: {
        meltedClock: 2,
        twistedWardrobe: 1.5,
        hollowPiano: 1,
        stretchedLamp: 1.5,
        doubledArmchair: 1.5,
        slicedSofa: 1,
        pixelatedBed: 1,
        grownBookcase: 1,
        dreamAny: 3,
        aquarium: 0.6,
        chairStack: 0.5,
        harp: 0.4,
        birdcage: 0.4,
    },
    /** Pots and urns of green. */
    greenery: { plant: 5, urn: 1, birdcage: 0.3, trolley: 0.2 },
    /** Where coats and hats are left. */
    cloakroom: { coatStand: 3, hatStand: 3, bench: 1, trunk: 0.5, suitcases: 0.5, mirror: 0.5, screen: 0.4 },
    /** What is stacked away until needed. */
    stacked: { chairStack: 4, boxes: 2, stepLadder: 1, trolley: 0.5, screen: 0.3 },
    /** Concrete halls, parking decks and arcades: what is left of use. */
    hallway: {
        chairStack: 2,
        boxes: 2,
        radiator: 1,
        bench: 1.5,
        trolley: 1,
        plant: 1,
        waterCooler: 1,
        stepLadder: 0.8,
        coatStand: 0.6,
        hatStand: 0.4,
        filingCabinet: 0.8,
        safe: 0.2,
        deckchair: 0.4,
        beanBag: 0.4,
        screen: 0.3,
        clock: 0.5,
        wheelchair: 0.3,
        dreamAny: 0.2,
    },
} satisfies Record<string, Partial<Record<FurnishingId, number>>>;

export type FurnishingPool = keyof typeof furnishingPools;

/** The wider run of pieces folded into the older pools, each added only where it is not already weighed. */
const alsoTurningUp: Partial<Record<FurnishingPool, Partial<Record<FurnishingId, number>>>> = {
    guestRoom: {
        sideboard: 0.5,
        tallboy: 0.8,
        daybed: 0.4,
        screen: 0.5,
        radiator: 0.8,
        cot: 0.2,
        desk: 0.6,
        hatStand: 0.4,
        trolley: 0.4,
        clawBath: 0.1,
        aquarium: 0.1,
        fourPoster: 0.1,
        meltedClock: 0.05,
        dreamAny: 0.05,
    },
    lobby: {
        sideboard: 0.6,
        vitrine: 0.6,
        hatStand: 0.6,
        trolley: 0.6,
        radiator: 0.8,
        desk: 0.5,
        chairStack: 0.3,
        pianoStool: 0.2,
        cardTable: 0.4,
        harp: 0.15,
        fireplace: 0.3,
        aquarium: 0.3,
        screen: 0.3,
        safe: 0.1,
        meltedClock: 0.1,
        dreamAny: 0.1,
    },
    palace: {
        sideboard: 1,
        vitrine: 1,
        fireplace: 0.8,
        harp: 0.5,
        pianoStool: 0.4,
        cardTable: 0.8,
        screen: 0.8,
        tallboy: 0.5,
        fourPoster: 0.3,
        desk: 0.8,
        trolley: 0.4,
        easel: 0.3,
        musicStand: 0.4,
        hatStand: 0.2,
        safe: 0.1,
        aquarium: 0.2,
        meltedClock: 0.2,
        hollowPiano: 0.1,
        doubledArmchair: 0.2,
        dreamAny: 0.15,
    },
    office: {
        desk: 2,
        chairStack: 1.2,
        radiator: 1,
        stepLadder: 0.8,
        hatStand: 0.8,
        safe: 0.4,
        trolley: 0.6,
        sideboard: 0.4,
        vitrine: 0.2,
        aquarium: 0.3,
        screen: 0.5,
        sewingMachine: 0.1,
        tallboy: 0.3,
        cardTable: 0.2,
        meltedClock: 0.1,
        stretchedLamp: 0.1,
        dreamAny: 0.1,
    },
    baths: {
        clawBath: 0.6,
        screen: 0.8,
        radiator: 0.6,
        trolley: 0.6,
        hatStand: 0.4,
        deckchair: 0.5,
        tallboy: 0.2,
        aquarium: 0.2,
        stepLadder: 0.2,
        chairStack: 0.4,
        beanBag: 0.2,
        dreamAny: 0.05,
    },
    poolside: {
        deckchair: 1.5,
        beanBag: 0.4,
        trolley: 0.5,
        screen: 0.3,
        hatStand: 0.2,
        chairStack: 0.3,
        stepLadder: 0.2,
        aquarium: 0.05,
    },
    dumped: {
        sideboard: 0.8,
        desk: 0.8,
        tallboy: 0.7,
        cot: 0.5,
        daybed: 0.5,
        vitrine: 0.4,
        fourPoster: 0.2,
        cardTable: 0.5,
        trolley: 0.5,
        screen: 0.4,
        deckchair: 0.6,
        beanBag: 0.5,
        chairStack: 0.6,
        stepLadder: 0.5,
        radiator: 0.5,
        aquarium: 0.3,
        sewingMachine: 0.3,
        harp: 0.15,
        easel: 0.2,
        safe: 0.2,
        clawBath: 0.3,
        fireplace: 0.1,
        hatStand: 0.3,
        pianoStool: 0.3,
        musicStand: 0.1,
        meltedClock: 0.2,
        twistedWardrobe: 0.2,
        hollowPiano: 0.15,
        stretchedLamp: 0.2,
        doubledArmchair: 0.2,
        slicedSofa: 0.15,
        pixelatedBed: 0.15,
        dreamAny: 0.3,
    },
};
for (const [pool, extras] of Object.entries(alsoTurningUp) as [FurnishingPool, Partial<Record<FurnishingId, number>>][])
    furnishingPools[pool] = { ...extras, ...furnishingPools[pool] } as never;

/** A piece of furniture from `pool`, by its odds. */
export const furnishingFrom = (random: SeededRandom, pool: FurnishingPool): FurnishingId =>
    random.weighted<FurnishingId>(furnishingPools[pool]);

/** A piece of `size` anywhere on free floor, turned roughly towards the middle of the room. */
const onFreeFloor = (
    context: ChunkContext,
    random: SeededRandom,
    size: Vec2,
    clearance: number,
): PropPlacement | undefined => {
    const radius = Math.hypot(...size) / 2;
    const position = claimFreeSpot(context, random, [radius, radius], { clearance });
    if (!position) return undefined;

    return { position, turns: turnsToMiddle(context, position), pose: { yaw: random.range(-0.35, 0.35) } };
};

/** Where a piece of `role` goes: a seat facing something, a cabinet against a wall, or, failing those, anywhere. */
const placeFor = (
    context: ChunkContext,
    random: SeededRandom,
    role: Role,
    size: Vec2,
    clearance: number,
): PropPlacement | undefined => {
    const placed =
        role === 'seat'
            ? placeSeat(context, random, size, clearance)
            : role === 'wall'
              ? againstAWall(context, random, size)
              : undefined;
    return placed ?? onFreeFloor(context, random, size, clearance);
};

/**
 * `placement` of a piece `size` across set down by hand rather than to the grid: turned a little, less the
 * wider it is, and drawn forward off whatever stands behind it by as much as the turn swings its back
 * corners, so it never turns into a wall. Pieces against a wall only sometimes stand off true.
 */
const settled = (random: SeededRandom, placement: PropPlacement, role: Role, size: Vec2): PropPlacement => {
    if (role === 'free' || (role === 'wall' && random.chance(0.5))) return placement;

    const most = role === 'seat' ? Math.min(0.15, 0.2 / size[0]) : Math.min(0.08, 0.06 / size[0]);
    const turn = random.range(-most, most);
    const angle = (placement.turns * Math.PI) / 2 + (placement.pose?.yaw ?? 0) + turn;
    const forward = (Math.abs(Math.sin(turn)) * size[0]) / 2 + random.range(0, role === 'seat' ? 0.12 : 0.03);
    return {
        ...placement,
        position: [
            placement.position[0] + Math.sin(angle) * forward,
            placement.position[1] + Math.cos(angle) * forward,
        ],
        pose: { ...placement.pose, yaw: (placement.pose?.yaw ?? 0) + turn },
    };
};

/** A lamp table or a standing lamp at one end of a sofa or beside an armchair, if there is room. */
const besideSeat = (context: ChunkContext, random: SeededRandom, seat: PropPlacement, size: Vec2): void => {
    const angle = (seat.turns * Math.PI) / 2 + (seat.pose?.yaw ?? 0);
    const reach = (size[0] / 2 + 0.35) * (random.chance(0.5) ? 1 : -1);
    const position: Vec2 = [seat.position[0] + Math.cos(angle) * reach, seat.position[1] - Math.sin(angle) * reach];
    const cover = rectAround(position, 0.3);
    if (!context.isClear(cover) || !context.placement.claim(cover)) return;

    const piece = random.chance(0.6) ? pieces.lampTable : pieces.floorLamp;
    piece.draw(context, { position, turns: seat.turns, pose: { yaw: random.range(-0.4, 0.4) } });
};

/**
 * One piece from `pool` where it belongs: a cabinet or a bed against a wall, a seat looking at the water, a
 * statue, a television or into the room from a wall, anything else on free floor. Where `count` asks for more, it is
 * a row of that one piece, one longer than `count`, never a mixture. Indoors an easy chair may get a lamp beside it.
 * Listing a little when `neglected`. With `only`, it is that piece or nothing. Returns whether anything went in.
 */
export const furnishFreely = (
    context: ChunkContext,
    random: SeededRandom,
    pool: FurnishingPool,
    count: number,
    { neglected = false, clearance = 0.6, only }: { neglected?: boolean; clearance?: number; only?: FurnishingId } = {},
): boolean => {
    for (let attempt = 0; attempt < count + 1; attempt++) {
        const id = only ?? furnishingFrom(random, pool);
        if (count > 1 && furnishingRow(context, random, id, count + 1, { clearance })) return true;

        const piece = pieces[id];
        const found = placeFor(context, random, roles[id], piece.size, clearance);
        if (!found) continue;

        const placement = settled(random, found, roles[id], piece.size);
        const pose =
            neglected && random.chance(0.3)
                ? { yaw: (placement.pose?.yaw ?? 0) + random.range(-0.25, 0.25), roll: random.range(-0.06, 0.06) }
                : placement.pose;
        drawPiece(context, id, { ...placement, pose });
        if ((id === 'armchair' || id === 'sofa' || id === 'rockingChair') && !context.isOutdoor && random.chance(0.45))
            besideSeat(context, random, placement, piece.size);
        return true;
    }
    return false;
};

/**
 * One piece from `pool` no wider or deeper than `room` metres, set down at `position` and turned to face the
 * middle of the room. Returns whether one fitted.
 */
export const furnishSpot = (
    context: ChunkContext,
    random: SeededRandom,
    pool: FurnishingPool,
    position: Vec2,
    room: number,
): boolean => {
    for (let attempt = 0; attempt < 6; attempt++) {
        const id = furnishingFrom(random, pool);
        if (Math.hypot(...pieces[id].size) > room) continue;

        drawPiece(context, id, {
            position,
            turns: turnsToMiddle(context, position),
            pose: { yaw: random.range(-0.3, 0.3) },
        });
        return true;
    }
    return false;
};

/**
 * One piece from `pool` against the wall of `room` on `side`, shifted `offset` along it, if the floor is
 * free there. Returns whether it went in.
 */
export const furnishAgainstWall = (
    context: ChunkContext,
    random: SeededRandom,
    room: Rect,
    side: Side,
    pool: FurnishingPool,
    offset = 0,
): boolean => {
    const id = furnishingFrom(random, pool);
    const piece = pieces[id];
    const placement = claimAgainstRoomWall(context, room, side, piece.size, piece.size[1] / 2, offset);
    if (!placement) return false;
    drawPiece(context, id, settled(random, placement, roles[id] === 'free' ? 'free' : 'wall', piece.size));
    return true;
};
