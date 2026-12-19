import type { ChunkContext } from '../../construction/ChunkContext';
import { addBareBulb, addTubeLight } from '../../construction/elements/lighting';
import { addCeilingPipe, addShelving, addTank } from '../../construction/props/basementProps';
import {
    addBoiler,
    addCleaningTrolley,
    addFuseCabinet,
    addHairDryer,
    addLaundryCart,
    addLaundryMachines,
    addLockerBank,
    addMopBucket,
    addPumpUnit,
    addScales,
    addServiceBench,
    addServiceDrum,
    addTowelShelf,
    addValveManifold,
    addWetFloorSign,
    addWorkbench,
} from '../../construction/props/serviceProps';
import { addPlant, addSpaStool } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { againstWall, maybeDaylight } from './bathRecipes';
import {
    anyWay,
    askew,
    axisFrame,
    claimFreeSpot,
    fixtureState,
    gridCenters,
    preferredAxis,
    randomTurns,
} from './recipes';

const lightOdds = { flickering: 0.14, dead: 0.14 };

/** A tube light on the ceiling at `at`, left dark where the day already lights it. */
const tubeAt = (context: ChunkContext, at: Vec2, axis: 'x' | 'z' = 'x'): void =>
    addTubeLight(
        context,
        at,
        axis,
        context.lampsOffAt(at) ? 'dead' : fixtureState(context.random, lightOdds, context.blackoutAt(at)),
    );

/**
 * The boiler room: fat steel boilers in a row on one wall, a manifold of wheel valves above and pipes
 * across the ceiling, a fuse cabinet, a workbench; the air thick and the light yellow.
 */
const boilerRoom: Archetype = {
    zone: 'service',
    label: 'Boiler room',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const back = random.pick(sides);
        const count = random.integer(2, 3);
        for (let boiler = 0; boiler < count; boiler++) {
            const offset = (boiler - (count - 1) / 2) * 2.6 + random.range(-0.3, 0.3);
            againstWall(
                context,
                back,
                [1.5, 1.5],
                (placement) =>
                    addBoiler(
                        context,
                        {
                            ...placement,
                            decay: random.chance(0.12) ? randomPropDecay(random, context.ceilingHeight) : undefined,
                        },
                        random.range(0.5, 0.7),
                    ),
                { stand: 0.9, offset },
            );
        }
        const other = random.pick(sides.filter((side) => side !== back));
        againstWall(context, other, [3.6, 0.4], (placement) => addValveManifold(context, placement, 3), {
            stand: 0.2,
            offset: random.range(-2, 2),
        });
        againstWall(context, oppositeSide[back], [0.9, 0.5], (placement) => addFuseCabinet(context, placement), {
            stand: 0.2,
        });
        againstWall(context, random.pick(sides), [1.8, 0.8], (placement) => addWorkbench(context, placement, 1.8), {
            stand: 0.4,
            offset: random.range(-2, 2),
        });
        for (const across of [size * 0.3, size * 0.7])
            addCeilingPipe(context, [1, across], [size - 1, across], { drop: 0.3, radius: 0.1, material: 'metalRust' });
        const drum = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 1.1 });
        if (drum) addServiceDrum(context, anyWay(random, drum));
        for (const x of gridCenters(size, 5.3))
            for (const z of gridCenters(size, 5.3))
                addBareBulb(context, [x, context.ceilingHeight - 0.6, z], {
                    cableTop: context.ceilingHeight,
                    state: context.lampsOffAt([x, z])
                        ? 'dead'
                        : fixtureState(random, lightOdds, context.blackoutAt([x, z])),
                });
    },
};

/**
 * The pump hall: the pool plant's pumps on steel skids side by side, a row of sand-filter tanks, pipework
 * marching across the roof, daylight through a clerestory of glass block that nobody cleans.
 */
const pumpHall: Archetype = {
    zone: 'service',
    label: 'Pump hall',
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        maybeDaylight(context, 0.8, { layout: 'clerestory', glass: 'backlitGlassBlock', walls: 2 });
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        for (const along of gridCenters(size, 3.6)) {
            const position = frame.point(along, middle - 2.6);
            if (random.chance(0.85) && context.placement.claim(rectAround(position, 0.9, 0.5)))
                addPumpUnit(context, { position, turns: frame.facingAcross(1) });
        }
        for (const along of gridCenters(size, 5.3)) {
            const position = frame.point(along, middle + 2.8);
            if (random.chance(0.8) && context.placement.claim(rectAround(position, 1.2)))
                addTank(context, position, random.range(0.55, 0.8), random.range(1.8, context.ceilingHeight - 0.5));
        }
        for (const across of [middle - 1.2, middle + 0.2, middle + 1.4])
            addCeilingPipe(context, frame.point(1, across), frame.point(size - 1, across), {
                drop: random.range(0.2, 0.4),
                radius: random.pick([0.05, 0.08, 0.12]),
                material: random.pick(['metalRust', 'metalPaint', 'metalDark'] as const),
            });
        againstWall(
            context,
            frame.acrossSides[random.integer(0, 1)],
            [3, 0.4],
            (placement) => addValveManifold(context, placement, 2.6),
            { stand: 0.2 },
        );
        for (const along of gridCenters(size, 4)) tubeAt(context, frame.point(along, middle), frame.axis);
        if (random.chance(0.4))
            addWetFloorSign(context, anyWay(random, frame.point(random.range(3, size - 3), middle + 0.4)));
    },
};

/**
 * The laundry: rows of washing machines and a mangle table under tubes, trolleys heaped with linen, shelves
 * of folded towels, a wall of glass block giving a thin light off the yard.
 */
const laundry: Archetype = {
    zone: 'service',
    label: 'Laundry',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        maybeDaylight(context, 0.7, { layout: 'wall', glass: 'backlitGlassBlock', walls: 1 });
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const length = random.pick([3.4, 4.2, 5.1]);
        for (const side of [-1, 1] as const) {
            const position = frame.point(middle, middle + side * 1.6);
            if (
                context.placement.claim(
                    frame.rect(
                        [middle - length / 2, middle + length / 2],
                        [middle + side * 1.6 - 0.45, middle + side * 1.6 + 0.45],
                    ),
                )
            )
                addLaundryMachines(context, { position, turns: frame.facingAcross(side === 1 ? -1 : 1) }, length);
        }
        for (const [index, side] of sides.entries()) {
            if (index > 1) break;
            againstWall(context, side, [2.4, 0.55], (placement) => addTowelShelf(context, placement, 2.4, 2), {
                stand: 0.28,
                offset: random.range(-1.5, 1.5),
            });
        }
        for (let cart = 0; cart < random.integer(1, 3); cart++) {
            const spot = claimFreeSpot(context, random, [0.6, 0.6], { clearance: 0.8 });
            if (spot) addLaundryCart(context, { ...anyWay(random, spot), pose: askew(random, 0.2) });
        }
        const trolley = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.7 });
        if (trolley) addCleaningTrolley(context, anyWay(random, trolley));
        for (const along of gridCenters(size, 4))
            for (const across of [middle - 3.2, middle + 3.2]) tubeAt(context, frame.point(along, across), frame.axis);
    },
};

/**
 * The towel store: aisles of tall shelving stacked with towels in colours, a rolling ladder-stool, one stack
 * come down, a sheet of paper taped to the end of every aisle with nothing on it.
 */
const towelStore: Archetype = {
    zone: 'service',
    label: 'Towel store',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        for (const across of [middle - 3.4, middle, middle + 3.4]) {
            if (random.chance(0.15)) continue;

            for (const along of [4.1, size - 4.1]) {
                const position = frame.point(along, across);
                if (!context.placement.claim(frame.rect([along - 2, along + 2], [across - 0.55, across + 0.55])))
                    continue;

                const turns = frame.facingAcross(across < middle ? 1 : -1);
                addTowelShelf(context, { position, turns }, 3.6, 2.2);
                addTowelShelf(
                    context,
                    {
                        position: frame.point(along, across + (across < middle ? 0.9 : -0.9)),
                        turns: frame.facingAcross(across < middle ? -1 : 1),
                    },
                    3.6,
                    2.2,
                );
            }
        }
        const stool = claimFreeSpot(context, random, [0.3, 0.3], { clearance: 0.7 });
        if (stool) addSpaStool(context, anyWay(random, stool));
        for (const along of gridCenters(size, 4)) tubeAt(context, frame.point(along, middle - 1.7), frame.axis);
        for (const along of gridCenters(size, 4)) tubeAt(context, frame.point(along, middle + 1.7), frame.axis);
    },
};

/**
 * The staff room: a table with mismatched chairs and a kettle, a bank of lockers, a hair dryer on the wall
 * nobody uses and a scale in the corner, a window of milk glass behind it all.
 */
const staffRoom: Archetype = {
    zone: 'service',
    label: 'Staff room',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        maybeDaylight(context, 0.8, { layout: 'ribbon', glass: 'backlitMilk' });
        const table = claimFreeSpot(context, random, [1.2, 0.8], { clearance: 0.9 });
        if (table) {
            context.mesh.withFrame({ position: table, turns: 0 }, () => {
                context.mesh.box('laminate', [-1.2, 0.72, -0.8], [1.2, 0.76, 0.8]);
                for (const x of [-1.1, 1.1])
                    for (const z of [-0.7, 0.7])
                        context.mesh.box('chrome', [x - 0.025, 0, z - 0.025], [x + 0.025, 0.72, z + 0.025]);
            });
            context.addBoxCollider({ x0: table[0] - 1.2, z0: table[1] - 0.8, x1: table[0] + 1.2, z1: table[1] + 0.8 });
            for (const [dx, dz] of [
                [-0.7, -1.2],
                [0.5, -1.15],
                [-0.4, 1.2],
                [0.9, 1.25],
            ])
                if (random.chance(0.8)) addSpaStool(context, { position: [table[0] + dx, table[1] + dz], turns: 0 });
        }
        againstWall(context, random.pick(sides), [3.2, 0.5], (placement) => addLockerBank(context, placement, 3.2), {
            stand: 0.5,
            offset: random.range(-2, 2),
        });
        againstWall(context, random.pick(sides), [0.4, 0.4], (placement) => addHairDryer(context, placement), {
            stand: 0.1,
            offset: random.range(-3, 3),
        });
        againstWall(context, random.pick(sides), [0.5, 0.5], (placement) => addScales(context, placement), {
            stand: 0.3,
            offset: random.range(-3, 3),
        });
        againstWall(context, random.pick(sides), [1.6, 0.5], (placement) => addServiceBench(context, placement, 1.6), {
            stand: 0.3,
            offset: random.range(-3, 3),
        });
        againstWall(context, random.pick(sides), [1.6, 0.55], (placement) => addShelving(context, placement, 1.6, 2), {
            stand: 0.28,
            offset: random.range(-3, 3),
        });
        if (random.chance(0.6)) {
            const plant = claimFreeSpot(context, random, [0.4, 0.4], { clearance: 0.5 });
            if (plant) addPlant(context, { position: plant, turns: randomTurns(random) }, random.range(0.8, 1.4));
        }
        if (random.chance(0.4))
            addMopBucket(context, anyWay(random, [random.range(2, size - 2), random.range(2, size - 2)]));
        for (const point of [
            [size * 0.3, size * 0.5],
            [size * 0.7, size * 0.5],
        ] as Vec2[])
            tubeAt(context, point);
    },
};

export const servicePlaceArchetypes = { boilerRoom, pumpHall, laundry, towelStore, staffRoom } satisfies Record<
    string,
    Archetype
>;
