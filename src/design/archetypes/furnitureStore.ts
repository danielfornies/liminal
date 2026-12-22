import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { addPlainChair } from '../../construction/elements/surreal';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addShelving } from '../../construction/props/basementProps';
import { addArmchair, addBed, addLampTable } from '../../construction/props/grandProps';
import {
    addBookcase,
    addCoatStand,
    addDiningTable,
    addDresser,
    addFloorLamp,
    addFootstool,
    addGrandfatherClock,
    addIronBed,
    addRockingChair,
    addSideTable,
    addSofa,
    addStandingMirror,
    addTelephoneTable,
    addTelevision,
    addTrunk,
    addUprightPiano,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { addRockingHorse, addTricycle } from '../../construction/props/sculptureProps';
import { addPlant } from '../../construction/props/spaProps';
import {
    addAisleEnd,
    addCheckout,
    addCoffeeTable,
    addFloorArrow,
    addHangingSign,
    addPalletRack,
    addPriceTag,
    addShowroomPendant,
    addTrolley,
} from '../../construction/props/storeProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { furnitureStoreHallArchetypes } from './furnitureStoreHalls';
import {
    type AxisFrame,
    askew,
    axisFrame,
    ceilingLightGrid,
    footprintOf,
    nudged,
    preferredAxis,
    solidSides,
} from './recipes';

const storeLights = (context: ChunkContext, frame: AxisFrame): void =>
    ceilingLightGrid(context, { kind: 'tube', spacing: 4, axis: frame.axis, odds: { flickering: 0.06, dead: 0.18 } });

/** The heading, in radians on the floor plane, of the frame's axis running towards its end (`1`) or start. */
const headingAlong = (frame: AxisFrame, sign: 1 | -1): number =>
    frame.axis === 'x' ? (sign > 0 ? 0 : Math.PI) : sign > 0 ? Math.PI / 2 : -Math.PI / 2;

/** Arrows down the middle of an aisle at `across`, all one way, as the store wants you to walk. */
const aisleArrows = (context: ChunkContext, frame: AxisFrame, across: number, sign: 1 | -1): void => {
    for (let along = 1.6; along < context.size - 1; along += 2.8)
        addFloorArrow(context, frame.point(along, across), headingAlong(frame, sign));
};

const roomSetColors = ['roomSetSage', 'roomSetClay', 'roomSetNavy', 'roomSetMustard', 'showroomWall'] as const;
const covers = ['sofaGrey', 'sofaOat', 'fabric', 'velvet', 'fabricDark', 'damask', 'linen', 'quilt'] as const;
const woods = ['birch', 'birch', 'woodPanel', 'teak', 'plasticWhite'] as const;

/**
 * A room set: a bay open on its front to the aisle, `along` its span down the aisle, its back at `back`
 * across and its front at `front`, facing the aisle by `facing`.
 */
type Bay = { frame: AxisFrame; along: Vec2; back: number; front: number; facing: 1 | -1 };

/**
 * Puts a piece in a bay: `offset` along the bay from its middle, `depth` in from its back, turned `turns`
 * from facing the aisle, claiming `size` (width, depth) of floor first. Returns whether it fitted.
 */
const placeInBay = (
    context: ChunkContext,
    bay: Bay,
    [offset, depth]: Vec2,
    size: Vec2,
    turns: QuarterTurns,
    draw: (placement: PropPlacement) => void,
    skew = 0,
): boolean => {
    const { frame, along, back, facing } = bay;
    const placement: PropPlacement = {
        position: frame.point((along[0] + along[1]) / 2 + offset, back + facing * depth),
        turns: ((frame.facingAcross(facing) + turns) % 4) as QuarterTurns,
    };
    if (!context.placement.claim(footprintOf(placement, size))) return false;

    // Whatever a shopper could have shoved is left a little off its mark.
    draw(skew > 0 ? { ...placement, pose: { yaw: context.random.range(-skew, skew) } } : placement);
    return true;
};

const bayWidth = (bay: Bay) => bay.along[1] - bay.along[0] - 0.3;

/** A rug laid in a bay, `depth` (from, to) in from its back and most of its width. */
const bayRug = (context: ChunkContext, bay: Bay, [from, to]: Vec2): void => {
    const half = Math.min(1.6, bayWidth(bay) / 2 - 0.2);
    const middle = (bay.along[0] + bay.along[1]) / 2;
    const [a, b] = [bay.back + bay.facing * from, bay.back + bay.facing * to];
    const rug = bay.frame.rect([middle - half, middle + half], [Math.min(a, b), Math.max(a, b)]);
    context.mesh.level(
        context.random.pick(['bedroomRug', 'fabricDark', 'sofaOat', 'hotelCarpet'] as const),
        rug,
        0.006,
    );
};

/** A little piece to stand by a seat or in a corner of a room set: a side table, a floor lamp, a stool, a plant. */
const cornerPiece = (context: ChunkContext, bay: Bay, offset: number, depth: number, turns: QuarterTurns = 0): void => {
    const { random } = context;
    const draw = random.weighted({ side: 3, lamp: 2, stool: 1.4, plant: 1, clock: 0.6, phone: 0.8, none: 1 });
    const spots = {
        side: (p: PropPlacement) => addSideTable(context, p, random.pick(woods)),
        lamp: (p: PropPlacement) => addFloorLamp(context, p, random.chance(0.2)),
        stool: (p: PropPlacement) => addFootstool(context, p),
        plant: (p: PropPlacement) => addPlant(context, p, random.range(1.1, 1.8)),
        clock: (p: PropPlacement) => addGrandfatherClock(context, p),
        phone: (p: PropPlacement) => addTelephoneTable(context, p),
    } as const;
    if (draw === 'none') return;

    const size: Vec2 = draw === 'clock' ? [0.6, 0.45] : [0.6, 0.6];
    placeInBay(context, bay, [offset, depth], size, turns, spots[draw], 0.25);
};

/** How each kind of room set is furnished. */
const roomSets = {
    living: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [0.6, 3.4]);
        const long = random.chance(0.7);
        placeInBay(
            context,
            bay,
            [random.range(-0.3, 0.3), 0.6],
            [long ? 2.2 : 1.5, 0.95],
            0,
            (p) => addSofa(context, p, random.pick(covers), long ? 2.2 : random.pick([1.4, 1.6])),
            0.04,
        );
        const table = random.pick(['coffee', 'coffee', 'footstool', 'none'] as const);
        if (table === 'coffee')
            placeInBay(
                context,
                bay,
                [random.range(-0.2, 0.2), 2],
                [1.1, 0.6],
                0,
                (p) => addCoffeeTable(context, p),
                0.12,
            );
        else if (table === 'footstool')
            placeInBay(
                context,
                bay,
                [random.range(-0.3, 0.3), 1.9],
                [0.6, 0.6],
                0,
                (p) => addFootstool(context, p),
                0.3,
            );
        const side: 1 | -1 = random.chance(0.5) ? 1 : -1;
        // Turned in towards the sofa, whichever way the bay runs and faces.
        const inward = ((bay.frame.facingAlong(side > 0 ? -1 : 1) - bay.frame.facingAcross(bay.facing) + 4) %
            4) as QuarterTurns;
        placeInBay(
            context,
            bay,
            [side * 1.45, 2.2],
            [0.9, 0.9],
            inward,
            (p) => (random.chance(0.25) ? addRockingChair(context, p) : addArmchair(context, p, random.pick(covers))),
            0.14,
        );
        cornerPiece(context, bay, -side * (bayWidth(bay) / 2 - 0.35), 0.45);
        if (random.chance(0.5)) cornerPiece(context, bay, side * (bayWidth(bay) / 2 - 0.35), 0.45);
        placeInBay(context, bay, [0, 3.7], [0.75, 0.5], 2, (p) => addTelevision(context, p, random.chance(0.15)), 0.1);
    },
    dining: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [1, 3.8]);
        const seats = random.pick([2, 4, 4, 6]);
        if (
            placeInBay(
                context,
                bay,
                [0, 2.4],
                [seats === 6 ? 2.2 : seats === 2 ? 1.2 : 1.6, 1.9],
                random.pick([0, 1] as const),
                (p) =>
                    addDiningTable(context, p, {
                        seats,
                        material: random.pick(woods),
                        chairs: true,
                    }),
                0.1,
            )
        ) {
            const [x, z] = bay.frame.point((bay.along[0] + bay.along[1]) / 2, bay.back + bay.facing * 2.4);
            addShowroomPendant(context, [x, z], 1.6, {
                shade: random.pick(['plasticWhite', 'brass', 'roomSetNavy', 'roomSetMustard'] as const),
                lit: random.chance(0.35),
            });
        }
        if (random.chance(0.6))
            placeInBay(context, bay, [0, 0.3], [1.2, 0.35], 0, (p) => addBookcase(context, p, 1.2, random.pick(woods)));
        else placeInBay(context, bay, [0, 0.3], [1.1, 0.58], 0, (p) => addDresser(context, p, random.pick(woods)));
    },
    bedroom: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [1.6, 3.4]);
        placeInBay(context, bay, [0, 1.25], [1.7, 2.25], 0, (p) =>
            addBed(context, p, random.pick(['quilt', 'linen', 'sofaOat', 'damask', 'fabric', 'sofaGrey'] as const)),
        );
        for (const side of [-1, 1])
            placeInBay(
                context,
                bay,
                [side * 1.25, 0.4],
                [0.6, 0.6],
                0,
                (p) => (random.chance(0.25) ? addSideTable(context, p) : addLampTable(context, p, random.chance(0.3))),
                0.2,
            );
        if (random.chance(0.5)) placeInBay(context, bay, [0, 2.8], [1, 0.6], 2, (p) => addTrunk(context, p), 0.1);
        if (bayWidth(bay) > 3.8)
            placeInBay(context, bay, [bayWidth(bay) / 2 - 0.6, 3.6], [1.2, 0.65], 2, (p) =>
                random.chance(0.6) ? addWardrobe(context, p, random.pick(woods)) : addDresser(context, p),
            );
    },
    study: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        placeInBay(context, bay, [-0.7, 0.2], [1.2, 0.35], 0, (p) => addBookcase(context, p, 1.2, random.pick(woods)));
        placeInBay(context, bay, [0.7, 0.2], [1.2, 0.35], 0, (p) => addBookcase(context, p, 1.2, random.pick(woods)));
        placeInBay(
            context,
            bay,
            [0, 2],
            [1.4, 0.75],
            0,
            (p) => addDesk(context, p, random.pick([1.2, 1.4, 1.6])),
            0.06,
        );
        placeInBay(context, bay, [0.1, 2.75], [0.65, 0.65], 2, (p) =>
            addOfficeChair(context, { ...p, pose: { yaw: random.range(-0.35, 0.35) } }),
        );
        cornerPiece(context, bay, -(bayWidth(bay) / 2 - 0.35), 2.2);
        if (random.chance(0.4))
            placeInBay(
                context,
                bay,
                [bayWidth(bay) / 2 - 0.4, 2.3],
                [0.6, 0.6],
                0,
                (p) => addFootstool(context, p),
                0.4,
            );
    },
    nursery: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [1.2, 3.6]);
        placeInBay(context, bay, [-(bayWidth(bay) / 2 - 0.65), 1.15], [1, 2.1], 0, (p) =>
            addIronBed(context, p, random.pick(['plasticWhite', 'metalPaint', 'brass'] as const)),
        );
        placeInBay(
            context,
            bay,
            [0.7, 2.4],
            [0.5, 1.2],
            1,
            (p) => addRockingHorse(context, p, random.pick(woods)),
            0.2,
        );
        placeInBay(
            context,
            bay,
            [0.9, 0.8],
            [0.6, 0.8],
            random.pick([0, 1, 2, 3] as const),
            (p) => addTricycle(context, p),
            0.5,
        );
        if (random.chance(0.5)) placeInBay(context, bay, [0.2, 0.3], [1, 0.6], 0, (p) => addTrunk(context, p), 0.1);
        if (random.chance(0.4))
            placeInBay(context, bay, [-0.2, 3.2], [0.7, 0.7], 2, (p) => addRockingChair(context, p), 0.3);
    },
    wardrobes: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        const count = Math.floor((bayWidth(bay) - 0.2) / 1.25);
        for (let index = 0; index < count; index++) {
            const offset = (index - (count - 1) / 2) * 1.25;
            placeInBay(context, bay, [offset, 0.4], [1.2, 0.65], 0, (p) =>
                random.chance(0.2)
                    ? addDresser(context, p, random.pick(woods))
                    : addWardrobe(context, p, random.pick(woods)),
            );
        }
        placeInBay(context, bay, [0, 2.8], [0.8, 0.55], 2, (p) => addStandingMirror(context, p), 0.1);
        if (random.chance(0.4)) cornerPiece(context, bay, bayWidth(bay) / 2 - 0.4, 2);
    },
    hall: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [0.8, 3]);
        placeInBay(context, bay, [-bayWidth(bay) / 2 + 0.5, 0.4], [0.6, 0.6], 0, (p) => addCoatStand(context, p), 0.2);
        placeInBay(context, bay, [0, 0.35], [0.5, 0.4], 0, (p) => addTelephoneTable(context, p), 0.15);
        placeInBay(
            context,
            bay,
            [bayWidth(bay) / 2 - 0.7, 0.35],
            [0.8, 0.55],
            0,
            (p) => addStandingMirror(context, p),
            0.1,
        );
        if (random.chance(0.6)) placeInBay(context, bay, [0.8, 1.6], [1, 0.6], 0, (p) => addTrunk(context, p), 0.3);
        if (random.chance(0.5))
            placeInBay(context, bay, [-0.8, 2.2], [0.6, 0.6], 0, (p) => addFootstool(context, p), 0.5);
    },
    music: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [0.8, 3.6]);
        placeInBay(
            context,
            bay,
            [0, 0.9],
            [1.6, 1.25],
            0,
            (p) => addUprightPiano(context, p, random.pick(woods)),
            0.06,
        );
        placeInBay(
            context,
            bay,
            [bayWidth(bay) / 2 - 0.4, 0.4],
            [0.6, 0.45],
            0,
            (p) => addGrandfatherClock(context, p),
            0.1,
        );
        placeInBay(
            context,
            bay,
            [-(bayWidth(bay) / 2 - 0.9), 3],
            [0.9, 0.9],
            2,
            (p) => addArmchair(context, p, random.pick(covers)),
            0.2,
        );
        cornerPiece(context, bay, bayWidth(bay) / 2 - 0.5, 3);
    },
} as const;

/** The room sets that have a wall with a window in it. */
const windowedSets = new Set<keyof typeof roomSets>(['living', 'dining', 'bedroom', 'study', 'nursery']);

/** A bay with a door from the next room at its back: left nearly bare, so the way through stays clear. */
const passageBay = (context: ChunkContext, bay: Bay): void => {
    placeInBay(context, bay, [bayWidth(bay) / 2 - 0.4, 3.4], [0.6, 0.6], 0, (p) =>
        addPlant(context, p, context.random.range(1.2, 1.8)),
    );
};

/**
 * The marked path through the showroom: an aisle with arrows painted down it, and either side a row of
 * room sets, each a home staged for nobody, its feature wall painted, its lamp sometimes left on, a price
 * on a stand at its edge.
 */
const showroomPath: Archetype = {
    zone: 'furnitureStore',
    label: 'Showroom path',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const halfAisle = random.range(1.2, 1.5);
        const aisle: Vec2 = [middle - halfAisle, middle + halfAisle];
        storeLights(context, frame);
        aisleArrows(context, frame, middle, random.chance(0.5) ? 1 : -1);
        addHangingSign(context, frame.point(random.range(4, 12), middle), frame.axis === 'x' ? 'z' : 'x', 2.2, 3.1);
        context.placement.reserve(frame.rect([0, size], aisle));
        const finish = { lower: 'baseboard', upper: 'showroomWall', wainscotHeight: 0.1 } as const;
        for (const row of [0, 1] as const) {
            const side = frame.acrossSides[row];
            const edge = context.info.edges[side].shape;
            const doorway = openSpanOf(edge);
            const facing = row === 0 ? 1 : -1;
            const back =
                row === 0 ? (edge.kind === 'open' ? 1.4 : 0.12) : edge.kind === 'open' ? size - 1.4 : size - 0.12;
            const front = row === 0 ? aisle[0] : aisle[1];
            const spans = partitionBays(context, doorway && edge.kind !== 'open' ? doorway : undefined);
            spans.forEach(([start, end], index) => {
                if (index > 0) {
                    buildInteriorWall(context, frame.point(start, back), frame.point(start, front), {
                        thickness: 0.12,
                        height: 2.7,
                        finish,
                    });
                    context.placement.reserve(
                        frame.rect([start - 0.1, start + 0.1], [Math.min(back, front), Math.max(back, front)]),
                    );
                }
                const bay: Bay = { frame, along: [start, end], back, front, facing };
                const color: MaterialKey = random.pick(roomSetColors);
                const isPassage = !!doorway && edge.kind !== 'open' && doorway[0] < end && doorway[1] > start;
                const kind = random.weighted({
                    living: 3,
                    dining: 2,
                    bedroom: 2,
                    study: 1.4,
                    nursery: 1,
                    wardrobes: 1,
                    hall: 0.9,
                    music: 0.8,
                });
                // A lightbox for a window: the sets with somewhere to look out of show a day nobody has.
                const middle = (start + end) / 2;
                const windowed =
                    edge.kind === 'wall' &&
                    !isPassage &&
                    windowedSets.has(kind) &&
                    random.chance(0.5) &&
                    addBacklitWindow(context, side, [middle - 0.75, middle + 0.75], [0.9, 2.2], {
                        glass: random.pick(['backlitPanes', 'backlitPanesWarm', 'backlitMilk'] as const),
                        frame: 'plasticWhite',
                        sill: 0.1,
                    });
                if (edge.kind === 'wall' && !windowed)
                    addWallPanel(context, side, [start + 0.15, end - 0.15], [0.12, 2.7], color, 'baseboard');
                if (isPassage) passageBay(context, bay);
                else roomSets[kind](context, bay);
                placeInBay(
                    context,
                    bay,
                    [bayWidth(bay) / 2 - 0.3, Math.abs(front - back) - 0.4],
                    [0.3, 0.3],
                    0,
                    (p) => addPriceTag(context, p),
                    0.6,
                );
            });
        }
    },
};

/**
 * Bays down a row of room sets, each 3.4 to 4.6 m long, with no partition standing in front of `doorway`
 * (the span of a door at the row's back), so it opens into a bay rather than onto a wall's end.
 */
const partitionBays = (context: ChunkContext, doorway: Vec2 | undefined): Vec2[] => {
    const { random, size } = context;
    const spans: Vec2[] = [];
    let cursor = 0;
    while (size - cursor > 4.6) {
        let end = cursor + random.range(3.4, Math.min(4.6, size - cursor - 3.4));
        if (doorway && end > doorway[0] - 0.6 && end < doorway[1] + 0.6) end = doorway[1] + 0.6;
        if (size - end < 3) break;
        spans.push([cursor, end]);
        cursor = end;
    }
    spans.push([cursor, size]);
    return spans;
};

/** Something left in a cross aisle: a flat-pack leaning on a rack's end, a dropped pallet, a mattress on its edge, a step. */
const leaveFlatPacks = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, mesh } = context;
    for (let pack = random.integer(0, 3); pack > 0; pack--) {
        const position = frame.point(random.range(7, 9), random.pick([3, 8, 13]) + random.pick([-0.5, 0.5]));
        if (!context.placement.claim(rectAround(position, 0.6))) continue;

        const turns = random.pick([0, 1, 2, 3] as const);
        context.withFrame({ position, turns, pose: askew(random, 0.5) }, () => {
            const kind = random.weighted({ pack: 3, pallet: 2, mattress: 1.2, step: 1.2, cartons: 1.5 });
            if (kind === 'pack')
                mesh.orientedBox('cardboard', [0, 0.95, 0], [0.18, 1.8, 1.2], [random.range(0.08, 0.14), 0, 0]);
            else if (kind === 'mattress')
                mesh.orientedBox('linen', [0, 0.95, 0], [0.2, 1.8, 1.1], [random.range(0.06, 0.1), 0, 0], 0.04);
            else if (kind === 'step') {
                for (const [y, depth] of [
                    [0.2, 0.5],
                    [0.4, 0.3],
                ] as const)
                    mesh.box('metalPaint', [-0.25, y - 0.03, -0.25], [0.25, y, -0.25 + depth]);
                mesh.box('metalPaint', [-0.25, 0, -0.25], [-0.22, 0.4, 0.25]);
                mesh.box('metalPaint', [0.22, 0, -0.25], [0.25, 0.4, 0.25]);
                context.addSurface(rectOf(-0.22, -0.23, 0.22, 0.03), 0.4, 'table');
            } else {
                mesh.box('woodPanel', [-0.5, 0, -0.6], [0.5, 0.14, 0.6]);
                if (kind === 'cartons')
                    for (let carton = random.integer(1, 3); carton > 0; carton--)
                        mesh.orientedBox(
                            'cardboard',
                            [random.range(-0.15, 0.15), 0.14 + carton * 0.17 - 0.08, random.range(-0.15, 0.15)],
                            [0.5, 0.34, 0.5],
                            [0, random.range(-0.3, 0.3), 0],
                            0.01,
                        );
            }
            context.addBoxCollider({ x0: -0.5, z0: -0.6, x1: 0.5, z1: 0.6 });
        });
    }
};

/** A flat warehouse trolley, its handle at -z, a box or two left on it; bare, loaded, or with a second deck. */
const addFlatCart = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['metalPaint', 'metalPaint', 'metalDark', 'signOrange'] as const);
        mesh.box(paint, [-0.32, 0.22, -0.75], [0.32, 0.26, 0.75]);
        for (const x of [-0.26, 0.26])
            for (const z of [-0.65, 0.65]) mesh.cylinder('rubber', [x, z], 0.08, [0.02, 0.2], { segments: 8 });
        mesh.tube(paint, [-0.28, 0.26, -0.75], [-0.28, 1.05, -0.78], 0.015, 5);
        mesh.tube(paint, [0.28, 0.26, -0.75], [0.28, 1.05, -0.78], 0.015, 5);
        mesh.tube(paint, [-0.28, 1.05, -0.78], [0.28, 1.05, -0.78], 0.015, 5);
        const boxes = random.integer(0, 3);
        for (let box = boxes; box > 0; box--) {
            const y = 0.26 + (3 - box) * 0.12;
            const [slip, turn] = [random.range(-0.05, 0.05), random.range(-0.08, 0.08)];
            mesh.orientedBox(
                'cardboard',
                [slip, y + 0.055, 0.05],
                [0.56, 0.11, 1.3 - random.range(0, 0.3)],
                [0, turn, 0],
            );
        }
        if (boxes === 0) {
            if (random.chance(0.3)) mesh.tube('fabricDark', [0, 0.4, -0.5], [0, 0.4, 0.6], 0.14, 8, true);
            else context.addSurface(rectOf(-0.28, -0.7, 0.28, 0.7), 0.26, 'table');
        }
        context.addBoxCollider({ x0: -0.34, z0: -0.8, x1: 0.34, z1: 0.77 });
    });

/**
 * The self-serve warehouse: pallet racking five beams high, the lowest reached from the floor and the rest
 * left to the forklifts, in back-to-back blocks with a numbered board and guard posts at the head of each
 * aisle, a yellow-edged cross aisle through the middle and a sign hanging over it with nothing written on it.
 */
const warehouse: Archetype = {
    zone: 'furnitureStore',
    label: 'Warehouse',
    weight: 2,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(9.6);
        const frame = axisFrame(preferredAxis(context));
        storeLights(context, frame);
        const levels = [0, 1.9, 3.8, 5.7, 7.6];
        const walls = solidSides(context);
        const rows: { across: number; sides: (1 | -1)[] }[] = [
            ...(walls.includes(frame.acrossSides[0]) ? [{ across: 0.9, sides: [1] as (1 | -1)[] }] : []),
            { across: 5.2, sides: [-1, 1] },
            { across: 10.8, sides: [-1, 1] },
            ...(walls.includes(frame.acrossSides[1]) ? [{ across: size - 0.9, sides: [-1] as (1 | -1)[] }] : []),
        ];
        const ranges: Vec2[] = [
            [1.2, 6.6],
            [9.4, 14.8],
        ];
        let aisle = random.integer(1, 24);
        for (const row of rows) {
            for (const sign of row.sides) {
                const across = row.sides.length === 2 ? row.across + sign * 0.6 : row.across;
                for (const range of ranges) {
                    const placement: PropPlacement = {
                        position: frame.point((range[0] + range[1]) / 2, across),
                        turns: frame.axis === 'x' ? 0 : 1,
                    };
                    if (context.placement.claim(footprintOf(placement, [5.5, 1.2])))
                        addPalletRack(context, placement, 2, levels);
                }
            }
            if (row.sides.length < 2) continue;

            // Each block's two ends on the cross aisle carry the aisle's number.
            for (const [range, sign] of [
                [ranges[0][1], 1],
                [ranges[1][0], -1],
            ] as const) {
                const position = frame.point(range + sign * 0.3, row.across);
                const head = frame.axis === 'x' ? rectAround(position, 0.1, 1.35) : rectAround(position, 1.35, 0.1);
                if (context.placement.claim(head))
                    addAisleEnd(context, { position, turns: frame.facingAlong(sign) }, aisle, 2.3);
            }
            aisle++;
        }
        for (const across of [3, 8, 13]) {
            mesh.level('paintYellow', frame.rect([0.4, size - 0.4], [across - 0.04, across + 0.04]), 0.004);
        }
        addHangingSign(context, frame.point(8, random.pick([3, 8, 13])), frame.axis, 2.4, 5.6);
        for (let cart = random.integer(0, 3); cart > 0; cart--) {
            const position = frame.point(random.range(7.2, 8.8), random.pick([3, 8, 13]));
            const placement: PropPlacement = {
                position,
                turns: frame.axis === 'x' ? 1 : 0,
                pose: { yaw: random.range(-0.7, 0.7) },
            };
            if (context.placement.claim(rectAround(position, 0.9))) addFlatCart(context, placement);
        }
        leaveFlatPacks(context, frame);
    },
};

/**
 * The bed department: rows of beds made up and waiting, one after another, all facing the same way, an
 * aisle with arrows through the middle and pendants hanging over some of them.
 */
const bedDepartment: Archetype = {
    zone: 'furnitureStore',
    label: 'Bed department',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        storeLights(context, frame);
        const aisle = random.pick([5.8, 8, 10.2]);
        aisleArrows(context, frame, aisle, random.chance(0.5) ? 1 : -1);
        context.placement.reserve(frame.rect([0, size], [aisle - 0.9, aisle + 0.9]));
        const cover = random.pick(['quilt', 'linen', 'sofaOat', 'damask', 'fabric', 'sofaGrey'] as const);
        const spacing = random.pick([2.6, 2.6, 2.9]);
        const step = random.pick([3.3, 3.3, 3.6]);
        for (let across = 1.6; across < size - 1; across += spacing) {
            if (Math.abs(across - aisle) < 1.8) continue;
            for (let along = 2; along < size - 1.2; along += step) {
                const base: PropPlacement = { position: frame.point(along, across), turns: frame.facingAlong(1) };
                if (!context.placement.claim(footprintOf(base, [1.7, 2.25]))) continue;

                const placement = nudged(random, base, 0.07);
                const kind = random.weighted({ bed: 8, iron: 1, none: 0.8 });
                if (kind === 'iron') addIronBed(context, nudged(random, base, 0.1));
                else if (kind === 'bed') addBed(context, placement, random.chance(0.8) ? cover : random.pick(covers));
                if (kind === 'none') continue;

                if (random.chance(0.3))
                    addShowroomPendant(context, placement.position, 2.1, {
                        shade: 'plasticWhite',
                        lit: random.chance(0.25),
                    });
                // A bedside table where the bed's head is, if the next bed has left room.
                const head = frame.point(along - 1.25, across + 1.1);
                if (random.chance(0.25) && context.placement.claim(rectAround(head, 0.3))) {
                    const table: PropPlacement = { position: head, turns: base.turns, pose: askew(random, 0.3) };
                    if (random.chance(0.5)) addSideTable(context, table);
                    else addLampTable(context, table, random.chance(0.3));
                }
            }
        }
        for (const side of solidSides(context))
            addWallPanel(context, side, [1, size - 1], [0.12, 3], random.pick(roomSetColors), 'baseboard');
    },
};

/** A café table on the far side of the checkouts: round or square, one leg or four, a cup left on it, its chairs not put up. */
const addCafeTable = (context: ChunkContext, center: Vec2, frame: AxisFrame): void => {
    const { random, mesh } = context;
    const top = random.pick(['birch', 'woodPanel', 'plasticWhite', 'teak'] as const);
    const square = random.chance(0.35);
    const radius = random.range(0.35, 0.48);
    const high = random.range(0.7, 0.76);
    if (square) {
        mesh.roundedBox(
            top,
            [center[0] - radius, high - 0.03, center[1] - radius],
            [center[0] + radius, high, center[1] + radius],
            0.008,
            1,
        );
        for (const [dx, dz] of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
        ] as const)
            mesh.box(
                'chrome',
                [center[0] + dx * (radius - 0.05) - 0.02, 0, center[1] + dz * (radius - 0.05) - 0.02],
                [center[0] + dx * (radius - 0.05) + 0.02, high - 0.03, center[1] + dz * (radius - 0.05) + 0.02],
            );
        context.addBoxCollider({
            x0: center[0] - radius,
            z0: center[1] - radius,
            x1: center[0] + radius,
            z1: center[1] + radius,
        });
    } else {
        mesh.cylinder(top, center, radius, [high - 0.03, high], { segments: 14 });
        mesh.cylinder('chrome', center, 0.03, [0, high - 0.03], { segments: 6 });
        mesh.cylinder('chrome', center, 0.18, [0, 0.015], { segments: 8 });
        context.addCircleCollider(center, radius);
    }
    const inner = radius * 0.65;
    if (random.chance(0.4)) {
        mesh.cylinder('plasticWhite', [center[0] + inner * 0.8, center[1] - inner * 0.5], 0.04, [high, high + 0.08], {
            topRadius: 0.05,
            segments: 6,
        });
        context.addSurface(
            rectOf(center[0] - inner, center[1] - inner, center[0] + inner * 0.2, center[1] + inner),
            high,
            'table',
        );
    } else
        context.addSurface(
            rectOf(center[0] - inner, center[1] - inner, center[0] + inner, center[1] + inner),
            high,
            'table',
        );
    for (const sign of [-1, 1]) {
        if (random.chance(0.15)) continue;

        const out = random.range(0.55, 0.95);
        const offset = frame.point(random.range(-0.2, 0.2), sign * out);
        const base = frame.point(0, 0);
        addPlainChair(context, {
            position: [center[0] + offset[0] - base[0], center[1] + offset[1] - base[1]],
            turns: frame.facingAcross(sign > 0 ? -1 : 1),
            pose: { yaw: random.range(-0.2, 0.2) },
        });
    }
};

/**
 * The way out: a row of checkout lanes across the store, their tills dark, one lane light left on, and on
 * the far side a few café tables with the chairs not put up.
 */
const checkouts: Archetype = {
    zone: 'furnitureStore',
    label: 'Checkouts',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        storeLights(context, frame);
        const flow = random.chance(0.5) ? 1 : -1;
        const line = size / 2 + random.range(-1, 1);
        const pitch = random.pick([2.3, 2.3, 2.6]);
        for (let across = 1.4; across < size - 1; across += pitch) {
            const position = frame.point(line, across);
            const placement: PropPlacement = { position, turns: frame.facingAlong(flow) };
            if (random.chance(0.1) || !context.placement.claim(footprintOf(placement, [2.1, 3]))) continue;

            addCheckout(context, placement, random.chance(0.15));
            // A basket or two left in the lane's mouth, or a trolley let go.
            const mouth = frame.point(line - flow * random.range(1.8, 2.8), across + random.range(-0.5, 0.5));
            if (random.chance(0.3) && context.placement.claim(rectAround(mouth, 0.3)))
                context.withFrame({ position: mouth, turns: 0, pose: { yaw: random.range(-3, 3) } }, () => {
                    context.mesh.box(
                        random.pick(['signOrange', 'signOrange', 'signalRed', 'plasticWhite'] as const),
                        [-0.2, 0, -0.14],
                        [0.2, 0.22, 0.14],
                        ['bottom'],
                    );
                    context.addSurface(rectOf(-0.16, -0.1, 0.16, 0.1), 0.22, 'table');
                });
            else if (random.chance(0.2) && context.placement.claim(rectAround(mouth, 0.5)))
                addTrolley(
                    context,
                    { position: mouth, turns: frame.facingAlong(flow), pose: askew(random, 0.15) },
                    false,
                );
            const shelf = frame.point(line - flow * 2.1, across - 0.1);
            if (random.chance(0.5) && context.placement.claim(rectAround(shelf, 0.6, 0.6)))
                addShelving(
                    context,
                    { position: shelf, turns: frame.facingAlong(flow) },
                    1,
                    random.pick([1, 1.3, 1.6]),
                );
        }
        for (const across of [3, 8, 13])
            addFloorArrow(context, frame.point(line + flow * 3.2, across), headingAlong(frame, flow));
        addHangingSign(context, frame.point(line + flow * 2, size / 2), frame.axis === 'x' ? 'z' : 'x', 3, 3);
        const cafe = line + flow * 5.2;
        for (let table = random.integer(1, 4); table > 0; table--) {
            const center = frame.point(cafe + flow * random.range(0, 1.5), random.range(2, size - 2));
            if (context.placement.claim(rectAround(center, 0.95))) addCafeTable(context, center, frame);
        }
    },
};

export const furnitureStoreArchetypes = {
    ...furnitureStoreHallArchetypes,
    showroomPath,
    warehouse,
    bedDepartment,
    checkouts,
} satisfies Record<string, Archetype>;
