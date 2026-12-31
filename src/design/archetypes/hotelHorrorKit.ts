import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { addPuddle } from '../../construction/elements/puddles';
import { addPlainChair, addToppledChair } from '../../construction/elements/surreal';
import { type FloorPlan, planWallHalf } from '../../construction/floorPlan';
import { addBrokenDummy, addFallenDummy } from '../../construction/props/brokenDummies';
import { drawCandle } from '../../construction/props/catacombProps';
import { addVeiledFigure } from '../../construction/props/figures';
import { addIronBed, addRockingChair, addTelevision, addWheelchair } from '../../construction/props/homeProps';
import { addHungSheet } from '../../construction/props/laundryProps';
import { addPram, addRockingHorse } from '../../construction/props/sculptureProps';
import { addMopBucket } from '../../construction/props/serviceProps';
import { polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import type { HotelHorror } from '../hotelHorrors';
import type { StayFrame } from './hotelStayKit';
import { type AxisFrame, axisFrame, type CellularRoom, interiorWallHalfThickness } from './recipes';

/** A door onto a corridor: where it is along it, which of its walls it is in, and whether nobody can open it. */
export type CorridorDoor = { wall: 0 | 1; span: Vec2; height: number; sealed: boolean };

/** A straight piece of corridor to stage something in: the faces of its two walls, across, and the doors and the `gaps` in them. */
export type Corridor = {
    frame: AxisFrame;
    along: Vec2;
    walls: Vec2;
    doors: readonly CorridorDoor[];
    /** Where another corridor or an alcove opens off it. */
    gaps?: readonly Pick<CorridorDoor, 'wall' | 'span'>[];
};

/** The corridor of a cellular plan, its rooms' doors sealed but for those in `open`. */
export const corridorOfRooms = (
    frame: AxisFrame,
    [low, high]: Vec2,
    size: number,
    rooms: readonly CellularRoom[],
    open: ReadonlySet<CellularRoom> = new Set(rooms),
): Corridor => ({
    frame,
    along: [1.5, size - 1.5],
    walls: [low + interiorWallHalfThickness, high - interiorWallHalfThickness],
    doors: rooms.flatMap((room) =>
        room.doorway
            ? [
                  {
                      wall: room.doorway.at === low ? (0 as const) : (1 as const),
                      span: room.doorway.span,
                      height: room.doorway.height,
                      sealed: !open.has(room),
                  },
              ]
            : [],
    ),
});

/** The longest straight piece of a floor plan's corridors. */
const corridorOfPlan = (plan: FloorPlan): Corridor | undefined => {
    const longOf = ({ rect, axis }: FloorPlan['corridors'][number]) =>
        axis === 'x' ? rect.x1 - rect.x0 : rect.z1 - rect.z0;
    const [piece] = [...plan.corridors].sort((a, b) => longOf(b) - longOf(a));
    if (!piece || longOf(piece) < 4) return undefined;

    const { axis, rect } = piece;
    const frame = axisFrame(axis);
    const [along, across]: Vec2[] =
        axis === 'x'
            ? [
                  [rect.x0, rect.x1],
                  [rect.z0, rect.z1],
              ]
            : [
                  [rect.z0, rect.z1],
                  [rect.x0, rect.x1],
              ];
    const locked = new Set(plan.rooms.filter((room) => room.locked).map(({ id }) => id));
    const wallOf = (at: number) => across.findIndex((line) => Math.abs(line - at) < 0.05);
    const doors = plan.doors.flatMap((door) => {
        const wall = door.axis === axis ? wallOf(door.at) : -1;
        const isOnPiece = door.span[1] > along[0] && door.span[0] < along[1];
        return isOnPiece && (wall === 0 || wall === 1)
            ? [
                  {
                      wall,
                      span: door.span,
                      height: door.height,
                      sealed: door.spaces.some((id) => locked.has(id)),
                  } as const,
              ]
            : [];
    });
    const gaps: Pick<CorridorDoor, 'wall' | 'span'>[] = [];
    for (const wall of [0, 1] as const)
        for (let at = along[0]; at < along[1]; at += 0.2) {
            const beyond = plan.grid.spaceAt(frame.point(at + 0.1, across[wall] + (wall === 0 ? -0.2 : 0.2)));
            if (beyond <= 0) gaps.push({ wall, span: [at, at + 0.2] });
        }
    return {
        frame,
        along: [along[0] + 0.9, along[1] - 0.9],
        walls: [across[0] + planWallHalf, across[1] - planWallHalf],
        doors,
        gaps,
    };
};

/** A place along a corridor's wall: the frame that puts a prop there with its back to the wall, `out` metres off it. */
type Spot = { along: number; into: 1 | -1; place: (out: number, turns?: QuarterTurns) => PropPlacement };

/** What a body needs left of a corridor's width to walk past something in it. */
const wayPast = 1.05;

/**
 * Hands out places along the walls of a corridor for things so long and so deep: never before a door, never one across from
 * another, and only where there is a way past.
 */
const spotsIn = (context: ChunkContext, corridor: Corridor, random: SeededRandom) => {
    const { frame, walls, doors, gaps = [] } = corridor;
    const openings = [...doors, ...gaps];
    const taken: Vec2[] = [];
    return (length: number, depth: number, [from, to] = corridor.along): Spot | undefined => {
        if (walls[1] - walls[0] - depth < wayPast || to - from < length) return undefined;

        for (let attempt = 0; attempt < 24; attempt++) {
            const wall = random.pick([0, 1] as const);
            const along = random.range(from + length / 2, to - length / 2);
            const span: Vec2 = [along - length / 2, along + length / 2];
            const meets = ([start, end]: Vec2, gap: number) => span[0] < end + gap && span[1] > start - gap;
            if (openings.some((opening) => opening.wall === wall && meets(opening.span, 0.25))) continue;
            if (taken.some((other) => meets(other, 0.75))) continue;

            const into = wall === 0 ? 1 : -1;
            const reach = [walls[wall] + into * 0.04, walls[wall] + into * Math.max(depth, 0.1)].sort((a, b) => a - b);
            if (!context.isUnoccupied(frame.rect(span, [reach[0], reach[1]]))) continue;

            taken.push(span);
            // Nothing else may be set down across from it later and close the way.
            context.placement.reserve(frame.rect([span[0] - 0.4, span[1] + 0.4], walls));
            return {
                along,
                into,
                place: (out, turns = frame.facingAcross(into)) => ({
                    position: frame.point(along, walls[wall] + into * out),
                    turns,
                    decay: 'whole',
                }),
            };
        }
        return undefined;
    };
};

/** Old planks nailed across a door from outside, in whatever order they came to hand. Faces +z, the door's middle at 0. */
export const drawBoards = ({ mesh }: ChunkContext, random: SeededRandom, width: number, height: number): void => {
    const long = width + 0.24;
    for (const share of [0.2, 0.42, 0.62, 0.84]) {
        if (random.chance(0.15)) continue;

        const up = height * share + random.range(-0.08, 0.08);
        const roll = random.range(-0.24, 0.24);
        const out = 0.05 + random.range(0, 0.012);
        mesh.orientedBox('plankOld', [0, up, out], [long, random.range(0.12, 0.17), 0.024], [0, 0, roll], 0.004);
        for (const side of [-1, 1])
            for (const above of [-0.03, 0.035]) {
                const aside = side * (long / 2 - 0.06);
                mesh.sphere(
                    'metalRust',
                    [
                        aside * Math.cos(roll) - above * Math.sin(roll),
                        up + aside * Math.sin(roll) + above * Math.cos(roll),
                        out + 0.012,
                    ],
                    0.008,
                    4,
                );
            }
    }
};

/** The frame of a door in a corridor's wall: its middle at 0 and the corridor towards +z. */
const doorPlacement = ({ frame, walls }: Corridor, { wall, span }: CorridorDoor): PropPlacement => ({
    position: frame.point(middleOfSpan(span), walls[wall]),
    turns: frame.facingAcross(wall === 0 ? 1 : -1),
    decay: 'whole',
});

/** The most rows of counted days there is wallpaper for over the dado. */
const mostRows = 5;

/** Days counted off in fives over a stretch of wall `width` across, the rows wandering and the last left short. Faces +z. */
const drawCountedDays = ({ mesh }: ChunkContext, random: SeededRandom, width: number, rows: number): void => {
    const step = 0.17;
    for (let row = 0; row < rows; row++) {
        const up = 1.93 - row * 0.2;
        const groups = Math.floor((width / step) * (row === rows - 1 ? random.range(0.2, 0.7) : random.range(0.85, 1)));
        for (let group = 0; group < groups; group++) {
            const left = -width / 2 + group * step + random.range(-0.012, 0.012);
            const drop = random.range(-0.015, 0.015);
            const stroke = (x: number, long: number, roll: number) =>
                mesh.orientedBox('inkBlack', [x, up + drop, 0.002], [0.007, long, 0.003], [0, 0, roll]);
            for (let mark = 0; mark < 4; mark++)
                stroke(left + mark * 0.027, random.range(0.11, 0.15), random.range(-0.12, 0.12));
            stroke(left + 0.04, 0.17, -0.95);
        }
    }
};

/** Candles stood straight on the floor in their own wax round `at`, only one of them casting much light. */
const lightCandles = (context: ChunkContext, random: SeededRandom, [x, z]: Vec2, count: number): void => {
    for (let candle = 0; candle < count; candle++) {
        const angle = (candle / count) * Math.PI * 2 + random.range(-0.4, 0.4);
        const away = candle === 0 ? 0 : random.range(0.09, 0.22);
        const foot = polar([x, z], angle, away);
        context.mesh.ellipsoid('candleWax', [foot[0], 0.004, foot[1]], [0.05, 0.007, 0.042], [0, 1, 0], angle, 8);
        drawCandle(context, [foot[0], 0.004, foot[1]], candle === 0 ? true : 'glows', random.range(0.05, 0.24));
    }
};

/** Where the ceiling has come down: a black hole in it with cables hanging out, its tiles on the floor, and water under it. */
const dropCeiling = (context: ChunkContext, random: SeededRandom, frame: AxisFrame, along: number, across: number) => {
    const { mesh, ceilingHeight } = context;
    const hole = frame.rect([along - 0.6, along + 0.6], [across - 0.3, across + 0.3]);
    mesh.level('inkBlack', hole, ceilingHeight - 0.004, 'down');
    for (let cable = random.integer(2, 4); cable > 0; cable--) {
        const [x, z] = frame.point(along + random.range(-0.5, 0.5), across + random.range(-0.22, 0.22));
        const foot = ceilingHeight - random.range(0.25, 0.75);
        mesh.tube('rubber', [x, ceilingHeight, z], [x + random.range(-0.1, 0.1), foot, z], 0.007, 4);
    }
    for (let tile = random.integer(2, 4); tile > 0; tile--) {
        const [x, z] = frame.point(along + random.range(-0.9, 0.9), across + random.range(-0.6, 0.6));
        const wide = random.pick([0.58, 0.58, 0.34]);
        mesh.orientedBox(
            'hotelStainedTile',
            [x, 0.016 + tile * 0.004, z],
            [wide, 0.018, 0.58],
            [random.range(-0.02, 0.02), random.range(0, Math.PI), random.range(-0.02, 0.02)],
        );
    }
};

type Stage = { context: ChunkContext; random: SeededRandom; corridor: Corridor; spot: ReturnType<typeof spotsIn> };

/** How each thing that can be wrong with a wing shows in its corridors; none puts up more than four lights. */
const corridorScenes: Record<HotelHorror, (stage: Stage) => void> = {
    boardedUp: ({ context, random, corridor, spot }) => {
        const sealed = random.shuffle(corridor.doors.filter((door) => door.sealed));
        for (const [index, door] of sealed.entries()) {
            if (index > 0 && random.chance(0.2)) continue;

            const width = door.span[1] - door.span[0];
            context.withFrame(doorPlacement(corridor, door), () => {
                drawBoards(context, random, width, door.height);
                if (index > 0) return;

                addGlow(context, 'signalRed', { lightPosition: [0, 0.12, 0.3], candela: 2.2 }, (slot) =>
                    context.mesh.box(slot, [-width / 2 + 0.02, 0.002, -0.02], [width / 2 - 0.02, 0.014, 0.004]),
                );
                context.addSight([0, 0], 1.2, 'dreadful');
            });
        }
        const wall = spot(1.5, 0.05);
        if (wall)
            context.withFrame(wall.place(0), () => drawCountedDays(context, random, 1.4, random.integer(4, mostRows)));
    },
    flooded: ({ context, random, corridor }) => {
        const { frame, along, walls } = corridor;
        const middle = middleOfSpan(walls);
        const half = (walls[1] - walls[0]) / 2;
        for (let at = along[0] + random.range(0, 1.2); at < along[1]; at += random.range(2.4, 3.8)) {
            const across = middle + random.range(-0.25, 0.25);
            const radii = frame.point(random.range(1.1, 1.8), half * 0.62);
            addPuddle(context, frame.point(at, across), radii, { height: 0.009 });
            if (random.chance(0.45)) dropCeiling(context, random, frame, at, across);
        }
        const [x, z] = frame.point(random.range(along[0] + 1, along[1] - 1), walls[0] + 0.4);
        addMopBucket(context, { position: [x, z], turns: frame.facingAcross(1), decay: 'whole' });
    },
    redLit: ({ context, random, corridor, spot }) => {
        const chair = spot(0.8, 0.8);
        if (chair) {
            const facing = corridor.frame.facingAcross(chair.into === 1 ? -1 : 1);
            addPlainChair(context, chair.place(0.5, facing));
            context.addSight(chair.place(0.6).position, 1.2, 'dreadful');
        }
        const wall = spot(1.2, 0.05);
        if (wall && random.chance(0.6))
            context.withFrame(wall.place(0), () => drawCountedDays(context, random, 1.1, random.integer(2, 5)));
    },
    ward: ({ context, random, corridor, spot }) => {
        for (let beds = random.integer(1, 2); beds > 0; beds--) {
            const bed = spot(2.2, 1.02);
            if (bed) addIronBed(context, bed.place(0.52, corridor.frame.facingAlong(1)), 'metalPaint', 'linen');
        }
        for (let chairs = random.integer(1, 3); chairs > 0; chairs--) {
            const chair = spot(1, 0.76);
            if (!chair) continue;

            const { position } = chair.place(0.4);
            addWheelchair(context, chair.place(0.4, corridor.frame.facingAlong(random.pick([1, -1]))));
            context.addSight(position, 1.2, 'dreadful');
        }
    },
    candlelit: ({ context, random, spot }) => {
        for (let groups = 4; groups > 0; groups--) {
            const by = spot(0.7, 0.6);
            if (by) lightCandles(context, random, by.place(0.32).position, random.integer(3, 6));
        }
    },
    sheeted: ({ context, random, corridor, spot }) => {
        const { frame, walls } = corridor;
        const reach = walls[1] - walls[0] - wayPast - 0.1;
        const top = Math.min(2.45, context.ceilingHeight - 0.2);
        let last: Spot | undefined;
        for (let sheets = random.integer(3, 4); sheets > 0; sheets--) {
            const by = spot(0.7, reach);
            if (!by) continue;

            const [near, far] = [by.place(0.03).position, by.place(reach).position];
            addHungSheet(context, near, far, top);
            const rail = by.place(walls[1] - walls[0]).position;
            context.mesh.tube('metalDark', [near[0], top + 0.012, near[1]], [rail[0], top + 0.012, rail[1]], 0.009, 5);
            last = by;
        }
        const hidden = spot(0.9, 0.8);
        if (!last || !hidden) return;

        addVeiledFigure(context, { ...hidden.place(0.42), turns: frame.facingAcross(hidden.into) }, 'linen');
        context.addSight(hidden.place(0.42).position, 1.4, 'dreadful');
    },
    audience: ({ context, random, corridor, spot }) => {
        const { frame, along } = corridor;
        const watched = random.pick([1, -1] as const);
        // The set stands as near as it can to the end they all look to, looking back at them.
        const end: Vec2 = watched === 1 ? [along[1] - 3.5, along[1]] : [along[0], along[0] + 3.5];
        const set = spot(0.7, 0.8, end);
        if (set) {
            const placement = set.place(0.42, frame.facingAlong(watched === 1 ? -1 : 1));
            addTelevision(context, placement, true);
            context.addSight(placement.position, 1.4, 'dreadful');
        }
        for (let chairs = random.integer(4, 6); chairs > 0; chairs--) {
            const chair = spot(0.6, 0.62);
            if (chair) addPlainChair(context, chair.place(0.34, frame.facingAlong(watched)));
        }
    },
    dummies: ({ context, random, corridor, spot }) => {
        const fallen = spot(1.9, 0.62);
        if (fallen) addFallenDummy(context, fallen.place(0.32));
        const count = random.integer(3, 4);
        for (let index = 0; index < count; index++) {
            const by = spot(0.75, 0.78);
            if (!by) continue;

            const facesWall = index > 0;
            const turns = corridor.frame.facingAcross((facesWall ? -by.into : by.into) as 1 | -1);
            addBrokenDummy(context, by.place(facesWall ? 0.42 : 0.5, turns));
            if (!facesWall) context.addSight(by.place(0.5).position, 1.4, 'dreadful');
        }
    },
};

/** Stages what is wrong with the wing down a corridor, drawing from `random` alone. */
export const stageCorridor = (
    context: ChunkContext,
    random: SeededRandom,
    horror: HotelHorror,
    corridor: Corridor,
): void =>
    context.withRandom(random, () =>
        // Several bodies in one corridor, with a bed and a bath behind each door, are drawn no finer than they need be.
        context.mesh.withoutRefinement(() =>
            corridorScenes[horror]({ context, random, corridor, spot: spotsIn(context, corridor, random) }),
        ),
    );

/** Stages what is wrong with the wing down the longest corridor of a floor plan. */
export const stagePlan = (context: ChunkContext, random: SeededRandom, horror: HotelHorror, plan: FloorPlan): void => {
    const corridor = corridorOfPlan(plan);
    if (corridor) stageCorridor(context, random, horror, corridor);
};

/**
 * What the chairs of a lobby have been drawn up round, at `centre`: they stand in a ring, facing in, one of them fallen over,
 * and nobody is on them. Returns whether there was floor for it.
 */
export const stageRing = (context: ChunkContext, random: SeededRandom, horror: HotelHorror, centre: Vec2): boolean => {
    const radius = 1.75;
    if (!context.placement.claim(rectAround(centre, radius + 0.4))) return false;

    const placement: PropPlacement = { position: centre, turns: 0, decay: 'whole' };
    context.withRandom(random, () => {
        const count = 9;
        const fallen = random.integer(0, count - 1);
        for (let index = 0; index < count; index++) {
            // One place is left open, as wide as a way in.
            if (index === (fallen + 4) % count) continue;

            const angle = (index / count) * Math.PI * 2;
            const position: Vec2 = [centre[0] + Math.sin(angle) * radius, centre[1] + Math.cos(angle) * radius];
            const chair: PropPlacement = { position, turns: 0, decay: 'whole', pose: { yaw: angle + Math.PI } };
            if (index === fallen) addToppledChair(context, chair);
            else addPlainChair(context, chair);
        }
        if (horror === 'audience') addTelevision(context, placement, true);
        else if (horror === 'dummies') addBrokenDummy(context, placement);
        else if (horror === 'ward') addWheelchair(context, placement);
        else if (horror === 'sheeted' || horror === 'redLit') addVeiledFigure(context, placement, 'linen');
        else lightCandles(context, random, centre, 9);
        context.addSight(centre, 2, 'dreadful');
    });
    return true;
};

/** Somebody at the desk of a reception that has nobody on it: a shop dummy, or whoever is under the sheet. */
export const staffDesk = (context: ChunkContext, random: SeededRandom, position: Vec2, turns: QuarterTurns): void =>
    context.withRandom(random, () => {
        const placement: PropPlacement = { position, turns, decay: 'whole' };
        if (random.chance(0.6)) addBrokenDummy(context, placement);
        else addVeiledFigure(context, placement, 'linen');
        context.addSight(position, 2, 'dreadful');
    });

/** What waits on the landing of each storey, one thing at `placement`, seen from the stair before anything else on that floor is. */
export const stageLanding = (
    context: ChunkContext,
    random: SeededRandom,
    horror: HotelHorror,
    placement: PropPlacement,
): void =>
    context.withRandom(random, () => {
        if (horror === 'candlelit')
            context.withFrame(placement, () => lightCandles(context, random, [0, 0], random.integer(4, 7)));
        else if (random.chance(0.25)) return;
        else if (horror === 'dummies' || horror === 'boardedUp') addBrokenDummy(context, placement);
        else if (horror === 'sheeted') addVeiledFigure(context, placement, 'linen');
        else if (horror === 'ward' || horror === 'flooded') addWheelchair(context, placement);
        else addPlainChair(context, placement);
        context.addSight(placement.position, 1.5, 'dreadful');
    });

type Room = { context: ChunkContext; random: SeededRandom; frame: StayFrame; avoid: readonly Rect[]; lights: number };

/** Claims a square of a room's open floor `half` metres each way, somewhere towards its window. */
const claimMiddle = ({ context, random, frame, avoid }: Room, half: number): Vec2 | undefined => {
    for (let attempt = 0; attempt < 14; attempt++) {
        const at = frame.point(
            random.range(half + 0.1, frame.width - half - 0.1),
            random.range(frame.depth * 0.35, frame.depth - half - 0.1),
        );
        const rect = rectAround(at, half);
        const isWay = avoid.some(
            (other) => rect.x0 < other.x1 && rect.x1 > other.x0 && rect.z0 < other.z1 && rect.z1 > other.z0,
        );
        if (!isWay && context.placement.claim(rect, { borderMargin: 0.05 })) return at;
    }
    return undefined;
};

/** Marks what stands at `at` as a thing to dread. */
const dread = (context: ChunkContext, at: Vec2): void => context.addSight(at, 1.4, 'dreadful');

/** What a guest finds staged in a room; each returns how many lights it put up. */
const roomScenes = {
    /** A chair with its face to the corner. */
    corner: ({ context, random, frame, avoid }) => {
        const wall = random.pick(['start', 'end'] as const);
        const chair = frame.against(context, wall, frame.depth - 0.5, [0.9, 0.9], 0.5, avoid);
        if (!chair) return 0;

        const [x, z] = frame.point(wall === 'start' ? -1 : 1, 1);
        const [ox, oz] = frame.point(0, 0);
        addPlainChair(context, { ...chair, turns: 0, decay: 'whole', pose: { yaw: Math.atan2(x - ox, z - oz) } });
        dread(context, chair.position);
        return 0;
    },
    /** Somebody under a sheet, in the far corner, turned to the door. */
    standing: ({ context, random, frame, avoid }) => {
        const wall = random.pick(['start', 'end'] as const);
        const figure = frame.against(context, wall, frame.depth - 0.5, [0.85, 0.85], 0.45, avoid);
        if (!figure) return 0;

        addVeiledFigure(context, { ...figure, turns: frame.turns(0, -1), decay: 'whole' }, 'linen');
        dread(context, figure.position);
        return 0;
    },
    /** A television playing to one chair, close up. */
    watching: ({ context, random, frame, avoid, lights }) => {
        const wall = random.pick(['start', 'end'] as const);
        const at = random.range(frame.depth * 0.45, frame.depth - 0.6);
        const set = frame.against(context, wall, at, [0.8, 1.7], 0.25, avoid);
        if (!set) return 0;

        addTelevision(context, { ...set, decay: 'whole' }, lights > 0);
        const sign = wall === 'start' ? 1 : -1;
        const seat = frame.point(wall === 'start' ? 1.3 : frame.width - 1.3, at);
        addPlainChair(context, { position: seat, turns: frame.turns(-sign, 0), decay: 'whole' });
        dread(context, seat);
        return lights > 0 ? 1 : 0;
    },
    /** Candles in a ring on the floor, and a child's toy or an empty chair in the middle of them. */
    vigil: (room) => {
        const { context, random, frame, lights } = room;
        const at = claimMiddle(room, 0.8);
        if (!at) return 0;

        const middle: PropPlacement = { position: at, turns: frame.turns(0, -1), decay: 'whole' };
        const thing = random.pick(['chair', 'horse', 'pram'] as const);
        if (thing === 'chair') addPlainChair(context, middle);
        else if (thing === 'horse') addRockingHorse(context, middle);
        else addPram(context, middle);
        const count = 9;
        for (let candle = 0; candle < count; candle++) {
            const angle = (candle / count) * Math.PI * 2;
            const foot = polar(at, angle, 0.72);
            const lit = lights > 0 && candle === 0;
            drawCandle(context, [foot[0], 0.006, foot[1]], lit ? true : 'glows', random.range(0.06, 0.2));
        }
        dread(context, at);
        return lights > 0 ? 1 : 0;
    },
    /** Dummies crowded at the window with their backs to it. */
    crowd: ({ context, random, frame, avoid }) => {
        const count = random.integer(2, 3);
        for (let index = 0; index < count; index++) {
            const at = random.range(0.4, frame.width - 0.4);
            const dummy = frame.against(context, 'back', at, [0.7, 0.75], 0.45, avoid);
            if (!dummy) continue;

            addBrokenDummy(context, { ...dummy, decay: 'whole' });
            dread(context, dummy.position);
        }
        return 0;
    },
    /** A wheelchair or a rocking chair drawn up to look at the bed. */
    bedside: (room) => {
        const { context, random, frame } = room;
        const at = claimMiddle(room, 0.5);
        if (!at) return 0;

        const placement: PropPlacement = { position: at, turns: frame.turns(random.pick([1, -1]), 0), decay: 'whole' };
        if (random.chance(0.5)) addWheelchair(context, placement);
        else addRockingChair(context, placement);
        dread(context, at);
        return 0;
    },
    /** Days counted off over every wall. */
    counted: ({ context, random, frame }) => {
        for (const [wall, long, position, turns] of [
            ['start', frame.depth, frame.point(0, frame.depth / 2), frame.turns(1, 0)],
            ['end', frame.depth, frame.point(frame.width, frame.depth / 2), frame.turns(-1, 0)],
        ] as const) {
            if (wall === 'end' && random.chance(0.4)) continue;

            context.withFrame({ position, turns, decay: 'whole' }, () =>
                drawCountedDays(context, random, long * 0.5, random.integer(4, mostRows)),
            );
            dread(context, position);
        }
        return 0;
    },
} satisfies Record<string, (room: Room) => number>;

/** How likely each scene is in the rooms of each kind of wing. */
const sceneOdds: Record<HotelHorror, Partial<Record<keyof typeof roomScenes, number>>> = {
    boardedUp: { counted: 4, corner: 1.5, vigil: 1 },
    flooded: { bedside: 2, corner: 1.5, standing: 1, counted: 1 },
    redLit: { corner: 3, standing: 2, vigil: 1, crowd: 1 },
    ward: { bedside: 4, counted: 1.5, standing: 1 },
    candlelit: { vigil: 5, standing: 1.5, corner: 1 },
    sheeted: { standing: 5, corner: 1 },
    audience: { watching: 5, corner: 1.5 },
    dummies: { crowd: 5, watching: 1 },
};

/** Stages something in a guest room before it is furnished, drawing from `random` alone; returns the lights it put up. */
export const stageRoom = (
    context: ChunkContext,
    random: SeededRandom,
    horror: HotelHorror,
    { frame, avoid, lights }: Pick<Room, 'frame' | 'avoid' | 'lights'>,
): number => {
    const scene = random.weighted(sceneOdds[horror] as Record<keyof typeof roomScenes, number>);
    let lit = 0;
    context.withRandom(random, () =>
        context.mesh.withoutRefinement(() => {
            lit = roomScenes[scene]({ context, random, frame, avoid, lights });
        }),
    );
    return lit;
};
