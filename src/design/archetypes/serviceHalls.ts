import type { ChunkContext } from '../../construction/ChunkContext';
import { leftDoor } from '../../construction/elements/doors';
import { addBulb, addTubeLight } from '../../construction/elements/lighting';
import { addCeilingPipe } from '../../construction/props/basementProps';
import { addVeiledFigure } from '../../construction/props/figures';
import { addHungSheet, addLinenRack } from '../../construction/props/laundryProps';
import { addKitchenette } from '../../construction/props/officeProps';
import { addGreatBoiler, addLyingVessel } from '../../construction/props/plantProps';
import { addLibraryLadder } from '../../construction/props/salonProps';
import { addCanteenTable, addWallClock } from '../../construction/props/schoolProps';
import { addLaundryMachines, addLockerBank, addPumpUnit } from '../../construction/props/serviceProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { againstWall, maybeDaylight } from './bathRecipes';
import { roomOnFloor } from './officeKit';
import { alongRoomWall, backWallOf } from './planRecipes';
import { axisFrame, claimAgainstRoomWall, fixtureState, preferredAxis, randomTurns, solidSides } from './recipes';

const lifted = ([x, z]: Vec2, y: number): Vec3 => [x, y, z];

const lightOdds = { flickering: 0.14, dead: 0.14 };

const stateAt = (context: ChunkContext, at: Vec2) =>
    context.lampsOffAt(at) ? 'dead' : fixtureState(context.random, lightOdds, context.blackoutAt(at));

/** A bulb on a long cable at `at`, `height` off the floor of a hall whose roof is lost in the dark. */
const lowBulb = (context: ChunkContext, at: Vec2, height: number): void =>
    addBulb(context, [at[0], height, at[1]], { cableTop: context.ceilingHeight, state: stateAt(context, at) });

/**
 * A boiler house for a building far larger than any overhead: two ranks of boilers as tall as houses facing each other
 * across a nave, the fires behind their doors still lit, pipes crossing from rank to rank and the flues going up into
 * the dark. A way runs behind each rank, against the wall.
 */
const boilerRoom: Archetype = {
    zone: 'service',
    label: 'Boiler room',
    weight: 2,
    build: (context) => {
        context.standAlone();
        const { size, random, placement } = context;
        context.raiseCeiling(8);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const boiler = {
            radius: random.range(1.2, 1.35),
            height: random.range(4, 4.8),
            jacket: random.pick(['metalPaint', 'metalRust', 'serviceWall'] as const),
        };
        let fires = 2;
        for (const along of [2, 6, 10, 14]) {
            const standing = ([-1, 1] as const).filter((side) =>
                placement.claim(rectAround(frame.point(along, middle + side * 3.6), boiler.radius + 0.2)),
            );
            for (const side of standing) {
                const position = frame.point(along, middle + side * 3.6);
                addGreatBoiler(context, { position, turns: frame.facingAcross(side === 1 ? -1 : 1) }, boiler);
            }
            if (standing.length === 2)
                context.mesh.tube(
                    'metalDark',
                    lifted(frame.point(along, middle - 3.6), boiler.height + 0.9),
                    lifted(frame.point(along, middle + 3.6), boiler.height + 0.9),
                    0.22,
                    12,
                );
            if (standing.length && fires-- > 0) {
                const [x, z] = frame.point(along, middle + standing[0] * 1.6);
                context.addLight([x, 0.9, z], { color: 0xff7a2a, candela: 14, behavior: { kind: 'fire' } });
            }
        }
        context.mesh.level('grating', frame.rect([0.6, size - 0.6], [middle - 0.35, middle + 0.35]), 0.003);
        for (const along of [4, 12]) lowBulb(context, frame.point(along, middle), 2.7);
        for (const side of [-1, 1]) lowBulb(context, frame.point(middle, middle + side * 6.4), 2.5);
    },
};

/**
 * The filter hall of a pool plant: three iron vessels as long as lorries lying side by side on cradles, lanes between
 * them a body passes down with a hand on either flank, a pump at the head of each and their mains crossing overhead.
 */
const pumpHall: Archetype = {
    zone: 'service',
    label: 'Pump hall',
    weight: 1.8,
    build: (context) => {
        context.standAlone();
        const { size, random, placement } = context;
        context.raiseCeiling(5.4);
        maybeDaylight(context, 0.8, { layout: 'clerestory', glass: 'backlitGlassBlock', walls: 2 });
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const radius = random.range(1.25, 1.38);
        const pipesAt = radius * 2 + 1.1;
        const paint = random.pick(['metalPaint', 'fairBlue', 'metalRust', 'greyPaint'] as const);
        const head = random.pick([1, -1] as const);
        const mains = [-1, 1].map((side) => middle - side * 2.1);
        for (const across of [middle - 4, middle, middle + 4]) {
            const lying = frame.rect([middle - 4.6, middle + 4.6], [across - radius, across + radius]);
            if (!placement.claim(lying)) continue;

            const position = frame.point(middle, across);
            addLyingVessel(
                context,
                { position, turns: frame.facingAcross(frame.axis === 'x' ? head : head === 1 ? -1 : 1) },
                { radius, length: 7.6, paint, pipesAt },
            );
            const pump = middle + head * 6.3;
            if (placement.claim(frame.rect([pump - 0.45, pump + 0.45], [across - 0.8, across + 0.8])))
                addPumpUnit(context, { position: frame.point(pump, across), turns: frame.facingAlong(1) });
        }
        for (const along of mains)
            addCeilingPipe(context, frame.point(along, 1.4), frame.point(along, size - 1.4), {
                drop: context.ceilingHeight - pipesAt,
                radius: 0.18,
                material: 'metalDark',
            });
        for (const across of [middle - 2, middle + 2]) {
            context.mesh.level('grating', frame.rect([1.5, size - 1.5], [across - 0.08, across + 0.08]), 0.003);
            for (const along of [3, 13]) {
                const at = frame.point(along, across);
                addTubeLight(context, at, frame.axis, stateAt(context, at));
            }
        }
    },
};

/**
 * The laundry's drying hall: rail after rail of wet white sheets hung nearly to the floor, row behind row, so that you
 * go from aisle to aisle through the gaps and never see further than the next one, with bulbs hung low among them. The
 * machines stand along the wall, shut. Now and then a sheet has somebody under it.
 */
const laundry: Archetype = {
    zone: 'service',
    label: 'Laundry',
    weight: 2,
    build: (context) => {
        context.standAlone();
        const { size, random, placement } = context;
        context.raiseCeiling(4.8);
        maybeDaylight(context, 0.7, { layout: 'clerestory', glass: 'backlitGlassBlock', walls: 2 });
        const frame = axisFrame(preferredAxis(context));
        const [wall] = solidSides(context);
        if (wall)
            againstWall(context, wall, [5.1, 0.9], (machines) => addLaundryMachines(context, machines, 5.1), {
                stand: 0.45,
            });
        const [top, width, gap] = [random.range(2.6, 3), random.range(2.5, 2.9), random.range(1.3, 1.5)];
        const under = random.chance(0.4) ? random.integer(1, 5) : undefined;
        for (let row = 0; row < 7; row++) {
            const across = size / 2 + (row - 3) * 1.95;
            for (let start = row % 2 ? 0.7 : 0.7 - (width + gap) / 2; start < size - 1.6; start += width + gap) {
                const [from, to] = [Math.max(start, 0.5), Math.min(start + width, size - 0.5)];
                if (to - from < 1.2) continue;
                if (!placement.claim(frame.rect([from, to], [across - 0.12, across + 0.12]))) continue;

                addHungSheet(context, frame.point(from, across), frame.point(to, across), top);
            }
            const ends = [frame.point(0.3, across), frame.point(size - 0.3, across)];
            context.mesh.tube('chrome', lifted(ends[0], top + 0.02), lifted(ends[1], top + 0.02), 0.018, 6);
            for (const along of [2.4, size - 2.4]) {
                const [x, z] = frame.point(along, across);
                context.mesh.tube('metalDark', [x, top, z], [x, context.ceilingHeight, z], 0.01, 4);
            }
            if (row !== under) continue;

            const at = frame.point(size / 2 + random.range(-3, 3), across + 0.97);
            if (placement.claim(rectAround(at, 0.35)))
                addVeiledFigure(context, { position: at, turns: randomTurns(random), decay: 'whole' });
        }
        // Bulbs hung low between the rows, so that the sheets beside one glow and the rest are only shapes.
        for (const [along, aisle] of [
            [4, -1.5],
            [12, -1.5],
            [4, 1.5],
            [12, 1.5],
        ])
            lowBulb(context, frame.point(along, size / 2 + aisle * 1.95), 2.3);
    },
};

/**
 * The linen store: racks of folded sheets three times your height, packed to the top and going up out of the light, the
 * aisles between them no wider than a trolley and one way across them all. A ladder leans where somebody was counting.
 */
const towelStore: Archetype = {
    zone: 'service',
    label: 'Linen store',
    weight: 1.5,
    build: (context) => {
        context.standAlone();
        const { size, random, placement } = context;
        context.raiseCeiling(7.4);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const height = random.range(5.2, 6);
        const bay = 2.8;
        for (const across of [-5.75, -3.45, -1.15, 1.15, 3.45, 5.75].map((from) => middle + from))
            for (const along of [middle - 5, middle - 2.2, middle + 2.2, middle + 5])
                if (placement.claim(frame.rect([along - bay / 2, along + bay / 2], [across - 0.53, across + 0.53])))
                    addLinenRack(
                        context,
                        { position: frame.point(along, across), turns: frame.axis === 'x' ? 0 : 1 },
                        bay,
                        height,
                    );
        const reach = random.pick([1, -1] as const);
        const ladder = frame.point(middle + random.pick([-5, -2.2, 2.2, 5]), middle + reach * 6.55);
        if (placement.claim(rectAround(ladder, 0.24)))
            addLibraryLadder(context, { position: ladder, turns: frame.facingAcross(reach) }, 4);
        for (const [along, across] of [
            [middle, middle],
            [middle - 4, middle - 2.3],
            [middle + 4, middle + 2.3],
            [middle + 4, middle - 4.6],
            [middle - 4, middle + 4.6],
        ])
            lowBulb(context, frame.point(along, across), 2.6);
    },
};

/**
 * The staff room: a small room at the end of the corridors, one long table in it with every stool pushed in, a
 * kitchenette, a clock, and round it nothing but lockers behind doors.
 */
const staffRoom: Archetype = {
    zone: 'service',
    label: 'Staff room',
    weight: 1.6,
    build: (context) =>
        roomOnFloor(
            context,
            { wide: [4.5, 5], long: [6.5, 7.5] },
            ({ frame, along, across, room }) => {
                const middle = (along[0] + along[1]) / 2;
                const table = frame.point(middle, (across[0] + across[1]) / 2);
                if (
                    context.placement.claim(
                        frame.rect([middle - 1.6, middle + 1.6], [across[0] + 1.6, across[1] - 1.6]),
                    )
                )
                    addCanteenTable(
                        context,
                        { position: table, turns: frame.axis === 'x' ? 0 : 1, decay: 'whole' },
                        3,
                        'stools',
                    );
                const back = backWallOf(room);
                const counter = claimAgainstRoomWall(context, room.rect, back, [2.4, 0.6], 0.3);
                if (counter) addKitchenette(context, counter, 2.4);
                const [end] = frame.axis === 'x' ? (['w', 'e'] as const) : (['n', 's'] as const);
                const clock = claimAgainstRoomWall(context, room.rect, end, [0.4, 0.1], 0);
                if (clock) addWallClock(context, { ...clock, elevation: 2.4 });
            },
            {
                leaf: 'metal',
                casing: 'metalDark',
                light: 'tube',
                door: () => leftDoor(context.random, 'metal', { shut: 3, ajar: 2, open: 3 }),
                furnish: (room) =>
                    alongRoomWall(
                        context,
                        room,
                        backWallOf(room),
                        1.6,
                        [1.6, 0.5],
                        (lockers) => addLockerBank(context, lockers, 1.6),
                        0.5,
                    ),
            },
        ),
};

export const serviceHallArchetypes = {
    boilerRoom,
    pumpHall,
    laundry,
    towelStore,
    staffRoom,
} satisfies Record<string, Archetype>;
