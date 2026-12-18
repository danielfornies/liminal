import type { ChunkContext } from '../../construction/ChunkContext';
import { addRailing } from '../../construction/elements/fittings';
import { addTrashBags } from '../../construction/props/cityProps';
import {
    addCarousel,
    addDodgem,
    addFerrisWheel,
    addFestoon,
    addStall,
    addTicketBooth,
    type FairStripe,
    fairStripes,
    type StallKind,
} from '../../construction/props/fairProps';
import { addBench } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    axisFrame,
    footprintOf,
    layTrails,
    nudged,
    preferredAxis,
    randomTurns,
    turnsToward,
} from './recipes';

type FairFestoonPaint = FairStripe[number];

/** A painted pole for the festoons to hang from, its top at `height`. Returns where the strings tie on. */
const festoonPole = (
    context: ChunkContext,
    position: Vec2,
    height: number,
    paint: FairFestoonPaint,
): Vec3 | undefined => {
    if (!context.placement.claim(rectAround(position, 0.2), { borderMargin: 0.3 })) return undefined;

    const ground = context.groundHeight(position);
    const [x, z] = position;
    context.mesh.cylinder(paint, position, 0.06, [ground - 0.3, ground + height], { segments: 8 });
    context.mesh.sphere('gold', [x, ground + height + 0.06, z], 0.08, 8);
    context.addCircleCollider(position, 0.08);
    return [x, ground + height - 0.1, z];
};

/** Strings of bulbs zigzagging between `poles`, one after the next; only some of them still lit. */
const stringFestoons = (context: ChunkContext, poles: (Vec3 | undefined)[]): void => {
    const { random } = context;
    const standing = poles.filter((pole): pole is Vec3 => !!pole);
    for (let index = 0; index + 1 < standing.length; index++)
        addFestoon(context, standing[index], standing[index + 1], random.range(0.4, 0.9), random.chance(0.12));
};

/** Litter of a fair long over: bags of rubbish, a bench with no one on it. */
const litter = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    for (let item = 0; item < count; item++) {
        const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const kind = random.weighted({ bags: 3, bench: 2, cup: 1.5, balloon: 1 });
        if (kind === 'bags') {
            if (context.placement.claim(rectAround(position, 0.5)))
                addTrashBags(context, { position, turns: randomTurns(random) });
        } else if (kind === 'bench') {
            if (context.placement.claim(rectAround(position, 1, 0.55)))
                addBench(context, nudged(random, { position, turns: random.pick([0, 2] as const) }, 0.15), 1.6);
        } else if (kind === 'cup') {
            const { mesh } = context;
            const [x, z] = position;
            const ground = context.groundHeight(position);
            mesh.orientedBox(
                random.pick(['plasticWhite', 'fairRed', 'fairCream'] as const),
                [x, ground + 0.04, z],
                [0.08, 0.1, 0.08],
                [random.range(1.2, 1.6), random.range(0, 3), 0],
            );
        } else {
            // A balloon on its string, caught on a stake in the ground.
            const [x, z] = position;
            const ground = context.groundHeight(position);
            const top = ground + random.range(0.6, 1.2);
            context.mesh.tube('rubber', [x, ground, z], [x + 0.03, top, z], 0.004, 3);
            context.mesh.ellipsoid(
                random.pick(['fairRed', 'fairBlue', 'fairYellow'] as const),
                [x + 0.03, top + 0.16, z],
                [0.12, 0.16, 0.12],
                [0, 1, 0],
                0,
                6,
            );
        }
    }
};

/** A row of stalls down one side of a lane, their counters facing across it towards `facing`. */
const stallRow = (context: ChunkContext, frame: AxisFrame, across: number, facing: 1 | -1): void => {
    const { random, size } = context;
    for (let along = 0.6; along < size - 2.6; ) {
        const width = random.range(2.2, 3.2);
        const placement: PropPlacement = {
            position: frame.point(along + width / 2, across),
            turns: frame.facingAcross(facing),
        };
        if (random.chance(0.85) && context.placement.claim(footprintOf(placement, [width + 0.1, 2.6]))) {
            const kind = random.weighted<StallKind>({ prizes: 2, darts: 1.3, food: 1 });
            addStall(context, nudged(random, placement, 0.06), width, {
                stripe: random.pick(fairStripes),
                kind,
            });
        }
        along += width + random.range(0.4, 1.4);
    }
};

/**
 * The midway: a lane of trampled earth between rows of stalls, soft toys still on the shelves, balloons
 * waiting for darts, the food counter's menu blank, festoons strung across overhead and a ticket booth at
 * the end. Nobody calls out; the wind moves the pennants.
 */
const midway: Archetype = {
    zone: 'fair',
    label: 'Midway',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const lane = size / 2 + random.range(-1, 1);
        const hub = frame.point(size / 2, lane);
        layTrails(context, hub, 0.8);
        context.placement.reserve(frame.rect([0, size], [lane - 1.6, lane + 1.6]));
        context.flatten(frame.rect([0, size], [lane - 4.6, lane + 4.6]));
        const paint = random.pick(fairStripes)[0];
        const poles: (Vec3 | undefined)[] = [];
        for (let along = 2; along < size - 1; along += random.range(3.6, 4.6))
            poles.push(festoonPole(context, frame.point(along, lane + (poles.length % 2 ? 1.8 : -1.8)), 4.2, paint));
        stringFestoons(context, poles);
        for (const sign of [-1, 1] as const) stallRow(context, frame, lane + sign * 3.35, sign > 0 ? -1 : 1);
        const booth = frame.point(random.pick([2, size - 2]), lane + random.pick([-3.2, 3.2]));
        if (context.placement.claim(rectAround(booth, 0.95)))
            addTicketBooth(
                context,
                { position: booth, turns: turnsToward([hub[0] - booth[0], hub[1] - booth[1]]) },
                random.pick(fairStripes),
            );
        litter(context, random.integer(1, 4));
    },
};

/**
 * A carousel standing still in a square of trodden earth, its horses at the tops and bottoms of their
 * strides, festoons running out from it to poles round the square, and benches for the parents to wait on.
 */
const carouselSquare: Archetype = {
    zone: 'fair',
    label: 'Carousel',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        const radius = random.range(3.4, 4.2);
        context.flatten(rectAround(center, radius + 1.5));
        context.placement.reserve(rectAround(center, radius + 0.2));
        addCarousel(context, center, radius, { stripe: random.pick(fairStripes), lit: random.chance(0.2) });
        layTrails(context, center, 0.8);
        // A ring of clear ground round the carousel, so every trail meeting it joins the others.
        for (let step = 0; step < 40; step++) {
            const angle = (step / 40) * Math.PI * 2;
            const ring = radius + 1.1;
            context.placement.reserve(
                rectAround([center[0] + Math.cos(angle) * ring, center[1] + Math.sin(angle) * ring], 0.8),
            );
        }
        const paint = random.pick(fairStripes)[1];
        const canopyTop: Vec3 = [center[0], 3.6 + radius * 0.35 + context.groundHeight(center), center[1]];
        const poles = random.integer(3, 5);
        const start = random.range(0, Math.PI * 2);
        for (let pole = 0; pole < poles; pole++) {
            const angle = start + (pole / poles) * Math.PI * 2;
            const reach = radius + random.range(2.6, 3.4);
            const top = festoonPole(
                context,
                [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach],
                3.4,
                paint,
            );
            if (top) addFestoon(context, canopyTop, top, random.range(0.5, 1), random.chance(0.1));
        }
        litter(context, random.integer(2, 4));
        if (random.chance(0.5)) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (context.placement.claim(rectAround(position, 0.95)))
                addTicketBooth(
                    context,
                    { position, turns: turnsToward([center[0] - position[0], center[1] - position[1]]) },
                    random.pick(fairStripes),
                );
        }
    },
};

/**
 * A big wheel stopped with its gondolas hanging over the field, a queue of railings doubling back to its
 * boarding step, and its ticket booth shut.
 */
const bigWheel: Archetype = {
    zone: 'fair',
    label: 'Big wheel',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const radius = random.range(5, 6.2);
        const wheelAcross = size / 2 + random.range(-1.5, 1.5);
        const facing = wheelAcross < size / 2 ? 1 : -1;
        const center = frame.point(size / 2, wheelAcross);
        const placement: PropPlacement = { position: center, turns: frame.facingAcross(facing) };
        context.flatten(expandRect(footprintOf(placement, [radius * 1.2, 4]), 1));
        for (const sign of [-1, 1]) {
            for (const side of [-1, 1]) {
                const foot = frame.point(size / 2 + sign * radius * 0.55, wheelAcross + side * 1.7);
                context.placement.reserve(rectAround(foot, 0.4));
            }
        }
        addFerrisWheel(context, placement, radius, { stripe: random.pick(fairStripes), lit: random.chance(0.2) });
        const front = wheelAcross + facing * 1.5;
        layTrails(context, frame.point(size / 2, front + facing * 2), 0.8);
        // The queue: railings doubling back in front of the boarding step, open at both ends.
        const queueRails: Rect = frame.rect(
            [size / 2 - 2.6, size / 2 + 2.6],
            [front + facing * 2.6, front + facing * 4.2],
        );
        if (random.chance(0.7) && context.placement.claim(queueRails)) {
            for (const across of [front + facing * 2.6, front + facing * 3.4, front + facing * 4.2]) {
                const offset = across === front + facing * 3.4 ? 0.9 : -0.9;
                addRailing(
                    context,
                    frame.point(size / 2 - 2.6 + Math.max(0, offset), across),
                    frame.point(size / 2 + 2.6 + Math.min(0, offset), across),
                    0,
                    {
                        height: 0.95,
                        material: 'metalPaint',
                        postSpacing: 1.3,
                    },
                );
            }
        }
        const booth = frame.point(size / 2 + random.pick([-4.2, 4.2]), front + facing * 2.2);
        if (context.placement.claim(rectAround(booth, 0.95)))
            addTicketBooth(context, { position: booth, turns: frame.facingAcross(facing) }, random.pick(fairStripes));
        litter(context, random.integer(1, 3));
    },
};

/** A rectangle's corners, in order round it, drawn in by `inset`. */
const cornersOf = (rect: Rect, inset = 0): Vec2[] => [
    [rect.x0 + inset, rect.z0 + inset],
    [rect.x1 - inset, rect.z0 + inset],
    [rect.x1 - inset, rect.z1 - inset],
    [rect.x0 + inset, rect.z1 - inset],
];

/**
 * A dodgem rink over `rink`: a steel floor at `floor`, rubber round its edge low enough to step over, and
 * posts at its corners holding up a grid of girders at `roof`, with a striped fascia along two sides.
 */
const addRink = (context: ChunkContext, rink: Rect, [floor, roof]: Vec2, [post, fascia]: FairStripe): void => {
    const { mesh } = context;
    mesh.box('metalDark', [rink.x0, -0.2, rink.z0], [rink.x1, floor, rink.z1]);
    context.addFloorRegion(rink, floor);
    const edge = cornersOf(rink);
    edge.forEach(([x, z], index) => {
        const [nx, nz] = edge[(index + 1) % 4];
        mesh.tube('rubber', [x, floor + 0.12, z], [nx, floor + 0.12, nz], 0.09, 6);
    });
    const posts = cornersOf(rink, 0.15);
    for (const [x, z] of posts) {
        mesh.box(post, [x - 0.12, floor, z - 0.12], [x + 0.12, roof, z + 0.12]);
        context.addBoxCollider(rectAround([x, z], 0.12));
    }
    const [width, depth] = [rink.x1 - rink.x0, rink.z1 - rink.z0];
    for (let x = rink.x0; x <= rink.x1 + 0.01; x += width / Math.round(width / 1.2))
        mesh.box('metalPaint', [x - 0.03, roof - 0.08, rink.z0], [x + 0.03, roof, rink.z1]);
    for (let z = rink.z0; z <= rink.z1 + 0.01; z += depth / Math.round(depth / 1.2))
        mesh.box('metalPaint', [rink.x0, roof - 0.08, z - 0.03], [rink.x1, roof, z + 0.03]);
    for (const z of [posts[0][1], posts[2][1]])
        mesh.box(fascia, [posts[0][0], roof, z - 0.1], [posts[1][0], roof + 0.6, z + 0.1]);
};

/** Dodgem cars left where they stopped on the rink, none on top of another. */
const scatterDodgems = (context: ChunkContext, rink: Rect, [floor, roof]: Vec2): void => {
    const { random } = context;
    const taken: Rect[] = [];
    for (let attempt = 0, cars = random.integer(4, 8); attempt < 30 && cars > 0; attempt++) {
        const position: Vec2 = [random.range(rink.x0 + 1, rink.x1 - 1), random.range(rink.z0 + 1, rink.z1 - 1)];
        const footprint = rectAround(position, 1);
        if (taken.some((other) => rectsOverlap(other, footprint))) continue;

        taken.push(footprint);
        cars--;
        const placement: PropPlacement = {
            position,
            turns: randomTurns(random),
            pose: { yaw: random.chance(0.5) ? random.range(-0.4, 0.4) : random.range(-1.1, 1.1) },
            elevation: floor + context.groundHeight(position),
        };
        const paint = random.pick(['fairRed', 'fairBlue', 'fairYellow', 'fairTeal', 'carSilver'] as const);
        addDodgem(context, placement, paint, roof - floor);
        // Sometimes a second car has been nosed into this one's flank, square to it, its bumper against the side.
        if (random.chance(0.25) && cars > 0) {
            const side = random.pick([-1, 1] as const);
            const bump: Vec2 = [side * 1.56, random.range(-0.5, 0.5)];
            const second = random.pick(['fairRed', 'fairBlue', 'fairYellow', 'fairTeal', 'carSilver'] as const);
            context.withFrame(placement, () => {
                const [x, , z] = context.mesh.toChunk([bump[0], 0, bump[1]]);
                const bumped = rectAround([x, z], 1);
                const inRink = x > rink.x0 + 0.8 && x < rink.x1 - 0.8 && z > rink.z0 + 0.8 && z < rink.z1 - 0.8;
                if (!inRink || taken.slice(0, -1).some((other) => rectsOverlap(other, bumped))) return;
                taken.push(bumped);
                cars--;
                const pose = { yaw: random.range(-0.15, 0.15) };
                addDodgem(context, { position: bump, turns: turnsToward([-side, 0]), pose }, second, roof - floor);
            });
        }
    }
};

/** Keeps a band of ground `width` wide clear all round `rect`, `gap` out from it, so paths can go round. */
const clearRingAround = (context: ChunkContext, rect: Rect, gap: number, width: number): void => {
    const ring = expandRect(rect, gap);
    const half = width / 2;
    for (const x of [ring.x0, ring.x1])
        context.placement.reserve({ x0: x - half, z0: ring.z0 - half, x1: x + half, z1: ring.z1 + half });
    for (const z of [ring.z0, ring.z1])
        context.placement.reserve({ x0: ring.x0 - half, z0: z - half, x1: ring.x1 + half, z1: z + half });
};

/**
 * The dodgems: a steel floor one step up under a grid of girders on posts, the cars left where they
 * stopped, nosed into each other and into the rubber at the rink's edge.
 */
const dodgems: Archetype = {
    zone: 'fair',
    label: 'Dodgems',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const [halfAlong, halfAcross] = [random.range(3.6, 4.4), random.range(2.6, 3.2)];
        const middle = size / 2;
        const rink = frame.rect([middle - halfAlong, middle + halfAlong], [middle - halfAcross, middle + halfAcross]);
        const heights: Vec2 = [0.2, 4.2];
        context.flatten(expandRect(rink, 1.6));
        context.placement.reserve(expandRect(rink, 0.3));
        addRink(context, rink, heights, random.pick(fairStripes));
        scatterDodgems(context, rink, heights);
        layTrails(context, frame.point(middle, middle - halfAcross - 1.2), 0.8);
        clearRingAround(context, rink, 1.1, 1.5);
        const booth = frame.point(
            middle + random.pick([-1, 1]) * (halfAlong + 2.9),
            middle + random.pick([-1, 1]) * (halfAcross + 2.9),
        );
        if (context.placement.claim(rectAround(booth, 0.95), { borderMargin: 0.4 }))
            addTicketBooth(context, { position: booth, turns: randomTurns(random) }, random.pick(fairStripes));
        litter(context, random.integer(1, 3));
    },
};

export const fairArchetypes = { midway, carouselSquare, bigWheel, dodgems } satisfies Record<string, Archetype>;
