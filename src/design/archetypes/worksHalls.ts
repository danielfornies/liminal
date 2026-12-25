import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { addFire, addSmoke } from '../../construction/elements/plumes';
import { signedArea } from '../../construction/MeshBatcher';
import {
    addBilletLine,
    addEngine,
    addGantryCrane,
    addHangingRam,
    addPress,
    addRam,
    drawGear,
    drivenGear,
    engineFootprint,
    type Gear,
    gearRadius,
} from '../../construction/props/machineProps';
import { addDeadRobot, addRobot, type RobotTool, robotReach } from '../../construction/props/robotProps';
import { addLadle, addTallRacking } from '../../construction/props/worksProps';
import type { SeededRandom } from '../../shared/random';
import { expandRect } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import {
    addBeacon,
    behindMiddle,
    finishHall,
    lampSpots,
    layAisles,
    layRingWay,
    paintAisles,
    standMachine,
    standMachines,
} from './industryKit';
import { cornersOf, guardRim } from './megastructureParts';
import { addBridge, chasmRoom } from './megastructureSpaces';
import { type AxisFrame, anyWay, axisFrame, footprintOf, nudged, preferredAxis } from './recipes';

/** Somewhere near the middle of the hall for its ways to meet. */
const nearMiddle = ({ random, size }: ChunkContext, stray = 1.2): Vec2 => [
    size / 2 + random.range(-stray, stray),
    size / 2 + random.range(-stray, stray),
];

/** Presses as tall as houses either side of the ways, each on a beat of its own, stamping glowing steel. */
const pressHall: Archetype = {
    zone: 'works',
    label: 'Press hall',
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        const aisles = layAisles(context, nearMiddle(context));
        const rate = random.range(0.16, 0.24);
        const anchors = standMachines(context, 4, [3.9, 2.8], (placement, index) =>
            addPress(context, placement, {
                size: [3.6, 2.5],
                height: random.range(6.2, 7.8),
                tempo: { rate, phase: index / 4 + random.range(0, 0.08) },
            }),
        );
        standMachines(context, 1, [6.2, 1.7], (placement) =>
            addBilletLine(context, placement, { length: 6, count: 3, rate: 0.09 }),
        );
        standMachines(context, 1, [1.6, 1.6], ({ position }) =>
            addRam(context, position, { radius: 0.42, reach: 2.6, tempo: { rate: 0.3, phase: random.next() } }),
        );
        paintAisles(context, aisles);
        finishHall(context, anchors, { lamps: lampSpots(context, 4), cables: 57 });
    },
};

/** Engines the size of a house with their insides showing, cranks going round and pistons going up and down for no one. */
const engineHall: Archetype = {
    zone: 'works',
    label: 'Engine hall',
    weight: 1.5,
    build: (context) => {
        const { random } = context;
        const aisles = layAisles(context, nearMiddle(context, 2));
        const radius = random.range(0.7, 0.85);
        const [length, deep] = engineFootprint(3, radius);
        const anchors = standMachines(context, 4, [length + 0.2, deep + 0.2], (placement, index) =>
            addEngine(context, placement, {
                cylinders: 3,
                radius,
                tempo: { rate: random.range(0.28, 0.5), phase: index * 0.3 },
            }),
        );
        paintAisles(context, aisles);
        finishHall(context, anchors, { lamps: lampSpots(context, 4), cables: 57 });
        if (random.chance(0.6)) hangCrane(context);
    },
};

/** A crane crawling to and fro under the roof, over whatever stands below. */
const hangCrane = (context: ChunkContext): void => {
    const { random, size, ceilingHeight } = context;
    const travel = random.range(2, 4);
    addGantryCrane(
        context,
        { position: [size / 2, size / 2], turns: preferredAxis(context) === 'x' ? 1 : 0 },
        {
            span: size - 0.8,
            height: ceilingHeight - 3,
            travel,
            tempo: { rate: random.range(0.02, 0.035), phase: random.next() },
        },
    );
};

/** A forest of rams: cylinders thick as trunks rising out of the floor and coming down from the roof, in one long wave. */
const pistonForest: Archetype = {
    zone: 'works',
    label: 'Piston forest',
    weight: 1.4,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        const aisles = layAisles(context, nearMiddle(context));
        const rate = random.range(0.16, 0.28);
        const [towards, spread] = [random.range(0, Math.PI * 2), random.range(0.05, 0.09)];
        const beat = ([x, z]: Vec2) => (((x * Math.cos(towards) + z * Math.sin(towards)) * spread) % 1) + 1;
        const spacing = 2.3;
        const anchors: Vec3[] = [];
        for (let x = 1.4; x < size - 1; x += spacing)
            for (let z = 1.4; z < size - 1; z += spacing) {
                const at: Vec2 = [x + random.range(-0.15, 0.15), z + random.range(-0.15, 0.15)];
                const tempo = { rate, phase: beat(at) % 1 };
                const foot = footprintOf({ position: at, turns: 0 }, [1.7, 1.7]);
                if (context.placement.claim(foot, { borderMargin: 0.2 })) {
                    const reach = random.range(1.4, 4);
                    addRam(context, at, { radius: random.range(0.34, 0.5), reach, tempo });
                } else if (random.chance(0.55) && context.clearOfStairs(foot)) {
                    // Over a way, the ram comes down from the roof, and stops well above anyone's head.
                    const lowest = random.range(3.2, 4.2);
                    addHangingRam(context, at, {
                        radius: random.range(0.3, 0.46),
                        top: ceilingHeight,
                        heights: [lowest, lowest + random.range(2, 3.2)],
                        tempo,
                    });
                    anchors.push([at[0], ceilingHeight - 1.8, at[1]]);
                }
            }
        paintAisles(context, aisles);
        finishHall(context, anchors, { lamps: lampSpots(context, 4), lampHeight: 8.4, cables: 44, litter: 2 });
    },
};

/** The pitch every gear of the works is cut to, in metres: any two of them mesh. */
const gearPitch = 0.3;

/** A train of gears filling the space between `[-half, half]` and `[low, high]`, all driven by the first. */
const gearTrain = (random: SeededRandom, half: number, [low, high]: Vec2, most: number): Gear[] => {
    const first = random.integer(34, 42);
    const start = gearRadius(first, gearPitch);
    const train: Gear[] = [
        {
            center: [random.range(-half + start, half - start), low + start + 0.1],
            teeth: first,
            rate: random.range(0.05, 0.08) * random.pick([-1, 1]),
            set: 0,
        },
    ];
    for (let attempt = 0; attempt < 90 && train.length < most; attempt++) {
        const driver = random.pick(train);
        const next = drivenGear(driver, random.integer(9, 40), random.range(0, Math.PI * 2), gearPitch);
        const radius = gearRadius(next.teeth, gearPitch) + 0.1;
        const [x, y] = next.center;
        const inside = Math.abs(x) + radius < half && y - radius > low && y + radius < high;
        const apart = train.every(
            (gear) =>
                gear === driver ||
                Math.hypot(gear.center[0] - x, gear.center[1] - y) > gearRadius(gear.teeth, gearPitch) + radius + 0.1,
        );
        if (inside && apart) train.push(next);
    }
    return train;
};

/** A frame of girders as wide as a lorry with a train of gears turning in it, along x and facing +z. */
const addGearFrame = (context: ChunkContext, placement: PropPlacement, width: number, height: number): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = width / 2;
        for (const [index, gear] of gearTrain(random, half - 0.15, [0.35, height - 0.3], 9).entries())
            drawGear(
                mesh,
                gear,
                gearPitch,
                index % 2 ? [-0.2, 0.18] : [-0.24, 0.22],
                random.pick(['greasyIron', 'rustBright', 'sootyIron', 'wornSteel', 'rustDeep'] as const),
            );
        for (const x of [-half, half])
            mesh.box('machineGreen', [x - 0.16, 0, -0.5], [x + 0.16, height, 0.5], ['bottom']);
        mesh.box('machineGreen', [-half - 0.16, height, -0.5], [half + 0.16, height + 0.34, 0.5]);
        mesh.box('hazardYellow', [-half - 0.17, 0.02, -0.52], [half + 0.17, 0.26, 0.52]);
        // Braced corner to corner behind the gears, and bolted down.
        for (const side of [-1, 1])
            mesh.tube('sootyIron', [-half * side, 0.3, -0.42], [half * side, height, -0.42], 0.055, 5);
        for (const x of [-half, half])
            for (let y = 0.5; y < height; y += 0.5)
                for (const z of [-0.3, 0.3])
                    mesh.box('sootyIron', [x - 0.19, y, z - 0.04], [x + 0.19, y + 0.08, z + 0.04]);
        for (const z of [-0.44, 0.44])
            mesh.tube('sootyIron', [-half, height * 0.5, z], [half, height * 0.5, z], 0.05, 5);
        for (const x of [-half, 0, half]) anchors.push(mesh.toChunk([x, height + 0.4, 0]));
        context.addBoxCollider({ x0: -half - 0.2, z0: -0.56, x1: half + 0.2, z1: 0.56 });
    });
    return anchors;
};

/** Trains of gears standing in frames, tooth in tooth from the floor to the lamps, and one the size of a room turning overhead. */
const gearworks: Archetype = {
    zone: 'works',
    label: 'Gearworks',
    weight: 1.3,
    build: (context) => {
        const { random, mesh, size, ceilingHeight } = context;
        const aisles = layAisles(context, nearMiddle(context, 1.8));
        const anchors = standMachines(context, 5, [5.9, 1.5], (placement) =>
            addGearFrame(context, placement, 5.4, random.range(6, 7.8)),
        );
        standMachines(context, 3, [2.9, 1.5], (placement) => addGearFrame(context, placement, 4.2 - 1.6, 4.6));
        // Lying flat under the roof on a shaft: what turns all the rest.
        const crown = { teeth: 96, rate: 0.018, set: 0 };
        mesh.withFrame(
            { position: [size / 2, size / 2], turns: 0, pose: { pitch: Math.PI / 2 } },
            () => {
                const great: Gear = { ...crown, center: [0, 0] };
                drawGear(mesh, great, gearPitch, [-0.35, 0.35], 'sootyIron');
                drawGear(
                    mesh,
                    drivenGear(great, 14, random.range(0, 6), gearPitch),
                    gearPitch,
                    [-0.35, 0.35],
                    'rustBright',
                );
            },
            ceilingHeight - 2.6,
        );
        mesh.cylinder('wornSteel', [size / 2, size / 2], 0.3, [ceilingHeight - 2.4, ceilingHeight], { segments: 12 });
        paintAisles(context, aisles);
        finishHall(context, anchors, { lamps: lampSpots(context, 4), lampHeight: 8.2, cables: 40 });
    },
};

const robotTools: readonly RobotTool[] = ['torch', 'claw', 'saw', 'torch', 'claw', 'stump'];

/** A fence round a floor where robots work, along `rect` of the chunk, bent and torn where one has reached it: still nobody walks in. */
const fenceOff = (context: ChunkContext, rect: Rect): void => {
    const { mesh, random } = context;
    const corners = cornersOf(rect);
    corners.forEach(([x, z], index) => {
        const [nx, nz] = corners[(index + 1) % corners.length];
        const posts = Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / 1.6));
        for (let post = 0; post < posts; post++) {
            const [px, pz] = [x + ((nx - x) * post) / posts, z + ((nz - z) * post) / posts];
            const [lx, lz] = [px + random.range(-0.16, 0.16), pz + random.range(-0.16, 0.16)];
            mesh.tube('hazardYellow', [px, 0, pz], [lx, random.range(1, 1.2), lz], 0.045, 4);
            const [tx, tz] = [x + ((nx - x) * (post + 1)) / posts, z + ((nz - z) * (post + 1)) / posts];
            for (const y of [0.45, 0.8, 1.12]) {
                // A rail in three is gone or hangs by one end.
                const fate = random.next();
                if (fate > 0.8) continue;

                mesh.tube('hazardYellow', [px, y, pz], [tx, fate > 0.64 ? 0.05 : y, tz], 0.022, 4);
            }
        }
    });
    context.addBoxCollider(rect, { top: 1.6 });
};

/** A robot in a cage of its own, or a dead one slumped in it. */
const addRobotCell = (context: ChunkContext, placement: PropPlacement, half: number): void => {
    const { random } = context;
    fenceOff(context, footprintOf(placement, [half * 2, half * 2]));
    const turned = nudged(random, placement, Math.PI / 4);
    if (random.chance(0.2)) {
        addDeadRobot(context, { ...turned, position: placement.position }, 1.05);
        return;
    }
    addRobot(context, turned, {
        scale: (half - 0.1) / robotReach,
        tool: random.pick(robotTools),
        rate: random.range(0.35, 0.75),
        phase: random.range(0, 50),
    });
};

/** A robot hung upside down from the roof on a pillar, snatching at the air over everyone's heads. */
const hangRobot = (context: ChunkContext, [x, z]: Vec2): void => {
    const { random, mesh, ceilingHeight } = context;
    const [scale, top] = [1.45, ceilingHeight - 2.4];
    mesh.box('sootyIron', [x - 0.5, top, z - 0.5], [x + 0.5, ceilingHeight, z + 0.5], ['top']);
    context.withFrame(
        {
            position: [x, z],
            turns: 0,
            elevation: top,
            pose: { roll: Math.PI, yaw: random.range(0, 6) },
            decay: 'whole',
        },
        () =>
            addRobot(
                context,
                { position: [0, 0], turns: 0 },
                { scale, tool: random.pick(robotTools), rate: random.range(0.3, 0.6), phase: random.range(0, 50) },
            ),
    );
};

/**
 * A line of glowing billets with robots either side of it welding, clawing and sawing at nothing in particular, in a
 * yellow fence, others hung from the roof, and one or two that have stopped for good.
 */
const robotLine: Archetype = {
    zone: 'works',
    label: 'Robot line',
    weight: 1.7,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const island = frame.rect([2.4, size - 2.4], [2.7, size - 2.7]);
        const anchors: Vec3[] = [];
        if (placement.isFree(island) && context.clearOfStairs(island)) {
            layRingWay(context, 2.2);
            placement.reserve(island);
            fenceOff(context, island);
            const turns = frame.axis === 'x' ? 0 : 1;
            addBilletLine(context, { position: [size / 2, size / 2], turns }, { length: 10.8, count: 5, rate: 0.06 });
            for (const along of [size / 2 - 2.7, size / 2 + 2.7])
                for (const side of [-1, 1] as const) {
                    const position = frame.point(along + random.range(-0.4, 0.4), size / 2 + side * 2.55);
                    const facing = { position, turns: frame.facingAcross(side === 1 ? -1 : 1) };
                    addRobot(context, facing, {
                        scale: 0.92,
                        tool: random.pick(robotTools),
                        rate: random.range(0.35, 0.8),
                        phase: random.range(0, 50),
                    });
                    addBeacon(context, [...frame.point(along, size / 2 + side * 4.9)].toSpliced(1, 0, 1.2) as Vec3);
                }
        } else {
            paintAisles(context, layAisles(context, nearMiddle(context)));
            standMachines(context, 4, [5, 5], (spot) => addRobotCell(context, spot, 2.45));
        }
        const hung = random.shuffle<Vec2>([
            [2.6, 2.6],
            [size - 2.6, 2.6],
            [2.6, size - 2.6],
            [size - 2.6, size - 2.6],
        ]);
        for (const at of hung.slice(0, 2))
            if (context.clearOfStairs(footprintOf({ position: at, turns: 0 }, [4, 4]))) hangRobot(context, at);
        for (const [x, z] of hung) anchors.push([x, context.ceilingHeight - 2.6, z]);
        finishHall(context, anchors, { lamps: lampSpots(context, 3), lampHeight: 8.2, cables: 44, litter: 2 });
    },
};

/** Where the rows of racking stand across every warehouse, the same in each, so their alleys run on from hall to hall. */
const rackRows = [2, 6, 10, 14] as const;

/**
 * Racking to the roof in rows that line up with those of the next hall and the next: a warehouse without an end,
 * a lamp every so often down each alley, most of them dead.
 */
const endlessWarehouse: Archetype = {
    zone: 'works',
    label: 'Endless warehouse',
    weight: 1.8,
    build: (context) => {
        const { random, placement } = context;
        const frame = axisFrame('x');
        const anchors: Vec3[] = [];
        for (const across of rackRows)
            for (const along of [3.4, 8, 12.6]) {
                const spot: PropPlacement = { position: frame.point(along, across), turns: 0 };
                const footprint = footprintOf(spot, [2.85, 1.66]);
                if (random.chance(0.06) || !context.clearOfStairs(footprint)) continue;
                if (placement.claim(expandRect(footprint, 0.02), { borderMargin: 0.1 }))
                    anchors.push(...addTallRacking(context, spot, 1, 4));
            }
        const lamps = [4, 8, 12].flatMap((across) => [4, 12].map((along) => frame.point(along, across)));
        finishHall(context, anchors, {
            lamps: random.shuffle(lamps).slice(0, 4),
            lampHeight: 8.6,
            cables: 30,
            litter: 3,
        });
    },
};

/** A trench of molten steel across the hall, guarded but where bridges cross it. */
const addMoltenTrench = (context: ChunkContext, rect: Rect, gaps: Partial<Record<Side, Vec2[]>>): void => {
    const { mesh } = context;
    const outline = cornersOf(rect);
    context.floorHoles.push(rect);
    context.placement.reserve(expandRect(rect, 0.4));
    mesh.wall('worksBrick', outline, [-1.5, 0], signedArea(outline) > 0 ? 1 : -1, { closed: true });
    const middle: Vec3 = [(rect.x0 + rect.x1) / 2, 0.4, (rect.z0 + rect.z1) / 2];
    addGlow(
        context,
        'moltenSteel',
        { behavior: { kind: 'pulse', periodSeconds: 9, minimum: 0.7 }, lightPosition: middle, candela: 70 },
        (slot) => mesh.level(slot, rect, -1.1),
    );
    const crust = context.random;
    for (let plate = 0; plate < 26; plate++) {
        const at: Vec3 = [crust.range(rect.x0 + 0.3, rect.x1 - 0.3), -1.09, crust.range(rect.z0 + 0.3, rect.z1 - 0.3)];
        mesh.orientedBox(
            'greasyIron',
            at,
            [crust.range(0.2, 0.9), 0.05, crust.range(0.2, 0.7)],
            [0, crust.range(0, 3), 0],
        );
    }
    guardRim(context, rect, 0, gaps);
};

/**
 * `width` metres of void down the hall along `frame`, with a bridge over it; `open` cuts it, given its gaps. Where
 * the hall's stairs leave no room for one, only the ways between its openings are laid.
 */
const bridgedSlot = (
    context: ChunkContext,
    frame: AxisFrame,
    width: number,
    open: (rect: Rect, gaps: Partial<Record<Side, Vec2[]>>) => void,
): Rect | null => {
    const { random, size, placement } = context;
    const slot = chasmRoom(context, frame, size / 2 + random.range(-0.6, 0.6), width);
    if (!slot) {
        layAisles(context, nearMiddle(context));
        return null;
    }
    // A way round the ends of the void, and from it to either end of the bridge.
    layRingWay(context, 1.9);
    const [low, high] = frame.axis === 'x' ? [slot.z0, slot.z1] : [slot.x0, slot.x1];
    const at = size / 2 + random.range(-1.5, 1.5);
    const deck = frame.rect([at - 0.85, at + 0.85], [low - 0.6, high + 0.6]);
    const bridged = placement.isFree(deck, { ignoreDoorways: true });
    const gap: Vec2 = [at - 0.85, at + 0.85];
    open(slot, bridged ? { [frame.acrossSides[0]]: [gap], [frame.acrossSides[1]]: [gap] } : {});
    if (bridged) {
        addBridge(context, deck, [
            [frame.point(at - 0.8, low), frame.point(at - 0.8, high)],
            [frame.point(at + 0.8, low), frame.point(at + 0.8, high)],
        ]);
        placement.reserve(frame.rect(gap, [0, size]));
    }
    return slot;
};

/** Black brick, a trench of molten steel with a bridge over it, and ladles as big as rooms tipping more of it out. */
const smelter: Archetype = {
    zone: 'works',
    label: 'Smelter',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        context.finishIn({ wallLower: 'worksBrick', wallUpper: 'worksBrick' });
        context.raiseCeiling(16);
        const frame = axisFrame(preferredAxis(context));
        bridgedSlot(context, frame, 2.6, (rect, gaps) => addMoltenTrench(context, rect, gaps));
        const anchors = standMachines(context, 2, [3.6, 3.9], (placement) =>
            addLadle(
                context,
                { ...placement, position: behindMiddle(placement, 0.7) },
                {
                    top: context.ceilingHeight - 1.4,
                    tempo: { rate: random.range(0.05, 0.09), phase: random.next() },
                },
            ),
        );
        standMachines(context, 2, [1.6, 1.6], ({ position }) =>
            addRam(context, position, { radius: 0.4, reach: 3, tempo: { rate: 0.22, phase: random.next() } }),
        );
        finishHall(context, anchors, { lamps: lampSpots(context, 2), lampHeight: 9, cables: 44, litter: 2 });
    },
};

/** The broken edge of a fallen floor: slabs hanging off it into the hole on bent bars, all along both long sides. */
const hangSlabs = (context: ChunkContext, frame: AxisFrame, slot: Rect): void => {
    const { random, mesh } = context;
    const [low, high] = frame.axis === 'x' ? [slot.z0, slot.z1] : [slot.x0, slot.x1];
    const [from, to] = frame.axis === 'x' ? [slot.x0, slot.x1] : [slot.z0, slot.z1];
    for (const [edge, into] of [
        [low, 1],
        [high, -1],
    ] as const)
        for (let along = from + 0.7; along < to - 0.6; along += random.range(1.1, 2)) {
            const [long, droop] = [random.range(0.5, 1.3), random.range(0.7, 1.35)];
            const down = random.range(0.25, 1.1);
            const [x, z] = frame.point(along, edge + into * Math.cos(droop) * long * 0.55);
            const size: Vec3 =
                frame.axis === 'x' ? [random.range(0.8, 1.7), 0.24, long] : [long, 0.24, random.range(0.8, 1.7)];
            const tilt: Vec3 = frame.axis === 'x' ? [into * droop, 0, 0] : [0, 0, -into * droop];
            mesh.orientedBox('worksConcrete', [x, -down - Math.sin(droop) * long * 0.5, z], size, tilt);
            for (let bar = 0; bar < 3; bar++) {
                const at = along + (bar - 1) * 0.28;
                const [a, b] = [
                    frame.point(at, edge),
                    frame.point(at + random.range(-0.2, 0.2), edge + into * random.range(0.3, 0.9)),
                ];
                mesh.tube('rustBright', [a[0], -0.12, a[1]], [b[0], -random.range(0.5, 1.8), b[1]], 0.018, 4);
            }
        }
};

/** How far down the floor under a fallen one lies, in metres. */
const collapseDepth = 13;

/** What fell through: slabs, machines and their gears lying in the fire at the bottom of the hole. */
const fillCollapse = (context: ChunkContext, slot: Rect): void => {
    const { random, mesh } = context;
    const within = expandRect(slot, -0.8);
    const spot = (height: number): Vec3 => [
        random.range(within.x0, within.x1),
        height,
        random.range(within.z0, within.z1),
    ];
    for (let slab = 0; slab < 22; slab++)
        mesh.orientedBox(
            random.pick(['worksConcrete', 'worksConcrete', 'rustDeep', 'machineGreen'] as const),
            spot(-collapseDepth + random.range(0.2, 1.8)),
            [random.range(0.8, 2.4), random.range(0.2, 0.5), random.range(0.6, 1.6)],
            [random.range(-0.8, 0.8), random.range(0, 3), random.range(-0.8, 0.8)],
        );
    const [x, , z] = spot(0);
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { pitch: 1.2, yaw: random.range(0, 6) } },
        () => drawGear(mesh, { center: [0, 0], teeth: 30, rate: 0, set: 0 }, gearPitch, [-0.2, 0.2], 'rustBright'),
        1.6 - collapseDepth,
    );
    for (const candela of [70, 40]) {
        const at = spot(0.4 - collapseDepth);
        addFire(
            context,
            at,
            { mouth: 0.8, opens: 1.6, height: 4, lean: [0.3, 0.2] },
            { behavior: { kind: 'fire' }, candela },
        );
    }
    addSmoke(
        context,
        spot(2 - collapseDepth),
        { mouth: 0.8, opens: 2.2, height: collapseDepth + 5, lean: [0.6, 0.4] },
        'sootSmoke',
    );
};

/**
 * Half the floor has gone through into the storey below, and what was on it is burning down there: slabs hang off the
 * edges on their bars, cables hang into it, and a gangway someone threw across is the only way over.
 */
const collapsedFloor: Archetype = {
    zone: 'works',
    label: 'Collapsed floor',
    weight: 1.4,
    windingStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, mesh, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const slot = bridgedSlot(context, frame, random.range(4.6, 6), (rect, gaps) => {
            const outline = cornersOf(rect);
            context.floorHoles.push(rect);
            context.placement.reserve(expandRect(rect, 0.4));
            const facing = signedArea(outline) > 0 ? 1 : -1;
            mesh.wall('worksConcrete', outline, [-0.9, 0], facing, { closed: true });
            mesh.wall('worksBrick', outline, [-collapseDepth, -0.9], facing, { closed: true });
            mesh.level('worksFloor', rect, -collapseDepth);
            guardRim(context, rect, 0, gaps, { style: 'railing', material: 'rustBright', height: 1.05 });
        });
        const anchors: Vec3[] = [];
        if (slot) {
            hangSlabs(context, frame, slot);
            fillCollapse(context, slot);
            for (let cable = 0; cable < 9; cable++) {
                const [x, z] = [random.range(slot.x0 + 0.4, slot.x1 - 0.4), random.range(slot.z0 + 0.4, slot.z1 - 0.4)];
                mesh.tube(
                    'cable',
                    [x, ceilingHeight, z],
                    [x + random.range(-0.5, 0.5), random.range(-7, 3.5), z + random.range(-0.5, 0.5)],
                    random.range(0.02, 0.06),
                    5,
                );
            }
        }
        anchors.push(
            ...standMachines(context, 1, [3.5, 2.4], (placement) =>
                addPress(context, placement, {
                    size: [3.2, 2.1],
                    height: 6.2,
                    tempo: { rate: 0.18, phase: random.next() },
                }),
            ),
        );
        const dead = standMachine(context, [2.2, 3.4]);
        if (dead) anchors.push(addDeadRobot(context, anyWay(random, dead.position), 0.85));
        finishHall(context, anchors, { lamps: lampSpots(context, 3), lampHeight: 8, cables: 40, litter: 3 });
    },
};

export const worksHallArchetypes = {
    pressHall,
    engineHall,
    pistonForest,
    gearworks,
    robotLine,
    endlessWarehouse,
    smelter,
    collapsedFloor,
} satisfies Record<string, Archetype>;
