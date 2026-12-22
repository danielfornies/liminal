import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb, addTubeLight } from '../../construction/elements/lighting';
import { addCeilingPipe, addShelving, addTank } from '../../construction/props/basementProps';
import { addFlatworkIroner, addFoldingTable } from '../../construction/props/laundryProps';
import { addBoxStack, addKitchenette, addVendingMachine, addWasteBin } from '../../construction/props/officeProps';
import { addAirHandler, addChemicalBund, addDuctRun, addPlantHeader } from '../../construction/props/plantProps';
import { addCanteenTable, addWallClock } from '../../construction/props/schoolProps';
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
    addSafetySigns,
    addScales,
    addServiceDrum,
    addTimeClock,
    addTowelShelf,
    addValveManifold,
    addWetFloorSign,
    addWorkbench,
} from '../../construction/props/serviceProps';
import { addPlant, addSpaStool } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround } from '../../shared/rect';
import type { Axis, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { againstWall, maybeDaylight } from './bathRecipes';
import {
    type AxisFrame,
    anyWay,
    askew,
    axisFrame,
    claimFreeSpot,
    fixtureState,
    forwardOf,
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
 * A plant room's long wall as equipment stands against it: `at` and `rect` measure along the wall and out
 * from its face, `facing` turns a prop's front into the room and `alongSign` says which way a prop so
 * turned has its own x axis run along the wall.
 */
type PlantRow = {
    frame: AxisFrame;
    back: Side;
    front: Side;
    facing: QuarterTurns;
    alongSign: 1 | -1;
    at: (along: number, out: number) => Vec2;
    rect: (along: Vec2, out: Vec2) => Rect;
};

const rowAlong = (context: ChunkContext, axis: Axis, sign: 1 | -1): PlantRow => {
    const frame = axisFrame(axis);
    const wall = sign === 1 ? worldConfig.wallHalfThickness : context.size - worldConfig.wallHalfThickness;
    return {
        frame,
        back: sign === 1 ? frame.acrossSides[0] : frame.acrossSides[1],
        front: sign === 1 ? frame.acrossSides[1] : frame.acrossSides[0],
        facing: frame.facingAcross(sign),
        alongSign: axis === 'x' ? sign : sign === 1 ? -1 : 1,
        at: (along, out) => frame.point(along, wall + sign * out),
        rect: (along, [near, far]) => frame.rect(along, [wall + sign * near, wall + sign * far]),
    };
};

/**
 * A long wall of the chunk to stand a plant room's equipment against: one of the preferred axis drawn at
 * random, or where `slots` finds the floor along it taken, the first wall with at least `wanted` free.
 */
const backRow = (context: ChunkContext, slots?: (row: PlantRow) => number, wanted = 2): PlantRow => {
    const { random } = context;
    const axis = preferredAxis(context);
    const other = axis === 'x' ? 'z' : 'x';
    const candidates = [
        ...random.shuffle([1, -1] as const).map((sign) => rowAlong(context, axis, sign)),
        ...random.shuffle([1, -1] as const).map((sign) => rowAlong(context, other, sign)),
    ];
    return (slots && candidates.find((row) => slots(row) >= wanted)) || candidates[0];
};

/** Turns that face a prop across `frame` with its own x axis running along it in `direction`. */
const runningAlong = (frame: AxisFrame, direction: 1 | -1): QuarterTurns =>
    frame.facingAcross(frame.axis === 'x' ? direction : direction === 1 ? -1 : 1);

const boilerPitch = 2.7;

/** Boilers on `row` at each of `alongs` where the floor is free, with the flue breeching over them. Returns where they stand. */
const standBoilers = (context: ChunkContext, row: PlantRow, alongs: number[]): number[] => {
    const { random } = context;
    const standing: number[] = [];
    for (const along of alongs) {
        const position = row.at(along, 1.2);
        if (!context.placement.claim(rectAround(position, 0.9))) continue;

        const decay = random.chance(0.12) ? randomPropDecay(random, context.ceilingHeight) : undefined;
        addBoiler(context, { position, turns: row.facing, decay }, random.range(0.5, 0.65));
        standing.push(along);
    }
    if (standing.length > 1)
        addCeilingPipe(context, row.at(standing[0], 1.2), row.at(standing[standing.length - 1], 1.2), {
            drop: 0.35,
            radius: 0.14,
            material: 'metalDark',
        });
    return standing;
};

/** A duty and a standby pump on `row` at one of `candidates`, the first that fits. Returns where they stand. */
const standPumps = (context: ChunkContext, row: PlantRow, candidates: number[]): number[] => {
    for (const along of candidates) {
        const pumps = [along - 0.85, along + 0.85].filter(
            (at) =>
                at > 1.4 &&
                at < context.size - 1.4 &&
                context.placement.claim(row.rect([at - 0.8, at + 0.8], [0.5, 1.3])),
        );
        for (const at of pumps) addPumpUnit(context, { position: row.at(at, 0.9), turns: row.facing });
        if (pumps.length) return pumps;
    }
    return [];
};

/** The rest of a boiler room: the control cabinet, the notices, a bench, the mains overhead, a drum and the bulbs on their cables. */
const furnishBoilerWalls = (context: ChunkContext, row: PlantRow): void => {
    const { size, random } = context;
    againstWall(
        context,
        random.pick([row.frame.startSide, row.frame.endSide]),
        [0.9, 0.5],
        (placement) => addFuseCabinet(context, placement),
        { stand: 0.2, offset: random.range(-3, 3) },
    );
    againstWall(context, row.front, [1.2, 0.2], (placement) => addSafetySigns(context, placement, 3), {
        stand: 0,
        offset: random.range(-3, 3),
    });
    againstWall(context, random.pick(sides), [1.8, 0.8], (placement) => addWorkbench(context, placement, 1.8), {
        stand: 0.4,
        offset: random.range(-2, 2),
    });
    for (const [out, drop, radius] of [
        [size - 0.7, 0.3, 0.1],
        [size - 0.95, 0.45, 0.06],
    ] as const)
        addCeilingPipe(context, row.at(1, out), row.at(size - 1, out), { drop, radius, material: 'metalRust' });
    const drum = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 1.1 });
    if (drum) addServiceDrum(context, anyWay(random, drum));
    for (const x of gridCenters(size, 5.3))
        for (const z of gridCenters(size, 5.3))
            addBulb(context, [x, context.ceilingHeight - 0.6, z], {
                cableTop: context.ceilingHeight,
                state: context.lampsOffAt([x, z])
                    ? 'dead'
                    : fixtureState(random, lightOdds, context.blackoutAt([x, z])),
            });
};

/**
 * The boiler room: two to four fat steel boilers in a row on one wall, a common flue breeching over them, a
 * header of flow and return behind, a duty and standby pump pair beside them, an expansion vessel, a control
 * cabinet and the gas notices on the far wall; the air thick and the light yellow.
 */
const boilerRoom: Archetype = {
    zone: 'service',
    label: 'Boiler room',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const count = random.integer(2, 4);
        const first = size / 2 - ((count - 1) * boilerPitch) / 2 + random.range(-1.2, 1.2);
        const alongs = Array.from({ length: count }, (_, boiler) => first + boiler * boilerPitch).filter(
            (along) => along > 1.6 && along < size - 1.6,
        );
        const row = backRow(
            context,
            (candidate) =>
                alongs.filter((along) => context.placement.isFree(rectAround(candidate.at(along, 1.2), 0.9))).length,
        );
        const boilers = standBoilers(context, row, alongs);
        const pumps = standPumps(
            context,
            row,
            boilers.length ? random.shuffle([boilers[0] - 2.7, boilers[boilers.length - 1] + 2.7]) : [size / 2],
        );
        const stands = [...boilers, ...pumps];
        const [low, high] = [Math.min(...stands), Math.max(...stands)];
        if (boilers.length && stands.length > 1) {
            const header = { position: row.at((low + high) / 2, 0.2), turns: row.facing };
            addPlantHeader(context, header, high - low + 2, { heights: [0.5, 0.9], support: 'wall' });
            const vessel = row.at(low > 3 ? low - 1.8 : high + 1.8, 0.8);
            if (context.placement.claim(rectAround(vessel, 0.6)))
                addTank(context, vessel, 0.38, random.range(1.3, 1.7));
            context.mesh.level('grating', row.rect([low - 0.4, high + 0.4], [2.3, 2.5]), 0.003);
        }
        furnishBoilerWalls(context, row);
    },
};

/** Duty and standby pumps in pairs along `line` across `frame`, and the header hung over them with a drop to each. */
const standPumpLine = (context: ChunkContext, frame: AxisFrame, line: number): void => {
    const { size, random } = context;
    const alongSign = frame.axis === 'x' ? 1 : -1;
    const turns = frame.facingAcross(1);
    const discharges: number[] = [];
    for (const group of gridCenters(size, 5.3))
        for (const along of [group - 0.85, group + 0.85]) {
            if (
                !random.chance(0.9) ||
                !context.placement.claim(frame.rect([along - 0.8, along + 0.8], [line - 0.45, line + 0.45]))
            )
                continue;

            addPumpUnit(context, { position: frame.point(along, line), turns });
            discharges.push(along + alongSign * 0.25);
        }
    if (!discharges.length) return;

    const [low, high] = [Math.min(...discharges) - 0.5, Math.max(...discharges) + 0.5];
    addPlantHeader(context, { position: frame.point((low + high) / 2, line), turns }, high - low, {
        heights: [context.ceilingHeight - 0.85],
        radius: 0.12,
        drops: discharges.map((at) => alongSign * (at - (low + high) / 2)),
        dropTo: 1.55,
        support: 'hung',
    });
};

/** A bunded chemical store against an end wall, the warnings on the wall behind it. */
const standChemicalStore = (context: ChunkContext, frame: AxisFrame): void => {
    againstWall(
        context,
        context.random.pick([frame.startSide, frame.endSide]),
        [1.7, 1.1],
        (placement) => {
            addChemicalBund(context, placement);
            const [x, z] = forwardOf(placement.turns);
            const wall: Vec2 = [placement.position[0] - x * 0.5, placement.position[1] - z * 0.5];
            addSafetySigns(context, { position: wall, turns: placement.turns }, 3);
        },
        { stand: 0.5, offset: context.random.range(-3, 3) },
    );
};

/**
 * The pump hall of a pool plant: duty and standby pumps in pairs along one line under a hung header that
 * drops to each, a row of sand-filter vessels facing them across the aisle, a bunded chemical store behind
 * its warnings and a gutter in the floor, daylight through a clerestory of glass block that nobody cleans.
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
        const line = middle - 2.6;
        standPumpLine(context, frame, line);
        for (const along of gridCenters(size, 4)) {
            const position = frame.point(along, middle + 2.8);
            if (random.chance(0.85) && context.placement.claim(rectAround(position, 1.2)))
                addTank(context, position, random.range(0.55, 0.8), random.range(1.8, 2.3));
        }
        for (const across of [middle + 0.2, middle + 1.4])
            addCeilingPipe(context, frame.point(1, across), frame.point(size - 1, across), {
                drop: random.range(0.2, 0.4),
                radius: random.pick([0.05, 0.08, 0.12]),
                material: random.pick(['metalRust', 'metalPaint', 'metalDark'] as const),
            });
        context.mesh.level('grating', frame.rect([1.5, size - 1.5], [line + 0.55, line + 0.7]), 0.003);
        standChemicalStore(context, frame);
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

/** A bank of washer-extractors and a bank of dryers facing each other across a drained aisle, round `centre` along `frame`. */
const standMachineBanks = (context: ChunkContext, frame: AxisFrame, centre: number): void => {
    const { random } = context;
    const middle = context.size / 2;
    for (const [kind, across, lengths] of [
        ['washer', middle - 2.2, [3.4, 4.3, 5.1]],
        ['dryer', middle + 2.2, [3.3, 4.4, 5.5]],
    ] as const) {
        const length = random.pick(lengths);
        if (
            context.placement.claim(
                frame.rect([centre - length / 2, centre + length / 2], [across - 0.5, across + 0.5]),
            )
        )
            addLaundryMachines(
                context,
                { position: frame.point(centre, across), turns: frame.facingAcross(kind === 'washer' ? 1 : -1) },
                length,
                kind,
            );
    }
    context.mesh.level('grating', frame.rect([centre - 2.6, centre + 2.6], [middle - 0.1, middle + 0.1]), 0.003);
    addCeilingPipe(context, frame.point(centre - 2.6, middle - 2.2), frame.point(centre + 2.6, middle - 2.2), {
        drop: 0.25,
        radius: 0.06,
        material: 'metalRust',
    });
};

/**
 * The ironer in line with the machines, its feed end towards them, folding tables at its delivery end, and
 * cages of soiled linen by the door and of clean linen at the far end. `along` maps a distance from the
 * door to a place along the room, and `run` turns a prop's x axis to run away from the door.
 */
const standFinishing = (
    context: ChunkContext,
    frame: AxisFrame,
    along: (distance: number) => number,
    run: QuarterTurns,
): void => {
    const { random } = context;
    const middle = context.size / 2;
    const ironerAt = along(11.2);
    if (context.placement.claim(frame.rect([ironerAt - 2.1, ironerAt + 2.1], [middle - 0.7, middle + 0.7])))
        addFlatworkIroner(context, { position: frame.point(ironerAt, middle), turns: run }, 4);
    for (const side of [-1, 1]) {
        const across = middle + side * 2.4;
        if (
            random.chance(0.85) &&
            context.placement.claim(frame.rect([ironerAt - 1.3, ironerAt + 1.3], [across - 0.5, across + 0.5]))
        )
            addFoldingTable(context, { position: frame.point(ironerAt, across), turns: run }, 2.4);
    }
    for (const [distance, most] of [
        [1.7, 3],
        [14.4, 2],
    ] as const)
        for (let cage = 0; cage < random.integer(1, most); cage++) {
            const position = frame.point(along(distance), middle + (cage - 1) * 1.2 + random.range(-0.15, 0.15));
            if (context.placement.claim(rectAround(position, 0.5)))
                addLaundryCart(context, { position, turns: randomTurns(random), pose: askew(random, 0.2) }, 'cage');
        }
};

/**
 * The laundry, laid out as the work flows along it: roll cages of soiled linen at the door, washer-extractors
 * and tumble dryers in rows facing each other across a drained aisle, a flatwork ironer in line with folding
 * tables beside it, and clean linen in cages and on shelves at the far end.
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
        const flow = random.pick([1, -1] as const);
        const along = (distance: number): number => (flow === 1 ? distance : size - distance);
        const run = runningAlong(frame, flow);
        const bank = random.range(5.4, 6.4);
        standMachineBanks(context, frame, along(bank));
        standFinishing(context, frame, along, run);
        for (const side of frame.acrossSides)
            againstWall(context, side, [2.4, 0.55], (placement) => addTowelShelf(context, placement, 2.4, 2), {
                stand: 0.28,
                offset: flow * 4 + random.range(-1, 1),
            });
        if (random.chance(0.45)) {
            const bin = claimFreeSpot(context, random, [0.6, 0.6], { clearance: 0.8 });
            if (bin) addLaundryCart(context, { ...anyWay(random, bin), pose: askew(random, 0.2) });
        }
        const trolley = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.7 });
        if (trolley) addCleaningTrolley(context, anyWay(random, trolley));
        for (const distance of gridCenters(size, 4))
            for (const across of [middle - 2.2, middle + 2.2])
                tubeAt(context, frame.point(distance, across), frame.axis);
    },
};

/**
 * The linen store: double-sided racks of folded towels and sheets in aisles a trolley just passes down,
 * cage trolleys and a counting table where the aisles meet, a ladder-stool left in one of them.
 */
const towelStore: Archetype = {
    zone: 'service',
    label: 'Towel store',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        for (const across of [middle - 3.45, middle - 1.15, middle + 1.15, middle + 3.45]) {
            if (random.chance(0.15)) continue;

            for (const along of [4.1, size - 4.1]) {
                if (!context.placement.claim(frame.rect([along - 2, along + 2], [across - 0.55, across + 0.55])))
                    continue;

                const position = frame.point(along, across);
                for (const sign of [1, -1] as const)
                    addTowelShelf(context, { position, turns: frame.facingAcross(sign) }, 3.6, 2.2);
            }
        }
        for (let cage = 0; cage < random.integer(1, 3); cage++) {
            const spot = claimFreeSpot(context, random, [0.45, 0.4], { clearance: 0.9 });
            if (spot) addLaundryCart(context, { ...anyWay(random, spot), pose: askew(random, 0.15) }, 'cage');
        }
        const counting = claimFreeSpot(context, random, [1.2, 0.45], { clearance: 0.9 });
        if (counting) addFoldingTable(context, { position: counting, turns: random.pick([0, 1] as const) }, 2.4);
        const stool = claimFreeSpot(context, random, [0.3, 0.3], { clearance: 0.7 });
        if (stool) addSpaStool(context, anyWay(random, stool));
        for (const across of [middle - 2.3, middle, middle + 2.3])
            for (const along of gridCenters(size, 4)) tubeAt(context, frame.point(along, across), frame.axis);
    },
};

/** What the staff room keeps along its walls: the kitchenette run and its neighbours, lockers, the clocking-in station and a shelf. */
const furnishStaffWalls = (context: ChunkContext, frame: AxisFrame): void => {
    const { random } = context;
    const back = random.pick(frame.acrossSides);
    const ends = random.shuffle([frame.startSide, frame.endSide]);
    againstWall(context, back, [2.4, 0.6], (placement) => addKitchenette(context, placement, 2.4), {
        stand: 0.3,
        offset: random.range(-3, 3),
    });
    againstWall(context, back, [0.8, 0.8], (placement) => addVendingMachine(context, placement), {
        stand: 0.4,
        offset: random.range(-5, 5),
    });
    againstWall(context, back, [0.5, 0.5], (placement) => addWasteBin(context, placement), {
        stand: 0.25,
        offset: random.range(-5, 5),
    });
    againstWall(context, ends[0], [3.2, 0.5], (placement) => addLockerBank(context, placement, 3.2), {
        stand: 0.5,
        offset: random.range(-2, 2),
    });
    againstWall(context, ends[1], [0.7, 0.2], (placement) => addTimeClock(context, placement), {
        stand: 0,
        offset: random.range(-3, 3),
    });
    againstWall(context, ends[1], [0.4, 0.1], (placement) => addWallClock(context, { ...placement, elevation: 2.4 }), {
        stand: 0,
        offset: random.range(-4, 4),
    });
    if (random.chance(0.3))
        againstWall(context, random.pick(sides), [0.4, 0.4], (placement) => addHairDryer(context, placement), {
            stand: 0.1,
            offset: random.range(-3, 3),
        });
    if (random.chance(0.3))
        againstWall(context, random.pick(sides), [0.5, 0.5], (placement) => addScales(context, placement), {
            stand: 0.3,
            offset: random.range(-3, 3),
        });
    againstWall(context, random.pick(sides), [1.6, 0.55], (placement) => addShelving(context, placement, 1.6, 2), {
        stand: 0.28,
        offset: random.range(-3, 3),
    });
};

/**
 * The staff room, a canteen and a rest room in one: tables with stools under the tubes, a kitchenette with a
 * vending machine and a bin beside it, a bank of lockers, a clocking-in station with its card rack and a
 * clock on the wall; a hair dryer nobody uses and a scale in the corner, a window of milk glass behind it all.
 */
const staffRoom: Archetype = {
    zone: 'service',
    label: 'Staff room',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        maybeDaylight(context, 0.8, { layout: 'ribbon', glass: 'backlitMilk' });
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const run = runningAlong(frame, 1);
        const spots: Vec2[] = [];
        for (const along of [middle - 2.9, middle + 2.9])
            for (const across of [middle - 2.4, middle + 2.4]) spots.push([along, across]);
        for (const [along, across] of random.shuffle(spots).slice(0, random.integer(2, 4)))
            if (context.placement.claim(frame.rect([along - 1.3, along + 1.3], [across - 1, across + 1])))
                addCanteenTable(context, { position: frame.point(along, across), turns: run }, 2.4, 'stools');
        furnishStaffWalls(context, frame);
        if (random.chance(0.6)) {
            const plant = claimFreeSpot(context, random, [0.4, 0.4], { clearance: 0.5 });
            if (plant) addPlant(context, { position: plant, turns: randomTurns(random) }, random.range(0.8, 1.4));
        }
        if (random.chance(0.4))
            addMopBucket(context, anyWay(random, [random.range(2, size - 2), random.range(2, size - 2)]));
        for (const along of [middle - 2.9, middle + 2.9])
            for (const across of [middle - 2.4, middle + 2.4]) tubeAt(context, frame.point(along, across), frame.axis);
    },
};

const unitSpans: Vec2[] = [
    [2, 6.2],
    [7.3, 11.5],
];

/**
 * The air handling plant: two units on plinths end to end against one wall, each with a duct up through the
 * ceiling that runs on across the room overhead, room to pull a filter between them, spare filters on a
 * pallet, a control cabinet and the notices on the far wall.
 */
const airPlant: Archetype = {
    zone: 'service',
    label: 'Air handling plant',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const row = backRow(
            context,
            (candidate) =>
                unitSpans.filter((span) => context.placement.isFree(candidate.rect(span, [0.2, 1.8]))).length,
            1,
        );
        let along = random.range(1.6, 2.6);
        for (const length of [random.pick([3.2, 3.6, 4.2]), random.pick([3, 3.6])]) {
            const centre = along + length / 2 + 0.1;
            if (centre + length / 2 > size - 1.4) break;

            along = centre + length / 2 + 1.1;
            if (!context.placement.claim(row.rect([centre - length / 2 - 0.1, centre + length / 2 + 0.1], [0.2, 1.8])))
                continue;

            addAirHandler(context, { position: row.at(centre, 0.9), turns: row.facing }, length);
            const supply = centre + row.alongSign * (length / 2 - 0.45);
            addDuctRun(context, row.at(supply, 0.9), row.at(supply, size - 1.2), {
                width: 0.6,
                height: 0.45,
                drop: 0.02,
            });
        }
        againstWall(
            context,
            random.pick([row.frame.startSide, row.frame.endSide]),
            [0.9, 0.5],
            (placement) => addFuseCabinet(context, placement),
            { stand: 0.2, offset: random.range(-3, 3) },
        );
        againstWall(context, row.front, [1.2, 0.2], (placement) => addSafetySigns(context, placement, 2), {
            stand: 0,
            offset: random.range(-3, 3),
        });
        const filters = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 1 });
        if (filters) addBoxStack(context, anyWay(random, filters));
        if (random.chance(0.5))
            againstWall(context, random.pick(sides), [1.8, 0.8], (placement) => addWorkbench(context, placement, 1.8), {
                stand: 0.4,
                offset: random.range(-2, 2),
            });
        if (random.chance(0.3)) {
            const spot = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.8 });
            if (spot) addMopBucket(context, anyWay(random, spot));
        }
        for (const out of [2.6, 5.8, 9])
            for (const distance of gridCenters(size, 4)) tubeAt(context, row.at(distance, out), row.frame.axis);
    },
};

export const servicePlaceArchetypes = {
    boilerRoom,
    pumpHall,
    laundry,
    towelStore,
    staffRoom,
    airPlant,
} satisfies Record<string, Archetype>;
