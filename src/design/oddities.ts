import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addFloorBreach, addWallBreach, type BreachSense } from '../construction/elements/breach';
import { addFalseDoor } from '../construction/elements/doors';
import { addBulb } from '../construction/elements/lighting';
import { addPool } from '../construction/elements/pool';
import { addFlight, addSpiralStair } from '../construction/elements/stairs';
import {
    addCurtain,
    addDoorToNowhere,
    addPaintedSky,
    addPlainChair,
    addSkyWindow,
    addTinyDoor,
    type DoorwayFill,
} from '../construction/elements/surreal';
import { addSeatRow } from '../construction/props/airportProps';
import {
    type AnimalPose,
    type AnimalSpecies,
    addAnimal,
    animalExtent,
    animalPoses,
    animalSeat,
    animalVisionOf,
    drawAnimal,
    pickAnimal,
    waterAnimals,
} from '../construction/props/animals';
import { addStrayCar, addStretchedCar, stretchedCarLength } from '../construction/props/car';
import { addArcadeCabinet, addVendingMachine } from '../construction/props/cityProps';
import { addFigure } from '../construction/props/figures';
import {
    addArmchair,
    addBed,
    addChandelier,
    addLampTable,
    addLuggageCart,
    addUrn,
} from '../construction/props/grandProps';
import {
    addBirdcage,
    addBookcase,
    addCoatStand,
    addDiningTable,
    addDressForm,
    addFloorLamp,
    addGramophone,
    addGrandfatherClock,
    addIronBed,
    addMannequin,
    addRockingChair,
    addSofa,
    addStandingMirror,
    addSuitcases,
    addTelephoneTable,
    addTelevision,
    addUprightPiano,
    addWardrobe,
    addWheelchair,
} from '../construction/props/homeProps';
import {
    addConferenceTable,
    addCrtMonitor,
    addDesk,
    addFilingCabinet,
    addOfficeChair,
    addWaterCooler,
} from '../construction/props/officeProps';
import { addSwingSet } from '../construction/props/outdoorProps';
import { addBucket, addSaunaStove } from '../construction/props/saunaProps';
import {
    addBallInWall,
    addDollhouse,
    addEasel,
    addEmptyPlinth,
    addHandFromWall,
    addHeadInWall,
    addPram,
    addRockingHorse,
    addTricycle,
    type HandGesture,
    type PlinthRemains,
} from '../construction/props/sculptureProps';
import { addBench, addLounger, addPlant } from '../construction/props/spaProps';
import { wallHeadOf } from '../construction/softening';
import type { MaterialKey } from '../materials/materialCatalog';
import type { PaintingSubject } from '../materials/textures/paintingTexture';
import { polar, polarOffset } from '../shared/geometry';
import { lerp } from '../shared/math';
import { typedEntries, typedKeys } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import { expandRect, rectArea, rectAround, rectContains, rectOf, rectsOverlap } from '../shared/rect';
import type { Motif, Tone } from '../types/dreamer';
import type { PropPlacement, PropPose, QuarterTurns, Rect, Vec2 } from '../types/geometry';
import { type FloorRegion, type Side, sides, type ZoneId } from '../types/world';
import { regionContains } from '../world/WorldPhysics';
import type { ArchetypeId } from './archetypes';
import {
    claimFreeSpot,
    type FreeSpotOptions,
    isCeilingClear,
    randomTurns,
    solidSides,
    turnsToward,
} from './archetypes/recipes';
import {
    addArtwork,
    addTableau,
    artHeadroom,
    hangPaintings,
    linePlinths,
    paintingSubjects,
    pickPiece,
    pieceOf,
    placePiece,
} from './artworks';
import { type Character, characterOf, fitOf, keepsToPlace, stanceOdds, strayOdds } from './belongings';
import { indoorStyle } from './doors';
import { dreamerConfig } from './dreamer';
import { fullnessTraitsOf } from './fullness';
import { isEstateRoom } from './hillEstate';
import { homeStreetsAt } from './journey';
import { toneLean } from './moodBends';
import { moodConfig } from './moods';
import { stairLookFor } from './stairLooks';
import { statueLookOf } from './statueLooks';
import { chunkStrangeness } from './strangeness';
import { worldConfig } from './worldConfig';

/**
 * How often the world stops making sense. A slow noise over the world sets how strange each wing is, so
 * whole stretches stay plausible and others fray: there, most rooms hold something that should not be there.
 */
const oddityConfig = {
    /** Odds that a room holds an oddity, where reality holds and where it frays most. */
    chance: [0.03, 0.6] as Vec2,
    /** How often one comes under the sky, against indoors: it is seen from far off there, and from many rooms at once. */
    underSky: 0.4,
    /** How firm a hold a mood needs on a place that is kept empty (`moodHold.ts`) to let something strange into it. */
    fillsFrom: 0.45,
    /** Odds of a second oddity in a room that has one. */
    another: 0.3,
    /** Rooms of the tiled dream are strange more often still. */
    dreamBonus: 0.25,
    /** The last room of a dead end holds this many where they fit, so whoever walks that far finds something, but over the clouds. */
    deadEnd: 2,
    /** How many times the last room of a dead end goes through every oddity there is before it gives up. */
    deadEndRounds: 6,
    /** How many times it does while it still has none at all. */
    emptyRounds: 16,
} as const;

/** Where things belong. An object is strange anywhere but its home; the only house is the bedroom. */
type Home = 'bath' | 'office' | 'grand' | 'street' | 'land' | 'dream' | 'house';

const homes: Record<ZoneId, Home> = {
    spa: 'bath',
    service: 'bath',
    nightPools: 'bath',
    sauna: 'bath',
    office: 'office',
    parking: 'office',
    hotel: 'grand',
    palace: 'grand',
    cathedral: 'grand',
    celestial: 'grand',
    meadow: 'land',
    skyway: 'grand',
    fallenSky: 'grand',
    brutalist: 'grand',
    arcade: 'street',
    club: 'street',
    school: 'office',
    gallery: 'grand',
    street: 'street',
    alley: 'street',
    oldTown: 'street',
    flats: 'house',
    houses: 'house',
    megablock: 'street',
    sewer: 'street',
    metro: 'street',
    amberHalls: 'grand',
    field: 'land',
    downs: 'land',
    cornfield: 'land',
    cliffTerraces: 'land',
    backyards: 'land',
    courtyard: 'land',
    desert: 'land',
    forest: 'land',
    sea: 'land',
    winter: 'land',
    swamp: 'land',
    works: 'grand',
    gasworks: 'land',
    cemetery: 'land',
    canyon: 'land',
    cave: 'land',
    catacombs: 'land',
    hell: 'land',
    megastructure: 'grand',
    mainframe: 'office',
    viaduct: 'street',
    airport: 'office',
    mall: 'house',
    // Everything in a furniture store belongs in a house; it is strange only that no one lives there.
    furnitureStore: 'house',
    fair: 'street',
    ghostPark: 'land',
    nightFair: 'street',
    fairHall: 'street',
    japaneseGarden: 'land',
    winterGarden: 'grand',
    poolrooms: 'dream',
    bedroom: 'house',
    realBedroom: 'house',
    house: 'house',
};

/** Rooms whose solid walls stay bare, so a window or a door can appear in them without meeting a mural. */
const bareWalledZones: readonly ZoneId[] = ['office', 'parking', 'nightPools', 'sauna', 'poolrooms'];

/** Rooms walled in living rock, curving into the floor and the roof, with no flat wall for anything to go through. */
const rockWalledZones: readonly ZoneId[] = ['cave', 'hell'];

/** Rooms whose ceiling is a plain plane at their ceiling height, so things can hang from it. */
const flatCeilingZones: readonly ZoneId[] = [
    'spa',
    'service',
    'sauna',
    'office',
    'parking',
    'hotel',
    'flats',
    'houses',
    'palace',
    'brutalist',
    'arcade',
    'poolrooms',
    'megastructure',
    'mainframe',
    'furnitureStore',
    'fairHall',
    'amberHalls',
];

/** Something that can turn up where it does not belong: its home, footprint (x by z) and height. */
type Stray = {
    home: Home;
    size: Vec2;
    height: number;
    /** Whether it is a car, which never strays onto the estate on the hill: its streets have none. */
    isCar?: true;
    /** Whether it turns up only in worlds where things keep to their places (`belongings.ts`). */
    isLate?: true;
    draw: (context: ChunkContext, placement: PropPlacement) => void;
};

const strays = {
    grandBed: {
        home: 'grand',
        size: [1.7, 2.25],
        height: 1.35,
        draw: (context, placement) => addBed(context, placement),
    },
    armchair: {
        home: 'grand',
        size: [0.85, 0.85],
        height: 1,
        draw: (context, placement) => addArmchair(context, placement),
    },
    lampTable: {
        home: 'grand',
        size: [0.7, 0.7],
        height: 1.25,
        draw: (context, placement) => addLampTable(context, placement),
    },
    urn: { home: 'grand', size: [0.7, 0.7], height: 1.6, draw: (context, placement) => addUrn(context, placement) },
    luggageCart: { home: 'grand', size: [1.1, 0.7], height: 1.9, draw: addLuggageCart },
    workDesk: {
        home: 'office',
        size: [1.5, 1.5],
        height: 1.2,
        draw: (context, placement) =>
            context.withFrame(placement, () => {
                addDesk(context, { position: [0, -0.35], turns: 0 });
                addCrtMonitor(context, { position: [0, -0.35], turns: 0 }, true);
                addOfficeChair(context, { position: [0.1, 0.4], turns: 2, pose: { yaw: 0.4 } });
            }),
    },
    officeChair: { home: 'office', size: [0.65, 0.65], height: 1.05, draw: addOfficeChair },
    filingCabinet: { home: 'office', size: [0.5, 0.7], height: 1.35, draw: addFilingCabinet },
    waterCooler: { home: 'office', size: [0.45, 0.45], height: 1.35, draw: addWaterCooler },
    lounger: { home: 'bath', size: [0.7, 2.1], height: 1, draw: addLounger },
    plant: { home: 'bath', size: [0.8, 0.8], height: 1.6, draw: (context, placement) => addPlant(context, placement) },
    bench: { home: 'bath', size: [1.8, 0.5], height: 0.5, draw: (context, placement) => addBench(context, placement) },
    saunaStove: { home: 'bath', size: [1.3, 1.3], height: 1.1, draw: addSaunaStove },
    vendingMachine: {
        home: 'street',
        size: [0.95, 0.85],
        height: 1.9,
        draw: (context, placement) => addVendingMachine(context, placement),
    },
    arcadeCabinet: {
        home: 'street',
        size: [0.8, 1],
        height: 1.9,
        draw: (context, placement) =>
            addArcadeCabinet(context, placement, 'neonPink', { isOn: true, castsLight: true }),
    },
    car: {
        home: 'street',
        size: [1.9, 4.6],
        height: 1.5,
        isCar: true,
        draw: (context, placement) => addStrayCar(context, placement, context.random),
    },
    stretchedCar: {
        home: 'street',
        size: [1.9, stretchedCarLength],
        height: 1.5,
        isCar: true,
        draw: (context, placement) => addStretchedCar(context, placement, context.random),
    },
    swingSet: { home: 'land', size: [3.5, 1.8], height: 2.4, draw: addSwingSet },
    plainChair: {
        home: 'dream',
        size: [0.55, 0.55],
        height: 0.95,
        draw: (context, placement) => addPlainChair(context, placement),
    },
    sofa: {
        home: 'house',
        size: [2, 0.95],
        height: 0.95,
        draw: (context, placement) =>
            addSofa(context, placement, context.random.pick(['fabric', 'velvet', 'damask'] as const)),
    },
    floorLamp: {
        home: 'house',
        size: [0.5, 0.5],
        height: 1.75,
        draw: (context, placement) => addFloorLamp(context, placement, context.random.chance(0.7)),
    },
    grandfatherClock: {
        home: 'house',
        size: [0.6, 0.45],
        height: 2.35,
        draw: (context, placement) => addGrandfatherClock(context, placement),
    },
    piano: {
        home: 'house',
        size: [1.6, 1.25],
        height: 1.3,
        draw: (context, placement) => addUprightPiano(context, placement),
    },
    wardrobe: {
        home: 'house',
        size: [1.2, 0.65],
        height: 2.1,
        draw: (context, placement) => addWardrobe(context, placement),
    },
    standingMirror: {
        home: 'house',
        size: [0.8, 0.55],
        height: 1.75,
        draw: (context, placement) => addStandingMirror(context, placement),
    },
    television: {
        home: 'house',
        size: [0.75, 0.5],
        height: 1.25,
        draw: (context, placement) => addTelevision(context, placement, context.random.chance(0.5)),
    },
    telephoneTable: { home: 'house', size: [0.5, 0.4], height: 0.8, draw: addTelephoneTable },
    birdcage: { home: 'house', size: [0.75, 0.45], height: 1.9, draw: addBirdcage },
    rockingChair: {
        home: 'house',
        size: [0.6, 0.8],
        height: 1.2,
        draw: (context, placement) => addRockingChair(context, placement),
    },
    dressForm: {
        home: 'house',
        size: [0.6, 0.6],
        height: 1.6,
        draw: (context, placement) => addDressForm(context, placement),
    },
    coatStand: { home: 'house', size: [0.6, 0.6], height: 1.9, draw: addCoatStand },
    gramophone: { home: 'house', size: [0.5, 0.5], height: 1.3, draw: addGramophone },
    ironBed: {
        home: 'house',
        size: [1, 2.1],
        height: 1.05,
        draw: (context, placement) => addIronBed(context, placement),
    },
    bookcase: {
        home: 'house',
        size: [1.2, 0.35],
        height: 2.1,
        draw: (context, placement) => addBookcase(context, placement),
    },
    wheelchair: { home: 'house', size: [0.7, 0.9], height: 1, draw: addWheelchair },
    mannequin: {
        home: 'house',
        size: [0.6, 0.6],
        height: 1.8,
        draw: (context, placement) => addMannequin(context, placement),
    },
    suitcases: { home: 'house', size: [0.85, 0.55], height: 0.7, draw: addSuitcases },
    rockingHorse: {
        home: 'house',
        size: [0.5, 1.2],
        height: 1,
        draw: (context, placement) => addRockingHorse(context, placement),
    },
    pram: {
        home: 'house',
        size: [0.65, 1.15],
        height: 1.05,
        draw: (context, placement) => addPram(context, placement),
    },
    tricycle: {
        home: 'house',
        size: [0.6, 0.65],
        height: 0.65,
        draw: (context, placement) => addTricycle(context, placement),
    },
    dollhouse: {
        home: 'house',
        size: [1.15, 0.85],
        height: 1.6,
        draw: (context, placement) => addDollhouse(context, placement),
    },
    gateSeats: {
        home: 'office',
        size: [1.45, 1.5],
        height: 0.95,
        isLate: true,
        draw: (context, placement) =>
            addSeatRow(context, placement, { count: 2, cloth: 'gateSeat', random: context.random }),
    },
} satisfies Record<string, Stray>;

/** Everything that can turn up where it does not belong, by name. */
export type StrayId = keyof typeof strays;

/** What could turn up anywhere, in worlds planned before things kept to their places. */
const anywhere: readonly Stray[] = Object.values<Stray>(strays).filter((stray) => !stray.isLate);

/** Everyday things to blow up to a giant's size or shrink to a doll's. */
const resizable: Stray[] = [
    ...anywhere.filter((stray) => stray.size[0] < 1.25 && stray.size[1] < 1.25),
    { home: 'bath', size: [0.4, 0.4], height: 0.4, draw: addBucket },
];

const isIndoor = (context: ChunkContext) => !context.isOutdoor;
const homeOf = (context: ChunkContext): Home => homes[context.info.record.zone];

/** The highest an object may stand: just under the ceiling indoors, well up in the air outdoors. */
const headroom = (context: ChunkContext): number => (context.isOutdoor ? 14 : context.ceilingHeight - 0.25);

/** Whether a light hangs near the edge of `rect`, where the moulding round a painted sky would cut it. */
const lightsUnderEdge = (context: ChunkContext, rect: Rect): boolean => {
    const [outer, inner] = [expandRect(rect, 0.8), expandRect(rect, -0.8)];
    return context.lights.some(({ position: [x, , z] }) => rectContains(outer, [x, z]) && !rectContains(inner, [x, z]));
};

/** The half-extents of a footprint `size` once turned, widened to cover any yaw when it is set askew. */
const halfOf = ([width, depth]: Vec2, turns: QuarterTurns, askew: boolean): Vec2 => {
    if (askew) {
        const radius = Math.hypot(width, depth) / 2;
        return [radius, radius];
    }
    return turns % 2 ? [depth / 2, width / 2] : [width / 2, depth / 2];
};

/**
 * One of the ways a thing can be wrong where it stands: upright but turned a little off, sinking into the
 * floor at a tilt, or hovering a little way above it.
 */
const strangePose = (context: ChunkContext, random: SeededRandom, height: number): Omit<PropPlacement, 'position'> => {
    const turns = randomTurns(random);
    const yaw = random.range(-0.5, 0.5);
    const { upright, sunken, adrift } = keepsToPlace(context.info)
        ? stanceOdds(context.info)
        : { upright: 0.45, sunken: 0.3, adrift: 0.25 };
    const roll = random.next() * (upright + sunken + adrift);
    if (roll < upright) return { turns, pose: { yaw } };
    if (roll < upright + sunken) {
        const tilt: PropPose = {
            yaw,
            pitch: random.range(0.08, 0.28) * (random.chance(0.5) ? 1 : -1),
            roll: random.range(0.04, 0.2) * (random.chance(0.5) ? 1 : -1),
        };
        return { turns, pose: tilt, elevation: -height * random.range(0.2, 0.45) };
    }
    const lift = random.range(0.35, 1.5);
    if (lift + height > headroom(context)) return { turns, pose: { yaw } };
    return { turns, pose: { yaw, pitch: random.range(-0.12, 0.12), roll: random.range(-0.12, 0.12) }, elevation: lift };
};

/** The ground under `position`, plus `elevation` when the pose lifts or sinks it from there. */
const grounded = (context: ChunkContext, position: Vec2, elevation?: number): number | undefined =>
    elevation === undefined ? undefined : context.groundHeight(position) + elevation;

/** Those of `things` that a room's place could nearly have had; all of them where none is, or where things keep to no place. */
const suitedTo = (context: ChunkContext, things: readonly Stray[]): readonly Stray[] => {
    if (!keepsToPlace(context.info)) return things;

    const own: readonly Stray[] = typedEntries(strayOdds(context.info)).map(([id]) => strays[id]);
    const suited = things.filter((each) => own.includes(each));
    return suited.length ? suited : things;
};

/** One of the things that may have been left in a place like this, of those that `fits`. */
const pickStray = (context: ChunkContext, random: SeededRandom, fits: (stray: Stray) => boolean): Stray | undefined => {
    const odds: Partial<Record<StrayId, number>> = Object.fromEntries(
        typedEntries(strayOdds(context.info)).filter(([id]) => fits(strays[id])),
    );
    return Object.keys(odds).length ? strays[random.weighted(odds)] : undefined;
};

const strayObject = (context: ChunkContext, random: SeededRandom): boolean => {
    const home = homeOf(context);
    const room = headroom(context);
    const isCarless = isEstateRoom(context.info.record.archetype);
    const fits = (stray: Stray): boolean => stray.height < room && !(isCarless && stray.isCar);
    const candidates = keepsToPlace(context.info)
        ? [pickStray(context, random, fits)].filter((stray) => stray !== undefined)
        : anywhere.filter((stray) => stray.home !== home && fits(stray));
    if (!candidates.length) return false;

    const stray = random.pick(candidates);
    const { turns, pose, elevation } = strangePose(context, random, stray.height);
    const half = halfOf(stray.size, turns, true);
    const position = claimFreeSpot(context, random, half);
    if (!position) return false;

    // Sunk into the floor, it went in by force, and the floor broke round it.
    const sinking = elevation !== undefined && elevation < 0;
    if (sinking && context.isUneven) context.flatten(expandRect(rectAround(position, half[0], half[1]), 0.4));
    stray.draw(context, { position, turns, pose, elevation: grounded(context, position, elevation) });
    if (sinking)
        addFloorBreach(
            context,
            { position, turns, pose },
            {
                radii: [stray.size[0] * 0.42, stray.size[1] * 0.42],
                reach: [half[0] + 0.7, half[1] + 0.7],
                sense: 'driven',
            },
        );
    return true;
};

/** A set of furniture that belongs together, laid out round its origin in `size`. */
type FurnitureSet = {
    size: Vec2;
    height: number;
    /** The places it could be out of; anywhere, where it does not say. */
    of?: readonly Character[];
    draw: (context: ChunkContext) => void;
};

const furnitureSets: FurnitureSet[] = [
    {
        size: [2.2, 1.6],
        height: 1.25,
        of: ['grand', 'home', 'art', 'sacred', 'sky'],
        draw: (context) => {
            addArmchair(context, { position: [-0.5, 0.1], turns: 0, pose: { yaw: 0.3 } });
            addLampTable(context, { position: [0.55, -0.35], turns: 0 });
        },
    },
    {
        size: [1.6, 1.6],
        height: 1.2,
        of: ['work', 'industry', 'vast'],
        draw: (context) => {
            addDesk(context, { position: [0, -0.35], turns: 0 });
            addCrtMonitor(context, { position: [0, -0.35], turns: 0 }, true);
            addOfficeChair(context, { position: [0, 0.45], turns: 2 });
        },
    },
    {
        size: [2.6, 2.4],
        height: 1.35,
        of: ['grand', 'home', 'sky', 'bath'],
        draw: (context) => {
            addBed(context, { position: [0, 0], turns: 0 });
            addLampTable(context, { position: [1.25, -0.8], turns: 0 });
        },
    },
    {
        size: [3.2, 2.4],
        height: 1.05,
        of: ['work', 'vast'],
        draw: (context) => {
            addConferenceTable(context, { position: [0, 0], turns: 0 }, 2.2);
            for (const x of [-0.6, 0.6])
                for (const side of [-1, 1] as const)
                    addOfficeChair(context, { position: [x, side * 0.85], turns: side > 0 ? 2 : 0 });
        },
    },
    {
        size: [2.6, 1.8],
        height: 1.75,
        of: ['home', 'town', 'play'],
        draw: (context) => {
            addSofa(context, { position: [0, -0.3], turns: 0 }, 'fabric');
            addFloorLamp(context, { position: [1.1, -0.5], turns: 0 });
            addTelevision(context, { position: [0, 0.65], turns: 2 }, true);
        },
    },
    {
        size: [2.2, 2.2],
        height: 1.05,
        of: ['home', 'grand', 'play', 'town'],
        draw: (context) => addDiningTable(context, { position: [0, 0], turns: 0 }, { seats: 4 }),
    },
    {
        size: [1.8, 1.5],
        height: 1.3,
        of: ['grand', 'home', 'art', 'play', 'sacred'],
        draw: (context) => addUprightPiano(context, { position: [0, -0.2], turns: 0 }),
    },
    {
        size: [2.4, 2],
        height: 0.95,
        draw: (context) => {
            for (const [x, z, turns] of [
                [-0.6, 0.6, 2],
                [0.6, 0.6, 2],
                [-0.6, -0.6, 0],
                [0.6, -0.6, 0],
            ] as [number, number, QuarterTurns][])
                addPlainChair(context, { position: [x, z], turns });
        },
    },
];

/** The sets of furniture that could be a room's own, or any of them in worlds where things keep to no place. */
const setsFor = ({ info }: ChunkContext): FurnitureSet[] => {
    const character = characterOf(info.record.zone);
    return keepsToPlace(info) ? furnitureSets.filter(({ of }) => !of || of.includes(character)) : furnitureSets;
};

/**
 * A corner of a room hanging upside down from the ceiling, lamp still lit; sometimes with its twin
 * standing the right way up on the floor beneath, as if the room were reflected in its own ceiling.
 */
const invertedRoom = (context: ChunkContext, random: SeededRandom): boolean => {
    const set = random.pick(setsFor(context).filter((candidate) => candidate.height < context.ceilingHeight - 1.3));
    if (!set) return false;

    const turns = randomTurns(random);
    const half = halfOf(set.size, turns, false);
    const { size, ceilingHeight } = context;
    const bottom = ceilingHeight - set.height;
    const hangsLow = bottom < worldConfig.bodyHeight + 0.1;
    const twin = random.chance(0.5);
    for (let attempt = 0; attempt < 24; attempt++) {
        const position: Vec2 = [
            random.range(2.4 + half[0], size - 2.4 - half[0]),
            random.range(2.4 + half[1], size - 2.4 - half[1]),
        ];
        const footprint = rectAround(position, half[0], half[1]);
        if (!isCeilingClear(context, expandRect(footprint, 0.4)) || !context.isClear(footprint)) continue;
        // Anything hanging to head height, or with its twin beneath, needs the floor under it kept clear.
        const around = expandRect(footprint, 0.9);
        const needsFloor = hangsLow || twin;
        if (needsFloor && (!context.isClear(around) || !context.placement.isFree(around))) continue;

        if (needsFloor) context.placement.reserve(around);
        if (hangsLow) context.addBoxCollider(footprint, { bottom, top: ceilingHeight });
        context.withFrame({ position, turns, elevation: ceilingHeight, pose: { roll: Math.PI } }, () =>
            set.draw(context),
        );
        if (twin) context.withFrame({ position, turns }, () => set.draw(context));
        return true;
    }
    return false;
};

const doorFill = (random: SeededRandom): DoorwayFill => random.weighted({ light: 0.45, sky: 0.32, empty: 0.23 });

/** The widest pool basin in the room, if any: the water floor with the most area. */
const widestWater = (context: ChunkContext): FloorRegion | undefined =>
    [...context.waterFloors].sort((a, b) => rectArea(b) - rectArea(a))[0];

/**
 * A point inside the water floor `region` with `half` to spare all round, off the ways the room keeps clear
 * (a flooded passage is water from wall to wall), or none.
 */
const pointInWater = (
    context: ChunkContext,
    region: FloorRegion,
    random: SeededRandom,
    half: number,
): Vec2 | undefined => {
    if (region.x1 - region.x0 < half * 2 + 0.4 || region.z1 - region.z0 < half * 2 + 0.4) return undefined;

    for (let attempt = 0; attempt < 12; attempt++) {
        const point: Vec2 = [
            random.range(region.x0 + half, region.x1 - half),
            random.range(region.z0 + half, region.z1 - half),
        ];
        const corners: Vec2[] = [
            [point[0] - half, point[1] - half],
            [point[0] + half, point[1] - half],
            [point[0] - half, point[1] + half],
            [point[0] + half, point[1] + half],
        ];
        if (context.isKeptClear(point, half * Math.SQRT2)) continue;
        if (corners.every((corner) => regionContains(region, corner))) return point;
    }
    return undefined;
};

/**
 * A door standing on its own, full of light or sky from the front; now and then up to its knees in a
 * pool, or one of a row of doors one behind another, only the last of them lit.
 */
const doorToNowhere = (context: ChunkContext, random: SeededRandom): boolean => {
    const water = widestWater(context);
    if (water && random.chance(0.6)) {
        const position = pointInWater(context, water, random, 0.9);
        if (position) {
            const turns = randomTurns(random);
            addDoorToNowhere(
                context,
                { position, turns, elevation: water.height },
                { fill: doorFill(random), height: Math.min(2.9, 2.1 - water.height) },
            );
            return true;
        }
    }
    const turns = randomTurns(random);
    if (random.chance(0.25)) {
        const count = random.integer(3, 5);
        const length = (count - 1) * 1.7;
        const along: Vec2 = turns % 2 ? [length / 2 + 1, 0.9] : [0.9, length / 2 + 1];
        const center = claimFreeSpot(context, random, along);
        if (center) {
            for (let door = 0; door < count; door++) {
                const offset = -length / 2 + door * 1.7;
                const position: Vec2 = turns % 2 ? [center[0] + offset, center[1]] : [center[0], center[1] + offset];
                addDoorToNowhere(
                    context,
                    { position, turns },
                    { fill: door === count - 1 ? 'light' : 'empty', leaf: door === count - 1 },
                );
            }
            return true;
        }
    }
    const position = claimFreeSpot(context, random, turns % 2 ? [1.2, 0.8] : [0.8, 1.2]);
    if (!position) return false;

    addDoorToNowhere(
        context,
        { position, turns: turns % 2 ? 1 : 0, pose: { yaw: random.range(-0.25, 0.25) } },
        {
            fill: doorFill(random),
        },
    );
    return true;
};

/** A spiral stair winding up round a post out of the floor, to stop in the air a turn or two up. */
const spiralToNowhere = (context: ChunkContext, random: SeededRandom, rise: number): boolean => {
    const outer = random.range(0.95, 1.45);
    const center = claimFreeSpot(context, random, [outer + 0.2, outer + 0.2]);
    if (!center) return false;

    if (context.isUneven) context.flatten(rectAround(center, outer + 0.5));
    const sweep = (random.chance(0.5) ? 1 : -1) * Math.PI * 2 * (rise / random.range(2.6, 3.2));
    const startAngle = random.range(0, Math.PI * 2);
    const look = stairLookFor(context, { salt: 'oddity' });
    addSpiralStair(context, {
        center,
        inner: 0.08,
        outer,
        startAngle,
        sweep,
        from: 0,
        to: rise,
        material: random.pick(['concrete', 'marbleWhite', 'dreamFloor', context.info.zone.materials.floor] as const),
        finish: look.finish,
        guard: look.guard,
        post: random.pick(['metalDark', 'brass', 'metalPaint'] as const),
    });
    if (random.chance(0.45)) {
        const [x, z] = polar(center, startAngle + sweep, outer * 0.6);
        addBulb(context, [x, rise + 2.3, z], { cableTop: context.isOutdoor ? 60 : context.ceilingHeight });
    }
    return true;
};

/**
 * A flight of steps climbing out of the floor to stop in the air, with nothing at the top, or now and then
 * a spiral winding up to nothing.
 */
const stairToNowhere = (context: ChunkContext, random: SeededRandom): boolean => {
    const rise = Math.min(random.range(1.6, 3.8), headroom(context) - 2.1);
    if (rise < 1.4) return false;
    if (random.chance(0.4)) return spiralToNowhere(context, random, rise);

    const width = random.range(1.1, 1.8);
    const length = Math.ceil(rise / 0.18) * 0.3;
    const turns = randomTurns(random);
    const heading = (turns * Math.PI) / 2;
    const [dx, dz] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
    const half: Vec2 = dx ? [length / 2 + 0.8, width / 2] : [width / 2, length / 2 + 0.8];
    const center = claimFreeSpot(context, random, half);
    if (!center) return false;

    const start: Vec2 = [center[0] - (dx * length) / 2, center[1] - (dz * length) / 2];
    if (context.isUneven) context.flatten(rectAround(center, half[0] + 0.3, half[1] + 0.3));
    addFlight(context, {
        start,
        heading,
        width,
        from: 0,
        to: rise,
        material: random.pick(['concrete', 'marbleWhite', 'dreamFloor', context.info.zone.materials.floor] as const),
        sideMaterial: random.pick(['concrete', 'plaster', 'marbleWhite'] as const),
        finish: stairLookFor(context, { salt: 'oddity' }).finish,
        support: { kind: 'solid', base: -0.4 },
        left: false,
        right: false,
    });
    if (random.chance(0.45)) {
        const [x, z] = [start[0] + dx * (length - 0.4), start[1] + dz * (length - 0.4)];
        addBulb(context, [x, rise + 2.3, z], { cableTop: context.isOutdoor ? 60 : context.ceilingHeight });
    }
    return true;
};

/**
 * A mirror ball hanging in the air of a room, held up by nothing. The sky is kept empty: it is refused there here rather
 * than by its odds, so that a place already walked keeps whatever else it holds.
 */
const floatingThing = (context: ChunkContext, random: SeededRandom): boolean => {
    if (context.isOutdoor) return false;

    const radius = random.range(0.28, 0.6);
    const high = headroom(context) - radius - 0.3;
    const low = random.chance(0.5) || high < 2 + radius;
    const position = claimFreeSpot(context, random, [radius, radius], { clearance: low ? 0.9 : 0.2 });
    if (!position) return false;

    const ground = context.groundHeight(position);
    const height =
        ground + (low ? radius + random.range(0.12, 0.4) : random.range(2 + radius, Math.max(2 + radius, high)));
    context.mesh.sphere('chrome', [position[0], height, position[1]], radius, 40);
    context.addCircleCollider(position, radius, { bottom: height - radius, top: height + radius });
    return true;
};

/** Daylight where there can be none: a window onto a fair sky in a bare wall, or a painted sky overhead. */
const impossibleSky = (context: ChunkContext, random: SeededRandom): boolean => {
    const walls = solidSides(context);
    if (walls.length && bareWalledZones.includes(context.info.record.zone) && random.chance(0.55)) {
        const side = random.pick(walls);
        const width = random.range(1.4, 3.2);
        const along = random.range(2.6 + width / 2, context.size - 2.6 - width / 2);
        const bottom = Math.min(1.1, context.ceilingHeight * 0.3);
        const top = Math.min(context.ceilingHeight - 0.35, bottom + random.range(1.3, 2.4));
        if (top - bottom < 0.9) return false;
        const span: Vec2 = [along - width / 2 - 0.16, along + width / 2 + 0.16];
        if (!context.mountOnWall(side, span, [bottom - 0.1, top + 0.1])) return false;

        addSkyWindow(context, side, [along - width / 2, along + width / 2], [bottom, top]);
        return true;
    }
    if (!flatCeilingZones.includes(context.info.record.zone)) return false;

    const [width, depth] = [random.range(3, 7), random.range(3, 7)];
    for (let attempt = 0; attempt < 16; attempt++) {
        const x = random.range(1.8, context.size - 1.8 - width);
        const z = random.range(1.8, context.size - 1.8 - depth);
        const rect = { x0: x, z0: z, x1: x + width, z1: z + depth };
        if (!isCeilingClear(context, expandRect(rect, 0.3)) || lightsUnderEdge(context, rect)) continue;

        addPaintedSky(context, rect);
        return true;
    }
    return false;
};

/**
 * A real door in a solid wall, like every other door in the place: it opens, and behind it there are only
 * bricks, a painted sky, or nothing at all.
 */
const falseDoor = (context: ChunkContext, random: SeededRandom): boolean => {
    const walls = solidSides(context);
    if (!walls.length || context.isOutdoor) return false;

    const side: Side = random.pick(walls);
    for (let attempt = 0; attempt < 10; attempt++) {
        const along = random.range(2.5, context.size - 2.5);
        const sweep = {
            n: rectOf(along - 0.75, 0, along + 0.75, 1.3),
            s: rectOf(along - 0.75, context.size - 1.3, along + 0.75, context.size),
            w: rectOf(0, along - 0.75, 1.3, along + 0.75),
            e: rectOf(context.size - 1.3, along - 0.75, context.size, along + 0.75),
        }[side];
        if (!context.isClear(sweep) || !context.placement.isFree(sweep, { borderMargin: 0 })) continue;
        if (!context.mountOnWall(side, [along - 0.7, along + 0.7], [0, 2.4])) continue;

        context.placement.reserve(sweep);
        addFalseDoor(context, side, along, {
            style: indoorStyle(context.info.record.zone),
            behind: random.weighted({ brick: 0.55, sky: 0.25, dark: 0.2 }),
        });
        return true;
    }
    return false;
};

/** A door no higher than a child, low in a bare wall, light leaking round it. */
const tinyDoor = (context: ChunkContext, random: SeededRandom): boolean => {
    const walls = solidSides(context);
    if (!walls.length) return false;

    const side: Side = random.pick(walls);
    for (let attempt = 0; attempt < 10; attempt++) {
        const along = random.range(3, context.size - 3);
        const [x, z] = {
            n: [along, 0.5],
            s: [along, context.size - 0.5],
            w: [0.5, along],
            e: [context.size - 0.5, along],
        }[side];
        const front = rectAround([x, z], 0.5);
        if (!context.isClear(front) || !context.placement.isFree(front, { borderMargin: 0 })) continue;

        context.placement.reserve(front);
        const scale = random.range(0.8, 1.15);
        addTinyDoor(context, side, along, 0.5 * scale, 0.85 * scale);
        return true;
    }
    return false;
};

/**
 * Rows of chairs facing something as if waiting for it to begin: a television left on, a door full of
 * light, a lamp. One chair has fallen over.
 */
const audience = (context: ChunkContext, random: SeededRandom): boolean => {
    const [columns, rows] = [random.integer(3, 5), random.integer(2, 3)];
    const turns = randomTurns(random);
    // Room to get along between one row and the next, which the older worlds have less of.
    const apart = keepsToPlace(context.info) ? 1.12 : 0.95;
    const [width, depth] = [columns * 0.75, rows * apart + 2.6];
    const half = halfOf([width, depth], turns, false);
    const center = claimFreeSpot(context, random, half, { clearance: 0.7 });
    if (!center) return false;

    const fallen = random.integer(0, columns * rows - 1);
    context.withFrame({ position: center, turns }, () => {
        const front = depth / 2 - 0.4;
        const focus = random.next();
        if (focus < 0.4) {
            addCrtMonitor(context, { position: [0, front], turns: 2, elevation: -0.735 }, true);
            context.mesh.box('metalDark', [-0.3, 0, front - 0.25], [0.3, 0.02, front + 0.25]);
        } else if (focus < 0.7) {
            addDoorToNowhere(context, { position: [0, front], turns: 2 }, { fill: 'light' });
        } else {
            addLampTable(context, { position: [0, front], turns: 0 });
        }
        let index = 0;
        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < columns; column++) {
                const position: Vec2 = [(column - (columns - 1) / 2) * 0.75, -depth / 2 + 0.45 + row * apart];
                const jitter = { yaw: random.range(-0.08, 0.08) };
                if (index++ === fallen)
                    addPlainChair(context, {
                        position,
                        turns: 0,
                        pose: { roll: Math.PI / 2, yaw: 0.6 },
                        elevation: 0.235,
                    });
                else addPlainChair(context, { position, turns: 0, pose: jitter });
            }
        }
    });
    return true;
};

/** A heavy curtain hanging across the room from a rod that is fixed to nothing. */
const curtain = (context: ChunkContext, random: SeededRandom): boolean => {
    const length = random.range(2.6, 4.4);
    const alongX = random.chance(0.5);
    const center = claimFreeSpot(context, random, alongX ? [length / 2, 0.3] : [0.3, length / 2]);
    if (!center) return false;

    const top = context.isOutdoor
        ? random.range(3, 4.2)
        : Math.min(context.ceilingHeight - 0.06, random.range(3.2, 5.5));
    const [from, to]: [Vec2, Vec2] = alongX
        ? [
              [center[0] - length / 2, center[1]],
              [center[0] + length / 2, center[1]],
          ]
        : [
              [center[0], center[1] - length / 2],
              [center[0], center[1] + length / 2],
          ];
    const bottom = context.groundHeight(center) + 0.03;
    addCurtain(context, from, to, [bottom, top], random.pick(['velvet', 'velvet', 'fabricDark', 'damask'] as const));
    return true;
};

/** Furniture adrift in a pool, waterlogged and listing, as if the room had flooded and drained around it. */
const drift = (context: ChunkContext, random: SeededRandom): boolean => {
    const water = widestWater(context);
    if (!water) return false;

    const floaters = suitedTo(context, anywhere).filter(
        (stray) => stray.size[0] < 2.3 && stray.size[1] < 2.3 && stray.home !== 'street',
    );
    const count = random.integer(1, 3);
    let placed = 0;
    for (let item = 0; item < count; item++) {
        const stray = random.pick(floaters);
        const position = pointInWater(context, water, random, Math.max(...stray.size) / 2 + 0.2);
        // Each piece drifts clear of the pool's steps, of anything standing in it and of the pieces before it.
        const reach = { bottom: water.height, top: worldConfig.waterLevel + 1 };
        // Drifted any way round, a piece reaches as far as its corners.
        if (!position || !context.isFloorClear(position, Math.hypot(...stray.size) / 2, reach, water.height)) continue;

        stray.draw(context, {
            position,
            turns: randomTurns(random),
            elevation: worldConfig.waterLevel - stray.height * random.range(0.2, 0.4),
            pose: { yaw: random.range(-1, 1), pitch: random.range(-0.18, 0.18), roll: random.range(-0.2, 0.2) },
        });
        placed++;
    }
    return placed > 0;
};

/** A swimming pool where there should be floor: in an office's carpet, a car park, the desert sand. */
const misplacedPool = (context: ChunkContext, random: SeededRandom): boolean => {
    const [width, depth] = [random.range(2.6, 5), random.range(2, 3.4)];
    const turns = randomTurns(random);
    const half: Vec2 = turns % 2 ? [depth / 2, width / 2] : [width / 2, depth / 2];
    const center = claimFreeSpot(context, random, [half[0] + 0.4, half[1] + 0.4], { clearance: 0.9, margin: 1.4 });
    if (!center) return false;

    const rect = rectAround(center, half[0], half[1]);
    addPool(context, rect, {
        depth: random.range(1.1, 1.6),
        copingWidth: 0.35,
        stepsFrom: random.pick(sides),
        finish: random.chance(0.5) ? { tile: 'dreamPoolTile', water: 'dreamWater', coping: 'coping' } : {},
    });
    if (random.chance(0.5)) {
        const side = random.chance(0.5) ? 1 : -1;
        const position: Vec2 =
            turns % 2
                ? [center[0] + side * (half[0] + 1.3), center[1]]
                : [center[0], center[1] + side * (half[1] + 1.3)];
        const footprint = rectAround(position, 1.1);
        // Feet to the water, as if the pool had always been there.
        const towards: Vec2 = turns % 2 ? [-side, 0] : [0, -side];
        if (context.isClear(footprint) && context.placement.claim(footprint))
            addLounger(context, { position, turns: turnsToward(towards) });
    }
    return true;
};

/** An everyday thing at a giant's size, or a whole doll's-house corner of it on the floor. */
const wrongScale = (context: ChunkContext, random: SeededRandom): boolean => {
    const stray = random.pick(suitedTo(context, resizable));
    if (random.chance(0.35)) {
        const scale = random.range(0.14, 0.28);
        const position = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.3 });
        if (!position) return false;

        const set = random.pick(setsFor(context));
        context.withFrame({ position, turns: randomTurns(random), pose: { scale, yaw: random.range(-0.4, 0.4) } }, () =>
            set.draw(context),
        );
        return true;
    }
    const scale = Math.min(random.range(2.4, 4.2), (headroom(context) - 0.3) / stray.height);
    if (scale < 2) return false;

    const turns = randomTurns(random);
    const position = claimFreeSpot(
        context,
        random,
        halfOf([stray.size[0] * scale, stray.size[1] * scale], turns, true),
    );
    if (!position) return false;

    stray.draw(context, { position, turns, pose: { scale, yaw: random.range(-0.4, 0.4) } });
    return true;
};

/** A chandelier where none should hang: over a car park's bays, or from the open sky over a street. */
const strayChandelier = (context: ChunkContext, random: SeededRandom): boolean => {
    const position = claimFreeSpot(context, random, [0.9, 0.9], { clearance: 0.2 });
    if (!position) return false;

    const ground = context.groundHeight(position);
    const bottom = context.isOutdoor ? ground + random.range(2.2, 3.4) : Math.max(2.05, context.ceilingHeight - 1.9);
    addChandelier(context, position, bottom, random.range(0.55, 0.95));
    return true;
};

/** A lamp at head height on a cable that rises out of sight. */
const endlessCable = (context: ChunkContext, random: SeededRandom): boolean => {
    const position = claimFreeSpot(context, random, [0.3, 0.3], { clearance: 0.3 });
    if (!position) return false;

    const ground = context.groundHeight(position);
    addBulb(context, [position[0], ground + random.range(1.95, 2.4), position[1]], {
        cableTop: context.isOutdoor ? 80 : context.ceilingHeight,
        state: random.chance(0.3) ? 'flickering' : 'lit',
        candela: random.range(4, 7),
    });
    return true;
};

/**
 * A statue or a sculpture in a room that never asked for one: a figure on a plinth, a bust, a veiled
 * shape, someone cast in plaster in a chair, a head the size of a car. Now and then it has its back turned,
 * or it has been driven into the floor at a list, the floor broken round it.
 */
const sculpture = (context: ChunkContext, random: SeededRandom): boolean => {
    const piece = pickPiece(context, random, random.chance(0.3) ? 'large' : 'small');
    if (!piece) return false;
    if (random.chance(0.2)) {
        const sunk = piece.height * random.range(0.15, 0.35);
        const tilted = {
            ...piece,
            draw: (placement: PropPlacement) => {
                piece.draw({
                    ...placement,
                    pose: { pitch: random.range(-0.2, 0.2), roll: random.range(-0.15, 0.15) },
                    elevation: context.groundHeight(placement.position) - sunk,
                });
                addFloorBreach(context, placement, {
                    radii: [piece.half[0] * 0.75, piece.half[1] * 0.75],
                    reach: [piece.half[0] + 0.7, piece.half[1] + 0.7],
                    sense: 'driven',
                });
            },
        };
        return placePiece(context, random, tilted);
    }
    return placePiece(context, random, piece, { averted: random.chance(0.35) });
};

/**
 * Something too big for the place: a giant kneeling under the ceiling, a head that fills the room, a hand
 * reaching out of the floor, a colossus fallen on its back across a street or buried to the chest in sand.
 */
const colossus = (context: ChunkContext, random: SeededRandom): boolean => {
    const options = { averted: random.chance(0.4), clearance: 1.1 };
    // In the open air, as often as not, something the size of a building.
    if (context.isOutdoor && random.chance(0.5) && addArtwork(context, random, 'monumental', options)) return true;
    return addArtwork(context, random, artHeadroom(context) > 5 || random.chance(0.4) ? 'colossal' : 'large', options);
};

/** People cast where they were at one moment of their lives: at dinner, asleep, waiting, holding each other. */
const tableau = (context: ChunkContext, random: SeededRandom): boolean => addTableau(context, random);

/**
 * Pictures where nobody hangs pictures: portraits without faces, a corridor like this one, a figure at a
 * window, a lit house far off; some turned to face the wall, or one standing on an easel in the middle of things.
 */
const paintings = (context: ChunkContext, random: SeededRandom): boolean => {
    if (random.chance(0.25)) {
        const subject = random.pick(paintingSubjects);
        const piece = {
            half: [0.5, 0.6] as Vec2,
            height: 1.9,
            draw: (placement: PropPlacement) => addEasel(context, placement, subject),
        };
        if (placePiece(context, random, piece)) return true;
    }
    return (
        hangPaintings(context, random, {
            count: random.integer(1, 4),
            turnedOdds: 0.3,
            frame: random.pick(['gold', 'teak', 'metalDark', 'woodPanel'] as const),
        }) > 0
    );
};

// ---------------------------------------------------------------------------------------------------------
// Animals in stone

/** What an animal that should not be here is cast in. */
const beastMaterials = [
    'plasterCast',
    'plasterCast',
    'bronze',
    'marbleStatuary',
    'basalt',
    'terracotta',
    'limestone',
] as const;

/** What beasts are cast in here: what this place makes its people in, or anything, in worlds where things keep to no place. */
const beastStoneIn = (context: ChunkContext): readonly MaterialKey[] => {
    const { stone, cast, metal } = statueLookOf(context);
    return keepsToPlace(context.info) ? [...stone, cast, metal[0]] : beastMaterials;
};

const bigBeasts: readonly AnimalSpecies[] = ['horse', 'bull', 'stag', 'lion', 'bear', 'elephant', 'dog', 'wolf', 'ram'];
const smallBeasts: readonly AnimalSpecies[] = ['cat', 'hare', 'owl', 'dog', 'tortoise', 'ram', 'heron', 'swan'];

/** A beast, life size, where no beast belongs: a horse in an office, a bull in a pool hall; now and then dreamt strange. */
const strayAnimal = (context: ChunkContext, random: SeededRandom): boolean => {
    const room = headroom(context);
    for (let attempt = 0; attempt < 4; attempt++) {
        const { species, pose } = pickAnimal(random, random.chance(0.6) ? bigBeasts : smallBeasts);
        const vision = animalVisionOf(random, species, pose, 0.3);
        if (vision.height > room - 0.1) continue;

        const { half } = animalExtent(species, pose, vision.style);
        const { turns, pose: tilt, elevation } = strangePose(context, random, vision.height);
        const position = claimFreeSpot(context, random, halfOf([half[0] * 2 + 0.2, half[1] * 2 + 0.2], turns, true));
        if (!position) return false;

        addAnimal(
            context,
            { position, turns, pose: tilt, elevation: grounded(context, position, elevation) },
            { species, pose, material: random.pick(beastStoneIn(context)), style: vision.style, decay: vision.decay },
        );
        return true;
    }
    return false;
};

/** A procession of animal statues crossing a room, nose to tail, all bound the same way. */
const herd = (context: ChunkContext, random: SeededRandom): boolean => {
    const count = random.integer(3, 5);
    const mixed = random.chance(0.4);
    const first = pickAnimal(random, bigBeasts);
    const scale = random.range(0.6, 0.85);
    const beasts = Array.from({ length: count }, () => {
        const beast = mixed ? pickAnimal(random, bigBeasts) : first;
        const pose: AnimalPose = animalPoses[beast.species].includes('standing') ? 'standing' : beast.pose;
        return { species: beast.species, pose, extent: animalExtent(beast.species, pose) };
    });
    if (Math.max(...beasts.map(({ extent }) => extent.height * scale)) > headroom(context) - 0.1) return false;

    const gap = 0.25;
    const lengths = beasts.map(({ extent }) => extent.length * scale + gap);
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const width = Math.max(...beasts.map(({ extent }) => extent.half[0])) * scale + 0.15;
    const turns = randomTurns(random);
    const center = claimFreeSpot(context, random, halfOf([total, width * 2], turns, false), { clearance: 0.7 });
    if (!center) return false;

    const material = random.pick(beastStoneIn(context));
    context.withFrame({ position: center, turns }, () => {
        let x = -total / 2;
        for (const [index, { species, pose }] of beasts.entries()) {
            x += lengths[index] / 2;
            addAnimal(
                context,
                { position: [x, random.range(-0.06, 0.06)], turns: 1, pose: { scale, yaw: random.range(-0.05, 0.05) } },
                { species, pose, material, scale },
            );
            x += lengths[index] / 2;
        }
    });
    return true;
};

/** A sphinx, a winged bull, a ram with a man's face: an animal carved with a human head. */
const chimera = (context: ChunkContext, random: SeededRandom): boolean => {
    const species = random.pick<AnimalSpecies>(['lion', 'lion', 'bull', 'horse', 'ram', 'dog', 'stag']);
    const pose: AnimalPose = species === 'lion' || random.chance(0.15) ? 'lying' : 'standing';
    const { half, height } = animalExtent(species, pose, 'headless');
    const scale = Math.min(random.range(0.9, 1.5), (headroom(context) - 0.5) / (height + 0.3));
    if (scale < 0.8) return false;

    const turns = randomTurns(random);
    const position = claimFreeSpot(
        context,
        random,
        halfOf([half[0] * 2 * scale + 0.4, half[1] * 2 * scale + 0.4], turns, false),
        {
            clearance: 0.8,
        },
    );
    if (!position) return false;

    const plinth = random.chance(0.5);
    addAnimal(
        context,
        { position, turns, elevation: grounded(context, position, 0) },
        {
            species,
            pose,
            material: random.pick(beastStoneIn(context)),
            humanHead: true,
            scale,
            plinth: plinth ? 'basalt' : undefined,
            plinthHeight: plinth ? 0.3 : 0,
        },
    );
    return true;
};

/** A small animal as big as a car, or a whole ark of them each the size of a mouse, scattered over the floor. */
const wrongScaleAnimal = (context: ChunkContext, random: SeededRandom): boolean => {
    if (random.chance(0.45)) {
        const count = random.integer(4, 6);
        const center = claimFreeSpot(context, random, [1, 1], { clearance: 0.3 });
        if (!center) return false;

        const material = random.pick(beastStoneIn(context));
        context.withFrame({ position: center, turns: 0 }, () => {
            for (let beast = 0; beast < count; beast++) {
                const { species, pose } = pickAnimal(random, [...bigBeasts, ...smallBeasts]);
                const angle = random.range(0, Math.PI * 2);
                const reach = random.range(0.1, 0.8);
                const scale = random.range(0.08, 0.14);
                context.withFrame(
                    {
                        position: polarOffset(angle, reach),
                        turns: 0,
                        pose: { scale, yaw: random.range(-3, 3) },
                    },
                    () => drawAnimal(context.mesh, species, pose, material),
                );
            }
        });
        return true;
    }
    return giantAnimal(context, random, ['cat', 'hare', 'tortoise', 'owl', 'dog', 'swan', 'carp']);
};

/**
 * One of `species`, cast in stone or metal and three to six times its size, where it fits, and no less than
 * `least` times, on free floor kept `room` clear. `shrinking`, it grows as large as the free floor allows.
 */
export const giantAnimal = (
    context: ChunkContext,
    random: SeededRandom,
    species: readonly AnimalSpecies[],
    { least = 2.2, room = {}, shrinking = false }: { least?: number; room?: FreeSpotOptions; shrinking?: boolean } = {},
): boolean => {
    const { species: kind, pose } = pickAnimal(random, species);
    const { half, height } = animalExtent(kind, pose);
    const largest = Math.min(random.range(3, 6), (headroom(context) - 0.3) / height, 3.4 / Math.max(...half));
    if (largest < least) return false;

    const turns = randomTurns(random);
    for (let scale = largest; scale >= least; scale = shrinking ? scale * 0.8 : 0) {
        const extent = halfOf([half[0] * 2 * scale, half[1] * 2 * scale], turns, true);
        const position = claimFreeSpot(context, random, extent, room);
        if (!position) continue;

        addAnimal(
            context,
            { position, turns, pose: { yaw: random.range(-0.4, 0.4) } },
            { species: kind, pose, material: random.pick(beastStoneIn(context)), scale },
        );
        return true;
    }
    return false;
};

/** Rows of animals sitting, or standing, all turned to a painting on an easel, as an audience. */
const animalAudience = (context: ChunkContext, random: SeededRandom): boolean => {
    const [columns, rows] = [random.integer(2, 3), random.integer(2, 2)];
    const species = random.pick<AnimalSpecies>(['dog', 'cat', 'hare', 'ram', 'owl']);
    const pose: AnimalPose = animalPoses[species].includes('sitting') ? 'sitting' : 'standing';
    const spacing = species === 'ram' ? 0.95 : 0.7;
    const turns = randomTurns(random);
    const [width, depth] = [columns * spacing, rows * spacing + 2.2];
    const center = claimFreeSpot(context, random, halfOf([width, depth], turns, false), { clearance: 0.7 });
    if (!center) return false;

    const material = random.pick(beastStoneIn(context));
    context.withFrame({ position: center, turns }, () => {
        addEasel(context, { position: [0, depth / 2 - 0.6], turns: 2 }, random.pick(paintingSubjects));
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++)
                addAnimal(
                    context,
                    {
                        position: [(column - (columns - 1) / 2) * spacing, -depth / 2 + 0.4 + row * spacing],
                        turns: 0,
                        pose: { yaw: random.range(-0.1, 0.1) },
                    },
                    { species, pose, material, scale: 0.8 },
                );
    });
    return true;
};

/** A row of statues in which one animal turns, step by step, into another, or back into the rock it was cut from. */
const metamorphosis = (context: ChunkContext, random: SeededRandom): boolean => {
    for (let attempt = 0; attempt < 4; attempt++) {
        const piece = pieceOf(context, random, 'metamorphosis', headroom(context));
        if (piece && placePiece(context, random, piece, { clearance: 0.7, margin: 0.3 })) return true;
    }
    return false;
};

/** A beast buried to the back in the floor, the ridge of its spine and its head breaking the ground. */
const beastInFloor = (context: ChunkContext, random: SeededRandom): boolean => {
    const room = headroom(context);
    const piece = pieceOf(context, random, 'buriedBeast', room);
    return piece ? placePiece(context, random, piece, { clearance: 1 }) : false;
};

/**
 * Something caught in a wall: how far it reaches along the wall either side of its middle, how far out into
 * the room, and between which heights; where the wall breaks round it and which way it went through; and
 * how to draw it, given the wall's face at its middle and the way out into the room.
 */
type WallPiece = {
    half: number;
    out: number;
    span: Vec2;
    breach: { height: number; radii: Vec2; sense: BreachSense };
    /** It stops a body with a collider of its own. */
    solid?: boolean;
    draw: (face: PropPlacement, outward: Vec2) => void;
};

/** What a face, a skull or a hand in a wall is carved in. */
const wallStone = ['marbleStatuary', 'plasterCast', 'basalt', 'limestone', 'bronze'] as const;

/** What those are carved in here. */
const wallStoneIn = (context: ChunkContext): readonly MaterialKey[] =>
    keepsToPlace(context.info) ? statueLookOf(context).stone : wallStone;

/** A beast's forequarters bursting out of the wall, its body behind cut off where the wall's face crosses it. */
const beastInWall = (context: ChunkContext, random: SeededRandom, room: number): WallPiece | undefined => {
    const species = random.pick(bigBeasts);
    const poses = (['standing', 'rearing', 'calling'] as const).filter((pose) => animalPoses[species].includes(pose));
    const pose: AnimalPose = poses.length ? random.pick(poses) : 'standing';
    const { half, height, zRange, length } = animalExtent(species, pose);
    const scale = Math.min(random.range(1, 1.6), (room - 0.3) / height);
    if (scale < 0.8) return undefined;

    const cut = zRange[0] + length * random.range(0.4, 0.58);
    const material = random.pick(beastStoneIn(context));
    return {
        half: (half[0] + 0.1) * scale,
        out: (zRange[1] - cut) * scale,
        span: [0, height * scale],
        breach: { height: height * scale * 0.55, radii: [half[0] * scale, height * scale * 0.4], sense: 'bursting' },
        solid: true,
        // Its body stands back inside the wall, so that the wall's face crosses it at the cut.
        draw: ({ position: [x, z], turns }, [nx, nz]) =>
            addAnimal(
                context,
                { position: [x - nx * cut * scale, z - nz * cut * scale], turns, decay: 'whole' },
                { species, pose, material, scale, cut },
            ),
    };
};

/** A colossal face pushing out through the wall, or a head driven into it face first, the back of the skull showing. */
const headInWall =
    (facing: 'out' | 'in') =>
    (context: ChunkContext, random: SeededRandom, room: number): WallPiece | undefined => {
        const height = Math.min(random.range(1.6, 3.2), (room - 0.4) / 1.15);
        if (height < 1.3) return undefined;

        const outward = facing === 'out';
        const cut = outward ? random.range(0.05, 0.2) : random.range(-0.15, 0.1);
        const rise = random.range(0.1, Math.max(0.1, room - 1.15 * height - 0.1));
        const material = random.pick(wallStoneIn(context));
        return {
            half: 0.45 * height,
            out: ((outward ? 0.55 : 0.45) - cut) * height,
            span: [rise, rise + 1.12 * height],
            breach: {
                height: rise + 0.5 * height,
                radii: [0.4 * height, 0.5 * height],
                sense: outward ? 'bursting' : 'driven',
            },
            draw: (face) => addHeadInWall(context, { ...face, elevation: rise }, { height, material, facing, cut }),
        };
    };

/** A giant hand reaching out of the wall, palm down, above the heads of anyone passing. */
const handInWall = (context: ChunkContext, random: SeededRandom, room: number): WallPiece | undefined => {
    const height = random.range(1.2, 2.4);
    const s = height / 1.3;
    const cut = random.range(0.05, 0.3);
    const [lowest, highest] = [0.45 * s + 0.1, Math.min(2.3, room - 0.25 * s)];
    if (highest < lowest) return undefined;

    const wrist = random.range(lowest, highest);
    const gesture = random.weighted<HandGesture>({ reaching: 2, grasping: 1.6, pointing: 1 });
    const material = random.pick(wallStoneIn(context));
    return {
        half: 0.32 * s,
        out: (1.3 - cut) * s,
        span: [wrist - 0.45 * s, wrist + 0.25 * s],
        breach: { height: wrist, radii: [0.16 * s, 0.16 * s], sense: 'bursting' },
        draw: (face) => addHandFromWall(context, { ...face, elevation: wrist }, { height, material, gesture, cut }),
    };
};

/** A great ball driven into the wall: come to rest on the floor against it, or lodged high where it struck. */
const ballInWall = (context: ChunkContext, random: SeededRandom, room: number): WallPiece | undefined => {
    const radius = Math.min(random.range(0.45, 1.25), (room - 0.2) / 2);
    if (radius < 0.4) return undefined;

    const depth = radius * random.range(0.35, 0.8);
    const lodged = room - radius - 0.1 > radius + 0.4 && random.chance(0.45);
    const middle = lodged ? random.range(radius + 0.4, room - radius - 0.1) : radius;
    const across = Math.sqrt(radius * radius - (radius - depth) ** 2);
    const material = random.pick(['basalt', 'bronze', 'chrome', 'marbleWhite', 'concrete', 'obsidian'] as const);
    return {
        half: radius,
        out: 2 * radius - depth,
        span: [middle - radius, middle + radius],
        breach: { height: middle, radii: [across, across], sense: 'driven' },
        draw: (face) => addBallInWall(context, { ...face, elevation: middle }, { radius, depth, material }),
    };
};

/** The things that can be caught in a wall. */
const wallPieces = {
    beast: beastInWall,
    face: headInWall('out'),
    hand: handInWall,
    ball: ballInWall,
    skull: headInWall('in'),
} satisfies Record<string, (context: ChunkContext, random: SeededRandom, room: number) => WallPiece | undefined>;

/** How often each thing is the one caught in a wall. */
const wallPieceOdds = { beast: 2.2, face: 1.6, hand: 1.4, ball: 1.2, skull: 0.9 } satisfies Record<
    keyof typeof wallPieces,
    number
>;

/**
 * Something gone through a solid wall by force, the wall broken round it as it would break: a beast's
 * forequarters bursting out of it, a giant face pushing through, a hand reaching out; or a great ball, or a
 * colossal head face first, driven into it from the room.
 */
const throughTheWall = (context: ChunkContext, random: SeededRandom): boolean => {
    const walls = solidSides(context);
    if (!walls.length || context.isOutdoor) return false;

    const room = headroom(context) - (context.ceilingHeight - wallHeadOf(context).springing);
    const piece = wallPieces[random.weighted(wallPieceOdds)](context, random, room);
    if (!piece) return false;

    const { half, out, span, breach } = piece;
    // Room along the wall for the breakage, and floor in front of it for the thing and what fell from the wall.
    const spread = Math.max(half, breach.radii[0]) + 0.6;
    const depth = Math.max(out, 0.6) + 0.5;
    if (spread * 2 + 2 > context.size) return false;

    for (let attempt = 0; attempt < 10; attempt++) {
        const side: Side = random.pick(walls);
        const [nx, , nz] = wallFaceNormal(side);
        const along = random.range(spread + 1, context.size - spread - 1);
        const [x0, , z0] = wallFacePoint(side, along - spread, 0);
        const [x1, , z1] = wallFacePoint(side, along + spread, 0, depth);
        const front = rectOf(x0, z0, x1, z1);
        if (!context.isClear(front) || !context.placement.isFree(front, { borderMargin: 0 })) continue;
        if (context.raisedFloors.some((floor) => rectsOverlap(floor, front))) continue;

        const heights: Vec2 = [Math.min(span[0], breach.height - breach.radii[1]) - 0.4, span[1] + 0.4];
        if (!context.mountOnWall(side, [along - spread, along + spread], heights)) continue;

        context.placement.reserve(front);
        const [x, , z] = wallFacePoint(side, along, 0);
        const face: PropPlacement = { position: [x, z], turns: turnsToward([nx, nz]), elevation: 0, decay: 'whole' };
        piece.draw(face, [nx, nz]);
        addWallBreach(context, side, along, breach.height, {
            radii: breach.radii,
            sense: breach.sense,
            reach: [spread, breach.radii[1] + 0.8],
        });
        if (!piece.solid)
            context.withFrame(face, () =>
                context.addBoxCollider(
                    { x0: -half, z0: 0, x1: half, z1: out },
                    span[0] > 0.3 ? { bottom: span[0], top: span[1] } : {},
                ),
            );
        context.addSight([x + nx * out * 0.5, z + nz * out * 0.5], half);
        return true;
    }
    return false;
};

/** Water animals, cast, drifting where the pool is: a heron wading, a carp turned on its side, a swan, a whale far too small. */
const drownedAnimals = (context: ChunkContext, random: SeededRandom): boolean => {
    const water = widestWater(context);
    if (!water) return false;

    let placed = 0;
    for (let item = 0; item < random.integer(1, 3); item++) {
        const { species, pose } = pickAnimal(random, waterAnimals);
        const scale = species === 'whale' ? random.range(0.25, 0.4) : random.range(0.8, 1.1);
        const { half, height } = animalExtent(species, pose);
        const radius = Math.max(...half) * scale + 0.2;
        const position = pointInWater(context, water, random, radius);
        const reach = { bottom: water.height, top: worldConfig.waterLevel + 1 };
        if (!position || !context.isFloorClear(position, radius * 1.2, reach, water.height)) continue;

        addAnimal(
            context,
            {
                position,
                turns: randomTurns(random),
                elevation: worldConfig.waterLevel - height * scale * random.range(0.25, 0.5),
                pose: { yaw: random.range(-1, 1), pitch: random.range(-0.15, 0.15), roll: random.range(-0.3, 0.3) },
            },
            { species, pose, material: random.pick(beastStoneIn(context)), scale },
        );
        placed++;
    }
    return placed > 0;
};

/** Plinths in a row with nothing on them but what was left: a pair of feet, rubble, a cloth, a wreath. */
const emptyPlinths = (context: ChunkContext, random: SeededRandom): boolean => {
    const count = random.integer(2, 4);
    const turns = randomTurns(random);
    const spacing = 1.2;
    const center = claimFreeSpot(context, random, halfOf([count * spacing, 0.9], turns, false), { clearance: 0.7 });
    if (!center) return false;

    const material = random.pick(['marbleWhite', 'basalt', 'concrete', 'sandstone'] as const);
    context.withFrame({ position: center, turns }, () => {
        for (let plinth = 0; plinth < count; plinth++)
            addEmptyPlinth(
                context,
                { position: [(plinth - (count - 1) / 2) * spacing, 0], turns: 0 },
                {
                    material,
                    remains: random.pick<PlinthRemains>(['none', 'feet', 'rubble', 'cloth', 'wreath', 'urn', 'sandal']),
                },
            );
    });
    return true;
};

/** A twisted column, a cube bored three ways, two rings linked: a sculptor's form with no subject. */
const strangeForm = (context: ChunkContext, random: SeededRandom): boolean => {
    const piece = pieceOf(context, random, 'abstractForm');
    return piece ? placePiece(context, random, piece, { averted: random.chance(0.3) }) : false;
};

/** A hall of statues set along the walls where there should be none. */
const hallOfStatues = (context: ChunkContext, random: SeededRandom): boolean =>
    linePlinths(context, random, random.integer(2, 3), random.chance(0.15) ? 'large' : 'small') > 1;

/** A statue and a standing mirror set to face each other, a step apart. */
const mirrorStatue = (context: ChunkContext, random: SeededRandom): boolean => {
    const piece = pieceOf(context, random, random.chance(0.5) ? 'statue' : 'animal');
    if (!piece || piece.half[0] > 0.9 || piece.half[1] > 0.9) return false;

    const turns = randomTurns(random);
    const gap = piece.half[1] + 0.55;
    const center = claimFreeSpot(context, random, halfOf([1.6, gap * 2 + 0.6], turns, false), { clearance: 0.7 });
    if (!center) return false;

    context.withFrame({ position: center, turns }, () => {
        piece.draw({ position: [0, -gap / 2 + 0.1], turns: 0 });
        addStandingMirror(context, { position: [0, gap / 2 + 0.3], turns: 2 });
    });
    return true;
};

/** Easels in a row, every canvas a different picture, all turned to the same wall. */
const easels = (context: ChunkContext, random: SeededRandom): boolean => easelRow(context, random);

/**
 * Two to four easels in a row, each with a painting of `subject`, or of any subject where none is given, on
 * free floor kept `room` clear.
 */
export const easelRow = (
    context: ChunkContext,
    random: SeededRandom,
    subject?: PaintingSubject,
    room: FreeSpotOptions = { clearance: 0.7 },
): boolean => {
    const count = random.integer(2, 4);
    const turns = randomTurns(random);
    const center = claimFreeSpot(context, random, halfOf([count * 1.1, 1.2], turns, false), room);
    if (!center) return false;

    context.withFrame({ position: center, turns }, () => {
        for (let easel = 0; easel < count; easel++)
            addEasel(
                context,
                { position: [(easel - (count - 1) / 2) * 1.1, 0], turns: 0, pose: { yaw: random.range(-0.12, 0.12) } },
                subject ?? random.pick(paintingSubjects),
            );
    });
    return true;
};

/** Birds cast in metal hung at different heights from fine cables out of the ceiling, turning slowly if the air moves. */
const birdMobile = (context: ChunkContext, random: SeededRandom): boolean => {
    if (!flatCeilingZones.includes(context.info.record.zone) || context.ceilingHeight < 2.8) return false;

    const center = claimFreeSpot(context, random, [0.95, 0.95], { clearance: 0.2 });
    if (!center || !isCeilingClear(context, rectAround(center, 1.1, 1.1))) return false;

    const count = random.integer(4, 6);
    const material = random.pick(['bronze', 'chrome', 'plasterCast', 'porcelain', 'pewter'] as const);
    const top = context.ceilingHeight;
    context.withFrame({ position: center, turns: 0 }, () => {
        for (let bird = 0; bird < count; bird++) {
            const species = random.pick<AnimalSpecies>(['owl', 'swan', 'heron', 'owl', 'hare', 'carp']);
            const { height } = animalExtent(species, 'standing');
            const scale = random.range(0.28, 0.45);
            const angle = (bird / count) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = random.range(0.2, 0.8);
            const [x, z] = polarOffset(angle, reach);
            const y = random.range(1.9, top - 0.6 - height * scale);
            context.withFrame(
                {
                    position: [x, z],
                    turns: 0,
                    elevation: y,
                    pose: { scale, yaw: random.range(-3, 3), roll: random.range(-0.2, 0.2) },
                },
                () =>
                    drawAnimal(
                        context.mesh,
                        species,
                        animalPoses[species].includes('standing') ? 'standing' : 'sitting',
                        material,
                    ),
            );
            context.mesh.tube('metalDark', [x, y + height * scale * 0.9, z], [x, top, z], 0.004, 4);
        }
    });
    return true;
};

/** Animals standing on one another's backs, as the town musicians do: a horse, a dog, a cat, an owl. */
const stackedAnimals = (context: ChunkContext, random: SeededRandom): boolean => {
    const base = random.pick<AnimalSpecies>(['horse', 'bull', 'bear', 'elephant', 'stag']);
    const tiers = random.pick<AnimalSpecies[]>([
        ['dog', 'cat', 'owl'],
        ['ram', 'hare'],
        ['dog', 'owl'],
        ['cat', 'owl', 'hare'],
    ]);
    const baseScale = random.range(0.75, 1);
    const stack: { species: AnimalSpecies; pose: AnimalPose; scale: number; y: number; z: number }[] = [];
    let [y, z, scale] = [0, 0, baseScale];
    for (const species of [base, ...tiers]) {
        const pose: AnimalPose = animalPoses[species].includes('standing') ? 'standing' : 'sitting';
        stack.push({ species, pose, scale, y, z });
        const [, seatY, seatZ] = animalSeat(species, pose);
        y += seatY * scale - 0.03;
        z += seatZ * scale;
        scale *= 0.62;
    }
    const top = stack[stack.length - 1];
    if (y + animalExtent(top.species, top.pose).height * top.scale > headroom(context) - 0.1) return false;

    const { half } = animalExtent(base, 'standing');
    const turns = randomTurns(random);
    const center = claimFreeSpot(
        context,
        random,
        halfOf([half[0] * 2 * baseScale + 0.3, half[1] * 2 * baseScale + 0.3], turns, false),
        {
            clearance: 0.8,
        },
    );
    if (!center) return false;

    const material = random.pick(beastStoneIn(context));
    context.withFrame({ position: center, turns }, () => {
        addAnimal(
            context,
            { position: [0, 0], turns: 0 },
            { species: base, pose: 'standing', material, modelled: true, scale: baseScale },
        );
        for (const tier of stack.slice(1))
            context.withFrame({ position: [0, tier.z], turns: 0, elevation: tier.y, pose: { scale: tier.scale } }, () =>
                drawAnimal(context.mesh, tier.species, tier.pose, material),
            );
    });
    return true;
};

/** A beast under a dust sheet: only the shape of a back, a neck and a head in folds of cloth. */
const veiledBeast = (context: ChunkContext, random: SeededRandom): boolean => {
    const { species, pose } = pickAnimal(random, bigBeasts);
    const { half, height } = animalExtent(species, pose, 'melting');
    if (height > headroom(context) - 0.1) return false;

    const turns = randomTurns(random);
    const position = claimFreeSpot(context, random, halfOf([half[0] * 2 + 0.3, half[1] * 2 + 0.3], turns, false));
    if (!position) return false;

    addAnimal(context, { position, turns }, { species, pose, material: 'linen', style: 'melting' });
    return true;
};

/** Someone kneeling by a dog or a horse lying down, a hand on its side, both cast in the same plaster. */
const mourningPet = (context: ChunkContext, random: SeededRandom): boolean => {
    const species = random.pick<AnimalSpecies>(['dog', 'dog', 'horse', 'cat', 'wolf']);
    const { half } = animalExtent(species, 'lying');
    const turns = randomTurns(random);
    const center = claimFreeSpot(context, random, halfOf([half[0] * 2 + 1.3, half[1] * 2 + 0.4], turns, false), {
        clearance: 0.7,
    });
    if (!center) return false;

    const material = random.pick(['plasterCast', 'plasterCast', 'marbleStatuary', 'bronze'] as const);
    context.withFrame({ position: center, turns }, () => {
        addAnimal(context, { position: [-0.3, 0], turns: 0 }, { species, pose: 'lying', material });
        addFigure(
            context,
            { position: [half[0] + 0.45, 0.05], turns: 3 },
            { pose: random.pick(['kneeling', 'huddled', 'mourning'] as const), material },
        );
    });
    return true;
};

type Oddity = {
    /** Relative odds in a given room; 0 when it cannot happen there. */
    weight: (context: ChunkContext) => number;
    /** Puts it in the room, drawing from `random`; false when it found no place. */
    place: (context: ChunkContext, random: SeededRandom) => boolean;
};

/**
 * Odds that fall to nothing in a room already near its triangle budget: for oddities that set down several
 * sculptures at once, each as heavy as a room's furniture.
 */
const unlessCrowded =
    (weight: (context: ChunkContext) => number) =>
    (context: ChunkContext): number =>
        context.mesh.layoutTriangles > 26_000 ? 0 : weight(context);

const oddities = {
    strayObject: { weight: () => 5, place: strayObject },
    invertedRoom: {
        weight: (context) =>
            isIndoor(context) && flatCeilingZones.includes(context.info.record.zone) && context.ceilingHeight >= 2.55
                ? 2.4
                : 0,
        place: invertedRoom,
    },
    doorToNowhere: { weight: (context) => (context.waterFloors.length ? 4 : 2.6), place: doorToNowhere },
    stairToNowhere: { weight: (context) => (headroom(context) > 4.5 ? 1.6 : 0), place: stairToNowhere },
    floatingThing: {
        weight: ({ info: { record } }) =>
            !record.deadEnd && ['meadow', 'skyway', 'fallenSky'].includes(record.zone) ? 0 : 1.8,
        place: floatingThing,
    },
    impossibleSky: { weight: (context) => (isIndoor(context) ? 2.2 : 0), place: impossibleSky },
    tinyDoor: {
        weight: (context) => (bareWalledZones.includes(context.info.record.zone) ? 1.4 : 0),
        place: tinyDoor,
    },
    falseDoor: { weight: (context) => (isIndoor(context) ? 1.4 : 0), place: falseDoor },
    audience: { weight: () => 1.2, place: audience },
    curtain: { weight: (context) => (context.ceilingHeight > 3 || context.isOutdoor ? 1.2 : 0), place: curtain },
    drift: { weight: (context) => (context.waterFloors.length ? 3.5 : 0), place: drift },
    misplacedPool: {
        weight: (context) => (homeOf(context) === 'bath' || homeOf(context) === 'dream' ? 0 : 1.3),
        place: misplacedPool,
    },
    wrongScale: { weight: () => 1.3, place: wrongScale },
    strayChandelier: {
        weight: (context) => (homeOf(context) !== 'grand' && headroom(context) > 3.6 ? 1 : 0),
        place: strayChandelier,
    },
    endlessCable: { weight: (context) => (headroom(context) > 3.6 ? 0.9 : 0), place: endlessCable },
    sculpture: { weight: (context) => (headroom(context) > 2 ? 3.4 : 0), place: sculpture },
    colossus: {
        weight: (context) => (context.isOutdoor ? 2.8 : headroom(context) > 5 ? 2 : headroom(context) > 2.4 ? 1.1 : 0),
        place: colossus,
    },
    tableau: {
        weight: unlessCrowded((context) => (headroom(context) > 2.2 ? (context.isOutdoor ? 1.2 : 2.2) : 0)),
        place: tableau,
    },
    paintings: { weight: (context) => (context.isOutdoor ? 0.7 : 1.8), place: paintings },
    strayAnimal: { weight: (context) => (headroom(context) > 1.4 ? 3 : 0), place: strayAnimal },
    herd: { weight: unlessCrowded((context) => (headroom(context) > 1.8 ? 1.2 : 0)), place: herd },
    chimera: { weight: (context) => (headroom(context) > 2 ? 1.4 : 0), place: chimera },
    wrongScaleAnimal: { weight: () => 1.1, place: wrongScaleAnimal },
    animalAudience: { weight: unlessCrowded((context) => (headroom(context) > 1.6 ? 1 : 0)), place: animalAudience },
    metamorphosis: { weight: unlessCrowded((context) => (headroom(context) > 1.8 ? 1.4 : 0)), place: metamorphosis },
    beastInFloor: {
        weight: (context) => (context.isOutdoor ? 1.6 : headroom(context) > 2.4 ? 1 : 0),
        place: beastInFloor,
    },
    throughTheWall: {
        weight: (context) =>
            isIndoor(context) && !rockWalledZones.includes(context.info.record.zone) && headroom(context) > 2.4
                ? 1.6
                : 0,
        place: throughTheWall,
    },
    drownedAnimals: { weight: (context) => (context.waterFloors.length ? 3 : 0), place: drownedAnimals },
    emptyPlinths: { weight: (context) => (headroom(context) > 1.6 ? 1.2 : 0), place: emptyPlinths },
    strangeForm: { weight: (context) => (headroom(context) > 2 ? 1.6 : 0), place: strangeForm },
    hallOfStatues: { weight: unlessCrowded((context) => (headroom(context) > 2.3 ? 1.2 : 0)), place: hallOfStatues },
    mirrorStatue: { weight: (context) => (headroom(context) > 2.2 ? 1 : 0), place: mirrorStatue },
    easels: { weight: () => 0.9, place: easels },
    birdMobile: {
        weight: (context) => (isIndoor(context) && flatCeilingZones.includes(context.info.record.zone) ? 1.1 : 0),
        place: birdMobile,
    },
    stackedAnimals: { weight: unlessCrowded((context) => (headroom(context) > 2.8 ? 0.9 : 0)), place: stackedAnimals },
    veiledBeast: { weight: (context) => (headroom(context) > 1.6 ? 1 : 0), place: veiledBeast },
    mourningPet: { weight: () => 0.9, place: mourningPet },
} satisfies Record<string, Oddity>;

export type OddityId = keyof typeof oddities;

/** What each oddity stirs in whoever stops to look at it (see `design/dreamer.ts`). */
export const oddityTones = {
    strayObject: 'wondrous',
    invertedRoom: 'wondrous',
    doorToNowhere: 'sombre',
    stairToNowhere: 'sombre',
    floatingThing: 'wondrous',
    impossibleSky: 'tender',
    tinyDoor: 'wondrous',
    falseDoor: 'dreadful',
    audience: 'dreadful',
    curtain: 'dreadful',
    drift: 'sombre',
    misplacedPool: 'tender',
    wrongScale: 'wondrous',
    strayChandelier: 'wondrous',
    endlessCable: 'dreadful',
    sculpture: 'wondrous',
    colossus: 'wondrous',
    tableau: 'nostalgic',
    paintings: 'sombre',
    strayAnimal: 'wondrous',
    herd: 'wondrous',
    chimera: 'dreadful',
    wrongScaleAnimal: 'wondrous',
    animalAudience: 'wondrous',
    metamorphosis: 'wondrous',
    beastInFloor: 'dreadful',
    throughTheWall: 'dreadful',
    drownedAnimals: 'sombre',
    emptyPlinths: 'sombre',
    strangeForm: 'wondrous',
    hallOfStatues: 'wondrous',
    mirrorStatue: 'sombre',
    easels: 'sombre',
    birdMobile: 'tender',
    stackedAnimals: 'wondrous',
    veiledBeast: 'dreadful',
    mourningPet: 'tender',
} as const satisfies Record<OddityId, Tone>;

/**
 * Gives what an oddity just let in a tone: the sights it marked that have none take `tone`, and the lesser
 * sights of what it brought in take it whatever their own. Where it marked none, the floor it took becomes a
 * lesser sight, worth looking at though no seat turns to it, and where it took no floor, as a sky indoors or
 * things adrift in a pool, the middle of the room does.
 */
export const markSight = (
    context: ChunkContext,
    tone: Tone,
    motif: Motif,
    before: { sights: number; lesser: number; taken: number },
) => {
    const sights = context.sights.slice(before.sights);
    const lesser = context.lesserSights.slice(before.lesser);
    for (const sight of sights) {
        sight.tone ??= tone;
        sight.motif ??= motif;
    }
    // What the oddity brought in is worth a look for what it is there, not for what it would be elsewhere.
    for (const sight of lesser) {
        sight.tone = tone;
        sight.motif ??= motif;
    }
    if (sights.length || lesser.length || context.addLesserSightOverClaims(before.taken, tone, motif)) return;

    context.lesserSights.push({ position: [context.size / 2, context.size / 2], radius: 2, tone, motif });
};

/** How many sights and lesser sights `context` has marked, and how much floor it has claimed, so far. */
export const marksSoFar = (context: ChunkContext) => ({
    sights: context.sights.length,
    lesser: context.lesserSights.length,
    taken: context.placement.taken,
});

/** Lets oddity `id` into the room, marked as worth a look, where it finds room. Returns whether it did. */
export const letIn = (context: ChunkContext, random: SeededRandom, id: OddityId): boolean => {
    const before = marksSoFar(context);
    if (!oddities[id].place(context, random)) return false;

    markSight(context, oddityTones[id], { kind: 'oddity', id }, before);
    return true;
};

export const oddityIds = typedKeys(oddities);

/** How strange the wing around a chunk is, from 0 (plausible) to 1 (fraying), by slow noise over the world. */
const strangenessAt = (context: ChunkContext): number =>
    chunkStrangeness(context.info.worldSeed, context.info.coordinates);

export type OddityOptions = {
    /** Every room gets one, for tests and screenshots. */
    always?: boolean;
    /** Only this oddity, for checking it alone. */
    only?: OddityId;
};

/**
 * One pass at letting oddities into a room: draws by `odds` among those not yet `placed`, each once, until
 * `count` are placed or `attempts` run out, and adds each that found room to `placed`.
 */
const tryOddities = (
    context: ChunkContext,
    random: SeededRandom,
    odds: Partial<Record<OddityId, number>>,
    placed: OddityId[],
    { count, attempts }: { count: number; attempts: number },
): void => {
    const weights = { ...odds };
    for (const id of placed) weights[id] = 0;
    for (let attempt = 0; placed.length < count && attempt < attempts; attempt++) {
        if (!Object.values(weights).some((weight) => (weight ?? 0) > 0)) return;

        const id = random.weighted(weights);
        if (letIn(context, random, id)) placed.push(id);
        weights[id] = 0;
    }
};

/** Rooms nothing strange is let into: the way out, and the abyss, whose floor nobody ever sees. */
const keptPlain: ReadonlySet<ArchetypeId> = new Set(['exitDoor', 'seaAbyss']);

/**
 * Places whose emptiness is what they are, or whose strangeness is all their own, but at the end of a dead end, or where a
 * mood has a firm hold of them.
 */
const keptEmpty: ReadonlySet<ZoneId> = new Set(['sea', 'downs', 'swamp', 'desert']);

/**
 * Lets something strange into a finished room, now and then: an object from another place, a door to
 * nowhere, furniture on the ceiling, a sky indoors. Runs after the room's archetype and before its shell,
 * and only takes floor the room left free, so every opening stays reachable. A dreamy room lets more in, a
 * hopeful one fewer (see `design/moods.ts`), a bare wing fewer still (`fullness.ts`), and the way the dream was walked turns both how often and which
 * (`strangeningOf` in `design/dreamer.ts`). Returns what it let in.
 */
export const addOddities = (context: ChunkContext, options: OddityOptions = {}): OddityId[] => {
    const { coordinates, worldSeed, record } = context.info;
    if (keptPlain.has(record.archetype) || context.isHome || (coordinates.x === 0 && coordinates.z === 0)) return [];
    // The streets of home are as they are on any day, or nobody would notice what is missing.
    if (homeStreetsAt(worldSeed, coordinates) === 'leaving') return [];

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'oddity'));
    const dream = homeOf(context) === 'dream' ? oddityConfig.dreamBonus : 0;
    const moodFactor = record.mood ? moodConfig.traits[record.mood].strangeness : 1;
    const stranger = record.stranger ?? 1;
    const fullness = fullnessTraitsOf(context.info);
    const chance =
        (lerp(oddityConfig.chance[0], oddityConfig.chance[1], strangenessAt(context)) + dream) *
        moodFactor *
        stranger *
        fullness.oddities *
        (context.isOutdoor ? lerp(oddityConfig.underSky, 1, (record.hold ?? 0) ** 2) : 1);
    // A fear returned is built as strange as the last room of a dead end.
    const deadEnd = record.deadEnd === true || record.fear !== undefined;
    // Under the sky a room that has something of its own keeps to it: a second strange thing beside it is only clutter.
    const isKeptEmpty = keptEmpty.has(record.zone) && (record.hold ?? 0) < oddityConfig.fillsFrom;
    const isSpokenFor = isKeptEmpty || context.isSpokenFor;
    if (!options.always && !deadEnd && (isSpokenFor || !random.chance(chance))) return [];

    const odds: Partial<Record<OddityId, number>> = {};
    const held = (id: OddityId) =>
        (oddityTones[id] === record.held ? dreamerConfig.strangening.held.more : 1) * toneLean(record, oddityTones[id]);
    context.underLining(() => {
        for (const id of oddityIds)
            odds[id] =
                options.only && options.only !== id
                    ? 0
                    : oddities[id].weight(context) * held(id) * fitOf(context.info, id, context.isOutdoor);
    });
    const count = deadEnd ? oddityConfig.deadEnd : fullness.seconds && random.chance(oddityConfig.another) ? 2 : 1;
    const placed: OddityId[] = [];
    const { deadEndRounds, emptyRounds } = oddityConfig;
    const roundsLeft = (round: number) => round < (deadEnd ? (placed.length ? deadEndRounds : emptyRounds) : 1);
    context.underLining(() => {
        for (let round = 0; placed.length < count && roundsLeft(round); round++)
            tryOddities(context, random, odds, placed, { count, attempts: deadEnd ? oddityIds.length : 4 });
    });
    return placed;
};
