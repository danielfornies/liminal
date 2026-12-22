import type { ChunkContext } from '../../construction/ChunkContext';
import { letDaylightIn } from '../../construction/elements/backlit';
import { addPlainChair } from '../../construction/elements/surreal';
import { addShelving } from '../../construction/props/basementProps';
import { addBed } from '../../construction/props/grandProps';
import { addFootstool, addIronBed, addSofa, addWardrobe } from '../../construction/props/homeProps';
import { addMailTrolley } from '../../construction/props/officeProps';
import { addRockingHorse, addTricycle } from '../../construction/props/sculptureProps';
import { addPlant } from '../../construction/props/spaProps';
import {
    addCafeCounter,
    addDisplayKitchen,
    addFloorArrow,
    addGlasswareUnit,
    addGoodsBin,
    addHangingSign,
    addLampStand,
    addMattressTower,
    addPriceTag,
    addReturnsDesk,
    addRugRack,
    addShowroomPendant,
    addTextileBolts,
    addToyShelf,
    addTrayLine,
    addTrolleyBay,
} from '../../construction/props/storeProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    askew,
    axisFrame,
    ceilingLightGrid,
    claimAgainstRoomWall,
    footprintOf,
    nudged,
    preferredAxis,
    randomTurns,
    solidSides,
} from './recipes';

const storeLights = (context: ChunkContext, frame: AxisFrame, dead = 0.18): void =>
    ceilingLightGrid(context, { kind: 'tube', spacing: 4, axis: frame.axis, odds: { flickering: 0.06, dead } });

const headingAlong = (frame: AxisFrame, sign: 1 | -1): number =>
    frame.axis === 'x' ? (sign > 0 ? 0 : Math.PI) : sign > 0 ? Math.PI / 2 : -Math.PI / 2;

const wholeRoom = (context: ChunkContext): Rect => rectOf(0, 0, context.size, context.size);

const hug = (context: ChunkContext, side: Side, size: Vec2, depth: number, offset = 0): PropPlacement | null =>
    claimAgainstRoomWall(context, wholeRoom(context), side, size, depth, offset);

const storeGlasses = ['backlitPanes', 'backlitPanesWarm', 'backlitMilk', 'backlitGlassBlock'] as const;

/** The store's glass front: walls of frosted day, put up first so the lamps near them stay off. */
const letStoreDay = (
    context: ChunkContext,
    odds: number,
    layout?: 'wall' | 'tall' | 'clerestory' | 'ribbon',
): boolean => {
    const { random } = context;
    if (!random.chance(odds)) return false;

    return (
        letDaylightIn(context, random, { walls: random.integer(1, 2), glass: random.pick(storeGlasses), layout }) > 0
    );
};

const bayRows = (frame: AxisFrame, size: number) => [
    { side: frame.acrossSides[0], back: 0.5, facing: 1 as const },
    { side: frame.acrossSides[1], back: size - 0.5, facing: -1 as const },
];

/** Display kitchens along both walls of an aisle, islands in front of some, pendants over them, tiled splashbacks. */
const kitchenShowroom: Archetype = {
    zone: 'furnitureStore',
    label: 'Kitchen showroom',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.3, 'tall');
        for (const row of bayRows(frame, size)) {
            for (let along = 2.2; along < size - 1.8; along += 4.4) {
                if (random.chance(0.12)) continue;

                const island = random.chance(0.45);
                const reach = island ? 3.2 : 1.1;
                const near = row.back;
                const far = row.back + row.facing * reach;
                const footprint = frame.rect(
                    [along - 2, along + 2],
                    [Math.min(near, far) - 0.1, Math.max(near, far) + 0.1],
                );
                if (!context.placement.claim(footprint)) continue;

                addDisplayKitchen(
                    context,
                    { position: frame.point(along, row.back), turns: frame.facingAcross(row.facing) },
                    3.6,
                    island,
                );
                if (island) {
                    const [x, z] = frame.point(along, row.back + row.facing * 1.6);
                    const dead = context.lampsOffAt([x, z]);
                    addShowroomPendant(context, [x, z], 1.7, {
                        shade: random.pick(['plasticWhite', 'brass', 'lampShadeBlack'] as const),
                        lit: !dead && random.chance(0.3),
                    });
                }
            }
        }
        for (let along = 1.6; along < size - 1; along += 2.8)
            addFloorArrow(context, frame.point(along, size / 2), headingAlong(frame, 1));
        addHangingSign(context, frame.point(random.range(4, 12), size / 2), frame.axis === 'x' ? 'z' : 'x', 2.2, 3.1);
        const tag = frame.point(random.range(4, 12), size / 2 + 1.7);
        if (context.placement.claim(rectAround(tag, 0.3)))
            addPriceTag(context, { position: tag, turns: randomTurns(random), pose: askew(random, 0.6) });
        storeLights(context, frame);
    },
};

/** A forest of standing lamps and pendants, almost all of them dark, the few that are lit near the entrance's day left off. */
const lampForest: Archetype = {
    zone: 'furnitureStore',
    label: 'Lighting department',
    weight: 1.8,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        // The glass front first: lamps by it stay dark and the day does their work.
        letStoreDay(context, 0.8, random.pick(['wall', 'tall'] as const));
        let casting = 0;
        const pitch = random.pick([1.9, 2.1]);
        for (let along = 1.5; along < size - 1.2; along += pitch)
            for (let across = 1.5; across < size - 1.2; across += pitch) {
                if (random.chance(0.18)) continue;

                const position = frame.point(along + random.range(-0.25, 0.25), across + random.range(-0.25, 0.25));
                if (!context.placement.claim(rectAround(position, 0.3))) continue;

                const lit = !context.lampsOffAt(position) && random.chance(0.12);
                const castsLight = lit && casting < 5 && random.chance(0.5);
                if (castsLight) casting++;
                addLampStand(context, { position, turns: randomTurns(random) }, { lit, castsLight });
            }
        for (let pendant = random.integer(6, 14); pendant > 0; pendant--) {
            const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
            if (!context.placement.claim(rectAround(position, 0.3))) continue;

            const lit = !context.lampsOffAt(position) && random.chance(0.15);
            addShowroomPendant(context, position, random.range(1.7, 2.8), {
                shade: random.pick(['plasticWhite', 'brass', 'lampShadeRed', 'lampShadeLinen', 'metalDark'] as const),
                lit,
            });
        }
        addHangingSign(context, frame.point(size / 2, size / 2), frame.axis === 'x' ? 'z' : 'x', 2.4, 3.4);
        storeLights(context, frame, 0.5);
    },
};

/** Rugs hung on frames to be flipped through, bolts of cloth in racks, rugs laid out on the floor under the price tags. */
const textileHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Rug and textile hall',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.5, 'clerestory');
        for (const along of [4, 8, 12])
            for (const across of [3, 13]) {
                if (random.chance(0.15)) continue;

                const spot = frame.point(along, across);
                const pad = frame.axis === 'x' ? rectAround(spot, 1.2, 0.5) : rectAround(spot, 0.5, 1.2);
                if (context.placement.claim(pad))
                    addRugRack(context, { position: spot, turns: frame.facingAcross(across < 8 ? 1 : -1) });
            }
        for (const side of solidSides(context).slice(0, 2)) {
            const bolts = hug(context, side, [2.1, 0.7], 0.35, random.range(-4, 4));
            if (bolts) addTextileBolts(context, bolts, 3);
        }
        for (let rug = random.integer(3, 6); rug > 0; rug--) {
            const [w, d] = [random.range(1.6, 2.6), random.range(1.2, 2)];
            const centre: Vec2 = [random.range(2.5, size - 2.5), random.range(5.4, size - 5.4)];
            const rect = rectAround(centre, w / 2, d / 2);
            if (context.placement.claim(rect))
                context.mesh.level(
                    random.pick(['rugRed', 'rugBlue', 'rugOchre', 'bedroomRug', 'hotelCarpet'] as const),
                    rect,
                    0.008,
                );
        }
        for (let bin = random.integer(1, 3); bin > 0; bin--) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (context.placement.claim(rectAround(position, 0.8, 0.5)))
                addGoodsBin(context, { position, turns: randomTurns(random) });
        }
        addHangingSign(context, frame.point(8, 8), frame.axis === 'x' ? 'z' : 'x', 2.2, 3.2);
        storeLights(context, frame);
    },
};

/** Primary colours on a play mat: toy shelves, small beds made up, a rocking horse, tricycles left where the children dropped them. */
const childrensDepartment: Archetype = {
    zone: 'furnitureStore',
    label: "Children's department",
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.35, 'ribbon');
        const mats = ['toyRed', 'toyBlue', 'toyYellow', 'toyTeal'] as const;
        const mat = rectAround([size / 2, size / 2], random.range(3, 4.5), random.range(3, 4.5));
        if (context.placement.claim(mat)) {
            const cells = 4;
            const [w, d] = [(mat.x1 - mat.x0) / cells, (mat.z1 - mat.z0) / cells];
            for (let i = 0; i < cells; i++)
                for (let j = 0; j < cells; j++)
                    context.mesh.level(
                        mats[(i + j + (i > 1 ? 1 : 0)) % mats.length],
                        rectOf(mat.x0 + i * w, mat.z0 + j * d, mat.x0 + (i + 1) * w, mat.z0 + (j + 1) * d),
                        0.006,
                    );
        }
        for (const side of solidSides(context)) {
            const shelf = hug(context, side, [1.3, 0.4], 0.2, random.range(-4, 4));
            if (shelf) addToyShelf(context, shelf, random.integer(3, 5));
        }
        for (let bed = random.integer(1, 3); bed > 0; bed--) {
            const position = frame.point(random.range(2.5, size - 2.5), random.pick([2.2, size - 2.2]));
            if (context.placement.claim(rectAround(position, 1.0, 1.1)))
                addIronBed(
                    context,
                    { position, turns: randomTurns(random) },
                    random.pick(['plasticWhite', 'metalPaint'] as const),
                );
        }
        for (let toy = random.integer(2, 4); toy > 0; toy--) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (!context.placement.claim(rectAround(position, 0.6))) continue;

            const placement: PropPlacement = { position, turns: randomTurns(random), pose: askew(random, 1.2) };
            if (random.chance(0.5))
                addRockingHorse(context, placement, random.pick(['storePine', 'birch', 'woodPanel'] as const));
            else addTricycle(context, placement, random.pick(['plasticRed', 'toyBlue', 'toyYellow'] as const));
        }
        for (let stool = 0; stool < 4; stool++) {
            const position: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
            if (context.placement.claim(rectAround(position, 0.35)))
                addFootstool(context, { position, turns: randomTurns(random) });
        }
        storeLights(context, frame);
    },
};

/** A table of the restaurant: an oblong top on two trestles, four chairs not put up, a tray and a cup left on it. */
const addRestaurantTable = (context: ChunkContext, frame: AxisFrame, centre: Vec2): void => {
    const { random, mesh } = context;
    const [length, width, high] = [1.4, 0.8, 0.74];
    const turns = frame.axis === 'x' ? 0 : 1;
    context.withFrame({ position: centre, turns }, () => {
        mesh.roundedBox(
            random.pick(['birch', 'woodPanel', 'plasticWhite', 'storePine'] as const),
            [-length / 2, high - 0.03, -width / 2],
            [length / 2, high, width / 2],
            0.01,
            1,
        );
        for (const x of [-length / 2 + 0.1, length / 2 - 0.1])
            mesh.box('chrome', [x - 0.025, 0, -width / 2 + 0.05], [x + 0.025, high - 0.03, width / 2 - 0.05]);
        context.addBoxCollider({ x0: -length / 2, z0: -width / 2, x1: length / 2, z1: width / 2 });
        context.addSurface(
            rectOf(-length / 2 + 0.1, -width / 2 + 0.1, length / 2 - 0.1, width / 2 - 0.1),
            high,
            'table',
        );
        if (random.chance(0.3)) {
            mesh.box('plasticBeige', [-0.3, high, -0.18], [0.1, high + 0.02, 0.18]);
            mesh.cylinder('plasticWhite', [0.2, 0.05], 0.04, [high, high + 0.08], { topRadius: 0.05, segments: 6 });
        }
    });
    for (const side of [-1, 1])
        for (const slot of [-0.35, 0.35]) {
            if (random.chance(0.15)) continue;

            const offset = frame.axis === 'x' ? [slot, side * 0.62] : [side * 0.62, slot];
            addPlainChair(
                context,
                {
                    position: [centre[0] + offset[0], centre[1] + offset[1]],
                    turns: frame.facingAcross(side > 0 ? -1 : 1),
                    pose: { yaw: random.range(-0.25, 0.25) },
                },
                random.pick(['birch', 'teak'] as const),
            );
        }
};

/**
 * The restaurant above the showrooms, set out as a works canteen is: a serving line of hot dishes along a
 * wall with its tray slide and queue, and rows of oblong tables for four on the open floor, a trolley of trays
 * to be cleared standing by.
 */
const cafeCanteen: Archetype = {
    zone: 'furnitureStore',
    label: 'Restaurant',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.8, 'wall');
        const walls = solidSides(context);
        const queueDepth = 3.2;
        for (const side of random.shuffle(walls).slice(0, 1)) {
            const length = random.pick([4.6, 5.6, 6.4]);
            const line = hug(context, side, [length, 1.5], 0.45, random.range(-2, 2));
            if (!line) continue;

            addTrayLine(context, line, length);
            // The queue's floor stays clear all the way to the line's ends.
            const [x, z] = line.position;
            const reach = length / 2 + 0.4;
            const strip = {
                n: rectOf(x - reach, 0, x + reach, queueDepth),
                s: rectOf(x - reach, size - queueDepth, x + reach, size),
                w: rectOf(0, z - reach, queueDepth, z + reach),
                e: rectOf(size - queueDepth, z - reach, size, z + reach),
            }[side];
            context.placement.reserve(strip);
        }
        const pitch = random.pick([2.6, 2.8]);
        for (let along = 2.6; along < size - 1.6; along += pitch)
            for (let across = 3.2; across < size - 2; across += 2.6) {
                if (random.chance(0.2)) continue;

                const centre = frame.point(along, across);
                if (context.placement.claim(rectAround(centre, 0.95))) addRestaurantTable(context, frame, centre);
            }
        for (const spot of [
            [2, 2],
            [size - 2, size - 2],
        ] as Vec2[])
            if (context.placement.claim(rectAround(spot, 0.45)))
                addPlant(context, { position: spot, turns: 0 }, random.range(1.3, 2));
        const trolley: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
        if (context.placement.claim(rectAround(trolley, 0.6)))
            addMailTrolley(context, { position: trolley, turns: randomTurns(random) });
        storeLights(context, frame, 0.25);
    },
};

/** A counter under an orange sign, a queue laid out with posts and tape for no one, and boxes brought back and never put away. */
const returnsHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Returns hall',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.25, 'tall');
        const desk = frame.point(size - 3, size / 2);
        const footprint = frame.axis === 'x' ? rectAround(desk, 1.2, 2) : rectAround(desk, 2, 1.2);
        if (context.placement.claim(footprint))
            addReturnsDesk(context, { position: desk, turns: frame.facingAlong(-1) }, 3.2);
        // A zigzag of posts and belts, the queue the store expects.
        for (let lane = 0; lane < 3; lane++) {
            const across = size / 2 - 2.4 + lane * 2.4;
            for (const along of [3.2, 8]) {
                const post = frame.point(along, across);
                if (!context.placement.claim(rectAround(post, 0.12))) continue;

                context.mesh.cylinder('chrome', post, 0.03, [0, 0.9], { segments: 6 });
                context.mesh.cylinder('metalDark', post, 0.14, [0, 0.025], { segments: 8 });
                context.addCircleCollider(post, 0.1);
                const next = frame.point(along + 4.8, across);
                context.mesh.tube(
                    'signOrange',
                    [post[0], 0.85, post[1]],
                    [(post[0] + next[0]) / 2, 0.78, (post[1] + next[1]) / 2],
                    0.012,
                    3,
                );
            }
        }
        for (let box = random.integer(3, 8); box > 0; box--) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (!context.placement.claim(rectAround(position, 0.6))) continue;

            context.withFrame({ position, turns: randomTurns(random), pose: askew(random, 0.6) }, () => {
                const [w, h, d] = [random.range(0.4, 1.2), random.range(0.2, 0.8), random.range(0.4, 0.7)];
                context.mesh.box('cardboard', [-w / 2, 0, -d / 2], [w / 2, h, d / 2]);
                context.mesh.box('plasticBeige', [-0.03, h, -d / 2], [0.03, h + 0.004, d / 2]);
                context.addBoxCollider({ x0: -w / 2, z0: -d / 2, x1: w / 2, z1: d / 2 });
            });
        }
        addHangingSign(context, frame.point(size - 4, size / 2), frame.axis === 'x' ? 'z' : 'x', 2.8, 3.2);
        storeLights(context, frame);
    },
};

/** Beds made up along the walls to lie on, and behind them mattresses stacked to the rafters on pallets, ladders against them, ticking in every blue and grey. */
const mattressHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Mattress hall',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(8);
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.3, 'clerestory');
        // The beds to lie on, made up in a row along each wall as a store tries them: the way a shopper tests one.
        const cover = random.pick(['quilt', 'linen', 'sofaOat', 'fabric', 'sofaGrey'] as const);
        for (const across of [1.8, size - 1.8])
            for (let along = 2.3; along < size - 1.5; along += 3.4) {
                if (random.chance(0.12)) continue;

                const base: PropPlacement = { position: frame.point(along, across), turns: frame.facingAlong(1) };
                if (context.placement.claim(footprintOf(base, [1.7, 2.25])))
                    addBed(context, nudged(random, base, 0.05), cover);
            }
        // Stock stacked behind them, the stacks the beds were chosen from.
        for (const across of [5.4, 8, 10.6])
            for (const along of [3, 7, 11]) {
                if (random.chance(0.2)) continue;

                const position = frame.point(along, across);
                const turns = frame.axis === 'x' ? 0 : 1;
                const pad = frame.axis === 'x' ? rectAround(position, 1.2, 1.1) : rectAround(position, 1.1, 1.2);
                if (context.placement.claim(pad))
                    addMattressTower(context, { position, turns, pose: askew(random, 0.04) }, random.integer(5, 24));
            }
        addHangingSign(context, frame.point(size / 2, size / 2), frame.axis === 'x' ? 'z' : 'x', 2.6, 5.4);
        storeLights(context, frame, 0.3);
    },
};

/**
 * The market hall, laid out as a shop of small goods is: a double-sided gondola of shelving down the middle of
 * each half, bins of cutlery, mugs and candles in rows between them under a hanging sign, glass shelves along
 * the walls.
 */
const marketHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Market hall',
    weight: 1.8,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.55, random.pick(['clerestory', 'ribbon'] as const));
        // A gondola is two runs of shelving back to back, a little under head height so a shopper sees over it.
        const gondola = random.pick([3.8, 12.2]);
        for (let along = 2.2; along < size - 1.2; along += 2.4)
            for (const facing of [1, -1] as const) {
                const placement: PropPlacement = {
                    position: frame.point(along, gondola + facing * 0.27),
                    turns: frame.facingAcross(facing),
                };
                if (context.placement.claim(footprintOf(placement, [2.4, 0.5])))
                    addShelving(context, placement, 2.4, 1.6);
            }
        for (const across of [7.2, 8.8, gondola < 8 ? 11.4 : 4.6]) {
            for (let along = 2.4; along < size - 1.6; along += 1.5) {
                if (random.chance(0.25)) continue;

                const position = frame.point(along, across);
                const pad = frame.axis === 'x' ? rectAround(position, 0.65, 0.4) : rectAround(position, 0.4, 0.65);
                if (context.placement.claim(pad))
                    addGoodsBin(context, nudged(random, { position, turns: frame.axis === 'x' ? 0 : 1 }, 0.05));
            }
        }
        for (const side of solidSides(context)) {
            const unit = hug(context, side, [1.7, 0.45], 0.22, random.range(-4, 4));
            if (unit) addGlasswareUnit(context, unit, 1.6);
            if (random.chance(0.5)) {
                const shelves = hug(context, side, [2.2, 0.55], 0.27, random.range(-4, 4));
                if (shelves) addShelving(context, shelves, 2, 2);
            }
        }
        addHangingSign(context, frame.point(8, size / 2), frame.axis === 'x' ? 'z' : 'x', 2.8, 3.1);
        for (let along = 2; along < size - 1; along += 2.8)
            addFloorArrow(context, frame.point(along, size / 2), headingAlong(frame, 1));
        storeLights(context, frame);
    },
};

/**
 * The way out of the store: a hot-dog bistro at a wall with its queue posts, tall tables to stand at, trolley
 * bays nested with trolleys, a bin of bags, a glass front and arrows leading on to the doors.
 */
const exitBistro: Archetype = {
    zone: 'furnitureStore',
    label: 'Bistro and trolley bay',
    weight: 1.1,
    build: (context) => {
        const { random, size, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.9, 'wall');
        const [counterSide] = random.shuffle(solidSides(context));
        if (counterSide) {
            const counter = hug(context, counterSide, [3.6, 0.9], 0.45, random.range(-2.5, 2.5));
            if (counter) addCafeCounter(context, counter, 3.4, true);
        }
        // Tall round tables, chest high, with no chairs: nobody stays long.
        for (let across = 3; across < size - 2; across += 2.4)
            for (let along = 3.4; along < size - 2; along += 2.4) {
                if (random.chance(0.45)) continue;

                const [x, z] = frame.point(along, across);
                if (!context.placement.claim(rectAround([x, z], 0.45))) continue;

                mesh.cylinder(random.pick(['birch', 'plasticWhite', 'laminate'] as const), [x, z], 0.3, [1.02, 1.06], {
                    segments: 12,
                });
                mesh.cylinder('chrome', [x, z], 0.03, [0, 1.02], { segments: 6 });
                mesh.cylinder('chrome', [x, z], 0.2, [0, 0.015], { segments: 8 });
                context.addCircleCollider([x, z], 0.3);
                context.addSurface(rectOf(x - 0.2, z - 0.2, x + 0.2, z + 0.2), 1.06, 'table');
            }
        // Trolley bays along the walls the counter does not stand on, each a file of nested trolleys.
        for (const side of solidSides(context)
            .filter((wall) => wall !== counterSide)
            .slice(0, 2)) {
            const count = random.integer(4, 12);
            const bay = hug(context, side, [0.9, 0.6 + count * 0.2], 0.3, random.range(-3.5, 3.5));
            if (bay) addTrolleyBay(context, bay, count);
        }
        for (let along = 2; along < size - 1; along += 2.8)
            addFloorArrow(context, frame.point(along, size / 2), headingAlong(frame, 1));
        addHangingSign(context, frame.point(8, size / 2), frame.axis === 'x' ? 'z' : 'x', 2.6, 3.1);
        storeLights(context, frame, 0.15);
    },
};

/** A showroom of the things in it come apart: sofas on plinths facing a wall, wardrobes melting, beds stretched over the aisle. */
const dreamShowroom: Archetype = {
    zone: 'furnitureStore',
    label: 'Showroom of the unsold',
    weight: 0.8,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const across of [3.4, 8, 12.6])
            for (let along = 3; along < size - 2; along += 4.2) {
                const position = frame.point(along, across);
                const pad = frame.axis === 'x' ? rectAround(position, 1.4, 1.0) : rectAround(position, 1.0, 1.4);
                if (random.chance(0.15) || !context.placement.claim(pad)) continue;

                const turns = frame.facingAcross(across > 8 ? -1 : 1);
                const decay = randomPropDecay(random);
                const kind = random.weighted({ sofa: 3, wardrobe: 2, lamp: 1.5, bed: 1 });
                if (kind === 'sofa')
                    addSofa(
                        context,
                        { position, turns, decay },
                        random.pick(['sofaGrey', 'sofaOat', 'velvet', 'fabric'] as const),
                        2.2,
                    );
                else if (kind === 'wardrobe')
                    addWardrobe(
                        context,
                        { position, turns, decay },
                        random.pick(['birch', 'teak', 'storePine'] as const),
                    );
                else if (kind === 'lamp') addLampStand(context, { position, turns, decay }, { lit: true });
                else addIronBed(context, { position, turns, decay });
            }
        for (let along = 1.6; along < size - 1; along += 2.8)
            addFloorArrow(context, frame.point(along, size / 2), headingAlong(frame, random.chance(0.5) ? 1 : -1));
        storeLights(context, frame, 0.3);
    },
};

export const furnitureStoreHallArchetypes = {
    kitchenShowroom,
    lampForest,
    textileHall,
    childrensDepartment,
    cafeCanteen,
    returnsHall,
    mattressHall,
    marketHall,
    exitBistro,
    dreamShowroom,
} satisfies Record<string, Archetype>;
