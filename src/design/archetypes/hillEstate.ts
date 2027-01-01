import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeAxis, openSpanOf } from '../../construction/edgeFrame';
import {
    addCottage,
    addFlatHouse,
    addRowHouses,
    addTerraceHouse,
    cottageSize,
    flatHouseSize,
    rowHousesSize,
    terraceHouseSize,
} from '../../construction/elements/estateHouses';
import { addRailing } from '../../construction/elements/fittings';
import { raisedOpenings } from '../../construction/elements/levels';
import { addPlatform } from '../../construction/elements/platforms';
import { addOchreVilla, addRoundCorner, addVilla, type VillaLook } from '../../construction/elements/villas';
import { drawWindWheel } from '../../construction/props/countryProps';
import {
    addCornerMirror,
    addCypress,
    addGardenTree,
    addGardenWall,
    addLemonTree,
    addPollardedPlane,
    addPropPole,
    addRecyclingRow,
    addRoadSign,
    addTimberPole,
    addUmbrellaPine,
    type Drape,
    type GardenGate,
    type GardenWallKind,
    gardenWallKinds,
    poleWires,
    recyclingRowLength,
} from '../../construction/props/estateProps';
import {
    addEstateLamp,
    addNoParkingSign,
    addWireCabinet,
    layManhole,
} from '../../construction/props/estateStreetProps';
import { addAleppoPine, addYucca } from '../../construction/props/estateTrees';
import { addCloudPine } from '../../construction/props/japaneseProps';
import { addLotChair, addParkBench } from '../../construction/props/outdoorProps';
import { addPedestrianBarrier } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, middleOfSpan, sagAt } from '../../shared/math';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import {
    estateAxis,
    hillEstateConfig,
    isAvenueRoom,
    isEstateRoom,
    isGreen,
    isHousePlot,
    isRailRoom,
    isStreetRoom,
    streetPosts,
    streetSections,
} from '../hillEstate';
import { isStreetHome } from '../homeWindows';
import type { Archetype } from './archetype';
import { growInCracks, layVerge } from './estateVerge';
import { layForecourt } from './forecourt';
import { layPatio, patioReach } from './homePatio';
import { buildTerraces } from './levels';
import { type AxisFrame, axisFrame, axisFrameTowards, randomTurns, turnsToward } from './recipes';

/**
 * The estate on the hill (`design/hillEstate.ts`): straight streets bleached by the sun between garden walls, no two gardens
 * walled alike, pines and cypresses over them, wires overhead from pole to pole, and every blind down. There is not one car.
 */

/** Across a street, in metres: where its road runs, where the pavements either side end, and how high they stand. */
const { street } = streetSections;
export const road: Vec2 = [...street.roads[0]];
export const pavementEdges: Vec2 = [street.pavements[0][0], street.pavements[1][1]];
export const kerb = 0.12;
/** How far in from its pavement a garden wall stands, and from the edge of the chunk. */
const wallInset = pavementEdges[0] - street.walls[0];
const pole: Vec2 = [...streetPosts.pole];
const lamp: Vec2 = [...streetPosts.lamp];

export const paint = 0.022;

const pave = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const rect = frame.rect(along, across);
    context.keptClear.push(rect);
    addPlatform(context, rect, { height: kerb, material: 'estatePaving', sideMaterial: 'curb', railing: false });
};

export const layRoad = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2 = road): void => {
    const rect = frame.rect(along, across);
    context.keptClear.push(rect);
    context.placement.reserve(rect);
    context.mesh.level('estateAsphalt', rect, 0.014);
};

/** The pale strip of cement down the edge of a road at `across`, which the rain runs along, as wide as it lies `inward`. */
export const layGutter = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: number, inward: 1 | -1): void =>
    context.mesh.level(
        'curb',
        frame.rect(along, [Math.min(across, across + inward * 0.27), Math.max(across, across + inward * 0.27)]),
        0.017,
    );

/** Yellow paint along the kerb at `across`, whose road lies `towards`: nobody may stop here, and nobody has. */
export const paintKerb = (
    context: ChunkContext,
    frame: AxisFrame,
    along: Vec2,
    across: number,
    towards: 1 | -1,
): void => {
    const [inner, outer] = [across - towards * 0.13, across + towards * 0.004];
    const { x0, z0, x1, z1 } = frame.rect(along, [Math.min(inner, outer), Math.max(inner, outer)]);
    context.mesh.box('kerbYellow', [x0, 0.03, z0], [x1, kerb + 0.004, z1], ['bottom']);
};

/** What the road of a street has been through: a trench dug and filled in again, a darker square or two, and the lid of a drain. */
const mendRoad = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, random, size } = context;
    const patch = (along: Vec2, across: Vec2) => mesh.level('estatePatch', frame.rect(along, across), 0.018);
    if (random.chance(0.45)) {
        const across = random.range(road[0] + 0.9, road[1] - 1.5);
        patch([0, size], [across, across + 0.55]);
    }
    for (let square = random.integer(0, 2); square > 0; square--) {
        const [along, across] = [random.range(1, size - 3.4), random.range(road[0] + 0.3, road[1] - 2)];
        patch([along, along + random.range(0.9, 2.4)], [across, across + random.range(0.8, 1.6)]);
    }
    layManhole(context, frame.point(random.range(2, size - 2), random.range(6.6, 9.4)), 0.02);
};

/**
 * Whether the street goes on over the edge on `side`, in a world that shuts the gardens beside it: it is only a way for whoever
 * keeps to the road.
 */
const isRoadEnd = ({ info }: ChunkContext, side: Side): boolean => {
    const { shape, neighbor } = info.edges[side];
    return !!info.shutsGardens && shape.kind === 'open' && !isGreen(neighbor.archetype);
};

/** Where a garden wall stands: how far across its street, which stretch of it, and which way the street lies from it. */
type GardenLine = { across: number; along: Vec2; towards: 1 | -1 };

/**
 * Whether the garden behind a wall of `frame` can be walked into from anywhere but its street: over the edge along it, or by an
 * opening at either end of it. Only then does a gate stand open, so that nobody is shut in there, and nobody let in anywhere else.
 */
const isGardenEntered = (context: ChunkContext, frame: AxisFrame, { across, along, towards }: GardenLine): boolean => {
    const { info, size } = context;
    const strip: Vec2 = towards === 1 ? [0, across] : [across, size];
    const opensOn = (side: Side, range: Vec2): boolean => {
        const { shape, isFenced } = info.edges[side];
        const span = openSpanOf(shape);
        return !!span && !isFenced && span[0] < range[1] && span[1] > range[0];
    };
    const beside = frame.acrossSides[towards === 1 ? 0 : 1];
    const isCorner = along[1] - along[0] < size;
    return (
        (!(isCorner && isRoadEnd(context, beside)) && opensOn(beside, along)) ||
        (along[0] === 0 && !isRoadEnd(context, frame.startSide) && opensOn(frame.startSide, strip)) ||
        (along[1] === size && !isRoadEnd(context, frame.endSide) && opensOn(frame.endSide, strip))
    );
};

/** Walls across a garden at the ends of its street, where the ground beyond one can be walked into and that beyond the other not. */
const partGardens = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, along, towards }: GardenLine,
    isEntered: boolean,
): void => {
    const { info, size } = context;
    const over = axisFrame(frame.axis === 'x' ? 'z' : 'x');
    const strip: Vec2 = towards === 1 ? [0, across] : [across, size];
    for (const [side, isAt, at, facing] of [
        [frame.startSide, along[0] === 0, 0.24, 1],
        [frame.endSide, along[1] === size, size - 0.24, -1],
    ] as const)
        if (isAt && isRoadEnd(context, side) && isEntered === isStreetRoom(info.edges[side].neighbor.archetype))
            wallAlong(
                context,
                over,
                { across: at, along: strip, towards: facing },
                { kind: 'slats', gates: [], isEntered: false, isParted: false },
            );
};

/** A garden wall down `frame` at `across`, its street on the side `towards` points to. Gates are given along the frame. */
export const wallAlong = (
    context: ChunkContext,
    frame: AxisFrame,
    line: GardenLine,
    {
        kind,
        gates: given,
        lift,
        drape,
        isEntered = isGardenEntered(context, frame, line),
        isParted = true,
    }: {
        kind: GardenWallKind;
        gates: readonly GardenGate[];
        lift?: (along: number) => number;
        drape?: Drape;
        /** Whether the garden behind it can be walked into, so that its gate has to stand open. */
        isEntered?: boolean;
        /** Whether what lies behind it is the garden strip of a street, walled off at its ends from ground that is not shut as it is. */
        isParted?: boolean;
    },
): void => {
    const { across, along, towards } = line;
    const gates = isEntered ? given : given.map((gate): GardenGate => ({ ...gate, isOpen: false }));
    if (isParted) partGardens(context, frame, line, isEntered);
    // Seen from its street a wall runs from left to right, which along the frame may be backwards.
    const turned = frame.facingAcross(towards);
    const [origin, onward] = [frame.point(0, 0), frame.point(1, 0)];
    const isBackwards =
        [1, 0, -1, 0][turned] * (onward[0] - origin[0]) - [0, 1, 0, -1][turned] * (onward[1] - origin[1]) < 0;
    const length = along[1] - along[0];
    const seen = ([from, to]: Vec2): Vec2 => {
        const [a, b] = [from - along[0], to - along[0]];
        return isBackwards ? [length - b, length - a] : [a, b];
    };
    const local = gates
        .map((gate): GardenGate => ({ ...gate, span: seen(gate.span) }))
        .sort((a, b) => a.span[0] - b.span[0]);
    const start = frame.point(isBackwards ? along[1] : along[0], across);
    addGardenWall(context, { position: start, turns: turned }, length, {
        kind,
        gates: local,
        ...(drape ? { drape: { ...drape, span: seen(drape.span) } } : {}),
        ...(lift ? { lift: (x: number) => lift(isBackwards ? along[1] - x : along[0] + x) } : {}),
    });
    context.placement.reserve(frame.rect(along, [across - 0.3, across + 0.3]));
    for (const { span, isOpen } of gates) {
        if (!isOpen) continue;

        // Room to come in past the gate, which stands open into the garden.
        const garden: Vec2 = towards === 1 ? [across - 1.7, across] : [across, across + 1.7];
        const mouth = frame.rect([span[0] - 0.3, span[1] + 0.3], garden);
        context.placement.reserve(mouth);
        context.keptClear.push(mouth);
    }
};

/** The sides the streets that meet in a chunk go on by: every one, but where its world joins them up otherwise. */
export const armsOf = ({ info }: ChunkContext): readonly Side[] => info.streetArms ?? sides;

/** The wires of a street from pole to pole, as far as this chunk holds them, running on only where the street does. */
const hangWires = (context: ChunkContext, frame: AxisFrame): void => {
    const { size, mesh, info } = context;
    const arms = armsOf(context);
    // No wire is slung up a hill or over the avenue: neither has a pole.
    const runsOn = (side: Side): boolean => {
        const { neighbor, rise } = info.edges[side];
        return (
            arms.includes(side) &&
            isEstateRoom(neighbor.archetype) &&
            neighbor.archetype !== hillEstateConfig.climb.room &&
            !isAvenueRoom(neighbor.archetype) &&
            Math.abs(rise) < 0.05
        );
    };
    const spans: Vec2[] = [];
    if (runsOn(frame.startSide)) spans.push([pole[0] - size, pole[0]]);
    if (runsOn(frame.endSide)) spans.push([pole[0], pole[0] + size]);
    const pieces = mesh.segments(9, 5);
    poleWires.forEach(({ height, radius }, wire) => {
        const sag = 0.35 + wire * 0.12;
        for (const [from] of spans) {
            const at = (along: number): Vec3 => {
                const t = (along - from) / size;
                const [x, z] = frame.point(along, pole[1]);
                return [x, height - sagAt(sag, t), z];
            };
            const [start, end] = [Math.max(0, from), Math.min(size, from + size)];
            for (let piece = 0; piece < pieces; piece++)
                mesh.tube(
                    'rubber',
                    at(start + ((end - start) * piece) / pieces),
                    at(start + ((end - start) * (piece + 1)) / pieces),
                    radius,
                    4,
                );
        }
    });
};

/** The frame of the stretch of street a chunk holds. */
export const streetFrame = ({ info }: ChunkContext): AxisFrame =>
    axisFrame(info.streetAxis ?? estateAxis(info.worldSeed));

/** What grows behind a garden wall, claimed within `ground` clear of the walk along the wall. */
const plantGarden = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const { random } = context;
    const plants = random.integer(2, 4);
    for (let plant = 0; plant < plants; plant++) {
        const position = frame.point(random.range(along[0] + 0.7, along[1] - 0.7), random.range(...across));
        if (!context.placement.claim(rectAround(position, 0.6), { borderMargin: 0.3, ignoreOpenEdges: true })) continue;

        const placement = { position, turns: randomTurns(random) };
        const kind = random.weighted({ cypress: 2, olive: 3, flowers: 1.4, orchard: 1.2, lemon: 1.2 });
        if (kind === 'cypress') addCypress(context, placement, random.range(4.5, 7.5));
        else if (kind === 'olive') addGardenTree(context, placement, random.range(2.8, 3.8), 'foliageOlive');
        else if (kind === 'flowers') addGardenTree(context, placement, random.range(2.1, 2.8), 'azalea');
        else if (kind === 'lemon') addLemonTree(context, placement, random.range(2.4, 3.2));
        else addGardenTree(context, placement, random.range(3, 4.4), 'leaf');
    }
};

export const drawKind = (context: ChunkContext): GardenWallKind => context.random.pick(gardenWallKinds);

/** The door in the edge on `side` of a street whose neighbours all join up: of a building that stands on it, or of the player's home. */
const doorBeside = ({ info }: ChunkContext, side: Side): Vec2 | undefined => {
    const { shape } = info.edges[side];
    return info.streetArms && shape.kind === 'door' ? [shape.start, shape.end] : undefined;
};

/** What lies between the gate in a garden wall and the door behind it: the patio of the player's home, or a path of slabs. */
const layBeforeDoor = (context: ChunkContext, frame: AxisFrame, side: Side, door: Vec2, towards: 1 | -1): void => {
    const wall = towards === 1 ? pavementEdges[0] - wallInset : pavementEdges[1] + wallInset;
    if (isStreetHome(context.info.edges[side].neighbor)) {
        layPatio(context, frame, { door, towards, wall });
        const over = axisFrame(frame.axis === 'x' ? 'z' : 'x');
        const strip: Vec2 = towards === 1 ? [0, wall] : [wall, context.size];
        for (const towardsDoor of [1, -1] as const)
            wallAlong(
                context,
                over,
                { across: middleOfSpan(door) - towardsDoor * patioReach, along: strip, towards: towardsDoor },
                { kind: 'slats', gates: [], isEntered: false, isParted: false },
            );
        return;
    }
    const along: Vec2 = [middleOfSpan(door) - 0.6, middleOfSpan(door) + 0.6];
    const rect = frame.rect(along, towards === 1 ? [0, wall] : [wall, context.size]);
    context.keptClear.push(rect);
    context.placement.reserve(rect);
    context.mesh.level('estatePaving', rect, 0.012);
};

/**
 * Opens one side of a street onto the building that stands there among the villas, `wall` across it where its garden wall would
 * be: nothing but paving up to the door, walled off from the gardens at either end of it. Says whether there is one.
 */
export const openOntoBuilding = (context: ChunkContext, frame: AxisFrame, towards: 1 | -1, wall: number): boolean => {
    const { info, size } = context;
    const side = frame.acrossSides[towards === 1 ? 0 : 1];
    const building = info.villaBuildings?.[side];
    if (!building) return false;

    const door = doorBeside(context, side);
    const strip: Vec2 = towards === 1 ? [0, wall + wallInset] : [wall - wallInset, size];
    layForecourt(context, frame, { side, along: [0, size], across: strip, towards, ...(door ? { door } : {}) });
    const over = axisFrame(frame.axis === 'x' ? 'z' : 'x');
    for (const [end, across, facing] of [
        [frame.startSide, 0.24, 1],
        [frame.endSide, size - 0.24, -1],
    ] as const)
        if (!building.runsOn.includes(end))
            wallAlong(
                context,
                over,
                { across, along: towards === 1 ? [0, wall] : [wall, size], towards: facing },
                { kind: 'slats', gates: [], isEntered: false, isParted: false },
            );
    return true;
};

/** A gate standing open in line with a door. */
const gateBefore = (door: Vec2): GardenGate => ({
    span: [middleOfSpan(door) - gateWidth / 2, middleOfSpan(door) + gateWidth / 2],
    isOpen: true,
});

/** How wide a gate for people is, and one for a car. */
const [gateWidth, driveWidth] = [1.35, 3];

/** Whether `span` along a street keeps `margin` clear of `other`. */
export const isApart = (span: Vec2, other: Vec2, margin: number): boolean =>
    span[1] + margin < other[0] || span[0] - margin > other[1];

/**
 * The gates of one garden wall: one left open somewhere along it, clear of whatever stands on the pavement at `post`, and
 * sometimes a wider one for a car, shut.
 */
export const drawGates = ({ random, size }: ChunkContext, post: number): [GardenGate, ...GardenGate[]] => {
    const spanOf = (width: number): Vec2 => {
        const start = random.range(1.2, size - 1.2 - width);
        return [start, start + width];
    };
    let open = spanOf(gateWidth);
    for (let attempt = 0; attempt < 20 && !isApart(open, [post, post], 0.6); attempt++) open = spanOf(gateWidth);
    const drive = spanOf(driveWidth);
    const gate: GardenGate = { span: open, isOpen: true };
    if (!isApart(drive, open, 1)) return [gate];

    const roof = random.weighted({ none: 5, pantile: 3, slate: 1.6 });
    return [gate, { span: drive, isOpen: false, ...(roof === 'none' ? {} : { roof }) }];
};

/** The walls low enough for a garden to hang over. */
const drapedKinds: ReadonlySet<GardenWallKind> = new Set([
    'lattice',
    'clay',
    'boards',
    'panels',
    'eyes',
    'rings',
    'petals',
]);

/** What hangs over a wall into the street, on the longest of its stretches between `gates`: vines, ivy or bougainvillea. */
export const drawDrape = ({ random, size }: ChunkContext, kind: GardenWallKind, gates: readonly GardenGate[]) => {
    if (!drapedKinds.has(kind) || !random.chance(0.6)) return {};

    const stops = [0, ...gates.flatMap(({ span }) => span).sort((a, b) => a - b), size];
    let longest: Vec2 = [0, 0];
    for (let index = 0; index + 1 < stops.length; index += 2)
        if (stops[index + 1] - stops[index] > longest[1] - longest[0]) longest = [stops[index], stops[index + 1]];
    const room = longest[1] - longest[0] - 1;
    const long = Math.min(room, random.range(3, 6.5));
    const start = longest[0] + 0.5 + random.range(0, room - long);
    const leaves = random.pick(['bougainvillea', 'bougainvillea', 'leaf', 'foliageDark'] as const);
    return { drape: { span: [start, start + long], leaves } satisfies Drape };
};

/** What the town has put on one pavement of a stretch, clear of its `gates` and of `post`: a sign by a drive, a cabinet of wires. */
const furnishPavement = (
    context: ChunkContext,
    frame: AxisFrame,
    { towards, gates, post }: { towards: 1 | -1; gates: readonly GardenGate[]; post: number },
): void => {
    const { random, size } = context;
    const drive = gates.find(({ span }) => span[1] - span[0] > gateWidth);
    const open = gates[0].span;
    if (drive && random.chance(0.55)) {
        const along = drive.span[0] - 0.35;
        if (isApart([along, along], open, 0.4) && isApart([along, along], [post, post], 0.7))
            addNoParkingSign(context, {
                position: frame.point(along, towards === 1 ? pole[1] : lamp[1]),
                turns: frame.facingAcross(towards),
                elevation: kerb,
            });
    }
    if (!random.chance(0.3)) return;

    for (let attempt = 0; attempt < 8; attempt++) {
        const along = random.range(0.8, size - 0.8);
        const span: Vec2 = [along - 0.35, along + 0.35];
        if (!gates.every((gate) => isApart(span, gate.span, 0.5)) || !isApart(span, [post, post], 0.9)) continue;

        const across = towards === 1 ? pavementEdges[0] + 0.17 : pavementEdges[1] - 0.17;
        addWireCabinet(context, {
            position: frame.point(along, across),
            turns: frame.facingAcross(towards),
            elevation: kerb,
        });
        return;
    }
};

/** The bins of the street, at its kerb where they leave the lamp and the `gate` behind them clear. */
const putOutBins = (context: ChunkContext, frame: AxisFrame, gate: GardenGate): void => {
    const { random, size } = context;
    const half = recyclingRowLength / 2;
    for (let attempt = 0; attempt < 12; attempt++) {
        const along = random.range(half + 0.6, size - half - 0.6);
        const row: Vec2 = [along - half, along + half];
        if (!isApart(row, gate.span, 0.6) || !isApart(row, [lamp[0], lamp[0]], 0.7)) continue;

        addRecyclingRow(context, {
            position: frame.point(along, road[1] - 0.62),
            turns: frame.facingAcross(-1),
            elevation: 0,
        });
        return;
    }
};

/** A stretch of street: garden walls either side with a gate standing open in each, a pole, a lamp, and nobody. */
const villaStreet: Archetype = {
    zone: 'backyards',
    label: 'Street of villas',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const frame = streetFrame(context);
        const whole: Vec2 = [0, size];
        for (const towards of [1, -1] as const) {
            const beside = frame.acrossSides[towards === 1 ? 0 : 1];
            const door = doorBeside(context, beside);
            if (isRailRoom(context.info.edges[beside].neighbor.archetype)) {
                layVerge(context, frame, towards);
                continue;
            }
            const across = towards === 1 ? pavementEdges[0] - wallInset : pavementEdges[1] + wallInset;
            if (openOntoBuilding(context, frame, towards, across)) continue;

            const post = towards === 1 ? pole[0] : lamp[0];
            const gates: [GardenGate, ...GardenGate[]] = door ? [gateBefore(door)] : drawGates(context, post);
            const kind = drawKind(context);
            if (door) layBeforeDoor(context, frame, beside, door, towards);
            wallAlong(
                context,
                frame,
                { across, along: whole, towards },
                { kind, gates, ...drawDrape(context, kind, gates) },
            );
            furnishPavement(context, frame, { towards, gates, post });
            // Nothing stands before the windows of the player's home.
            if (!isStreetHome(context.info.edges[beside].neighbor))
                plantGarden(context, frame, whole, towards === 1 ? [0.9, 2] : [size - 2, size - 0.9]);
            if (towards === -1 && random.chance(0.3)) putOutBins(context, frame, gates[0]);
        }
        addTimberPole(context, { position: frame.point(...pole), turns: frame.facingAcross(1), elevation: kerb });
        if (random.chance(0.3))
            addPropPole(context, {
                position: frame.point(pole[0] + 0.42, pole[1]),
                turns: frame.axis === 'x' ? 0 : 3,
                elevation: kerb,
            });
        addEstateLamp(
            context,
            { position: frame.point(...lamp), turns: frame.facingAcross(-1), elevation: kerb },
            { height: 5.6, extras: (['bin', 'signBack'] as const).filter(() => random.chance(0.45)) },
        );
        hangWires(context, frame);
        pave(context, frame, whole, [pavementEdges[0], road[0]]);
        pave(context, frame, whole, [road[1], pavementEdges[1]]);
        layRoad(context, frame, whole);
        layGutter(context, frame, whole, road[0], 1);
        layGutter(context, frame, whole, road[1], -1);
        mendRoad(context, frame);
        growInCracks(context, frame, {
            walls: [pavementEdges[0] - wallInset + 0.14, pavementEdges[1] + wallInset - 0.14],
            kerbs: [road[0] + 0.03, road[1] - 0.03],
            raised: kerb,
        });
    },
};

/** A fence along every side of open ground on the estate beyond which a house stands in its garden. */
const fenceSides = (context: ChunkContext): void => {
    const { info, size } = context;
    for (const side of sides) {
        if (!info.edges[side].isFenced) continue;

        const frame = axisFrame(edgeAxis(side));
        const isFar = side === 's' || side === 'e';
        wallAlong(
            context,
            frame,
            { across: isFar ? size - 0.24 : 0.24, along: [0, size], towards: isFar ? -1 : 1 },
            { kind: drawKind(context), gates: [], isEntered: false, isParted: false },
        );
    }
};

/** Fences a room of the estate that has no walls of its own from the gardens beside it: a green, or whatever else has come to lie there. */
export const fenceGreen = (context: ChunkContext): void => {
    const { archetype } = context.info.record;
    if (!isStreetRoom(archetype) && !isHousePlot(archetype) && !isRailRoom(archetype)) fenceSides(context);
};

/** Where a climbing street leaves the level at its foot, and where it comes level again at its head. */
const climbing: Vec2 = [2.3, 15.5];

/** A strip of a climbing street across `across`, `above` over the road: its slope, its floor and its level ends. */
const layClimb = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, level, above, material }: { across: Vec2; level: number; above: number; material: MaterialKey },
): void => {
    const { mesh, size } = context;
    const [foot, head] = climbing;
    const at = (along: number, side: number, height: number): Vec3 => {
        const [x, z] = frame.point(along, side);
        return [x, height + above, z];
    };
    const slope: [Vec3, Vec3, Vec3, Vec3] = [
        at(foot, across[0], 0),
        at(foot, across[1], 0),
        at(head, across[1], level),
        at(head, across[0], level),
    ];
    const [dx, dz] = [slope[3][0] - slope[0][0], slope[3][2] - slope[0][2]];
    const run = Math.hypot(dx, dz);
    const steep = Math.hypot(run, level);
    mesh.quad(material, slope, [(-dx / run) * (level / steep), run / steep, (-dz / run) * (level / steep)]);
    context.addFloorPolygon(slope);
    const landing = frame.rect([head, size], across);
    mesh.level(material, landing, level + above);
    context.addFloorRegion(landing, level + above);
};

/** The face of the kerb at `across` all the way up a climbing street, towards its road. */
const layKerb = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, facing, level }: { across: number; facing: 1 | -1; level: number },
): void => {
    const [foot, head] = climbing;
    const at = (along: number, height: number): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x, height, z];
    };
    const [a, b] = [frame.point(0, 0), frame.point(0, facing)];
    for (const [from, to, low, high] of [
        [0, foot, 0, 0],
        [foot, head, 0, level],
        [head, context.size, level, level],
    ])
        context.mesh.quad(
            'curb',
            [at(from, low), at(to, high), at(to, high + kerb), at(from, low + kerb)],
            [b[0] - a[0], 0, b[1] - a[1]],
        );
};

/** The road of a climbing street, its pavements and its kerbs, up to `level`, and the grating across its foot. */
const layClimbingRoad = (context: ChunkContext, frame: AxisFrame, level: number): void => {
    const { mesh, size } = context;
    const [foot] = climbing;
    const take = (across: Vec2): void => {
        const rect = frame.rect([0, size], across);
        context.keptClear.push(rect);
        context.placement.reserve(rect);
    };
    mesh.level('estateAsphalt', frame.rect([0, foot], road), 0.014);
    layClimb(context, frame, { across: road, level, above: 0.014, material: 'estateAsphalt' });
    take(road);
    for (const across of [
        [pavementEdges[0], road[0]],
        [road[1], pavementEdges[1]],
    ] as Vec2[]) {
        const flat = frame.rect([0, foot], across);
        mesh.level('estatePaving', flat, kerb);
        context.addFloorRegion(flat, kerb);
        layClimb(context, frame, { across, level, above: kerb, material: 'estatePaving' });
        take(across);
    }
    layKerb(context, frame, { across: road[0], facing: 1, level });
    layKerb(context, frame, { across: road[1], facing: -1, level });
    mesh.level('grating', frame.rect([foot - 0.55, foot - 0.15], [road[0] + 0.1, road[1] - 0.1]), paint);
};

/** The gardens beside a climbing street, on the lower level, behind walls that go up with it. */
const wallClimb = (context: ChunkContext, frame: AxisFrame, level: number): void => {
    const { size } = context;
    const [foot, head] = climbing;
    const lift = (along: number) => clamp((along - foot) / (head - foot), 0, 1) * level;
    for (const towards of [1, -1] as const) {
        const across = towards === 1 ? pavementEdges[0] - wallInset : pavementEdges[1] + wallInset;
        wallAlong(
            context,
            frame,
            { across, along: [0, size], towards },
            { kind: drawKind(context), gates: [{ span: [0.45, 1.8], isOpen: true }], lift },
        );
        plantGarden(context, frame, [3, size], towards === 1 ? [0.9, 2] : [size - 2, size - 0.9]);
        // Nobody walks off the gardens at the head of the street into those beside it.
        const [from, to] = towards === 1 ? [0.1, across] : [across, size - 0.1];
        addRailing(context, frame.point(size - 0.1, from), frame.point(size - 0.1, to), level);
    }
};

/**
 * A street up the side of the hill, to the next part of the estate one level higher: the road and its pavements as steep as a
 * car could take, a grating across the foot of it for the rain, and the garden walls climbing beside it panel by panel.
 */
const climbingStreet: Archetype = {
    zone: 'backyards',
    label: 'Climbing street',
    // Laid by name, where the street's next stretch lies higher (`climbsAsStreet`).
    weight: 0,
    connector: 0,
    build: (context) => {
        const street = streetFrame(context);
        const [first, ...others] = raisedOpenings(context);
        if (!first) {
            villaStreet.build(context);
            return;
        }
        const { side, level } = first;
        const isStreet = side === street.startSide || side === street.endSide;
        const isOpen = context.edgeKind(side) === 'open';
        if (others.length || !isStreet || !isOpen || level > hillEstateConfig.climb.most) {
            buildTerraces(context);
            fenceSides(context);
            return;
        }
        const frame = axisFrameTowards(side);
        wallClimb(context, frame, level);
        layClimbingRoad(context, frame, level);
        addRoadSign(
            context,
            { position: frame.point(1, lamp[1]), turns: frame.facingAlong(-1), elevation: kerb },
            'disc',
        );
        context.addSight(frame.point(climbing[1], context.size / 2), 4, 'tender');
    },
};

/** White bars across the arm of a crossing that leaves towards the start or the end of `frame`, and the line to stop at. */
const paintArm = (context: ChunkContext, frame: AxisFrame, end: 0 | 1): void => {
    const { mesh, size } = context;
    const bars: Vec2 = end ? [size - 3.6, size - 1.6] : [1.6, 3.6];
    for (let across = road[0] + 0.35; across + 0.5 < road[1]; across += 0.94)
        mesh.level('roadPaint', frame.rect(bars, [across, across + 0.5]), paint);
    const line: Vec2 = end ? [size - 4.4, size - 4.05] : [4.05, 4.4];
    const lane: Vec2 = end ? [road[0] + 0.2, size / 2] : [size / 2, road[1] - 0.2];
    mesh.level('roadPaint', frame.rect(line, lane), paint);
};

/**
 * Where two sides of a crossing that no street leaves by meet, and only the ground past `side`, or along it, can be walked into,
 * closes off the corner between them, which lies along both.
 */
const partCorners = (context: ChunkContext, side: Side, [start, end]: Vec2, inset: number): void => {
    const { size, info } = context;
    const arms = armsOf(context);
    const isVerge = isRailRoom(info.edges[side].neighbor.archetype);
    const isOpen = (each: Side) => info.edges[each].shape.kind !== 'wall' && !info.edges[each].isFenced;
    const frame = axisFrame(edgeAxis(side));
    const over = axisFrame(frame.axis === 'x' ? 'z' : 'x');
    const isFar = side === 's' || side === 'e';
    const fence = (on: AxisFrame, across: number, along: Vec2, towards: 1 | -1) =>
        wallAlong(
            context,
            on,
            { across, along, towards },
            { kind: 'slats', gates: [], isEntered: false, isParted: false },
        );
    for (const [beside, corner, reach] of [
        [frame.startSide, start, [0, start]],
        [frame.endSide, end, [end, size]],
    ] as [Side, number, Vec2][]) {
        if (arms.includes(beside) || !(isVerge || isOpen(side)) || isOpen(beside)) continue;

        // The verge of the railway has a fence of its own down the back.
        if (!isVerge) fence(frame, isFar ? size - 0.24 : 0.24, reach, isFar ? -1 : 1);
        fence(over, corner, isFar ? [size - inset, size] : [0, inset], beside === frame.startSide ? 1 : -1);
    }
};

/** What a crossing shows on a side no street leaves by: the wall of the garden that lies there, from one corner to the other. */
export const wallShutSide = (context: ChunkContext, side: Side, [start, end]: Vec2, inset: number): void => {
    const { size, random } = context;
    const isDeep = inset > 2.2;
    const frame = axisFrame(edgeAxis(side));
    const isFar = side === 's' || side === 'e';
    partCorners(context, side, [start, end], inset);
    if (isRailRoom(context.info.edges[side].neighbor.archetype)) {
        layVerge(context, frame, isFar ? -1 : 1);
        return;
    }
    const kind = drawKind(context);
    const door = doorBeside(context, side);
    // Between the lamps and the signs on the corners of the pavement before it.
    const middle = door ? middleOfSpan(door) - gateWidth / 2 : random.range(road[0] + 0.9, road[1] - 0.9 - gateWidth);
    if (door && isDeep) layBeforeDoor(context, frame, side, door, isFar ? -1 : 1);
    wallAlong(
        context,
        frame,
        { across: isFar ? size - inset : inset, along: [start, end], towards: isFar ? -1 : 1 },
        {
            kind,
            gates: [
                isDeep
                    ? { span: [middle, middle + gateWidth], isOpen: true }
                    : { span: [middle, middle + 1.2], isOpen: true, isFolded: true },
            ],
        },
    );
    if (isDeep && !isStreetHome(context.info.edges[side].neighbor))
        plantGarden(context, frame, [start, end], isFar ? [size - 2, size - 0.9] : [0.9, 2]);
};

/**
 * How far along `frame` the wall on a side it runs beside goes before a street leaves by either of its own ends, where the walls
 * down that stand `inset` in: to the edge of the chunk where one does, and to the wall across it where none does.
 */
export const wallSpan = (context: ChunkContext, frame: AxisFrame, inset: number): Vec2 => {
    const arms = armsOf(context);
    return [
        arms.includes(frame.startSide) ? 0 : inset,
        arms.includes(frame.endSide) ? context.size : context.size - inset,
    ];
};

/** The gardens on the corners of a crossing, each walled along both its streets, with its gate on the longer one. */
const wallCorners = (context: ChunkContext, main: AxisFrame, other: AxisFrame): void => {
    const { size } = context;
    const arms = armsOf(context);
    const inner = pavementEdges[0] - wallInset;
    for (const isFarAlong of [false, true])
        for (const isFarAcross of [false, true]) {
            const kind = drawKind(context);
            const arm = (isFar: boolean): Vec2 => (isFar ? [size - inner, size] : [0, inner]);
            const at = (isFar: boolean) => (isFar ? size - inner : inner);
            // The way into the corner's garden, from the pavement of the longer street.
            const gate = isFarAlong ? size - 1.75 : 0.4;
            const isOpen = (frame: AxisFrame, isFar: boolean, beside: Side) =>
                arms.includes(isFar ? frame.endSide : frame.startSide) && arms.includes(beside);
            if (isOpen(main, isFarAlong, main.acrossSides[isFarAcross ? 1 : 0]))
                wallAlong(
                    context,
                    main,
                    { across: at(isFarAcross), along: arm(isFarAlong), towards: isFarAcross ? -1 : 1 },
                    { kind, gates: [{ span: [gate, gate + 1.35], isOpen: true }] },
                );
            if (isOpen(other, isFarAcross, other.acrossSides[isFarAlong ? 1 : 0]))
                wallAlong(
                    context,
                    other,
                    { across: at(isFarAlong), along: arm(isFarAcross), towards: isFarAlong ? -1 : 1 },
                    { kind, gates: [] },
                );
        }
    for (const frame of [main, other])
        for (const side of frame.acrossSides)
            if (!arms.includes(side)) wallShutSide(context, side, wallSpan(context, frame, inner), inner);
};

/** The pavement round the corners of a crossing, and on past the side of one where no street leaves. */
const paveCorners = (context: ChunkContext, main: AxisFrame): void => {
    const arms = armsOf(context);
    const [alongStart, alongEnd] = wallSpan(context, main, pavementEdges[0]);
    const before: Vec2 = [pavementEdges[0], road[0]];
    const after: Vec2 = [road[1], pavementEdges[1]];
    const [near, far] = main.acrossSides.map((side) => arms.includes(side));
    for (const [across, isOpen, beyond] of [
        [before, near, [0, pavementEdges[0]]],
        [after, far, [pavementEdges[1], context.size]],
    ] as [Vec2, boolean, Vec2][]) {
        pave(context, main, [alongStart, road[0]], across);
        pave(context, main, [road[1], alongEnd], across);
        if (isOpen) for (const corner of [before, after]) pave(context, main, corner, beyond);
        else pave(context, main, road, across);
    }
    if (!arms.includes(main.startSide)) pave(context, main, before, road);
    if (!arms.includes(main.endSide)) pave(context, main, after, road);
};

/** The roads of a crossing: the square in the middle, and out along every street that leaves it. */
const layArms = (context: ChunkContext, main: AxisFrame): void => {
    const arms = armsOf(context);
    const [start, end] = wallSpan(context, main, road[0]);
    layRoad(context, main, [start, end]);
    const [near, far] = main.acrossSides;
    if (arms.includes(near)) layRoad(context, main, road, [0, road[0]]);
    if (arms.includes(far)) layRoad(context, main, road, [road[1], context.size]);
};

/**
 * Where streets of the estate meet: a garden on every corner, a stop sign with nothing on it but a bar, a round mirror to see
 * round the corner by, a crossing painted for nobody, and sometimes a barrier across a street that is up.
 */
const villaCrossing: Archetype = {
    zone: 'backyards',
    label: 'Estate crossing',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const arms = armsOf(context);
        const main = axisFrame(estateAxis(context.info.worldSeed));
        const other = axisFrame(main.axis === 'x' ? 'z' : 'x');
        wallCorners(context, main, other);
        addTimberPole(context, { position: main.point(...pole), turns: 0, elevation: kerb });
        hangWires(context, main);
        hangWires(context, other);
        const far = size - pole[0];
        addRoadSign(
            context,
            { position: main.point(pole[0], far), turns: main.facingAlong(-1), elevation: kerb },
            'octagon',
        );
        addRoadSign(
            context,
            { position: main.point(far, pole[1]), turns: main.facingAcross(-1), elevation: kerb },
            random.chance(0.5) ? 'octagon' : 'disc',
        );
        addCornerMirror(context, {
            position: main.point(far, far),
            turns: turnsToward(main.point(-1, 0)),
            elevation: kerb,
            pose: { yaw: random.pick([-1, 1]) * (Math.PI / 4) },
        });
        if (random.chance(0.4) && arms.length === sides.length)
            addPedestrianBarrier(context, {
                position: main.point(size / 2 + 1.3, 1.1),
                turns: main.facingAcross(1),
                elevation: 0,
            });
        paveCorners(context, main);
        layArms(context, main);
        for (const frame of [main, other])
            for (const [side, along] of [
                [frame.startSide, [2.6, road[0]]],
                [frame.endSide, [road[1], size - 2.6]],
            ] as [Side, Vec2][]) {
                if (!arms.includes(side)) continue;

                paintKerb(context, frame, along, road[0], 1);
                paintKerb(context, frame, along, road[1], -1);
            }
        context.mesh.level('grating', main.rect([4, 4.7], [road[0] + 0.03, road[0] + 0.4]), 0.019);
        layManhole(context, main.point(6.7, 7.2), 0.02);
        const isArm = (frame: AxisFrame, end: 0 | 1) => arms.includes(end ? frame.endSide : frame.startSide);
        for (const end of [0, 1] as const) if (isArm(main, end)) paintArm(context, main, end);
        for (const end of [0, 1] as const) if (random.chance(0.7) && isArm(other, end)) paintArm(context, other, end);
        context.addSight([size / 2, size / 2], 3, 'sombre');
    },
};

/** The way a house on the land between two streets looks: at the one or at the other. */
const houseFrame = (context: ChunkContext): { frame: AxisFrame; front: 1 | -1 } => ({
    frame: axisFrame(estateAxis(context.info.worldSeed)),
    front: context.random.chance(0.5) ? 1 : -1,
});

/** Takes the floor a house stands on, and a walk round it, and keeps what grows off both. */
const claimHouse = (context: ChunkContext, frame: AxisFrame, at: Vec2, [width, depth]: Vec2): void => {
    const rect = frame.rect([at[0] - width / 2, at[0] + width / 2], [at[1] - depth / 2, at[1] + depth / 2]);
    context.placement.reserve(expandRect(rect, 0.9));
};

/** A path of slabs from the front door of a house at `at` out to its street. */
export const layPath = (
    context: ChunkContext,
    frame: AxisFrame,
    { along, from, front }: { along: number; from: number; front: 1 | -1 },
): void => {
    const to = front === 1 ? context.size : 0;
    const rect = frame.rect([along - 0.6, along + 0.6], [Math.min(from, to), Math.max(from, to)]);
    context.keptClear.push(rect);
    context.placement.reserve(rect);
    context.mesh.level('terracotta', rect, 0.012);
};

const spotFree = (context: ChunkContext, half: number): Vec2 | undefined => {
    const { random, size } = context;
    for (let attempt = 0; attempt < 14; attempt++) {
        const at: Vec2 = [random.range(half + 0.3, size - half - 0.3), random.range(half + 0.3, size - half - 0.3)];
        if (context.placement.claim(rectAround(at, half), { borderMargin: 0.3, ignoreOpenEdges: true })) return at;
    }
    return undefined;
};

const villaLooks = [
    { base: 'crazyPaving', walls: 'estateBrick', pitch: 0.42, balcony: true },
    { base: 'schoolPlasterWhite', walls: 'schoolPlasterWhite', pitch: 0.5, balcony: false, shutters: 'paintGreen' },
    { base: 'greyRubble', walls: 'estateCream', pitch: 0.42, balcony: true },
    { base: 'estateBrick', walls: 'fieldRender', pitch: 0.4, balcony: true },
    { base: 'estateRose', walls: 'estateRose', pitch: 0.45, balcony: false, shutters: 'walnut' },
] as const satisfies readonly VillaLook[];

/** A villa in the middle of its garden, every blind of it let down, and a pine far taller than the house. */
const villaPlot: Archetype = {
    zone: 'backyards',
    label: 'Villa',
    weight: 2.6,
    build: (context) => {
        const { size, random } = context;
        const { frame, front } = houseFrame(context);
        const house: Vec2 = [random.range(8.6, 9.8), random.range(7, 7.8)];
        const at: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2];
        claimHouse(context, frame, at, [house[0], house[1] + 2.4]);
        const turns = frame.facingAcross(front);
        addVilla(context, { position: frame.point(...at), turns }, house, random.pick(villaLooks));
        // The door stands to the right of a front, which along the frame may be backwards.
        const right = (frame.axis === 'x') === (front === 1) ? 1 : -1;
        const door = at[0] + right * (house[0] / 2 - 1.6);
        layPath(context, frame, { along: door, from: at[1] + front * (house[1] / 2 + 0.6), front });
        const pine = spotFree(context, 0.9);
        if (pine) addUmbrellaPine(context, { position: pine, turns: 0 }, random.range(9, 11.5));
        for (const _ of [0, 1, 2]) {
            const spot = spotFree(context, 0.7);
            if (!spot) continue;

            if (random.chance(0.5)) addCypress(context, { position: spot, turns: 0 }, random.range(5, 8));
            else addGardenTree(context, { position: spot, turns: 0 }, random.range(2.8, 4), 'foliageOlive');
        }
    },
};

/** The ochre house that was on the hill before the estate, its red roof steeper than any of theirs. */
const ochreVilla: Archetype = {
    zone: 'backyards',
    label: 'Ochre villa',
    weight: 0.8,
    build: (context) => {
        const { size, random } = context;
        const { frame, front } = houseFrame(context);
        const middle: Vec2 = [size / 2, size / 2];
        claimHouse(context, frame, middle, [8.4, 9]);
        addOchreVilla(context, { position: middle, turns: frame.facingAcross(front) });
        for (const _ of [0, 1, 2, 3]) {
            const spot = spotFree(context, 0.7);
            if (spot)
                addGardenTree(
                    context,
                    { position: spot, turns: 0 },
                    random.range(2.4, 3.8),
                    random.pick(['leaf', 'azalea', 'foliageOlive'] as const),
                );
        }
        context.addSight(middle, 5, 'tender');
    },
};

/**
 * A garden inside a white wall that rises and falls between its posts, a pyramid on every one of them: planes cut back to
 * their knuckles, and a house with a round corner.
 */
const whiteWallGarden: Archetype = {
    zone: 'backyards',
    label: 'White wall',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const { frame, front } = houseFrame(context);
        const [low, high] = [1.35, size - 1.35];
        for (const along of [axisFrame('x'), axisFrame('z')])
            for (const towards of [1, -1] as const) {
                const start = random.range(3, size - 5);
                wallAlong(
                    context,
                    along,
                    { across: towards === 1 ? high : low, along: [low, high], towards },
                    {
                        kind: 'scallop',
                        gates: [{ span: [start, start + 1.5], isOpen: true }],
                        isEntered: !context.info.shutsGardens,
                        isParted: false,
                    },
                );
            }
        const at: Vec2 = [size / 2 + 0.6, size / 2 - front * 0.4];
        const house: Vec2 = [6.6, 6];
        claimHouse(context, frame, at, [house[0] + 2.6, house[1] + 2]);
        const turns = frame.facingAcross(front);
        addVilla(context, { position: frame.point(...at), turns }, house, {
            base: 'estateCream',
            walls: 'estateCream',
            pitch: 0.42,
            balcony: false,
        });
        const left = (frame.axis === 'x') === (front === 1) ? -1 : 1;
        addRoundCorner(
            context,
            {
                position: frame.point(at[0] + (left * house[0]) / 2, at[1] + (front * house[1]) / 2 - front * 0.4),
                turns,
            },
            1.7,
            'renderOchre',
        );
        for (const _ of [0, 1, 2, 3]) {
            const spot = spotFree(context, 0.7);
            if (spot) addPollardedPlane(context, { position: spot, turns: 0 }, random.range(4.6, 5.8));
        }
        context.addSight([size / 2, size / 2], 4, 'tender');
    },
};

/** Puts a house of the ground plan `size` down on its plot and claims its floor, and says which way it looks. */
export const settleHouse = (
    context: ChunkContext,
    [width, depth]: Vec2,
    at: Vec2,
): { frame: AxisFrame; front: 1 | -1; placement: PropPlacement; right: 1 | -1 } => {
    const { frame, front } = houseFrame(context);
    claimHouse(context, frame, at, [width, depth]);
    return {
        frame,
        front,
        placement: { position: frame.point(...at), turns: frame.facingAcross(front) },
        right: (frame.axis === 'x') === (front === 1) ? 1 : -1,
    };
};

/** What one plot grows, tried `count` times over, each kind as `plant` puts it on its spot. */
export const plantPlot = (context: ChunkContext, count: number, half: number, plant: (at: Vec2) => void): void => {
    for (let each = 0; each < count; each++) {
        const spot = spotFree(context, half);
        if (spot) plant(spot);
    }
};

/** A wind pump gone still over a garden, a small wheel of steel blades on one tall pole. */
const addGardenWindPump = (context: ChunkContext, position: Vec2): void => {
    const { random } = context;
    context.withFrame({ position, turns: randomTurns(random), decay: 'whole' }, () => {
        const { mesh } = context;
        const hub = 7.2;
        mesh.tube('metalPaint', [0, -0.1, 0], [0, hub, 0], 0.07, 8);
        for (const [x, z] of [
            [0.9, 0.5],
            [-0.9, 0.5],
            [0, -1],
        ])
            mesh.tube('metalPaint', [x, 0, z], [0, 2.6, 0], 0.03, 5);
        drawWindWheel(context, [0, hub, 0.4], { radius: 1.15, blades: 16 }, random.range(0, Math.PI));
        mesh.tube('metalDark', [0, hub, -1.1], [0, hub, 0.45], 0.045, 6, true);
        mesh.weighing(12, () =>
            mesh.extrudeSide(
                'corrugatedGrey',
                [
                    [-1.05, hub - 0.06],
                    [-1.05, hub + 0.06],
                    [-1.5, hub + 0.38],
                    [-1.82, hub + 0.38],
                    [-1.66, hub],
                    [-1.82, hub - 0.38],
                    [-1.5, hub - 0.38],
                ],
                [-0.01, 0.01],
            ),
        );
        context.addCircleCollider([0, 0], 0.5);
    });
};

/** The pink cottage with the clipped gable: a wind pump standing still over it, a yucca, and flowers under its windows. */
const pinkCottage: Archetype = {
    zone: 'backyards',
    label: 'Pink cottage',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const at: Vec2 = [size / 2 + random.range(-1, 1), size / 2];
        const { frame, front, placement, right } = settleHouse(context, [cottageSize[0], cottageSize[1] + 1.6], at);
        addCottage(context, placement);
        layPath(context, frame, { along: at[0] + right * 1.7, from: at[1] + (front * cottageSize[1]) / 2, front });
        const pump = spotFree(context, 0.9);
        if (pump) addGardenWindPump(context, pump);
        plantPlot(context, 2, 0.7, (spot) => addYucca(context, { position: spot, turns: 0 }, random.range(2.2, 3.2)));
        plantPlot(context, 3, 0.7, (spot) =>
            addGardenTree(
                context,
                { position: spot, turns: 0 },
                random.range(1.8, 3.2),
                random.pick(['azalea', 'bougainvillea', 'foliageOlive'] as const),
            ),
        );
        context.addSight([size / 2, size / 2], 5, 'tender');
    },
};

/** The house behind its round terrace of brick, where the garden is clipped: pines trained into clouds, and a plane cut back. */
const terraceHouse: Archetype = {
    zone: 'backyards',
    label: 'House with a round terrace',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const at: Vec2 = [size / 2, size / 2];
        const { placement } = settleHouse(context, terraceHouseSize, at);
        addTerraceHouse(context, placement);
        plantPlot(context, 2, 1, (spot) => addCloudPine(context, spot, random.range(3, 3.8)));
        plantPlot(context, 1, 0.7, (spot) =>
            addPollardedPlane(context, { position: spot, turns: 0 }, random.range(4.2, 5)),
        );
        plantPlot(context, 2, 0.6, (spot) => addCypress(context, { position: spot, turns: 0 }, random.range(2, 3.4)));
    },
};

/** A house of three floors that has its garden on its roof, and looks over every other house of the estate. */
const roofTerraceHouse: Archetype = {
    zone: 'backyards',
    label: 'House with a roof terrace',
    weight: 1.1,
    build: (context) => {
        const { size, random } = context;
        const at: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2];
        const { frame, front, placement, right } = settleHouse(context, flatHouseSize, at);
        addFlatHouse(context, placement, random.pick(['schoolPlasterWhite', 'estateCream'] as const));
        const door = at[0] + right * (flatHouseSize[0] / 2 - 1.5);
        layPath(context, frame, { along: door, from: at[1] + front * 3.4, front });
        plantPlot(context, 1, 1.4, (spot) =>
            addAleppoPine(context, { position: spot, turns: 0 }, random.range(7.5, 9.5)),
        );
        plantPlot(context, 3, 0.7, (spot) =>
            addGardenTree(
                context,
                { position: spot, turns: 0 },
                random.range(2.4, 3.8),
                random.pick(['leaf', 'foliageOlive', 'bougainvillea'] as const),
            ),
        );
    },
};

/** Three narrow houses in a row under one roof, three doors and three paths side by side. */
const rowOfHouses: Archetype = {
    zone: 'backyards',
    label: 'Row of houses',
    weight: 1.1,
    build: (context) => {
        const { size, random } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const { frame, front, placement } = settleHouse(context, [rowHousesSize[0], rowHousesSize[1]], middle);
        addRowHouses(context, placement);
        const right = (frame.axis === 'x') === (front === 1) ? 1 : -1;
        for (const house of [-1, 0, 1])
            layPath(context, frame, {
                along: size / 2 + right * ((house * rowHousesSize[0]) / 3 + 1.1),
                from: size / 2 + front * 4.1,
                front,
            });
        plantPlot(context, 5, 0.6, (spot) =>
            addGardenTree(
                context,
                { position: spot, turns: 0 },
                random.range(1.9, 3),
                random.pick(['leaf', 'bougainvillea', 'foliageOlive'] as const),
            ),
        );
    },
};

/** The corner the town kept for a park: a way of small square tiles across the grass, a bench on it, and Aleppo pines over both. */
const pinePark: Archetype = {
    zone: 'backyards',
    label: 'Park of pines',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        // From the one street to the other, past the houses either side.
        const frame = axisFrame(estateAxis(context.info.worldSeed) === 'x' ? 'z' : 'x');
        const front = random.pick([1, -1] as const);
        const across: Vec2 = [size / 2 - 1.4, size / 2 + 1.4];
        const way = frame.rect([0, size], across);
        context.mesh.level('estatePaving', way, 0.016);
        context.keptClear.push(way);
        context.placement.reserve(way);
        const edge = front === 1 ? across[0] : across[1];
        const seat = frame.point(random.range(4, 8), edge + front * 0.35);
        addParkBench(context, { position: seat, turns: frame.facingAcross(front) });
        addEstateLamp(
            context,
            { position: frame.point(random.range(10.5, 12.5), edge + front * 0.2), turns: frame.facingAcross(front) },
            { height: 4.6, extras: ['bin'] },
        );
        plantPlot(context, 4, 1.7, (spot) =>
            addAleppoPine(context, { position: spot, turns: randomTurns(random) }, random.range(7, 10.5)),
        );
        plantPlot(context, 2, 0.6, (spot) => addYucca(context, { position: spot, turns: 0 }, random.range(1.6, 2.4)));
        context.addSight(seat, 3, 'tender');
    },
};

/** The plot nobody built on: long grass, a stand of umbrella pines, and one chair in their shade. */
const pineLot: Archetype = {
    zone: 'backyards',
    label: 'Lot of pines',
    weight: 1.3,
    build: (context) => {
        const { random } = context;
        const pines: Vec2[] = [];
        for (let pine = 0; pine < 5; pine++) {
            const spot = spotFree(context, 1.6);
            if (!spot) continue;

            pines.push(spot);
            addUmbrellaPine(context, { position: spot, turns: randomTurns(random) }, random.range(8.5, 12.5));
        }
        const shade = spotFree(context, 0.5);
        if (!shade) return;

        const [x, z] = pines[0] ?? shade;
        addLotChair(context, { position: shade, turns: turnsToward([shade[0] - x, shade[1] - z]) });
        context.addSight(shade, 2, 'tender');
    },
};

export const hillEstateArchetypes = {
    villaStreet,
    villaCrossing,
    villaPlot,
    ochreVilla,
    whiteWallGarden,
    pineLot,
    pinkCottage,
    terraceHouse,
    roofTerraceHouse,
    rowOfHouses,
    pinePark,
    climbingStreet,
} satisfies Record<string, Archetype>;
