import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addTubeLight } from '../../construction/elements/lighting';
import {
    buildFloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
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
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import { oppositeSide, type Side } from '../../types/world';
import type { Archetype } from './archetype';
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
    solidSides,
} from './recipes';

const neonBehavior = (context: ChunkContext): LightBehavior =>
    context.random.chance(0.85) ? { kind: 'buzz' } : { kind: 'flicker' };

/** A straight neon tube just under the ceiling, down the frame's axis at `across`. */
const ceilingNeon = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    material: MaterialKey,
    [from, to]: Vec2 = [1.2, context.size - 1.2],
): void => {
    const y = context.ceilingHeight - 0.08;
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

/** Cabinets back to back down the axis at `across`, each pair facing out into an aisle. */
const cabinetRow = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    [from, to]: Vec2 = [2.2, context.size - 2.2],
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
                isOn: random.chance(0.85),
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

const gameHall: Archetype = {
    zone: 'arcade',
    label: 'Game hall',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const across of [4, 8, 12]) cabinetRow(context, frame, across);
        for (const across of [2, 6, 10, 14]) {
            if (random.chance(0.8)) ceilingNeon(context, frame, across, random.pick(neonColors));
        }
        for (const side of solidSides(context)) {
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
        const { rooms, frame, corridor } = cellularPlan(context, { corridorWidth: 2.8, roomLength: [3, 4.4] });
        ceilingNeon(context, frame, corridor[0] + 0.5, random.pick(neonColors));
        if (random.chance(0.6)) ceilingNeon(context, frame, corridor[1] - 0.5, random.pick(neonColors));
        for (const room of rooms) {
            const along: Vec2 = frame.axis === 'x' ? [room.rect.x0, room.rect.x1] : [room.rect.z0, room.rect.z1];
            const acrossRange: Vec2 = frame.axis === 'x' ? [room.rect.z0, room.rect.z1] : [room.rect.x0, room.rect.x1];
            const facesHigher = acrossRange[1] <= corridor[0] + 0.01;
            const wall = facesHigher ? corridor[0] + 0.09 : corridor[1] - 0.09;
            if (random.chance(0.85)) {
                const outline = signOutlines(context, [along[0] + 0.5, along[1] - 0.5], [2.65, 3.55]);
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
    locked: 0.25,
    connecting: 0.1,
};

/**
 * Shelves of prizes against the back wall, a counter before them with a way round either end: a laminate
 * one with a till at one end, a glass case of the best prizes, or a bare slab. Its free top is somewhere to
 * leave things; a stool or two stand behind.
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

    const front = random.pick(['laminate', 'laminate', 'teak', 'metalPaint', 'darkPaint'] as const);
    const style = random.weighted({ till: 3, case: 1.5, bare: 1.5 });
    const end = random.pick([-1, 1]);
    context.withFrame(counter, () => {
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
        buildFloorPlan(context, plan, { leaf: 'metalPaint', casing: 'metalDark', leafOpen: 0.85 });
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

export const arcadeArchetypes = { gameHall, neonPassage, boothHall } satisfies Record<string, Archetype>;
