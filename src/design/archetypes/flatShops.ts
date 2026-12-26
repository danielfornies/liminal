import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb, addPendant, addTubeLight } from '../../construction/elements/lighting';
import { addPuddle } from '../../construction/elements/puddles';
import { addPlainChair } from '../../construction/elements/surreal';
import {
    buildFloorPlan,
    corridorLightPoints,
    type FloorPlan,
    layFloorPlan,
    type PlanRoom,
    type PlanStyle,
    planCell,
    planWallHalf,
    spaces,
} from '../../construction/floorPlan';
import { contactRuns } from '../../construction/floorPlan/rooms';
import { addCeilingPipe } from '../../construction/props/basementProps';
import { addArmchair } from '../../construction/props/grandProps';
import { addLaundryMachines, addServiceBench } from '../../construction/props/serviceProps';
import { addSmallThing } from '../../construction/props/smallThings';
import { addWashingLine } from '../../construction/props/streetProps';
import {
    addChillers,
    addSashWindow,
    addShopCounter,
    addShopShelves,
    addStripCurtain,
    addTurningWash,
    shelfDepth,
} from '../../construction/props/tenementProps';
import { buildInteriorWall, type WallOpening } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Axis, PropPlacement, QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { buildAlong, hollowHouse, housePlan, isWalked, lightPassages } from './flatKit';
import { corridorSoffit, halfMetres, lowerCeilingOver } from './planRecipes';
import { type AxisFrame, axisFrame, fixtureState, frameTowards, gridCenters, preferredAxis } from './recipes';

// ── the corner shop ───────────────────────────────────────────────────────────

/**
 * The shop, in metres from the back of its back room towards the street, and across: a room no bigger than a front room,
 * the back room behind part of it, and the covered way it looks out on.
 */
const shop = { back: [2, 5.5], floor: [5.5, 13], way: [13, 15], wide: 6.5, backWide: 3.5 } as const;

/** Its front: the stall riser under the window, the head of its glass, the window's span across it and the door's. */
const front = { riser: 0.55, head: 2.35, window: [0.35, 4.3], door: [4.75, 5.85] } as const;

/** The way through to the back room: its span across the shop, and its height. */
const backDoor = { span: [1.5, 2.4], high: 2.1 } as const;

/** Where the shop stands: its frame towards the street, and how a distance across it lies across the chunk, either way round. */
type ShopSite = { frame: AxisFrame; across: (from: number, to: number) => Vec2 };

const shopSite = (context: ChunkContext): ShopSite => {
    const { random, size, info } = context;
    const frame = frameTowards(context, ['street', 'alley', 'megablock', 'parking']);
    const { shape } = info.edges[frame.endSide];
    const isMirrored = random.chance(0.5);
    const window = (front.window[0] + front.window[1]) / 2;
    // Its window stands across from the way in off the street, so the shop is what one comes in to.
    const from =
        shape.kind === 'wall' || shape.kind === 'open'
            ? halfMetres(context, [1.5, size - 1.5 - shop.wide])
            : Math.round(((shape.start + shape.end) / 2 - (isMirrored ? shop.wide - window : window)) * 2) / 2;
    const at = clamp(from, 1.5, size - 1.5 - shop.wide);
    return {
        frame,
        across: (a, b) => (isMirrored ? [at + shop.wide - b, at + shop.wide - a] : [at + a, at + b]),
    };
};

/** The shop's front on its covered way: painted timber round one window, its shutter stopped half way down, and a door left open. */
const glazeFront = (context: ChunkContext, { frame, across }: ShopSite, paint: MaterialKey): void => {
    const { mesh, ceilingHeight } = context;
    const at = shop.floor[1];
    const [from, to] = across(...front.window);
    const door = across(...front.door);
    const whole = across(0, shop.wide);
    const openings: WallOpening[] = [
        { start: door[0], end: door[1], height: front.head },
        { start: from, end: to, height: front.head, bottom: front.riser },
    ];
    const finish = { lower: paint, upper: paint, wainscotHeight: 0 };
    buildInteriorWall(context, frame.point(at, whole[0]), frame.point(at, whole[1]), {
        openings,
        finish,
        thickness: 0.16,
    });
    const bar = (along: Vec2, span: Vec2, heights: Vec2, material: MaterialKey) => {
        const { x0, z0, x1, z1 } = frame.rect(along, span);
        mesh.box(material, [x0, heights[0], z0], [x1, heights[1], z1]);
    };
    const { x0, z0, x1, z1 } = frame.rect([at, at], [from, to]);
    mesh.quad(
        'clearPane',
        [
            [x0, front.riser, z0],
            [x1, front.riser, z1],
            [x1, front.head, z1],
            [x0, front.head, z0],
        ],
        frame.axis === 'x' ? [1, 0, 0] : [0, 0, 1],
    );
    context.addBoxCollider(frame.rect([at - 0.05, at + 0.05], [from, to]), { bottom: 0, top: front.head });
    for (const share of [1 / 3, 2 / 3]) {
        const middle = from + (to - from) * share;
        bar([at - 0.04, at + 0.04], [middle - 0.02, middle + 0.02], [front.riser, front.head], paint);
    }
    bar([at + 0.08, at + 0.34], [from - 0.08, to + 0.08], [front.head - 0.08, ceilingHeight], 'metalDark');
    bar([at + 0.16, at + 0.2], [from, to], [1.62, front.head - 0.08], 'shutterSteel');
    bar([at + 0.13, at + 0.23], [from, to], [1.57, 1.64], 'metalDark');
};

/** Where whoever keeps the shop sits: an armchair turned to a radio that is still on, behind a curtain of strips. */
const furnishBack = (context: ChunkContext, plan: FloorPlan, { frame, across }: ShopSite): void => {
    const [near, far] = across(0, shop.backWide);
    const at = shop.back[1];
    const opening = across(...backDoor.span);
    buildInteriorWall(context, frame.point(at, near), frame.point(at, far), {
        openings: [{ start: opening[0], end: opening[1], height: backDoor.high }],
    });
    const wide = opening[1] - opening[0];
    addStripCurtain(
        context,
        { position: frame.point(at, (opening[0] + opening[1]) / 2), turns: frame.facingAlong(1) },
        [wide, backDoor.high],
    );
    context.placement.reserve(frame.rect([at - 1.2, at + 1], opening));
    const site = { plan, hall: frame.rect([...shop.back], [near, far]) };
    [frame.startSide, ...frame.acrossSides].some(
        (side) =>
            buildAlong(context, site, side, { depth: 0.95, off: 0.5, least: 1.9, walled: [frame.endSide] }, (at) =>
                context.withFrame(at, () => {
                    addArmchair(context, { position: [-0.45, 0], turns: 0 }, 'tartan');
                    context.mesh.box('cardboard', [0.35, 0, -0.35], [0.85, 0.5, 0.15], ['bottom']);
                    context.addBoxCollider({ x0: 0.35, z0: -0.35, x1: 0.85, z1: 0.15 }, { top: 0.5 });
                    addSmallThing(
                        context,
                        { position: [0.6, -0.1], turns: 3, elevation: 0.5 },
                        'radio',
                        context.random,
                    );
                }),
            ) > 0,
    );
    const [x, z] = frame.point(shop.back[0] + 1.6, (near + far) / 2);
    addBulb(context, [x, 2.15, z], { cableTop: context.ceilingHeight, candela: 5 });
};

/** Shelves to the ceiling down both its walls and two islands as high between them, chillers at the back, the counter in the window. */
const stockShop = (context: ChunkContext, plan: FloorPlan, { frame, across }: ShopSite): void => {
    const hall = frame.rect([...shop.floor], across(0, shop.wide));
    const site = { plan, hall };
    const walled = [frame.startSide, frame.endSide];
    const high = corridorSoffit - 0.1;
    for (const side of frame.acrossSides)
        buildAlong(context, site, side, { depth: shelfDepth, off: 0.03, walled }, (placement, length) =>
            addShopShelves(context, placement, length, { top: high, out: [1] }),
        );
    buildAlong(
        context,
        site,
        frame.startSide,
        { depth: 0.66, off: 0.34, inset: shelfDepth + 0.05, walled: frame.acrossSides },
        (placement, length, isLongest) => {
            if (isLongest) addChillers(context, placement, length);
        },
    );
    const aisle = (shop.wide - 2 * (planWallHalf + shelfDepth) - 4 * shelfDepth) / 3;
    const first = planWallHalf + shelfDepth + aisle + shelfDepth;
    for (const middle of [first, shop.wide - first]) {
        const [from, to] = [shop.floor[0] + 1.95, shop.floor[1] - 2.7];
        if (!context.placement.claim(frame.rect([from, to], across(middle - shelfDepth, middle + shelfDepth))))
            continue;

        const [low, top] = across(middle, middle);
        addShopShelves(
            context,
            { position: frame.point((from + to) / 2, (low + top) / 2), turns: frame.axis === 'x' ? 0 : 1 },
            to - from,
            { top: 1.9, out: [-1, 1] },
        );
    }
    const [low, top] = across(0.65, 2.95);
    const counter = shop.floor[1] - 1.35;
    if (context.placement.claim(frame.rect([counter - 0.3, counter + 0.3], [low, top])))
        addShopCounter(
            context,
            { position: frame.point(counter, (low + top) / 2), turns: frame.facingAlong(-1) },
            top - low,
        );
};

/**
 * The shop on the corner, open all night with nobody in it: shelves to the ceiling and hardly room to pass between them, a
 * counter in the window, and behind a curtain of strips the chair and the radio of whoever keeps it.
 */
const cornerShop: Archetype = {
    zone: 'flats',
    label: 'The corner shop',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const paint = wingRandom(context.info, 'shop front').pick(['enamelGreen', 'mahogany', 'paintTeal'] as const);
        context.standAlone();
        const site = shopSite(context);
        const { frame, across } = site;
        const plan = hollowHouse(context, [
            frame.rect([...shop.floor], across(0, shop.wide)),
            frame.rect([...shop.back], across(0, shop.backWide)),
            frame.rect([...shop.way], [1, size - 1]),
        ]);
        context.placement.reserve(frame.rect([shop.floor[1] - 1.1, shop.way[1]], across(...front.door)));
        context.underSoffit(corridorSoffit, () => {
            glazeFront(context, site, paint);
            furnishBack(context, plan, site);
            stockShop(context, plan, site);
            const middle = across(shop.wide / 2, shop.wide / 2)[0];
            for (const along of [shop.floor[0] + 1.3, shop.floor[1] - 1.9])
                addTubeLight(
                    context,
                    frame.point(along, middle),
                    frame.axis === 'x' ? 'z' : 'x',
                    along < 8 ? fixtureState(random, { flickering: 0.4, dead: 0.2 }) : 'lit',
                );
        });
        lightPassages(context, plan);
    },
};

// ── the launderette ───────────────────────────────────────────────────────────

/** The launderette: how long and how wide, and how deep its washers and its dryers stand in their walls. */
const laundry = { along: [2.5, 13.5], wide: 4.5, washers: 0.74, dryers: 0.94 } as const;

/** A row of machines built into a wall: tile over them to the ceiling, flush with their fronts. */
const buildInMachines = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    kind: 'washer' | 'dryer',
): void => {
    addLaundryMachines(context, placement, length, kind);
    const [top, half] = kind === 'washer' ? [1.12, 0.35] : [1.86, 0.45];
    context.withFrame({ ...placement, decay: 'whole' }, () =>
        context.mesh.box(
            'whiteSubway',
            [-length / 2, top, -half],
            [length / 2, context.ceilingHeight, half - 0.02],
            ['top'],
        ),
    );
};

/**
 * A launderette, long and narrow: washers built into the whole of one wall and dryers into the other, and a bench down the
 * middle to wait on. One drum is still turning behind its steamed glass, and lights the bench.
 */
const launderette: Archetype = {
    zone: 'flats',
    label: 'The launderette',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        context.standAlone();
        context.finishIn({ floor: 'checkerFloor', wallLower: 'whiteSubway' });
        const from = halfMetres(context, [2, size - 2 - laundry.wide]);
        const hall = frame.rect([...laundry.along], [from, from + laundry.wide]);
        const plan = hollowHouse(context, [hall]);
        const [washers, dryers] = random.shuffle<Side>(frame.acrossSides);
        const middle = from + laundry.wide / 2 + (washers === frame.acrossSides[0] ? -0.1 : 0.1);
        context.underSoffit(corridorSoffit, () => {
            buildAlong(
                context,
                { plan, hall },
                washers,
                { depth: laundry.washers, off: 0.36 },
                (at, length, isLongest) => {
                    buildInMachines(context, at, length, 'washer');
                    if (!isLongest) return;

                    const count = Math.max(1, Math.round(length / 0.85));
                    const x = -length / 2 + (Math.floor(count / 2) + 0.5) * (length / count);
                    context.withFrame({ ...at, decay: 'whole' }, () => addTurningWash(context, [x, 0.55, 0.375], 0.2));
                },
            );
            buildAlong(context, { plan, hall }, dryers, { depth: laundry.dryers, off: 0.46 }, (at, length) =>
                buildInMachines(context, at, length, 'dryer'),
            );
            for (const along of [size / 2 - 2.2, size / 2 + 2.2])
                if (context.placement.claim(frame.rect([along - 1.3, along + 1.3], [middle - 0.22, middle + 0.22])))
                    addServiceBench(
                        context,
                        { position: frame.point(along, middle), turns: frame.facingAcross(1) },
                        2.4,
                    );
            // Of its three tubes one still works, at the far end from most of it, so the turning drum is what lights the bench.
            const working = random.pick([0, 2]);
            for (const [index, along] of [4, size / 2, size - 4].entries())
                addTubeLight(
                    context,
                    frame.point(along, from + laundry.wide / 2),
                    frame.axis,
                    index === working ? fixtureState(random, { flickering: 0.4, dead: 0 }) : 'dead',
                );
        });
        lightPassages(context, plan);
    },
};

// ── the light court ───────────────────────────────────────────────────────────

/** The court: half its width, how high the house goes up round it, and its storeys. */
const court = { half: 3.5, storey: 3.1, storeys: 4 } as const;

/** The corners of a rect from its north-west round. */
const cornersOf = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];

/** One wall of the house over the court, seen from in it: its windows floor over floor, a few lit, and a soil pipe down it. */
const riseWall = (context: ChunkContext, lit: Set<number>, wall: number): void => {
    const { mesh, ceilingHeight } = context;
    for (let floor = 0; floor < court.storeys; floor++)
        for (const [column, x] of [-1.75, 1.75].entries()) {
            const isLit = lit.has(wall * court.storeys * 2 + floor * 2 + column);
            const sill = ceilingHeight + floor * court.storey + 0.75;
            const small = (wall + column) % 3 === 0;
            addSashWindow(context, [x, sill], small ? [0.6, 0.8] : [1, 1.5], isLit ? 'litWindow' : 'darkWindow');
        }
    if (wall % 2) return;

    mesh.tube('metalDark', [0.15, 0, 0.09], [0.15, ceilingHeight + court.storeys * court.storey, 0.09], 0.06, 7);
    for (let floor = 0; floor < court.storeys; floor++) {
        const y = ceilingHeight + floor * court.storey + 0.5;
        mesh.tube('metalDark', [0.15, y, 0.09], [1.2, y + 0.12, 0.09], 0.045, 6);
        mesh.cylinder('metalDark', [0.15, 0.09], 0.08, [y - 0.08, y + 0.08], { segments: 8 });
    }
};

/** The walls round the court from the ceiling of its walk to the sky, and what is on them. */
const riseHouse = (context: ChunkContext, hole: Rect): void => {
    const { mesh, random, ceilingHeight, size } = context;
    const brick = context.info.zone.materials.wallUpper === 'brickRed' ? 'brickRed' : 'yellowBrick';
    const top = ceilingHeight + court.storeys * court.storey;
    const lit = new Set(Array.from({ length: 6 }, () => random.integer(0, court.storeys * 8 - 1)));
    const rim = cornersOf(hole);
    context.ceilingHoles.push(hole);
    context.outOfReach(() => {
        for (let wall = 0; wall < 4; wall++)
            mesh.wall(brick, [rim[wall], rim[(wall + 1) % 4]], [ceilingHeight, top], 1);
        const middles = [
            { position: [size / 2, hole.z0], turns: 0 },
            { position: [hole.x1, size / 2], turns: 3 },
            { position: [size / 2, hole.z1], turns: 2 },
            { position: [hole.x0, size / 2], turns: 1 },
        ] as const satisfies readonly { position: Vec2; turns: QuarterTurns }[];
        for (const [wall, { position, turns }] of middles.entries())
            mesh.withFrame({ position: [...position], turns }, () => riseWall(context, lit, wall));
        for (const [floor, across] of [
            [1, -1.6],
            [2, 0.9],
        ]) {
            const y = ceilingHeight + floor * court.storey + 0.6;
            const line: [Vec2, Vec2] = [
                [hole.x0 + 0.05, size / 2 + across],
                [hole.x1 - 0.05, size / 2 + across],
            ];
            addWashingLine(context, ...line, y);
        }
    });
};

/**
 * The light court in the middle of the house: a walk round the foot of it under the flats, and in the middle a yard open to
 * the rain, four floors of other people's windows going up round it to a square of night.
 */
const lightCourt: Archetype = {
    zone: 'flats',
    label: 'The light court',
    weight: 1.3,
    build: (context) => {
        const { size, mesh } = context;
        const middle = size / 2;
        const hole = rectAround([middle, middle], court.half);
        context.standAlone();
        if (!context.isUnoccupied(expandRect(hole, 0.3))) {
            for (const x of gridCenters(size, 8))
                for (const z of gridCenters(size, 8)) addPendant(context, [x, z], 2.6);
            return;
        }
        mesh.level('cobbleAlley', hole, 0.012);
        context.placement.reserve(expandRect(hole, 0.2));
        const rim = cornersOf(hole);
        const opening = (at: number): WallOpening => ({ start: at - 1.25, end: at + 1.25, height: 2.6 });
        const brick = { lower: 'whitewash', upper: 'whitewash', wainscotHeight: 0 } as const;
        for (let wall = 0; wall < 4; wall++)
            buildInteriorWall(context, rim[wall], rim[(wall + 1) % 4], {
                openings: [opening(middle - 1.65), opening(middle + 1.65)],
                thickness: 0.36,
                finish: brick,
            });
        riseHouse(context, hole);
        addPuddle(context, [middle + 0.6, middle - 0.4], [1.3, 0.9], { material: 'puddle', height: 0.016 });
        mesh.box('grating', [middle - 0.3, 0.012, middle - 0.3], [middle + 0.3, 0.03, middle + 0.3], ['bottom']);
        context.addLight([middle, 5, middle], { color: 0x8fa8d8, candela: 12, behavior: steadyLight });
        for (const [x, z] of [
            [2.2, 2.2],
            [size - 2.2, size - 2.2],
        ])
            addPendant(context, [x, z], 2.55);
        context.addSight([middle, middle], court.half, 'sombre');
    },
};

// ── the cellar ────────────────────────────────────────────────────────────────

/** The cellar's lanes, a body and a half wide, and a household's cage in every corner they leave. */
const cellarPlan: PlanStyle = {
    ...housePlan,
    layouts: { warren: 1 },
    roomWidth: [1.5, 2.5],
    roomDepth: 2.5,
    door: { width: 0.9, height: 2 },
    solid: 0,
};

/** A run of wire mesh on the line `at` across `axis`, from the floor to `high`: posts, three rails and the mesh between. */
const strungMesh = (context: ChunkContext, axis: Axis, at: number, [from, to]: Vec2, high: number): void => {
    const { mesh } = context;
    const point = (along: number, y: number, out = 0): Vec3 =>
        axis === 'x' ? [along, y, at + out] : [at + out, y, along];
    mesh.quad(
        'chainLink',
        [point(from, 0.06), point(to, 0.06), point(to, high), point(from, high)],
        axis === 'x' ? [0, 0, 1] : [1, 0, 0],
    );
    for (const y of [0.06, 1.1, high - 0.03])
        mesh.box('metalDark', point(from, y, -0.015), point(to, y + 0.035, 0.015));
    const posts = Math.max(1, Math.round((to - from) / 1));
    for (let post = 0; post <= posts; post++) {
        const along = from + ((to - from) * post) / posts;
        mesh.box('metalDark', point(along - 0.02, 0, -0.02), point(along + 0.02, high, 0.02), ['bottom']);
    }
};

/** The line `room`'s wall at `side` stands on. */
const lineOf = ({ rect }: PlanRoom, side: Side): number => ({ n: rect.z0, s: rect.z1, w: rect.x0, e: rect.x1 })[side];

/** How many of its sides a cage shows to the lanes: two, where a lane turns round it. */
const sidesSeen = (plan: FloorPlan, room: PlanRoom): number =>
    sides.filter((side) => contactRuns(plan.grid, room.cells, side, isWalked).length > 0).length;

/** One household's cage: wire on every side that is not the cellar's own wall, a padlock on its gate. */
const wireCage = (context: ChunkContext, plan: FloorPlan, room: PlanRoom): void => {
    for (const side of sides)
        for (const [from, to] of contactRuns(
            plan.grid,
            room.cells,
            side,
            (space) => isWalked(space) || space > room.id,
        ))
            strungMesh(
                context,
                side === 'n' || side === 's' ? 'x' : 'z',
                lineOf(room, side),
                [from * planCell, to * planCell],
                corridorSoffit,
            );
    const [gate] = room.doors;
    if (gate) {
        const [x, z] = gate.axis === 'x' ? [gate.span[1], gate.at] : [gate.at, gate.span[1]];
        context.mesh.box('brass', [x - 0.03, 1.0, z - 0.03], [x + 0.03, 1.06, z + 0.03]);
    }
    context.addBoxCollider(room.rect);
};

/** What a household put away down there: a few boxes, against the back of its cage. */
const fillCage = (context: ChunkContext, { interior }: PlanRoom): void => {
    const { mesh, random } = context;
    for (let box = random.integer(0, 3); box > 0; box--) {
        const [half, high] = [random.range(0.16, 0.27), random.range(0.25, 0.5)];
        const x = random.range(interior.x0 + half + 0.05, interior.x1 - half - 0.05);
        const z = random.range(interior.z0 + half + 0.05, interior.z1 - half - 0.05);
        mesh.box('cardboard', [x - half, 0, z - half], [x + half, high, z + half], ['bottom']);
    }
};

/** The cage somebody was in: a lamp left on in it, over a chair that faces out through the wire. */
const lightCage = (context: ChunkContext, { interior, doors }: PlanRoom): void => {
    const [x, z] = rectCenter(interior);
    const [gate] = doors;
    const turns: QuarterTurns = !gate ? 0 : gate.axis === 'x' ? (gate.at > z ? 0 : 2) : gate.at > x ? 1 : 3;
    context.outOfReach(() => addPlainChair(context, { position: [x, z], turns }));
    addBulb(context, [x, 2.05, z], { cableTop: context.ceilingHeight, candela: 13 });
};

/**
 * The cellar under the flats: low lanes turning between cages of wire, one to a household, so that all of it is seen
 * through and none of it is straight ahead. At one turn a cage has its lamp on, and a chair in it.
 */
const storageCages: Archetype = {
    zone: 'flats',
    label: 'The cages in the cellar',
    weight: 1,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        context.standAlone();
        context.finishIn({
            floor: 'grimeConcrete',
            ceiling: 'grimeConcrete',
            wallLower: 'whitewash',
            wallUpper: 'whitewash',
        });
        const plan = layFloorPlan(context, cellarPlan);
        const { rooms } = plan;
        const fromMiddle = ({ rect }: PlanRoom) => {
            const [x, z] = rectCenter(rect);
            return Math.hypot(x - size / 2, z - size / 2);
        };
        const [lit] = [...rooms].sort(
            (a, b) => sidesSeen(plan, b) - sidesSeen(plan, a) || fromMiddle(a) - fromMiddle(b),
        );
        context.underSoffit(corridorSoffit, () => {
            for (const room of rooms) {
                wireCage(context, plan, room);
                if (room === lit) lightCage(context, room);
                else fillCage(context, room);
            }
            for (const { point } of corridorLightPoints(plan, 5)) {
                const state = fixtureState(random, { flickering: 0.1, dead: 0.5 }, context.blackoutAt(point));
                addBulb(context, [point[0], corridorSoffit - 0.2, point[1]], {
                    cableTop: corridorSoffit,
                    candela: 4,
                    state,
                });
            }
            const pipe = halfMetres(context, [4, size - 4]);
            addCeilingPipe(context, [pipe, 0.3], [pipe, size - 0.3], {
                drop: 0.22,
                radius: 0.08,
                material: 'metalPaint',
            });
        });
        // Only the cellar's own walls are left to build once the cages count as floor.
        for (const room of rooms) plan.grid.fill(room.cells, spaces.corridor);
        buildFloorPlan(context, { ...plan, rooms: [], doors: [] });
        lowerCeilingOver(context, plan, isWalked, corridorSoffit);
    },
};

export const flatShopArchetypes = { cornerShop, launderette, lightCourt, storageCages } satisfies Record<
    string,
    Archetype
>;
