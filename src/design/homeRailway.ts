import { floorMod } from '../shared/math';
import type { Axis } from '../types/geometry';
import { type ChunkCoordinates, oppositeSide, type Side } from '../types/world';
import { chunkKey, neighborOf } from '../world/chunkKeys';
import { hasHomeHill, homeHillConfig, outOnHill } from './homeHill';
import {
    hasHomeStreets,
    homeStreetsAt,
    type JourneyPlan,
    journeyEditionOf,
    journeyPlan,
    laysLongRailway,
} from './journey';
import { streetPlan } from './streetPlan';
import { bedroomConfig } from './worldConfig';

/**
 * The one railway of the streets of home: a single track from one end of them to the other, in place of a row of houses, that
 * goes on where they end. There it runs into the ground by a mouth anyone may walk into, and is a line of the metro, with a
 * station on it, and doors out of that into whatever the walk comes to next. Lengths are in chunks.
 */
export const homeRailwayConfig = {
    /** How many rows from the front door of home it keeps, so that nobody wakes up beside it. */
    fromHome: 3,
    /**
     * How far it goes on under the ground, at the most and the least, the most of that it may lie `under` the streets,
     * and the least it lies `beyond` them, where its ways out are.
     */
    tunnel: { most: 7, least: 4, under: 5, beyond: 1 },
    /** How far into the tunnel its station begins, and how far it runs straight before that. */
    station: 2,
} as const;

/** Half how wide the mouth is that the line goes into the ground by, in metres. */
export const tunnelMouthHalf = 2.15;

/** A room of the line under the ground: how far in it lies, and whether it is on the line or behind the doors beside it. */
export type TunnelRoom = { index: number; isBehind: boolean };

type HomeRailway = {
    /** The row of the grid of streets it runs along, if there is one for it. */
    row?: number;
    /** The rooms it goes on into under the ground, by chunk, and the side of each that leads further in; none where nothing lies there. */
    tunnel?: { rooms: ReadonlyMap<string, TunnelRoom>; onward: Side; first: ChunkCoordinates; last: ChunkCoordinates };
};

/** The axis the streets of home run along: straight out from the front door (`estateAxis` in `hillEstate.ts`). */
const homeAxis: Axis = ['n', 's'].includes(bedroomConfig.door.side) ? 'z' : 'x';

/** The sides of a room the streets of home run along by, and those beside them. */
const [alongHome, besideHome]: readonly (readonly [Side, Side])[] =
    homeAxis === 'x'
        ? [
              ['w', 'e'],
              ['n', 's'],
          ]
        : [
              ['n', 's'],
              ['w', 'e'],
          ];

/** Where a chunk of the streets of home lies on their grid, on the way out (`onStreetGrid` in `hillEstate.ts`). */
const onHomeGrid = ({ x, z }: ChunkCoordinates): { along: number; across: number } => {
    const { shift } = streetPlan;
    const [along, across] = homeAxis === 'x' ? [x, z] : [z, x];
    return { along: along - shift.along, across: across - shift.across };
};

const railways = new WeakMap<JourneyPlan['places'], HomeRailway>();

const isOnBand = ({ places }: JourneyPlan, chunk: ChunkCoordinates): boolean => {
    const place = places.get(chunkKey(chunk));
    return !!place && place.deadEnd === undefined;
};

/** The rooms of the band on from `from` by `side`, one after the other, none of them on the streets of home but the first `under`. */
const runOn = (
    seed: number,
    plan: JourneyPlan,
    { from, side, under }: { from: ChunkCoordinates; side: Side; under: number },
): ChunkCoordinates[] => {
    const run: ChunkCoordinates[] = [];
    for (
        let next = from;
        run.length < homeRailwayConfig.tunnel.most &&
        isOnBand(plan, next) &&
        (run.length < under || !homeStreetsAt(seed, next));
        next = neighborOf(next, side)
    )
        run.push(next);
    return run;
};

type Line = readonly { along: number; chunk: ChunkCoordinates }[];

/** The stretches of a line with no gap in them, for where the band of the walk draws in and out again beside it. */
const stretchesOf = (line: Line): Line[] => {
    const starts = line.flatMap(({ along }, index) => (along === line[index - 1]?.along + 1 ? [] : [index]));
    return starts.map((start, index) => line.slice(start, starts[index + 1]));
};

/**
 * How many places along a line a side street could cross it at: where the street on either side of it goes on from there to the next
 * of them, so that both join up with the rest (`streetNetwork.ts`).
 */
const crossingsOn = (seed: number, plan: JourneyPlan, line: Line): number => {
    const every = streetPlan.blocks.along;
    const isStreet = (chunk: ChunkCoordinates) => isOnBand(plan, chunk) && homeStreetsAt(seed, chunk) === 'leaving';
    const goesOn = (from: ChunkCoordinates, side: Side): boolean => {
        let at = from;
        for (let step = 0; step <= every; step++, at = neighborOf(at, side)) if (!isStreet(at)) return false;
        return true;
    };
    const meets = new Set(line.filter(({ along }) => floorMod(along, every) === 0).map(({ along }) => along));
    return line.filter(
        ({ along, chunk }) =>
            meets.has(along) &&
            besideHome.every((side) =>
                alongHome.some(
                    (way, index) => meets.has(along + (index ? every : -every)) && goesOn(neighborOf(chunk, side), way),
                ),
            ),
    ).length;
};

/**
 * The tunnel a line could go on into, from whichever end of it there is more ground past. Where there is too little past either, it
 * goes under the ground a little before the streets end.
 */
const tunnelFrom = (seed: number, plan: JourneyPlan, line: Line): HomeRailway['tunnel'] => {
    const { least, beyond, under: deepest } = homeRailwayConfig.tunnel;
    for (let under = 0; under <= deepest; under++) {
        const left = [line.slice(under), line.slice(0, line.length - under)];
        const [{ run, side }] = [
            {
                from: line[under - 1]?.chunk ?? neighborOf(line[0].chunk, alongHome[0]),
                side: alongHome[0],
                left: left[0],
            },
            {
                from: line[line.length - under]?.chunk ?? neighborOf(line[line.length - 1].chunk, alongHome[1]),
                side: alongHome[1],
                left: left[1],
            },
        ]
            .filter((end) => crossingsOn(seed, plan, end.left) > 0)
            .map(({ from, side }) => ({ run: runOn(seed, plan, { from, side, under }), side }))
            .sort((a, b) => b.run.length - a.run.length)
            .concat({ run: [], side: alongHome[0] });
        if (run.length < least || run.filter((chunk) => !homeStreetsAt(seed, chunk)).length < beyond) continue;

        const rooms = new Map(run.map((chunk, index) => [chunkKey(chunk), { index, isBehind: false }]));
        const [behind] = besideHome
            .map((aside) =>
                run.flatMap((chunk, index) => {
                    const room = neighborOf(chunk, aside);
                    // The street beside it has to come out past the end of the estate first.
                    const isClear = !homeStreetsAt(seed, neighborOf(room, oppositeSide[side]));
                    return isClear && isOnBand(plan, room) && !homeStreetsAt(seed, room) ? [{ room, index }] : [];
                }),
            )
            .sort((a, b) => b.length - a.length);
        for (const { room, index } of behind) rooms.set(chunkKey(room), { index, isBehind: true });
        return { rooms, onward: side, first: run[0], last: run[run.length - 1] };
    }
    return undefined;
};

/** The railway of the streets of home of a world, or undefined in one that has no such line. */
export const homeRailway = (seed: number): HomeRailway | undefined => {
    if (!hasHomeStreets(seed) || !laysLongRailway(journeyEditionOf(seed))) return undefined;

    const plan = journeyPlan(seed);
    const known = railways.get(plan.places);
    if (known) return known;

    const home = onHomeGrid(bedroomConfig.house).across;
    const every = streetPlan.blocks.across * streetPlan.avenueEvery;
    const lines = new Map<number, Line[number][]>();
    for (const [key, { deadEnd }] of plan.places) {
        const [x, z] = key.split(',').map(Number);
        const chunk = { x, z };
        if (deadEnd !== undefined || homeStreetsAt(seed, chunk) !== 'leaving') continue;

        const { along, across } = onHomeGrid(chunk);
        // Beside neither the avenue nor the home, or, where that stands on a hill, on the flat at the foot of it, past the avenue.
        const isRow = hasHomeHill(seed)
            ? outOnHill(across) === homeHillConfig.foot.railway
            : floorMod(across, every) === streetPlan.railway && Math.abs(across - home) >= homeRailwayConfig.fromHome;
        if (!isRow) continue;

        lines.set(across, [...(lines.get(across) ?? []), { along, chunk }]);
    }
    // Where no side street is sure to cross one, there is still a line to be looked at over the fence.
    const [best] = [...lines]
        .flatMap(([row, rooms]) => {
            const line = rooms.sort((a, b) => a.along - b.along);
            // Older worlds have a gap in theirs here and there, and keep it.
            return (hasHomeHill(seed) ? stretchesOf(line) : [line]).map((stretch) => ({ row, line: stretch }));
        })
        .map(({ row, line }) => {
            const crossings = crossingsOn(seed, plan, line);
            const tunnel = tunnelFrom(seed, plan, line);
            return { row, tunnel, crossings, worth: (tunnel ? 100 : 0) + crossings * 10 + line.length };
        })
        .sort((a, b) => b.worth - a.worth || a.row - b.row);
    const railway: HomeRailway = best ? { row: best.row, ...(best.tunnel ? { tunnel: best.tunnel } : {}) } : {};
    railways.set(plan.places, railway);
    return railway;
};

/** The room of its tunnel a chunk is, if it is one. */
export const railTunnelAt = (seed: number, chunk: ChunkCoordinates): TunnelRoom | undefined =>
    homeRailway(seed)?.tunnel?.rooms.get(chunkKey(chunk));

const isSame = (a: ChunkCoordinates, b: ChunkCoordinates): boolean => a.x === b.x && a.z === b.z;

/** What the line does over the edge between two chunks: goes into the ground at its `mouth`, or comes to the door at the far `end` of its tunnel. */
export const railwayEdge = (
    seed: number,
    [a, b]: readonly [ChunkCoordinates, ChunkCoordinates],
): 'mouth' | 'end' | undefined => {
    const tunnel = homeRailway(seed)?.tunnel;
    if (!tunnel) return undefined;

    for (const [room, beside] of [
        [a, b],
        [b, a],
    ]) {
        if (isSame(room, tunnel.first) && isSame(neighborOf(beside, tunnel.onward), room)) return 'mouth';
        if (isSame(room, tunnel.last) && isSame(neighborOf(room, tunnel.onward), beside)) return 'end';
    }
    return undefined;
};
