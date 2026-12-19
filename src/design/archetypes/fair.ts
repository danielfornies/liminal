import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitPanel } from '../../construction/elements/backlit';
import { addRailing } from '../../construction/elements/fittings';
import { addTrashBags } from '../../construction/props/cityProps';
import {
    addCarousel,
    addChairSwing,
    addCircusTent,
    addDodgem,
    addFerrisWheel,
    addFestoon,
    addGhostTrain,
    addGlyphSign,
    addHauntedHouse,
    addHelterSkelter,
    addMirrorScreen,
    addPoleHorse,
    addPopcornCart,
    addStall,
    addStrongman,
    addTeaCups,
    addTicketBooth,
    type FairStripe,
    fairStripes,
    type StallKind,
} from '../../construction/props/fairProps';
import { addDrum, addFenceRun, addLotChair, addParkBench, addPicnicTable } from '../../construction/props/outdoorProps';
import { addBench } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    anyWay,
    askew,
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
    for (let index = 0; index + 1 < standing.length; index++) {
        const lit = random.chance(0.12);
        const [x, , z] = standing[index];
        addFestoon(
            context,
            standing[index],
            standing[index + 1],
            random.range(0.4, 0.9),
            lit && !context.lampsOffAt([x, z]),
        );
    }
};

/**
 * Somewhere to sit that someone dragged out: a bench, a park bench, a picnic table, a lot chair, an oil drum.
 * `position` is claimed here; nothing is placed when the ground is taken.
 */
const seating = (context: ChunkContext, position: Vec2): void => {
    const { random, placement } = context;
    const kind = random.weighted({ spa: 2, park: 2.5, picnic: 1.5, chair: 1.2, drum: 0.6 });
    // Turned in towards the middle of the ground, where the rides and the stalls stood.
    const middle = context.size / 2;
    const turns = turnsToward([middle - position[0], middle - position[1]]);
    if (kind === 'picnic') {
        if (placement.claim(rectAround(position, 1.4, 1.1)))
            addPicnicTable(context, nudged(random, { position, turns }, 0.12));
    } else if (kind === 'chair') {
        if (placement.claim(rectAround(position, 0.5))) addLotChair(context, anyWay(random, position));
    } else if (kind === 'drum') {
        if (placement.claim(rectAround(position, 0.5))) addDrum(context, anyWay(random, position));
    } else if (placement.claim(footprintOf({ position, turns }, [kind === 'park' ? 2 : 1.9, 0.7]))) {
        const at = nudged(random, { position, turns }, 0.12);
        if (kind === 'park') addParkBench(context, at, random.range(1.5, 2));
        else addBench(context, at, random.range(1.4, 2));
    }
};

/** Litter of a fair long over: bags of rubbish, something to sit on with no one on it, a dropped cup, a stray balloon. */
const litter = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    for (let item = 0; item < count; item++) {
        const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const kind = random.weighted({ bags: 3, bench: 3, cup: 1.5, balloon: 1, sack: 0.8 });
        if (kind === 'bags') {
            if (context.placement.claim(rectAround(position, 0.5)))
                addTrashBags(context, { position, turns: randomTurns(random) });
        } else if (kind === 'bench') seating(context, position);
        else if (kind === 'cup') {
            const { mesh } = context;
            const [x, z] = position;
            const ground = context.groundHeight(position);
            mesh.orientedBox(
                random.pick(['plasticWhite', 'fairRed', 'fairCream', 'fairBlue', 'cardboard'] as const),
                [x, ground + 0.04, z],
                [0.08, 0.1, 0.08],
                [random.range(1.2, 1.6), random.range(0, 3), 0],
            );
        } else if (kind === 'sack') {
            // A sawdust sack slumped against nothing, its mouth open.
            const [x, z] = position;
            const ground = context.groundHeight(position);
            context.mesh.ellipsoid(
                random.pick(['linen', 'plasticBeige', 'cardboard'] as const),
                [x, ground + 0.2, z],
                [0.28, 0.22, 0.2],
                [0, 1, 0],
                random.range(0, 3),
                6,
            );
        } else {
            // A balloon on its string, caught on a stake in the ground.
            const [x, z] = position;
            const ground = context.groundHeight(position);
            const top = ground + random.range(0.6, 1.2);
            context.mesh.tube('rubber', [x, ground, z], [x + 0.03, top, z], 0.004, 3);
            context.mesh.ellipsoid(
                random.pick(['fairRed', 'fairBlue', 'fairYellow', 'fairTeal', 'fairCream'] as const),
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
const stallRow = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    facing: 1 | -1,
    kinds: Partial<Record<StallKind, number>> = { prizes: 2, darts: 1.3, food: 1, cans: 0.9, fortune: 0.6 },
): void => {
    const { random, size } = context;
    for (let along = 0.6; along < size - 2.6; ) {
        const width = random.range(2, 3.6);
        const placement: PropPlacement = {
            position: frame.point(along + width / 2, across),
            turns: frame.facingAcross(facing),
        };
        if (random.chance(0.8) && context.placement.claim(footprintOf(placement, [width + 0.1, 2.6]))) {
            const kind = random.weighted<StallKind>(kinds);
            addStall(context, nudged(random, placement, 0.06), width, {
                stripe: random.pick(fairStripes),
                kind,
            });
        }
        along += width + random.range(0.3, 1.8);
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
        for (let each = random.integer(0, 2); each >= 0; each--) {
            const booth = frame.point(random.pick([2, size - 2, size / 2]), lane + random.pick([-3.2, 3.2]));
            if (context.placement.claim(rectAround(booth, 0.95)))
                addTicketBooth(
                    context,
                    { position: booth, turns: turnsToward([hub[0] - booth[0], hub[1] - booth[1]]) },
                    random.pick(fairStripes),
                );
        }
        // A few places to sit down between the stalls, pulled out into whatever is free.
        for (let each = random.integer(0, 3); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        litter(context, random.integer(1, 5));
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
        // Benches for the parents to wait on, a little way out from the horses, facing in.
        const waiting = random.integer(1, 4);
        const first = random.range(0, Math.PI * 2);
        for (let bench = 0; bench < waiting; bench++) {
            const angle = first + (bench / waiting) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = radius + random.range(2.3, 3.3);
            const position: Vec2 = [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
            if (position[0] < 1.5 || position[1] < 1.5 || position[0] > size - 1.5 || position[1] > size - 1.5)
                continue;

            const placement: PropPlacement = {
                position,
                turns: turnsToward([center[0] - position[0], center[1] - position[1]]),
            };
            if (!context.placement.claim(footprintOf(placement, [2, 0.7]))) continue;

            const at = nudged(random, placement, 0.12);
            if (random.chance(0.6)) addParkBench(context, at, random.range(1.5, 2));
            else addBench(context, at, random.range(1.5, 2));
        }
        litter(context, random.integer(2, 5));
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
        // Chairs set out for the ones waiting their turn, and a table someone brought a flask to.
        for (let each = random.integer(0, 3); each > 0; each--)
            seating(context, frame.point(random.range(2, size - 2), front + facing * random.range(5, 6.5)));
        litter(context, random.integer(1, 4));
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
    for (let attempt = 0, cars = random.integer(3, 9); attempt < 30 && cars > 0; attempt++) {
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
        const paint = random.pick([
            'fairRed',
            'fairBlue',
            'fairYellow',
            'fairTeal',
            'carSilver',
            'carOxblood',
            'carMustard',
            'carTeal',
        ] as const);
        addDodgem(context, placement, paint, roof - floor);
        // Sometimes a second car has been nosed into this one's flank, square to it, its bumper against the side.
        if (random.chance(0.25) && cars > 0) {
            const side = random.pick([-1, 1] as const);
            const bump: Vec2 = [side * 1.56, random.range(-0.5, 0.5)];
            const second = random.pick([
                'fairRed',
                'fairBlue',
                'fairYellow',
                'fairTeal',
                'carSilver',
                'carOxblood',
                'carMustard',
                'carTeal',
            ] as const);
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
        if (random.chance(0.85) && context.placement.claim(rectAround(booth, 0.95), { borderMargin: 0.4 }))
            addTicketBooth(context, { position: booth, turns: randomTurns(random) }, random.pick(fairStripes));
        // Seats for the ones waiting for a car, outside the rubber.
        for (let each = random.integer(0, 3); each > 0; each--)
            seating(
                context,
                frame.point(
                    middle + random.range(-halfAlong, halfAlong),
                    middle + random.pick([-1, 1]) * (halfAcross + random.range(1.6, 2.4)),
                ),
            );
        litter(context, random.integer(1, 4));
    },
};

const compass: readonly Vec2[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

/**
 * Sets something with a front on free ground a little way from `hub`, turned to face it, and draws it where
 * the trails leave room: `width` across, `front` clear ahead of it, `back` behind. Gives up after a few tries.
 */
const faceTheHub = (
    context: ChunkContext,
    hub: Vec2,
    { width, front, back }: { width: number; front: number; back: number },
    draw: (placement: PropPlacement) => void,
): boolean => {
    const { random, size } = context;
    for (let attempt = 0; attempt < 18; attempt++) {
        const [dx, dz] = random.pick(compass);
        const distance = random.range(front + 1.4, front + 3.4);
        const lateral = random.range(-2.5, 2.5);
        const position: Vec2 = [hub[0] + dx * distance - dz * lateral, hub[1] + dz * distance + dx * lateral];
        const centre: Vec2 = [position[0] - dx * (front - back) * 0.5, position[1] - dz * (front - back) * 0.5];
        const along = (front + back) / 2;
        const rect = dx ? rectAround(centre, along, width / 2) : rectAround(centre, width / 2, along);
        if (rect.x0 < 0.6 || rect.z0 < 0.6 || rect.x1 > size - 0.6 || rect.z1 > size - 0.6) continue;
        if (!context.placement.claim(rect, { borderMargin: 0.3 })) continue;

        context.flatten(rect);
        draw({ position, turns: turnsToward([-dx, -dz]), pose: { yaw: random.range(-0.05, 0.05) } });
        return true;
    }
    return false;
};

/** Whether a festoon or sign at `point` may be left lit: some are, unless a glowing pane already lights it. */
const mayStayLit = (context: ChunkContext, point: Vec2, odds: number): boolean =>
    context.random.chance(odds) && !context.lampsOffAt(point);

/** The glass a front lets the day through, or none: a strangeness, since a fair is out in the open at dusk. */
const paneGlass = (context: ChunkContext, odds: number) =>
    context.random.chance(odds)
        ? context.random.pick(['backlitMilk', 'backlitPanesWarm', 'backlitDappled'] as const)
        : undefined;

/** A tall glyph board, now and then, beside whatever the room is about, on a free spot near `centre`. */
const glyphBoard = (context: ChunkContext, centre: Vec2, odds = 0.6): void => {
    const { random, size } = context;
    if (!random.chance(odds)) return;

    for (let attempt = 0; attempt < 6; attempt++) {
        const position: Vec2 = [
            Math.min(size - 2.5, Math.max(2.5, centre[0] + random.range(-5, 5))),
            Math.min(size - 2.5, Math.max(2.5, centre[1] + random.range(-5, 5))),
        ];
        if (!context.placement.claim(rectAround(position, 1.4, 0.4))) continue;

        addGlyphSign(
            context,
            {
                position,
                turns: turnsToward([centre[0] - position[0], centre[1] - position[1]]),
                pose: askew(random, 0.1),
            },
            { width: random.range(1.6, 2.6), lit: mayStayLit(context, position, 0.2) },
        );
        return;
    }
};

/**
 * A ghost train: a black front with a skull of two rings over the doorway, white ghosts at its sides, rails
 * running out of the doors to a car left on them. Now and then glass lets a sun that is not there shine
 * through two windows in its face.
 */
const ghostTrain: Archetype = {
    zone: 'fair',
    label: 'Ghost train',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        layTrails(context, hub, 0.8);
        context.placement.reserve(rectAround(hub, 1));
        const width = random.range(5.4, 6.6);
        const reach = random.range(2.8, 3.6);
        const panes = paneGlass(context, 0.4);
        const drawn = faceTheHub(context, hub, { width, front: reach + 0.3, back: 1.5 }, (placement) =>
            addGhostTrain(context, placement, {
                width,
                reach,
                // The festoons and the board stay dark where the glass already shines.
                lit: !panes && mayStayLit(context, placement.position, 0.25),
                stripe: random.pick(fairStripes),
                panes,
            }),
        );
        if (drawn) glyphBoard(context, hub, 0.5);
        const paint = random.pick(fairStripes)[0];
        const poles: (Vec3 | undefined)[] = [];
        for (let pole = random.integer(2, 4); pole > 0; pole--)
            poles.push(festoonPole(context, [random.range(2, size - 2), random.range(2, size - 2)], 3.8, paint));
        stringFestoons(context, poles);
        for (let each = random.integer(0, 2); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        litter(context, random.integer(1, 4));
    },
};

/**
 * A chair-o-plane: a mast and a striped crown with its chairs on chains swung out where the spin stopped,
 * hanging at head height round a clear walk to the mast.
 */
const chairSwing: Archetype = {
    zone: 'fair',
    label: 'Swing ride',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radius = random.range(2.8, 3.4);
        context.flatten(rectAround(centre, radius + 1.5));
        context.placement.reserve(rectAround(centre, radius + 1.6));
        addChairSwing(context, { position: centre, turns: 0 }, radius, {
            stripe: random.pick(fairStripes),
            lit: mayStayLit(context, centre, 0.2),
        });
        layTrails(context, centre, 0.8);
        const paint = random.pick(fairStripes)[1];
        const poles: (Vec3 | undefined)[] = [];
        for (let pole = random.integer(3, 5); pole > 0; pole--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(6, 7);
            poles.push(
                festoonPole(
                    context,
                    [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach],
                    3.4,
                    paint,
                ),
            );
        }
        stringFestoons(context, poles);
        for (let each = random.integer(0, 3); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        litter(context, random.integer(2, 5));
    },
};

/** Tea cups: a round deck under a striped pagoda, cups on their turntables turned every which way. */
const teaCups: Archetype = {
    zone: 'fair',
    label: 'Tea cups',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radius = random.range(3.5, 4.2);
        context.flatten(rectAround(centre, radius + 1.3));
        context.placement.reserve(rectAround(centre, radius + 0.2));
        addTeaCups(context, { position: centre, turns: 0 }, radius, { stripe: random.pick(fairStripes) });
        layTrails(context, centre, 0.8);
        for (let step = 0; step < 36; step++) {
            const angle = (step / 36) * Math.PI * 2;
            const ring = radius + 1.1;
            context.placement.reserve(
                rectAround([centre[0] + Math.cos(angle) * ring, centre[1] + Math.sin(angle) * ring], 0.8),
            );
        }
        if (random.chance(0.6)) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (context.placement.claim(rectAround(position, 0.95)))
                addTicketBooth(
                    context,
                    { position, turns: turnsToward([centre[0] - position[0], centre[1] - position[1]]) },
                    random.pick(fairStripes),
                );
        }
        glyphBoard(context, centre, 0.4);
        for (let each = random.integer(1, 3); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        litter(context, random.integer(1, 4));
    },
};

/** A free-standing screen of glowing milk glass in a thin black frame, lit on both faces, where a wall of the hall might stand. */
const glowScreen = (
    context: ChunkContext,
    centre: Vec2,
    alongX: boolean,
    glass: 'backlitMilk' | 'backlitPanesWarm',
): boolean => {
    const length = 1.8;
    const rect = alongX ? rectAround(centre, length / 2 + 0.1, 0.25) : rectAround(centre, 0.25, length / 2 + 0.1);
    if (!context.placement.claim(rect)) return false;

    const [x, z] = centre;
    const [a, b]: [Vec2, Vec2] = alongX
        ? [
              [x - length / 2, z],
              [x + length / 2, z],
          ]
        : [
              [x, z - length / 2],
              [x, z + length / 2],
          ];
    const off = (point: Vec2, side: number): Vec2 =>
        alongX ? [point[0], point[1] + side * 0.11] : [point[0] + side * 0.11, point[1]];
    context.mesh.box(
        'fairSoot',
        [rect.x0 + 0.1 * Number(!alongX), 0, rect.z0 + 0.1 * Number(alongX)],
        [rect.x1 - 0.1 * Number(!alongX), 2.5, rect.z1 - 0.1 * Number(alongX)],
    );
    addBacklitPanel(context, off(b, 1), off(a, 1), [0.3, 2.4], { glass });
    addBacklitPanel(context, off(a, -1), off(b, -1), [0.3, 2.4], { glass });
    context.addBoxCollider(rect);
    return true;
};

/**
 * Striped canvas hung from posts in a ring `radius` round `hub`, open to the sky. A panel stands only where
 * the ground is free, so the paths in keep their gaps.
 */
const canvasRing = (context: ChunkContext, hub: Vec2, radius: number): void => {
    const { random, mesh, size } = context;
    const [paint, trim] = random.pick([
        ['fairCanvasRed', 'fairCanvas'],
        ['fairCanvasBlue', 'fairCanvas'],
    ] as const);
    const height = random.range(2.4, 2.9);
    const panels = Math.round((radius * Math.PI * 2) / 1.3);
    const width = ((radius * Math.PI * 2) / panels) * 1.02;
    for (let panel = 0; panel < panels; panel++) {
        const angle = (panel / panels) * Math.PI * 2;
        const [x, z] = [hub[0] + Math.cos(angle) * radius, hub[1] + Math.sin(angle) * radius];
        if (x < 0.8 || z < 0.8 || x > size - 0.8 || z > size - 0.8) continue;
        if (!context.placement.claim(rectAround([x, z], 0.4))) continue;

        mesh.orientedBox(panel % 2 ? trim : paint, [x, height / 2, z], [0.04, height, width], [0, -angle, 0]);
        mesh.tube('woodPanel', [x, 0, z], [x, height + 0.25, z], 0.03, 4);
        for (const along of [-0.35, 0, 0.35])
            context.addCircleCollider([x - Math.sin(angle) * along * width, z + Math.cos(angle) * along * width], 0.2);
    }
};

/**
 * A hall of mirrors: a ring of tall mirrors, each bent a different way, turned to the middle, with a
 * screen or two of milk glass glowing between them, inside a ring of striped canvas open to the sky, so
 * whoever walks in meets themselves too wide, too thin, twice, or cut in two.
 */
const mirrorHall: Archetype = {
    zone: 'fair',
    label: 'Hall of mirrors',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.flatten(rectAround(hub, 6));
        layTrails(context, hub, 0.8);
        const radius = random.range(3.6, 4.6);
        const mirrors = random.integer(7, 10);
        const first = random.range(0, Math.PI * 2);
        const glass = random.chance(0.6) ? 'backlitMilk' : 'backlitPanesWarm';
        let glowing = random.integer(0, 2);
        for (let index = 0; index < mirrors; index++) {
            const angle = first + (index / mirrors) * Math.PI * 2 + random.range(-0.12, 0.12);
            const position: Vec2 = [hub[0] + Math.cos(angle) * radius, hub[1] + Math.sin(angle) * radius];
            if (position[0] < 1.6 || position[1] < 1.6 || position[0] > size - 1.6 || position[1] > size - 1.6)
                continue;

            if (glowing > 0 && glowScreen(context, position, Math.abs(Math.cos(angle)) < 0.7, glass)) {
                glowing--;
                continue;
            }
            const [dx, dz] = [hub[0] - position[0], hub[1] - position[1]];
            if (!context.placement.claim(rectAround(position, 1.25, 1.25))) continue;

            addMirrorScreen(
                context,
                {
                    position,
                    turns: 0,
                    pose: { yaw: Math.atan2(dx, dz) + random.range(-0.2, 0.2) },
                    ...(random.chance(0.1) ? { decay: randomPropDecay(random) } : {}),
                },
                {
                    width: random.range(1.2, 2),
                    height: random.range(2.1, 2.7),
                    kind: random.weighted({ flat: 1, bulge: 1.4, waves: 1.4, pinch: 1.2 }),
                },
            );
        }
        if (context.placement.claim(rectAround(hub, 0.9)))
            addMirrorScreen(
                context,
                { position: hub, turns: randomTurns(random) },
                { width: 1.5, height: 2.4, kind: random.pick(['bulge', 'pinch', 'waves'] as const) },
            );
        canvasRing(context, hub, radius + 2.1);
        glyphBoard(context, hub, 0.5);
        litter(context, random.integer(1, 3));
    },
};

/**
 * A haunted house: a gabled front of rotted boards with a turret at one corner, a door ajar in the black, a
 * window boarded and others dark, a fence round its garden. At times its panes shine, as if with the day
 * behind them; and now and then the whole front has gone soft and slides.
 */
const hauntedHouse: Archetype = {
    zone: 'fair',
    label: 'Haunted house',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        layTrails(context, hub, 0.8);
        context.placement.reserve(rectAround(hub, 1));
        const width = random.range(6.4, 8);
        const panes = paneGlass(context, 0.4);
        faceTheHub(context, hub, { width: width + 0.6, front: 1.8, back: 3 }, (placement) =>
            addHauntedHouse(
                context,
                { ...placement, ...(random.chance(0.2) ? { decay: randomPropDecay(random) } : {}) },
                { width, lit: !panes && mayStayLit(context, placement.position, 0.6), panes },
            ),
        );
        for (let run = random.integer(1, 2); run > 0; run--) {
            const position: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
            const turns = randomTurns(random);
            if (context.placement.claim(footprintOf({ position, turns }, [4, 0.5])))
                addFenceRun(context, { position, turns, pose: askew(random, 0.08) }, random.range(2.4, 4));
        }
        glyphBoard(context, hub, 0.5);
        if (random.chance(0.6)) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (context.placement.claim(rectAround(position, 0.95)))
                addTicketBooth(
                    context,
                    { position, turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]) },
                    random.pick(fairStripes),
                );
        }
        litter(context, random.integer(2, 5));
    },
};

/**
 * A sideshow alley: the lanes of stalls where nothing is won with a throw. Coconuts on their cups, hoopla
 * pegs, tin ducks, a high striker with its bell, and a popcorn cart at the end of the lane.
 */
const sideshowAlley: Archetype = {
    zone: 'fair',
    label: 'Sideshow alley',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const lane = size / 2 + random.range(-1, 1);
        const hub = frame.point(size / 2, lane);
        layTrails(context, hub, 0.8);
        context.placement.reserve(frame.rect([0, size], [lane - 1.6, lane + 1.6]));
        context.flatten(frame.rect([0, size], [lane - 4.6, lane + 4.6]));
        const kinds: Partial<Record<StallKind, number>> = {
            coconuts: 2,
            hoopla: 1.6,
            shooting: 1.6,
            prizes: 1,
            cans: 1,
        };
        for (const sign of [-1, 1] as const) stallRow(context, frame, lane + sign * 3.35, sign > 0 ? -1 : 1, kinds);
        const poles: (Vec3 | undefined)[] = [];
        const paint = random.pick(fairStripes)[0];
        for (let along = 2; along < size - 1; along += random.range(3.4, 4.4))
            poles.push(festoonPole(context, frame.point(along, lane + (poles.length % 2 ? 1.8 : -1.8)), 4, paint));
        stringFestoons(context, poles);
        const end = frame.point(random.pick([2.4, size - 2.4]), lane + random.pick([-2.6, 2.6]));
        if (random.chance(0.7) && context.placement.claim(rectAround(end, 1.2, 0.8)))
            addStrongman(
                context,
                { position: end, turns: turnsToward([hub[0] - end[0], hub[1] - end[1]]) },
                { stripe: random.pick(fairStripes) },
            );
        const cart = frame.point(random.range(4, size - 4), lane + random.pick([-2.4, 2.4]));
        if (random.chance(0.7) && context.placement.claim(rectAround(cart, 1.1, 0.9)))
            addPopcornCart(
                context,
                { position: cart, turns: turnsToward([hub[0] - cart[0], hub[1] - cart[1]]), pose: askew(random, 0.2) },
                { stripe: random.pick(fairStripes), lit: mayStayLit(context, cart, 0.3) },
            );
        glyphBoard(context, hub, 0.5);
        litter(context, random.integer(1, 4));
    },
};

/** Round tents of striped or stained canvas pitched about a trodden ring, their doors dark, a board of glyphs by one. */
const tentCamp: Archetype = {
    zone: 'fair',
    label: 'Tent camp',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.flatten(rectAround(hub, 7));
        layTrails(context, hub, 0.8);
        context.placement.reserve(rectAround(hub, 1.4));
        const canvases = [
            ['fairCanvasRed', 'fairCanvas'],
            ['fairCanvasBlue', 'fairCanvas'],
            ['fairCanvas', 'fairCanvasRed'],
            ['fairCanvasBlue', 'fairCanvasRed'],
        ] as const;
        for (let tent = random.integer(2, 4); tent > 0; tent--) {
            const radius = random.range(1.8, 2.8);
            faceTheHub(context, hub, { width: radius * 2, front: radius, back: radius }, (placement) =>
                addCircusTent(context, placement, radius, { canvas: random.pick(canvases) }),
            );
        }
        glyphBoard(context, hub, 0.8);
        const cart = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)] satisfies Vec2;
        if (random.chance(0.4) && context.placement.claim(rectAround(cart, 1.1, 0.9)))
            addPopcornCart(
                context,
                { position: cart, turns: randomTurns(random) },
                { stripe: random.pick(fairStripes), lit: false },
            );
        for (let each = random.integer(0, 3); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        litter(context, random.integer(2, 5));
    },
};

/** A helter-skelter: a striped tower with a mat winding down it, a booth at its foot, festoons from its top to poles round it. */
const helterSkelter: Archetype = {
    zone: 'fair',
    label: 'Helter-skelter',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.flatten(rectAround(centre, 3.2));
        context.placement.reserve(rectAround(centre, 2.6));
        const height = random.range(6, 8);
        const stripe = random.pick(fairStripes);
        addHelterSkelter(context, { position: centre, turns: randomTurns(random) }, { height, stripe });
        layTrails(context, centre, 0.8);
        const top: Vec3 = [centre[0], height + context.groundHeight(centre) + 0.4, centre[1]];
        for (let pole = random.integer(3, 5); pole > 0; pole--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(4.4, 6);
            const tie = festoonPole(
                context,
                [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach],
                3.2,
                stripe[1],
            );
            if (tie) addFestoon(context, top, tie, random.range(0.8, 1.6), false);
        }
        const booth = [centre[0] + random.pick([-3.6, 3.6]), centre[1] + random.pick([-3.6, 3.6])] satisfies Vec2;
        if (context.placement.claim(rectAround(booth, 0.95)))
            addTicketBooth(
                context,
                { position: booth, turns: turnsToward([centre[0] - booth[0], centre[1] - booth[1]]) },
                random.pick(fairStripes),
            );
        glyphBoard(context, centre, 0.4);
        for (let each = random.integer(0, 3); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        litter(context, random.integer(2, 5));
    },
};

/**
 * The dream of a carousel: horses on their brass poles standing in a ring with no deck and no canopy, each
 * slumped, wrung, sliced, stretched or doubled as the dream has it, round the gap where the ride was.
 */
const horseRing: Archetype = {
    zone: 'fair',
    label: 'Ring of horses',
    weight: 0.8,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2 + random.range(-0.8, 0.8)];
        layTrails(context, hub, 0.8);
        context.flatten(rectAround(hub, 5));
        const horses = random.integer(7, 10);
        const first = random.range(0, Math.PI * 2);
        const radius = random.range(3.4, 4.4);
        const coats = ['fairCream', 'plasticWhite', 'fairRed', 'fairBone', 'fairPlum'] as const;
        for (let index = 0; index < horses; index++) {
            const angle = first + (index / horses) * Math.PI * 2;
            const position: Vec2 = [hub[0] + Math.cos(angle) * radius, hub[1] + Math.sin(angle) * radius];
            if (position[0] < 1.5 || position[1] < 1.5 || position[0] > size - 1.5 || position[1] > size - 1.5)
                continue;
            if (!context.placement.claim(rectAround(position, 0.6))) continue;

            addPoleHorse(
                context,
                { position, turns: 0, pose: { yaw: -angle - Math.PI / 2 }, decay: randomPropDecay(random, 7) },
                { coat: random.pick(coats), saddle: random.pick(['gold', 'velvet', 'fairBlue'] as const) },
            );
        }
        const poles: (Vec3 | undefined)[] = [];
        for (let pole = random.integer(3, 5); pole > 0; pole--)
            poles.push(
                festoonPole(
                    context,
                    [random.range(1.8, size - 1.8), random.range(1.8, size - 1.8)],
                    3.8,
                    random.pick(fairStripes)[0],
                ),
            );
        stringFestoons(context, poles);
        litter(context, random.integer(1, 3));
    },
};

export const fairArchetypes = {
    midway,
    carouselSquare,
    bigWheel,
    dodgems,
    ghostTrain,
    chairSwing,
    teaCups,
    mirrorHall,
    hauntedHouse,
    sideshowAlley,
    tentCamp,
    helterSkelter,
    horseRing,
} satisfies Record<string, Archetype>;
