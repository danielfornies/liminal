import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addLockedDoor, hangRoomDoor } from '../../construction/elements/doors';
import { raisedOpenings, wallFrame } from '../../construction/elements/levels';
import { mouldWallRun } from '../../construction/elements/mouldings';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addRoomNumber, numberEdgeDoor } from '../../construction/elements/roomNumbers';
import { addSwitchback } from '../../construction/elements/stairs';
import { addArmchair, addChandelier, addLampTable, addUrn } from '../../construction/props/grandProps';
import { buildWallRun, edgeOpeningTop, type WallFinish } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { elevationConfig } from '../elevation';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { drawBoards, stageLanding } from './hotelHorrorKit';
import { addHotelLamp, leaveInCorridor, starLookOf, starRandom } from './hotelStarKit';
import { buildStairHall } from './levels';
import { type AxisFrame, alongHeading, axisFrame, fixtureState, preferredAxis } from './recipes';

const { storey } = elevationConfig;

/**
 * The plan every storey has, in its frame, in metres. A corridor `walk` wide runs round the outside; inside it a block of
 * rooms down each long side (`blocks`, across), and between the blocks the landing, the stair's `well` in the middle of it.
 */
const floor = {
    walk: 2.3,
    blocks: [
        [2.3, 5.7],
        [10.3, 13.7],
    ],
    along: [2.6, 13.4],
    well: { along: [4.9, 11.1], across: [5.7, 10.3] },
    /** How high the corridors are, under the floor above. */
    high: 3.12,
    /** The most storeys that stand over the ground floor. */
    most: 4,
} as const satisfies { blocks: readonly Vec2[]; along: Vec2; [key: string]: unknown };

const stair = { width: 1.5, gap: 0.7 } as const;

/** How far apart the doors of a block of rooms are, and how wide each is. */
const doors = { from: 1.7, step: 3.6, width: 0.95, high: 2.1 } as const;

/** Whether the stair's floors can meet every way into the room: each on a storey, and none too tall for the floor over it. */
const meetsItsFloors = (context: ChunkContext): boolean =>
    sides.every((side) => {
        const { shape, level } = context.info.edges[side];
        if (shape.kind === 'wall') return true;

        const at = Math.round(level / storey);
        return (
            at >= 0 &&
            at <= floor.most &&
            Math.abs(level - at * storey) < 0.05 &&
            edgeOpeningTop(context, side) < level + floor.high + 0.01
        );
    });

/** The upper floors' slabs: everything but the well, `top` up. */
const layFloor = (context: ChunkContext, frame: AxisFrame, top: number): void => {
    const { mesh, size, info } = context;
    const { along, across } = floor.well;
    const { floor: tread, ceiling } = info.zone.materials;
    const soffit = top - storey + floor.high;
    const edge = 0.02;
    const pieces: Rect[] = [
        frame.rect([edge, along[0]], [edge, size - edge]),
        frame.rect([along[1], size - edge], [edge, size - edge]),
        frame.rect([...along], [edge, across[0]]),
        frame.rect([...along], [across[1], size - edge]),
    ];
    for (const piece of pieces) {
        mesh.level(tread, piece, top);
        mesh.level(ceiling, piece, soffit, 'down');
        context.addFloorRegion(piece, top);
        context.addBoxCollider(piece, { bottom: soffit, top: top - 0.02 });
    }
    // The floor's edge, seen from the stair.
    const { trim } = starLookOf(context);
    const fascia = (from: Vec2, to: Vec2) => {
        const [a, b] = [frame.point(...from), frame.point(...to)];
        mesh.box(trim, [a[0], soffit, a[1]], [b[0], top - 0.004, b[1]], ['top', 'bottom']);
        mesh.box('brass', [a[0], top - 0.12, a[1]], [b[0], top - 0.09, b[1]]);
    };
    const thin = 0.03;
    fascia([along[0] - thin, across[0]], [along[0] + thin, across[1]]);
    fascia([along[1] - thin, across[0]], [along[1] + thin, across[1]]);
    fascia([along[0], across[0] - thin], [along[1], across[0] + thin]);
    fascia([along[0], across[1] - thin], [along[1], across[1] + thin]);
};

/** The blocks of rooms on the storey whose floor the current frame stands on, their doors numbered and locked. */
const buildBlocks = (context: ChunkContext, frame: AxisFrame, level: number): void => {
    const { wallLower: lower, wallUpper: upper } = context.info.zone.materials;
    const finish: WallFinish = { lower, upper, wainscotHeight: context.info.zone.wainscotHeight };
    const look = starLookOf(context);
    const random = starRandom(context, `doors ${level}`);
    const half = 0.07;
    const [from, to] = floor.along;
    for (const [index, [near, far]] of floor.blocks.entries()) {
        const outer = index === 0 ? near : far;
        const inner = index === 0 ? far : near;
        const facing = index === 0 ? -1 : 1;
        const spans: Vec2[] = [];
        for (let at = from + doors.from; at < to - 1; at += doors.step)
            spans.push([at - doors.width / 2, at + doors.width / 2]);
        const long = (across: number, openings: Vec2[]) => {
            const run = {
                axis: frame.axis,
                along: [from, to] as Vec2,
                across: [across - half, across + half] as Vec2,
                openings: openings.map(([start, end]) => ({ start, end, height: doors.high })),
                height: floor.high,
                finish,
            };
            buildWallRun(context, run);
            mouldWallRun(context, run, 0.08);
        };
        long(outer - facing * half, spans);
        long(inner + facing * half, []);
        for (const end of [from + half, to - half]) {
            const run = {
                axis: frame.axis === 'x' ? ('z' as const) : ('x' as const),
                along: [near, far] as Vec2,
                across: [end - half, end + half] as Vec2,
                openings: [],
                height: floor.high,
                finish,
            };
            buildWallRun(context, run);
            mouldWallRun(context, run, 0.08);
        }
        const at = outer - facing * half;
        for (const span of spans) {
            const into = -facing as 1 | -1;
            const dark = [at + into * (half + 0.02), at + into * (half + 0.03)];
            const [a, b] = [frame.point(span[0] - 0.05, dark[0]), frame.point(span[1] + 0.05, dark[1])];
            context.mesh.box('inkBlack', [a[0], 0.002, a[1]], [b[0], doors.high + 0.05, b[1]]);
            for (const [start, end] of [
                [span[0] - 0.07, span[0]],
                [span[1], span[1] + 0.07],
            ]) {
                const [c, d] = [frame.point(start, outer), frame.point(end, outer + facing * 0.02)];
                context.mesh.box('doorFrame', [c[0], 0, c[1]], [d[0], doors.high + 0.07, d[1]]);
            }
            const [c, d] = [frame.point(span[0], outer), frame.point(span[1], outer + facing * 0.02)];
            context.mesh.box('doorFrame', [c[0], doors.high, c[1]], [d[0], doors.high + 0.07, d[1]]);
            hangRoomDoor(
                context,
                { axis: frame.axis, at, span, height: doors.high, half, into },
                { ...look.door, initial: 0, sealed: true, hingeAtStart: random.chance(0.5) },
            );
            context.addBoxCollider(frame.rect(span, [at - 0.02, at + 0.02]));
            if (look.horror === 'boardedUp' && random.chance(0.6))
                context.withFrame(
                    {
                        position: frame.point(middleOfSpan(span), outer),
                        turns: frame.facingAcross(facing),
                        decay: 'whole',
                    },
                    () => drawBoards(context, random, span[1] - span[0], doors.high),
                );
            const number = frame.point(span[1] + 0.27, outer);
            addRoomNumber(
                context,
                {
                    centre: [number[0], 1.55, number[1]],
                    normal: frame.axis === 'x' ? [0, 0, facing] : [facing, 0, 0],
                },
                { axis: frame.axis, along: middleOfSpan(span), isOdd: facing > 0, elevation: level },
            );
        }
    }
};

/** The way into the room at `side` on the storey `level` up, as metres along that wall, if there is one. */
const wayAt = (context: ChunkContext, side: Side, level: number): Vec2 | undefined => {
    const edge = context.info.edges[side];
    if (edge.shape.kind === 'wall' || Math.abs(edge.level - level) > 0.05) return undefined;

    return openSpanOf(edge.shape) ?? [0, context.size];
};

/** Lines the outer walls of the upper storey the current frame stands on, `level` up, as the shell does those of the ground floor. */
const lineOuterWalls = (context: ChunkContext, level: number): void => {
    const { size, info, mesh } = context;
    const { wallLower, wallUpper } = info.zone.materials;
    const dado = info.zone.wainscotHeight;
    for (const side of sides) {
        const way = wayAt(context, side, level);
        const stretches: Vec2[] = way
            ? [
                  [0.12, way[0] - 0.16],
                  [way[1] + 0.16, size - 0.12],
              ]
            : [[0.12, size - 0.12]];
        const wall = wallFrame(side);
        for (const [start, end] of stretches) {
            if (end - start < 0.1) continue;

            const strip = (material: MaterialKey, [low, high]: Vec2, depth: number) => {
                const [a, b] = [wall.point(start, 0), wall.point(end, depth)];
                mesh.box(material, [a[0], low, a[1]], [b[0], high, b[1]]);
            };
            strip(wallUpper, [dado, floor.high], 0.006);
            strip(wallLower, [0, dado], 0.014);
            strip('doorFrame', [0, 0.11], 0.026);
            strip('doorFrame', [dado, dado + 0.05], 0.034);
        }
    }
};

/** The doors along the outer walls of the storey `level` up, all locked, all numbered. */
const hangOuterDoors = (context: ChunkContext, level: number): void => {
    const { door } = starLookOf(context);
    for (const side of sides) {
        const way = wayAt(context, side, level);
        for (let along = 2.6; along < context.size - 1.9; along += 3.6) {
            if (way && along > way[0] - 1.35 && along < way[1] + 0.85) continue;

            addLockedDoor(context, side, along, { ...door, elevation: level });
            numberEdgeDoor(context, side, along, { elevation: level });
        }
    }
};

/** The stair up from the storey `level` up, and the rails round the well there; `isTop` where no floor stands over it. */
const buildStair = (context: ChunkContext, frame: AxisFrame, level: number, isTop: boolean): void => {
    const look = stairLookFor(context);
    const { along, across } = floor.well;
    const middle = middleOfSpan(across);
    const { width, gap } = stair;
    const lane = (sign: 1 | -1) => middle + (sign * (width + gap)) / 2;
    const { finish, ...drawn } = stairOf(look);
    if (!isTop)
        addSwitchback(context, {
            start: frame.point(along[0], lane(-1)),
            heading: alongHeading(frame),
            width,
            gap,
            heights: [level, level + storey / 2, level + storey],
            hand: frame.axis === 'x' ? 1 : -1,
            guard: look.guard,
            finish: { ...finish, turn: 'landing' },
            ...drawn,
        });
    if (level < 0.05) return;

    const guard = (from: Vec2, to: Vec2) =>
        addEdgeGuard(context, frame.point(...from), frame.point(...to), level, look.guard);
    guard([along[1], across[0]], [along[1], across[1]]);
    guard([along[0], across[0]], [along[0], isTop ? middle + gap / 2 : lane(-1) - width / 2]);
    if (!isTop) guard([along[0], middle - gap / 2], [along[0], middle + gap / 2]);
    guard([along[0], lane(1) + width / 2], [along[0], across[1]]);
};

/** What stands on the landing past the stair, `level` up: seats round a lamp where a hotel can afford them, or what was dumped there. */
const furnishLanding = (context: ChunkContext, frame: AxisFrame, level: number): void => {
    const { stars, covers, horror } = starLookOf(context);
    const random = starRandom(context, `landing ${level}`);
    const middle = context.size / 2;
    const at = floor.well.along[1] + 0.75;
    const turns = frame.facingAlong(1);
    if (horror) {
        stageLanding(context, random, horror, {
            position: frame.point(at + 0.3, middle + random.range(-1, 1)),
            // Turned to whoever comes up.
            turns: frame.facingAlong(-1),
            elevation: level,
            decay: 'whole',
        });
        return;
    }
    if (stars === 1) {
        if (random.chance(0.75))
            leaveInCorridor(context, random, {
                position: frame.point(at + 0.3, middle + random.range(-1, 1)),
                turns,
                elevation: level,
            });
        return;
    }
    const cover = random.pick(covers);
    context.withRandom(random, () => {
        addLampTable(context, { position: frame.point(at, middle), turns, elevation: level }, true, false);
        for (const aside of [-0.95, 0.95])
            addArmchair(context, { position: frame.point(at, middle + aside), turns, elevation: level }, cover);
        if (stars >= 4)
            for (const aside of [-1.85, 1.85])
                addUrn(context, { position: frame.point(at, middle + aside), turns, elevation: level }, 1.3);
    });
};

/** Where the lamps of each storey hang, in its frame, the ones it can do without last. */
const lampSpots: readonly Vec2[] = [
    [3.7, 8],
    [12.6, 8],
    [4.5, 1.15],
    [11.5, 14.85],
    [11.5, 1.15],
    [4.5, 14.85],
];
/** The most lamps the whole stack of them may have: a chunk's most, less what an oddity or a dark corner may add. */
const mostLamps = 27;

/**
 * Guest floors one over another round a stair, as in any hotel: up it, and every storey is the same corridor round the
 * same rooms, a hundred higher. The doors are locked and each has its number. Where the place next door stands a storey or
 * more up, its door is on that floor.
 */
const hotelFloors: Archetype = {
    zone: 'hotel',
    label: 'Floors round a stair',
    weight: 1.3,
    connector: 2.4,
    holdsOddities: false,
    build: (context) => {
        if (!meetsItsFloors(context)) {
            buildStairHall(context);
            return;
        }
        const { size, info } = context;
        const highest = Math.round(Math.max(0, ...raisedOpenings(context).map(({ level }) => level)) / storey);
        const upper = Math.min(floor.most, Math.max(2, highest + (starRandom(context, 'storeys').chance(0.5) ? 1 : 0)));
        context.raiseCeiling(upper * storey + floor.high);
        const frame = axisFrame(preferredAxis(context));
        const { along, across } = floor.well;
        const { runner, lamps } = starLookOf(context);
        const states = starRandom(context, 'lamps');
        const lampCount = Math.min(lampSpots.length, Math.floor(mostLamps / (upper + 1)));
        for (let at = 0; at <= upper; at++) {
            const level = at * storey;
            if (at > 0) layFloor(context, frame, level);
            context.mesh.withFrame(
                { position: [0, 0], turns: 0 },
                () => {
                    buildBlocks(context, frame, level);
                    if (at > 0) lineOuterWalls(context, level);
                    if (runner)
                        for (const [a, c] of [
                            [
                                [0.6, size - 0.6],
                                [0.6, 1.7],
                            ],
                            [
                                [0.6, size - 0.6],
                                [size - 1.7, size - 0.6],
                            ],
                            [
                                [0.6, 1.7],
                                [1.7, size - 1.7],
                            ],
                            [
                                [size - 1.7, size - 0.6],
                                [1.7, size - 1.7],
                            ],
                        ] as [Vec2, Vec2][])
                            context.mesh.level(runner, frame.rect(a, c), 0.006);
                    context.underSoffit(floor.high, () => {
                        for (const spot of lampSpots.slice(0, lampCount))
                            addHotelLamp(
                                context,
                                frame.point(...spot),
                                frame.axis,
                                fixtureState(states, lamps, context.blackoutAt(frame.point(...spot))),
                            );
                    });
                },
                level,
            );
            hangOuterDoors(context, level);
            buildStair(context, frame, level, at === upper);
            furnishLanding(context, frame, level);
        }
        if (starLookOf(context).stars >= 4) addChandelier(context, [size / 2, size / 2], upper * storey + 1.7, 0.55);
        const well = frame.rect([...along], [...across]);
        context.stairwells.push(well);
        context.placement.reserve(frame.rect([0, size], [0, size]));
        for (const block of floor.blocks) context.placement.reserve(frame.rect([...floor.along], [...block]));
        context.addSight([size / 2, size / 2], 3, info.record.mood === 'creepy' ? 'dreadful' : 'nostalgic');
    },
};

export const hotelFloorArchetypes = { hotelFloors } satisfies Record<string, Archetype>;
