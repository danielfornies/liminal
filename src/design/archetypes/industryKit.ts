import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addCableRoots, addCableTrunks, addCableWeb } from '../../construction/elements/cables';
import { addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addPuddle } from '../../construction/elements/puddles';
import { addFloorGrate, addFloorLamp, addSootyWindow } from '../../construction/elements/worksLights';
import { wreckPatches } from '../../construction/props/brokenMachine';
import { addGrowth } from '../../construction/props/growthProps';
import { drawJunk, wreckPaintOf } from '../../construction/props/junkProps';
import { addRam, drawGreatFan, drawLineShafts } from '../../construction/props/machineProps';
import { addMachineWreck } from '../../construction/props/robotProps';
import { addCableDrum } from '../../construction/props/sculptureProps';
import { addWaste, yardWastes } from '../../construction/props/wasteProps';
import { addSwitchgear, addVessel } from '../../construction/props/worksProps';
import { edgeOpeningTop } from '../../construction/walls';
import { typedKeys } from '../../shared/objects';
import { expandRect, rectAround, rectOf, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { type AxisFrame, anyWay, axisFrame, footprintOf, forwardOf, preferredAxis, turnsToward } from './recipes';

/** Half the width of the ways kept open between machines, in metres. */
const aisleHalf = 0.85;

/** The strip `half` wide from `a` to `b`, which differ along one axis only. */
const strip = (a: Vec2, b: Vec2, half: number): Rect =>
    expandRect(rectOf(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])), half);

/**
 * Straight ways from every opening to `hub`, turning one square corner at most, kept clear of machines. An open side
 * is entered level with the hub, so the ways of a room open all round make a cross. Each is `half` metres
 * either side of its middle. Returns what they cover.
 */
export const layAisles = (context: ChunkContext, hub: Vec2, half = aisleHalf): Rect[] => {
    const { size } = context;
    const aisles = sides.flatMap((side): Rect[] => {
        const { shape } = context.info.edges[side];
        const span = openSpanOf(shape);
        if (!span) return [];

        const runsAlongZ = side === 'n' || side === 's';
        const along = shape.kind === 'open' ? hub[runsAlongZ ? 0 : 1] : (span[0] + span[1]) / 2;
        const entry: Vec2 =
            context.stairFeet[side] ??
            ({ n: [along, 0], s: [along, size], w: [0, along], e: [size, along] } satisfies Record<Side, Vec2>)[side];
        const corner: Vec2 = runsAlongZ ? [entry[0], hub[1]] : [hub[0], entry[1]];
        return [strip(entry, corner, half), strip(corner, hub, half)];
    });
    for (const aisle of aisles) context.placement.reserve(aisle);
    return aisles;
};

/** A way right round the chunk along its borders, `width` wide, so whatever fills its middle shuts nothing off. */
export const layRingWay = (context: ChunkContext, width: number): Rect[] => {
    const { size } = context;
    const ring = [
        rectOf(0, 0, size, width),
        rectOf(0, size - width, size, size),
        rectOf(0, 0, width, size),
        rectOf(size - width, 0, size, size),
    ];
    for (const way of ring) context.placement.reserve(way);
    return ring;
};

/** Iron gratings along the middle of the ways across a works' floor, a few of them over fire. */
export const layGrates = (context: ChunkContext, aisles: readonly Rect[]): void => {
    const { random } = context;
    let fires = 2;
    for (const { x0, x1, z0, z1 } of aisles) {
        const alongX = x1 - x0 > z1 - z0;
        const long = Math.max(x1 - x0, z1 - z0);
        if (long < 3.4 || !random.chance(0.7)) continue;

        const length = Math.min(long - 1.4, random.range(2.4, 5));
        const slide = random.range(-0.5, 0.5) * (long - length - 0.8);
        const [x, z] = [(x0 + x1) / 2 + (alongX ? slide : 0), (z0 + z1) / 2 + (alongX ? 0 : slide)];
        const covers = rectAround([x, z], (alongX ? length : 0.8) / 2, (alongX ? 0.8 : length) / 2);
        const isInside =
            covers.x0 > 0.3 && covers.z0 > 0.3 && covers.x1 < context.size - 0.3 && covers.z1 < context.size - 0.3;
        if (!isInside || !context.isClear(covers) || !context.clearOfStairs(covers)) continue;

        const lit = fires > 0 && random.chance(0.55);
        if (lit) fires--;
        context.withFrame({ position: [x, z], turns: alongX ? 0 : 1, decay: 'whole' }, () =>
            addFloorGrate(context, length, lit),
        );
    }
};

/**
 * Room for a machine `size` across and deep, turned either way, somewhere between the ways, or nothing where none is
 * left. The ground under it is levelled. Stand the biggest first.
 */
export const standMachine = (context: ChunkContext, size: Vec2, clearance = 0.25): PropPlacement | null => {
    const { random, placement } = context;
    const [low, high] = [0.6, context.size - 0.6];
    const spots: PropPlacement[] = [];
    for (let x = low; x <= high; x += 0.6)
        for (let z = low; z <= high; z += 0.6)
            for (const turns of random.chance(0.5) ? ([0, 1] as const) : ([2, 3] as const))
                spots.push({ position: [x, z], turns });
    for (const spot of random.shuffle(spots)) {
        const footprint = expandRect(footprintOf(spot, size), clearance);
        if (!placement.isFree(footprint, { borderMargin: 0.3 }) || !context.clearOfStairs(footprint)) continue;

        context.flatten(footprint);
        placement.reserve(footprint);
        return spot;
    }
    return null;
};

/** `most` machines `size` across and deep stood wherever there is room, each made by `build`; their cables' anchors. */
export const standMachines = (
    context: ChunkContext,
    most: number,
    size: Vec2,
    build: (placement: PropPlacement, index: number) => readonly Vec3[] | Vec3 | void,
    clearance?: number,
): Vec3[] => {
    const anchors: Vec3[] = [];
    for (let index = 0; index < most; index++) {
        const placement = standMachine(context, size, clearance);
        if (!placement) break;

        const made = build(placement, index);
        if (made) anchors.push(...((typeof made[0] === 'number' ? [made] : made) as Vec3[]));
    }
    return anchors;
};

/** A lamp under a dented steel hood on a cable, `height` up: sodium, or dead, throwing one hard pool down on the floor and leaving the rest dark. */
export const addHighBay = (context: ChunkContext, [x, z]: Vec2, height: number): void => {
    const { mesh, random, ceilingHeight } = context;
    const lit = !random.chance(0.22 + context.blackoutAt([x, z]) * 0.7);
    mesh.tube('cable', [x, height + 0.4, z], [x, ceilingHeight, z], 0.02, 4);
    mesh.lathe(
        'sootyIron',
        [x, height, z],
        [
            [0.44, 0],
            [0.4, 0.09],
            [0.16, 0.34],
            [0.1, 0.5],
        ],
        12,
    );
    mesh.disc(lit ? 'sodiumLamp' : 'greasyIron', [x, z], [0, 0.4], height + 0.03, 'down');
    if (!lit) return;

    const behavior = { kind: random.chance(0.15) ? 'flicker' : 'steady' } as const;
    addLightCone(context, [x, height, z], 2.5, {
        material: 'worksHazeWarm',
        behavior,
        topRadius: 0.36,
        candela: 230,
    });
    context.addLight([x, height - 0.7, z], { color: 0xf0cfa0, candela: 7, behavior });
};

/** Girders right across the hall under its roof, lattice between their chords, four metres apart. */
const addRoofTrusses = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size, ceilingHeight } = context;
    const [low, high] = [ceilingHeight - 1.5, ceilingHeight - 0.12];
    const at = (along: number, across: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x, y, z];
    };
    for (const along of [2, 6, 10, 14]) {
        if (context.ceilingHoles.length) return;

        for (const y of [low, high]) {
            const rect = frame.rect([along - 0.09, along + 0.09], [0.1, size - 0.1]);
            mesh.box('sootyIron', [rect.x0, y - 0.09, rect.z0], [rect.x1, y + 0.09, rect.z1]);
        }
        for (let across = 0; across < size; across += 2) {
            mesh.tube('sootyIron', at(along, across + 0.1, low), at(along, across + 1, high), 0.045, 4);
            mesh.tube('sootyIron', at(along, across + 1, high), at(along, across + 1.9, low), 0.045, 4);
        }
    }
};

/**
 * Pipes and a great fan on the walls, from just over a head or over whatever opens there: the plant of a works on
 * whichever sides are solid, and no higher than the windows on those in `windowed`.
 */
const addWallPlant = (context: ChunkContext, windowed: ReadonlyMap<Side, number>): void => {
    const { mesh, random, size, ceilingHeight } = context;
    for (const side of sides) {
        const clear = Math.max(2.7, edgeOpeningTop(context, side) + 0.5);
        const roof = windowed.get(side) ?? ceilingHeight - 2.2;
        if (clear > ceilingHeight - 3 || context.info.edges[side].shape.kind === 'open') continue;

        let y = clear;
        for (let pipe = random.integer(4, 7); pipe > 0 && y < roof - 0.7; pipe--) {
            const radius = random.pick([0.09, 0.14, 0.22, 0.3]);
            const [from, to] = [0.3, size - 0.3].map((along) => wallFacePoint(side, along, y + radius, radius + 0.12));
            const metal = random.pick(['rustDeep', 'rustBright', 'sootyIron', 'machineGreen'] as const);
            mesh.tube(metal, from, to, radius, 9);
            for (let along = 1.5; along < size; along += 3.2)
                mesh.tube(
                    'greasyIron',
                    wallFacePoint(side, along - 0.06, y + radius, radius + 0.12),
                    wallFacePoint(side, along + 0.06, y + radius, radius + 0.12),
                    radius + 0.06,
                    9,
                    true,
                );
            y += radius * 2 + random.range(0.12, 0.5);
        }
        if (windowed.has(side) || !random.chance(0.55) || ceilingHeight - y < 4) continue;

        const radius = Math.min(1.7, (ceilingHeight - y - 1) / 2);
        const [x, , z] = wallFacePoint(side, random.range(4, size - 4), 0, 0.05);
        const [nx, , nz] = wallFaceNormal(side);
        mesh.withFrame({ position: [x, z], turns: turnsToward([nx, nz]) }, () =>
            drawGreatFan(mesh, [0, y + radius + 0.4], radius, { rate: random.range(0.15, 0.5), phase: random.next() }),
        );
        context.addEmitter('greatFan', [x, y + radius + 0.4, z]);
    }
};

/**
 * The lesser plant that fills whatever floor the great machines leave: rams at work, vessels in their pipes,
 * cabinets that hum and drums of cable, `most` of them.
 */
const standPlant = (context: ChunkContext, most: number): void => {
    const { random } = context;
    standMachines(context, most, [1.9, 1.7], (placement) => {
        const { position } = placement;
        const kind = random.weighted({ ram: 3, vessel: 2.5, cabinets: 2, cable: 1.2 });
        switch (kind) {
            case 'ram': {
                const tempo = { rate: random.range(0.15, 0.4), phase: random.next() };
                addRam(context, position, { radius: random.range(0.26, 0.42), reach: random.range(1.6, 3.4), tempo });
                return;
            }
            case 'vessel':
                addVessel(context, placement);
                return;
            case 'cabinets':
                addSwitchgear(context, { ...placement, position: behindMiddle(placement, 0.4) }, 2, false);
                return;
            case 'cable':
                addCableDrum(context, anyWay(random, position), random.range(0.5, 0.75));
        }
    });
};

/** The origin of a prop drawn from its back, `depth` behind the middle of the floor it was given. */
export const behindMiddle = ({ position: [x, z], turns }: PropPlacement, depth: number): Vec2 => {
    const [ahead, across] = forwardOf(turns);
    return [x - ahead * depth, z - across * depth];
};

/** Oil that has run out over a yard's ground, in the low places it found. */
const spillOver = (context: ChunkContext): void => {
    const { random, size } = context;
    for (let pool = 0; pool < 4; pool++) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const radii: Vec2 = [random.range(0.7, 2.2), random.range(0.4, 1.1)];
        const isWhole = !context.floorHoles.some((hole) => subtractRects(rectAround(at, 2.8), [hole]).length !== 1);
        if (isWhole) addPuddle(context, at, radii, { material: 'oilSlick', height: 0.006 + pool * 0.001 });
    }
};

/**
 * Now and then, by `chance`, one of the machines that mend themselves, lying where it broke down for good, or so it looks
 * (`design/huntingBeasts.ts`), or what others have left of one.
 */
export const layWreck = (context: ChunkContext, chance: number): void => {
    const { random } = context;
    if (!random.chance(chance)) return;

    const lies = random.weighted({ fallen: 3, slumped: 1, toppled: 1 });
    standMachines(context, 1, [1.7, 2.7], (placement) =>
        addMachineWreck(context, placement, random.pick(typedKeys(wreckPatches)), lies),
    );
};

/** Windows black with soot high in one of a hall's walls, where one is solid that high up, and how low they reach. */
const letSootyDayIn = (context: ChunkContext): ReadonlyMap<Side, number> => {
    const { random, ceilingHeight } = context;
    const windowed = new Map<Side, number>();
    for (const side of random.shuffle([...sides])) {
        const low = Math.max(4.8, edgeOpeningTop(context, side) + 1.4);
        const alongWall = againstSide(context, side, 1.2);
        if (context.info.edges[side].shape.kind === 'open' || low > ceilingHeight - 4) continue;
        if (!context.clearOfStairs(alongWall)) continue;

        const high = Math.min(low + random.range(3.6, 5), ceilingHeight - 1.8);
        for (const along of [4.4, 11.6]) addSootyWindow(context, side, along, 2.8, [low, high]);
        windowed.set(side, low - 0.3);
        break;
    }
    return windowed;
};

/** The strip of floor `deep` along the wall at `side`. */
export const againstSide = ({ size }: ChunkContext, side: Side, deep: number): Rect =>
    ({
        n: rectOf(0, 0, size, deep),
        s: rectOf(0, size - deep, size, size),
        w: rectOf(0, 0, deep, size),
        e: rectOf(size - deep, 0, size, size),
    })[side];

/** Up to `most` caged lamps on whatever floor is left, each aimed up at the highest part of the machine nearest to it. */
const lightFromBelow = (context: ChunkContext, anchors: readonly Vec3[], most: number): void => {
    const { random } = context;
    standMachines(context, most, [0.6, 0.6], ({ position: [x, z] }) => {
        const away = ([ax, , az]: Vec3) => Math.hypot(ax - x, az - z);
        const near = anchors.filter((anchor) => away(anchor) > 0.8).sort((a, b) => away(a) - away(b))[0];
        const target: Vec3 = near ?? [context.size / 2, 7, context.size / 2];
        addFloorLamp(context, [x, z], target, { tone: random.chance(0.7) ? 'sodium' : 'cold' });
    });
};

/** Line shafts turning under the roof of a hall, `runs` pairs of them across it, clear of any stair. */
export const hangLineShafts = (context: ChunkContext, runs: number, lowest: number): void => {
    const { random, size, mesh } = context;
    if (!context.clearOfStairs(rectOf(0, 0, size, size))) return;

    const turns = preferredAxis(context) === 'x' ? 0 : 1;
    for (let run = 0; run < runs; run++) {
        const across = -5 + (10 * (run + 0.5)) / runs + random.range(-0.8, 0.8);
        const low = lowest + random.range(0, 0.8);
        mesh.withFrame({ position: [size / 2, size / 2], turns }, () =>
            mesh.withFrame({ position: [0, across], turns: 0 }, () =>
                drawLineShafts(mesh, random, [-size / 2 + 0.2, size / 2 - 0.2], [low, low + random.range(1.5, 2.2)], {
                    rate: random.range(0.5, 0.9),
                    phase: 0,
                }),
            ),
        );
    }
};

/**
 * How a works' hall is lit and hung: where its high lamps are and how high, how many cables go from everything to
 * everything, how many lamps are aimed up from the floor, and the odds of windows.
 */
type HallFinish = {
    lamps: readonly Vec2[];
    lampHeight?: number;
    cables: number;
    litter?: number;
    fromBelow?: number;
    windows?: number;
};

/**
 * What every hall of the works has once its machines stand: girders, line shafts and wall plant, a few hard pools of
 * light from above and as many from below, oil on the floor and cables.
 */
export const finishHall = (
    context: ChunkContext,
    anchors: readonly Vec3[],
    { lamps, lampHeight = 7.4, cables, litter = 4, fromBelow = 2, windows = 0.45 }: HallFinish,
): void => {
    const { random, size, ceilingHeight } = context;
    addRoofTrusses(context, axisFrame(preferredAxis(context)));
    lightFromBelow(context, anchors, fromBelow);
    const windowed = random.chance(windows) ? letSootyDayIn(context) : new Map<Side, number>();
    addWallPlant(context, windowed);
    for (const lamp of lamps) addHighBay(context, lamp, lampHeight + random.range(-0.4, 0.4));
    if (ceilingHeight >= 12) hangLineShafts(context, 1, 8.8);
    layWreck(context, 0.5);
    addCableTrunks(context, anchors, 5);
    addCableRoots(context, anchors, 5);
    addCableWeb(context, anchors, cables);
    for (let spill = random.integer(2, 5); spill > 0; spill--) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const radii: Vec2 = [random.range(0.4, 1.3), random.range(0.3, 0.9)];
        const over = rectAround(at, radii[0] + 0.5, radii[1] + 0.5);
        if (!context.floorHoles.some((hole) => subtractRects(over, [hole]).length !== 1))
            addPuddle(context, at, radii, { material: 'oilSlick' });
    }
    standPlant(context, 8);
    standMachines(context, random.integer(0, litter), [0.7, 0.7], ({ position }) =>
        context.withFrame(anyWay(random, position), () => {
            drawJunk(context, { position: [0, 0], turns: 0 }, 'barrel');
            context.addCircleCollider([0, 0], 0.3);
        }),
    );
};

/**
 * What lies about every yard once its plant stands: dumps of the one kind of waste it is given over to and whatever has
 * run out of them, now and then a growth of plant come up through the ground, and cables from everything to everything, overhead and over the ground.
 */
export const finishYard = (
    context: ChunkContext,
    anchors: readonly Vec3[],
    { cables, heaps = 2, growths = 0.3 }: { cables: number; heaps?: number; growths?: number },
): void => {
    const { random } = context;
    const waste = random.pick(yardWastes);
    const paint = wreckPaintOf(context);
    standMachines(context, heaps + 1, [2.6, 2.6], (placement) => addWaste(context, placement, waste, paint));
    if (random.chance(growths))
        standMachines(context, 1, [1.7, 1.7], (placement) => addGrowth(context, placement, random.range(2.6, 3.8)));
    layWreck(context, 0.75);
    spillOver(context);
    addCableRoots(context, anchors, 7);
    addCableTrunks(context, anchors, 3);
    addCableWeb(context, anchors, cables, { lowest: 3.6 });
};

/** Lamps over the four quarters of a hall and its middle, some left out, a little off a grid. */
export const lampSpots = (context: ChunkContext, count: number): Vec2[] => {
    const { random } = context;
    const grid: Vec2[] = [
        [4, 4],
        [12, 4],
        [4, 12],
        [12, 12],
        [8, 8],
    ];
    return random
        .shuffle(grid)
        .slice(0, count)
        .map(([x, z]): Vec2 => [x + random.range(-0.8, 0.8), z + random.range(-0.8, 0.8)]);
};

/** A red beacon turning over a machine nobody should be near. */
export const addBeacon = (context: ChunkContext, position: Vec3): void => {
    const { mesh, random } = context;
    addGlow(
        context,
        'warningAmber',
        {
            behavior: { kind: 'blink', periodSeconds: 1.3, duty: 0.45, phase: random.next() },
            lightPosition: [position[0], position[1] + 0.25, position[2]],
            candela: 14,
        },
        (slot) =>
            mesh.cylinder(slot, [position[0], position[2]], 0.09, [position[1], position[1] + 0.2], { segments: 8 }),
    );
};
