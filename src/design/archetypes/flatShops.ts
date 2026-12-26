import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb, addPendant, addTubeLight } from '../../construction/elements/lighting';
import { addPuddle } from '../../construction/elements/puddles';
import { addCeilingPipe, addStorageCage } from '../../construction/props/basementProps';
import { addLaundryCart, addLaundryMachines, addServiceBench } from '../../construction/props/serviceProps';
import { addWashingLine } from '../../construction/props/streetProps';
import {
    addChillers,
    addSashWindow,
    addShopCounter,
    addShopShelves,
    addTurningWash,
} from '../../construction/props/tenementProps';
import { buildInteriorWall, type WallOpening } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectAround } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    axisFrame,
    claimAcrossWays,
    claimAgainstRoomWall,
    clearOfEdgeDoors,
    fixtureState,
    frameTowards,
    gridCenters,
    preferredAxis,
} from './recipes';

const wholeRoom = ({ size }: ChunkContext): Rect => ({ x0: 0, z0: 0, x1: size, z1: size });

/** Props as long as they fit down each solid stretch of the wall at `side`, the longest of `lengths` first, `depth` deep. */
const lineWall = (
    context: ChunkContext,
    side: Side,
    lengths: readonly number[],
    depth: number,
    draw: (placement: { position: Vec2; turns: QuarterTurns }, length: number) => void,
): number => {
    let placed = 0;
    for (const length of lengths)
        for (const offset of [0, -4.2, 4.2, -5.2, 5.2]) {
            const at = claimAgainstRoomWall(context, wholeRoom(context), side, [length, depth], depth / 2, offset);
            if (!at) continue;

            draw(at, length - 0.05);
            placed++;
        }
    return placed;
};

// ── the corner shop ───────────────────────────────────────────────────────────

/** The front of the shop: how far in from the street it stands, its stall riser, the head of its glass and its two ways in. */
const front = { inset: 4, riser: 0.55, head: 2.75, door: 1.8 } as const;

/** The middles of the shop's two doorways across its front, and the panes of glass between and beside them. */
const frontOf = (size: number): { doors: Vec2; panes: Vec2[] } => {
    const doors: Vec2 = [size * 0.28, size * 0.72];
    const half = front.door / 2;
    return {
        doors,
        panes: [
            [0.35, doors[0] - half],
            [doors[0] + half, doors[1] - half],
            [doors[1] + half, size - 0.35],
        ],
    };
};

/** The glass front, dark painted timber round it, its shutter stopped half way down over the middle window. */
const glazeFront = (context: ChunkContext, frame: AxisFrame, at: number, paint: MaterialKey): void => {
    const { mesh, size, ceilingHeight } = context;
    const { doors, panes } = frontOf(size);
    const openings: WallOpening[] = [
        ...doors.map((middle) => ({
            start: middle - front.door / 2,
            end: middle + front.door / 2,
            height: front.head,
        })),
        ...panes.map(([start, end]) => ({ start, end, height: front.head, bottom: front.riser })),
    ];
    const finish = { lower: paint, upper: paint, wainscotHeight: 0 };
    buildInteriorWall(context, frame.point(at, 0), frame.point(at, size), { openings, finish, thickness: 0.2 });
    const bar = (along: Vec2, across: Vec2, heights: Vec2, material: MaterialKey = paint) => {
        const [a, b] = [frame.point(along[0], across[0]), frame.point(along[1], across[1])];
        mesh.box(material, [a[0], heights[0], a[1]], [b[0], heights[1], b[1]]);
    };
    for (const [from, to] of panes) {
        const { x0, z0, x1, z1 } = frame.rect([at, at], [from, to]);
        const normal = frame.axis === 'x' ? ([1, 0, 0] as const) : ([0, 0, 1] as const);
        mesh.quad(
            'clearPane',
            [
                [x0, front.riser, z0],
                [x1, front.riser, z1],
                [x1, front.head, z1],
                [x0, front.head, z0],
            ],
            [...normal],
        );
        context.addBoxCollider(frame.rect([at - 0.05, at + 0.05], [from, to]), { bottom: 0, top: front.head });
        const mullions = Math.max(1, Math.round((to - from) / 1.4));
        for (let mullion = 1; mullion < mullions; mullion++) {
            const across = from + ((to - from) * mullion) / mullions;
            bar([at - 0.05, at + 0.05], [across - 0.025, across + 0.025], [front.riser, front.head]);
        }
    }
    // The shutter hangs on the street's side, in its box.
    const [from, to] = panes[1];
    bar(
        [at + 0.12, at + 0.4],
        [from - 0.1, to + 0.1],
        [front.head, Math.min(ceilingHeight, front.head + 0.36)],
        'metalDark',
    );
    bar([at + 0.2, at + 0.24], [from, to], [1.55, front.head], 'shutterSteel');
    bar([at + 0.17, at + 0.27], [from, to], [1.5, 1.57], 'metalDark');
};

/** The shop behind its front: shelves in islands down it, chillers along its back, and a counter by the door. */
const stockShop = (context: ChunkContext, frame: AxisFrame, depth: number): void => {
    const { size } = context;
    const back = [frame.startSide, ...frame.acrossSides];
    lineWall(context, back[0], [6.4, 4, 2.4], 0.7, (at, length) => addChillers(context, at, length));
    const counter = frame.point(depth - 1.7, size / 2);
    if (context.placement.claim(frame.rect([depth - 2.4, depth - 1], [size / 2 - 1.4, size / 2 + 1.4])))
        addShopCounter(context, { position: counter, turns: frame.facingAlong(-1) }, 2.4);
    for (const across of [size / 2 - 5, size / 2 - 1.8, size / 2 + 1.8, size / 2 + 5])
        for (const [from, to] of [
            [2.3, depth - 3.4],
            [2.3, (depth - 1) / 2 - 0.4],
            [(depth - 1) / 2 + 0.6, depth - 3.4],
        ]) {
            if (!context.placement.claim(frame.rect([from, to], [across - 0.5, across + 0.5]))) continue;

            const position = frame.point((from + to) / 2, across);
            addShopShelves(context, { position, turns: frame.axis === 'x' ? 0 : 1 }, to - from);
            if (from === 2.3 && to === depth - 3.4) break;
        }
};

/**
 * The shop on the corner, open all night with nobody in it: cold light on every shelf behind the glass, its shutter stuck
 * half way down, and the covered way in front of it as dark as the street.
 */
const cornerShop: Archetype = {
    zone: 'flats',
    label: 'The corner shop',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const frame = frameTowards(context, ['street', 'alley', 'megablock', 'parking']);
        const paint = wingRandom(context.info, 'shop front').pick(['enamelGreen', 'mahogany', 'paintTeal'] as const);
        context.standAlone();
        const wanted = size - front.inset;
        const at = clearOfEdgeDoors(context, frame.acrossSides, wanted, 0.2, [0, size], 2.6) ?? wanted;
        glazeFront(context, frame, at, paint);
        for (const middle of frontOf(size).doors)
            context.placement.reserve(frame.rect([at - 1.1, at + 1.1], [middle - 0.95, middle + 0.95]));
        stockShop(context, frame, at);
        for (const across of [size * 0.18, size / 2, size * 0.82])
            for (const along of [at * 0.28, at * 0.72])
                addTubeLight(
                    context,
                    frame.point(along, across),
                    frame.axis,
                    fixtureState(random, { flickering: 0.1, dead: 0.25 }),
                );
        const [x, z] = frame.point((at + size) / 2, size / 2);
        addBulb(context, [x, 2.7, z], { cableTop: context.ceilingHeight, candela: 6 });
    },
};

// ── the launderette ───────────────────────────────────────────────────────────

/**
 * A launderette: machines round its walls and a double bank of them down the middle, benches between to wait on. One is
 * still going, with a light on in it.
 */
const launderette: Archetype = {
    zone: 'flats',
    label: 'The launderette',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        context.standAlone();
        context.finishIn({ floor: 'checkerFloor', wallLower: 'whiteSubway' });
        const middle = size / 2;
        let isTurning = false;
        const bank = (at: { position: Vec2; turns: QuarterTurns }, length: number) => {
            addLaundryMachines(context, at, length, 'washer');
            if (isTurning) return;

            isTurning = true;
            const count = Math.max(1, Math.round(length / 0.85));
            const x = -length / 2 + (Math.floor(count / 2) + 0.5) * (length / count);
            context.withFrame({ ...at, decay: 'whole' }, () => addTurningWash(context, [x, 0.55, 0.375], 0.2));
        };
        for (const length of [8.5, 5.1]) {
            const rect = frame.rect([middle - length / 2, middle + length / 2], [middle - 0.75, middle + 0.75]);
            if (!claimAcrossWays(context, rect, { round: 1.2 })) continue;

            for (const sign of [-1, 1] as const)
                bank({ position: frame.point(middle, middle + sign * 0.37), turns: frame.facingAcross(sign) }, length);
            break;
        }
        const [washers, dryers] = frame.acrossSides;
        lineWall(context, washers, [7.7, 4.3, 2.6], 0.78, bank);
        lineWall(context, dryers, [7.7, 4.4, 2.2], 0.98, (at, length) =>
            addLaundryMachines(context, at, length, 'dryer'),
        );
        for (const side of [-1, 1] as const) {
            const position = frame.point(middle, middle + side * 3.4);
            if (
                context.placement.claim(
                    frame.rect(
                        [middle - 1.2, middle + 1.2],
                        [position[frame.axis === 'x' ? 1 : 0] - 0.3, position[frame.axis === 'x' ? 1 : 0] + 0.3],
                    ),
                )
            )
                addServiceBench(context, { position, turns: frame.facingAcross(-side as 1 | -1) }, 2.2);
        }
        const cart = frame.point(2.6, middle + 2.4);
        if (context.placement.claim(rectAround(cart, 0.5))) addLaundryCart(context, { position: cart, turns: 0 });
        for (const along of [3, middle, size - 3])
            for (const across of [middle - 2.6, middle + 2.6])
                addTubeLight(
                    context,
                    frame.point(along, across),
                    frame.axis,
                    fixtureState(random, { flickering: 0.12, dead: 0.2 }),
                );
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
        context.addLight([middle, 6.2, middle], { color: 0x8fa8d8, candela: 26, behavior: steadyLight });
        for (const [x, z] of [
            [2.2, 2.2],
            [size - 2.2, size - 2.2],
        ])
            addPendant(context, [x, z], 2.55);
        context.addSight([middle, middle], court.half, 'sombre');
    },
};

// ── the cellar ────────────────────────────────────────────────────────────────

/** How wide and how deep one household's cage is. */
const cage: Vec2 = [1.9, 1.5];

/** What a household put away down there: boxes on a shelf, for the most part, seen through the mesh. */
const fillCage = (context: ChunkContext, at: { position: Vec2; turns: QuarterTurns }, isLit: boolean): void =>
    context.withFrame({ ...at, decay: 'whole' }, () => {
        const { mesh, random } = context;
        for (let box = 0; box < random.integer(1, 5); box++) {
            const [wide, high] = [random.range(0.3, 0.55), random.range(0.25, 0.45)];
            const x = random.range(-0.6, 0.6);
            const z = random.range(-0.5, 0.2);
            mesh.box('cardboard', [x - wide / 2, 0, z - 0.2], [x + wide / 2, high, z + 0.2], ['bottom']);
        }
        if (isLit) addBulb(context, [0, 1.95, 0], { candela: 12 });
    });

/** The cellar under the flats: lanes between cages of wire, one to a household. A lamp has been left on inside one of them. */
const storageCages: Archetype = {
    zone: 'flats',
    label: 'The cages in the cellar',
    weight: 1,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        context.standAlone();
        context.finishIn({
            floor: 'grimeConcrete',
            ceiling: 'grimeConcrete',
            wallLower: 'whitewash',
            wallUpper: 'whitewash',
        });
        const [wide, deep] = cage;
        const cages: { position: Vec2; turns: QuarterTurns }[] = [];
        for (const { across, facing } of [
            { across: 0.2 + deep / 2, facing: 1 },
            { across: size / 2 - deep / 2 - 0.02, facing: -1 },
            { across: size / 2 + deep / 2 + 0.02, facing: 1 },
            { across: size - 0.2 - deep / 2, facing: -1 },
        ] as const)
            for (let along = 1.4; along <= size - 1.3; along += wide) {
                const rect = frame.rect(
                    [along - wide / 2 + 0.01, along + wide / 2 - 0.01],
                    [across - deep / 2, across + deep / 2],
                );
                if (!context.placement.claim(rect, { borderMargin: 0.1 })) continue;

                const at = { position: frame.point(along, across), turns: frame.facingAcross(facing) };
                addStorageCage(context, at, [wide, deep]);
                cages.push(at);
            }
        const left = cages.length ? random.integer(0, cages.length - 1) : -1;
        for (const [index, at] of cages.entries()) fillCage(context, at, index === left);
        for (const [across, radius] of [
            [size * 0.27 - 0.5, 0.09],
            [size * 0.27 - 0.2, 0.05],
            [size * 0.73 + 0.4, 0.11],
        ])
            addCeilingPipe(context, frame.point(0.3, across), frame.point(size - 0.3, across), {
                drop: 0.3,
                radius,
                material: 'metalPaint',
            });
        for (const across of [size * 0.27, size * 0.73])
            for (const along of [2.7, size / 2, size - 2.7]) {
                const [x, z] = frame.point(along, across);
                const state = fixtureState(random, { flickering: 0.1, dead: 0.45 });
                addBulb(context, [x, context.ceilingHeight - 0.25, z], {
                    cableTop: context.ceilingHeight,
                    candela: 8,
                    state,
                });
            }
    },
};

export const flatShopArchetypes = { cornerShop, launderette, lightCourt, storageCages } satisfies Record<
    string,
    Archetype
>;
