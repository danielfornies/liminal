import type { ChunkContext } from '../../construction/ChunkContext';
import type { CliffFace } from '../../construction/elements/carvedCliff';
import { addInterlacedArcade, arcadePitch } from '../../construction/elements/interlacedArcade';
import { addLeafMass, hangCurtain } from '../../construction/elements/vines';
import { addCliffHouse } from '../../construction/props/cliffHouse';
import {
    addClayPot,
    addDragonTree,
    addLemonTable,
    addPoinsettiaUrn,
    addRopeChair,
    addTeakSofa,
    addTeakTable,
    addTerraceBench,
    addWattleBed,
    addWaysideChapel,
    chapelSize,
} from '../../construction/props/conventProps';
import { addLemonTree, addUmbrellaPine } from '../../construction/props/estateProps';
import { addLounger } from '../../construction/props/spaProps';
import { distanceBetween } from '../../shared/geometry';
import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import { raised } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { arrivalOfVariant } from '../arrivals';
import { gardenWall } from '../clifftops';
import { type Flight, flightsBy, footOfWall, type Gardens, gardenPitch } from '../windingWay';
import { layArrival } from './cliffArrivals';
import { layTerracePath, plantScrub, plantTerrace } from './cliffKit';
import { raggedEdge, raiseCaneRoof } from './cliffTerraces';
import { cutSteps, isWithin, lineAcross, offTo, pointOnFace, yawAt } from './faceLines';
import { layEarth } from './recipes';
import { postsAlong, railAlong, raiseColonnade, stopAt } from './seaCliff';
import type { Run } from './shoreLines';

/**
 * The gardens of the convent, down its cliff: ledge under ledge, each held up by a wall of rough stone with flowers falling
 * over it, a railing at the edge of every one and the sea past that. The ground has the shape of the ledges and of the flights
 * between them already (`design/windingWay.ts`). What stands on them is dealt out along the shore, a scene to every
 * `scene.apart` metres, and all of it looks out.
 */

type Ledges = { context: ChunkContext; face: CliffFace; gardens: Gardens };

/** How far in from the edge over a wall its railing stands, and how much of the wall must be left for there to be one. */
const rail = { inset: 0.14, least: 0.45 } as const;

/** The paved walk along the edge of every ledge: how far in from it its middle lies, and half its width. */
const promenade = { inset: 1.4, half: 1.15 } as const;

/** How high the ledge over a wall stands, and the foot of the wall at a place along it. */
const heightsAt = (
    { face, gardens }: Ledges,
    wall: number,
    along: number,
): { top: number; foot: number; under: number } => ({
    top: face.land - wall * gardens.fall,
    foot: face.land - (wall + footOfWall(gardens, wall, along)) * gardens.fall,
    under: face.land - (wall + 1) * gardens.fall,
});

/** How far past the brink the wall under a ledge begins. */
const edgeOf = (gardens: Gardens, wall: number): number => wall * gardenPitch(gardens);

const alongAt = ({ face }: Ledges, at: Vec2): number => face.onFace(at).along;

/** A face of stone between two heights at either end of a run, drawn back `batter` metres at its top. */
const drawFace = (
    { context, face }: Ledges,
    { from, to }: Run,
    heightsOf: (at: Vec2) => readonly [low: number, high: number],
    batter = 0,
): void => {
    const [[lowA, highA], [lowB, highB]] = [heightsOf(from), heightsOf(to)];
    if (highA - lowA < 0.06 && highB - lowB < 0.06) return;

    const [ox, oz] = [Math.sin(yawAt(face, from)), Math.cos(yawAt(face, from))];
    context.mesh.quad(
        gardenWall,
        [
            raised(from, lowA - 0.3),
            raised(to, lowB - 0.3),
            raised(offTo(face, to, -batter), highB),
            raised(offTo(face, from, -batter), highA),
        ],
        [ox, 0.05, oz],
    );
};

/** The wall that holds a ledge up, from end to end of the room: its face, its coping, the railing over it and what is planted along it. */
const raiseWall = (ledges: Ledges, wall: number): void => {
    const { context, face, gardens } = ledges;
    const { mesh, random } = context;
    const edge = edgeOf(gardens, wall);
    const heights = (at: Vec2) => heightsAt(ledges, wall, alongAt(ledges, at));
    const drop = (at: Vec2) => heights(at).top - heights(at).foot;
    for (const run of lineAcross(context, face, edge + gardens.wall + 0.16)) {
        drawFace(ledges, run, (at) => [heights(at).foot, heights(at).top], 0.14);
        const ends = [run.from, run.to];
        if (ends.some((at) => drop(at) < rail.least)) continue;

        // The coping, from under the railing out over the face.
        const top = heights(run.from).top;
        const [a, b] = ends;
        const strip = (out: number, up: number): Vec3[] => [a, b].map((at) => raised(offTo(face, at, out), top + up));
        const [[outA, outB], [backA, backB]] = [strip(0.02, 0.1), strip(-0.36, 0.1)];
        mesh.quad('conventStone', [outA, outB, backB, backA], [0, 1, 0]);
        const [lowA, lowB] = strip(0.02, -0.06);
        const yaw = yawAt(face, a);
        mesh.quad('conventStone', [lowA, lowB, outB, outA], [Math.sin(yaw), 0, Math.cos(yaw)]);
        const [bedA, bedB] = strip(-0.36, -0.04);
        mesh.quad('conventStone', [bedA, bedB, backB, backA], [-Math.sin(yaw), 0, -Math.cos(yaw)]);
        const [soilA, soilB] = strip(-1.34, 0.02);
        mesh.quad('plotSoil', [bedA, bedB, soilB, soilA], [0, 1, 0]);
        stopAt(context, run, 0.1);
    }
    for (const run of lineAcross(context, face, edge - rail.inset)) {
        if (drop(run.from) < rail.least || drop(run.to) < rail.least) continue;

        railAlong(context, run);
        stopAt(context, run, 0.08);
    }
    // What grows in the bed past the railing, and goes on down the wall.
    for (const { at, isPost } of postsAlong(context, lineAcross(context, face, edge + 0.52), 0.85)) {
        const { top, foot } = heights(at);
        if (!isPost || top - foot < 1.6 || !isWithin(context, at, 0.1)) continue;

        const wide = random.range(0.34, 0.56);
        const id = random.weighted({ flowering: 3, vine: 2, olive: 2, bougainvillea: 2 });
        addLeafMass(context, id, raised(at, top + wide * 0.35), {
            radii: [wide, wide * 0.7, wide],
            sprays: 13,
            heart: raised(at, top - 0.1),
        });
        if (!random.chance(0.42)) continue;

        const from = offTo(face, at, gardens.wall - 0.34);
        const yaw = yawAt(face, at);
        hangCurtain(context, random.pick(['bougainvillea', 'bougainvillea', 'flowering', 'vine'] as const), {
            from: raised(from, top + 0.16),
            facing: [Math.sin(yaw), Math.cos(yaw)],
            wide: random.range(1.1, 2.4),
            long: random.range(0.45, 0.95) * (top - foot),
        });
    }
};

/** The steps down along a wall, from a landing level with the ledge over it. */
const cutFlights = (ledges: Ledges, wall: number): void => {
    const { context, face, gardens } = ledges;
    const { flights } = gardens;
    const edge = edgeOf(gardens, wall);
    const lane = edge + gardens.wall + flights.wide / 2;
    const footAt = (along: number) => heightsAt(ledges, wall, along).foot;
    cutSteps(context, face, { middle: lane, half: flights.wide / 2, heightAt: footAt });
    const outer = edge + gardens.wall + flights.wide;
    for (const run of lineAcross(context, face, outer + 0.56)) {
        const at = (end: Vec2) => heightsAt(ledges, wall, alongAt(ledges, end));
        drawFace(ledges, run, (end) => [at(end).under, at(end).foot + 0.02], 0.42);
    }
    for (const run of lineAcross(context, face, outer - 0.06)) {
        const [a, b] = [run.from, run.to].map((end) => heightsAt(ledges, wall, alongAt(ledges, end)));
        if (a.foot - a.under < rail.least || b.foot - b.under < rail.least) continue;

        railAlong(context, run);
        stopAt(context, run, 0.08);
    }
    for (const flight of flightsBy(gardens, wall, alongAt(ledges, [context.size / 2, context.size / 2]))) {
        const at = pointOnFace(context, face, flight.start, lane);
        const isNear = at.every((each) => each > -12 && each < context.size + 12);
        const random = new SeededRandom(hash(face.seed, 'flight', wall));
        if (isNear)
            context.acrossRooms({ isOwn: isWithin(context, at, 0), random }, () => landFlight(ledges, wall, flight));
    }
};

/** The landing at the top of a flight, with the end of its masonry, and the ways on to it and away from its foot. */
const landFlight = (ledges: Ledges, wall: number, { start, toward }: Flight): void => {
    const { context, face, gardens } = ledges;
    const { flights } = gardens;
    const edge = edgeOf(gardens, wall);
    const place = (past: number, across: number) => pointOnFace(context, face, start + past * toward, edge + across);
    const middle = place(0, gardens.wall + flights.wide / 2);

    const lane = gardens.wall + flights.wide / 2;
    const { top, under } = heightsAt(ledges, wall, start);
    const steps = (from: Vec2, to: Vec2, count = 8): Vec2[] =>
        Array.from({ length: count + 1 }, (_, step) => [
            from[0] + ((to[0] - from[0]) * step) / count,
            from[1] + ((to[1] - from[1]) * step) / count,
        ]);
    layEarth(
        context,
        'conventPaving',
        steps(place(-flights.landing / 2, -1.6), place(-flights.landing / 2, lane + 0.6)),
        0.66,
    );
    const foot = flights.long + 0.7;
    layEarth(
        context,
        'conventPaving',
        steps(place(foot, lane - 0.4), place(foot, gardenPitch(gardens) - promenade.inset)),
        0.62,
    );
    // The end of it, sheer from the landing to the ledge below.
    const [near, far] = [
        place(-flights.landing - 0.3, gardens.wall - 0.1),
        place(-flights.landing - 0.3, gardens.wall + flights.wide + 0.5),
    ];
    const [ax, az] = [
        place(-flights.landing - 1, lane)[0] - middle[0],
        place(-flights.landing - 1, lane)[1] - middle[1],
    ];
    context.mesh.quad(
        gardenWall,
        [raised(near, under - 0.3), raised(far, under - 0.3), raised(far, top + 0.02), raised(near, top + 0.02)],
        [ax, 0, az].map((each) => each / Math.hypot(ax, az)) as Vec3,
    );
    const end = {
        from: place(-flights.landing + 0.05, gardens.wall),
        to: place(-flights.landing + 0.05, gardens.wall + flights.wide),
    };
    railAlong(context, end);
    stopAt(context, end, 0.08);
};

/** What a scene is set at: its middle, which way the sea is, and how to reach any point of it out to sea and along the shore. */
type Stage = Ledges & {
    at: Vec2;
    placement: PropPlacement & { pose: { yaw: number } };
    to: (out: number, along?: number) => Vec2;
    roll: number;
};

/** Something of the convent's set out on a ledge: how far past its wall its middle stands, and how much room it takes either way. */
type Scene = { across: number; reach: number; set: (stage: Stage) => void };

/** How far apart the scenes along a ledge are, and how much further on the ledge under it has each of its own. */
const scenes = { apart: 13, shift: 0.38 } as const;

/** A chair or a sofa turned by `turn` from the way out to sea. */
const turned = ({ placement }: Stage, position: Vec2, turn = 0): PropPlacement => ({
    position,
    turns: 0,
    decay: 'whole',
    pose: { yaw: placement.pose.yaw + turn },
});

/** Paves the ledge under a scene, so many metres out either way of its middle and `half` along the shore, into the walk by it. */
const pave = ({ context, to }: Stage, [from, until]: Vec2, half: number): void => {
    const steps = 8;
    const line = Array.from({ length: steps + 1 }, (_, step) => to(from + ((until - from) * step) / steps));
    layEarth(context, 'conventPaving', line, half);
};

/** Two chairs of rope at a table painted with lemons, side by side to the sea. */
const setTable = (stage: Stage, out: number, along = 0): void => {
    const { context, to } = stage;
    addLemonTable(context, turned(stage, to(out, along)), 0.5);
    for (const side of [-1, 1]) addRopeChair(context, turned(stage, to(out - 0.5, along + side * 0.95), side * 0.5));
};

/** A deck of boards at the railing under a roof of split cane. */
const deck: Scene = {
    across: 7.5,
    reach: 2.6,
    set: (stage) => {
        const { context, placement } = stage;
        const half = 1.95;
        context.withFrame(placement, () => {
            for (let x = -half; x < half - 0.01; x += 0.163)
                context.mesh.box('hotelDoorMahogany', [x + 0.008, -0.1, -half], [x + 0.152, 0.075, half], ['bottom']);
            raiseCaneRoof(context, { x0: -half + 0.1, z0: -half + 0.1, x1: half - 0.1, z1: half - 0.1 }, 0.08);
        });
        setTable(stage, 0.5);
    },
};

/** What is left of a cloister, the sea through every arch of it, and sofas set out before that. */
const ruin: Scene = {
    across: 9,
    reach: 3.9,
    set: (stage) => {
        const { context, to, roll } = stage;
        pave(stage, [-4.7, -0.6], 3.3);
        const bays = 6;
        const long = bays * arcadePitch;
        addInterlacedArcade(context, turned(stage, to(0.75, long / 2)), {
            bays,
            ways: [2, 3],
            top: 6.4,
            left: raggedEdge(Math.floor(roll * 1e6), 6.2, 2.6, long),
            strung: -1,
        });
        addTeakTable(context, turned(stage, to(-2.4)), 0.55);
        addTeakSofa(context, turned(stage, to(-3.7)), 3);
        for (const side of [-1, 1]) addTeakSofa(context, turned(stage, to(-2.4, side * 1.5), side * 1.35), 1);
    },
};

/** The chapel by the way, its door open to the water. */
const chapel: Scene = {
    across: 3.1 + chapelSize.deep / 2,
    reach: 3.4,
    set: (stage) => {
        const { context, placement, to } = stage;
        addWaysideChapel(context, placement);
        for (const side of [-1, 1])
            addPoinsettiaUrn(context, turned(stage, to(chapelSize.deep / 2 + 0.5, side * 1.5)), 0.9);
    },
};

/** A house of the hotel built back against the wall, and breakfast before its door. */
const house: Scene = {
    across: 4.1,
    reach: 3.3,
    set: (stage) => {
        const { context, at, placement } = stage;
        pave(stage, [0, 3.7], 2.9);
        addCliffHouse(context, { position: at, yaw: placement.pose.yaw }, { half: 2.9, storeys: 1 });
        setTable(stage, 2.1, 0.8);
    },
};

/** Lemons in two rows with a bed of herbs between them, and somewhere to lie and look past them. */
const lemons: Scene = {
    across: 5.6,
    reach: 3.6,
    set: (stage) => {
        const { context, to } = stage;
        const { random } = context;
        for (const along of [-3.2, -1.1, 1.1, 3.2])
            for (const out of [-1.3, 1])
                addLemonTree(
                    context,
                    turned(
                        stage,
                        to(out + random.range(-0.2, 0.2), along + random.range(-0.2, 0.2)),
                        random.range(-3, 3),
                    ),
                    random.range(2.1, 2.7),
                );
        addWattleBed(context, turned(stage, to(-0.15)), [5.4, 0.8]);
        for (const side of [-1, 1]) addLounger(context, turned(stage, to(3, side * 0.8), side * 0.08));
    },
};

/** A tank of warm water at the very edge, brim-full, so that it and the sea are one. */
const pool: Scene = {
    across: 8.6,
    reach: 3.5,
    set: (stage) => {
        const { context, placement, to } = stage;
        pave(stage, [-4.4, -0.9], 4);
        const [x, z] = [3.1, 1.25];
        context.withFrame(placement, () => {
            const { mesh } = context;
            const [curb, brim] = [0.24, 0.5];
            for (const [low, high] of [
                [
                    [-x - curb, -z - curb],
                    [x + curb, -z],
                ],
                [
                    [-x - curb, z],
                    [x + curb, z + 0.14],
                ],
                [
                    [-x - curb, -z],
                    [-x, z],
                ],
                [
                    [x, -z],
                    [x + curb, z],
                ],
            ])
                mesh.box(
                    'limestone',
                    [low[0], -0.2, low[1]],
                    [high[0], low[1] === z ? brim - 0.035 : brim, high[1]],
                    ['bottom'],
                );
            const inside = { x0: -x, z0: -z, x1: x, z1: z };
            mesh.level('pebblePool', inside, 0.08);
            mesh.level('hotSpringWater', { ...inside, z1: z + 0.13 }, brim - 0.03);
            context.addBoxCollider({ x0: -x - curb, z0: -z - curb, x1: x + curb, z1: z + 0.14 }, { top: brim });
        });
        for (const side of [-2.3, -0.8, 0.8, 2.3]) addLounger(context, turned(stage, to(-3, side)));
        for (const side of [-3.9, 3.9])
            addClayPot(context, turned(stage, to(-1, side)), { leaves: 'bougainvillea', size: 0.34, tall: 0.6 });
    },
};

/** An old tree that leans out over the drop, and two benches under it. */
const lookout: Scene = {
    across: 5.4,
    reach: 2.8,
    set: (stage) => {
        const { context, placement, to, roll } = stage;
        const { random } = context;
        if (roll < 0.55) addUmbrellaPine(context, placement, random.range(6.4, 7.6), [random.range(-0.5, 0.5), 1.9]);
        else addDragonTree(context, placement, random.range(4.6, 5.6));
        for (const side of [-1.15, 1.15]) addTerraceBench(context, turned(stage, to(2.7, side)), 1.6);
        for (const side of [-2.4, 0, 2.4])
            addClayPot(context, turned(stage, to(2.7, side)), { leaves: 'bougainvillea', size: 0.24 });
    },
};

const sceneOf = { deck, ruin, chapel, house, lemons, pool, lookout } satisfies Record<string, Scene>;

/** What the scenes come round in, so that none is ever seen beside another like it, nor under one. `columns` runs along the edge. */
const round = [
    'columns',
    'house',
    'ruin',
    'lemons',
    'columns',
    'pool',
    'lookout',
    'house',
    'columns',
    'chapel',
    'deck',
    'lemons',
] as const;

/** A stretch of the colonnade along the edge over a wall, open where steps go down from there. */
const raiseColumns = (ledges: Ledges, wall: number, middle: number): void => {
    const { context, face, gardens } = ledges;
    const line = lineAcross(context, face, edgeOf(gardens, wall) - 0.12).filter(
        ({ from, to }) => Math.max(...[from, to].map((at) => Math.abs(alongAt(ledges, at) - middle))) < 5.9,
    );
    const landings = wall < gardens.count ? flightsBy(gardens, wall, middle) : [];
    raiseColonnade(context, line, (at) =>
        landings.some(({ start, toward }) => Math.abs((alongAt(ledges, at) - start) * toward + 0.7) < 1.6),
    );
};

/** Sets out the scenes of one ledge that stand in the room, and the colonnade wherever it is that one's turn. */
const furnishLedge = (ledges: Ledges, wall: number): void => {
    const { context, face, gardens } = ledges;
    const edge = edgeOf(gardens, wall);
    const half = context.size / 2;
    const about = Math.floor(alongAt(ledges, [half, half]) / scenes.apart - wall * scenes.shift);
    for (const slot of [about - 2, about - 1, about, about + 1, about + 2]) {
        const middle = (slot + 0.5 + wall * scenes.shift) * scenes.apart;
        const turn = slot + wall * 5 + (hash(face.seed, 'scenes') % round.length);
        const kind = round[((turn % round.length) + round.length) % round.length];
        if (kind === 'columns') {
            raiseColumns(ledges, wall + 1, middle);
            continue;
        }
        const flights = wall < 0 ? [] : flightsBy(gardens, wall, middle);
        // Nothing stands against the wall where steps come down it.
        const isAtSteps = (along: number) =>
            flights.some(({ start, toward }) => {
                const past = (along - start) * toward;
                return past > -gardens.flights.landing - 3.6 && past < gardens.flights.long + 4.4;
            });
        // Along the top nothing turns its back on whoever comes out of the house, or stands between them and the sea.
        const isInTheWay = wall < 0 ? kind === 'house' || kind === 'chapel' : kind === 'house' && isAtSteps(middle);
        const scene: Scene = sceneOf[isInTheWay ? 'lookout' : kind];
        const at = standOf(ledges, middle, edge + scene.across);
        // Every room it reaches into keeps clear of it, and the one it stands in lays the whole of it.
        context.placement.reserve(rectAround(at, scene.reach));
        const { size } = context;
        if (at.some((each) => each < -scene.reach - 1 || each > size + scene.reach + 1)) continue;

        const stage: Stage = {
            ...ledges,
            at,
            placement: { position: at, turns: 0, decay: 'whole', pose: { yaw: yawAt(face, at) } },
            to: (out, along = 0) => offTo(face, at, out, along),
            roll: hashUnit(face.seed, 'scene', wall, slot),
        };
        const random = new SeededRandom(hash(face.seed, 'scene', wall, slot));
        context.acrossRooms({ isOwn: isWithin(context, at, 0), random }, () => scene.set(stage));
    }
};

/** Where a scene stands: at its place along the shore, or just off it where that is on the very border of two rooms. */
const standOf = ({ context, face }: Ledges, middle: number, across: number): Vec2 => {
    const { size } = context;
    const isOnBorder = (at: Vec2) => at.some((each) => Math.abs(each / size - Math.round(each / size)) * size < 0.2);
    const at = pointOnFace(context, face, middle, across);
    return isOnBorder(at) ? pointOnFace(context, face, middle + 0.4, across + 0.4) : at;
};

/** Paves the walk along the edge of a ledge. */
const pavePromenade = ({ context, face, gardens }: Ledges, wall: number): void => {
    const line = lineAcross(context, face, edgeOf(gardens, wall) - promenade.inset);
    let walked: Vec2[] = [];
    const lay = () => {
        if (walked.length > 1) layEarth(context, 'conventPaving', walked, promenade.half);
        walked = [];
    };
    for (const { at } of postsAlong(context, line, 0.8)) {
        const last = walked.at(-1);
        // Where the shore leaves the room and comes back into it, so does the walk.
        if (last && distanceBetween(at, last) > 1.8) lay();
        walked.push(at);
    }
    lay();
};

/** What has been planted along the foot of every wall, and here and there along the inner side of the walk. */
const plantBorders = ({ context, face, gardens }: Ledges, wall: number): void => {
    const { random } = context;
    const edge = edgeOf(gardens, wall);
    for (const [across, every, chance, wide] of [
        [gardens.wall + 0.72, 0.8, 0.85, [0.36, 0.8]],
        [gardens.wall + 1.5, 1, 0.5, [0.26, 0.55]],
        [gardenPitch(gardens) - promenade.inset - promenade.half - 0.5, 0.7, 0.55, [0.24, 0.42]],
    ] as const)
        for (const { at, isPost } of postsAlong(context, lineAcross(context, face, edge + across), every)) {
            const { along } = face.onFace(at);
            const isBySteps = [-1.6, 0, 1.6].some((by) => footOfWall(gardens, wall, along + by) < 1);
            if (!isPost || isBySteps || !random.chance(chance) || !isWithin(context, at, 0.2)) continue;

            const reach = random.range(wide[0], wide[1]);
            if (!context.placement.claim(rectAround(at, reach * 0.6), { borderMargin: 0 })) continue;

            const ground = context.groundHeight(at);
            addLeafMass(
                context,
                random.weighted({ flowering: 2.4, olive: 2.4, vine: 2, cypress: 0.8 }),
                raised(at, ground + reach * 0.5),
                {
                    radii: [reach, reach * 0.85, reach],
                    sprays: Math.round(9 + reach * 22),
                    heart: raised(at, ground),
                },
            );
        }
};

/** Paths from the house to the walk along the brink, between the scenes there. */
const leadToBrink = ({ context, face, gardens }: Ledges): void => {
    const middle = face.onFace([context.size / 2, context.size / 2]).along;
    const about = Math.round(middle / scenes.apart + scenes.shift);
    for (const slot of [about - 1, about, about + 1]) {
        const along = (slot - scenes.shift) * scenes.apart;
        const steps = 14;
        const line = Array.from({ length: steps + 1 }, (_, step) =>
            pointOnFace(context, face, along, -gardenPitch(gardens) - 5 + ((gardenPitch(gardens) + 4) * step) / steps),
        ).filter((at) => isWithin(context, at, -0.7));
        if (line.length < 2) continue;

        for (const at of line) context.placement.reserve(rectAround(at, 0.8));
        layTerracePath(context, line);
    }
};

/** Keeps the walls, the flights and the walks clear of what is set down about the ledges. */
const keepWays = ({ context, face, gardens }: Ledges): void => {
    const pitch = gardenPitch(gardens);
    const steps = gardens.wall + gardens.flights.wide + 0.5;
    for (let x = 0.4; x < context.size; x += 0.8)
        for (let z = 0.4; z < context.size; z += 0.8) {
            const { along, across } = face.onFace([x, z]);
            if (across < -promenade.inset * 2 || across > pitch * gardens.count) continue;

            const past = ((across % pitch) + pitch) % pitch;
            const wall = Math.floor(across / pitch);
            const inner = across > 0 && footOfWall(gardens, wall, along) < 1 ? steps : gardens.wall + 0.1;
            if (past < inner || past > pitch - promenade.inset - promenade.half - 0.15)
                context.placement.reserve(rectAround([x, z], 0.4));
        }
};

/** Lays the ledges of garden down the cliff, from its brink to the edge of the rock. */
export const layGardens = (context: ChunkContext, face: CliffFace, gardens: Gardens): void => {
    const ledges: Ledges = { context, face, gardens };
    keepWays(ledges);
    for (let wall = 0; wall < gardens.count; wall++) {
        raiseWall(ledges, wall);
        cutFlights(ledges, wall);
    }
    for (let wall = 0; wall <= gardens.count; wall++) pavePromenade(ledges, wall);
    leadToBrink(ledges);
    const arrival = arrivalOfVariant(context.info.record.variant);
    // The land along the brink is laid out as the ledges are, with no wall over it, or is the end of whatever leads to it.
    if (arrival) {
        const until = -promenade.inset - promenade.half - 0.3;
        layArrival(context, arrival, (at, reach) => face.onFace(at).across + reach < until);
        for (let x = 0.5; x < context.size; x++)
            for (let z = 0.5; z < context.size; z++)
                if (face.onFace([x, z]).across < until) context.placement.reserve(rectAround([x, z], 0.5));
    }
    for (let wall = arrival ? 0 : -1; wall < gardens.count; wall++) furnishLedge(ledges, wall);
    for (let wall = 0; wall < gardens.count; wall++) plantBorders(ledges, wall);
    plantTerrace(context, 5, { lemon: 3, olive: 2, cypress: 1.4, agave: 2 });
    plantScrub(context, 60);
};
