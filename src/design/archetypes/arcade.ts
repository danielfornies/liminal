import type { ChunkContext } from '../../construction/ChunkContext';
import { letDaylightIn } from '../../construction/elements/backlit';
import { addNeonTube } from '../../construction/elements/fittings';
import { addGlow, addTubeLight } from '../../construction/elements/lighting';
import {
    buildFloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import {
    addAirHockeyTable,
    addBallRack,
    addBowlingLane,
    addChangeMachine,
    addClawMachine,
    addDanceMachine,
    addFoodCourtTable,
    addKaraokeBooth,
    addMedalPusher,
    addPachinkoMachine,
    addPhotoBooth,
    addPrizeCase,
    addTrayReturn,
} from '../../construction/props/arcadeProps';
import { addShelving } from '../../construction/props/basementProps';
import {
    addArcadeCabinet,
    addArcadeStool,
    addCafeChair,
    addCrateStack,
    addNewspaperBox,
    addStreetBin,
    addTrashBags,
    addVendingMachine,
    neonColors,
} from '../../construction/props/cityProps';
import { addDiningTable, addSofa, addTelevision } from '../../construction/props/homeProps';
import { addBoxStack } from '../../construction/props/officeProps';
import { addChangingCabin, addLockerBank, addWashstand } from '../../construction/props/serviceProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import { oppositeSide, type Side } from '../../types/world';
import type { Archetype } from './archetype';
import { innerRect, lowerCeiling, placeBeastIn, scatterIn } from './cityRecipes';
import { alongRoomWall, backWallOf, freeInRoom, placeHall, roomShape, roomSides } from './planRecipes';
import {
    type AxisFrame,
    alongWall,
    anyWay,
    axisFrame,
    cellularPlan,
    claimAgainstRoomWall,
    fixtureState,
    nudged,
    preferredAxis,
    randomTurns,
    solidSides,
} from './recipes';

/** How often a game floor's ceiling comes down to a hand or two over the head, the neon all but on your hair. */
const crushingOdds = 0.3;

const neonBehavior = (context: ChunkContext): LightBehavior =>
    context.random.chance(0.85) ? { kind: 'buzz' } : { kind: 'flicker' };

/** A straight neon tube just under the ceiling, down the frame's axis at `across`. */
export const ceilingNeon = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    material: MaterialKey,
    [from, to]: Vec2 = [1.2, context.size - 1.2],
): void => {
    const y = context.headroom - 0.08;
    const point = (along: number): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x, y, z];
    };
    addNeonTube(
        context,
        [point(from), point(to)],
        { material, behavior: neonBehavior(context), candela: 9, radius: 0.03 },
        [0, -0.4, 0],
    );
};

/** Cabinets back to back down the axis at `across`, each pair facing out into an aisle, `lit` of them switched on. */
export const cabinetRow = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    [from, to]: Vec2 = [2.2, context.size - 2.2],
    lit = 0.85,
): void => {
    const { random } = context;
    // Some rows are packed tight and some have been picked over, a cabinet or two gone from every few.
    const missing = random.range(0.04, 0.22);
    for (let along = from; along < to; along += 0.8) {
        for (const sign of [-1, 1] as const) {
            const center = across + sign * 0.45;
            const footprint = frame.rect(
                [along - 0.38, along + 0.38],
                sign > 0 ? [center - 0.42, center + 0.56] : [center - 0.56, center + 0.42],
            );
            if (random.chance(missing) || !context.placement.claim(footprint)) continue;

            // Back to back they have been shoved about: a few degrees off, one a little out of the row.
            const placement = nudged(
                random,
                { position: frame.point(along, center), turns: frame.facingAcross(sign) },
                0.05,
                0.03,
            );
            addArcadeCabinet(context, placement, random.pick(neonColors), {
                isOn: random.chance(lit),
                castsLight: random.chance(0.25),
            });
            if (random.chance(0.15)) stool(context, frame, along, center + sign * random.range(0.9, 1.3));
        }
    }
};

/** A stool left at a cabinet, pushed back from it and turned a little. */
const stool = (context: ChunkContext, frame: AxisFrame, along: number, across: number): void => {
    const { random } = context;
    const position = frame.point(along + random.range(-0.2, 0.2), across);
    if (!context.placement.claim(rectAround(position, 0.22))) return;

    addArcadeStool(context, {
        position,
        turns: random.pick([0, 1, 2, 3] as const),
        pose: { yaw: random.range(-0.5, 0.5) },
    });
};

/** Centres of cells `pitch` wide along a room, starting `margin` in from either end. */
const gridCentersWithin = (size: number, pitch: number, margin: number): number[] => {
    const centres: number[] = [];
    for (let at = margin; at <= size - margin + 0.01; at += pitch) centres.push(at);
    return centres;
};

/**
 * A rank of crane games against a wall, back to it, each facing out into the aisle: the front of a Japanese
 * game centre, where the prizes show from the street.
 */
const craneRank = (context: ChunkContext, side: Side): void => {
    const { random } = context;
    let placed = 0;
    alongWall(
        context,
        side,
        1.15,
        [1.1, 1.1],
        (position, turns) => {
            if (placed >= 4 || random.chance(0.12)) return;

            placed++;
            addClawMachine(context, { position, turns });
        },
        0.55,
    );
};

/** Change machines in a pair or alone against a wall, where whoever came with notes feeds them in. */
const changeCorner = (context: ChunkContext, side: Side): void => {
    const { random } = context;
    let placed = 0;
    alongWall(context, side, 1.1, [0.7, 0.6], (position, turns) => {
        if (placed >= 2 || random.chance(0.6)) return;

        placed++;
        addChangeMachine(context, nudged(random, { position, turns }, 0.03, 0.02));
    });
};

/**
 * A game centre floor: cabinets back to back in rows with a service aisle between, neon over every aisle, a
 * rank of crane games and the change machines against a wall, and a drinks machine or two.
 */
const gameHall: Archetype = {
    zone: 'arcade',
    label: 'Game hall',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        lowerCeiling(context, context.ceilingHeight, crushingOdds);
        const frame = axisFrame(preferredAxis(context));
        for (const across of [4.8, 8.8, 12.8]) cabinetRow(context, frame, across);
        for (const across of [2.8, 6.8, 10.8, 14.8]) {
            if (random.chance(0.8)) ceilingNeon(context, frame, across, random.pick(neonColors));
        }
        const walls = random.shuffle([...solidSides(context)]);
        const [craneWall, changeWall] = walls;
        if (craneWall) craneRank(context, craneWall);
        if (changeWall) changeCorner(context, changeWall);
        for (const side of walls) {
            alongWall(context, side, 3.2, [0.9, 0.8], (position, turns) => {
                const placement = nudged(random, { position, turns }, 0.06, 0.05);
                const kind = random.weighted({ vending: 4, news: 0.6, streetBin: 0.8, crates: 0.5, none: 4 });
                if (kind === 'vending')
                    addVendingMachine(
                        context,
                        placement,
                        random.pick(['plasticRed', 'metalPaint', 'plasticYellow', 'paintGreen'] as const),
                    );
                else if (kind === 'news') addNewspaperBox(context, placement);
                else if (kind === 'streetBin') addStreetBin(context, placement);
                else if (kind === 'crates') addCrateStack(context, placement);
            });
        }
        if (random.chance(0.5)) context.mesh.level('fabricDark', frame.rect([1.5, size - 1.5], [2.8, 13.2]), 0.005);
    },
};

/** A neon outline on a wall plane: points given as `(along, height)` and turned into chunk space. */
const neonSign = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    outline: Vec2[],
    options: { material: MaterialKey; closed: boolean; towards: 1 | -1 },
): void => {
    const points = outline.map(([along, height]): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x, height, z];
    });
    const [ox, oz] = frame.point(0, options.towards * 0.6);
    const [bx, bz] = frame.point(0, 0);
    addNeonTube(
        context,
        points,
        { material: options.material, closed: options.closed, behavior: neonBehavior(context), candela: 4 },
        [ox - bx, -0.3, oz - bz],
    );
};

/** Shapes a shop sign may take, fitted into `[start, end]` along and `[bottom, top]` high. */
const signOutlines = (
    context: ChunkContext,
    [start, end]: Vec2,
    [bottom, top]: Vec2,
): { points: Vec2[]; closed: boolean } => {
    const shape = context.random.integer(0, 2);
    if (shape === 0)
        return {
            points: [
                [start, bottom],
                [end, bottom],
                [end, top],
                [start, top],
            ],
            closed: true,
        };
    if (shape === 1) {
        const teeth = Math.max(3, Math.round((end - start) / 0.35));
        return {
            points: Array.from(
                { length: teeth + 1 },
                (_, index): Vec2 => [start + ((end - start) * index) / teeth, index % 2 ? top : bottom],
            ),
            closed: false,
        };
    }
    const middle = (start + end) / 2;
    const radius = (top - bottom) / 2;
    return {
        points: Array.from({ length: 14 }, (_, index): Vec2 => {
            const angle = (index / 14) * Math.PI * 2;
            return [middle + Math.cos(angle) * radius * 1.3, (top + bottom) / 2 + Math.sin(angle) * radius];
        }),
        closed: true,
    };
};

/** What a shop still holds: a drinks machine, a pair of cabinets against its back wall, a stool, or nothing. */
const stockShop = (context: ChunkContext, room: Rect, back: Side): void => {
    const { random } = context;
    const contents = random.integer(0, 4);
    if (contents === 0) {
        const spot = claimAgainstRoomWall(context, room, back, [0.9, 0.8], 0.45);
        if (spot) addVendingMachine(context, spot, random.pick(['plasticRed', 'metalPaint', 'plasticYellow'] as const));
    } else if (contents < 3) {
        for (const offset of [-0.45, 0.45]) {
            const spot = claimAgainstRoomWall(context, room, back, [0.76, 1], 0.45, offset);
            if (spot) addArcadeCabinet(context, spot, random.pick(neonColors), { castsLight: offset > 0 });
        }
        const seat = claimAgainstRoomWall(context, room, back, [0.4, 0.4], 1.4, random.range(-0.6, 0.6));
        if (seat && random.chance(0.4)) addArcadeStool(context, nudged(random, seat, 0.5));
    } else if (contents === 3) {
        const spot = claimAgainstRoomWall(context, room, back, [1, 0.8], 0.45, random.range(-0.5, 0.5));
        if (spot) addCrateStack(context, nudged(random, spot, 0.1, 0.05));
    }
};

const neonPassage: Archetype = {
    zone: 'arcade',
    label: 'Neon passage',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { random } = context;
        lowerCeiling(context, context.ceilingHeight, crushingOdds);
        const { rooms, frame, corridor } = cellularPlan(context, { corridorWidth: 2.8, roomLength: [3, 4.4] });
        // Over the shop fronts if the room is tall enough, squeezed into the strip over their doors if not.
        const signTop = Math.min(3.55, context.headroom - 0.1);
        const signs: Vec2 = [Math.min(2.65, signTop - 0.2), signTop];
        ceilingNeon(context, frame, corridor[0] + 0.5, random.pick(neonColors));
        if (random.chance(0.6)) ceilingNeon(context, frame, corridor[1] - 0.5, random.pick(neonColors));
        for (const room of rooms) {
            const along: Vec2 = frame.axis === 'x' ? [room.rect.x0, room.rect.x1] : [room.rect.z0, room.rect.z1];
            const acrossRange: Vec2 = frame.axis === 'x' ? [room.rect.z0, room.rect.z1] : [room.rect.x0, room.rect.x1];
            const facesHigher = acrossRange[1] <= corridor[0] + 0.01;
            const wall = facesHigher ? corridor[0] + 0.09 : corridor[1] - 0.09;
            if (random.chance(0.85)) {
                const outline = signOutlines(context, [along[0] + 0.5, along[1] - 0.5], signs);
                neonSign(context, frame, wall, outline.points, {
                    material: random.pick(neonColors),
                    closed: outline.closed,
                    towards: facesHigher ? 1 : -1,
                });
            }
            const back = frame.acrossSides[facesHigher ? 0 : 1];
            stockShop(context, room.rect, back);
        }
    },
};

/** Rooms off the game floor: booths, the prize counter, the toilets, the staff room. */
const boothPlan: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [1.8, 2.2],
    roomWidth: [2.6, 5],
    roomDepth: 4.5,
    hall: 0.05,
    door: { width: 1, height: 2.2 },
    locked: 0.1,
    connecting: 0.1,
};

/** What stands on a service counter: a till at one end, a glass case of the best things, or a bare slab. */
type CounterStyle = 'till' | 'case' | 'bare';

/**
 * A service counter `length` long, its front to +z and a way round either end: laminate or paint below, a
 * white top, and a till, a glass case or nothing on it. A prize redemption desk, a shoe hire, a food stall.
 */
const serviceCounter = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    style: CounterStyle = context.random.weighted({ till: 3, case: 1.5, bare: 1.5 }),
): void => {
    const { random } = context;
    const front = random.pick(['laminate', 'laminate', 'teak', 'metalPaint', 'darkPaint'] as const);
    const end = random.pick([-1, 1]);
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box(front, [-length / 2, 0, -0.3], [length / 2, 1, 0.3], ['bottom']);
        mesh.box('plasticWhite', [-length / 2 - 0.02, 1, -0.32], [length / 2 + 0.02, 1.04, 0.32]);
        if (style === 'till') {
            mesh.roundedBox(
                'metalDark',
                [end * (length / 2 - 0.35) - 0.2, 1.04, -0.2],
                [end * (length / 2 - 0.35) + 0.2, 1.2, 0.15],
                0.02,
                1,
            );
            mesh.box(
                'screen',
                [end * (length / 2 - 0.35) - 0.1, 1.2, -0.08],
                [end * (length / 2 - 0.35) + 0.1, 1.3, -0.06],
            );
            context.addSurface(
                {
                    x0: end > 0 ? -length / 2 + 0.1 : -length / 2 + 0.8,
                    z0: -0.28,
                    x1: end > 0 ? length / 2 - 0.8 : length / 2 - 0.1,
                    z1: 0.28,
                },
                1.04,
                'counter',
            );
        } else if (style === 'case') {
            mesh.box('glass', [-length / 2 + 0.1, 1.04, -0.25], [length / 2 - 0.1, 1.3, 0.25]);
            mesh.box('metalDark', [-length / 2 + 0.1, 1.3, -0.25], [length / 2 - 0.1, 1.32, 0.25]);
            for (let prize = 0; prize < 4; prize++)
                mesh.sphere(
                    random.pick(['plasticRed', 'plasticYellow', 'neonPink', 'plasticWhite'] as const),
                    [-length / 2 + 0.4 + prize * ((length - 0.8) / 3), 1.12, 0],
                    0.08,
                    6,
                );
        } else
            context.addSurface({ x0: -length / 2 + 0.1, z0: -0.28, x1: length / 2 - 0.1, z1: 0.28 }, 1.04, 'counter');
        context.addBoxCollider({ x0: -length / 2, z0: -0.3, x1: length / 2, z1: 0.3 });
    });
};

/**
 * A prize redemption desk: shelves of prizes against the back wall to the ceiling, a counter before them with
 * a way round either end, and a stool or two behind.
 */
const prizeCounter = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const width =
        back === 'n' || back === 's' ? room.interior.x1 - room.interior.x0 : room.interior.z1 - room.interior.z0;
    const shelf = claimAgainstRoomWall(context, room.rect, back, [Math.min(3, width - 0.6), 0.6], 0.3);
    if (shelf) addShelving(context, shelf, Math.min(3, width - 0.6), 2.2);
    const length = width - 2.6;
    const counter = length >= 1.2 && claimAgainstRoomWall(context, room.rect, back, [length, 0.6], 1.7);
    if (!counter) return;

    serviceCounter(context, counter, length);
    if (random.chance(0.5)) {
        const behind = claimAgainstRoomWall(context, room.rect, back, [0.4, 0.4], 0.95, random.range(-0.6, 0.6));
        if (behind) addArcadeStool(context, nudged(random, behind, 0.6));
    }
};

/** A sofa against the back wall, a television facing it, the song never chosen. */
const karaokeBooth = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const sofa = claimAgainstRoomWall(context, room.rect, back, [2, 0.9], 0.45, random.range(-0.3, 0.3));
    if (sofa) addSofa(context, nudged(random, sofa, 0.05, 0.04), random.pick(['velvet', 'fabricDark'] as const), 2);
    const centre = roomCentre(room);
    if (
        random.chance(0.55) &&
        freeInRoom(room, centre, [0.6, 0.6]) &&
        context.placement.claim(rectAround(centre, 0.45))
    )
        context.withFrame(nudged(random, { position: centre, turns: 0 }, 0.4), () => {
            context.mesh.roundedBox('laminate', [-0.35, 0.36, -0.3], [0.35, 0.4, 0.3], 0.01, 1);
            for (const [x, z] of [
                [-0.3, -0.25],
                [0.3, -0.25],
                [-0.3, 0.25],
                [0.3, 0.25],
            ])
                context.mesh.cylinder('metalDark', [x, z], 0.02, [0, 0.36], { segments: 5 });
            context.addBoxCollider({ x0: -0.35, z0: -0.3, x1: 0.35, z1: 0.3 });
            context.addSurface({ x0: -0.3, z0: -0.25, x1: 0.3, z1: 0.25 }, 0.4, 'table');
        });
    for (const side of [oppositeSide[back], ...roomSides(room).long.filter((each) => each !== back)]) {
        const screen = claimAgainstRoomWall(context, room.rect, side, [0.8, 0.5], 0.3, random.range(-0.5, 0.5));
        if (!screen) continue;
        addTelevision(context, screen, random.chance(0.6));
        return;
    }
};

/** Cubicles down one long wall, a row of basins down the other. */
const toilets = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const [cubicles, basins] = random.shuffle([...roomSides(room).long]);
    alongRoomWall(context, room, cubicles, 1.1, [1.1, 1.3], (placement) => addChangingCabin(context, placement), 0);
    const length = Math.min(3, roomShape(room).long - 1.4);
    const stand = roomShape(room).short >= 2.9 && claimAgainstRoomWall(context, room.rect, basins, [length, 0.6], 0);
    if (stand) addWashstand(context, stand, length);
};

/** Lockers, a table, a drinks machine: where whoever worked here took their break. */
const staffRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const lockers = claimAgainstRoomWall(context, room.rect, back, [1.6, 0.5], 0.5, random.range(-0.5, 0.5));
    if (lockers) addLockerBank(context, lockers, 1.6);
    const side = random.pick(roomSides(room).long.filter((each) => each !== back));
    const machine = side && claimAgainstRoomWall(context, room.rect, side, [0.9, 0.8], 0.45, random.range(-0.8, 0.8));
    if (machine) addVendingMachine(context, machine, random.pick(['plasticRed', 'metalPaint'] as const));
    const centre = roomCentre(room);
    const alongX = roomShape(room).axis === 'x';
    if (freeInRoom(room, centre, alongX ? [1, 0.9] : [0.9, 1]) && context.placement.claim(rectAround(centre, 0.9)))
        addDiningTable(context, nudged(random, { position: centre, turns: alongX ? 0 : 1 }, 0.15), {
            seats: random.integer(1, 3),
            material: random.pick(['laminate', 'laminate', 'teak', 'metalPaint'] as const),
        });
};

/** Boxes of spare parts and tokens stacked about a store. */
const arcadeStore = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    for (let attempt = 0; attempt < 5; attempt++) {
        const at: Vec2 = [
            random.range(interior.x0 + 0.8, interior.x1 - 0.8),
            random.range(interior.z0 + 0.8, interior.z1 - 0.8),
        ];
        if (freeInRoom(room, at, [0.75, 0.75]) && context.placement.claim(rectAround(at, 0.35)))
            addBoxStack(context, anyWay(random, at));
    }
    const extras = random.integer(0, 3);
    for (let attempt = 0, placed = 0; attempt < 5 && placed < extras; attempt++) {
        const at: Vec2 = [
            random.range(interior.x0 + 0.9, interior.x1 - 0.9),
            random.range(interior.z0 + 0.9, interior.z1 - 0.9),
        ];
        if (!freeInRoom(room, at, [0.9, 0.9]) || !context.placement.claim(rectAround(at, 0.55))) continue;
        const kind = random.pick(['crates', 'bags', 'chair', 'stool'] as const);
        if (kind === 'crates') addCrateStack(context, anyWay(random, at));
        else if (kind === 'bags') addTrashBags(context, anyWay(random, at));
        else if (kind === 'chair') addCafeChair(context, anyWay(random, at));
        else addArcadeStool(context, anyWay(random, at));
        placed++;
    }
};

type BoothKind = 'prizes' | 'karaoke' | 'toilets' | 'staff' | 'cabinets' | 'store';

/** One room off the game floor, lit by a tube of its own, or not. */
const furnishBooth = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { short, long, axis } = roomShape(room);
    const kind = random.weighted<BoothKind>({
        prizes: short >= 2.8 && long >= 3.6 ? 2 : 0,
        karaoke: short >= 2.4 ? 2.5 : 0,
        toilets: long >= 3.2 ? 1.2 : 0,
        staff: 1,
        cabinets: 2,
        store: 1,
    });
    if (kind === 'prizes') prizeCounter(context, room);
    else if (kind === 'karaoke') karaokeBooth(context, room);
    else if (kind === 'toilets') toilets(context, room);
    else if (kind === 'staff') staffRoom(context, room);
    else if (kind === 'cabinets') stockShop(context, room.rect, backWallOf(room));
    else arcadeStore(context, room);
    if (kind === 'karaoke' || kind === 'cabinets')
        ceilingNeon(
            context,
            axisFrame(axis),
            axis === 'x' ? roomCentre(room)[1] : roomCentre(room)[0],
            random.pick(neonColors),
            axis === 'x'
                ? [room.interior.x0 + 0.6, room.interior.x1 - 0.6]
                : [room.interior.z0 + 0.6, room.interior.z1 - 0.6],
        );
    else if (random.chance(0.75))
        addTubeLight(context, roomCentre(room), axis, fixtureState(random, { flickering: 0.25, dead: 0.2 }));
};

/**
 * A game floor down part of the chunk, rows of cabinets under neon, and off it booths behind doors:
 * karaoke, the prize counter, the toilets, the staff room, a few more cabinets in a room of their own.
 */
const boothHall: Archetype = {
    zone: 'arcade',
    label: 'Game floor with booths',
    weight: 3,
    build: (context) => {
        const { random } = context;
        const { frame, along, across, rect } = placeHall(context, [7, 10]);
        const plan = layFloorPlan(context, boothPlan, { halls: [rect] });
        buildFloorPlan(context, plan, { leaf: 'metal', casing: 'metalDark', leafOpen: 0.85 });
        const [a0, a1] = along;
        const [c0, c1] = across;
        // Rows of cabinets two metres deep, 3.6 apart, an aisle at least 1.6 wide between the outer ones and the walls.
        const pitch = 3.6;
        const rows = Math.max(1, Math.floor((c1 - c0 - 5.2) / pitch) + 1);
        const first = (c0 + c1) / 2 - ((rows - 1) * pitch) / 2;
        for (let row = 0; row < rows; row++) cabinetRow(context, frame, first + row * pitch, [a0 + 2, a1 - 2]);
        for (let aisle = 0; aisle <= rows; aisle++) {
            const at = first + (aisle - 0.5) * pitch;
            if (at > c0 + 0.8 && at < c1 - 0.8 && random.chance(0.85))
                ceilingNeon(context, frame, at, random.pick(neonColors), [a0 + 1.2, a1 - 1.2]);
        }
        if (random.chance(0.5)) context.mesh.level('fabricDark', frame.rect([a0 + 1, a1 - 1], [c0 + 1, c1 - 1]), 0.005);
        for (const room of openRooms(plan)) furnishBooth(context, room);
    },
};

/** A strip of glowing glass block let into the walls of a room that has outside ones, with odds. */
const blockLight = (context: ChunkContext, odds: number): void => {
    if (!context.random.chance(odds)) return;

    letDaylightIn(context, context.random, {
        glass: context.random.pick(['backlitGlassBlock', 'backlitGlassBlock', 'backlitReeded', 'backlitMilk'] as const),
        layout: context.random.pick(['squares', 'clerestory', 'ribbon'] as const),
        frame: 'metalDark',
        walls: 1,
        strength: 0.8,
    });
};

/** Where the lanes of a bowling alley lie across the room: pairs a ball return apart, aisles between the pairs. */
const laneCentres = (size: number, lanes: number): number[] => {
    const [inside, between] = [1.55, 2.3];
    const pairs = lanes / 2;
    return Array.from({ length: lanes }, (_, lane) => {
        const pair = Math.floor(lane / 2);
        const middle = size / 2 + (pair - (pairs - 1) / 2) * (inside + between);
        return middle + (lane % 2 ? inside / 2 : -inside / 2);
    });
};

/** A scoring monitor hung from the ceiling over a pair of lanes, a screen of glyphs on each face. */
const scoreMonitor = (context: ChunkContext, position: Vec2, turns: PropPlacement['turns']): void => {
    const top = Math.min(2.5, context.headroom - 0.3);
    context.withFrame({ position, turns }, () => {
        const { mesh } = context;
        mesh.tube('metalDark', [0, top + 0.5, 0], [0, context.headroom, 0], 0.02, 5);
        mesh.roundedBox('metalDark', [-0.5, top - 0.1, -0.1], [0.5, top + 0.5, 0.1], 0.02, 1);
        addGlow(
            context,
            'screenGlow',
            { behavior: { kind: 'buzz' }, lightPosition: [0, top + 0.2, 0.5], candela: 3 },
            (slot) => mesh.box(slot, [-0.44, top - 0.04, 0.1], [0.44, top + 0.44, 0.12]),
        );
    });
};

/**
 * A bowling centre as the real ones are laid: lanes in pairs a ball return apart, the approach in carpet
 * before the foul lines, a settee area behind it with a bench to every pair under hung scoring monitors,
 * a shoe-hire counter on the wall, and the pinsetters' masking unit across the far ends over the pin decks.
 */
const bowlingAlley: Archetype = {
    zone: 'arcade',
    label: 'Bowling alley',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const lanes = random.pick([4, 6]);
        const centres = laneCentres(size, lanes);
        const [first, last] = [centres[0] ?? size / 2, centres[lanes - 1] ?? size / 2];
        const start = 5.6;
        const length = 7;
        context.mesh.level('arcadeCarpetChecker', frame.rect([3.9, start], [first - 1, last + 1]), 0.004);
        for (const across of centres) {
            context.placement.reserve(frame.rect([start, start + length + 0.7], [across - 0.8, across + 0.8]));
            addBowlingLane(context, { position: frame.point(start, across), turns: frame.facingAlong(1) }, length);
            ceilingNeon(context, frame, across, random.pick(neonColors), [start, start + length]);
        }
        const top = context.headroom - 0.05;
        const masking = frame.rect([start + length - 0.2, start + length + 0.7], [first - 0.9, last + 0.9]);
        context.mesh.box('metalPaint', [masking.x0, top - 0.75, masking.z0], [masking.x1, top, masking.z1]);
        for (let pair = 0; pair < lanes / 2; pair++) {
            const across = ((centres[pair * 2] ?? 0) + (centres[pair * 2 + 1] ?? 0)) / 2;
            const bench = frame.point(3.5, across);
            if (context.placement.claim(frame.rect([3.0, 4.0], [across - 1.2, across + 1.2])))
                addSofa(
                    context,
                    { position: bench, turns: frame.facingAlong(1) },
                    random.pick(['velvet', 'fabricDark'] as const),
                    2.4,
                );
            const rack = frame.point(start - 0.4, across);
            if (context.placement.claim(frame.rect([start - 0.7, start - 0.1], [across - 0.5, across + 0.5])))
                addBallRack(context, { position: rack, turns: frame.facingAlong(-1) }, 1);
            scoreMonitor(context, frame.point(start - 1.8, across), frame.facingAlong(-1));
        }
        const wall = frame.startSide;
        const room = rectOf(0, 0, size, size);
        const offset = random.pick([-4, 4]);
        const shelf = claimAgainstRoomWall(context, room, wall, [2.4, 0.6], 0.3, offset);
        const counter = shelf && claimAgainstRoomWall(context, room, wall, [2.4, 0.6], 1.5, offset);
        if (shelf && counter) {
            addShelving(context, shelf, 2.4, 2.2);
            serviceCounter(context, counter, 2.4, 'till');
        }
        blockLight(context, 0.35);
    },
};

/**
 * A pachinko hall: long islands of machines back to back under a roar no one is making, a stool at almost every
 * one, boxes of balls stacked at the island ends, an aisle of checkered carpet between, change machines and the
 * prize exchange along the walls. In the dream most of the machines have gone soft, or stretched, or been cut
 * into slabs, all alike, with a few still whole among them.
 */
const pachinkoHall: Archetype = {
    zone: 'arcade',
    label: 'Pachinko hall',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        lowerCeiling(context, context.ceilingHeight, crushingOdds);
        const frame = axisFrame(preferredAxis(context));
        const decay = random.chance(0.18) ? randomPropDecay(random) : undefined;
        const islands = decay ? [8] : [3.6, 8, 12.4];
        context.mesh.level('arcadeCarpetChecker', frame.rect([1.4, size - 1.4], [1.4, size - 1.4]), 0.004);
        let lit = 0;
        for (const across of islands)
            for (let along = 3; along < size - 2.6; along += 0.9) {
                for (const sign of [-1, 1] as const) {
                    const center = across + sign * 0.3;
                    if (
                        random.chance(0.1) ||
                        !context.placement.claim(frame.rect([along - 0.3, along + 0.3], [center - 0.3, center + 0.3]))
                    )
                        continue;

                    const lights = lit < 5 && random.chance(0.15);
                    if (lights) lit++;
                    // The dream gets at most of the row, not every machine in it.
                    const decayed = decay && random.chance(0.75);
                    addPachinkoMachine(
                        context,
                        {
                            position: frame.point(along, center),
                            turns: frame.facingAcross(-sign as 1 | -1),
                            ...(decayed ? { decay } : {}),
                        },
                        lights,
                    );
                    const stool = frame.point(along, center - sign * 0.95);
                    if (random.chance(0.88) && context.placement.claim(rectAround(stool, 0.22)))
                        addArcadeStool(context, {
                            position: stool,
                            turns: randomTurns(random),
                            pose: { yaw: random.range(-0.4, 0.4) },
                        });
                }
            }
        for (const across of islands) {
            const boxes = frame.point(2.2, across);
            if (context.placement.claim(rectAround(boxes, 0.4))) addBoxStack(context, anyWay(random, boxes));
        }
        const [exchangeWall, changeWall] = random.shuffle([...solidSides(context)]);
        if (exchangeWall) {
            const exchange = claimAgainstRoomWall(context, rectOf(0, 0, size, size), exchangeWall, [3, 1.1], 0.55);
            if (exchange) addPrizeCase(context, exchange, 3);
        }
        if (changeWall) changeCorner(context, changeWall);
        for (const across of decay ? [2.2, 8, 13.8] : [1.6, 6, 10.2, 14.4])
            if (random.chance(0.7)) ceilingNeon(context, frame, across, random.pick(neonColors));
        blockLight(context, 0.15);
    },
};

/**
 * A food stall: a counter with a steel splashback behind it and a lit menu of glyphs above, a queue's width from
 * the tables.
 */
const foodStall = (context: ChunkContext, placement: PropPlacement): void => {
    const { random } = context;
    serviceCounter(context, placement, 2.4, random.pick(['till', 'till', 'case'] as const));
    const top = Math.min(2.6, context.headroom - 0.1);
    context.withFrame(placement, () => {
        const { mesh } = context;
        addGlow(
            context,
            random.pick(neonColors),
            { behavior: { kind: 'buzz' }, lightPosition: [0, top - 0.2, -1.2], candela: 3 },
            (slot) => mesh.box(slot, [-1.1, top - 0.45, -1.46], [1.1, top, -1.44]),
        );
        mesh.box('metalPaint', [-1.2, 0.9, -1.5], [1.2, top - 0.45, -1.46]);
        mesh.box('chrome', [-1.2, 0.88, -1.5], [1.2, 0.92, -1.2]);
    });
};

/**
 * A food court under a sagging ceiling: stalls along the walls, each a counter under a lit menu of glyphs, a
 * grid of tables with stools fixed to them between, a tray return and bins by a wall. Daylight comes through
 * blocks of milky glass.
 */
const foodCourt: Archetype = {
    zone: 'arcade',
    label: 'Food court',
    weight: 1.8,
    build: (context) => {
        const { random, size } = context;
        lowerCeiling(context, context.ceilingHeight, crushingOdds);
        blockLight(context, 1);
        const frame = axisFrame(preferredAxis(context));
        const columns = gridCentersWithin(size, 3.2, 3.2);
        for (const along of columns)
            for (const across of [4.8, 8, 11.2]) {
                const position = frame.point(along, across);
                if (random.chance(0.12) || !context.placement.claim(rectAround(position, 1.0))) continue;

                addFoodCourtTable(context, { position, turns: randomTurns(random) });
            }
        const walls = solidSides(context);
        for (const side of walls) {
            alongWall(
                context,
                side,
                3.2,
                [2.6, 1.8],
                (position, turns) => {
                    const kind = random.weighted({ stall: 5, vending: 1.5, crates: 0.5, bin: 1 });
                    const placement = nudged(random, { position, turns }, 0.04, 0.04);
                    if (kind === 'stall') foodStall(context, placement);
                    else if (kind === 'vending')
                        addVendingMachine(
                            context,
                            placement,
                            random.pick(['plasticRed', 'metalPaint', 'plasticYellow'] as const),
                        );
                    else if (kind === 'crates') addCrateStack(context, placement);
                    else addStreetBin(context, placement);
                },
                1.5,
            );
            neonStrip(context, side);
        }
        const returnWall = random.pick(walls);
        if (returnWall) {
            const spot = claimAgainstRoomWall(
                context,
                rectOf(0, 0, size, size),
                returnWall,
                [0.7, 0.6],
                0.35,
                random.range(-5, 5),
            );
            if (spot) addTrayReturn(context, spot);
        }
        if (random.chance(0.3) && context.headroom > 3.5) placeBeastIn(context, innerRect(context, 4));
        ceilingNeon(context, frame, size / 2, random.pick(neonColors));
    },
};

/** A neon tube run along the wall at `side`, near the ceiling, in one colour. */
const neonStrip = (context: ChunkContext, side: Side): void => {
    const frame = axisFrame(side === 'n' || side === 's' ? 'x' : 'z');
    const across = side === 'n' || side === 'w' ? 0.4 : context.size - 0.4;
    ceilingNeon(context, frame, across, context.random.pick(neonColors), [1.5, context.size - 1.5]);
};

/**
 * A karaoke floor as the real ones are planned: ranks of booths back to back, each rank's doors on a carpeted
 * corridor of its own, a neon strip over every corridor, reception at one end and a drinks machine at the
 * other, a photo booth at the end of the middle way with its curtain drawn and two feet beneath it.
 */
const karaokeRow: Archetype = {
    zone: 'arcade',
    label: 'Karaoke booths',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        // Inner ranks face the middle corridor, outer ranks the corridors along the walls.
        const ranks = [
            { across: middle - 2.5, facing: 1 },
            { across: middle + 2.5, facing: -1 },
            { across: middle - 4.5, facing: -1 },
            { across: middle + 4.5, facing: 1 },
        ] as const;
        for (const [from, to] of [
            [middle - 1.5, middle + 1.5],
            [0.2, middle - 5.5],
            [middle + 5.5, size - 0.2],
        ])
            context.mesh.level('arcadeCarpetChecker', frame.rect([1, size - 1], [from ?? 0, to ?? 0]), 0.004);
        for (const { across, facing } of ranks)
            for (let along = 3.4; along < size - 2.4; along += 2.5) {
                if (
                    random.chance(0.1) ||
                    !context.placement.claim(frame.rect([along - 1.2, along + 1.2], [across - 1.0, across + 1.0]), {
                        borderMargin: 0.2,
                    })
                )
                    continue;

                addKaraokeBooth(context, { position: frame.point(along, across), turns: frame.facingAcross(facing) });
            }
        const end = frame.point(size - 1.6, middle);
        if (context.placement.claim(rectAround(end, 0.7)))
            addPhotoBooth(context, { position: end, turns: frame.facingAlong(-1) });
        const room = rectOf(0, 0, size, size);
        const desk = claimAgainstRoomWall(context, room, frame.startSide, [2.6, 0.6], 1.3, random.range(-3, 3));
        if (desk) serviceCounter(context, desk, 2.6, 'till');
        const drinks = claimAgainstRoomWall(context, room, frame.endSide, [0.9, 0.8], 0.45, random.pick([-4, 4]));
        if (drinks)
            addVendingMachine(context, drinks, random.pick(['plasticRed', 'metalPaint', 'plasticYellow'] as const));
        for (const across of [middle, 2.2, size - 2.2]) ceilingNeon(context, frame, across, random.pick(neonColors));
        for (const side of solidSides(context)) neonStrip(context, side);
        blockLight(context, 0.15);
    },
};

/**
 * A games annex: claw machines in a row with their plush heaped inside, air hockey tables mid-game, medal
 * pushers and a dance machine in the corners, carpet gone grey where feet have been. A strip of glass block lets in the day.
 */
const gamesAnnex: Archetype = {
    zone: 'arcade',
    label: 'Games annex',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        lowerCeiling(context, context.ceilingHeight, crushingOdds);
        blockLight(context, 0.5);
        const frame = axisFrame(preferredAxis(context));
        context.mesh.level('arcadeCarpetChecker', frame.rect([1.4, size - 1.4], [1.4, size - 1.4]), 0.004);
        let clawLights = 0;
        for (let along = 2.8; along < size - 2; along += 1.4)
            for (const across of [3.2, 12.8]) {
                const position = frame.point(along, across);
                if (random.chance(0.15) || !context.placement.claim(rectAround(position, 0.55))) continue;

                if (clawLights < 4) clawLights++;
                addClawMachine(context, { position, turns: frame.facingAcross(across < size / 2 ? 1 : -1) });
            }
        for (const along of [4.6, 8, 11.4]) {
            const position = frame.point(along, size / 2);
            if (
                context.placement.claim(frame.rect([along - 0.7, along + 0.7], [size / 2 - 1.3, size / 2 + 1.3]), {
                    borderMargin: 0.4,
                })
            )
                addAirHockeyTable(context, { position, turns: frame.facingAcross(1) });
        }
        for (const along of [3.4, 12.6]) {
            const position = frame.point(along, size / 2 + 3.4);
            if (context.placement.claim(rectAround(position, 0.9)))
                addMedalPusher(context, { position, turns: frame.facingAcross(-1) });
        }
        scatterIn(context, innerRect(context, 2), 1, 1.1, (position) =>
            addDanceMachine(context, { position, turns: randomTurns(random) }),
        );
        for (const across of [2, 14]) ceilingNeon(context, frame, across, random.pick(neonColors));
    },
};

export const arcadeArchetypes = {
    gameHall,
    neonPassage,
    boothHall,
    bowlingAlley,
    pachinkoHall,
    foodCourt,
    karaokeRow,
    gamesAnnex,
} satisfies Record<string, Archetype>;
