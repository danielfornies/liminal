import { onAxis } from '../shared/geometry';
import { hashUnit } from '../shared/random';
import type { Axis, Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { worldConfig } from './worldConfig';

/**
 * The long crossings of the megastructure: one walk, a few metres wide, out over a gulf through room after room, with nothing on either side
 * of it all the way and a low passage to come out of at each end. At the pace anyone walks here the longest takes two minutes. It is
 * seen from elsewhere too, as a line of lamps over the drop (`rendering/structureBeyond.ts`).
 */
export const causewayConfig = {
    /** The world is ruled into squares this many rooms across, each with one crossing at the most. */
    cell: 24,
    /** How many rooms long a crossing is out over the drop, at the least and the most. */
    rooms: [4, 10],
    /** How wide the doorway at each end is, in metres. */
    gateWidth: 2.4,
    /** How far off a crossing is still looked for, in rooms, for its lamps to be seen. */
    seenFrom: 20,
} as const;

/** The walk itself, in metres: how wide it is, how deep it is cast and how high its walls are. */
export const causewayWalk = { width: 2.6, deep: 1.9, wall: 0.95 } as const;

/** How high over the walk its lamps hang, one in the middle of each room, in metres. */
export const causewayLamp = 3;

/** The room of a crossing, and what it is come out of at either end. */
export const causewayRoom = 'causeway' satisfies ArchetypeId;
export const causewayPassage = 'lowPassage' satisfies ArchetypeId;

/** A crossing: the way it runs, and its rooms in order, the first and the last of them the passages at its ends. */
export type Causeway = { axis: Axis; rooms: readonly ChunkCoordinates[] };

/** Where a crossing runs in the world, in metres: how far across its way it lies, from where to where it is out over the drop, and its floor. */
export type CausewayLine = { axis: Axis; across: number; along: Vec2; height: number };

export const causewayLineOf = ({ axis, rooms, elevation }: Causeway & { elevation: number }): CausewayLine => {
    const size = worldConfig.chunkSize;
    const places = rooms.slice(1, -1).map(({ x, z }) => onAxis(axis, x, z));
    const along = places.map(([at]) => at * size);
    return {
        axis,
        across: (places[0][1] + 0.5) * size,
        along: [Math.min(...along), Math.max(...along) + size],
        height: elevation,
    };
};

/** The square a chunk lies in. */
export const causewayCellOf = ({ x, z }: ChunkCoordinates): ChunkCoordinates => ({
    x: Math.floor(x / causewayConfig.cell),
    z: Math.floor(z / causewayConfig.cell),
});

/**
 * The crossing of a square, through rooms that all `mayStand`, or undefined where there is no room for one: the longest run of them either way,
 * and of those of a length the one that lies furthest in, by `depthOf`, so it goes the way the place itself does. Where the place lies
 * right across a walk, a crossing `mayRun` only the way the walk goes, or it would shut it off from side to side.
 */
export const causewayIn = (
    seed: number,
    cell: ChunkCoordinates,
    mayStand: (chunk: ChunkCoordinates) => boolean,
    depthOf: (chunk: ChunkCoordinates) => number,
    mayRun: (axis: Axis, from: ChunkCoordinates) => boolean = () => true,
): Causeway | undefined => {
    const { cell: size, rooms: bounds } = causewayConfig;
    const [least, most] = [bounds[0] + 2, bounds[1] + 2];
    const numbers = Array.from({ length: size }, (_, index) => index);
    const stands = numbers.map((x) => numbers.map((z) => mayStand({ x: cell.x * size + x, z: cell.z * size + z })));
    let best: { causeway: Causeway; score: number } | undefined;
    const weigh = (axis: Axis, from: number, across: number): void => {
        const rooms = numbers.slice(from, from + most).map((along): ChunkCoordinates => {
            const [x, z] = onAxis(axis, along, across);
            return { x: cell.x * size + x, z: cell.z * size + z };
        });
        const isOpen = ({ x, z }: ChunkCoordinates) => stands[x - cell.x * size][z - cell.z * size];
        const shut = rooms.findIndex((room) => !isOpen(room));
        const run = shut < 0 ? rooms : rooms.slice(0, shut);
        if (run.length < least || run.length + 0.6 < (best?.score ?? 0) || !mayRun(axis, run[0])) return;

        const depth = run.reduce((sum, room) => sum + Math.min(depthOf(room), 3), 0) / (3 * run.length);
        const score = run.length + depth / 2 + hashUnit(seed, 'causeway', axis, run[0].x, run[0].z) / 10;
        if (score > (best?.score ?? 0)) best = { causeway: { axis, rooms: run }, score };
    };
    for (const axis of ['x', 'z'] as const)
        for (const across of numbers) for (let from = 0; from + least <= size; from++) weigh(axis, from, across);
    return best?.causeway;
};
