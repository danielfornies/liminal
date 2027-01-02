import { onAxis } from '../shared/geometry';
import { floorMod } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import type { Axis, QuarterTurns, Vec2 } from '../types/geometry';
import { type ChunkCoordinates, oppositeSide, type Side, turnsFromWall } from '../types/world';
import { neighborOf } from '../world/chunkKeys';
import { districtCellOf, voronoiCell } from '../world/zoneMap';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { elevationConfig } from './elevation';
import { journeyEditionOf, laysDepartures, laysWideField, walkNear } from './journey';
import { type EdgeOdds, worldConfig } from './worldConfig';

/**
 * How the airport is laid: in rows that run on through room after room. First the concourse, one long hall; then the gates along it,
 * their seats turned to a wall of glass; then the apron beyond the glass, open to the night; then the runway, and the grass past it. Then a
 * concourse again, its back to the field. Since the fifty-eighth edition the field is as `wide` as a real one is: three rooms of apron,
 * where an airliner has room to stand with its nose to the glass, and two of runway.
 */
export const airportConfig = {
    rows: ['concourse', 'gates', 'apron', 'runway', 'verge'],
    wide: ['concourse', 'gates', 'apron', 'apron', 'apron', 'runway', 'runway', 'verge'],
    /** How many rooms along the gates one stand for an airliner takes, and how many out from them. */
    stand: 3,
    /** How far along from the middle of the walk the one airliner may stand, the first place that has room for it. */
    moves: [0, 1, -1, 2, -2, 3, -3],
    /** How far to the left of the plane the skybridge to it begins, at a door in the glass, in metres. */
    bridge: 20.5,
    rooms: {
        concourse: {
            airportWalkway: 3,
            airportBoard: 1.5,
            airportShutters: 2,
            airportCarousel: 1.3,
            airportCheckIn: 1.9,
            airportSecurity: 1.4,
        },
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
    wide: readonly string[];
    stand: number;
    moves: readonly number[];
    bridge: number;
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

/** The halls before the gates, which came with the sixtieth edition. */
const departureRooms: readonly ArchetypeId[] = ['airportCheckIn', 'airportSecurity'];

const isWide = (seed: number): boolean => laysWideField(journeyEditionOf(seed));

/** The halls and the field a chunk belongs to: the whole of its district, or before the field was wide, a part as `elevation.ts` lays them. */
const terminalOf = (seed: number, { x, z }: ChunkCoordinates): ChunkCoordinates =>
    isWide(seed)
        ? districtCellOf(seed, { x, z }).cell
        : voronoiCell(x + 0.5, z + 0.5, elevationConfig.profiles.airport.wing, hash(seed, 'wings', 'airport')).cell;

/**
 * Where a chunk lies in its airport: which way the rows run there, which of them it is in and how many rooms into it, on which side the
 * next one lies, and how many rooms along from the middle of the airport's one airliner it is.
 */
export type AirportPlace = { axis: Axis; row: Row; deep: number; ahead: Side; aside: number };

/**
 * The lie of a wide airport: its rows run across the walk, so whoever walks on comes through the halls and out past the plane, and the
 * middle of its apron lies where the walk goes through the middle of the district, so there is most room for it.
 */
const wideLie = (seed: number, coordinates: ChunkCoordinates) => {
    const { point } = districtCellOf(seed, coordinates);
    const { at, towards } = walkNear(seed, point);
    const axis: Axis = Math.abs(towards[0]) > Math.abs(towards[1]) ? 'z' : 'x';
    const [, on] = onAxis(axis, ...towards);
    const [along, across] = onAxis(axis, Math.floor(at.x), Math.floor(at.z));
    return { axis, faces: on < 0 ? -1 : 1, along, across };
};

/** Where a chunk lies in its airport (see {@link AirportPlace}). */
export const airportPlaceAt = (seed: number, coordinates: ChunkCoordinates): AirportPlace => {
    const aheadOf = (axis: Axis, faces: number): Side =>
        axis === 'x' ? (faces === 1 ? 's' : 'n') : faces === 1 ? 'e' : 'w';
    const { rows, wide } = airportConfig;
    if (isWide(seed)) {
        const { axis, faces, along: middle, across: apron } = wideLie(seed, coordinates);
        const [along, across] = onAxis(axis, coordinates.x, coordinates.z);
        const out = floorMod((across - apron) * faces + wide.indexOf('apron') + 1, wide.length);
        const row = wide[out];
        return { axis, row, deep: out - wide.indexOf(row), ahead: aheadOf(axis, faces), aside: along - middle };
    }
    const cell = terminalOf(seed, coordinates);
    const random = new SeededRandom(hash(seed, 'airport', cell.x, cell.z));
    const axis = random.pick(['x', 'z'] as const);
    const faces = random.pick([1, -1] as const);
    const first = random.integer(0, rows.length - 1);
    const [along, across] = onAxis(axis, coordinates.x, coordinates.z);
    return {
        axis,
        row: rows[floorMod(across * faces + first, rows.length)],
        deep: 0,
        ahead: aheadOf(axis, faces),
        aside: along,
    };
};

/**
 * A stand for an airliner, three rooms by three: the room in its middle, which way it is turned, nose to the glass, and which of its
 * rooms a chunk is, from −1 to 1 towards the plane's right and towards its tail.
 */
export type Stand = { middle: ChunkCoordinates; turns: QuarterTurns; cell: Vec2 };

const steps = [-1, 0, 1] as const;

/** The nine rooms round `middle`, row by row. */
const roomsRound = ({ x, z }: ChunkCoordinates): ChunkCoordinates[] =>
    steps.flatMap((dz) => steps.map((dx) => ({ x: x + dx, z: z + dz })));

/** The room in the middle of the stand that a wide apron is ruled into where a chunk lies, as if the apron went on wherever it does not. */
const ruledMiddle = (seed: number, coordinates: ChunkCoordinates): ChunkCoordinates => {
    const { axis, row, deep, ahead, aside } = airportPlaceAt(seed, coordinates);
    const { stand } = airportConfig;
    const [along, across] = onAxis(axis, coordinates.x, coordinates.z);
    const back = (row === 'apron' ? deep : floorMod(across, stand)) - 1;
    const over = floorMod(aside + 1, stand) - 1;
    const [x, z] = onAxis(axis, along - over, across - back * (ahead === 'e' || ahead === 's' ? 1 : -1));
    return { x, z };
};

/**
 * The stand a room of a wide field is part of. The rooms of an airliner say by their `variant` which of its nine they are, counting from 1
 * (`planeStandsAt`); any other room is part of the stand the apron is ruled into there.
 */
export const standOf = ({
    worldSeed: seed,
    coordinates,
    record,
}: Pick<ChunkInfo, 'worldSeed' | 'coordinates' | 'record'>): Stand | undefined => {
    if (!isWide(seed)) return undefined;

    const isPlane = record.archetype === 'airportPlane' && record.variant > 0;
    const own = roomsRound({ x: 0, z: 0 })[(record.variant - 1) % 9];
    const middle = isPlane ? { x: coordinates.x - own.x, z: coordinates.z - own.z } : ruledMiddle(seed, coordinates);
    const turns = turnsFromWall[oppositeSide[airportPlaceAt(seed, middle).ahead]];
    const turned = (turns * Math.PI) / 2;
    const [dx, dz] = [coordinates.x - middle.x, coordinates.z - middle.z];
    const along = (x: number, z: number): number => Math.round(dx * x + dz * z) + 0;
    // Towards its right and towards its tail, as it lies once it is turned.
    return {
        middle,
        turns,
        cell: [along(Math.cos(turned), -Math.sin(turned)), along(Math.sin(turned), Math.cos(turned))],
    };
};

/** Where along the glass the door to the skybridge is, in metres from the corner of the room it opens into, where a room has it. */
export const bridgeDoorOf = (info: Pick<ChunkInfo, 'worldSeed' | 'coordinates' | 'record'>): number | undefined => {
    const stand = info.record.variant > 0 ? standOf(info) : undefined;
    if (!stand || stand.cell[0] !== -1 || stand.cell[1] !== -1) return undefined;

    const { axis } = airportPlaceAt(info.worldSeed, info.coordinates);
    const turned = (stand.turns * Math.PI) / 2;
    const size = worldConfig.chunkSize;
    const [middle, own, right] =
        axis === 'x'
            ? [stand.middle.x, info.coordinates.x, Math.cos(turned)]
            : [stand.middle.z, info.coordinates.z, -Math.sin(turned)];
    return (middle + 0.5 - own) * size - airportConfig.bridge * Math.round(right);
};

/**
 * Where the one airliner of an airport might stand on the apron a chunk lies on, as the nine rooms of each place, the best first: where the
 * walk goes through the middle of it, and then further and further to either side. Empty where the chunk could be in none of them.
 */
export const planeStandsAt = (seed: number, coordinates: ChunkCoordinates): ChunkCoordinates[][] => {
    if (!isWide(seed)) return [];

    const { axis, row, deep, ahead, aside } = airportPlaceAt(seed, coordinates);
    const { moves } = airportConfig;
    if (row !== 'apron' || Math.abs(aside) > Math.max(...moves) + 1) return [];

    const [along, across] = onAxis(axis, coordinates.x, coordinates.z);
    const middle = across - (deep - 1) * (ahead === 'e' || ahead === 's' ? 1 : -1);
    const own = terminalOf(seed, coordinates);
    const isOwn = (room: ChunkCoordinates): boolean => {
        const { x, z } = terminalOf(seed, room);
        return x === own.x && z === own.z;
    };
    return moves
        .map((move) => {
            const [x, z] = onAxis(axis, along - aside + move, middle);
            return roomsRound({ x, z });
        })
        .filter((rooms) => rooms.every(isOwn));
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
    const { row, deep } = airportPlaceAt(seed, coordinates);
    // The one plane of a wide field is stood there by the layout, and steps only where the door of another would be.
    const isOut = (id: ArchetypeId): boolean =>
        (isWide(seed) && (id === 'airportPlane' || (id === 'airportStair' && deep > 0))) ||
        (departureRooms.includes(id) && !laysDepartures(journeyEditionOf(seed)));
    const rooms = typedEntries(airportConfig.rooms[row] as RoomOdds).filter(
        ([id]) => (odds[id] ?? 0) > 0 && !isOut(id),
    );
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
