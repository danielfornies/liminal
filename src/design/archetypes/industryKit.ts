import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addCableWeb } from '../../construction/elements/cables';
import { addGlow } from '../../construction/elements/lighting';
import { addPuddle } from '../../construction/elements/puddles';
import { addScrapHeap, drawJunk, strewn, wreckPaintOf } from '../../construction/props/junkProps';
import { addRam, drawGreatFan } from '../../construction/props/machineProps';
import { addDrum } from '../../construction/props/outdoorProps';
import { addCableDrum } from '../../construction/props/sculptureProps';
import { addSwitchgear, addVessel } from '../../construction/props/worksProps';
import { addWarTotem } from '../../construction/props/yardProps';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectOf, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { type AxisFrame, anyWay, axisFrame, footprintOf, forwardOf, preferredAxis, turnsToward } from './recipes';

/** Half the width of the ways kept open between machines, in metres. */
const aisleHalf = 0.95;

/** The strip `half` wide from `a` to `b`, which differ along one axis only. */
const strip = (a: Vec2, b: Vec2, half: number): Rect =>
    expandRect(rectOf(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])), half);

/**
 * Straight ways from every opening to `hub`, turning one square corner at most, kept clear of machines. An open side
 * is entered level with the hub, so the ways of a room open all round make a cross. Returns what they cover.
 */
export const layAisles = (context: ChunkContext, hub: Vec2): Rect[] => {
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
        return [strip(entry, corner, aisleHalf), strip(corner, hub, aisleHalf)];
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

/** Yellow lines down both edges of the ways across a works' floor, scuffed away in stretches. */
export const paintAisles = (context: ChunkContext, aisles: readonly Rect[]): void => {
    const { random, mesh } = context;
    const kept = 0.12;
    for (const aisle of aisles) {
        const alongX = aisle.x1 - aisle.x0 > aisle.z1 - aisle.z0;
        const frame = axisFrame(alongX ? 'x' : 'z');
        const [from, to] = alongX ? [aisle.x0, aisle.x1] : [aisle.z0, aisle.z1];
        const [low, high] = alongX ? [aisle.z0, aisle.z1] : [aisle.x0, aisle.x1];
        for (const across of [low, high - kept])
            for (let at = Math.max(from, 0.3); at < to - 0.3; at += 1.1) {
                const dash = frame.rect([at, Math.min(at + 1.1, to)], [across, across + kept]);
                const crossesAnother = aisles.some(
                    (other) =>
                        other !== aisle &&
                        dash.x0 > other.x0 - 0.01 &&
                        dash.x1 < other.x1 + 0.01 &&
                        dash.z0 > other.z0 - 0.01 &&
                        dash.z1 < other.z1 + 0.01,
                );
                const onFloor = !context.floorHoles.some((hole) => subtractRects(dash, [hole]).length !== 1);
                if (random.chance(0.72) && !crossesAnother && onFloor) mesh.level('hazardYellow', dash, 0.005);
            }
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
): Vec3[] => {
    const anchors: Vec3[] = [];
    for (let index = 0; index < most; index++) {
        const placement = standMachine(context, size);
        if (!placement) break;

        const made = build(placement, index);
        if (made) anchors.push(...((typeof made[0] === 'number' ? [made] : made) as Vec3[]));
    }
    return anchors;
};

/** A lamp under a dented steel hood on a cable, `height` up: sodium, or dead, throwing its pool down on the floor. */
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

    const light = { color: 0xffb45a, behavior: { kind: random.chance(0.15) ? 'flicker' : 'steady' } } as const;
    context.addDownlight([x, height, z], 4.4, 0, { ...light, candela: 210 });
    context.addLight([x, height - 0.7, z], { ...light, candela: 30 });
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

/** Pipes and a great fan high on the walls, over every opening: the plant of a works on whichever sides are solid. */
const addWallPlant = (context: ChunkContext): void => {
    const { mesh, random, size, ceilingHeight } = context;
    for (const side of sides) {
        const clear = Math.max(4.6, edgeOpeningTop(context, side) + 0.8);
        if (clear > ceilingHeight - 3 || context.info.edges[side].shape.kind === 'open') continue;

        let y = clear;
        for (let pipe = random.integer(2, 4); pipe > 0 && y < ceilingHeight - 2.2; pipe--) {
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
        if (!random.chance(0.55) || ceilingHeight - y < 4) continue;

        const radius = Math.min(1.7, (ceilingHeight - y - 1) / 2);
        const [x, , z] = wallFacePoint(side, random.range(4, size - 4), 0, 0.05);
        const [nx, , nz] = wallFaceNormal(side);
        mesh.withFrame({ position: [x, z], turns: turnsToward([nx, nz]) }, () =>
            drawGreatFan(mesh, [0, y + radius + 0.4], radius, { rate: random.range(0.15, 0.5), phase: random.next() }),
        );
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

/** What lies trodden into a yard's ground: cinders, plates, pipe ends, spills of oil and something yellow. */
const strewYard = (context: ChunkContext): void => {
    const { random, mesh, size } = context;
    const somewhere = (): Vec2 => [random.range(0.8, size - 0.8), random.range(0.8, size - 0.8)];
    const onGround = (at: Vec2, reach: number) =>
        !context.floorHoles.some((hole) => subtractRects(rectAround(at, reach), [hole]).length !== 1);
    for (let spill = 0; spill < 7; spill++) {
        const at = somewhere();
        const radii: Vec2 = [random.range(0.6, 2), random.range(0.4, 1.3)];
        const material = random.pick(['oilSlick', 'puddle', 'puddle', 'toxicSludge'] as const);
        if (onGround(at, 2.6)) addPuddle(context, at, radii, { material, height: 0.006 + spill * 0.001 });
    }
    const paint = wreckPaintOf(context);
    for (let scrap = 0; scrap < 36; scrap++) {
        const at = somewhere();
        if (!onGround(at, 0.8)) continue;

        const [x, z] = at;
        const y = context.groundHeight(at);
        const metal = random.pick<MaterialKey>(['rustDeep', 'sootyIron', paint, paint, 'greasyIron', 'rustBright']);
        const lying: Vec3 = [random.range(-0.12, 0.12), random.range(0, Math.PI), random.range(-0.12, 0.12)];
        const kind = random.next();
        if (kind < 0.35)
            mesh.orientedBox(metal, [x, y + 0.02, z], [random.range(0.3, 1.1), 0.03, random.range(0.2, 0.8)], lying);
        else if (kind < 0.5) mesh.orientedBox(metal, [x, y + 0.04, z], [random.range(0.6, 2.2), 0.08, 0.08], lying);
        else if (kind < 0.72) {
            const pose = { yaw: lying[1], pitch: lying[0], roll: lying[2] };
            drawJunk(context, { position: at, turns: 0, pose }, random.weighted(strewn), y - 0.03);
        } else {
            const lump: Vec3 = [random.range(0.1, 0.4), 0.14, random.range(0.1, 0.35)];
            mesh.orientedBox('sootyIron', [x, y + 0.03, z], lump, lying);
        }
    }
};

/** How a works' hall is lit and hung: how many lamps, how high, and how many cables go from everything to everything. */
type HallFinish = { lamps: readonly Vec2[]; lampHeight?: number; cables: number; litter?: number };

/** What every hall of the works has once its machines stand: girders, wall plant, lamps, oil on the floor and cables. */
export const finishHall = (
    context: ChunkContext,
    anchors: readonly Vec3[],
    { lamps, lampHeight = 7.4, cables, litter = 4 }: HallFinish,
): void => {
    const { random, size } = context;
    addRoofTrusses(context, axisFrame(preferredAxis(context)));
    addWallPlant(context);
    for (const lamp of lamps) addHighBay(context, lamp, lampHeight + random.range(-0.4, 0.4));
    addCableWeb(context, anchors, cables);
    for (let spill = random.integer(2, 5); spill > 0; spill--) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const radii: Vec2 = [random.range(0.4, 1.3), random.range(0.3, 0.9)];
        const over = rectAround(at, radii[0] + 0.5, radii[1] + 0.5);
        if (!context.floorHoles.some((hole) => subtractRects(over, [hole]).length !== 1)) addPuddle(context, at, radii);
    }
    standPlant(context, 5);
    standMachines(context, random.integer(0, litter), [0.7, 0.7], (placement) =>
        addDrum(context, { ...anyWay(random, placement.position) }),
    );
};

/** What lies about every yard once its plant stands: heaps, drums, totems of scrap, and cables over all of it. */
export const finishYard = (
    context: ChunkContext,
    anchors: readonly Vec3[],
    { cables, heaps = 2, totems = 0.3 }: { cables: number; heaps?: number; totems?: number },
): void => {
    const { random } = context;
    standMachines(context, random.integer(0, heaps), [2.6, 2.6], (placement) =>
        addScrapHeap(context, placement, random.range(0.9, 1.3)),
    );
    if (random.chance(totems))
        standMachines(context, 1, [1.4, 1.4], (placement) => addWarTotem(context, placement, random.range(2.8, 4.2)));
    standMachines(context, random.integer(1, 4), [0.8, 0.8], (placement) =>
        context.mesh.withoutRefinement(() => addDrum(context, anyWay(random, placement.position))),
    );
    strewYard(context);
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
