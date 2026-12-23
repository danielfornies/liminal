import type { ChunkContext } from '../construction/ChunkContext';
import { addFoodCourtTable } from '../construction/props/arcadeProps';
import { addBoneHeap, addFallenSlab, drawCandle } from '../construction/props/catacombProps';
import {
    addArcadeCabinet,
    addArcadeStool,
    addCafeChair,
    addCrateStack,
    addTrafficCones,
    addTrashBags,
    neonColors,
} from '../construction/props/cityProps';
import { addPopcornCart, fairStripes } from '../construction/props/fairProps';
import { addPumpkins, addWheelbarrow } from '../construction/props/farmProps';
import {
    addBoughs,
    addFallenLog,
    addFern,
    addStones,
    addStump,
    addToadstools,
} from '../construction/props/forestProps';
import { addGalleryBench } from '../construction/props/galleryProps';
import { addGiltChair, addLuggageCart, addRoomTray, addServiceTrolley } from '../construction/props/grandProps';
import { addGraveLantern } from '../construction/props/graveProps';
import { addSunflower } from '../construction/props/heavenProps';
import { addBonePile, addIronBrazier } from '../construction/props/hellProps';
import { addSuitcases } from '../construction/props/homeProps';
import {
    addBoxStack,
    addMailTrolley,
    addOfficeChair,
    addPaperSpill,
    addStackedChairs,
    addWasteBin,
} from '../construction/props/officeProps';
import { addDrum, addLotChair, addTyres } from '../construction/props/outdoorProps';
import { addNavePew, addRubbleHeap, addVotiveRack } from '../construction/props/sacredProps';
import { addBucket, addVihta, addWoodenTub } from '../construction/props/saunaProps';
import { addGymBench, addGymMats, addToyBlocks } from '../construction/props/schoolProps';
import {
    addCleaningTrolley,
    addLaundryCart,
    addMopBucket,
    addServiceDrum,
    addWetFloorSign,
} from '../construction/props/serviceProps';
import {
    addLounger,
    addPlant,
    addPoolToy,
    addRockPile,
    addSpaStool,
    addStoneLantern,
    addTowelStand,
} from '../construction/props/spaProps';
import { addMattressTower, addTrolley } from '../construction/props/storeProps';
import { addSled, addSnowshoes } from '../construction/props/winterProps';
import { SeededRandom } from '../shared/random';
import type { PropPlacement, Vec2 } from '../types/geometry';

/** Somebody's thing, out of its place: the half of the floor it stands on, and what sets it down. */
export type Stray = {
    half: Vec2;
    place: (context: ChunkContext, placement: PropPlacement, random: SeededRandom) => void;
};

/** What each place leaves lying about, small enough to turn up next door. */
export const strays = {
    lounger: { half: [0.4, 1], place: addLounger },
    towelStand: { half: [0.4, 0.4], place: addTowelStand },
    spaStool: { half: [0.25, 0.25], place: addSpaStool },
    pottedPlant: { half: [0.4, 0.4], place: (context, at, random) => addPlant(context, at, random.range(0.8, 1.5)) },
    poolRing: { half: [0.5, 0.5], place: (context, at) => addPoolToy(context, at, 'ring') },
    beachBall: { half: [0.2, 0.2], place: (context, at) => addPoolToy(context, at, 'ball') },
    kickboard: { half: [0.3, 0.3], place: (context, at) => addPoolToy(context, at, 'kickboard') },
    stoneLantern: { half: [0.35, 0.35], place: addStoneLantern },
    rockPile: { half: [0.6, 0.6], place: (context, at, random) => addRockPile(context, at, random.range(0.5, 0.8)) },
    bucket: { half: [0.2, 0.2], place: addBucket },
    sled: { half: [0.45, 1.1], place: (context, at, random) => addSled(context, at, random.chance(0.5)) },
    snowshoes: { half: [0.35, 0.25], place: (context, at) => addSnowshoes(context, at) },
    vihta: { half: [0.3, 0.3], place: (context, at) => addVihta(context, at, false) },
    woodenTub: { half: [0.5, 0.5], place: (context, at) => addWoodenTub(context, at, 0.45) },
    mopBucket: { half: [0.35, 0.35], place: addMopBucket },
    wetFloorSign: { half: [0.25, 0.25], place: addWetFloorSign },
    cleaningTrolley: { half: [0.6, 0.6], place: addCleaningTrolley },
    laundryCart: {
        half: [0.6, 0.6],
        place: (context, at, random) => addLaundryCart(context, at, random.pick(['bin', 'cage'] as const)),
    },
    serviceDrum: { half: [0.35, 0.35], place: addServiceDrum },
    officeChair: { half: [0.4, 0.4], place: (context, at) => addOfficeChair(context, at) },
    paperSpill: { half: [0.5, 0.5], place: addPaperSpill },
    boxStack: { half: [0.5, 0.5], place: (context, at) => addBoxStack(context, at) },
    wasteBin: { half: [0.22, 0.22], place: addWasteBin },
    mailTrolley: { half: [0.5, 0.5], place: addMailTrolley },
    stackedChairs: {
        half: [0.4, 0.4],
        place: (context, at, random) => addStackedChairs(context, at, random.integer(3, 7)),
    },
    gymBench: { half: [1.2, 0.3], place: (context, at) => addGymBench(context, at) },
    gymMats: { half: [1, 0.7], place: (context, at, random) => addGymMats(context, at, random.integer(1, 4)) },
    toyBlocks: { half: [0.4, 0.4], place: addToyBlocks },
    luggageCart: { half: [0.65, 0.65], place: addLuggageCart },
    roomTray: { half: [0.35, 0.35], place: addRoomTray },
    serviceTrolley: { half: [0.6, 0.6], place: addServiceTrolley },
    suitcases: { half: [0.5, 0.5], place: addSuitcases },
    giltChair: { half: [0.35, 0.35], place: (context, at, random) => addGiltChair(context, at, random.chance(0.35)) },
    shopTrolley: { half: [0.6, 0.6], place: (context, at, random) => addTrolley(context, at, random.chance(0.4)) },
    mattresses: {
        half: [1.05, 1.05],
        place: (context, at, random) => addMattressTower(context, at, random.integer(2, 5)),
    },
    trafficCones: { half: [0.5, 0.5], place: addTrafficCones },
    tyres: { half: [0.6, 0.6], place: addTyres },
    oilDrum: { half: [0.35, 0.35], place: addDrum },
    cabinet: {
        half: [0.45, 0.55],
        place: (context, at, random) =>
            addArcadeCabinet(context, at, random.pick(neonColors), { isOn: random.chance(0.6), castsLight: true }),
    },
    arcadeStool: { half: [0.22, 0.22], place: addArcadeStool },
    foodTable: { half: [0.8, 0.8], place: addFoodCourtTable },
    trashBags: { half: [0.6, 0.6], place: addTrashBags },
    crates: { half: [0.6, 0.6], place: addCrateStack },
    cafeChair: { half: [0.3, 0.3], place: addCafeChair },
    lotChair: { half: [0.35, 0.35], place: addLotChair },
    popcornCart: {
        half: [0.8, 0.8],
        place: (context, at, random) =>
            addPopcornCart(context, at, { stripe: random.pick(fairStripes), lights: 'bulbs' }),
    },
    pew: { half: [1.2, 0.4], place: (context, at) => addNavePew(context, at, 2) },
    votives: { half: [0.45, 0.45], place: addVotiveRack },
    candles: {
        half: [0.3, 0.3],
        place: (context, at, random) =>
            context.withFrame({ ...at, decay: 'whole' }, () => {
                for (let candle = random.integer(3, 8); candle > 0; candle--)
                    drawCandle(
                        context,
                        [random.range(-0.25, 0.25), 0, random.range(-0.25, 0.25)],
                        candle === 1 && random.chance(0.7),
                        random.range(0.03, 0.18),
                    );
            }),
    },
    rubble: {
        half: [0.6, 0.6],
        place: (context, { position }, random) => addRubbleHeap(context, position, random.range(0.35, 0.6)),
    },
    boneHeap: {
        half: [0.45, 0.45],
        place: (context, at, random) => addBoneHeap(context, at, random.range(0.25, 0.45)),
    },
    fallenSlab: { half: [0.6, 0.6], place: addFallenSlab },
    graveLantern: {
        half: [0.2, 0.2],
        place: (context, at, random) => addGraveLantern(context, at, random.chance(0.6)),
    },
    brazier: { half: [0.4, 0.4], place: addIronBrazier },
    bonePile: { half: [0.5, 0.5], place: (context, at, random) => addBonePile(context, at, random.range(0.3, 0.5)) },
    log: { half: [1.1, 0.4], place: (context, at, random) => addFallenLog(context, at, 1.8, random.range(0.12, 0.22)) },
    stump: { half: [0.4, 0.4], place: (context, at) => addStump(context, at, 0.25) },
    fern: { half: [0.35, 0.35], place: (context, at, random) => addFern(context, at, random.range(0.3, 0.65)) },
    toadstools: { half: [0.3, 0.3], place: addToadstools },
    stones: { half: [0.45, 0.45], place: addStones },
    boughs: { half: [0.7, 0.7], place: addBoughs },
    sunflower: { half: [0.2, 0.2], place: (context, at, random) => addSunflower(context, at, random.range(1.2, 2.1)) },
    pumpkins: { half: [0.6, 0.6], place: addPumpkins },
    wheelbarrow: { half: [0.8, 0.8], place: addWheelbarrow },
    galleryBench: { half: [0.8, 0.3], place: (context, at) => addGalleryBench(context, at, 1.4) },
} as const satisfies Record<string, Stray>;

export type StrayId = keyof typeof strays;
