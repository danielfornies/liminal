import type { ChunkContext } from '../../construction/ChunkContext';
import { otherAxis, wallFacePoint } from '../../construction/edgeFrame';
import { addLockedDoor } from '../../construction/elements/doors';
import { addBulb } from '../../construction/elements/lighting';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { edgeOpeningTop } from '../../construction/walls';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    addGardenWindow,
    buildHouseWall,
    type HouseWay,
    houseWallHalf,
    isBesideWay,
    throughAxis,
} from './emptyHouseKit';
import { type AxisFrame, axisFrame } from './recipes';

/** The empty houses with nothing left in them but how they were built: the loft, the stairs, and the marks on the paper. */

// ── the loft ──────────────────────────────────────────────────────────────────

/** The roof over a terrace, in metres: its rise from the eaves, and from one rafter, one frame and one chimney to the next. */
const loft = { rise: 3.7, rafter: 0.94, frame: 16 / 3, stack: [0.62, 0.34], pane: [0.42, 0.55] } as const;

/** The underside of the roof, along the x of its frame: boards, rafters under them, a purlin up each slope, and the ridge. */
const raiseRoof = (context: ChunkContext, eaves: number): void => {
    const { mesh, size } = context;
    const half = size / 2;
    const pitch = Math.atan2(loft.rise, half);
    const slope = half / Math.cos(pitch);
    const up = (across: number): number => eaves + loft.rise * (1 - Math.abs(across) / half);
    for (const side of [-1, 1] as const) {
        const [eave, ridge] = [side * (half - 0.01), 0];
        const corners: [Vec3, Vec3, Vec3, Vec3] = [
            [-half, up(eave), eave],
            [half, up(eave), eave],
            [half, up(ridge), ridge],
            [-half, up(ridge), ridge],
        ];
        mesh.quad('cabinBoards', corners, [0, -Math.cos(pitch), -side * Math.sin(pitch)]);
        for (let x = -half + loft.rafter / 2; x < half; x += loft.rafter)
            mesh.orientedBox(
                'deadwood',
                [x, up(half / 2) - 0.12, (side * half) / 2],
                [0.09, 0.22, slope - 0.1],
                [side * pitch, 0, 0],
            );
        mesh.box(
            'deadwood',
            [-half, up(half * 0.5) - 0.42, side * half * 0.5 - 0.06],
            [half, up(half * 0.5) - 0.2, side * half * 0.5 + 0.06],
        );
    }
    mesh.box('deadwood', [-half, up(0) - 0.24, -0.04], [half, up(0) - 0.02, 0.04]);
};

/** A frame of the roof across the loft at `x`: a tie from eaves to eaves, and two posts up from it to the purlins. */
const addFrame = (context: ChunkContext, x: number, eaves: number): void => {
    const { mesh, size } = context;
    const half = size / 2;
    mesh.box('deadwood', [x - 0.07, eaves - 0.02, -half + 0.02], [x + 0.07, eaves + 0.16, half - 0.02]);
    for (const side of [-1, 1])
        mesh.box(
            'deadwood',
            [x - 0.06, eaves + 0.16, side * half * 0.5 - 0.06],
            [x + 0.06, eaves + loft.rise * 0.5 - 0.42, side * half * 0.5 + 0.06],
            ['top', 'bottom'],
        );
};

/**
 * The loft over a whole terrace, for nobody ever carried the walls between the houses up into the roof: rafter after rafter over
 * bare boards, a chimney for every house going up through it, and one small pane to each.
 */
const sharedLoft: Archetype = {
    zone: 'houses',
    label: 'One loft over all of them',
    weight: 1.3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, placement, mesh } = context;
        const eaves = Math.max(2.5, ...sides.map((side) => edgeOpeningTop(context, side) + 0.12));
        context.standAlone();
        context.raiseCeiling(eaves + loft.rise);
        context.finishIn({ floor: 'cabinBoards', wallLower: 'fieldBrick', wallUpper: 'fieldBrick' });
        const frame = axisFrame(otherAxis(throughAxis(context)));
        const turns = frame.axis === 'x' ? 0 : 1;
        const middle: Vec2 = [size / 2, size / 2];
        context.withFrame({ position: middle, turns, decay: 'whole' }, () => {
            raiseRoof(context, eaves);
            for (const house of [-1, 0, 1]) addFrame(context, house * loft.frame, eaves);
        });
        const [wide, deep] = loft.stack;
        for (const house of [0, 1, 2]) {
            const along = (house + 0.5) * loft.frame + 1.2;
            for (const across of [6.3, 9.7]) {
                const stack = frame.rect([along - wide, along + wide], [across - deep, across + deep]);
                if (!placement.claim(stack, { borderMargin: 0 })) continue;

                mesh.box(
                    'fieldBrick',
                    [stack.x0, 0, stack.z0],
                    [stack.x1, eaves + loft.rise, stack.z1],
                    ['bottom', 'top'],
                );
                context.addWallCollider(stack);
                break;
            }
            addRoofPane(context, frame, [(house + 0.5) * loft.frame - 0.8, 3.4], eaves);
        }
        context.addSight(middle, 2, 'sombre');
    },
};

/** A pane let into the slope of the roof over `[along, across]`, grey with dust, and the day that comes in by it. */
const addRoofPane = (context: ChunkContext, frame: AxisFrame, [along, across]: Vec2, eaves: number): void => {
    const { mesh, size } = context;
    const [halfAlong, halfAcross] = loft.pane;
    const up = (at: number): number => eaves + (loft.rise * at) / (size / 2) - 0.03;
    const corner = (a: number, c: number): Vec3 => {
        const [x, z] = frame.point(a, c);
        return [x, up(c), z];
    };
    const [low, high] = [across - halfAcross, across + halfAcross];
    mesh.quad(
        'backlitMilk',
        [
            corner(along - halfAlong, low),
            corner(along + halfAlong, low),
            corner(along + halfAlong, high),
            corner(along - halfAlong, high),
        ],
        [0, -1, 0],
    );
    const [x, z] = frame.point(along, across + 0.4);
    context.addLight([x, up(across) - 0.35, z], { color: 0xd9e2e6, candela: 11, behavior: steadyLight });
};

// ── the stairs ────────────────────────────────────────────────────────────────

/** One stair of the row, in metres: its width, from one to the next, how high it goes, its treads, and the landing at its door. */
const flights = { wide: 1.15, apart: 2, up: 2.75, tread: 0.25, landing: 1 } as const;

/** One of the stairs, up to a shut door at `along` on the wall at `side`; false where a way in leaves no room for it. */
const addHouseStair = (context: ChunkContext, frame: AxisFrame, side: Side, along: number): boolean => {
    const { size, mesh } = context;
    const { wide, up, tread, landing } = flights;
    const isLow = side === frame.acrossSides[0];
    const out = (metres: number): number => (isLow ? metres : size - metres);
    const run = flightLength(up, tread);
    const floor = (near: number, far: number, half = wide / 2): Rect =>
        frame.rect([along - half, along + half], [Math.min(out(near), out(far)), Math.max(out(near), out(far))]);
    if (!isBesideWay(context, side, along, 0.9)) return false;
    if (
        !context.placement.claim(floor(0, landing + run + 0.7, wide / 2 + 0.1), {
            borderMargin: 0,
            ignoreCorners: true,
        })
    )
        return false;

    const [start, end] = [frame.point(along, out(landing + run)), frame.point(along, out(0))];
    addFlight(context, {
        start,
        heading: Math.atan2(end[1] - start[1], end[0] - start[0]),
        width: wide,
        from: 0,
        to: up,
        tread,
        material: 'floorboards',
        sideMaterial: 'creamPaint',
        left: { style: 'balusters', material: 'creamPaint' },
        right: { style: 'balusters', material: 'creamPaint' },
    });
    const top = floor(0, landing);
    mesh.box('creamPaint', [top.x0, 0, top.z0], [top.x1, up - 0.03, top.z1], ['bottom']);
    mesh.box('floorboards', [top.x0, up - 0.03, top.z0], [top.x1, up, top.z1], ['bottom']);
    context.addFloorRegion(top, up);
    context.addBoxCollider(top, { bottom: 0, top: up - 0.02 });
    for (const edge of [-1, 1]) {
        const rail = along + edge * (wide / 2 - 0.03);
        const [x0, z0] = frame.point(rail - 0.02, out(0.02));
        const [x1, z1] = frame.point(rail + 0.02, out(landing));
        const line: Rect = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) };
        mesh.box('creamPaint', [line.x0, up + 0.86, line.z0], [line.x1, up + 0.92, line.z1]);
        context.addBoxCollider(line, { bottom: up, top: up + 0.92 });
    }
    addLockedDoor(context, side, along, { style: 'panel', paint: 'creamPaint', elevation: up, width: 0.76, height: 2 });
    return true;
};

/**
 * The stairs of a whole terrace, side by side in one room with nothing else in it: the same few steps up to the same shut
 * door, over and over. Over one of them the landing light is on.
 */
const everyStair: Archetype = {
    zone: 'houses',
    label: 'All their stairs',
    weight: 1.2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        context.standAlone();
        context.raiseCeiling(flights.up + 2.5);
        const frame = axisFrame(otherAxis(throughAxis(context)));
        // Against the wall with the fewest ways in, so that the row is as whole as it can be.
        const isWall = (side: Side) => context.info.edges[side].shape.kind === 'wall';
        const [low, high] = frame.acrossSides;
        const side = isWall(low) === isWall(high) ? random.pick([low, high]) : isWall(low) ? low : high;
        const climbed: number[] = [];
        for (let along = flights.apart / 2; along < size; along += flights.apart)
            if (addHouseStair(context, frame, side, along)) climbed.push(along);
        const across = side === low ? 0.75 : size - 0.75;
        if (climbed.length) {
            const [x, z] = frame.point(random.pick(climbed), across);
            addBulb(context, [x, flights.up + 2.2, z], { candela: 20, cableTop: context.ceilingHeight });
        }
        const garden = side === low ? high : low;
        const windows = [2, 6, 10, 14].filter((along) => addGardenWindow(context, garden, along));
        if (windows.length < 3)
            addBulb(context, [size / 2, 2.9, size / 2], { candela: 16, cableTop: context.ceilingHeight });
        context.addSight(frame.point(size / 2, side === low ? 2.5 : size - 2.5), 4, 'nostalgic');
    },
};

// ── what hung on the walls ────────────────────────────────────────────────────

/** The marks of what hung in a house, by width and the heights they run between: pictures, a mirror, a wardrobe, a bed's head. */
const marks: readonly { wide: number; heights: Vec2 }[] = [
    { wide: 0.5, heights: [1.35, 2.05] },
    { wide: 0.95, heights: [1.4, 2.05] },
    { wide: 0.36, heights: [1.5, 1.95] },
    { wide: 1.15, heights: [0.14, 2.1] },
    { wide: 1.45, heights: [0.14, 1.15] },
];

/** A face of a wall that marks are left on: the frame it runs along, where its paper is, which way it looks, and its free stretches. */
type Face = { frame: AxisFrame; at: number; looks: 1 | -1; stretches: readonly Vec2[] };

/** Leaves the paper as it was behind each thing that hung on `face`, one or two to a stretch, squarely spaced. */
const leaveMarks = (context: ChunkContext, { frame, at, looks, stretches }: Face): void => {
    const { random, mesh } = context;
    for (const [from, to] of stretches) {
        const count = to - from > 4 ? random.integer(2, 3) : 1;
        const bay = (to - from) / count;
        for (let place = 0; place < count; place++) {
            const { wide, heights } = random.pick(marks);
            if (bay < wide + 0.5) continue;

            const middle = from + (place + 0.5) * bay;
            const faces: Vec2 = looks > 0 ? [at, at + 0.008] : [at - 0.008, at];
            const { x0, z0, x1, z1 } = frame.rect([middle - wide / 2, middle + wide / 2], faces);
            mesh.box('bedroomWallpaper', [x0, heights[0], z0], [x1, heights[1], z1]);
        }
    }
};

/** Where a wall across the house may stand, as near its middle as leaves the ways in at both its ends alone. */
const wallLine = (context: ChunkContext, ends: readonly Side[]): { at: number; stands: Vec2 } => {
    const middle = context.size / 2;
    const isMet = (side: Side, at: number) => !isBesideWay(context, side, at, 0.45);
    const at = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]
        .map((off) => middle + off)
        .find((spot) => ends.every((side) => !isMet(side, spot)));
    if (at !== undefined) return { at, stands: [0.1, context.size - 0.1] };

    const back = 1.9;
    return {
        at: middle,
        stands: [isMet(ends[0], middle) ? back : 0.1, context.size - (isMet(ends[1], middle) ? back : 0.1)],
    };
};

/** Lights each of the four rooms by a window on a garden, or where it can have none by a bare bulb. */
const lightRooms = (context: ChunkContext): void => {
    const { size } = context;
    const corners = [3.6, size - 3.6].flatMap((x) => [3.6, size - 3.6].map((z): Vec2 => [x, z]));
    for (const [x, z] of corners) {
        const isLit =
            addGardenWindow(context, z < size / 2 ? 'n' : 's', x, 1.4) ||
            addGardenWindow(context, x < size / 2 ? 'w' : 'e', z, 1.4);
        if (!isLit) addBulb(context, [x, 2.25, z], { candela: 5, cableTop: context.ceilingHeight });
    }
};

/** Leaves the marks along the edge wall at `side`, wherever nothing opens through it and no window is. */
const markEdge = (context: ChunkContext, side: Side): void => {
    if (context.info.edges[side].shape.kind === 'open') return;

    const isAlongX = side === 'n' || side === 's';
    const [x, , z] = wallFacePoint(side, 0, 0, 0);
    const stretches = [1.7, 5.6, 10.4, 14.3]
        .filter((along) => isBesideWay(context, side, along, 0.9))
        .filter((along) => context.isWallFree(side, [along - 0.8, along + 0.8], [0.14, 2.1]))
        .map((along): Vec2 => [along - 0.85, along + 0.85]);
    const looks = side === 'n' || side === 'w' ? 1 : -1;
    leaveMarks(context, { frame: axisFrame(isAlongX ? 'x' : 'z'), at: isAlongX ? z : x, looks, stretches });
};

/**
 * Four rooms with nothing left in them. All that shows who lived there is the paper, gone brown but for the clean squares where
 * their pictures hung, and the shape of a wardrobe, and of the head of a bed.
 */
const whereTheyHung: Archetype = {
    zone: 'houses',
    label: 'Where the pictures hung',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const paper = 'bedroomWallpaperWorn';
        context.standAlone();
        context.finishIn({ wallUpper: paper, wallLower: 'creamPaint' });
        const main = axisFrame(throughAxis(context));
        const cross = axisFrame(otherAxis(main.axis));
        const [long, short] = [main, cross].map((frame) => wallLine(context, [frame.startSide, frame.endSide]));
        const lines = [
            { frame: main, ...long, crossing: short.at },
            { frame: cross, ...short, crossing: long.at },
        ];
        for (const { frame, at, stands, crossing } of lines) {
            const doorways = [crossing - 2.2, crossing + 1.3].map((from): Vec2 => [from, from + 0.9]);
            const ways: HouseWay[] = doorways.map((span) => ({ kind: 'door', span }));
            buildHouseWall(context, frame, { at, span: stands, papers: [paper, paper], ways });
            const stretches: Vec2[] = [
                [stands[0] + 0.3, doorways[0][0] - 0.2],
                [doorways[1][1] + 0.2, stands[1] - 0.3],
            ];
            for (const looks of [-1, 1] as const)
                leaveMarks(context, { frame, at: at + looks * houseWallHalf, looks, stretches });
        }
        lightRooms(context);
        for (const side of sides) markEdge(context, side);
        context.addSight([context.size / 2, context.size / 2], 2, 'nostalgic');
    },
};

export const bareHouseArchetypes = { sharedLoft, everyStair, whereTheyHung } satisfies Record<string, Archetype>;
