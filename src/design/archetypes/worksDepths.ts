import type { ChunkContext } from '../../construction/ChunkContext';
import { addCableWeb } from '../../construction/elements/cables';
import { addFan } from '../../construction/elements/fans';
import { addGlow } from '../../construction/elements/lighting';
import { addFloorLamp, addSootyRoofLight, addTaskLamp } from '../../construction/elements/worksLights';
import type { MeshBatcher } from '../../construction/MeshBatcher';
import { addAssemblyLine, addOverheadLine } from '../../construction/props/assemblyProps';
import {
    addGantryCrane,
    addRam,
    drawGear,
    drawGreatFan,
    drivenGear,
    type Gear,
    gearPitch,
    gearRadius,
    gearTrain,
} from '../../construction/props/machineProps';
import { addPlantBlock, type PlantBlockKind } from '../../construction/props/plantBlocks';
import { addRobot } from '../../construction/props/robotProps';
import { edgeOpeningTop } from '../../construction/walls';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    addBeacon,
    againstSide,
    finishHall,
    hangLineShafts,
    layAisles,
    layGrates,
    layRingWay,
    layWreck,
    standMachines,
} from './industryKit';
import { axisFrame, footprintOf } from './recipes';

/** The blocks that fill the floor between the ways, the biggest first, with how many of each may stand. */
const blockSizes: readonly { size: Vec2; most: number }[] = [
    { size: [3.6, 2.4], most: 6 },
    { size: [2.7, 1.8], most: 8 },
    { size: [1.8, 1.5], most: 10 },
    { size: [1.2, 1.2], most: 12 },
];

/** Pipes in bundles across the ways just over a head, each run out of one block and into another. */
const pipeOver = (context: ChunkContext, ways: readonly Rect[], blocks: readonly Rect[]): void => {
    const { random, mesh } = context;
    const inBlock = (x: number, z: number) =>
        blocks.some((block) => x > block.x0 && x < block.x1 && z > block.z0 && z < block.z1);
    for (const { x0, x1, z0, z1 } of ways) {
        const frame = axisFrame(x1 - x0 > z1 - z0 ? 'x' : 'z');
        const [from, to] = frame.axis === 'x' ? [x0, x1] : [z0, z1];
        const [low, high] = frame.axis === 'x' ? [z0 - 0.35, z1 + 0.35] : [x0 - 0.35, x1 + 0.35];
        for (let along = from + 0.4; along < to - 0.3; along += random.range(0.35, 0.95)) {
            const [a, b] = [frame.point(along, low), frame.point(along, high)];
            if (!inBlock(...a) || !inBlock(...b)) continue;

            const radius = random.pick([0.05, 0.07, 0.11, 0.17]);
            const height = random.range(2.62, 3.9);
            const metal = random.pick(['rustDeep', 'rustBright', 'sootyIron', 'machineGreen', 'wornSteel'] as const);
            mesh.tube(metal, [a[0], height, a[1]], [b[0], height + random.range(-0.1, 0.1), b[1]], radius, 7);
        }
    }
};

/**
 * No hall at all, only what is left between the machines: ways a body and a half wide through blocks of plant that go up
 * out of sight, gears and rams at work behind bars on both sides of your face, and pipes close overhead.
 */
const machineWarren: Archetype = {
    zone: 'works',
    label: 'Between the machines',
    weight: 2.4,
    windingStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const hub: Vec2 = [size / 2 + random.range(-3, 3), size / 2 + random.range(-3, 3)];
        const ways = layAisles(context, hub, 0.72);
        const rate = random.range(0.3, 0.42);
        const kinds: PlantBlockKind[] = [];
        const blocks: Rect[] = [];
        const anchors: Vec3[] = [];
        for (const { size: footprint, most } of blockSizes)
            anchors.push(
                ...standMachines(
                    context,
                    most,
                    footprint,
                    (placement) => {
                        // Every kind comes up before any returns.
                        if (!kinds.length)
                            kinds.push(
                                ...random.shuffle<PlantBlockKind>([
                                    'gears',
                                    'rams',
                                    'boiler',
                                    'manifold',
                                    'cabinets',
                                    'blower',
                                ]),
                            );
                        const kind = footprint[0] < 1.5 ? 'manifold' : (kinds.pop() ?? 'gears');
                        blocks.push(footprintOf(placement, footprint));
                        return addPlantBlock(context, placement, {
                            size: footprint,
                            height: random.range(4.4, 7.6),
                            kind,
                            tempo: { rate, phase: random.next() },
                        });
                    },
                    0,
                ),
            );
        pipeOver(context, ways, blocks);
        // One lamp where the ways meet, one far down another, and between them only what the machines give off.
        const { ceilingHeight } = context;
        addTaskLamp(context, [hub[0], 3.4, hub[1]], ceilingHeight, { radius: 0.95, candela: 60 });
        // A room walled on every side has no ways.
        const far = ways.length ? random.pick(ways) : null;
        const corner: Vec2 = far ? [(far.x0 + far.x1) / 2, (far.z0 + far.z1) / 2] : hub;
        if (Math.hypot(corner[0] - hub[0], corner[1] - hub[1]) > 2.5)
            addTaskLamp(context, [corner[0], 3.2, corner[1]], ceilingHeight, {
                radius: 0.9,
                candela: 60,
                tone: 'sodium',
            });
        for (const [x, y, z] of random.shuffle(anchors).slice(0, 2)) addBeacon(context, [x, y + 0.3, z]);
        hangLineShafts(context, 2, 8.4);
        layGrates(context, ways);
        layWreck(context, 0.3);
        addCableWeb(context, anchors, 46, { lowest: 2.8 });
    },
};

/**
 * Where the assembly lines run in every such hall, either side of the middle: the same in each, so that a line of them
 * goes on from hall to hall.
 */
const lineRows = [5.3, 10.7] as const;

/**
 * Two assembly lines the length of the hall, robots shoulder to shoulder along the far side of each and a press astride
 * its middle, every station in a hard cold light of its own. Between them lies the only straight way through, and over it
 * the same iron carcasses go by on hooks, bigger, out of one furnace and into the next.
 */
const assemblyLines: Archetype = {
    zone: 'works',
    label: 'Assembly lines',
    weight: 2.3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement, ceilingHeight } = context;
        context.standAlone();
        const ways = layRingWay(context, 1.55);
        placement.reserveWay(rectAround([size / 2, size / 2], size / 2, 1.1));
        const anchors: Vec3[] = [];
        const rate = random.range(0.2, 0.26);
        lineRows.forEach((across, index) => {
            const outward = index ? 1 : -1;
            const robots = across + outward * 2.55;
            const island: Rect = {
                x0: 1.6,
                x1: size - 1.6,
                z0: Math.min(across - outward * 1.2, robots + outward * 0.85),
                z1: Math.max(across - outward * 1.2, robots + outward * 0.85),
            };
            if (!placement.isFree(island, { ignoreDoorways: true, ignoreCorners: true })) return;

            placement.reserve(island);
            anchors.push(
                ...addAssemblyLine(
                    context,
                    { position: [size / 2, across], turns: index ? 2 : 0 },
                    { length: size - 3.3, rate },
                ),
            );
            for (const [station, x] of [3.9, 6, 10, 12.1].entries()) {
                const tool = station % 2 === index ? 'torch' : random.pick(['spindle', 'stump'] as const);
                addRobot(
                    context,
                    { position: [x, robots], turns: index ? 2 : 0 },
                    { scale: 0.86, tool, rate: random.range(0.45, 0.8), phase: random.range(0, 50) },
                );
            }
            addFloorLamp(context, [size / 2, robots], [size / 2 - outward * 1.5, 5.6, size / 2], {
                tone: 'cold',
                candela: 190,
            });
            // Nobody walks in behind the robots, nor between them.
            context.addBoxCollider(island, { top: 1.6 });
            context.mesh.box(
                'hazardYellow',
                [island.x0, 0, outward > 0 ? island.z1 - 0.1 : island.z0],
                [island.x1, 0.22, outward > 0 ? island.z1 : island.z0 + 0.1],
                ['bottom'],
            );
            for (const x of [5.1, 11]) {
                addTaskLamp(context, [x, 4.1, across + outward * 0.35], ceilingHeight, {
                    radius: 1.35,
                    bottom: 0.8,
                    candela: 190,
                });
            }
        });
        anchors.push(
            ...addOverheadLine(
                context,
                { position: [size / 2, size / 2], turns: 0 },
                { length: size - 0.5, height: 5.6, rate: 0.16 },
            ),
        );
        layGrates(context, [...ways, rectAround([size / 2, size / 2], size / 2 - 0.4, 1)]);
        finishHall(context, anchors, { lamps: [], cables: 46, litter: 0, fromBelow: 0, windows: 0.3 });
    },
};

/** How high the shaft of machines goes, in metres, and how far apart its decks lie. */
const [shaftHeight, deckRise] = [28, 4.5];

type DeckKind = 'gears' | 'rams' | 'beams' | 'fans' | 'tanks' | 'cabin';

/** One deck of machinery on a wall, in a frame whose x runs along the wall, z out of it, and whose floor is the deck. */
const drawDeck = (context: ChunkContext, kind: DeckKind, half: number): void => {
    const { mesh, random } = context;
    const deep = 1.7;
    mesh.box('sootyIron', [-half, -0.16, 0], [half, 0, deep]);
    for (let x = -half + 0.6; x < half; x += 2.4)
        mesh.tube('sootyIron', [x, -1.3, 0.05], [x, -0.1, deep - 0.1], 0.06, 4);
    for (const y of [0.5, 1]) mesh.tube('rustDeep', [-half, y, deep - 0.05], [half, y, deep - 0.05], 0.025, 4);
    const rate = random.range(0.25, 0.5);
    switch (kind) {
        case 'gears':
            for (const [index, gear] of gearTrain(random, half - 0.2, [0.15, deckRise - 0.5], {
                most: 6,
                first: [26, 38],
            }).entries())
                drawGear(
                    mesh,
                    gear,
                    gearPitch,
                    index % 2 ? [0.75, 1.05] : [0.7, 1.1],
                    random.pick(['rustBright', 'wornSteel', 'greasyIron'] as const),
                );
            return;
        case 'rams':
            for (let x = -half + 0.9; x < half - 0.5; x += 1.5) {
                mesh.cylinder('machineGreen', [x, 0.85], 0.42, [0, 1.5], { segments: 12 });
                const beat = { rate, phase: (x + half) / (half * 2) };
                mesh.driven({ kind: 'slide', travel: [0, 0.75, 0], ...beat }, () => {
                    mesh.cylinder('wornSteel', [x, 0.85], 0.24, [0.8, 2.7], { segments: 10, capped: false });
                    mesh.cylinder('greasyIron', [x, 0.85], 0.36, [2.7, 3], { segments: 10 });
                });
            }
            return;
        case 'beams':
            for (const x of [-half * 0.6, 0, half * 0.6]) {
                mesh.box('sootyIron', [x - 0.22, 0, 0.5], [x + 0.22, 2.3, 1.2]);
                const beat = { rate: rate * 0.7, phase: random.next() };
                mesh.driven({ kind: 'rock', pivot: [x, 2.4, 0.85], axis: [0, 0, 1], angle: 0.32, ...beat }, () => {
                    mesh.box('machineGreen', [x - 1.75, 2.22, 0.68], [x + 1.75, 2.6, 1.02]);
                    mesh.box('rustBright', [x + 1.3, 1.5, 0.6], [x + 1.75, 2.3, 1.1]);
                });
            }
            return;
        case 'fans':
            for (const x of [-half * 0.55, half * 0.55])
                drawGreatFan(mesh, [x, deckRise / 2 - 0.1], 1.65, { rate: rate * 1.5, phase: random.next() });
            context.addEmitter('greatFan', [0, 2, 0.5]);
            return;
        case 'tanks':
            for (const x of [-half * 0.55, half * 0.45]) {
                mesh.tube('worksPlate', [x - 2, 1.5, 0.9], [x + 2, 1.5, 0.9], 0.8, 16, true);
                for (const at of [-1.4, 0, 1.4])
                    mesh.tube('sootyIron', [x + at - 0.08, 1.5, 0.9], [x + at + 0.08, 1.5, 0.9], 0.85, 16, true);
                addGlow(context, 'underfloorFire', { behavior: { kind: 'fire' } }, (slot) => {
                    for (const slit of [-0.12, 0, 0.12])
                        mesh.box(slot, [x - 0.3, 1.5 + slit - 0.03, 1.66], [x + 0.3, 1.5 + slit + 0.03, 1.74]);
                });
                mesh.tube('rustBright', [x + 1.2, 2.2, 0.9], [x + 1.2, deckRise - 0.2, 0.9], 0.18, 9);
            }
            return;
        case 'cabin': {
            const x = random.range(-half * 0.4, half * 0.4);
            mesh.box('worksPlateGreen', [x - 1.8, 0, 0], [x + 1.8, 2.8, 1.5]);
            addGlow(context, 'underfloorFire', {}, (slot) => {
                for (const pane of [-1.15, 0, 1.15])
                    mesh.box(slot, [x + pane - 0.48, 1.1, 1.5], [x + pane + 0.48, 2.1, 1.52]);
            });
            // Someone, or a coat on a hook, at the middle window.
            mesh.box('greasyIron', [x - 0.13, 1.1, 1.52], [x + 0.13, 1.62, 1.525]);
            mesh.ellipsoid('greasyIron', [x, 1.75, 1.52], [0.1, 0.14, 0.02], [0, 1, 0], 0, 8);
        }
    }
};

/** The decks of machinery up every wall of the shaft that is solid enough, from over its openings to its roof. */
const stackWalls = (context: ChunkContext): Vec3[] => {
    const { random, size } = context;
    const anchors: Vec3[] = [];
    let turning: Side | null = null;
    for (const side of sides) {
        if (context.info.edges[side].shape.kind === 'open' || !context.clearOfStairs(againstSide(context, side, 1.9)))
            continue;

        const kinds = random.shuffle<DeckKind>(['gears', 'rams', 'beams', 'fans', 'tanks', 'cabin']);
        const turns = ({ n: 0, w: 1, s: 2, e: 3 } as const)[side];
        const position = (
            {
                n: [size / 2, 0.12],
                w: [0.12, size / 2],
                s: [size / 2, size - 0.12],
                e: [size - 0.12, size / 2],
            } satisfies Record<Side, Vec2>
        )[side];
        const first = Math.max(3.5, edgeOpeningTop(context, side) + 1.5);
        let deck = 0;
        for (let height = first; height < shaftHeight - deckRise; height += deckRise) {
            context.withFrame({ position, turns, elevation: height, decay: 'whole' }, () => {
                drawDeck(
                    context,
                    kinds[deck % kinds.length],
                    side === 'n' || side === 's' ? size / 2 - 0.3 : size / 2 - 1.9,
                );
                for (const x of [-5, 0, 5]) anchors.push(context.mesh.toChunk([x, deckRise - 1, 1.6]));
            });
            deck++;
        }
        turning ??= side;
    }
    // One fan with a lamp behind it, its blades' shadows going round the whole shaft.
    if (turning) {
        const axis = ({ n: [0, 0, 1], s: [0, 0, -1], w: [1, 0, 0], e: [-1, 0, 0] } satisfies Record<Side, Vec3>)[
            turning
        ];
        const [x, z] = [size / 2 - axis[0] * (size / 2 - 1.95), size / 2 - axis[2] * (size / 2 - 1.95)];
        addFan(context, [x, 12.4, z], axis, {
            radius: 1.3,
            reach: 15,
            candela: 190,
            tone: 'warm',
            phase: random.range(0, 6),
        });
    }
    return anchors;
};

/** The shaft all of it is driven from, up the middle of the hall: gears as wide as rooms lying flat on it, storey over storey. */
const addDriveColumn = (context: ChunkContext): Vec3[] => {
    const { random, mesh, size } = context;
    const middle: Vec2 = [size / 2, size / 2];
    const rate = 0.035;
    mesh.cylinder('worksPlate', middle, 2.1, [0, 2.7], { segments: 12 });
    for (const y of [0.05, 1.3, 2.55]) mesh.cylinder('sootyIron', middle, 2.18, [y, y + 0.16], { segments: 12 });
    addGlow(
        context,
        'furnaceMouth',
        { behavior: { kind: 'fire' }, lightPosition: [middle[0], 1.4, middle[1] + 2.7], candela: 16 },
        (slot) => {
            for (let slit = 0; slit < 12; slit++) {
                const angle = ((slit + 0.5) / 12) * Math.PI * 2;
                const at: Vec3 = [middle[0] + Math.sin(angle) * 2.04, 0.75, middle[1] + Math.cos(angle) * 2.04];
                mesh.orientedBox(slot, at, [0.5, 0.09, 0.06], [0, angle, 0]);
            }
        },
    );
    context.addCircleCollider(middle, 2.2);
    context.addEmitter('engine', [middle[0], 2, middle[1]]);
    mesh.driven({ kind: 'turn', pivot: [middle[0], 0, middle[1]], axis: [0, 1, 0], rate, phase: 0 }, () => {
        mesh.cylinder('wornSteel', middle, 0.42, [2.7, shaftHeight], { segments: 14, capped: false });
        for (let y = 3.6; y < shaftHeight; y += 2.6)
            mesh.box(
                'hazardYellow',
                [middle[0] - 0.5, y, middle[1] - 0.09],
                [middle[0] + 0.5, y + 0.5, middle[1] + 0.09],
            );
    });
    const anchors: Vec3[] = [];
    for (const [height, teeth] of [
        [5.4, 74],
        [10.6, 52],
        [15.4, 84],
        [20.8, 60],
    ] as const)
        mesh.withFrame(
            { position: middle, turns: 0, pose: { pitch: Math.PI / 2 } },
            () => {
                const great: Gear = { center: [0, 0], teeth, rate, set: 0 };
                drawGear(mesh, great, gearPitch, [-0.25, 0.25], random.pick(['sootyIron', 'rustBright'] as const));
                for (const angle of [random.range(0, 3), random.range(3.4, 6)]) {
                    const small = drivenGear(great, random.integer(12, 20), angle, gearPitch);
                    drawGear(mesh, small, gearPitch, [-0.25, 0.25], 'wornSteel');
                    // The spindle it turns runs on up into the dark.
                    const [x, y] = small.center;
                    mesh.tube('greasyIron', [x, y, -4.6], [x, y, 0.8], 0.1, 6);
                }
                anchors.push(mesh.toChunk([gearRadius(teeth, gearPitch), 0, 0.4]));
            },
            height,
        );
    // Rams all round its foot, one after another.
    for (let ram = 0; ram < 6; ram++) {
        const angle = (ram / 6) * Math.PI * 2;
        const at: Vec2 = [middle[0] + Math.cos(angle) * 1.5, middle[1] + Math.sin(angle) * 1.5];
        mesh.driven({ kind: 'slide', travel: [0, 0.55, 0], rate: 0.4, phase: ram / 6 }, () => {
            mesh.cylinder('wornSteel', at, 0.17, [2, 3.8], { segments: 10, capped: false });
            mesh.cylinder('greasyIron', at, 0.27, [3.8, 4.05], { segments: 10 });
        });
    }
    return anchors;
};

/** The side of a bucket, `[out, up]`: a scoop with a straight back to its chain. */
const bucketSide: readonly Vec2[] = [
    [-0.28, 1.92],
    [-0.28, 1.52],
    [-0.18, 1.4],
    [-0.02, 1.4],
    [0.16, 1.6],
    [0.24, 1.92],
];

/** The two chains a bucket hangs in, link after link for `long` metres down from `[x, top, z]`, where the next bucket's begin. */
const drawChainRun = (mesh: MeshBatcher, [x, top, z]: Vec3, long: number): void => {
    const links = Math.round(long / (mesh.showsFineParts ? 0.28 : 0.56));
    const pitch = long / links;
    for (let link = 0; link < links; link++) {
        const high = top - link * pitch;
        for (const side of [-1, 1]) {
            // Every other link stands inside its neighbours.
            const at = x + side * (0.42 + (link % 2) * 0.03);
            mesh.box(
                'greasyIron',
                [at - 0.014, high - pitch - 0.03, z - 0.045],
                [at + 0.014, high + 0.03, z + 0.045],
                ['top', 'bottom'],
            );
        }
    }
};

/** A chain of buckets climbing without end from a hood on the floor into the dark under the roof. */
const addBucketChain = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, ceilingHeight } = context;
    mesh.box('worksPlateGreen', [x - 0.75, 0, z - 0.6], [x + 0.75, 2.3, z + 0.6], ['bottom']);
    for (const side of [-0.52, 0.52])
        mesh.tube('greasyIron', [x + side, 2.2, z], [x + side, ceilingHeight, z], 0.035, 5);
    const travel = ceilingHeight - 1.4;
    const count = 14;
    for (let bucket = 0; bucket < count; bucket++)
        mesh.driven({ kind: 'convey', travel: [0, travel, 0], rate: 0.5 / count, phase: bucket / count }, () => {
            mesh.weighing(24, () => {
                mesh.extrudeSide(
                    'rustBright',
                    bucketSide.map(([out, y]): Vec2 => [z + out, y]),
                    [x - 0.38, x + 0.38],
                );
                for (const [from, to] of [
                    [-0.3, -0.25],
                    [0.21, 0.26],
                ])
                    mesh.box('greasyIron', [x - 0.4, 1.88, z + from], [x + 0.4, 1.96, z + to]);
                mesh.tube('greasyIron', [x - 0.46, 1.8, z], [x + 0.46, 1.8, z], 0.03, 5, true);
            });
            mesh.withoutHolding(() => drawChainRun(mesh, [x, 1.8, z], travel / count));
        });
    mesh.withoutHolding(() => {
        for (const y of [0.3, 1.1, 1.9])
            mesh.box('sootyIron', [x - 0.78, y, z - 0.63], [x + 0.78, y + 0.09, z + 0.63], ['top', 'bottom']);
        // The mouth it is fed at, and the lip of the hole the buckets climb out of.
        mesh.box('rustDeep', [x - 0.42, 0.55, z + 0.6], [x + 0.42, 1.02, z + 0.625], ['n']);
        mesh.orientedBox('rustDeep', [x, 0.5, z + 0.72], [0.9, 0.04, 0.34], [-0.6, 0, 0]);
        mesh.box('sootyIron', [x - 0.6, 2.3, z - 0.42], [x + 0.6, 2.44, z + 0.4], ['bottom']);
    });
    context.addEmitter('conveyor', [x, 2.2, z]);
    context.addBoxCollider({ x0: x - 0.78, z0: z - 0.63, x1: x + 0.78, z1: z + 0.63 });
};

/** What a cage is hung and held by, its floor at `[x, foot, z]`: a sling to a ring over its roof, shoes on its rails, and rails to hold on by. */
const finishCage = (mesh: MeshBatcher, [x, foot, z]: Vec3): void => {
    const [roof, ring] = [foot + 2.45, foot + 3.5];
    for (const cornerX of [-0.8, 0.8])
        for (const cornerZ of [-0.8, 0.8])
            mesh.tube('rustDeep', [x + cornerX, roof, z + cornerZ], [x, ring, z], 0.03, 5);
    mesh.torus('sootyIron', [x, ring + 0.12, z], 0.13, 0.04, { axis: 'x' });
    for (const side of [-1, 1]) {
        for (const y of [foot + 0.12, roof - 0.3])
            for (const across of [-0.09, 0.09])
                mesh.box(
                    'rustDeep',
                    [x + side * 0.92 - 0.1, y, z + across - 0.025],
                    [x + side * 0.92 + 0.1, y + 0.22, z + across + 0.025],
                );
        for (const y of [foot + 0.55, foot + 1.1])
            mesh.box('rustDeep', [x - 0.84, y, z + side * 0.84 - 0.02], [x + 0.84, y + 0.05, z + side * 0.84 + 0.02]);
        mesh.tube(
            'rustDeep',
            [x - 0.82, foot + 1.1, z + side * 0.85],
            [x + 0.82, foot + 2.3, z + side * 0.85],
            0.02,
            4,
        );
    }
};

/** Two cages going up and down rails in opposite corners, a lamp alight in each and nobody in it. */
const addCages = (context: ChunkContext): void => {
    const { mesh, size, random } = context;
    for (const [index, [x, z]] of (
        [
            [2.9, 2.9],
            [size - 2.9, size - 2.9],
        ] as const
    ).entries()) {
        if (!context.clearOfStairs(rectAround([x, z], 1.2))) continue;

        const [middle, travel] = [15, 9.4];
        for (const side of [-0.95, 0.95])
            mesh.box('sootyIron', [x + side - 0.05, 4, z - 0.05], [x + side + 0.05, shaftHeight, z + 0.05]);
        mesh.driven(
            { kind: 'slide', travel: [0, travel, 0], rate: 0.028, phase: index / 2 + random.range(0, 0.1) },
            () => {
                mesh.box('sootyIron', [x - 0.85, middle, z - 0.85], [x + 0.85, middle + 0.12, z + 0.85]);
                mesh.box('sootyIron', [x - 0.85, middle + 2.3, z - 0.85], [x + 0.85, middle + 2.45, z + 0.85]);
                for (let bar = 0; bar <= 7; bar++)
                    for (const side of [-0.82, 0.82]) {
                        const at = -0.82 + (bar * 1.64) / 7;
                        mesh.box(
                            'rustDeep',
                            [x + at - 0.02, middle, z + side - 0.02],
                            [x + at + 0.02, middle + 2.3, z + side + 0.02],
                        );
                        mesh.box(
                            'rustDeep',
                            [x + side - 0.02, middle, z + at - 0.02],
                            [x + side + 0.02, middle + 2.3, z + at + 0.02],
                        );
                    }
                mesh.box('sodiumLamp', [x - 0.1, middle + 2.1, z - 0.1], [x + 0.1, middle + 2.28, z + 0.1]);
                mesh.withoutHolding(() => finishCage(mesh, [x, middle, z]));
            },
        );
    }
};

/**
 * A shaft of machinery 28 m high. One column drives all of it, turning up the middle through gears as wide as rooms;
 * decks of engines, beams and fans climb every wall, cages and buckets go up and down between them, and cranes cross
 * overhead. Its lamps stand on the floor and look up.
 */
const machineShaft: Archetype = {
    zone: 'works',
    label: 'Machine shaft',
    weight: 1.9,
    windingStairs: false,
    build: (context) => {
        const { random, size, placement } = context;
        context.standAlone();
        context.raiseCeiling(shaftHeight);
        const ways = layRingWay(context, 1.6);
        const middle: Vec2 = [size / 2, size / 2];
        const core = rectAround(middle, 2.4);
        const anchors: Vec3[] = [];
        if (context.clearOfStairs(rectAround(middle, 4))) {
            placement.reserve(core);
            anchors.push(...addDriveColumn(context));
        }
        const spots: Vec2[] = [
            [2.1, 2.1],
            [size - 2.1, size - 2.1],
            [size - 2.1, 2.1],
        ];
        for (const [index, at] of spots.entries())
            if (placement.isFree(rectAround(at, 0.3), { ignoreDoorways: true })) {
                placement.reserve(rectAround(at, 0.35));
                const above: Vec3 = [size / 2 + (at[0] - size / 2) * 0.25, 15, size / 2 + (at[1] - size / 2) * 0.25];
                addFloorLamp(context, at, above, { tone: index ? 'sodium' : 'cold', candela: 850 });
            }
        standMachines(context, 2, [1.7, 1.4], ({ position }) => addBucketChain(context, position));
        standMachines(context, 3, [1.6, 1.6], ({ position }) =>
            addRam(context, position, {
                radius: random.range(0.3, 0.42),
                reach: random.range(2, 4.2),
                tempo: { rate: 0.24, phase: random.next() },
            }),
        );
        anchors.push(...stackWalls(context));
        addCages(context);
        for (const [height, turns] of [
            [12.6, 0],
            [22.8, 1],
        ] as const)
            if (context.clearOfStairs(rectAround(middle, size / 2)))
                addGantryCrane(
                    context,
                    { position: [middle[0] - (turns ? 5.4 : 0), middle[1] + (turns ? 0 : 5.4)], turns },
                    {
                        span: size - 4,
                        height,
                        travel: 1.6,
                        tempo: { rate: random.range(0.025, 0.04), phase: random.next() },
                    },
                );
        if (random.chance(0.6)) addSootyRoofLight(context, rectAround([size / 2 + 3.6, size / 2 - 3.6], 1.5));
        for (const [x, y, z] of random.shuffle(anchors).slice(0, 2)) addBeacon(context, [x, y, z]);
        layGrates(context, ways);
        layWreck(context, 0.4);
        addCableWeb(context, anchors, 44, { lowest: 4 });
    },
};

export const worksDepthArchetypes = { machineWarren, assemblyLines, machineShaft } satisfies Record<string, Archetype>;
