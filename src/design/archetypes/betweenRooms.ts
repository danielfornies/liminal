import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBasement, type Basement } from '../../construction/elements/basement';
import { hangRoomDoor, leftDoor } from '../../construction/elements/doors';
import { addTubeLight } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addPuddle } from '../../construction/elements/puddles';
import {
    addBoneChandelier,
    addBoneHeap,
    addBoneStack,
    addCandelabra,
    addCryptPier,
    addFallenSlab,
    addSarcophagus,
    addSkullShelf,
} from '../../construction/props/catacombProps';
import { neonColors } from '../../construction/props/cityProps';
import {
    addDiscoFloor,
    addLaserFan,
    addLedWall,
    addMirrorBall,
    addMovingHead,
    addPartySmoke,
    addSpeakerStack,
    addVelvetRope,
} from '../../construction/props/clubProps';
import { addGallerySpot, addGuardChair, addStanchionRope, addWallLabel } from '../../construction/props/galleryProps';
import {
    addCandelabrum,
    addLedgerStone,
    addNavePew,
    addRubbleHeap,
    addVestmentPress,
    addVestmentRail,
} from '../../construction/props/sacredProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides, type ZoneId } from '../../types/world';
import { indoorStyle } from '../doors';
import { stairLookFor, stairOf } from '../stairLooks';
import { type Stray, type StrayId, strays } from '../strays';
import { zones } from '../zones';
import { cabinetRow, ceilingNeon } from './arcade';
import type { Archetype } from './archetype';
import { loungerRow } from './bathRecipes';
import { lowerCeiling } from './cityRecipes';
import { dancersIn } from './clubCrowd';
import { solidSpans } from './galleryKit';
import { scatter } from './grandKit';
import { darkFinish, glowFromBelow } from './nightRecipes';
import {
    type AxisFrame,
    alongHeading,
    alongIn,
    alongWall,
    anyWay,
    askew,
    axisFrame,
    frameTowards,
    nudged,
    preferredAxis,
    turnsToward,
} from './recipes';

/**
 * Rooms that are half one place and half the next, under a roof: the baths where the lamps go out, the sacristy
 * over the bones, the last of the arcade before the club, and another place shown as a work of art. Each runs
 * towards the place it leads into (`frameTowards`), and comes up most beside it (`design/meetings.ts`).
 */

/** How far a place has given way to the next at `along`: 0 up to `from`, 1 from `to` on. */
const givenWay = (along: number, [from, to]: Vec2): number => clamp((along - from) / (to - from), 0, 1);

/** The side of the small squares one tiling gives way to another by, in metres. */
const tileCell = 0.5;

/**
 * Tiles the room over in `tile` a few squares at a time, more of them the further along `frame` they lie, until
 * past the end of `dusk` there is nothing else: over its floor, and up its walls to `top`.
 */
const tileOver = (context: ChunkContext, frame: AxisFrame, dusk: Vec2, tile: MaterialKey, top: number): void => {
    const { mesh, random, size } = context;
    const turned = (point: Vec2) => random.chance(givenWay(alongIn(frame, point), dusk) ** 1.4);
    for (let x = 0; x < size; x += tileCell)
        for (let z = 0; z < size; z += tileCell) {
            const cell: Rect = { x0: x, z0: z, x1: x + tileCell, z1: z + tileCell };
            if (!turned([x + tileCell / 2, z + tileCell / 2])) continue;
            if (!context.floorHoles.some((hole) => rectsOverlap(hole, cell))) mesh.level(tile, cell, 0.004);
        }
    for (const side of sides)
        for (const [from, to] of solidSpans(context, side, 0.3))
            for (let along = from; along + tileCell <= to; along += tileCell)
                for (let height = 0.5; height + tileCell <= top; height += tileCell) {
                    const at = (step: number, rise: number): Vec3 =>
                        wallFacePoint(side, along + step * tileCell, height + rise * tileCell, 0.004);
                    const [x, , z] = at(0.5, 0);
                    if (turned([x, z])) mesh.quad(tile, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], wallFaceNormal(side));
                }
};

/** The pools down the middle of the darkening baths, each way of laying them from the lit end to the dark one. */
const duskPools = {
    /** One long pool, lit where it is entered, that nobody can see the far end of. */
    long: (context: ChunkContext, frame: AxisFrame, half: number) => {
        const pool = frame.rect([2.6, 13.4], [8 - half, 8 + half]);
        addPool(context, pool, {
            depth: context.random.range(1.5, 2.2),
            stepsFrom: frame.startSide,
            laneCount: context.random.pick([2, 3, 4]),
            underwaterLights: false,
            ...(context.random.chance(0.5) ? { finish: darkFinish } : {}),
        });
        glowFromBelow(context, frame.rect([3, 7], [8 - half, 8 + half]), 1);
    },
    /** A bright pool, and a dark one end to end with it. */
    pair: (context: ChunkContext, frame: AxisFrame, half: number) => {
        const shape = context.random.chance(0.5) ? 'varied' : undefined;
        const depth = context.random.range(1.3, 1.8);
        addPool(context, frame.rect([2.3, 7], [8 - half, 8 + half]), { depth, stepsFrom: frame.startSide, shape });
        const dark = frame.rect([9, 13.7], [8 - half, 8 + half]);
        addPool(context, dark, { depth, stepsFrom: frame.endSide, finish: darkFinish, underwaterLights: false, shape });
        if (context.random.chance(0.6)) glowFromBelow(context, dark, 1);
    },
    /** Three plunge pools in a row, each dimmer than the last. */
    plunges: (context: ChunkContext, frame: AxisFrame, half: number) => {
        for (const [index, along] of [3.4, 8, 12.6].entries())
            addPool(context, frame.rect([along - 1.4, along + 1.4], [8 - half * 0.8, 8 + half * 0.8]), {
                depth: 1.2 + index * 0.4,
                stepsFrom: frame.acrossSides[0],
                underwaterLights: index === 0,
                ...(index === 2 ? { finish: darkFinish } : {}),
            });
    },
    /** Two channels side by side with a walk between them, one lit and one gone dark already. */
    channels: (context: ChunkContext, frame: AxisFrame) => {
        const lit = context.random.pick([0, 1]);
        for (const [index, across] of [4.9, 11.1].entries())
            addPool(context, frame.rect([2.8, 13.2], [across - 1.2, across + 1.2]), {
                depth: 1.4,
                stepsFrom: frame.startSide,
                underwaterLights: index === lit,
                ...(index === lit ? {} : { finish: darkFinish }),
            });
    },
} as const;

/**
 * A bath hall where the lamps go out along its length: bright tile and lit water at one end, then dark tiles in ones
 * and twos among the pale, a lamp that stutters, and at the far end black tile and water that nobody has lit.
 */
const lightsOutBaths: Archetype = {
    zone: 'spa',
    label: 'Where the lamps go out',
    weight: 1.2,
    worksWalls: true,
    // The pools leave only a walk along the walls.
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const frame = frameTowards(context, ['nightPools']);
        const layout = random.pick(['long', 'pair', 'plunges', 'channels'] as const);
        const half = random.range(1.9, 2.7);
        duskPools[layout](context, frame, half);
        const dusk: Vec2 = [random.range(2.5, 5), random.range(10.5, 13)];
        tileOver(context, frame, dusk, 'nightTile', random.pick([2.5, 3.5, 4.5]));
        const lampAxis = random.pick(['x', 'z'] as const);
        for (const along of [1.8, 4.9, 8, 11.1, 14.2])
            for (const across of [3, 8, 13]) {
                const dark = givenWay(along, dusk);
                const state = random.chance(dark) ? 'dead' : random.chance(dark) ? 'flickering' : 'lit';
                addTubeLight(context, frame.point(along, across), lampAxis, state);
            }
        // Whoever came to lie down kept to the light.
        loungerRow(context, frame, 1.7, 1, [2.5, random.range(8, 11)]);
        loungerRow(context, frame, 14.3, -1, [2.5, random.range(7, 10)]);
        for (const id of ['towelStand', 'pottedPlant', 'spaStool', 'wetFloorSign'] as const)
            if (random.chance(0.5))
                scatter(context, 1, strays[id].half, (at) => strays[id].place(context, at, random), 0.4);
        for (let puddle = random.integer(1, 4); puddle > 0; puddle--)
            addPuddle(context, frame.point(random.range(9, 14.5), random.pick([1.8, 14.2])), [
                random.range(0.3, 0.8),
                random.range(0.25, 0.5),
            ]);
    },
};

/** Where bones and tombs may stand in the crypt under a sacristy: everywhere but the stair and its foot. */
const cryptFloor = (basement: Basement) => {
    const taken: Rect[] = [expandRect(basement.well, 0.5), expandRect(basement.foot, 0.9)];
    return (spot: Rect): boolean => {
        if (taken.some((rect) => rectsOverlap(rect, spot))) return false;

        taken.push(spot);
        return true;
    };
};

/** What the crypt under the sacristy keeps, which decides what stands between its piers. */
type CryptKind = 'ossuary' | 'tombs' | 'fallen';

/**
 * The crypt under the sacristy: cut stone round the foot of the stair, and further from it bones, first on shelves,
 * then in stacks, then in heaps.
 */
const fillCrypt = (context: ChunkContext, basement: Basement, height: number): void => {
    const { random, size } = context;
    const claim = cryptFloor(basement);
    const foot: Vec2 = [(basement.foot.x0 + basement.foot.x1) / 2, (basement.foot.z0 + basement.foot.z1) / 2];
    const depthIn = ([x, z]: Vec2): number => givenWay(Math.hypot(x - foot[0], z - foot[1]), [2.5, 9.5]);
    for (const x of [4, 8, 12])
        for (const z of [4, 8, 12])
            if (claim(rectAround([x, z], 0.55)))
                addCryptPier(context, [x, z], height, random.chance(depthIn([x, z])) ? 'boneStack' : 'cryptStone');
    const against: Record<Side, (along: number, out: number) => Vec2> = {
        n: (along, out) => [along, out],
        s: (along, out) => [along, size - out],
        w: (along, out) => [out, along],
        e: (along, out) => [size - out, along],
    };
    for (const side of sides) {
        const [nx, , nz] = wallFaceNormal(side);
        const turns = turnsToward([nx, nz]);
        for (const along of [2, 5, 8, 11, 14]) {
            const position = against[side](along, 0.45);
            const [halfX, halfZ] = turns % 2 ? [0.35, 1.2] : [1.2, 0.35];
            const bones = depthIn(position);
            if (!random.chance(0.35 + bones * 0.6) || !claim(rectAround(position, halfX, halfZ))) continue;

            if (random.chance(bones)) addBoneStack(context, { position, turns }, 2.2, random.range(0.9, 2.1));
            else if (random.chance(0.6)) addSkullShelf(context, { position, turns }, 2);
            else addFallenSlab(context, { position, turns });
        }
    }
    const kind: CryptKind = random.pick(['ossuary', 'tombs', 'fallen'] as const);
    let candles = 0;
    for (const x of [2.4, 6, 10, 13.6])
        for (const z of [2.4, 6, 10, 13.6]) {
            const at: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
            const roll = random.next();
            if (roll > 0.62 || !claim(rectAround(at, 0.75))) continue;

            if (roll < 0.2) addCandelabra(context, anyWay(random, at), candles++ < 5);
            else if (kind === 'tombs' && claim(rectAround(at, 0.7, 1.25)))
                addSarcophagus(context, { position: at, turns: 0 }, sarcophagusOf(random));
            else if (kind === 'fallen' && random.chance(0.6)) addRubbleHeap(context, at, random.range(0.4, 0.7));
            else addBoneHeap(context, anyWay(random, at), random.range(0.3, 0.6));
        }
    if (random.chance(0.6)) addBoneChandelier(context, [6, 10], { top: height, drop: 0.9, lit: true });
};

/** A tomb's lid: the dead carved on it, or plain and pushed a little aside. */
const sarcophagusOf = (random: ChunkContext['random']): Parameters<typeof addSarcophagus>[2] => ({
    effigy: random.chance(0.5),
    ajar: random.chance(0.35),
});

/** How a sacristy is furnished: vestments pressed flat, hung on rails, or cleared out for good. */
const sacristyFurniture = {
    presses: { press: 0.85, rails: 1, pews: 0 },
    wardrobe: { press: 0.35, rails: 4, pews: 0 },
    vestry: { press: 0.5, rails: 1, pews: 3 },
    cleared: { press: 0.25, rails: 1, pews: 1 },
} as const;

/**
 * A sacristy under a low ceiling: oak presses of vestments along its walls, robes left on their rails, and a railed
 * stair in the floor going down out of the cut stone into a crypt of bones.
 */
const sacristy: Archetype = {
    zone: 'cathedral',
    label: 'Sacristy stair',
    weight: 1,
    // The low ceiling would cut through a stair tower, and the presses, the rails and the stairwell fill its floor.
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        lowerCeiling(context, random.range(4.6, 6));
        const look = stairLookFor(context);
        const slab = 0.3;
        const depth = random.range(3.3, 3.7);
        const basement = addBasement(context, {
            depth,
            slab,
            wall: random.pick(['cryptStone', 'gothicSoot'] as const),
            floor: 'catacombFloor',
            ceiling: 'gothicVault',
            stair: { width: 1.4, ...stairOf(look), guard: look.guard },
        });
        const { press, rails, pews } =
            sacristyFurniture[random.pick(['presses', 'wardrobe', 'vestry', 'cleared'] as const)];
        for (const side of sides)
            if (context.info.edges[side].shape.kind !== 'open')
                alongWall(context, side, 2.6, [2.4, 1], (position, turns) => {
                    if (random.chance(press)) addVestmentPress(context, { position, turns }, random.range(1.7, 2.3));
                });
        scatter(context, rails, [1, 0.35], (at) => addVestmentRail(context, at, random.range(1.3, 1.9)), 0.6);
        scatter(context, pews, [1.1, 0.5], (at) => addNavePew(context, at, 2), 0.6);
        scatter(context, random.integer(2, 4), [0.3, 0.3], (at) => addCandelabrum(context, at, random.range(1.3, 1.8)));
        for (let stone = random.integer(1, 4); stone > 0; stone--) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            const stoneRect = rectAround(position, 1.1);
            if (!context.floorHoles.some((hole) => rectsOverlap(hole, stoneRect)))
                addLedgerStone(context, { position, turns: random.pick([0, 1] as const) });
        }
        // The bones have begun to come up the stair.
        if (basement && random.chance(0.6))
            scatter(context, random.integer(1, 2), [0.45, 0.45], (at) => addBoneHeap(context, at, 0.35));
        basement?.below(() => fillCrypt(context, basement, depth - slab));
    },
};

/** What the club has already sent through to the end of the arcade. */
const clubEnds = {
    /** A lit floor with nobody to stop them, and a mirror ball over it. */
    floor: (context: ChunkContext, frame: AxisFrame, area: Rect) => {
        addDiscoFloor(context, area);
        if (context.random.chance(0.6)) addMirrorBall(context, frame.point(13, 8), 0.4, 8);
    },
    /** Lasers over the smoke from the far wall. */
    lasers: (context: ChunkContext, frame: AxisFrame, area: Rect) => {
        addPartySmoke(context, area, 5);
        for (const across of [4.5, 11.5]) {
            const [x, z] = frame.point(15.2, across);
            addLaserFan(context, {
                origin: [x, context.headroom - 0.5, z],
                material: context.random.pick(['laserGreen', 'laserRed', 'laserViolet'] as const),
                beams: 6,
                spread: 1.1,
                heading: Math.PI / 2 - alongHeading(frame) + Math.PI,
                tilt: 0.28,
                plane: 'horizontal',
            });
        }
    },
    /** Moving heads that sweep nothing but the smoke. */
    heads: (context: ChunkContext, frame: AxisFrame, area: Rect) => {
        addPartySmoke(context, area, 4);
        for (const [index, across] of [3.5, 6.5, 9.5, 12.5].entries()) {
            const [x, z] = frame.point(14.2, across);
            const [tx, tz] = frame.point(12 + context.random.range(-1.5, 1.5), across + context.random.range(-2, 2));
            addMovingHead(context, [x, context.headroom - 0.25, z], [tx, 0, tz], { shift: index * 2 });
        }
    },
    /** A wall of LEDs where the last wall is whole, else a lit floor. */
    leds: (context: ChunkContext, frame: AxisFrame, area: Rect) => {
        if (context.info.edges[frame.endSide].shape.kind !== 'wall') clubEnds.floor(context, frame, area);
        else addLedWall(context, frame.endSide, [3, 13], [0.6, Math.min(3, context.headroom - 0.4)]);
    },
} satisfies Record<string, (context: ChunkContext, frame: AxisFrame, area: Rect) => void>;

/**
 * The end of the arcade: machines in rows that go dark one row after the next, until the last stand dead with
 * a club's lights moving over their screens, and someone in black lacquer is dancing where the floor was cleared.
 */
const lastCabinets: Archetype = {
    zone: 'arcade',
    label: 'The last cabinets',
    weight: 1.2,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        lowerCeiling(context, context.ceilingHeight - random.range(0, 0.6));
        const frame = frameTowards(context, ['club']);
        const rows = axisFrame(frame.axis === 'x' ? 'z' : 'x');
        const pitch = random.range(2.7, 3.1);
        const last = 9.6;
        for (let along = 2.6; along < last; along += pitch) {
            const lit = (1 - givenWay(along, [2, last])) ** 1.2;
            const [x, z] = frame.point(along, 0);
            const line = frame.axis === 'x' ? x : z;
            // Each row is broken by an aisle, not always in the same place.
            const aisle = random.range(5.5, size - 5.5);
            cabinetRow(context, rows, line, [2.2, aisle - 0.9], lit);
            cabinetRow(context, rows, line, [aisle + 1.3, size - 2.2], lit);
            if (random.chance(lit + 0.15)) ceilingNeon(context, rows, line + 1.3, random.pick(neonColors));
        }
        const floor = frame.rect([11.2, 14.6], [3.6, 12.4]);
        clubEnds[random.pick(['floor', 'lasers', 'heads', 'leds'] as const)](context, frame, floor);
        for (const across of [1.5, size - 1.5]) {
            const position = frame.point(14.6, across);
            if (random.chance(0.75) && context.placement.claim(rectAround(position, 0.6)))
                addSpeakerStack(context, { position, turns: frame.facingAlong(-1) }, random.integer(2, 3));
        }
        dancersIn(context, floor, random.integer(1, 5), { focus: frame.point(8, 8), watching: 0.4 });
        if (random.chance(0.4)) {
            const gap = random.range(1, 1.4);
            addVelvetRope(context, frame.point(10.9, 2.4), frame.point(10.9, 8 - gap));
            addVelvetRope(context, frame.point(10.9, 8 + gap), frame.point(10.9, size - 2.4));
        }
    },
};

/** What each place is shown by when it is a work of art: the things of it that say what it is. */
const exhibits = {
    spa: ['lounger', 'towelStand', 'spaStool', 'pottedPlant'],
    nightPools: ['lounger', 'poolRing', 'beachBall'],
    sauna: ['bucket', 'woodenTub', 'spaStool', 'vihta'],
    poolrooms: ['poolRing', 'beachBall', 'kickboard'],
    service: ['mopBucket', 'wetFloorSign', 'cleaningTrolley', 'serviceDrum'],
    office: ['officeChair', 'paperSpill', 'boxStack', 'wasteBin'],
    school: ['stackedChairs', 'gymBench', 'gymMats', 'toyBlocks'],
    hotel: ['luggageCart', 'roomTray', 'suitcases', 'giltChair'],
    palace: ['giltChair', 'suitcases'],
    amberHalls: ['rubble', 'galleryBench'],
    brutalist: ['pottedPlant', 'galleryBench', 'stackedChairs'],
    parking: ['trafficCones', 'tyres', 'oilDrum', 'shopTrolley'],
    arcade: ['cabinet', 'arcadeStool', 'foodTable'],
    furnitureStore: ['mattresses', 'shopTrolley', 'boxStack'],
    fairHall: ['popcornCart', 'crates', 'beachBall'],
    cathedral: ['pew', 'votives', 'candles'],
    catacombs: ['boneHeap', 'fallenSlab', 'candles'],
    street: ['trashBags', 'cafeChair', 'trafficCones'],
    alley: ['trashBags', 'crates', 'lotChair'],
    forest: ['log', 'stump', 'fern', 'toadstools', 'stones'],
    field: ['pumpkins', 'wheelbarrow', 'lotChair', 'sunflower'],
    hell: ['brazier', 'bonePile'],
} as const satisfies Partial<Record<ZoneId, readonly StrayId[]>>;

type ExhibitZone = keyof typeof exhibits;

const isExhibited = (zone: ZoneId): zone is ExhibitZone => zone in exhibits;

/** How the walls of the set stand round it: `back` alone, with one side, both, or in a box with a side cut away. */
type SetForm = 'back' | 'corner' | 'stage';

/** The set's walls, in the walls of `zone`, with the doorway through its back; returns that doorway for its door. */
const buildSet = (
    context: ChunkContext,
    frame: AxisFrame,
    zone: ExhibitZone,
    along: Vec2,
    across: Vec2,
    form: SetForm,
) => {
    const { random } = context;
    const { wallLower: lower, wallUpper: upper } = zones[zone].materials;
    const finish = { lower, upper, wainscotHeight: 1.1 };
    const height = Math.min(random.range(2.7, 3.3), context.ceilingHeight - 0.4);
    const middle = random.range(across[0] + 1.2, across[1] - 1.2);
    const span: Vec2 = [middle - 0.47, middle + 0.47];
    const doorHeight = 2.12;
    buildInteriorWall(context, frame.point(along[1], across[0]), frame.point(along[1], across[1]), {
        height,
        finish,
        openings: [{ start: span[0], end: span[1], height: doorHeight }],
    });
    const wings = form === 'back' ? [] : form === 'corner' ? [random.pick(across)] : across;
    const depth = form === 'stage' ? random.range(0.45, 1) : 1;
    for (const wing of wings)
        buildInteriorWall(
            context,
            frame.point(along[1] - (along[1] - along[0]) * depth, wing),
            frame.point(along[1], wing),
            { height, finish },
        );
    // The door swings into the set, which lies towards the start of the frame.
    const index = frame.axis === 'x' ? 0 : 1;
    const [at, before] = [frame.point(along[1], 0)[index], frame.point(along[0], 0)[index]];
    return { span, height: doorHeight, at, into: before < at ? (-1 as const) : (1 as const) };
};

/** What stands in the set: as it would in its own place, one thing over and over in rows, or one thing alone. */
const furnishSet = (context: ChunkContext, zone: ExhibitZone, floor: Rect, door: Rect): void => {
    const { random } = context;
    const things: readonly StrayId[] = exhibits[zone];
    const taken: Rect[] = [door];
    const set = (id: StrayId, at: Vec2, turns?: QuarterTurns): void => {
        const { half, place }: Stray = strays[id];
        const reach = Math.max(...half);
        const spot = rectAround(at, reach);
        const inside = spot.x0 > floor.x0 && spot.z0 > floor.z0 && spot.x1 < floor.x1 && spot.z1 < floor.z1;
        if (!inside || taken.some((rect) => rectsOverlap(rect, spot))) return;

        taken.push(spot);
        place(
            context,
            turns === undefined ? anyWay(random, at) : { position: at, turns, pose: askew(random, 0.04) },
            random,
        );
    };
    const manner = random.weighted({ lived: 3, rows: 1.6, alone: 0.8 });
    if (manner === 'alone') {
        set(random.pick(things), [(floor.x0 + floor.x1) / 2, (floor.z0 + floor.z1) / 2]);
        return;
    }
    if (manner === 'rows') {
        const id = random.pick(things);
        const pitch = Math.max(...strays[id].half) * 2 + 0.25;
        const turns = random.pick([0, 1, 2, 3] as const);
        for (let x = floor.x0 + pitch / 2 + 0.1; x < floor.x1; x += pitch)
            for (let z = floor.z0 + pitch / 2 + 0.1; z < floor.z1; z += pitch) set(id, [x, z], turns);
        return;
    }
    for (let attempt = 0; attempt < 14 && taken.length < 7; attempt++)
        set(random.pick(things), [random.range(floor.x0, floor.x1), random.range(floor.z0, floor.z1)]);
};

/** Ropes round the front of the set, with a gap for whoever would walk into the picture. */
const ropeOff = (context: ChunkContext, frame: AxisFrame, at: number, [from, to]: Vec2): void => {
    const gap = context.random.range(from + 1.3, to - 1.3);
    addStanchionRope(context, frame.point(at, from), frame.point(at, gap - 0.8));
    addStanchionRope(context, frame.point(at, gap + 0.8), frame.point(at, to));
};

/**
 * Another place shown as a work of art: a piece of its floor and a corner of its walls set up in the middle of a white
 * gallery, its own things on it, roped off under spotlights with a label on the wall. The door in it is real.
 */
const exhibitRoom: Archetype = {
    zone: 'gallery',
    label: 'The room as an exhibit',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const beside = sides
            .filter((side) => context.info.edges[side].shape.kind !== 'wall')
            .map((side) => context.info.edges[side].neighbor.zone)
            .filter(isExhibited);
        const zone = beside.length ? random.pick(beside) : random.pick(Object.keys(exhibits).filter(isExhibitKey));
        const towards = frameTowards(context, [zone]);
        const frame = random.chance(0.75) ? towards : axisFrame(preferredAxis(context));
        const [length, width] = [random.range(4, 5.6), random.range(4.6, 6.8)];
        const [start, near] = [8 - length / 2 + random.range(-0.6, 0.6), 8 - width / 2 + random.range(-0.6, 0.6)];
        const [along, across]: [Vec2, Vec2] = [
            [start, start + length],
            [near, near + width],
        ];
        const floor = frame.rect(along, across);
        context.placement.reserve(expandRect(floor, 0.9));
        context.mesh.level(zones[zone].materials.floor, floor, 0.012);
        for (const edge of across) context.mesh.level('brass', frame.rect(along, [edge - 0.03, edge + 0.03]), 0.016);
        const doorway = buildSet(
            context,
            frame,
            zone,
            along,
            across,
            random.pick(['back', 'corner', 'stage'] as const),
        );
        const [a, c] = [along[1], (doorway.span[0] + doorway.span[1]) / 2];
        furnishSet(context, zone, expandRect(floor, -0.12), frame.rect([a - 1.4, a], [c - 0.7, c + 0.7]));
        hangRoomDoor(
            context,
            {
                axis: frame.axis === 'x' ? 'z' : 'x',
                at: doorway.at,
                span: doorway.span,
                height: doorway.height,
                half: 0.07,
                into: doorway.into,
            },
            leftDoor(random, indoorStyle(zone), { shut: 4, ajar: 3, open: 2 }),
        );
        if (random.chance(0.75)) ropeOff(context, frame, along[0] - 0.7, across);
        for (const spotAlong of [along[0] + 0.6, along[1] - 1.2])
            for (const spotAcross of [across[0] + 1, across[1] - 1])
                addGallerySpot(context, frame.point(spotAlong, spotAcross), context.ceilingHeight, random.range(9, 14));
        for (const side of sides) if (addWallLabel(context, side, random.range(2, size - 2), 1.4)) break;
        const chair = frame.point(1.4, random.pick([1.4, size - 1.4]));
        if (random.chance(0.6) && context.placement.claim(rectAround(chair, 0.5)))
            addGuardChair(context, nudged(random, { position: chair, turns: frame.facingAlong(1) }));
    },
};

const isExhibitKey = (key: string): key is ExhibitZone => key in exhibits;

export const betweenRoomArchetypes = {
    lightsOutBaths,
    sacristy,
    lastCabinets,
    exhibitRoom,
} satisfies Record<string, Archetype>;
