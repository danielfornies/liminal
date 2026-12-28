import type { ChunkContext } from '../../construction/ChunkContext';
import { addRailing } from '../../construction/elements/fittings';
import { raisedOpenings } from '../../construction/elements/levels';
import { addPlatform } from '../../construction/elements/platforms';
import { addOchreVilla, addRoundCorner, addVilla, type VillaLook } from '../../construction/elements/villas';
import { addStreetLamp } from '../../construction/props/cityProps';
import {
    addCornerMirror,
    addCypress,
    addGardenTree,
    addGardenWall,
    addPollardedPlane,
    addRecyclingRow,
    addRoadSign,
    addTimberPole,
    addUmbrellaPine,
    type GardenGate,
    type GardenWallKind,
    gardenWallKinds,
    poleWires,
    recyclingRowLength,
} from '../../construction/props/estateProps';
import { addLotChair } from '../../construction/props/outdoorProps';
import { addPedestrianBarrier } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { estateAxis, hillEstateConfig, isEstateRoom, streetAxisAt } from '../hillEstate';
import type { Archetype } from './archetype';
import { buildTerraces } from './levels';
import { type AxisFrame, axisFrame, axisFrameTowards, randomTurns, turnsToward } from './recipes';

/**
 * The estate on the hill (`design/hillEstate.ts`): straight streets bleached by the sun between garden walls, no two gardens
 * walled alike, pines and cypresses over them, wires overhead from pole to pole, and every blind down. There is not one car.
 */

/** Across a street, in metres: where its road runs, where the pavements either side end, and how high they stand. */
const road: Vec2 = [5.1, 10.9];
const pavementEdges: Vec2 = [3.9, 12.1];
const kerb = 0.12;
/** How far in from its pavement a garden wall stands. */
const wallInset = 0.18;
/** Where the pole and the lamp of a stretch stand, along it and across. */
const pole: Vec2 = [4.8, 4.8];
const lamp: Vec2 = [12.4, 11.2];

const paint = 0.022;

const pave = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const rect = frame.rect(along, across);
    context.keptClear.push(rect);
    addPlatform(context, rect, { height: kerb, material: 'concrete', sideMaterial: 'curb', railing: false });
};

const layRoad = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2 = road): void => {
    const rect = frame.rect(along, across);
    context.keptClear.push(rect);
    context.placement.reserve(rect);
    context.mesh.level('estateAsphalt', rect, 0.014);
};

/** A garden wall down `frame` at `across`, its street on the side `towards` points to. Gates are given along the frame. */
const wallAlong = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, along, towards }: { across: number; along: Vec2; towards: 1 | -1 },
    { kind, gates, lift }: { kind: GardenWallKind; gates: readonly GardenGate[]; lift?: (along: number) => number },
): void => {
    // Seen from its street a wall runs from left to right, which along the frame may be backwards.
    const turned = frame.facingAcross(towards);
    const [origin, onward] = [frame.point(0, 0), frame.point(1, 0)];
    const isBackwards =
        [1, 0, -1, 0][turned] * (onward[0] - origin[0]) - [0, 1, 0, -1][turned] * (onward[1] - origin[1]) < 0;
    const length = along[1] - along[0];
    const local = gates
        .map(({ span: [from, to], isOpen }): GardenGate => {
            const [a, b] = [from - along[0], to - along[0]];
            return { span: isBackwards ? [length - b, length - a] : [a, b], isOpen };
        })
        .sort((a, b) => a.span[0] - b.span[0]);
    const start = frame.point(isBackwards ? along[1] : along[0], across);
    addGardenWall(context, { position: start, turns: turned }, length, {
        kind,
        gates: local,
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

/** The wires of a street from pole to pole, as far as this chunk holds them, running on only where the street does. */
const hangWires = (context: ChunkContext, frame: AxisFrame): void => {
    const { size, mesh, info } = context;
    // No wire is slung up a hill: a street that climbs has no pole.
    const runsOn = (side: Side): boolean => {
        const { neighbor, rise } = info.edges[side];
        return (
            isEstateRoom(neighbor.archetype) &&
            neighbor.archetype !== hillEstateConfig.climb.room &&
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
                return [x, height - sag * 4 * t * (1 - t), z];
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
const streetFrame = ({ info }: ChunkContext): AxisFrame => axisFrame(streetAxisAt(info.worldSeed, info.coordinates));

/** What grows behind a garden wall, claimed within `ground` clear of the walk along the wall. */
const plantGarden = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const { random } = context;
    const plants = random.integer(2, 4);
    for (let plant = 0; plant < plants; plant++) {
        const position = frame.point(random.range(along[0] + 0.7, along[1] - 0.7), random.range(...across));
        if (!context.placement.claim(rectAround(position, 0.6), { borderMargin: 0.3, ignoreOpenEdges: true })) continue;

        const placement = { position, turns: randomTurns(random) };
        const kind = random.weighted({ cypress: 2, olive: 3, flowers: 1.4, orchard: 1.6 });
        if (kind === 'cypress') addCypress(context, placement, random.range(4.5, 7.5));
        else if (kind === 'olive') addGardenTree(context, placement, random.range(2.8, 3.8), 'foliageOlive');
        else if (kind === 'flowers') addGardenTree(context, placement, random.range(2.1, 2.8), 'azalea');
        else addGardenTree(context, placement, random.range(3, 4.4), 'leaf');
    }
};

const drawKind = (context: ChunkContext): GardenWallKind => context.random.pick(gardenWallKinds);

/** How wide a gate for people is, and one for a car. */
const [gateWidth, driveWidth] = [1.35, 3];

/** Whether `span` along a street keeps `margin` clear of `other`. */
const isApart = (span: Vec2, other: Vec2, margin: number): boolean =>
    span[1] + margin < other[0] || span[0] - margin > other[1];

/**
 * The gates of one garden wall: one left open somewhere along it, clear of whatever stands on the pavement at `post`, and
 * sometimes a wider one for a car, shut.
 */
const drawGates = ({ random, size }: ChunkContext, post: number): [GardenGate, ...GardenGate[]] => {
    const spanOf = (width: number): Vec2 => {
        const start = random.range(1.2, size - 1.2 - width);
        return [start, start + width];
    };
    let open = spanOf(gateWidth);
    for (let attempt = 0; attempt < 20 && !isApart(open, [post, post], 0.6); attempt++) open = spanOf(gateWidth);
    const drive = spanOf(driveWidth);
    const gate: GardenGate = { span: open, isOpen: true };
    return isApart(drive, open, 1) ? [gate, { span: drive, isOpen: false }] : [gate];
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
            const across = towards === 1 ? pavementEdges[0] - wallInset : pavementEdges[1] + wallInset;
            const gates = drawGates(context, towards === 1 ? pole[0] : lamp[0]);
            wallAlong(
                context,
                frame,
                { across, along: whole, towards },
                { kind: drawKind(context), gates: [...gates].sort((a, b) => a.span[0] - b.span[0]) },
            );
            plantGarden(context, frame, whole, towards === 1 ? [0.9, 2] : [size - 2, size - 0.9]);
            if (towards === -1 && random.chance(0.3)) putOutBins(context, frame, gates[0]);
        }
        addTimberPole(context, { position: frame.point(...pole), turns: frame.facingAcross(1), elevation: kerb });
        addStreetLamp(
            context,
            { position: frame.point(...lamp), turns: frame.facingAcross(-1), elevation: kerb, decay: 'whole' },
            { height: 5.3, state: 'dead', head: 'arm' },
        );
        hangWires(context, frame);
        pave(context, frame, whole, [pavementEdges[0], road[0]]);
        pave(context, frame, whole, [road[1], pavementEdges[1]]);
        layRoad(context, frame, whole);
    },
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
        mesh.level('concrete', flat, kerb);
        context.addFloorRegion(flat, kerb);
        layClimb(context, frame, { across, level, above: kerb, material: 'concrete' });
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
    const lift = (along: number) => Math.min(1, Math.max(0, (along - foot) / (head - foot))) * level;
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
        const isOpen = context.info.edges[side].shape.kind === 'open';
        if (others.length || !isStreet || !isOpen || level > hillEstateConfig.climb.most) {
            buildTerraces(context);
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

/** The gardens on the four corners of a crossing, each walled along both its streets, with its gate on the longer one. */
const wallCorners = (context: ChunkContext, main: AxisFrame, other: AxisFrame): void => {
    const { size } = context;
    const inner = pavementEdges[0] - wallInset;
    for (const isFarAlong of [false, true])
        for (const isFarAcross of [false, true]) {
            const kind = drawKind(context);
            const arm = (isFar: boolean): Vec2 => (isFar ? [size - inner, size] : [0, inner]);
            const at = (isFar: boolean) => (isFar ? size - inner : inner);
            // The way into the corner's garden, from the pavement of the longer street.
            const gate = isFarAlong ? size - 1.75 : 0.4;
            wallAlong(
                context,
                main,
                { across: at(isFarAcross), along: arm(isFarAlong), towards: isFarAcross ? -1 : 1 },
                { kind, gates: [{ span: [gate, gate + 1.35], isOpen: true }] },
            );
            wallAlong(
                context,
                other,
                { across: at(isFarAlong), along: arm(isFarAcross), towards: isFarAlong ? -1 : 1 },
                { kind, gates: [] },
            );
        }
};

/** The pavement round the four corners of a crossing. */
const paveCorners = (context: ChunkContext, main: AxisFrame): void => {
    const { size } = context;
    for (const along of [
        [0, road[0]],
        [road[1], size],
    ] as Vec2[])
        for (const across of [
            [pavementEdges[0], road[0]],
            [road[1], pavementEdges[1]],
        ] as Vec2[]) {
            pave(context, main, along, across);
            const beyond: Vec2 = across[0] < size / 2 ? [0, pavementEdges[0]] : [pavementEdges[1], size];
            const corner: Vec2 = along[0] < size / 2 ? [pavementEdges[0], road[0]] : [road[1], pavementEdges[1]];
            pave(context, main, corner, beyond);
        }
};

/**
 * Where two streets of the estate cross: four garden corners, a stop sign with nothing on it but a bar, a round mirror to see
 * round the corner by, a crossing painted for nobody, and sometimes a barrier across a street that is up.
 */
const villaCrossing: Archetype = {
    zone: 'backyards',
    label: 'Estate crossing',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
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
        if (random.chance(0.4))
            addPedestrianBarrier(context, {
                position: main.point(size / 2 + 1.3, 1.1),
                turns: main.facingAcross(1),
                elevation: 0,
            });
        paveCorners(context, main);
        layRoad(context, main, [0, size]);
        layRoad(context, main, road, [0, road[0]]);
        layRoad(context, main, road, [road[1], size]);
        paintArm(context, main, 0);
        paintArm(context, main, 1);
        paintArm(context, other, random.chance(0.5) ? 0 : 1);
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
const layPath = (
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
    { base: 'estateStone', walls: 'brickRed', pitch: 0.42, balcony: true },
    { base: 'schoolPlasterWhite', walls: 'schoolPlasterWhite', pitch: 0.5, balcony: false },
    { base: 'estateStone', walls: 'creamPaint', pitch: 0.42, balcony: true },
    { base: 'brickRed', walls: 'fieldRender', pitch: 0.4, balcony: true },
    { base: 'renderRose', walls: 'renderRose', pitch: 0.45, balcony: false },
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
                    { kind: 'scallop', gates: [{ span: [start, start + 1.5], isOpen: true }] },
                );
            }
        const at: Vec2 = [size / 2 + 0.6, size / 2 - front * 0.4];
        const house: Vec2 = [6.6, 6];
        claimHouse(context, frame, at, [house[0] + 2.6, house[1] + 2]);
        const turns = frame.facingAcross(front);
        addVilla(context, { position: frame.point(...at), turns }, house, {
            base: 'creamPaint',
            walls: 'creamPaint',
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
    climbingStreet,
} satisfies Record<string, Archetype>;
