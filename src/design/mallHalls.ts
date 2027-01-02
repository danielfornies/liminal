import { onAxis } from '../shared/geometry';
import { floorMod } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hashUnit } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates, Side } from '../types/world';
import { neighborOf } from '../world/chunkKeys';
import { districtCellOf } from '../world/zoneMap';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { walkNear } from './journey';
import type { EdgeOdds } from './worldConfig';

/**
 * How a shopping mall is laid: in rows that run on along the walk. The concourse is one long floor open to the glass in the roof, with two
 * storeys of shopfronts either side of it. Behind the fronts of each side lie the shops, and behind those the corridors the stock came by,
 * which back onto the shops of the next concourse. Every so far along, the concourse opens into a court, and a department store stands on either
 * side of it.
 */
export const mallConfig = {
    /** The rows across it, from the concourse out. */
    rows: ['concourse', 'shops', 'back', 'shops'],
    /** From the middle of one court to the next, in rooms. */
    every: 6,
    rooms: {
        concourse: { mallWalk: 5, mallStalls: 1.7, mallRides: 1.1, mallFountain: 0.5 },
        court: { mallEscalators: 3, mallFountain: 1.6, mallFoodCourt: 2 },
        shops: { mallShop: 1 },
        store: { mallDepartment: 1 },
        back: { mallBackway: 1 },
    },
    /** The ways between two rooms: on along the concourse, in under a shopfront, from a shop to the next, and to what is behind them. */
    ways: {
        along: { open: 1 },
        front: { wide: 0.5, wall: 0.5 },
        store: { wide: 1 },
        beside: { door: 0.16, wall: 0.84 },
        stock: { door: 0.46, wall: 0.54 },
        behind: { wide: 0.5, door: 0.5 },
    },
    /** How wide the way into a shop is, in metres, and the middles of the three fronts on a side of a room, one of which it is in. */
    entrance: { width: 4, fronts: [2.75, 8, 13.25] },
} as const satisfies {
    rows: readonly string[];
    every: number;
    rooms: Record<string, RoomOdds>;
    ways: Record<string, EdgeOdds>;
    entrance: { width: number; fronts: readonly number[] };
};

type Row = (typeof mallConfig.rows)[number];

/** Where a room lies in its mall: which way the concourse runs, which row it is in, and whether it is as far along as the middle of a court. */
export type MallPlace = { axis: Axis; row: Row; isCourt: boolean };

/** Where a chunk lies in its mall. The concourse goes along the walk, where the walk comes through the middle of the district. */
export const mallPlaceAt = (seed: number, coordinates: ChunkCoordinates): MallPlace => {
    const { point } = districtCellOf(seed, coordinates);
    const { at, towards } = walkNear(seed, point);
    const axis: Axis = Math.abs(towards[0]) > Math.abs(towards[1]) ? 'x' : 'z';
    const [middle, line] = onAxis(axis, Math.floor(at.x), Math.floor(at.z));
    const [along, across] = onAxis(axis, coordinates.x, coordinates.z);
    const { rows, every } = mallConfig;
    return {
        axis,
        row: rows[floorMod(across - line, rows.length)],
        isCourt: floorMod(along - middle, every) === 0,
    };
};

/** What a mall is done out in from end to end: 0 in cream and terracotta, 1 in quarry tile and oak, 2 in rose and sea green. */
export const mallFinishAt = (seed: number, coordinates: ChunkCoordinates): number => {
    const { cell } = districtCellOf(seed, coordinates);
    return Math.floor(hashUnit(seed, 'mall finish', cell.x, cell.z) * 3);
};

/** How two rooms of one mall meet; undefined for rooms of two. */
export const mallWay = (
    seed: number,
    [a, b]: readonly [ChunkCoordinates, ChunkCoordinates],
): keyof typeof mallConfig.ways | undefined => {
    const [one, other] = [districtCellOf(seed, a).cell, districtCellOf(seed, b).cell];
    if (one.x !== other.x || one.z !== other.z) return undefined;

    const [here, there] = [mallPlaceAt(seed, a), mallPlaceAt(seed, b)];
    const rows: readonly Row[] = [here.row, there.row];
    if (here.row === there.row) return here.row === 'concourse' ? 'along' : here.row === 'back' ? 'behind' : 'beside';
    if (rows.includes('back')) return 'stock';
    return here.isCourt ? 'store' : 'front';
};

/** Where the middle of the way into a shop stands along the front it is in, by the edge it goes through. */
export const entranceAt = (seed: number, key: string): number => {
    const { fronts } = mallConfig.entrance;
    return fronts[Math.floor(hashUnit(seed, 'mall entrance', key) * fronts.length)];
};

/** The rooms of a chunk's row, out of those that may stand there by `odds`; undefined where none may. */
export const mallOdds = (seed: number, coordinates: ChunkCoordinates, odds: RoomOdds): RoomOdds | undefined => {
    const { row, isCourt } = mallPlaceAt(seed, coordinates);
    const part = row === 'concourse' && isCourt ? 'court' : row === 'shops' && isCourt ? 'store' : row;
    const rooms = typedEntries(mallConfig.rooms[part] as RoomOdds).filter(([id]) => (odds[id] ?? 0) > 0);
    return rooms.length ? Object.fromEntries(rooms) : undefined;
};

/** Whether a room is one of the concourse, built with its galleries and its glass. */
export const isConcourse = (archetype: ArchetypeId): boolean =>
    archetype in mallConfig.rooms.concourse || archetype in mallConfig.rooms.court;

/** Whether the concourse, its glass and its galleries run on past a side of a room of it. */
export const concourseRunsOn = (info: ChunkInfo, side: Side): boolean => {
    const { neighbor, rise, shape } = info.edges[side];
    if (shape.kind !== 'open' || neighbor.zone !== 'mall' || rise !== 0) return false;

    return (
        isConcourse(neighbor.archetype) &&
        mallWay(info.worldSeed, [info.coordinates, neighborOf(info.coordinates, side)]) === 'along'
    );
};
