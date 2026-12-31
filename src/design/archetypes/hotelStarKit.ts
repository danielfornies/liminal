import type { ChunkContext } from '../../construction/ChunkContext';
import { leftDoor, type RoomDoorLook } from '../../construction/elements/doors';
import { addBulb, addTubeLight, type FixtureState } from '../../construction/elements/lighting';
import { addRoomNumber, starsOf } from '../../construction/elements/roomNumbers';
import { type FloorPlan, planWallHalf, spaces } from '../../construction/floorPlan';
import { addTrashBags } from '../../construction/props/cityProps';
import { addFlushLight, addRoomTray } from '../../construction/props/grandProps';
import type { BathFittings } from '../../construction/props/guestProps';
import { addMattress } from '../../construction/props/sculptureProps';
import { addMopBucket, addWetFloorSign } from '../../construction/props/serviceProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { onAxis } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { Door } from '../../types/doors';
import type { Axis, PropPlacement, Vec2 } from '../../types/geometry';
import { hotelHorrorConfig, hotelHorrorOf } from '../hotelHorrors';
import type { HotelStars } from '../hotelStars';
import { type CellularRoom, interiorWallHalfThickness } from './recipes';

/** What a hotel can afford, by its stars. */
type StarLook = {
    /** How the doors of its rooms are found. */
    doors: { shut: number; ajar: number; open: number };
    /** The runner down its corridors, if it has one. */
    runner?: MaterialKey;
    lamps: { flickering: number; dead: number };
    /** What its lamps give, against an ordinary hotel's. */
    brightness: number;
    /** What its armchairs are covered in, all alike in a room. */
    covers: readonly MaterialKey[];
    /** The wood or the metal of its columns, desks and frames. */
    trim: MaterialKey;
};

const starLooks: Record<HotelStars, StarLook> = {
    1: {
        doors: { shut: 3.5, ajar: 3.5, open: 2 },
        lamps: { flickering: 0.28, dead: 0.34 },
        brightness: 0.75,
        covers: ['fabricDark', 'linen'],
        trim: 'hotelDarkPly',
    },
    2: {
        doors: { shut: 5, ajar: 2.5, open: 2 },
        lamps: { flickering: 0.1, dead: 0.16 },
        brightness: 0.9,
        covers: ['fabric', 'grandLeather'],
        trim: 'hotelBrownPly',
    },
    3: {
        doors: { shut: 4.5, ajar: 2.5, open: 3 },
        runner: 'velvet',
        lamps: { flickering: 0.04, dead: 0.1 },
        brightness: 1,
        covers: ['grandVelvetGreen', 'grandLeather'],
        trim: 'hotelDoorOak',
    },
    4: {
        doors: { shut: 4.5, ajar: 2.5, open: 3 },
        runner: 'velvet',
        lamps: { flickering: 0.04, dead: 0.1 },
        brightness: 1.1,
        covers: ['velvet', 'grandVelvetBlue', 'grandLeather'],
        trim: 'hotelDoorWalnut',
    },
    5: {
        doors: { shut: 8, ajar: 1, open: 2 },
        runner: 'velvet',
        lamps: { flickering: 0, dead: 0 },
        brightness: 0.95,
        covers: ['grandVelvetGreen', 'velvet', 'grandVelvetBlue'],
        trim: 'marbleBlack',
    },
};

/** What the doors of a storey are of, by the finish it is done out in (`zones/grand.ts`). */
const doorWoods: readonly MaterialKey[] = [
    'hotelDoorMahogany',
    'hotelDoorOak',
    'hotelDoorWalnut',
    'hotelDoorBlack',
    'hotelDoorMahogany',
    'hotelDoorBlack',
    'hotelDoorChipped',
    'hotelDoorChipped',
    'hotelDoorTeak',
    'hotelDoorWalnut',
    'hotelDoorWalnut',
    'hotelDoorScabbed',
    'hotelDoorScorched',
];

/** What the hotel round a room can afford, how its doors are made, and what is wrong with it (`design/hotelHorrors.ts`). */
export const starLookOf = (context: ChunkContext) => {
    const stars = starsOf(context);
    const door = {
        style: 'panel',
        paint: context.info.record.zone === 'hotel' ? doorWoods[context.info.record.finish ?? 0] : 'woodPanel',
    } as const satisfies Pick<Door, 'style' | 'paint'>;
    const horror = hotelHorrorOf(context.info);
    const { lamps, doors } = horror ? hotelHorrorConfig.looks[horror] : starLooks[stars];
    return { ...starLooks[stars], lamps, doors, stars, door, horror };
};

/** What a bathroom is done out in, its walls tiled as high as `top`, and what its fittings are. */
type BathLook = { floor: MaterialKey; wall: MaterialKey; top: number; fittings: BathFittings };

const bathLooks: Record<Exclude<HotelStars, 5>, BathLook> = {
    1: {
        floor: 'hotelGrimyFloor',
        wall: 'hotelGrimyTile',
        top: 1.5,
        fittings: { ware: 'hotelStainedWare', metal: 'metalRust', curtain: 'plasticBeige' },
    },
    2: {
        floor: 'hotelBrownMosaic',
        wall: 'hotelTanTile',
        top: 1.5,
        fittings: { ware: 'hotelAvocadoWare', metal: 'chrome', curtain: 'plasticWhite' },
    },
    3: { floor: 'spaFloor', wall: 'spaWall', top: 1.5, fittings: { ware: 'porcelain', metal: 'brass' } },
    4: { floor: 'checkerFloor', wall: 'whiteSubway', top: 1.8, fittings: { ware: 'porcelain', metal: 'brass' } },
};

/** The stone or the tile of the best bathrooms, by the storey's finish: ivory, emerald, or black and silver for the rest. */
const bestBath = (finish = 0): Pick<BathLook, 'floor' | 'wall'> => {
    if (finish === 9) return { floor: 'marbleChecker', wall: 'marbleWhite' };
    return finish === 10
        ? { floor: 'marbleWhite', wall: 'emeraldTile' }
        : { floor: 'marbleWhite', wall: 'marbleBlack' };
};

/** How the bathrooms of the hotel round a room are done: mould and rust, avocado and tan, plain tile, or marble and gold. */
export const bathLookOf = (context: ChunkContext): BathLook => {
    const stars = starsOf(context);
    if (stars !== 5) return bathLooks[stars];

    return {
        ...bestBath(context.info.record.finish),
        top: 2.3,
        fittings: { ware: 'porcelain', metal: 'gold', curtain: 'linen' },
    };
};

/** A stream of its own for what the stars of a hotel add to a room, so that nothing else in it changes. */
export const starRandom = ({ info }: ChunkContext, salt: string): SeededRandom =>
    new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'hotel stars', salt));

/** A ceiling lamp of a hotel: a bare tube along `axis` in the worst, or a bare red bulb, and a brass dish in the rest. */
export const addHotelLamp = (
    context: ChunkContext,
    point: Vec2,
    axis: Axis,
    state: FixtureState,
    candela = 6,
): void => {
    const { stars, brightness, horror } = starLookOf(context);
    if (horror === 'redLit') {
        const top = context.ceilingHeight;
        addBulb(context, [point[0], top - 0.62, point[1]], { material: 'signalRed', state, candela: 7, cableTop: top });
    } else if (stars === 1) addTubeLight(context, point, axis, state);
    else if (state !== 'dead')
        addFlushLight(context, point, candela * brightness * (state === 'flickering' ? 0.65 : 1));
    else if (stars === 2) addFlushLight(context, point, 0);
};

/** A guest room's door as it is found: in the best hotels nearly always shut, in the worst often not. */
export const starDoor = (context: ChunkContext, random: SeededRandom): RoomDoorLook => {
    const { door, doors, horror } = starLookOf(context);
    const look = { ...leftDoor(random, door.style, doors), paint: door.paint };
    // All of them, by exactly as much.
    return horror === 'audience' ? { ...look, initial: 0.16 } : look;
};

/** How far past a doorway's casing the middle of its number hangs. */
const besideDoor = 0.25;
const numberHeight = 1.55;

/** Numbers a doorway in a wall along `axis` at `at`, from the side of it that faces the corridor (`facing`), on whichever hand has wall for it. */
const numberDoorway = (
    context: ChunkContext,
    { axis, at, span, height }: { axis: Axis; at: number; span: Vec2; height: number },
    facing: 1 | -1,
    hasWall: (along: number) => boolean,
    { half = planWallHalf, elevation = 0 }: { half?: number; elevation?: number } = {},
): void => {
    const face = at + facing * half;
    const beside = [span[1] + besideDoor, span[0] - besideDoor].find(hasWall);
    const along = beside ?? middleOfSpan(span);
    const up = beside === undefined ? height + 0.19 : numberHeight;
    addRoomNumber(
        context,
        {
            centre: axis === 'x' ? [along, up, face] : [face, up, along],
            normal: axis === 'x' ? [0, 0, facing] : [facing, 0, 0],
        },
        { axis, along: middleOfSpan(span), isOdd: facing > 0, elevation },
    );
};

/** Numbers every door of `plan` that leads off a corridor. */
export const numberPlanDoors = (context: ChunkContext, plan: FloorPlan): void => {
    for (const door of plan.doors) {
        const corridorAt = door.spaces.indexOf(spaces.corridor);
        const room = door.spaces[1 - corridorAt];
        if (corridorAt < 0 || room <= 0) continue;

        const facing = corridorAt === 1 ? 1 : -1;
        const { axis, at } = door;
        const spaceAt = (along: number, across: number) => plan.grid.spaceAt(onAxis(axis, along, across));
        const hasWall = (along: number) =>
            [-0.2, 0.2].every(
                (aside) =>
                    spaceAt(along + aside, at + facing * 0.2) === spaces.corridor &&
                    spaceAt(along + aside, at - facing * 0.2) !== spaces.corridor,
            );
        numberDoorway(context, door, facing, hasWall);
    }
};

/** Numbers the doors of the rooms down a straight corridor. */
export const numberRooms = (context: ChunkContext, rooms: readonly CellularRoom[]): void => {
    const doorways = rooms.flatMap(({ doorway }) => doorway ?? []);
    for (const doorway of doorways) {
        const others = doorways.filter(({ at }) => at === doorway.at);
        const hasWall = (along: number) =>
            along > 0.3 &&
            along < context.size - 0.3 &&
            others.every(({ span }) => along < span[0] - 0.22 || along > span[1] + 0.22);
        numberDoorway(context, doorway, doorway.into === 1 ? -1 : 1, hasWall, { half: interiorWallHalfThickness });
    }
};

/**
 * What lies about in the corridors of the worst hotels, one thing at `placement`, its back to the wall: a mattress dragged
 * out, rubbish, a bucket under a leak, a tray nobody fetched.
 */
export const leaveInCorridor = (context: ChunkContext, random: SeededRandom, placement: PropPlacement): void => {
    const thing = random.weighted({ mattress: 1.4, bags: 1.4, bucket: 1, sign: 0.7, tray: 1.4 });
    context.withRandom(random, () => {
        if (thing === 'mattress') addMattress(context, placement);
        else if (thing === 'bags') addTrashBags(context, placement);
        else if (thing === 'bucket') addMopBucket(context, placement);
        else if (thing === 'sign') addWetFloorSign(context, placement);
        else addRoomTray(context, placement);
    });
};
