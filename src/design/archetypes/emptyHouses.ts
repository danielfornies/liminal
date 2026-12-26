import type { ChunkContext } from '../../construction/ChunkContext';
import { otherAxis } from '../../construction/edgeFrame';
import { addRailing } from '../../construction/elements/fittings';
import { addBulb, addPendant } from '../../construction/elements/lighting';
import { addFlight, stepCount } from '../../construction/elements/stairs';
import { addTree } from '../../construction/props/forestProps';
import { addArmchair } from '../../construction/props/grandProps';
import { addDustSheet } from '../../construction/props/guestProps';
import { addFireplace } from '../../construction/props/homeFurniture';
import { addDiningTable, addIronBed, addTelevision } from '../../construction/props/homeProps';
import { addStoneSink } from '../../construction/props/houseProps';
import { addKitchenette } from '../../construction/props/officeProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import {
    addGardenWindow,
    buildHouseWall,
    gardenSides,
    type HouseWay,
    houseWallHalf,
    isBesideWay,
    letGrassIn,
    paperEdge,
    throughAxis,
} from './emptyHouseKit';
import { buildAlong, hollowHouse, housePlan, lightPassages, sinkHouseStair } from './flatKit';
import { buildStairHall } from './levels';
import { corridorSoffit } from './planRecipes';
import { type AxisFrame, axisFrame, twinsIn } from './recipes';

/**
 * The houses the back gardens belong to, empty for years. Each room is a stretch of a terrace, with the day coming in at
 * its garden ends, and each is one idea: the same house over and over, a house the sky has got into.
 */

/** The papers of the terrace, from the first household to the last. */
const papers = ['bedroomWallpaperWorn', 'paperRose', 'paperOchre', 'paperBlue', 'paperOlive'] as const;

// ── the same house three times ────────────────────────────────────────────────

/** How far gone a house is: as if they left it yesterday, put under dust sheets, or let go to the garden. */
const states = ['left', 'sheeted', 'grown'] as const;
type HouseState = (typeof states)[number];

/** Three houses to a chunk: how wide each is, where a doorway goes through all its walls, and the hole to next door. */
const terrace = { count: 3, wide: 16 / 3, doorway: [3.55, 4.5], hole: [1.5, 2.95] } as const;

/** Where the walls between front room, back room and kitchen stand: the same in every house, and clear of every way in at the side. */
const roomWalls = (context: ChunkContext, frame: AxisFrame): Vec2 => {
    const place = (wanted: number): number => {
        const spots = [0, 0.5, -0.5, 0.9, -0.9].map((off) => wanted + off);
        return spots.find((at) => frame.acrossSides.every((side) => isBesideWay(context, side, at, 0.5))) ?? wanted;
    };
    return [place(5.6), place(10.6)];
};

/** The walls of the three houses: one between each and the next, holed, and two across each with a doorway in line. */
const buildTerrace = (context: ChunkContext, frame: AxisFrame, walls: Vec2, paper: MaterialKey): void => {
    const { size } = context;
    const both = [paper, paper] as const;
    for (let party = 1; party < terrace.count; party++) {
        const at = party * terrace.wide;
        // A party wall that would come down in the middle of a way in has been taken back from it.
        const from = isBesideWay(context, frame.startSide, at, 0.35) ? 0.1 : terrace.hole[1];
        const to = isBesideWay(context, frame.endSide, at, 0.35) ? size - 0.1 : size - 1.6;
        const hole: HouseWay = { kind: 'hole', span: [...terrace.hole] };
        buildHouseWall(context, frame, {
            at,
            span: [from, to],
            papers: both,
            ways: from < 1 ? [hole] : [],
        });
    }
    const crossways = axisFrame(otherAxis(frame.axis));
    for (const at of walls)
        for (let house = 0; house < terrace.count; house++) {
            const base = house * terrace.wide;
            const side = house === 0 ? frame.acrossSides[0] : house === 2 ? frame.acrossSides[1] : undefined;
            const isMet = side !== undefined && !isBesideWay(context, side, at, 0.4);
            const doorway: Vec2 = [base + terrace.doorway[0], base + terrace.doorway[1]];
            const span: Vec2 = [
                base + (isMet && house === 0 ? 1.6 : houseWallHalf),
                isMet && house === 2 ? doorway[0] : base + terrace.wide - houseWallHalf,
            ];
            const ways: HouseWay[] = isMet && house === 2 ? [] : [{ kind: 'door', span: doorway }];
            buildHouseWall(context, crossways, { at, span, papers: both, ways });
        }
};

/** One piece of the furniture every house of the terrace has: where it stands in the house, how big it is, and what draws it. */
type Piece = {
    /** Across the house and along it, and which way it faces. */
    at: Vec2;
    facing: PropPlacement['turns'];
    /** Its width and depth as it stands, and how high a sheet over it comes; without a height it is never covered. */
    half: Vec2;
    sheet?: { size: Vec2; height: number };
    draw: (placement: PropPlacement, state: HouseState) => void;
};

/** What stands in each house: a chair at the television, a table laid for two, a sideboard and a kitchen. */
const piecesOf = (context: ChunkContext, frame: AxisFrame, [front, back]: Vec2): Piece[] => [
    {
        at: [1.75, front - 0.5],
        facing: frame.facingAlong(-1),
        half: [0.45, 0.35],
        sheet: { size: [0.75, 0.5], height: 1 },
        draw: (placement, state) => addTelevision(context, placement, state === 'left'),
    },
    {
        at: [1.75, front - 2.4],
        facing: frame.facingAlong(1),
        half: [0.5, 0.5],
        sheet: { size: [0.95, 0.95], height: 1.05 },
        draw: (placement) => addArmchair(context, placement, 'fabric'),
    },
    {
        at: [1.8, (front + back) / 2],
        facing: frame.facingAlong(1),
        half: [0.8, 1.3],
        sheet: { size: [1.35, 1], height: 0.82 },
        draw: (placement) => addDiningTable(context, placement, { seats: 2, material: 'woodPanel' }),
    },
    {
        at: [0.4, 13.4],
        facing: frame.facingAcross(1),
        half: [0.36, 1.2],
        draw: (placement) => addKitchenette(context, placement, 2.4),
    },
];

/** The garden in the last house of the row: the ceiling of its back room down, grass up through the boards, and a birch grown up to the light. */
const letGardenIn = (context: ChunkContext, frame: AxisFrame, base: number, [front, back]: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const middle = (front + back) / 2;
    const house = frame.rect([0.2, 15.8], [base + houseWallHalf, base + terrace.wide - houseWallHalf]);
    const hole = frame.rect([middle - 1.6, middle + 1.5], [base + 0.5, base + 3.2]);
    context.ceilingHoles.push(hole);
    context.addDaylight(hole, ceilingHeight);
    context.addBeam(expandRect(hole, -0.3), ceilingHeight, 'sunShaft');
    context.outOfReach(() => {
        for (const along of [-1, 0, 1]) {
            const joist = frame.rect([middle + along - 0.04, middle + along + 0.04], [base + 0.4, base + 3.3]);
            mesh.box('plankOld', [joist.x0, ceilingHeight, joist.z0], [joist.x1, ceilingHeight + 0.16, joist.z1]);
        }
    });
    mesh.level('grass', house, 0.012);
    const foot = frame.point(middle + 1.9, base + 0.95);
    if (context.placement.claim(rectAround(foot, 0.4), { borderMargin: 0 }))
        addTree(
            context,
            { position: foot, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
            { kind: 'birch', height: 6.5, girth: 0.07 },
        );
    letGrassIn(context, house, 0.85);
};

/**
 * Three houses of one terrace with holes knocked through their party walls: the same house three times, the same chair at the
 * same television, and each one further gone. In the first the television is on. The second is all under dust sheets. The
 * garden has the third.
 */
const sameHouse: Archetype = {
    zone: 'houses',
    label: 'The same house three times',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, placement } = context;
        const frame = axisFrame(throughAxis(context));
        const paper = wingRandom(context.info, 'house paper').pick(papers);
        context.standAlone();
        context.finishIn({ wallUpper: paper });
        const walls = roomWalls(context, frame);
        buildTerrace(context, frame, walls, paper);
        const order = random.chance(0.5) ? states : [...states].reverse();
        const twin = twinsIn(context);
        for (const [house, state] of order.entries()) {
            const base = house * terrace.wide;
            for (const [side, along] of [
                [frame.startSide, 2.4],
                [frame.endSide, 13.6],
            ] as const) {
                // Beside the way in, where there is one.
                const isLit = [1.9, 1.3, 3.9, 4.2].some((across) => addGardenWindow(context, side, base + across, 1.4));
                if (isLit) continue;

                const [x, z] = frame.point(along, base + 1.8);
                addBulb(context, [x, 2.2, z], { candela: 5, cableTop: context.ceilingHeight });
            }
            if (state !== 'grown')
                context.mesh.level(
                    'officeLino',
                    frame.rect([walls[1], 15.9], [base + houseWallHalf, base + terrace.wide - houseWallHalf]),
                    0.006,
                );
            for (const { at, facing, half, sheet, draw } of piecesOf(context, frame, walls)) {
                const position = frame.point(at[1], base + at[0]);
                const rect = frame.rect(
                    [at[1] - half[1], at[1] + half[1]],
                    [base + at[0] - half[0], base + at[0] + half[0]],
                );
                if (!placement.claim(rect, { borderMargin: 0 })) continue;

                if (state === 'sheeted' && sheet)
                    addDustSheet(context, { position, turns: facing }, sheet.size, sheet.height);
                else twin(() => draw({ position, turns: facing }, state));
            }
            const middle = frame.point((walls[0] + walls[1]) / 2, base + 1.8);
            if (state === 'left') addPendant(context, middle, 1.75);
            if (state === 'grown') letGardenIn(context, frame, base, walls);
        }
        context.addSight(frame.point(3.2, 8), 1, 'nostalgic');
    },
};

// ── the house with no roof ────────────────────────────────────────────────────

/** What is left of the house: how high its walls stand, its upper floor, and the corner of it that has not come down. */
const shell = { eaves: 5.5, upper: 2.75, corner: [3, 2.7], stair: 1, tread: 0.26 } as const;

/** Where the last of the upstairs may be: in a corner, its stair coming up to it along one wall. */
type Corner = { along: Side; floor: Rect; stair: Rect; start: Vec2; heading: number; open: [Vec2, Vec2][] };

const cornerAt = (size: number, side: Side, isFar: boolean): Corner => {
    const frame = axisFrame(side === 'n' || side === 's' ? 'x' : 'z');
    const isLow = side === 'n' || side === 'w';
    const place = (along: number, across: number): Vec2 =>
        frame.point(isFar ? size - along : along, isLow ? across : size - across);
    const rectOfRun = ([a0, a1]: Vec2, [c0, c1]: Vec2): Rect => boundsOf([place(a0, c0), place(a1, c1)]);
    const [long, deep] = shell.corner;
    const run = stepCount(shell.upper) * shell.tread;
    const wall = 0.2;
    const foot = long + wall + run;
    const [start, end] = [place(foot, wall + shell.stair / 2), place(0, wall + shell.stair / 2)];
    return {
        along: side,
        floor: rectOfRun([wall, wall + long], [wall, wall + deep]),
        stair: rectOfRun([wall + long, foot + 0.9], [wall, wall + shell.stair + 0.1]),
        start,
        heading: Math.atan2(end[1] - start[1], end[0] - start[0]),
        open: [
            [place(wall + long - 0.05, wall + shell.stair + 0.1), place(wall + long - 0.05, wall + deep - 0.05)],
            [place(wall, wall + deep - 0.05), place(wall + long - 0.05, wall + deep - 0.05)],
        ],
    };
};

/** The corner of the bedroom that is still up, its bed still in it, and the stair to it gone to grass. */
const leaveCorner = (context: ChunkContext): Rect | undefined => {
    const { size, random, mesh, placement } = context;
    const corners = random
        .shuffle<Side>(['n', 'e', 's', 'w'])
        .flatMap((side) => [cornerAt(size, side, false), cornerAt(size, side, true)]);
    const corner = corners.find(({ floor, stair }) =>
        [floor, stair].every((rect) => placement.isFree(rect, { borderMargin: 0, ignoreCorners: true })),
    );
    if (!corner) return undefined;

    const { floor, stair, start, heading, open } = corner;
    const { upper } = shell;
    placement.reserve(floor);
    placement.reserve(stair);
    mesh.box('floorboards', [floor.x0, upper - 0.05, floor.z0], [floor.x1, upper, floor.z1]);
    mesh.box('officePlasterCeiling', [floor.x0, upper - 0.2, floor.z0], [floor.x1, upper - 0.05, floor.z1], ['top']);
    context.addFloorRegion(floor, upper);
    context.addBoxCollider(floor, { bottom: upper - 0.2, top: upper - 0.02 });
    addFlight(context, {
        start,
        heading,
        width: shell.stair,
        from: 0,
        to: upper,
        tread: shell.tread,
        material: 'plankOld',
        sideMaterial: 'plaster',
        left: false,
        right: false,
    });
    for (const [from, to] of open) addRailing(context, from, to, upper, { height: 0.95, material: 'creamPaint' });
    const middle: Vec2 = [(floor.x0 + floor.x1) / 2, (floor.z0 + floor.z1) / 2];
    const isAlongX = corner.along === 'n' || corner.along === 's';
    const inward = { n: 1, s: -1, w: 1, e: -1 }[corner.along] * 0.55;
    const position: Vec2 = isAlongX ? [middle[0], middle[1] + inward] : [middle[0] + inward, middle[1]];
    addIronBed(context, { position, turns: isAlongX ? 1 : 0, elevation: upper });
    return floor;
};

/** The upstairs of the walls: the paper of the bedrooms over the paper of the front room, and the ends of the joists between. */
const paperUpstairs = (context: ChunkContext, paper: MaterialKey): void => {
    const { mesh, size, info } = context;
    for (const side of ['n', 'e', 's', 'w'] as const) {
        if (info.edges[side].shape.kind === 'open') continue;

        paperEdge(context, side, [0.15, size - 0.15], paper, [shell.upper + 0.15, shell.eaves]);
        const frame = axisFrame(side === 'n' || side === 's' ? 'x' : 'z');
        const isLow = side === 'n' || side === 'w';
        for (let along = 0.6; along < size - 0.4; along += 0.55) {
            const reach = context.random.chance(0.15) ? 0.7 : 0.16;
            const { x0, z0, x1, z1 } = frame.rect(
                [along, along + 0.07],
                isLow ? [0.1, 0.12 + reach] : [size - 0.12 - reach, size - 0.1],
            );
            mesh.box('plankOld', [x0, shell.upper - 0.16, z0], [x1, shell.upper, z1]);
        }
    }
};

/** How far a broken wall runs into the house, and the width of the pieces it broke in. */
const broken = { long: [4.6, 6.4], piece: 0.38, foot: 0.25 } as const;

/**
 * What is left of a wall that stood against the edge at `side`: as high as the eaves where it is still tied in, and from there
 * down to the grass in steps, the paper of both floors on it.
 */
const leaveStump = (context: ChunkContext, side: Side, at: number, [down, up]: readonly [MaterialKey, MaterialKey]) => {
    const { mesh, random, size } = context;
    const frame = axisFrame(side === 'n' || side === 's' ? 'z' : 'x');
    const isLow = side === 'n' || side === 'w';
    const long = random.range(...broken.long);
    const reach = (along: number) => (isLow ? along : size - along);
    const area = frame.rect([reach(0.12), reach(long)], [at - 0.4, at + 0.4]);
    if (!context.placement.claim(area, { borderMargin: 0, ignoreCorners: true })) return;

    const pieces = Math.round(long / broken.piece);
    for (let piece = 0; piece < pieces; piece++) {
        const left = 1 - piece / pieces;
        const top = Math.max(broken.foot, shell.eaves * left ** 1.5 + random.range(-0.25, 0.25));
        const along: Vec2 = [reach(0.1 + piece * broken.piece), reach(0.1 + (piece + 1) * broken.piece)];
        const box = (material: MaterialKey, half: number, [y0, y1]: Vec2) => {
            const { x0, z0, x1, z1 } = frame.rect(along, [at - half, at + half]);
            mesh.box(material, [x0, y0, z0], [x1, y1, z1], ['bottom']);
        };
        box('brickRed', houseWallHalf - 0.01, [0, Math.min(shell.eaves, top)]);
        const torn = Math.max(0.1, Math.min(shell.eaves, top) - random.range(0.05, 0.3));
        box(down, houseWallHalf, [0, Math.min(torn, shell.upper - 0.12)]);
        if (torn > shell.upper + 0.15) box(up, houseWallHalf, [shell.upper + 0.1, torn]);
        context.addBoxCollider(frame.rect(along, [at - houseWallHalf, at + houseWallHalf]), { top });
    }
};

/** The walls between the rooms, as much as stands: one from each side that nothing opens through there. */
const leaveStumps = (context: ChunkContext, both: readonly [MaterialKey, MaterialKey]): void => {
    for (const side of context.random.shuffle<Side>(['n', 'e', 's', 'w']).slice(0, 3)) {
        if (context.info.edges[side].shape.kind === 'open') continue;

        const spots = context.random.shuffle([4.6, 5.8, 10.2, 11.4]);
        const at = spots.find((spot) => isBesideWay(context, side, spot, 0.7));
        if (at !== undefined) leaveStump(context, side, at, both);
    }
};

/** A fireplace on the ground and the one that was over it, still on the wall with no floor under it. */
const hangFireplaces = (context: ChunkContext, corner: Rect | undefined): void => {
    const { random, info, size } = context;
    for (const side of random.shuffle<Side>(['n', 'e', 's', 'w'])) {
        const frame = axisFrame(side === 'n' || side === 's' ? 'x' : 'z');
        const isLow = side === 'n' || side === 'w';
        if (info.edges[side].shape.kind === 'open') continue;

        for (const along of [8, 6.8, 9.2, 3, 13]) {
            const position = frame.point(along, isLow ? 0.28 : size - 0.28);
            const hearth = frame.rect([along - 0.9, along + 0.9], isLow ? [0.1, 1] : [size - 1, size - 0.1]);
            const isUnderCorner = corner && rectsOverlap(expandRect(corner, 0.6), hearth);
            if (isUnderCorner || !context.placement.claim(hearth, { borderMargin: 0 })) continue;

            const turns = frame.facingAcross(isLow ? 1 : -1);
            const twin = twinsIn(context);
            twin(() => addFireplace(context, { position, turns }));
            context.outOfReach(() => twin(() => addFireplace(context, { position, turns, elevation: shell.upper })));
            return;
        }
    }
};

/**
 * A house whose roof went, and then its upstairs. The papers of its bedrooms are still on the walls over the front room's, a
 * fireplace hangs on one of them with no floor to it, and in a corner the last of the boards hold up a made bed at the head
 * of a stair with grass on every step. In the middle a tree has the whole house to itself.
 */
const openToSky: Archetype = {
    zone: 'houses',
    label: 'The house with no roof',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { size, random, placement, info } = context;
        context.standAlone();
        context.raiseCeiling(shell.eaves);
        const [down, up] = wingRandom(info, 'house papers').shuffle([...papers]);
        context.finishIn({ floor: 'grass', wallUpper: down });
        const whole = { x0: 0, z0: 0, x1: size, z1: size };
        context.ceilingHoles.push(whole);
        paperUpstairs(context, up);
        const corner = leaveCorner(context);
        leaveStumps(context, [down, up]);
        hangFireplaces(context, corner);
        const middle: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        if (placement.claim(rectAround(middle, 0.8), { borderMargin: 0 }))
            addTree(
                context,
                { position: middle, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
                { kind: 'broadleaf', height: 8.5, girth: 0.22 },
            );
        // The sky fills it to the corners, so the walls the sun is behind are still seen.
        context.addDaylight(rectAround([size / 2, size / 2], 1.2), shell.eaves);
        for (const x of [3.6, size - 3.6])
            for (const z of [3.6, size - 3.6])
                context.addLight([x, 3.4, z], { color: 0xcfdbe6, candela: 34, behavior: steadyLight, fill: true });
        letGrassIn(context, { x0: 0.2, z0: 0.2, x1: size - 0.2, z1: size - 0.2 }, 0.8);
        context.addSight(middle, 1.5, 'nostalgic');
    },
};

// ── rooms along the back of the terrace ───────────────────────────────────────

/** The strip of a terrace along one of its gardens: its frame, the side the garden is on, and the floor. */
type Strip = { frame: AxisFrame; garden: Side; hall: Rect; out: (metres: number) => number };

/** The rooms of a whole terrace along one garden, `deep` from its windows to the wall behind. */
const stripAlongGarden = (context: ChunkContext, deep: number): Strip => {
    const { size, random } = context;
    const frame = axisFrame(otherAxis(throughAxis(context)));
    const gardens = frame.acrossSides.filter((side) => gardenSides(context).includes(side));
    const garden = random.pick(gardens.length ? gardens : [...frame.acrossSides]);
    const isLow = garden === frame.acrossSides[0];
    return {
        frame,
        garden,
        hall: frame.rect([0, size], isLow ? [0, deep] : [size - deep, size]),
        out: (metres) => (isLow ? metres : size - metres),
    };
};

/** How deep the front rooms are, how wide the doorways between them, and how many there are along the chunk. */
const row = { deep: 5, doorway: 1.05, rooms: 4 } as const;

/**
 * Front room after front room in a line, a doorway through all of them: in each the same armchair turned to the same
 * television, still on, and on the walls the paper of another ten years. One of the chairs has been turned round to the door.
 */
const frontRooms: Archetype = {
    zone: 'houses',
    label: 'Front room after front room',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        const { random, size, placement } = context;
        const { frame, garden, hall, out } = stripAlongGarden(context, row.deep);
        context.standAlone();
        const plan = hollowHouse(context, [hall]);
        const spacing = size / row.rooms;
        const walls = Array.from({ length: row.rooms - 1 }, (_, index) => (index + 1) * spacing).map((wanted) =>
            [0, 0.5, -0.5, 1, -1].map((off) => wanted + off).find((at) => isBesideWay(context, garden, at, 0.4)),
        );
        const decades = random.shuffle([...papers]);
        const across = axisFrame(otherAxis(frame.axis));
        const [window, back] = [out(0.1), out(row.deep - 0.07)].sort((a, b) => a - b);
        const isLow = out(0) === 0;
        for (const [index, at] of walls.entries()) {
            if (at === undefined) continue;

            const doorway: Vec2 = isLow ? [back - row.doorway, back] : [window, window + row.doorway];
            buildHouseWall(context, across, {
                at,
                span: [window, back],
                papers: [decades[index], decades[index + 1]],
                ways: [{ kind: 'door', span: doorway }],
                top: corridorSoffit,
            });
        }
        const turnedRound = random.integer(0, row.rooms - 1);
        const twin = twinsIn(context);
        for (let room = 0; room < row.rooms; room++) {
            const from = room === 0 ? 0 : (walls[room - 1] ?? room * spacing);
            const to = room === row.rooms - 1 ? size : (walls[room] ?? (room + 1) * spacing);
            const paper = decades[room];
            paperEdge(context, garden, [from + 0.1, to - 0.1], paper, [0.13, corridorSoffit]);
            if (room === 0)
                paperEdge(
                    context,
                    frame.startSide,
                    [Math.min(out(0), out(row.deep)), Math.max(out(0), out(row.deep))],
                    paper,
                    [0.13, corridorSoffit],
                );
            if (room === row.rooms - 1)
                paperEdge(
                    context,
                    frame.endSide,
                    [Math.min(out(0), out(row.deep)), Math.max(out(0), out(row.deep))],
                    paper,
                    [0.13, corridorSoffit],
                );
            const own = frame.rect([from, to], [Math.min(out(0), out(row.deep)), Math.max(out(0), out(row.deep))]);
            buildAlong(
                context,
                { plan, hall: own },
                isLow ? frame.acrossSides[1] : frame.acrossSides[0],
                { depth: 0, least: 0.2 },
                (wall, length) =>
                    context.withFrame({ ...wall, decay: 'whole' }, () =>
                        context.mesh.box(
                            paper,
                            [-length / 2, 0.13, -0.01],
                            [length / 2, corridorSoffit, 0.008],
                            ['bottom'],
                        ),
                    ),
            );
            addGardenWindow(context, garden, (from + to) / 2);
            const [set, chair] = [frame.point(to - 0.55, out(2)), frame.point(to - 2.35, out(2))];
            if (placement.claim(rectAround(set, 0.4), { borderMargin: 0 }))
                twin(() => addTelevision(context, { position: set, turns: frame.facingAlong(-1) }, true));
            if (placement.claim(rectAround(chair, 0.5), { borderMargin: 0 }))
                twin(() =>
                    addArmchair(
                        context,
                        {
                            position: chair,
                            turns: room === turnedRound ? frame.facingAcross(isLow ? 1 : -1) : frame.facingAlong(1),
                        },
                        'fabric',
                    ),
                );
        }
        lightPassages(context, plan);
        context.addSight(frame.point(8, out(2)), 1, 'sombre');
    },
};

/** How deep the long kitchen is, and how far from its windows the middle of the table stands. */
const kitchen = { deep: 6, table: 3.1, sinks: 4 } as const;

/**
 * The kitchens of a whole terrace made one: a row of the same stone sink, each under its own window, and all their tables
 * pushed end to end and laid.
 */
const longKitchen: Archetype = {
    zone: 'houses',
    label: 'All their kitchens',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        const { frame, garden, hall, out } = stripAlongGarden(context, kitchen.deep);
        const isLow = out(0) === 0;
        context.standAlone();
        const plan = hollowHouse(context, [hall]);
        mesh.level('officeLino', hall, 0.006);
        const facing = frame.facingAcross(isLow ? 1 : -1);
        const twin = twinsIn(context);
        const spacing = size / kitchen.sinks;
        for (let sink = 0; sink < kitchen.sinks; sink++) {
            const along = (sink + 0.5) * spacing;
            const position = frame.point(along, out(0.46));
            if (!addGardenWindow(context, garden, along)) continue;
            if (
                placement.claim(
                    frame.rect([along - 1.05, along + 1.05], [out(0.1), out(0.8)].sort((a, b) => a - b) as Vec2),
                    { borderMargin: 0 },
                )
            )
                twin(() => addStoneSink(context, { position, turns: facing }));
        }
        let along = 3;
        while (along < size - 4.2) {
            const seats = random.pick([4, 4, 6] as const);
            const half = (seats / 2) * 0.32;
            const position = frame.point(along + half, out(kitchen.table));
            along += half * 2 + 0.02;
            if (!placement.claim(rectAround(position, 0.5), { borderMargin: 0 })) continue;

            addDiningTable(
                context,
                { position, turns: frame.axis === 'x' ? 0 : 1 },
                { seats, material: random.pick(['woodPanel', 'teak', 'laminate', 'creamPaint'] as const) },
            );
        }
        context.underSoffit(corridorSoffit, () =>
            addPendant(context, frame.point(size * 0.66, out(kitchen.table)), 1.75),
        );
        lightPassages(context, plan);
        context.addSight(frame.point(size / 2, out(kitchen.table)), 3, 'nostalgic');
    },
};

// ── stairs ────────────────────────────────────────────────────────────────────

/** The stairs of the house, a strip of carpet up the middle of the boards. */
const houseStairs: Archetype = {
    zone: 'houses',
    label: 'The stairs of the house',
    weight: 0,
    connector: 3,
    build: buildStairHall,
};

/** The well of the cellar: hardly room to turn round in at the foot of it. */
const cellar = { half: 2.1, stair: 0.95, walk: 1.4 } as const;

/** The way down to the cellar, brick under the paper of the hall, with one bulb at the head of it and one at the foot. */
const cellarSteps: Archetype = {
    zone: 'houses',
    label: 'The way down to the cellar',
    weight: 0,
    takesStairs: false,
    // Any deeper and its last flight has no headroom under the one before.
    descender: { weight: 3, drops: [4.5, 13.5] },
    build: (context) => {
        const { plan, hole, middle, depth } = sinkHouseStair(context, {
            ...cellar,
            style: housePlan,
            guard: { style: 'balusters', material: 'creamPaint' },
            wall: 'fieldBrick',
            floor: 'cobbleAlley',
        });
        lightPassages(context, plan);
        addBulb(context, [middle[0], 2.1, middle[1]], { candela: 6, cableTop: corridorSoffit });
        addBulb(context, [hole.x0 + 0.14, -depth + 2.2, middle[1]], { candela: 6 });
        context.addSight(middle, cellar.half, 'dreadful');
    },
};

export const emptyHouseArchetypes = {
    sameHouse,
    openToSky,
    frontRooms,
    longKitchen,
    houseStairs,
    cellarSteps,
} satisfies Record<string, Archetype>;
