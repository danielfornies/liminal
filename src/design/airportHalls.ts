import { onAxis } from '../shared/geometry';
import { floorMod } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates, Side } from '../types/world';
import { neighborOf } from '../world/chunkKeys';
import { voronoiCell } from '../world/zoneMap';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { elevationConfig } from './elevation';
import type { EdgeOdds } from './worldConfig';

/**
 * How the airport is laid: in rows that run on through room after room. First the concourse, one long hall; then the gates along it,
 * their seats turned to a wall of glass; then the apron beyond the glass, open to the night; then the runway, and the grass past it. Then a
 * concourse again, its back to the field.
 */
export const airportConfig = {
    rows: ['concourse', 'gates', 'apron', 'runway', 'verge'],
    rooms: {
        concourse: { airportWalkway: 3, airportBoard: 1.5, airportShutters: 2, airportCarousel: 1.3 },
        gates: { airportGate: 1 },
        apron: { airportApron: 6, airportPlane: 0.9, airportStair: 0.9 },
        runway: { airportRunway: 1 },
        verge: { airportVerge: 1 },
    },
    /** The ways between two rooms: on along a row, from the hall to its gates, through the glass, and out over the field. */
    ways: {
        along: { open: 1 },
        gate: { open: 0.55, wide: 0.45 },
        glass: { wall: 0.72, door: 0.28 },
        field: { open: 1 },
        back: { wall: 1 },
    },
} as const satisfies {
    rows: readonly string[];
    rooms: Record<string, RoomOdds>;
    ways: Record<string, EdgeOdds>;
};

type Row = (typeof airportConfig.rows)[number];

/** The rooms of the field, with nothing over them. */
const fieldRooms: readonly ArchetypeId[] = [
    'airportApron',
    'airportPlane',
    'airportStair',
    'airportRunway',
    'airportVerge',
];
/** The rooms of it that lie right outside the glass. */
const apronRooms: readonly ArchetypeId[] = ['airportApron', 'airportPlane', 'airportStair'];

/** The halls and the field a chunk belongs to, as `elevation.ts` lays them. */
const terminalOf = (seed: number, { x, z }: ChunkCoordinates): ChunkCoordinates =>
    voronoiCell(x + 0.5, z + 0.5, elevationConfig.profiles.airport.wing, hash(seed, 'wings', 'airport')).cell;

/** Which way the rows of an airport run where a chunk lies, which of them it is in, and on which side of it the next one lies. */
export const airportPlaceAt = (seed: number, coordinates: ChunkCoordinates): { axis: Axis; row: Row; ahead: Side } => {
    const cell = terminalOf(seed, coordinates);
    const random = new SeededRandom(hash(seed, 'airport', cell.x, cell.z));
    const axis = random.pick(['x', 'z'] as const);
    const faces = random.pick([1, -1] as const);
    const first = random.integer(0, airportConfig.rows.length - 1);
    const [, across] = onAxis(axis, coordinates.x, coordinates.z);
    const ahead: Side = axis === 'x' ? (faces === 1 ? 's' : 'n') : faces === 1 ? 'e' : 'w';
    return { axis, row: airportConfig.rows[floorMod(across * faces + first, airportConfig.rows.length)], ahead };
};

/** What an airport is done out in from end to end: 0 as they are now, or 1 as they were, one in three. */
export const airportFinishAt = (seed: number, coordinates: ChunkCoordinates): number => {
    const cell = terminalOf(seed, coordinates);
    return hashUnit(seed, 'airport finish', cell.x, cell.z) < 0.34 ? 1 : 0;
};

/** Whether a chunk lies out on the field, where no stair goes up to a neighbour: a wall stands there instead. */
export const isOnField = (seed: number, coordinates: ChunkCoordinates): boolean =>
    !['concourse', 'gates'].includes(airportPlaceAt(seed, coordinates).row);

/** How two rooms of one airport meet; undefined for rooms of two. */
export const airportWay = (
    seed: number,
    [a, b]: readonly [ChunkCoordinates, ChunkCoordinates],
): keyof typeof airportConfig.ways | undefined => {
    const [one, other] = [terminalOf(seed, a), terminalOf(seed, b)];
    if (one.x !== other.x || one.z !== other.z) return undefined;

    const [here, there] = [airportPlaceAt(seed, a), airportPlaceAt(seed, b)];
    if (here.row === there.row) return 'along';

    const rows: readonly Row[] = [here.row, there.row];
    if (rows.includes('concourse')) return rows.includes('gates') ? 'gate' : 'back';
    return rows.includes('gates') ? 'glass' : 'field';
};

/** The rooms of a chunk's row, out of those that may stand there by `odds`; undefined where none may. */
export const airportOdds = (seed: number, coordinates: ChunkCoordinates, odds: RoomOdds): RoomOdds | undefined => {
    const { row } = airportPlaceAt(seed, coordinates);
    const rooms = typedEntries(airportConfig.rooms[row] as RoomOdds).filter(([id]) => (odds[id] ?? 0) > 0);
    return rooms.length ? Object.fromEntries(rooms) : undefined;
};

export const isField = (archetype: ArchetypeId): boolean => fieldRooms.includes(archetype);

/** What stands at a side of a room between the halls and the field: the wall of `glass`, or `nothing` from one room of the field to the next. */
export const airportSide = (info: ChunkInfo, side: Side): 'glass' | 'nothing' | undefined => {
    const { neighbor, rise, shape } = info.edges[side];
    if (neighbor.zone !== 'airport' || rise !== 0) return undefined;

    const own = info.record.archetype;
    const meets = (inside: ArchetypeId, outside: ArchetypeId) =>
        inside === 'airportGate' && apronRooms.includes(outside);
    const way = airportWay(info.worldSeed, [info.coordinates, neighborOf(info.coordinates, side)]);
    if (way === 'glass' && (meets(own, neighbor.archetype) || meets(neighbor.archetype, own))) return 'glass';
    return shape.kind === 'open' && isField(own) && isField(neighbor.archetype) ? 'nothing' : undefined;
};
