import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addPlatform } from '../../construction/elements/platforms';
import { addStairHut, stairHutSize } from '../../construction/props/escapeStairProps';
import { addEstateLamp, addWireCabinet } from '../../construction/props/estateStreetProps';
import { addLiftHut, liftHutSize } from '../../construction/props/liftProps';
import { addTrack } from '../../construction/props/metroProps';
import {
    addBallastStone,
    addCrossingCross,
    addEngineSign,
    addGiantReeds,
    addHoopRail,
    addRailwayMast,
    addTunnelMouth,
    addWireFence,
} from '../../construction/props/railwayProps';
import { clamp } from '../../shared/math';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { estateRailwayConfig, holdsMast, messengerHeight, overgrownSide, railwayMiddle } from '../estateRailway';
import { estateAxis, isRailRoom, streetSections } from '../hillEstate';
import type { Archetype } from './archetype';
import { fenceInset, growWeeds } from './estateVerge';
import { drawKind, kerb, layGutter, layRoad, pavementEdges, road, wallAlong } from './hillEstate';
import { type AxisFrame, axisFrame, footprintOf } from './recipes';

/**
 * The railway through the estate on the hill (`design/estateRailway.ts`): one track between two streets where a row of houses would
 * be, reeds down one side of it and dry grass down the other, a wire overhead with nothing to feed, and at the far ends of it a hole
 * in the bank. Where a side street comes to it, whoever is walking goes over, and may as well go along it.
 */

const { bed, masts } = estateRailwayConfig;

/** How far a tunnel's bank reaches into a room; how deep it is, and how much is left behind and beside it, where somebody has to get by. */
const bank = { deep: 3.4, short: 2, passage: 1.7 } as const;

/**
 * What the track does at one end of a room: runs on into the next, goes into the bank, does so short of a way out that lies there,
 * or goes under the ground into a line of the metro, where anyone may follow it (`design/homeRailway.ts`).
 */
type TrackEnd = 'runs' | 'mouth' | 'mouthShort' | 'goesUnder';

const trackEndAt = ({ info }: ChunkContext, side: Side): TrackEnd => {
    const { shape, neighbor, rise } = info.edges[side];
    if (shape.kind === 'wall') return 'mouth';
    if (shape.kind === 'wide' && neighbor.zone === 'metro') return 'goesUnder';
    return shape.kind === 'open' && isRailRoom(neighbor.archetype) && Math.abs(rise) < 0.05 ? 'runs' : 'mouthShort';
};

/** The track as it lies in a room: its frame, its middle, and from where to where it is laid. */
type Track = { frame: AxisFrame; middleAt: (along: number) => number; laid: Vec2 };

/** The bed of broken stone under the track, its shoulders sloping to the ground, and the track on it. */
const layTrackBed = (context: ChunkContext, { frame, middleAt, laid: [from, to] }: Track): void => {
    const { mesh } = context;
    const pieces = Math.max(1, Math.round((to - from) / 2));
    const stops = Array.from({ length: pieces + 1 }, (_, piece) => from + ((to - from) * piece) / pieces);
    const at = (along: number, aside: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, middleAt(along) + aside);
        return [x, y, z];
    };
    const steep = Math.hypot(bed.high, bed.foot - bed.top);
    for (let piece = 0; piece < pieces; piece++) {
        const [a, b] = [stops[piece], stops[piece + 1]];
        for (const [near, far, low, high] of [
            [-bed.foot, -bed.top, 0, bed.high],
            [-bed.top, bed.top, bed.high, bed.high],
            [bed.top, bed.foot, bed.high, 0],
        ]) {
            const corners: [Vec3, Vec3, Vec3, Vec3] = [
                at(a, near, low),
                at(b, near, low),
                at(b, far, high),
                at(a, far, high),
            ];
            const outward = low === high ? 0 : ((low < high ? -1 : 1) * bed.high) / steep;
            const [nx, nz] = frame.point(0, outward);
            mesh.quad('ballast', corners, [nx, low === high ? 1 : (bed.foot - bed.top) / steep, nz]);
            context.addFloorPolygon(corners);
        }
        const lies = [middleAt(a), middleAt(b)];
        const rect = frame.rect([a, b], [Math.min(...lies) - bed.foot, Math.max(...lies) + bed.foot]);
        context.placement.reserve(rect);
        context.keptClear.push(rect);
    }
    // Loose stones on its shoulders and spilt past the foot of them, so that it ends in no line.
    const { random } = context;
    for (let stone = 0; stone < 260; stone++) {
        const [along, out] = [random.range(from, to), random.range(0.95, bed.foot + 0.3)];
        const height = bed.high * clamp((bed.foot - out) / (bed.foot - bed.top), 0, 1);
        const wide = random.range(0.035, 0.085);
        addBallastStone(context, at(along, random.pick([-1, 1]) * out, height + wide * 0.15), wide);
    }
    addTrack(
        context,
        stops.map((along) => frame.point(along, middleAt(along))),
        { raised: bed.high, isWired: true, sleeper: 'minePlank' },
    );
};

/** The wires over the track from `from` to `to`: the one that carries, the one it carries, and the ties between, two by two. */
const hangWires = (context: ChunkContext, { frame, middleAt }: Track, [from, to]: Vec2, side: 1 | -1): void => {
    const { info, mesh } = context;
    const { worldSeed, coordinates } = info;
    const over = (along: number, aside: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, middleAt(along) + aside);
        return [x, y, z];
    };
    const carried = (along: number) => messengerHeight(worldSeed, coordinates, along);
    const pieces = Math.max(2, Math.round((to - from) / 2));
    const fed = side * (masts.aside + 0.4);
    for (let piece = 0; piece < pieces; piece++) {
        const [a, b] = [piece, piece + 1].map((each) => from + ((to - from) * each) / pieces);
        mesh.tube('metalDark', over(a, 0, carried(a)), over(b, 0, carried(b)), 0.013, 4);
        mesh.tube('metalDark', over(a, 0, masts.contact), over(b, 0, masts.contact), 0.013, 4);
        const sunk = (along: number) => masts.feeder - (masts.messenger - carried(along)) * 0.9;
        mesh.tube('metalDark', over(a, fed, sunk(a)), over(b, fed, sunk(b)), 0.011, 4);
    }
    for (const along of [3, 3.7, 12.3, 13])
        if (along > from && along < to)
            mesh.tube('metalDark', over(along, 0, masts.contact), over(along, 0, carried(along)), 0.006, 3);
};

/** Sets the mouth of a tunnel at one end of a room, over the track. Returns how far in from that end its face stands. */
const digMouth = (
    context: ChunkContext,
    { frame, middleAt }: Pick<Track, 'frame' | 'middleAt'>,
    isStart: boolean,
    end: Exclude<TrackEnd, 'runs'>,
): number => {
    const { size } = context;
    const isShort = end === 'mouthShort';
    const [back, beside, thick] = isShort ? [bank.passage, bank.passage, bank.short] : [0, 0.02, bank.deep];
    const deep = back + thick;
    const along = isStart ? deep : size - deep;
    const middle = middleAt(along);
    const turns = frame.facingAlong(isStart ? 1 : -1);
    // Which way across the room the wall's own x runs, as it faces the room.
    const [dx, dz] = frame.point(0, 1);
    const isForward = [dx, -dz, -dx, dz][turns] > 0;
    const [near, far] = [middle - beside, size - beside - middle];
    addTunnelMouth(
        context,
        { position: frame.point(along, middle), turns },
        {
            across: isForward ? [-near, far] : [-far, near],
            deep: thick,
            dark: end === 'goesUnder' ? 'open' : isShort ? thick - 0.05 : thick - 1,
        },
    );
    context.placement.reserve(frame.rect(isStart ? [back, deep] : [size - deep, size - back], [beside, size - beside]));
    context.placement.reserve(
        frame.rect(isStart ? [deep, deep + 1.2] : [size - deep - 1.2, size - deep], [3, size - 3]),
    );
    return deep;
};

/** Everything of the railway that goes from one end of a room to the other. */
const layRailway = (context: ChunkContext): Track => {
    const { info, size } = context;
    const { worldSeed, coordinates } = info;
    const frame = axisFrame(estateAxis(worldSeed));
    const middleAt = (along: number) => railwayMiddle(worldSeed, coordinates, along);
    const ends = [frame.startSide, frame.endSide].map((side) => trackEndAt(context, side));
    const shut = ends.map((end, index) =>
        end === 'runs' ? 0 : digMouth(context, { frame, middleAt }, index === 0, end),
    );
    const isShort = (index: number) => (ends[index] === 'mouthShort' ? bank.passage + 0.05 : 0);
    const track: Track = { frame, middleAt, laid: [isShort(0), size - isShort(1)] };
    layTrackBed(context, track);
    const side = overgrownSide(worldSeed, coordinates);
    hangWires(context, track, [shut[0], size - shut[1]], side);
    const middle = size / 2;
    if (holdsMast(worldSeed, coordinates)) {
        const position = frame.point(middle, middleAt(middle) + side * masts.aside);
        addRailwayMast(
            context,
            { position, turns: frame.facingAcross(side === 1 ? -1 : 1) },
            { reach: masts.aside, ...masts },
        );
        context.placement.reserve(rectAround(position, 0.6));
    }
    return track;
};

/** Reeds the whole length of one side of the line, in clumps too thick to see through, clear of every way out. */
const plantReeds = (context: ChunkContext, { frame, middleAt }: Track, side: 1 | -1): void => {
    const { random, size } = context;
    for (let along = random.range(0.3, 1); along < size; along += random.range(0.8, 1.15)) {
        const foot = middleAt(along) + side * (bed.foot + 0.5);
        const [low, high] = side === 1 ? [foot + 0.6, size - 0.7] : [0.7, foot - 0.6];
        if (high - low < 0.3) continue;

        const spot = frame.point(along, random.range(low, high));
        if (!context.placement.claim(rectAround(spot, 0.45), { borderMargin: 0, ignoreOpenEdges: true })) continue;
        if (context.isClear(rectAround(spot, 0.45))) addGiantReeds(context, spot, random.range(3.4, 5));
    }
};

/** Keeps whoever walks the line off the fence that stands just over the edge, in the street beside it. */
const keepOffFence = (context: ChunkContext, frame: AxisFrame): void => {
    const { info, size } = context;
    for (const [index, side] of frame.acrossSides.entries())
        if (info.edges[side].isFenced) {
            const across = index ? size - 0.28 : 0.28;
            context.addSegmentCollider(frame.point(0, across), frame.point(size, across), 0.08);
        }
};

/** What grows down both sides of the line. */
const overgrow = (context: ChunkContext, track: Track): void => {
    const { info, size } = context;
    const { frame, middleAt } = track;
    const side = overgrownSide(info.worldSeed, info.coordinates);
    plantReeds(context, track, side);
    const middle = middleAt(size / 2);
    growWeeds(context, frame, [0, size], [0.2, middle - bed.foot], 2.7);
    growWeeds(context, frame, [0, size], [middle + bed.foot, size - 0.2], 2.7);
    keepOffFence(context, frame);
};

/** A stretch of the line between two crossings, where nobody has any business, and nothing has come by. */
const estateRailway: Archetype = {
    zone: 'backyards',
    label: 'Railway line',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { info, random, size } = context;
        const track = layRailway(context);
        const { frame, middleAt } = track;
        const side = overgrownSide(info.worldSeed, info.coordinates);
        if (random.chance(0.3)) {
            const along = random.range(4.4, size - 4.4);
            const spot = frame.point(along, middleAt(along) - side * (bed.foot + 0.6));
            if (context.placement.claim(rectAround(spot, 0.4), { ignoreOpenEdges: true }))
                addWireCabinet(context, { position: spot, turns: frame.facingAcross(side) });
        }
        overgrow(context, track);
        context.addSight(frame.point(size / 2, middleAt(size / 2)), 3, 'tender');
    },
};

/** The line beside a crossing with room by it for a hut of `size`, clear of a mast, and of a tunnel at either end. */
const byTheLine = (
    context: ChunkContext,
    size: Vec2,
    { isAlong, addHut }: { isAlong: boolean; addHut: (context: ChunkContext, placement: PropPlacement) => void },
): void => {
    const { info, placement } = context;
    const track = layRailway(context);
    const { frame } = track;
    const side = overgrownSide(info.worldSeed, info.coordinates);
    const across = side === 1 ? 2.1 : context.size - 2.1;
    const turns = isAlong ? frame.facingAlong(side) : frame.facingAcross(side);
    const placed = { position: frame.point(context.size / 2, across), turns };
    const hut = footprintOf(placed, size);
    placement.reserve(expandRect(hut, 0.4));
    context.keptClear.push(expandRect(hut, 0.4));
    addHut(context, placed);
    overgrow(context, track);
};

// Both are laid by name, where a way up out of the metro comes out (`WorldLayout.settleLifts`).
const besideTheLine = { zone: 'backyards', weight: 0, takesStairs: false, holdsOddities: false } as const;

/** The line beside a crossing with a hut of brick by it, a green lamp over its door: the head of a lift, and what it goes down to. */
const railwayLiftHead: Archetype = {
    ...besideTheLine,
    label: 'Lift head by the railway',
    isRetired: true,
    build: (context) => byTheLine(context, liftHutSize, { isAlong: false, addHut: addLiftHut }),
};

/** The same hut, longer, its door looking along the line: the head of the emergency stair. */
const railwayStairHead: Archetype = {
    ...besideTheLine,
    label: 'Stair head by the railway',
    build: (context) => byTheLine(context, stairHutSize, { isAlong: true, addHut: addStairHut }),
};

/** How a crossing on foot lies along its road: where the road stops, how far its pavement goes on, and where the way over is level. */
const crossing = {
    road: 2.7,
    pavement: 4.1,
    rail: 4.5,
    deck: [6.35, 9.65] as Vec2,
    path: [10.15, 11.95] as Vec2,
} as const;

/** One end of the road at a crossing, from the edge of the room in: tarmac to a kerb, garden walls, and a rail across its end. */
const layRoadEnd = (context: ChunkContext, street: AxisFrame, isFar: boolean): void => {
    const railEnds = street.acrossSides.map((side) => trackEndAt(context, side));
    const { size, random } = context;
    const from = (along: Vec2): Vec2 => (isFar ? [size - along[1], size - along[0]] : along);
    const at = (along: number) => (isFar ? size - along : along);
    layRoad(context, street, from([0, crossing.road]));
    for (const [across, inward] of [
        [road[0], 1],
        [road[1], -1],
    ] as const)
        layGutter(context, street, from([0, crossing.road]), across, inward);
    const pave = (along: Vec2, across: Vec2) => {
        const rect = street.rect(from(along), across);
        context.keptClear.push(rect);
        addPlatform(context, rect, { height: kerb, material: 'estatePaving', sideMaterial: 'curb', railing: false });
    };
    pave([0, crossing.road], [pavementEdges[0], road[0]]);
    pave([0, crossing.road], [road[1], pavementEdges[1]]);
    pave([crossing.road, crossing.pavement], pavementEdges);
    for (const [index, across] of streetSections.street.walls.entries()) {
        // Whoever comes in beside a tunnel has to get to the road.
        if (railEnds[index] === 'mouthShort') continue;

        const towards = index ? -1 : 1;
        wallAlong(
            context,
            street,
            { across, along: from([0, crossing.pavement]), towards },
            { kind: drawKind(context), gates: [], isEntered: false, isParted: false },
        );
        const strip: Vec2 = index ? [across, size] : [0, across];
        addWireFence(context, street.point(at(fenceInset), strip[0]), street.point(at(fenceInset), strip[1]));
    }
    addHoopRail(
        context,
        street.point(at(crossing.rail), pavementEdges[0] - 0.05),
        street.point(at(crossing.rail), crossing.path[0] - 0.15),
    );
    const facing = street.facingAlong(isFar ? 1 : -1);
    addCrossingCross(context, { position: street.point(at(crossing.rail + 0.25), 9.3), turns: facing });
    addEngineSign(context, {
        position: street.point(at(crossing.pavement - 0.25), pavementEdges[1] - 0.06),
        turns: facing,
        elevation: kerb,
    });
    if (isFar === random.chance(0.5))
        addEstateLamp(
            context,
            { position: street.point(at(1.2), pavementEdges[0] + 0.3), turns: street.facingAcross(1), elevation: kerb },
            { height: 5.6, extras: [] },
        );
};

/** The way over the rails: a path up onto the stones from the pavement at either end, and tarmac laid level with the rails between. */
const layCrossingPath = (context: ChunkContext, street: AxisFrame, starts: Vec2): void => {
    const { mesh, size } = context;
    const [near, far] = crossing.deck;
    const top = bed.high + 0.13;
    const at = (along: number, across: number, y: number): Vec3 => {
        const [x, z] = street.point(along, across);
        return [x, y, z];
    };
    const lay = ([from, to]: Vec2, [low, high]: Vec2, material: 'estatePaving' | 'estateAsphalt') => {
        const corners: [Vec3, Vec3, Vec3, Vec3] = [
            at(from, crossing.path[0], low),
            at(to, crossing.path[0], high),
            at(to, crossing.path[1], high),
            at(from, crossing.path[1], low),
        ];
        const steep = Math.hypot(to - from, high - low);
        const [nx, nz] = street.point(-(high - low) / steep, 0);
        mesh.quad(material, corners, [nx, (to - from) / steep, nz]);
        context.addFloorPolygon(corners);
        // Its edges, down into the stones.
        for (const [across, facing] of [
            [crossing.path[0], -1],
            [crossing.path[1], 1],
        ]) {
            const [sx, sz] = street.point(0, facing);
            mesh.quad(
                'curb',
                [at(from, across, 0), at(to, across, 0), at(to, across, high), at(from, across, low)],
                [sx, 0, sz],
            );
        }
    };
    const [first, last] = [starts[0] || 0.4, starts[1] === size ? size - 0.4 : starts[1]];
    lay([first, near], [starts[0] ? kerb : 0.01, top], 'estatePaving');
    lay([near, far], [top, top], 'estateAsphalt');
    lay([far, last], [top, starts[1] === size ? 0.01 : kerb], 'estatePaving');
    const way = street.rect([first, last], crossing.path);
    context.placement.reserve(way);
    context.keptClear.push(way);
    for (const rail of [-0.72, 0.72])
        mesh.level(
            'railBright',
            street.rect([size / 2 + rail - 0.035, size / 2 + rail + 0.035], crossing.path),
            top + 0.004,
        );
};

/** A side street that stops at the railway and goes on past it: signs with an engine on them, a bent rail, and a way over on foot. */
const levelCrossing: Archetype = {
    zone: 'backyards',
    label: 'Level crossing',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { info, size } = context;
        const track = layRailway(context);
        const { frame } = track;
        const street = axisFrame(frame.axis === 'x' ? 'z' : 'x');
        // A road comes to it only where the way in lies in line with one.
        const [near, far] = [street.startSide, street.endSide].map((side) => {
            const span = openSpanOf(info.edges[side].shape);
            return !!span && span[0] <= road[0] + 0.7 && span[1] >= road[1] - 0.7;
        });
        if (near) layRoadEnd(context, street, false);
        if (far) layRoadEnd(context, street, true);
        layCrossingPath(context, street, [near ? crossing.pavement : 0, far ? size - crossing.pavement : size]);
        const [low, high] = [near ? crossing.rail : 0, far ? size - crossing.rail : size];
        const { foot } = bed;
        growWeeds(context, street, [low, size / 2 - foot], [0, size], 2.4);
        growWeeds(context, street, [size / 2 + foot, high], [0, size], 2.4);
        context.addSight([size / 2, size / 2], 4, 'tender');
    },
};

export const estateRailwayArchetypes = {
    estateRailway,
    railwayLiftHead,
    railwayStairHead,
    levelCrossing,
} satisfies Record<string, Archetype>;
