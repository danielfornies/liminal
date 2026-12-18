import type { ChunkContext } from '../construction/ChunkContext';
import { addPlainChair } from '../construction/elements/surreal';
import { addArmchair, addLampTable, addUrn } from '../construction/props/grandProps';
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
import type { SeededRandom } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../types/geometry';
import type { Side } from '../types/world';
import { claimAgainstRoomWall, claimFreeSpot } from './archetypes/recipes';
import { againstAWall, placeSeat, turnsToMiddle } from './seating';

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
} satisfies Record<string, Furnishing>;

export type FurnishingId = keyof typeof pieces;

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
};

/** The order pieces go in: what stands against the walls and about the floor first, then the seats facing them. */
const roleOrder: Record<Role, number> = { wall: 0, free: 1, seat: 2 };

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
} satisfies Record<string, Partial<Record<FurnishingId, number>>>;

export type FurnishingPool = keyof typeof furnishingPools;

const pickFrom = (random: SeededRandom, pool: FurnishingPool): FurnishingId =>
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
 * Up to `count` pieces from `pool` about the room, each where it belongs: cabinets and beds against the
 * walls, seats looking at the water, a statue, a television or into the room from a wall, the rest on free
 * floor. Indoors an easy chair may get a lamp beside it. Listing a little when `neglected`. Returns how
 * many went in.
 */
export const furnishFreely = (
    context: ChunkContext,
    random: SeededRandom,
    pool: FurnishingPool,
    count: number,
    options: { neglected?: boolean; clearance?: number } = {},
): number => {
    const clearance = options.clearance ?? 0.6;
    const wanted = Array.from({ length: count }, () => pickFrom(random, pool)).sort(
        (a, b) => roleOrder[roles[a]] - roleOrder[roles[b]],
    );
    const spares = Array.from({ length: count }, () => pickFrom(random, pool));
    let placed = 0;
    for (const id of [...wanted, ...spares]) {
        if (placed >= count) break;
        const piece = pieces[id];
        const found = placeFor(context, random, roles[id], piece.size, clearance);
        if (!found) continue;
        const placement = settled(random, found, roles[id], piece.size);

        const pose =
            options.neglected && random.chance(0.3)
                ? { yaw: (placement.pose?.yaw ?? 0) + random.range(-0.25, 0.25), roll: random.range(-0.06, 0.06) }
                : placement.pose;
        piece.draw(context, { ...placement, pose });
        if ((id === 'armchair' || id === 'sofa' || id === 'rockingChair') && !context.isOutdoor && random.chance(0.45))
            besideSeat(context, random, placement, piece.size);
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
    const id = pickFrom(random, pool);
    const piece = pieces[id];
    const placement = claimAgainstRoomWall(context, room, side, piece.size, piece.size[1] / 2, offset);
    if (!placement) return false;
    piece.draw(context, settled(random, placement, roles[id] === 'free' ? 'free' : 'wall', piece.size));
    return true;
};
