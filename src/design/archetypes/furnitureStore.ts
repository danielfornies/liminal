import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addPlainChair } from '../../construction/elements/surreal';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addShelving } from '../../construction/props/basementProps';
import { addArmchair, addBed, addLampTable } from '../../construction/props/grandProps';
import {
    addBookcase,
    addDiningTable,
    addFloorLamp,
    addIronBed,
    addSofa,
    addStandingMirror,
    addTelevision,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { addRockingHorse, addTricycle } from '../../construction/props/sculptureProps';
import { addPlant } from '../../construction/props/spaProps';
import {
    addCheckout,
    addCoffeeTable,
    addFloorArrow,
    addHangingSign,
    addPalletRack,
    addPriceTag,
    addShowroomPendant,
} from '../../construction/props/storeProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, ceilingLightGrid, footprintOf, nudged, preferredAxis, solidSides } from './recipes';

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
const covers = ['sofaGrey', 'sofaOat', 'fabric', 'velvet', 'fabricDark'] as const;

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

/** How each kind of room set is furnished. */
const roomSets = {
    living: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [0.6, 3.4]);
        placeInBay(context, bay, [0, 0.6], [2.2, 0.95], 0, (p) => addSofa(context, p, random.pick(covers), 2.2));
        placeInBay(context, bay, [random.range(-0.2, 0.2), 2], [1.1, 0.6], 0, (p) => addCoffeeTable(context, p), 0.12);
        const side = random.chance(0.5) ? 1 : -1;
        placeInBay(
            context,
            bay,
            [side * 1.45, 2.2],
            [0.9, 0.9],
            side > 0 ? 3 : 1,
            (p) => addArmchair(context, p, random.pick(covers)),
            0.14,
        );
        placeInBay(
            context,
            bay,
            [-side * (bayWidth(bay) / 2 - 0.35), 0.45],
            [0.5, 0.5],
            0,
            (p) => addFloorLamp(context, p, random.chance(0.2)),
            0.3,
        );
        placeInBay(context, bay, [0, 3.7], [0.75, 0.5], 2, (p) => addTelevision(context, p, random.chance(0.15)), 0.1);
    },
    dining: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [1, 3.8]);
        const seats = random.pick([4, 6]);
        if (
            placeInBay(
                context,
                bay,
                [0, 2.4],
                [seats === 6 ? 2.2 : 1.6, 1.9],
                random.pick([0, 1] as const),
                (p) =>
                    addDiningTable(context, p, {
                        seats,
                        material: random.pick(['birch', 'woodPanel'] as const),
                        chairs: true,
                    }),
                0.1,
            )
        ) {
            const [x, z] = bay.frame.point((bay.along[0] + bay.along[1]) / 2, bay.back + bay.facing * 2.4);
            addShowroomPendant(context, [x, z], 1.6, {
                shade: random.pick(['plasticWhite', 'brass', 'roomSetNavy'] as const),
                lit: random.chance(0.35),
            });
        }
        placeInBay(context, bay, [0, 0.3], [1.2, 0.35], 0, (p) => addBookcase(context, p, 1.2, 'birch'));
    },
    bedroom: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [1.6, 3.4]);
        placeInBay(context, bay, [0, 1.25], [1.7, 2.25], 0, (p) =>
            addBed(context, p, random.pick(['quilt', 'linen', 'sofaOat', 'damask'] as const)),
        );
        for (const side of [-1, 1])
            placeInBay(
                context,
                bay,
                [side * 1.25, 0.4],
                [0.6, 0.6],
                0,
                (p) => addLampTable(context, p, random.chance(0.3)),
                0.2,
            );
        if (bayWidth(bay) > 3.8)
            placeInBay(context, bay, [bayWidth(bay) / 2 - 0.6, 3.6], [1.2, 0.65], 2, (p) =>
                addWardrobe(context, p, 'birch'),
            );
    },
    study: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        placeInBay(context, bay, [-0.7, 0.2], [1.2, 0.35], 0, (p) => addBookcase(context, p, 1.2, 'birch'));
        placeInBay(context, bay, [0.7, 0.2], [1.2, 0.35], 0, (p) => addBookcase(context, p, 1.2, 'birch'));
        placeInBay(context, bay, [0, 2], [1.4, 0.75], 2, (p) => addDesk(context, p, 1.4), 0.06);
        placeInBay(context, bay, [0.1, 2.75], [0.65, 0.65], 2, (p) =>
            addOfficeChair(context, { ...p, pose: { yaw: random.range(-0.9, 0.9) } }),
        );
        placeInBay(
            context,
            bay,
            [-(bayWidth(bay) / 2 - 0.35), 2.2],
            [0.5, 0.5],
            0,
            (p) => addFloorLamp(context, p, random.chance(0.3)),
            0.3,
        );
    },
    nursery: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        bayRug(context, bay, [1.2, 3.6]);
        placeInBay(context, bay, [-(bayWidth(bay) / 2 - 0.65), 1.15], [1, 2.1], 0, (p) =>
            addIronBed(context, p, 'plasticWhite'),
        );
        placeInBay(context, bay, [0.7, 2.4], [0.5, 1.2], 1, (p) => addRockingHorse(context, p, 'birch'), 0.2);
        placeInBay(
            context,
            bay,
            [0.9, 0.8],
            [0.6, 0.8],
            random.pick([0, 1, 2, 3] as const),
            (p) => addTricycle(context, p),
            0.5,
        );
    },
    wardrobes: (context: ChunkContext, bay: Bay) => {
        const { random } = context;
        const count = Math.floor((bayWidth(bay) - 0.2) / 1.25);
        for (let index = 0; index < count; index++) {
            const offset = (index - (count - 1) / 2) * 1.25;
            placeInBay(context, bay, [offset, 0.4], [1.2, 0.65], 0, (p) =>
                addWardrobe(context, p, random.pick(['birch', 'woodPanel', 'plasticWhite'] as const)),
            );
        }
        placeInBay(context, bay, [0, 2.8], [0.8, 0.55], 2, (p) => addStandingMirror(context, p), 0.1);
    },
} as const;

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
                if (edge.kind === 'wall')
                    addWallPanel(context, side, [start + 0.15, end - 0.15], [0.12, 2.7], color, 'baseboard');
                const isPassage = !!doorway && edge.kind !== 'open' && doorway[0] < end && doorway[1] > start;
                if (isPassage) passageBay(context, bay);
                else
                    roomSets[
                        random.weighted({ living: 3, dining: 2, bedroom: 2, study: 1.4, nursery: 1, wardrobes: 1 })
                    ](context, bay);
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

/** A flat-pack left leaning on a rack's end, or a dropped pallet, in a cross aisle. */
const leaveFlatPacks = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, mesh } = context;
    for (let pack = random.integer(0, 2); pack > 0; pack--) {
        const position = frame.point(random.range(7, 9), random.pick([3, 8, 13]) + random.pick([-0.5, 0.5]));
        if (!context.placement.claim(rectAround(position, 0.6))) continue;

        const turns = random.pick([0, 1, 2, 3] as const);
        context.withFrame({ position, turns, pose: { yaw: random.range(-0.5, 0.5) } }, () => {
            if (random.chance(0.5))
                mesh.orientedBox('cardboard', [0, 0.95, 0], [0.18, 1.8, 1.2], [random.range(0.08, 0.14), 0, 0]);
            else mesh.box('woodPanel', [-0.5, 0, -0.6], [0.5, 0.14, 0.6]);
            context.addBoxCollider({ x0: -0.5, z0: -0.6, x1: 0.5, z1: 0.6 });
        });
    }
};

/** A flat warehouse trolley, its handle at -z, a box or two left on it. */
const addFlatCart = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('metalPaint', [-0.32, 0.22, -0.75], [0.32, 0.26, 0.75]);
        for (const x of [-0.26, 0.26])
            for (const z of [-0.65, 0.65]) mesh.cylinder('rubber', [x, z], 0.08, [0.02, 0.2], { segments: 8 });
        mesh.tube('metalPaint', [-0.28, 0.26, -0.75], [-0.28, 1.05, -0.78], 0.015, 5);
        mesh.tube('metalPaint', [0.28, 0.26, -0.75], [0.28, 1.05, -0.78], 0.015, 5);
        mesh.tube('metalPaint', [-0.28, 1.05, -0.78], [0.28, 1.05, -0.78], 0.015, 5);
        for (let box = random.integer(0, 3); box > 0; box--) {
            const y = 0.26 + (3 - box) * 0.12;
            const [slip, turn] = [random.range(-0.05, 0.05), random.range(-0.08, 0.08)];
            mesh.orientedBox(
                'cardboard',
                [slip, y + 0.055, 0.05],
                [0.56, 0.11, 1.3 - random.range(0, 0.3)],
                [0, turn, 0],
            );
        }
        context.addBoxCollider({ x0: -0.34, z0: -0.8, x1: 0.34, z1: 0.77 });
    });

/**
 * The self-serve warehouse: pallet racking three storeys high in long rows, flat-packed boxes on every
 * level, a cross aisle through the middle, and a sign hanging over it with nothing written on it.
 */
const warehouse: Archetype = {
    zone: 'furnitureStore',
    label: 'Warehouse',
    weight: 2,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(9);
        const frame = axisFrame(preferredAxis(context));
        storeLights(context, frame);
        const levels = [0, 2.2, 4.4, 6.4];
        const walls = solidSides(context);
        const rows: { across: number; sides: (1 | -1)[] }[] = [
            ...(walls.includes(frame.acrossSides[0]) ? [{ across: 0.9, sides: [1] as (1 | -1)[] }] : []),
            { across: 5.2, sides: [-1, 1] },
            { across: 10.8, sides: [-1, 1] },
            ...(walls.includes(frame.acrossSides[1]) ? [{ across: size - 0.9, sides: [-1] as (1 | -1)[] }] : []),
        ];
        for (const row of rows) {
            for (const sign of row.sides) {
                const across = row.sides.length === 2 ? row.across + sign * 0.6 : row.across;
                for (const range of [
                    [1.2, 6.6],
                    [9.4, 14.8],
                ] as Vec2[]) {
                    const placement: PropPlacement = {
                        position: frame.point((range[0] + range[1]) / 2, across),
                        turns: frame.axis === 'x' ? 0 : 1,
                    };
                    if (context.placement.claim(footprintOf(placement, [5.5, 1.2])))
                        addPalletRack(context, placement, 2, levels);
                }
            }
        }
        for (const across of [3, 8, 13]) {
            mesh.level('paintYellow', frame.rect([0.4, size - 0.4], [across - 0.04, across + 0.04]), 0.004);
        }
        addHangingSign(context, frame.point(8, random.pick([3, 8, 13])), frame.axis, 2.4, 5.6);
        for (let cart = random.integer(0, 2); cart > 0; cart--) {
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
        const cover = random.pick(['quilt', 'linen', 'sofaOat', 'damask', 'fabric'] as const);
        for (let across = 1.6; across < size - 1; across += 2.6) {
            if (Math.abs(across - aisle) < 1.8) continue;
            for (let along = 2; along < size - 1.2; along += 3.3) {
                const base: PropPlacement = { position: frame.point(along, across), turns: frame.facingAlong(1) };
                if (!context.placement.claim(footprintOf(base, [1.7, 2.25]))) continue;

                const placement = nudged(random, base, 0.07);
                addBed(context, placement, random.chance(0.8) ? cover : random.pick(covers));
                if (random.chance(0.3))
                    addShowroomPendant(context, placement.position, 2.1, {
                        shade: 'plasticWhite',
                        lit: random.chance(0.25),
                    });
            }
        }
        for (const side of solidSides(context))
            addWallPanel(context, side, [1, size - 1], [0.12, 3], random.pick(roomSetColors), 'baseboard');
    },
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
        for (let across = 1.4; across < size - 1; across += 2.3) {
            const position = frame.point(line, across);
            const placement: PropPlacement = { position, turns: frame.facingAlong(flow) };
            if (!context.placement.claim(footprintOf(placement, [2.1, 3]))) continue;

            addCheckout(context, placement, random.chance(0.15));
            // A basket or two left in the lane's mouth.
            const basket = frame.point(line - flow * random.range(1.8, 2.8), across + random.range(-0.5, 0.5));
            if (random.chance(0.3) && context.placement.claim(rectAround(basket, 0.3)))
                context.withFrame({ position: basket, turns: 0, pose: { yaw: random.range(-3, 3) } }, () =>
                    context.mesh.box('signOrange', [-0.2, 0, -0.14], [0.2, 0.22, 0.14], ['bottom']),
                );
            const shelf = frame.point(line - flow * 2.1, across - 0.1);
            if (random.chance(0.5) && context.placement.claim(rectAround(shelf, 0.6, 0.6)))
                addShelving(context, { position: shelf, turns: frame.facingAlong(flow) }, 1, 1.3);
        }
        for (const across of [3, 8, 13])
            addFloorArrow(context, frame.point(line + flow * 3.2, across), headingAlong(frame, flow));
        addHangingSign(context, frame.point(line + flow * 2, size / 2), frame.axis === 'x' ? 'z' : 'x', 3, 3);
        const cafe = line + flow * 5.2;
        for (let table = random.integer(1, 3); table > 0; table--) {
            const center = frame.point(cafe + flow * random.range(0, 1.5), random.range(2, size - 2));
            if (!context.placement.claim(rectAround(center, 0.95))) continue;

            const radius = random.range(0.35, 0.48);
            context.mesh.cylinder(
                random.pick(['birch', 'woodPanel', 'plasticWhite'] as const),
                center,
                radius,
                [0.72, 0.75],
                {
                    segments: 14,
                },
            );
            context.mesh.cylinder('chrome', center, 0.03, [0, 0.72], { segments: 6 });
            context.addCircleCollider(center, radius);
            if (random.chance(0.4))
                context.mesh.cylinder('plasticWhite', [center[0] + 0.1, center[1] - 0.08], 0.04, [0.75, 0.83], {
                    topRadius: 0.05,
                    segments: 6,
                });
            for (const sign of [-1, 1]) {
                if (random.chance(0.15)) continue;

                const [x, z] = center;
                const out = random.range(0.55, 0.95);
                const offset = frame.point(random.range(-0.2, 0.2), sign * out);
                const base = frame.point(0, 0);
                addPlainChair(context, {
                    position: [x + offset[0] - base[0], z + offset[1] - base[1]],
                    turns: frame.facingAcross(sign > 0 ? -1 : 1),
                    pose: { yaw: random.range(-0.8, 0.8) },
                });
            }
        }
    },
};

export const furnitureStoreArchetypes = {
    showroomPath,
    warehouse,
    bedDepartment,
    checkouts,
} satisfies Record<string, Archetype>;
