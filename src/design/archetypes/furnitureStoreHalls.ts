import type { ChunkContext } from '../../construction/ChunkContext';
import { letDaylightIn } from '../../construction/elements/backlit';
import { addBed } from '../../construction/props/grandProps';
import { addSofa, addTelevision } from '../../construction/props/homeProps';
import {
    addGiantChair,
    addGiantTable,
    addHungCarpet,
    addLongIsland,
    addPaperLamp,
    addQueueBelt,
    addStoreClock,
    addTableChairsUp,
} from '../../construction/props/storeHallProps';
import {
    addAisleArrows,
    addCafeCounter,
    addDisplayKitchen,
    addHangingSign,
    addMattressTower,
    addReturnsDesk,
    addTrayLine,
    addTrolleyBay,
} from '../../construction/props/storeProps';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    askew,
    axisFrame,
    axisFrameTowards,
    ceilingLightGrid,
    claimAgainstRoomWall,
    footprintOf,
    nudged,
    preferredAxis,
    solidSides,
    twinsIn,
} from './recipes';
import { hangOnWall } from './schoolKit';

const storeLights = (context: ChunkContext, frame: AxisFrame, dead = 0.18): void =>
    ceilingLightGrid(context, { kind: 'tube', spacing: 4, axis: frame.axis, odds: { flickering: 0.06, dead } });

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

/** Hung or stood in a room of its own light: every tube off but a few, so what the hall is made of lights it. */
const nightLights = (context: ChunkContext, frame: AxisFrame): void => storeLights(context, frame, 0.8);

/** How far from a solid wall a run of cabinets stands, its back to it. */
const cabinetDepth = 0.35;

/**
 * One kitchen as long as the hall: a wall of cupboards without an end down each side, all the same, and between them an
 * island ten metres long under a row of brass lamps, with a stool to every one of them.
 */
const kitchenShowroom: Archetype = {
    zone: 'furnitureStore',
    label: 'Kitchen showroom',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        context.standAlone();
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        const island = { position: frame.point(size / 2, size / 2), turns: frame.facingAcross(1) };
        const length = [10.4, 7.4].find((long) => context.placement.claim(footprintOf(island, [long + 0.2, 2.4])));
        if (length) addLongIsland(context, island, length);
        for (const [side, facing] of [
            [frame.acrossSides[0], 1],
            [frame.acrossSides[1], -1],
        ] as const) {
            const across = facing === 1 ? cabinetDepth + 0.12 : size - cabinetDepth - 0.12;
            const isWhole = context.info.edges[side].shape.kind === 'wall';
            for (const [from, to] of (isWhole
                ? [[2, 14]]
                : [
                      [1.2, 5.6],
                      [10.4, 14.8],
                  ]) as Vec2[]) {
                const placement = { position: frame.point((from + to) / 2, across), turns: frame.facingAcross(facing) };
                if (
                    context.placement.claim(footprintOf(placement, [to - from, 0.7]), {
                        ignoreCorners: true,
                        borderMargin: 0,
                    })
                )
                    alike(() => addDisplayKitchen(context, placement, to - from));
            }
        }
        storeLights(context, frame, 0.5);
    },
};

/**
 * The lighting department: a hundred and more paper lamps, every one the same, hung in ranks at heights that rise and
 * fall across the hall like a swell of the sea. Nearly all of them are lit, and they are all the light there is.
 */
const lampForest: Archetype = {
    zone: 'furnitureStore',
    label: 'Lighting department',
    weight: 1.8,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        context.raiseCeiling(7.4);
        const [across, along, turn] = [random.range(0.45, 0.6), random.range(0.3, 0.45), random.range(0, 6)];
        const swell = (x: number, z: number) =>
            3.7 + Math.sin(x * across + turn) * 0.85 + Math.cos(z * along + turn * 0.7) * 0.65;
        const pitch = 1.3;
        for (let x = 1.5; x < size - 1; x += pitch)
            for (let z = 1.5; z < size - 1; z += pitch)
                if (context.clearOfStairs(rectAround([x, z], 0.4)))
                    addPaperLamp(context, [x, z], swell(x, z), random.chance(0.94));
        for (const [x, z] of [
            [4.6, 4.6],
            [11.4, 11.4],
        ])
            context.addLight([x, 2.6, z], { color: 0xffd9a6, candela: 15, behavior: steadyLight, fill: true });
    },
};

/**
 * The rug hall: carpets hung from rails near the ceiling almost to the floor, all of one pattern, in rows close enough to
 * make lanes of cloth. A carpet is missing from each row, never the same one twice running, so the way through winds.
 */
const textileHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Rug and textile hall',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        context.raiseCeiling(6.6);
        const frame = axisFrame(preferredAxis(context));
        const pile = random.pick(['carpetWine', 'carpetIndigo'] as const);
        const [wide, columns] = [2.7, 4];
        let gap = random.integer(0, columns - 1);
        for (let across = 2.6; across < size - 2; across += 2.15) {
            gap = (gap + random.integer(1, columns - 1)) % columns;
            for (let column = 0; column < columns; column++) {
                if (column === gap) continue;

                const along = size / 2 + (column - (columns - 1) / 2) * (wide + 0.12);
                const carpet = { position: frame.point(along, across), turns: frame.facingAcross(1) };
                if (placement.claim(footprintOf(carpet, [wide, 0.3])))
                    addHungCarpet(context, carpet, [wide, 5.4], pile);
            }
        }
        storeLights(context, frame, 0.45);
    },
};

/**
 * The children's department, for a child ten metres tall: a nursery table whose top is far over your head, and its chairs
 * drawn up to it, painted in one colour of the toy box.
 */
const childrensDepartment: Archetype = {
    zone: 'furnitureStore',
    label: "Children's department",
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        context.raiseCeiling(7.6);
        const frame = axisFrame(preferredAxis(context));
        const paint = random.pick(['toyRed', 'toyBlue', 'toyYellow'] as const);
        const middle = size / 2;
        /** Whether there is floor for four legs `reach` from `at`; the floor between them stays free to walk. */
        const standsAt = (at: Vec2, reach: Vec2): boolean => {
            const legs = [-1, 1].flatMap((x) =>
                [-1, 1].map((z) => rectAround([at[0] + x * reach[0], at[1] + z * reach[1]], 0.3)),
            );
            if (!legs.every((leg) => placement.isFree(leg))) return false;

            for (const leg of legs) placement.reserve(leg);
            return true;
        };
        const top: Vec2 = [6.4, 4.4];
        const table = { position: frame.point(middle, middle), turns: frame.facingAcross(1) };
        if (standsAt(table.position, frame.axis === 'x' ? [2.8, 1.8] : [1.8, 2.8])) addGiantTable(context, table, top);
        for (const [along, facing] of [
            [middle - 1.7, 1],
            [middle + 1.7, -1],
        ] as const) {
            const position = frame.point(along, middle - facing * 3.6);
            if (standsAt(position, [0.95, 0.95]))
                addGiantChair(context, { position, turns: frame.facingAcross(facing) }, paint);
        }
        storeLights(context, frame, 0.3);
    },
};

/**
 * The restaurant after closing: long tables in ranks with every chair put up on them, and at one wall the serving line
 * still lit under its board.
 */
const cafeCanteen: Archetype = {
    zone: 'furnitureStore',
    label: 'Restaurant',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        letStoreDay(context, 0.6, 'wall');
        const [wall] = random.shuffle(solidSides(context));
        const line = wall && hug(context, wall, [6.4, 1.5], 0.45);
        if (line) {
            addTrayLine(context, line, 6.4);
            const [x, z] = line.position;
            const [dx, dz] = [Math.sign(size / 2 - x), Math.sign(size / 2 - z)];
            const at: Vec3 = wall === 'n' || wall === 's' ? [x, 2.2, z + dz * 1.4] : [x + dx * 1.4, 2.2, z];
            context.addLight(at, { color: 0xffd2a0, candela: 12, behavior: steadyLight });
        }
        const alike = twinsIn(context);
        for (const along of [3.6, 8, 12.4])
            for (let across = 2.6; across < size - 1.8; across += 1.9) {
                const table = { position: frame.point(along, across), turns: frame.facingAcross(1) };
                if (context.placement.claim(footprintOf(table, [3, 1.3])))
                    alike(() => addTableChairsUp(context, table, 4));
            }
        storeLights(context, frame, 0.6);
    },
};

/**
 * Returns: one counter, and the queue for it. Orange belts on posts turn the whole hall into a single lane that goes up
 * and back, up and back, with nobody in it.
 */
const returnsHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Returns hall',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        const walls = solidSides(context);
        const places = [...walls, ...sides.filter((side) => !walls.includes(side))].flatMap((side) =>
            [0, 3.8, -3.8].map((offset) => {
                const frame = axisFrameTowards(side);
                const desk = { position: frame.point(size - 2.2, size / 2 + offset), turns: frame.facingAlong(-1) };
                return { frame, desk };
            }),
        );
        const place = places.find(({ desk }) => placement.claim(footprintOf(desk, [4.8, 3])));
        if (place) addReturnsDesk(context, place.desk, 4.6);
        const { frame } = place ?? places[0];
        const [near, far] = [2.1, size - 4.6];
        const mouth = 1.5;
        let open: 0 | 1 = random.chance(0.5) ? 0 : 1;
        for (let across = 2.3; across < size - 2; across += 1.62) {
            const [from, to] = open ? [near + mouth, far] : [near, far - mouth];
            open = open ? 0 : 1;
            // Drawn in from whichever end stands in a doorway.
            for (const [cut, short] of [
                [0, 0],
                [1.7, 0],
                [0, 1.7],
                [1.7, 1.7],
                [3.4, 0],
                [0, 3.4],
            ]) {
                const length = to - from - cut - short;
                const belt = {
                    position: frame.point((from + cut + to - short) / 2, across),
                    turns: frame.facingAcross(1),
                };
                if (!placement.claim(footprintOf(belt, [length, 0.36]))) continue;

                addQueueBelt(context, belt, length);
                break;
            }
        }
        addHangingSign(context, frame.point(size - 3.4, size / 2), frame.axis === 'x' ? 'z' : 'x', 3.4, 3);
        storeLights(context, frame, 0.3);
    },
};

/** Beds made up along the walls to lie on, and behind them mattresses stacked to the rafters on pallets, ladders against them, ticking in every blue and grey. */
const mattressHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Mattress hall',
    weight: 1.2,
    build: (context) => {
        context.standAlone();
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
 * The clock department: every wall hung with the same clock from the skirting to the lamps, hundreds of them, all stopped
 * at one minute. One of them is going. There is nothing else in the hall.
 */
const marketHall: Archetype = {
    zone: 'furnitureStore',
    label: 'Clock department',
    weight: 1.8,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const hour = random.range(0.1, 11.9);
        const [radius, pitch] = [0.29, 0.76];
        const places: { placement: PropPlacement; height: number }[] = [];
        for (const side of sides)
            for (let along = 0.9; along < size - 0.7; along += pitch)
                for (let height = 0.75; height < context.ceilingHeight - 0.5; height += pitch) {
                    const placement = hangOnWall(context, side, along, radius * 2, [height - radius, height + radius]);
                    if (placement) places.push({ placement, height });
                }
        // The one that goes hangs where a face can come close to it.
        const running = random.shuffle(places.filter(({ height }) => height > 1.4 && height < 2.4))[0];
        for (const place of places)
            addStoreClock(context, place.placement, place.height, { radius, hour, running: place === running });
        storeLights(context, frame, 0.3);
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
        addAisleArrows(context, frame.axis, size / 2, 2);
        addHangingSign(context, frame.point(8, size / 2), frame.axis === 'x' ? 'z' : 'x', 2.6, 3.1);
        storeLights(context, frame, 0.15);
    },
};

/**
 * The one sofa nobody bought: ten metres and more of it, cushion after cushion, alone in a dark hall, before a television
 * no bigger than any other, which is on.
 */
const dreamShowroom: Archetype = {
    zone: 'furnitureStore',
    label: 'Showroom of the unsold',
    weight: 0.8,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const facing = random.chance(0.5) ? 1 : -1;
        const place = [11.6, 9.4, 7]
            .flatMap((length) => [3, 2, 4.4].map((off) => ({ length, across: size / 2 - facing * off })))
            .find(({ length, across }) =>
                placement.claim(
                    frame.rect([size / 2 - length / 2, size / 2 + length / 2], [across - 0.5, across + 0.5]),
                ),
            );
        if (place) {
            const cover = random.pick(['sofaGrey', 'sofaOat', 'velvet', 'fabric'] as const);
            const turns = frame.facingAcross(facing);
            const position = frame.point(size / 2, place.across);
            addSofa(context, { position, turns, decay: 'whole' }, cover, place.length);
            const set = frame.point(size / 2, place.across + facing * 4.4);
            if (placement.claim(rectAround(set, 0.4)))
                addTelevision(context, { position: set, turns: frame.facingAcross(facing === 1 ? -1 : 1) }, true);
            const [x, z] = frame.point(size / 2, place.across + facing * 3.2);
            context.addLight([x, 1, z], { color: 0x9fbcff, candela: 7, behavior: steadyLight });
        }
        nightLights(context, frame);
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
