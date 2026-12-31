import { floorMod } from '../shared/math';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Axis } from '../types/geometry';
import { type ChunkCoordinates, type EdgeKind, sides, type ZoneId } from '../types/world';
import { neighborOf } from '../world/chunkKeys';
import { voronoiCell } from '../world/zoneMap';
import { journeyEditionOf, laysCirculation } from './journey';
import { wingCellOf } from './moods';
import { type EdgeOdds, worldConfig } from './worldConfig';

/**
 * How each built place is walked through: the plan its ways make from room to room. A palace is doors in line, a
 * furniture store one path that winds past everything, a sewer a trunk with branches, and a school a long corridor with
 * its rooms off either side. Without one, every place would be the same squares with doorways put anywhere.
 */

/** What lies between two rooms side by side in a plan: how likely each kind of edge is, and the opening's width and place. */
export type Way = {
    odds: EdgeOdds;
    /** How wide its opening is, in metres; any width of its kind where left out. */
    width?: number;
    /** Where the middle of its opening lies along the edge, in metres; anywhere where left out. */
    middle?: number;
};

/** Two rooms side by side as a plan sees them. */
type Pair = {
    seed: number;
    zone: ZoneId;
    a: ChunkCoordinates;
    b: ChunkCoordinates;
    /** Whether the step from one to the other goes along the plan's lines, not across them. */
    isAlong: boolean;
    /** Which way the plan's lines run here. */
    axis: Axis;
};

type Plan = (pair: Pair) => Way;

const size = worldConfig.chunkSize;

/** Metres between an opening's middle and the end of its edge that leave room for the widest opening a plan asks for. */
const lineMargin = 4.5;

/** Which line a room stands in, and how far along it, for lines running along `axis`. */
const onLine = ({ x, z }: ChunkCoordinates, axis: Axis): { line: number; at: number } =>
    axis === 'x' ? { line: z, at: x } : { line: x, at: z };

/** The heart of the wing a room lies in, as a room. */
const heartOf = (seed: number, chunk: ChunkCoordinates): ChunkCoordinates => {
    const { point } = wingCellOf(seed, chunk);
    return { x: Math.floor(point.x), z: Math.floor(point.z) };
};

const stepsFrom = (heart: ChunkCoordinates, { x, z }: ChunkCoordinates): number =>
    Math.max(Math.abs(x - heart.x), Math.abs(z - heart.z));

/** Where a line's doorways stand along the walls they go through: the same for the whole line, so one sees down all of them. */
const sightLine = ({ seed, zone, a, axis }: Pair): number => {
    const roll = hashUnit(seed, 'sight line', zone, onLine(a, axis).line, axis);
    return lineMargin + roll * (size - 2 * lineMargin);
};

/**
 * Doors in line: from room to room down one side of the palace, each doorway straight behind the last, and hardly any way
 * from one such row into the next.
 */
const enfilade: Plan = (pair) =>
    pair.isAlong
        ? { odds: { door: 0.8, wide: 0.2 }, width: 2.2, middle: sightLine(pair) }
        : { odds: { wall: 0.62, door: 0.38 } };

/**
 * A spine and its ribs: every third line is one long way, wide and dead straight, and the rooms either side open off it by
 * a door and on nothing else but, seldom, one another.
 */
const spine =
    (every: number, wide: number): Plan =>
    ({ seed, zone, a, b, isAlong, axis }) => {
        const phase = hash(seed, 'spine', zone, axis) % every;
        const isSpine = (chunk: ChunkCoordinates) => floorMod(onLine(chunk, axis).line - phase, every) === 0;
        if (isAlong && isSpine(a)) return { odds: { wide: 1 }, width: wide, middle: size / 2 };
        if (!isAlong && (isSpine(a) || isSpine(b))) return { odds: { door: 1 }, middle: size / 2 };

        return { odds: { wall: 0.72, door: 0.28 } };
    };

/** Every room opens onto one great room at the heart of its wing, and goes on from there by small doors. */
const roundTheHeart: Plan = ({ seed, a, b }) => {
    const heart = heartOf(seed, a);
    const [near, far] = [stepsFrom(heart, a), stepsFrom(heart, b)].sort((one, other) => one - other);
    if (near === 0) return { odds: { open: 0.4, wide: 0.6 }, width: 7, middle: size / 2 };
    if (near !== far) return { odds: { wide: 0.45, door: 0.55 } };

    return { odds: { door: 0.5, wall: 0.5 } };
};

/** The rooms round a heart in the order a stair would climb past them, sunwise from the north. */
const roundInOrder = ['0,-1', '1,-1', '1,0', '1,1', '0,1', '-1,1', '-1,0', '-1,-1'];

/** One way that goes once about the heart of the wing, room after room, and only at the last of them comes into it. */
const pilgrimage: Plan = ({ seed, zone, a, b }) => {
    const heart = heartOf(seed, a);
    const first = hash(seed, 'pilgrimage', zone, heart.x, heart.z) % roundInOrder.length;
    const orderOf = ({ x, z }: ChunkCoordinates): number => {
        const place = roundInOrder.indexOf(`${x - heart.x},${z - heart.z}`);
        return place < 0 ? place : floorMod(place - first, roundInOrder.length);
    };
    const [near, far] = [stepsFrom(heart, a), stepsFrom(heart, b)].sort((one, other) => one - other);
    // The heart touches only every other room of the round, so it opens on whichever of the last two it can.
    if (near === 0) {
        const opens = Math.max(orderOf(a), orderOf(b)) >= roundInOrder.length - 2;
        return { odds: opens ? { wide: 1 } : { wall: 0.92, door: 0.08 }, width: 6, middle: size / 2 };
    }
    if (near === 1 && far === 1)
        return Math.abs(orderOf(a) - orderOf(b)) === 1
            ? { odds: { wide: 0.8, open: 0.2 }, width: 6 }
            : { odds: { wall: 0.8, door: 0.2 } };

    return { odds: { wide: 0.3, door: 0.4, wall: 0.3 } };
};

/** A corridor of rooms round a core, which is entered from one side alone. */
const roundTheCore: Plan = ({ seed, zone, a, b }) => {
    const heart = heartOf(seed, a);
    const [near, far] = [stepsFrom(heart, a), stepsFrom(heart, b)].sort((one, other) => one - other);
    if (near === 0) {
        const [ring] = stepsFrom(heart, a) === 0 ? [b] : [a];
        const side = floorMod(hash(seed, 'core', zone, heart.x, heart.z), 4);
        const lies = ring.x > heart.x ? 0 : ring.z > heart.z ? 1 : ring.x < heart.x ? 2 : 3;
        return { odds: lies === side ? { door: 1 } : { wall: 0.85, door: 0.15 } };
    }
    if (near === far) return { odds: { open: 0.45, wide: 0.55 } };

    return { odds: { door: 0.6, wall: 0.4 } };
};

/**
 * One path that winds past everything, up one row and back down the next, as a furniture store lays it. Now and then a
 * door cuts through to the next row for whoever has had enough.
 */
const meander =
    (length: number, way: Way, shortcut: number): Plan =>
    ({ seed, zone, a, b, isAlong, axis }) => {
        const [one, other] = [onLine(a, axis), onLine(b, axis)];
        const phase = hash(seed, 'meander', zone, axis) % length;
        const turnsAt = (at: number) => floorMod(at - phase, length);
        if (isAlong)
            return Math.abs(turnsAt(one.at) - turnsAt(other.at)) === 1 ? way : { odds: { wall: 0.6, door: 0.4 } };

        // The turn from one row to the next lies at the far end of every other row.
        const isEven = floorMod(Math.min(one.line, other.line), 2) === 0;
        return turnsAt(one.at) === (isEven ? length - 1 : 0) ? way : { odds: { wall: 1 - shortcut, door: shortcut } };
    };

/** A trunk every so many lines, and branches that all run down to it, each its own: water never goes round in circles. */
const trunkAndBranches: Plan = ({ seed, zone, a, b, isAlong, axis }) => {
    const every = 4;
    const phase = hash(seed, 'trunk', zone, axis) % every;
    const from = (chunk: ChunkCoordinates) => {
        const off = floorMod(onLine(chunk, axis).line - phase, every);
        return Math.min(off, every - off);
    };
    if (isAlong && from(a) === 0) return { odds: { open: 0.55, wide: 0.45 }, width: 8, middle: size / 2 };
    if (!isAlong) return { odds: { wide: 0.75, door: 0.25 }, width: 4 };

    return { odds: from(a) === from(b) && from(a) === 2 ? { wall: 0.6, door: 0.4 } : { wall: 0.88, door: 0.12 } };
};

/** Halls as big as four rooms, nothing standing between them, that meet by `ways`. */
const greatHalls =
    (across: number, along: number, ways: Way): Plan =>
    ({ seed, zone, a, b, axis }) => {
        const [one, other] = [onLine(a, axis), onLine(b, axis)];
        const phase = hash(seed, 'great halls', zone, axis);
        // Each rank of halls is shifted against the last, as bricks are laid, so no way runs straight on through them all.
        const hallOf = ({ line, at }: { line: number; at: number }): string => {
            const rank = Math.floor((line + (phase % across)) / across);
            const shift = floorMod(hash(seed, 'hall shift', zone, rank), along);
            return `${rank}/${Math.floor((at + shift) / along)}`;
        };
        return hallOf(one) === hallOf(other) ? { odds: { open: 1 } } : ways;
    };

/** Long floors open from end to end, with a wall between each `lanes` of them and the next and a few ways through it. */
const decks =
    (lanes: number): Plan =>
    ({ seed, zone, a, b, isAlong, axis }) => {
        if (isAlong) return { odds: { open: 0.88, wide: 0.12 }, width: 9 };

        const phase = hash(seed, 'deck', zone, axis) % lanes;
        const deck = (chunk: ChunkCoordinates) => Math.floor((onLine(chunk, axis).line + phase) / lanes);
        return deck(a) === deck(b)
            ? { odds: { open: 0.7, wide: 0.3 } }
            : { odds: { wall: 0.55, wide: 0.3, door: 0.15 } };
    };

/** One glasshouse after another down a middle path that never turns, with now and then a way across to the next range. */
const range: Plan = ({ isAlong }) =>
    isAlong ? { odds: { wide: 1 }, width: 5, middle: size / 2 } : { odds: { wall: 0.5, wide: 0.3, door: 0.2 } };

/** A procession: down a line each way in is narrower than the last, until the innermost room opens only on a small door. */
const procession: Plan = ({ seed, zone, a, b, isAlong, axis }) => {
    if (!isAlong) return { odds: { wall: 0.62, door: 0.38 } };

    const length = 4;
    const { line } = onLine(a, axis);
    const phase = hash(seed, 'procession', zone, line) % length;
    const step = floorMod(Math.min(onLine(a, axis).at, onLine(b, axis).at) + phase, length);
    const way = [
        { odds: { wide: 1 }, width: 8.5 },
        { odds: { wide: 1 }, width: 6 },
        { odds: { wide: 1 }, width: 4 },
        { odds: { door: 1 }, width: 1.4 },
    ][step];
    return { ...way, middle: size / 2 };
};

/** Small ways and many, all of them narrow and none opposite another, so that nobody ever sees further than the next room. */
const warren: Plan = ({ seed, zone, a, b }) => {
    const roll = hashUnit(seed, 'warren', zone, a.x, a.z, b.x, b.z);
    return {
        odds: { door: 0.7, wall: 0.3 },
        width: 1.3,
        middle: roll < 0.5 ? 2.2 + roll * 4 : size - 4.2 + (roll - 0.5) * 4,
    };
};

/** Every opening wide and at the middle of its wall, so that from each room one sees through the next ones on all four sides. */
const vistas: Plan = () => ({ odds: { wide: 0.86, wall: 0.14 }, width: 4, middle: size / 2 });

/** Hardly a wall that is whole: ways of every width, two and three to a room and never in line. */
const sieve: Plan = () => ({ odds: { open: 0.34, wide: 0.6, wall: 0.06 } });

/** A nave with its aisles: every third line is one hall from end to end, and the lines beside it are chapels that open on it. */
const nave: Plan = ({ seed, zone, a, b, isAlong, axis }) => {
    const phase = hash(seed, 'nave', zone, axis) % 3;
    const isNave = (chunk: ChunkCoordinates) => floorMod(onLine(chunk, axis).line - phase, 3) === 0;
    if (isAlong)
        return isNave(a)
            ? { odds: { open: 0.5, wide: 0.5 }, width: 9, middle: size / 2 }
            : { odds: { door: 0.6, wall: 0.4 } };

    return isNave(a) || isNave(b)
        ? { odds: { wide: 0.7, door: 0.3 }, width: 4.4, middle: size / 2 }
        : { odds: { wall: 0.7, door: 0.3 } };
};

/** Each room lies behind the last, by a narrow door out of one into the next, and seldom any other way. */
const oneBehindAnother: Plan = meander(3, { odds: { door: 1 }, width: 1.4 }, 0.42);

/** A midway: one broad way straight down the fair, its rows of rides open to it, and hoardings here and there behind them. */
const midway: Plan = ({ seed, zone, a, b, isAlong, axis }) => {
    const phase = hash(seed, 'midway', zone, axis) % 3;
    const isMidway = (chunk: ChunkCoordinates) => floorMod(onLine(chunk, axis).line - phase, 3) === 0;
    if (isAlong) return isMidway(a) ? { odds: { open: 1 } } : { odds: { open: 0.35, wide: 0.35, wall: 0.3 } };

    return isMidway(a) || isMidway(b) ? { odds: { open: 0.85, wide: 0.15 } } : { odds: { wall: 0.6, wide: 0.4 } };
};

/** Rounds of booths, one about another, with a gap in each: whoever goes in at the light in the middle must find the way out. */
const rounds: Plan = ({ seed, zone, a, b }) => {
    const heart = heartOf(seed, a);
    const [near, far] = [stepsFrom(heart, a), stepsFrom(heart, b)].sort((one, other) => one - other);
    if (near === far) return { odds: { open: 0.92, wide: 0.08 } };

    const side = floorMod(hash(seed, 'gap', zone, heart.x, heart.z, far), 4);
    const lies = a.z === b.z ? (Math.max(a.x, b.x) > heart.x ? 0 : 2) : Math.max(a.z, b.z) > heart.z ? 1 : 3;
    return { odds: lies === side ? { open: 1 } : { wall: 0.68, wide: 0.32 } };
};

/**
 * Doglegs: from every yard the alley goes on round a corner, never straight ahead, so that nobody ever sees to the end of
 * one. Between two alleys there is a wall, and now and then a gap in it.
 */
const doglegs: Plan = ({ a, b }) => {
    const { x, z } = { x: Math.min(a.x, b.x), z: Math.min(a.z, b.z) };
    const isEven = floorMod(x + z, 2) === 0;
    return isEven === (a.z === b.z)
        ? { odds: { open: 0.5, wide: 0.5 }, width: 4.5 }
        : { odds: { wall: 0.6, wide: 0.15, door: 0.25 } };
};

/**
 * Snickets: from every room of the town two ways that never lie across from one another, one of them open to the sky between
 * its houses and the next a low passage under one, and now and then a third.
 */
const snicket: Plan = ({ a, b }) => {
    const { x, z } = { x: Math.min(a.x, b.x), z: Math.min(a.z, b.z) };
    const isEven = floorMod(x + z, 2) === 0;
    if (isEven === (a.z === b.z)) return { odds: isEven ? { open: 1 } : { open: 0.35, door: 0.65 }, width: 1.5 };

    return { odds: { wall: 0.55, door: 0.45 }, width: 1.4 };
};

/**
 * Loops: corridors round one block of rooms after another, every one meeting the next at a crossing, so that whoever keeps
 * turning the same way is back at the same door. The rooms within a block open on the corridor, and into one another.
 */
const loops: Plan = ({ seed, zone, a, b, axis }) => {
    const block = 3;
    const [across, along] = [hash(seed, 'loops', zone, axis), hash(seed, 'loops', zone, axis, 'along')];
    const isCorridor = (chunk: ChunkCoordinates) => {
        const { line, at } = onLine(chunk, axis);
        return floorMod(line - (across % block), block) === 0 || floorMod(at - (along % block), block) === 0;
    };
    const corridors = [a, b].filter(isCorridor).length;
    if (corridors === 2) return { odds: { wide: 1 }, width: 2.6, middle: size / 2 };

    return { odds: corridors ? { door: 0.72, wall: 0.28 } : { door: 0.55, wall: 0.45 } };
};

/**
 * A comb: one way across, and long aisles that run off it side by side and shut in, each as far as the next way across. To see the
 * aisle beside this one is to go all the way back.
 */
const comb =
    (teeth: number): Plan =>
    ({ seed, zone, a, b, isAlong, axis }) => {
        const phase = hash(seed, 'comb', zone, axis) % teeth;
        const stepOf = (chunk: ChunkCoordinates) => floorMod(onLine(chunk, axis).at - phase, teeth);
        if (!isAlong) return stepOf(a) === 0 ? { odds: { wide: 1 }, width: 3.4 } : { odds: { wall: 0.9, door: 0.1 } };

        // The far end of an aisle meets the back of the next way across, by a door if by anything.
        return Math.abs(stepOf(a) - stepOf(b)) === 1
            ? { odds: { open: 0.6, wide: 0.4 }, width: 6, middle: size / 2 }
            : { odds: { door: 0.75, wall: 0.25 } };
    };

/** A wheel: four broad spokes from the ride at the hub of a wing to a rim that goes all the way round, and hoardings in between. */
const wheel: Plan = ({ seed, a, b }) => {
    const heart = heartOf(seed, a);
    const isSpoke = ({ x, z }: ChunkCoordinates) => x === heart.x || z === heart.z;
    const [near, far] = [stepsFrom(heart, a), stepsFrom(heart, b)].sort((one, other) => one - other);
    if (near !== far && isSpoke(a) && isSpoke(b)) return { odds: { open: 1 } };
    if (near === far && far % 2 === 0) return { odds: { open: 0.4, wide: 0.6 }, width: 8 };

    return { odds: { wall: 0.55, wide: 0.25, door: 0.2 } };
};

type Circulation = {
    plan: Plan;
    /** Whether it goes on from wing to wing where they lie level; otherwise a wing is as far as it goes. */
    runsOn?: true;
    /** Whether chance alone could wall a room of it in, so that each of them is sure of one way out (`isSureWay`). */
    isThrown?: true;
};

/**
 * Each place's plan. A place without one has ways of its own already, as the metro, the streets and the caves do, or is
 * open country. Where wings of a place are all one thing, as in a hotel, those go before its plan (`hotelRuns.ts`,
 * `longAisles.ts`).
 */
export const circulations = {
    spa: { plan: roundTheHeart, isThrown: true },
    service: { plan: spine(3, 4) },
    nightPools: { plan: meander(4, { odds: { open: 0.35, wide: 0.65 } }, 0.3), runsOn: true },
    sauna: { plan: oneBehindAnother, isThrown: true },
    office: { plan: roundTheCore, isThrown: true },
    palace: { plan: enfilade, runsOn: true },
    brutalist: { plan: greatHalls(2, 2, { odds: { wide: 0.6, door: 0.14, wall: 0.26 } }) },
    parking: { plan: decks(2), runsOn: true },
    arcade: { plan: meander(5, { odds: { open: 0.7, wide: 0.3 }, width: 8 }, 0.45), runsOn: true },
    sewer: { plan: trunkAndBranches, runsOn: true },
    amberHalls: { plan: procession, runsOn: true },
    poolrooms: { plan: sieve, runsOn: true },
    furnitureStore: { plan: meander(4, { odds: { open: 0.5, wide: 0.5 }, width: 5 }, 0.25), runsOn: true },
    winterGarden: { plan: range, runsOn: true },
    cathedral: { plan: nave, runsOn: true },
    celestial: { plan: pilgrimage, isThrown: true },
    catacombs: { plan: warren, runsOn: true, isThrown: true },
    club: { plan: greatHalls(1, 2, { odds: { door: 0.78, wall: 0.22 }, width: 1.6 }) },
    school: { plan: spine(3, 5), runsOn: true },
    gallery: { plan: vistas, isThrown: true },
    works: { plan: decks(1), runsOn: true },
    fair: { plan: midway, runsOn: true },
    nightFair: { plan: rounds },
    ghostPark: { plan: meander(5, { odds: { open: 0.75, wide: 0.25 } }, 0.35), runsOn: true },
    alley: { plan: doglegs, runsOn: true },
    oldTown: { plan: snicket, runsOn: true, isThrown: true },
    hotel: { plan: loops, runsOn: true, isThrown: true },
    mainframe: { plan: comb(5), runsOn: true },
    fairHall: { plan: wheel, isThrown: true },
} as const satisfies Partial<Record<ZoneId, Circulation>>;

/** How far a plan keeps its lines running one way, in rooms. */
const districtRooms = 11;

/** Which way the lines of a place's plan run about a room. */
export const circulationAxis = (seed: number, zone: ZoneId, { x, z }: ChunkCoordinates): Axis => {
    const { cell } = voronoiCell(x + 0.5, z + 0.5, districtRooms, hash(seed, 'circulation', zone));
    return new SeededRandom(hash(seed, 'circulation', zone, cell.x, cell.z)).pick(['x', 'z'] as const);
};

/** Whether a plan reaches from one room of its place to the next: anywhere where it runs on, else within a wing. */
const reaches = (seed: number, { runsOn }: Circulation, a: ChunkCoordinates, b: ChunkCoordinates): boolean => {
    if (runsOn) return true;

    const [one, other] = [wingCellOf(seed, a).cell, wingCellOf(seed, b).cell];
    return one.x === other.x && one.z === other.z;
};

/**
 * Whether the way between two rooms is the one that either is sure of. A room has one where chance alone could wall it in:
 * throughout a plan that is `isThrown`, and in any other at the rim of a wing, past which the plan does not reach.
 */
const isSureWay = (
    circulation: Circulation,
    { seed, zone, a, b }: Pick<Pair, 'seed' | 'zone' | 'a' | 'b'>,
): boolean => {
    const opensOn = (from: ChunkCoordinates, to: ChunkCoordinates): boolean => {
        const within = sides
            .map((side) => neighborOf(from, side))
            .filter((next) => reaches(seed, circulation, from, next));
        if (!circulation.isThrown && within.length === sides.length) return false;

        const { x, z } = within[hash(seed, 'sure way', zone, from.x, from.z) % within.length];
        return x === to.x && z === to.z;
    };
    return opensOn(a, b) || opensOn(b, a);
};

/** The way between two rooms of one place, side by side, by that place's plan: undefined where it has none, or it stops here. */
export const wayBetween = (
    seed: number,
    zone: ZoneId,
    [a, b]: readonly [ChunkCoordinates, ChunkCoordinates],
): Way | undefined => {
    if (!laysCirculation(journeyEditionOf(seed))) return undefined;

    const circulation: Circulation | undefined = (circulations as Partial<Record<ZoneId, Circulation>>)[zone];
    if (!circulation || !reaches(seed, circulation, a, b)) return undefined;

    const axis = circulationAxis(seed, zone, a);
    const way = circulation.plan({ seed, zone, a, b, axis, isAlong: (a.z === b.z ? 'x' : 'z') === axis });
    if (!isSureWay(circulation, { seed, zone, a, b })) return way;

    const { wall: _, ...open } = way.odds;
    return Object.keys(open).length ? { ...way, odds: open } : { odds: { door: 1 } };
};

/** The widest a doorway is, and the narrowest a wide way: a plan's width holds for the kind of opening it suits. */
const widestDoor = 2.4;

/** How wide an opening of `kind` is by a plan's way, or undefined where the plan leaves that open. */
export const widthFor = ({ width }: Way, kind: EdgeKind): number | undefined => {
    if (width === undefined || (kind !== 'door' && kind !== 'wide')) return undefined;
    return width <= widestDoor === (kind === 'door') ? width : undefined;
};

/** Keeps the middle of an opening `width` metres wide where its whole width fits, `margin` from either end of the edge. */
export const fittingMiddle = (middle: number, width: number, margin: number): number =>
    Math.min(size - margin - width / 2, Math.max(margin + width / 2, middle));
