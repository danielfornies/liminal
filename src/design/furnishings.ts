import type { ChunkContext } from '../construction/ChunkContext';
import { addPlainChair } from '../construction/elements/surreal';
import { addArmchair, addLampTable, addUrn } from '../construction/props/grandProps';
import {
    addBirdcage,
    addBookcase,
    addCoatStand,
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
import { addBoxStack, addFilingCabinet, addWaterCooler } from '../construction/props/officeProps';
import { addPram, addRockingHorse } from '../construction/props/sculptureProps';
import { addBench, addLounger, addPlant } from '../construction/props/spaProps';
import type { SeededRandom } from '../shared/random';
import type { PropPlacement, Rect, Vec2 } from '../types/geometry';
import type { Side } from '../types/world';
import { claimAgainstRoomWall, claimFreeSpot, turnsToward } from './archetypes/recipes';

/**
 * Furniture chosen piece by piece from a pool, so no two rooms of a kind are furnished alike: a wardrobe
 * in one hotel room and a television in the next, a sofa dumped on one street corner and a piano on another.
 */

/** A piece of furniture: its footprint (width along its x, depth along its z) and how to set it down. */
type Furnishing = { size: Vec2; draw: (context: ChunkContext, placement: PropPlacement) => void };

const pieces = {
    sofa: {
        size: [2, 0.95],
        draw: (context, placement) =>
            addSofa(context, placement, context.random.pick(['fabric', 'velvet', 'damask', 'fabricDark'] as const)),
    },
    armchair: {
        size: [0.9, 0.9],
        draw: (context, placement) =>
            addArmchair(context, placement, context.random.pick(['velvet', 'damask', 'fabric'] as const)),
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
        draw: (context, placement) => addTelevision(context, placement, context.random.chance(0.3)),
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
} satisfies Record<string, Furnishing>;

export type FurnishingId = keyof typeof pieces;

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
    },
    /** The baths and their service rooms. */
    baths: { plant: 3, bench: 2, lounger: 1.5, wheelchair: 0.6, ironBed: 0.5, coatStand: 0.8, mirror: 0.8, chair: 1 },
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
    },
} satisfies Record<string, Partial<Record<FurnishingId, number>>>;

export type FurnishingPool = keyof typeof furnishingPools;

const pickFrom = (random: SeededRandom, pool: FurnishingPool): FurnishingId =>
    random.weighted<FurnishingId>(furnishingPools[pool]);

/**
 * Up to `count` pieces from `pool` on free floor about the room, each facing roughly towards its middle,
 * listing a little when `neglected`. Returns how many went in.
 */
export const furnishFreely = (
    context: ChunkContext,
    random: SeededRandom,
    pool: FurnishingPool,
    count: number,
    options: { neglected?: boolean; clearance?: number } = {},
): number => {
    let placed = 0;
    for (let attempt = 0; attempt < count * 2 && placed < count; attempt++) {
        const piece = pieces[pickFrom(random, pool)];
        const radius = Math.hypot(...piece.size) / 2;
        const position = claimFreeSpot(context, random, [radius, radius], { clearance: options.clearance ?? 0.6 });
        if (!position) continue;

        const middle = context.size / 2;
        const turns = turnsToward([middle - position[0], middle - position[1]]);
        const yaw = random.range(-0.35, 0.35);
        const pose = options.neglected && random.chance(0.3) ? { yaw, roll: random.range(-0.06, 0.06) } : { yaw };
        piece.draw(context, { position, turns, pose });
        placed++;
    }
    return placed;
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
    const piece = pieces[pickFrom(random, pool)];
    const placement = claimAgainstRoomWall(context, room, side, piece.size, piece.size[1] / 2, offset);
    if (!placement) return false;
    piece.draw(context, placement);
    return true;
};
