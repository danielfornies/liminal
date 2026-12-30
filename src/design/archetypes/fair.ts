import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addBacklitPanel } from '../../construction/elements/backlit';
import { addGlow } from '../../construction/elements/lighting';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { addFountain } from '../../construction/elements/structure';
import {
    addBandstand,
    addCarousel,
    addChairSwing,
    addCircusTent,
    addClockTower,
    addDodgem,
    addFerrisWheel,
    addFestoons,
    addGhostTrain,
    addHauntedHouse,
    addHelterSkelter,
    addMirrorScreen,
    addPoleHorse,
    addPopcornCart,
    addStall,
    addStrongman,
    addTeaCups,
    addTicketBooth,
    bulbFringe,
    type FairLights,
    type FairStripe,
    fairStripes,
    type StallKind,
} from '../../construction/props/fairProps';
import { addParkBench } from '../../construction/props/outdoorProps';
import { addTurnstile } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectOf, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import {
    addFootbridge,
    fencePath,
    fenceRect,
    layPark,
    type Park,
    type ParkLane,
    paveShore,
    plantPark,
    railOffRide,
    reserveDisc,
} from './fairPark';
import {
    type AxisFrame,
    axisFrame,
    claimAcrossWays,
    footprintOf,
    preferredAxis,
    randomTurns,
    turnsToward,
    twinsIn,
} from './recipes';

/**
 * How a fair stands, for the rooms every fair shares: the zone it is in, how its lights burn, the paint on
 * its rides, the deck under its dodgems, and whether the years have rusted its steel.
 */
export type FairStyle = {
    zone: ZoneId;
    /** Odds that each light burns. Left out, each kind keeps the few the abandoned fair leaves lit. */
    lit?: number;
    /** How the lights that burn do in a room. */
    glow: (context: ChunkContext) => Exclude<FairLights, 'dark'>;
    stripes: readonly FairStripe[];
    deck: MaterialKey;
    rusted: boolean;
    /** Under a roof, a big wheel is built small enough to clear it. */
    roofed?: true;
};

/** The fair left to the weather at dusk: almost every bulb dead, the few that burn warm and flickering. */
export const abandonedFair: FairStyle = {
    zone: 'fair',
    glow: () => 'bulbs',
    stripes: fairStripes,
    deck: 'metalDark',
    rusted: false,
};

/**
 * How a light burns: lit at the style's odds, or at `odds` where the style leaves each kind its own, and
 * dark where glass already glows at `point`. A light the abandoned fair never lights has no `odds`, and
 * draws nothing there, so the abandoned fair's rooms come out as they always have.
 */
export const lightsOf = (context: ChunkContext, style: FairStyle, odds?: number, point?: Vec2): FairLights => {
    const chance = style.lit ?? odds;
    if (chance === undefined) return 'dark';

    const lit = context.random.chance(chance) && !(point && context.lampsOffAt(point));
    return lit ? style.glow(context) : 'dark';
};

/** The two paints of a stretch of fair: every ride, stall, booth and pole in it wears the same ones. */
export const fairPaint = ({ info }: ChunkContext, stripes: readonly FairStripe[]): FairStripe =>
    wingRandom(info, 'fairPaint').pick(stripes);

/** A painted pole for the festoons to hang from, its top at `height`. Returns where the strings tie on. */
export const festoonPole = (
    context: ChunkContext,
    position: Vec2,
    height: number,
    paint: MaterialKey,
): Vec3 | undefined => {
    if (!context.placement.claim(rectAround(position, 0.2), { borderMargin: 0.3 })) return undefined;

    const ground = context.groundHeight(position);
    const [x, z] = position;
    context.mesh.cylinder(paint, position, 0.06, [ground - 0.3, ground + height], { segments: 8 });
    context.mesh.sphere('gold', [x, ground + height + 0.06, z], 0.08, 6);
    context.addCircleCollider(position, 0.08);
    return [x, ground + height - 0.1, z];
};

/** Strings of bulbs zigzagging between `poles`, one after the next, lit all together as the fair has it. */
export const stringFestoons = (context: ChunkContext, style: FairStyle, poles: (Vec3 | undefined)[]): void => {
    const standing = poles.filter((pole): pole is Vec3 => !!pole);
    if (standing.length < 2) return;

    const [x, y, z] = standing[Math.floor(standing.length / 2)];
    const spans = standing.slice(1).map((pole, index): [Vec3, Vec3] => [standing[index], pole]);
    const lights = lightsOf(context, style, 0.25, [x, z]);
    addFestoons(context, spans, context.random.range(0.4, 0.8), lights, { light: [x, y - 0.8, z], candela: 5 });
};

/** Strings of bulbs closed round `centre` on evenly spaced poles, or coming down to them from `top`. */
export const festoonRing = (
    context: ChunkContext,
    style: FairStyle,
    centre: Vec2,
    { radius, height, top }: { radius: number; height: number; top?: Vec3 },
): void => {
    const [, paint] = fairPaint(context, style.stripes);
    const poles = 7;
    const ties = Array.from({ length: poles }, (_, pole) => {
        const angle = ((pole + 0.5) / poles) * Math.PI * 2;
        const foot: Vec2 = [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius];
        return festoonPole(context, foot, height, paint);
    }).filter((tie): tie is Vec3 => !!tie);
    if (ties.length < 2) return;

    const spans = ties.map((tie, index): [Vec3, Vec3] => [top ?? ties[(index + 1) % ties.length], tie]);
    const light: Vec3 = [centre[0], ties[0][1] - 0.6, centre[1]];
    addFestoons(context, spans, 0.6, lightsOf(context, style, 0.25), { light, candela: 6 });
};

/** Two ranks of poles down a lane, the strings of bulbs crossing from one to the other over it. */
export const festoonLane = (
    context: ChunkContext,
    style: FairStyle,
    { frame, lane }: StallLane,
    height: number,
): void => {
    const [paint] = fairPaint(context, style.stripes);
    const poles = [0.5, ...stallSlots.map((slot) => slot + stallPitch / 2)].map((along, index) =>
        festoonPole(context, frame.point(along, lane + (index % 2 ? 1.8 : -1.8)), height, paint),
    );
    stringFestoons(context, style, poles);
};

/** Whether something `reach` metres across its half stands at `spot` inside the room and off the `trails`. */
const offTheTrails = (context: ChunkContext, trails: Park['trails'], [x, z]: Vec2, reach: number): boolean =>
    Math.min(x, z, context.size - x, context.size - z) > reach + 0.2 &&
    !trails.some((trail) => trail.points.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < reach + 1));

/**
 * The same bench at each of `spots` that no trail runs over, every one of them turned to `focus`. They stand on
 * the walk kept clear round a ride, so they ask only the trails for their ground.
 */
const benchesFacing = (
    context: ChunkContext,
    trails: Park['trails'],
    spots: readonly Vec2[],
    [focusX, focusZ]: Vec2,
): void => {
    const alike = twinsIn(context);
    for (const position of spots) {
        if (!offTheTrails(context, trails, position, 0.8)) continue;

        const pose = { yaw: Math.atan2(focusX - position[0], focusZ - position[1]) };
        context.placement.reserve(rectAround(position, 0.8));
        alike(() => addParkBench(context, { position, turns: 0, pose }, 1.7));
    }
};

/** Benches in a ring `radius` out from the park's hub, all alike, all facing what stands there. */
const benchRing = (context: ChunkContext, { hub, trails }: Park, radius: number): void => {
    const spots = Array.from({ length: 6 }, (_, bench): Vec2 => {
        const angle = (bench / 6) * Math.PI * 2;
        return [hub[0] + Math.cos(angle) * radius, hub[1] + Math.sin(angle) * radius];
    });
    benchesFacing(context, trails, spots, hub);
};

/** A ticket booth at `position`, its window turned to `hub`, if the ground there is free. Returns whether it was. */
export const boothFacing = (
    context: ChunkContext,
    style: FairStyle,
    position: Vec2,
    hub: Vec2,
    lights = lightsOf(context, style),
): boolean => {
    if (!context.placement.claim(rectAround(position, 0.95), { borderMargin: 0.4 })) return false;

    addTicketBooth(
        context,
        { position, turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]) },
        fairPaint(context, style.stripes),
        lights,
    );
    return true;
};

/** The one ticket booth of a ride, at a corner of its ground. */
export const boothAtCorner = (context: ChunkContext, style: FairStyle, centre: Vec2): void => {
    const { random, size } = context;
    const corners = [1.9, size - 1.9].flatMap((x) => [1.9, size - 1.9].map((z): Vec2 => [x, z]));
    random.shuffle(corners).some((corner) => boothFacing(context, style, corner, centre));
};

/** The trades of a fair's stalls, and how often a row takes each. */
const stallTrades = { prizes: 2, darts: 1.3, food: 1, cans: 0.9, fortune: 0.6 } as const satisfies StallTrades;

type StallTrades = Partial<Record<StallKind, number>>;

/** Where the five stalls of a row stand down a lane, and how far apart. */
const stallPitch = 3;
export const stallSlots = [2, 5, 8, 11, 14] as const;

/** How far out from the middle of a lane its stalls and booths stand. */
export const stallReach = 3.35;

/**
 * A row of stalls down one side of a lane, on its higher side or its lower one: one trade the whole length of
 * it, every stall as wide as the next, but where a booth or a side way has taken the ground.
 */
const stallRow = (
    context: ChunkContext,
    style: FairStyle,
    { frame, lane }: StallLane,
    side: 1 | -1,
    trades: StallTrades,
): void => {
    const kind = context.random.weighted<StallKind>(trades);
    const stripe = fairPaint(context, style.stripes);
    for (const [index, slot] of stallSlots.entries()) {
        const placement: PropPlacement = {
            position: frame.point(slot, lane + side * stallReach),
            turns: frame.facingAcross(-side as 1 | -1),
        };
        if (!context.placement.claim(footprintOf(placement, [stallPitch - 0.4, 2.6]), { borderMargin: 0.2 })) continue;

        // Every other stall burns its lamps, which light the ones between.
        const lights = index % 2 ? lightsOf(context, style) : 'dark';
        addStall(context, placement, stallPitch - 0.6, { stripe, kind, lights });
    }
};

/** Both rows of a lane's stalls. */
export const stallRows = (
    context: ChunkContext,
    style: FairStyle,
    lane: StallLane,
    trades: StallTrades = stallTrades,
): void => {
    for (const side of [-1, 1] as const) stallRow(context, style, lane, side, trades);
};

/** A lane running straight through a room from side to side, `lane` across its `frame`, and the ways paved in it. */
export type StallLane = { frame: AxisFrame; lane: number; hub: Vec2; park: Park; ways: ParkLane[] };

/**
 * Lays the lane of a midway: the lane itself and, from each side, one way in between the stalls, straight from
 * that side's opening where it has one. The ground of all of them is kept clear.
 */
export const layStallLane = (context: ChunkContext): StallLane => {
    const { size, random, info } = context;
    const frame = axisFrame(preferredAxis(context));
    const lane = size / 2 + random.range(-0.6, 0.6);
    const hub = frame.point(size / 2, lane);
    context.flatten(frame.rect([0, size], [lane - 4.6, lane + 4.6]));
    context.placement.reserve(frame.rect([0, size], [lane - 1.6, lane + 1.6]));
    const ways: ParkLane[] = [{ from: frame.point(0, lane), to: frame.point(size, lane), halfWidth: 1.7 }];
    for (const [index, side] of frame.acrossSides.entries()) {
        const { shape } = info.edges[side];
        const span = shape.kind === 'open' ? null : openSpanOf(shape);
        const middle = span ? (span[0] + span[1]) / 2 : random.pick(stallSlots);
        const slot = stallSlots.reduce((best, each) =>
            Math.abs(each - middle) < Math.abs(best - middle) ? each : best,
        );
        const edge = index ? size : 0;
        context.placement.reserve(frame.rect([slot - 1.2, slot + 1.2], [Math.min(lane, edge), Math.max(lane, edge)]));
        if (shape.kind !== 'wall')
            ways.push({ from: frame.point(middle, edge), to: frame.point(slot, lane), halfWidth: 1.1 });
    }
    // A door at the lane's end but beside it would open onto the flank of a stall: the end of that row stays empty.
    for (const [index, side] of [frame.startSide, frame.endSide].entries()) {
        const { shape } = info.edges[side];
        const span = shape.kind === 'open' ? null : openSpanOf(shape);
        if (!span || (span[1] > lane - 1 && span[0] < lane + 1)) continue;

        const [end, inside] = index ? [size, size - 1.7] : [0, 1.7];
        const reach: Vec2 = [Math.min(span[0], lane), Math.max(span[1], lane)];
        context.placement.reserve(frame.rect([Math.min(end, inside), Math.max(end, inside)], reach));
        ways.push({ from: frame.point(end, (span[0] + span[1]) / 2), to: frame.point(inside, lane), halfWidth: 1.1 });
    }
    return { frame, lane, hub, ways, park: { hub, trails: [], halfWidth: 1.1, plaza: 0 } };
};

/**
 * The midway: a lane of trampled earth between two rows of stalls, each row one trade from end to end, all
 * soft toys or all balloons waiting for darts, festoons strung across overhead and a ticket booth at the
 * end. Nobody calls out; the wind moves the pennants.
 */
export const midway = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Midway',
    weight: 3,
    build: (context) => {
        const { random } = context;
        const lane = layStallLane(context);
        if (random.chance(0.6)) {
            const [slot, side] = [random.pick([stallSlots[0], stallSlots[4]]), random.pick([-1, 1])];
            boothFacing(context, style, lane.frame.point(slot, lane.lane + side * stallReach), lane.hub);
        }
        stallRows(context, style, lane);
        festoonLane(context, style, lane, 4.2);
        plantPark(context, lane.park, { lanes: lane.ways });
    },
});

/**
 * A carousel standing still in a square of trodden earth, its horses at the tops and bottoms of their
 * strides, festoons running out from it to a ring of poles, and a ring of benches for the parents, all alike.
 */
export const carouselSquare = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Carousel',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2 + random.range(-0.3, 0.3), size / 2 + random.range(-0.3, 0.3)];
        const radius = random.range(3.4, 3.9);
        context.flatten(rectAround(center, radius + 1.5));
        reserveDisc(context, center, radius + 0.2);
        addCarousel(context, center, radius, {
            stripe: fairPaint(context, style.stripes),
            lights: lightsOf(context, style, 0.2),
        });
        const park = layPark(context, center, { plaza: radius + 1.5 });
        railOffRide(context, park, radius + 0.7);
        const top: Vec3 = [center[0], 3.6 + radius * 0.35 + context.groundHeight(center), center[1]];
        festoonRing(context, style, center, { radius: radius + 2.9, height: 3.4, top });
        benchRing(context, park, radius + 2.3);
        boothAtCorner(context, style, center);
        plantPark(context, park);
    },
});

/**
 * A big wheel stopped with its gondolas hanging over the field, a queue of railings doubling back to its
 * boarding step, and its ticket booth shut.
 */
export const bigWheel = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Big wheel',
    weight: 1.5,
    standsTall: true,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const radius = random.range(5, 6.2) - (style.roofed ? 1 : 0);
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
        // Where the years have let the birches in, they keep out of the wheel's turning gondolas.
        if (style.rusted) context.placement.reserve(footprintOf(placement, [radius * 2 + 1.4, 4.4]));
        addFerrisWheel(context, placement, radius, {
            stripe: fairPaint(context, style.stripes),
            lights: lightsOf(context, style, 0.2),
            rusted: style.rusted,
        });
        const front = wheelAcross + facing * 1.5;
        const park = layPark(context, frame.point(size / 2, front + facing * 2));
        // The ride behind a railing with a gate at its front.
        const gate = frame.point(size / 2, front + facing * 1.4);
        fenceRect(context, footprintOf(placement, [radius * 1.2, 4]), 0.9, gate);
        const side = random.pick([-4.2, 4.2]);
        boothFacing(context, style, frame.point(size / 2 + side, front + facing * 2.2), center);
        // Benches in a line for the ones waiting their turn, looking up at it.
        benchesFacing(
            context,
            park.trails,
            [-5, -2.5, 0, 2.5, 5].map((along) => frame.point(size / 2 + along, front + facing * 5.4)),
            center,
        );
        plantPark(context, park);
    },
});

/** A rectangle's corners, in order round it, drawn in by `inset`. */
const cornersOf = (rect: Rect, inset = 0): Vec2[] => [
    [rect.x0 + inset, rect.z0 + inset],
    [rect.x1 - inset, rect.z0 + inset],
    [rect.x1 - inset, rect.z1 - inset],
    [rect.x0 + inset, rect.z1 - inset],
];

/** The colours a neon rink's canopy may be edged in. */
const rinkNeons = ['neonPink', 'neonCyan', 'neonViolet'] as const satisfies readonly MaterialKey[];

/**
 * The lamps of a rink still running: a row along each fascia over the `posts` and, in neon, a line of
 * coloured light round the canopy's edge.
 */
const lightRink = (
    context: ChunkContext,
    style: FairStyle,
    rink: Rect,
    posts: readonly Vec2[],
    [floor, roof]: Vec2,
): void => {
    const { mesh } = context;
    const lights = lightsOf(context, style);
    if (lights === 'dark') return;

    const middle: Vec3 = [(rink.x0 + rink.x1) / 2, roof - 0.6, (rink.z0 + rink.z1) / 2];
    for (const [z, out] of [
        [posts[0][1], -0.12],
        [posts[2][1], 0.12],
    ]) {
        const count = Math.round((rink.x1 - rink.x0) / 0.3);
        const row = Array.from(
            { length: count },
            (_, index): Vec3 => [
                posts[0][0] + ((index + 0.5) * (posts[1][0] - posts[0][0])) / count,
                roof + 0.3,
                z + out,
            ],
        );
        bulbFringe(context, row, 0.04, lights, [middle[0], middle[1], z], 5);
    }
    if (lights !== 'neon') return;

    const edge = cornersOf(rink, 0.05);
    addGlow(context, context.random.pick(rinkNeons), { lightPosition: middle, candela: 6 }, (slot) => {
        edge.forEach(([x, z], index) => {
            const [nextX, nextZ] = edge[(index + 1) % edge.length];
            mesh.tube(slot, [x, roof - 0.08, z], [nextX, roof - 0.08, nextZ], 0.025, 5);
        });
    });
};

/**
 * A dodgem rink over `rink`: a deck at `floor`, rubber round its edge low enough to step over, and posts at
 * its corners holding up a grid of girders at `roof`, with a striped fascia along two sides. A rusted rink
 * has lost its fascia; a lit one carries its lamps (see {@link lightRink}).
 */
const addRink = (
    context: ChunkContext,
    style: FairStyle,
    rink: Rect,
    [floor, roof]: Vec2,
    [post, fascia]: FairStripe,
): void => {
    const { mesh } = context;
    const steel = style.rusted ? 'metalRust' : 'metalPaint';
    mesh.box(style.deck, [rink.x0, -0.2, rink.z0], [rink.x1, floor, rink.z1]);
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
        mesh.box(steel, [x - 0.03, roof - 0.08, rink.z0], [x + 0.03, roof, rink.z1]);
    for (let z = rink.z0; z <= rink.z1 + 0.01; z += depth / Math.round(depth / 1.2))
        mesh.box(steel, [rink.x0, roof - 0.08, z - 0.03], [rink.x1, roof, z + 0.03]);
    if (style.rusted) return;

    for (const z of [posts[0][1], posts[2][1]])
        mesh.box(fascia, [posts[0][0], roof, z - 0.1], [posts[1][0], roof + 0.6, z + 0.1]);
    lightRink(context, style, rink, posts, [floor, roof]);
};

/** What dodgem cars are painted, as a fair keeps them or as the rust has them. */
const dodgemPaints = {
    painted: ['fairRed', 'fairBlue', 'fairYellow', 'fairTeal', 'carSilver', 'carOxblood', 'carMustard', 'carTeal'],
    rusted: ['metalRust', 'metalRust', 'fairYellow', 'carTeal', 'carMustard', 'fairRed', 'fairBlue', 'metalRust'],
} as const satisfies Record<string, readonly MaterialKey[]>;

/** Dodgem cars left where they stopped on the rink, none on top of another. */
const scatterDodgems = (context: ChunkContext, style: FairStyle, rink: Rect, [floor, roof]: Vec2): void => {
    const { random } = context;
    const paints = dodgemPaints[style.rusted ? 'rusted' : 'painted'];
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
        const paint = random.pick(paints);
        addDodgem(context, placement, paint, roof - floor);
        // Sometimes a second car has been nosed into this one's flank, square to it, its bumper against the side.
        if (random.chance(0.25) && cars > 0) {
            const side = random.pick([-1, 1] as const);
            const bump: Vec2 = [side * 1.56, random.range(-0.5, 0.5)];
            const second = random.pick(paints);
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
export const dodgems = (style: FairStyle): Archetype => ({
    zone: style.zone,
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
        addRink(context, style, rink, heights, fairPaint(context, style.stripes));
        scatterDodgems(context, style, rink, heights);
        // Indoors the floor is the ballroom's own, with no paths or planting over it.
        const park = style.roofed ? undefined : layPark(context, frame.point(middle, middle - halfAcross - 1.2));
        fenceRect(context, rink, 0.45, frame.point(middle, middle - halfAcross - 0.45));
        if (park) clearRingAround(context, rink, 1.1, 1.5);
        const corner = frame.point(
            middle + random.pick([-1, 1]) * (halfAlong + 2.9),
            middle + random.pick([-1, 1]) * (halfAcross + 2.9),
        );
        boothFacing(context, style, corner, [middle, middle]);
        // Benches down both sides for the ones waiting for a car, outside the rubber.
        const waiting = [-1, 1].flatMap((side) =>
            [-2.6, 0, 2.6].map((along) => frame.point(middle + along, middle + side * (halfAcross + 2.75))),
        );
        benchesFacing(context, park?.trails ?? [], waiting, [middle, middle]);
        if (park) plantPark(context, park);
    },
});

const compass: readonly Vec2[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

/** Where something was set facing the hub: the ground it was given, and the middle of its front edge, which is where its gate goes. */
type FacedSpot = { rect: Rect; entrance: Vec2 };

/**
 * Sets something with a front on free ground a little way from `hub`, turned to face it, and draws it where
 * the trails leave room: `width` across, `front` clear ahead of it, `back` behind. Where the trails cross
 * every spot near the hub, it looks for a gap between them anywhere in the room, and gives up after that.
 */
export const faceTheHub = (
    context: ChunkContext,
    hub: Vec2,
    { width, front, back }: { width: number; front: number; back: number },
    draw: (placement: PropPlacement) => void,
): FacedSpot | undefined => {
    const { random, size } = context;
    /** Claims the ground for the thing at `position`, its back turned along `[dx, dz]`, and draws it there. */
    const placedAt = (position: Vec2, [dx, dz]: Vec2): FacedSpot | undefined => {
        const centre: Vec2 = [position[0] - dx * (front - back) * 0.5, position[1] - dz * (front - back) * 0.5];
        const along = (front + back) / 2;
        const rect = dx ? rectAround(centre, along, width / 2) : rectAround(centre, width / 2, along);
        if (rect.x0 < 0.6 || rect.z0 < 0.6 || rect.x1 > size - 0.6 || rect.z1 > size - 0.6) return undefined;
        if (!context.placement.claim(rect, { borderMargin: 0.3 })) return undefined;

        context.flatten(rect);
        draw({ position, turns: turnsToward([-dx, -dz]), pose: { yaw: random.range(-0.05, 0.05) } });
        return { rect, entrance: [position[0] - dx * front, position[1] - dz * front] };
    };
    for (let attempt = 0; attempt < 18; attempt++) {
        const [dx, dz] = random.pick(compass);
        const distance = random.range(front + 1.4, front + 3.4);
        const lateral = random.range(-2.5, 2.5);
        const spot = placedAt([hub[0] + dx * distance - dz * lateral, hub[1] + dz * distance + dx * lateral], [dx, dz]);
        if (spot) return spot;
    }
    for (let attempt = 0; attempt < 60; attempt++) {
        const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        const [ox, oz] = [position[0] - hub[0], position[1] - hub[1]];
        const away: Vec2 = Math.abs(ox) > Math.abs(oz) ? [Math.sign(ox), 0] : [0, Math.sign(oz) || 1];
        const spot = placedAt(position, away);
        if (spot) return spot;
    }
    return undefined;
};

/** How far out from a centre piece its ring of clear ground runs, in metres. */
const ringClearance = 1.1;

/**
 * Something too big to stand between the trails, set in the middle of the room before them: `width` across,
 * `front` of clear ground ahead of where it stands and `back` behind, facing a random side. The trails end
 * at it, and a ring of clear ground round it joins them. Returns its ground and the park laid round it, and
 * the point it faces.
 */
export const centrePiece = (
    context: ChunkContext,
    { width, front, back }: { width: number; front: number; back: number },
    draw: (placement: PropPlacement) => void,
): FacedSpot & { park: Park; hub: Vec2 } => {
    const { random, size } = context;
    const facing = random.pick<Vec2>([
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ]);
    const turns = turnsToward(facing);
    const middle: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
    const shift = (front - back) / 2;
    const position: Vec2 = [middle[0] - facing[0] * shift, middle[1] - facing[1] * shift];
    const rect = footprintOf({ position: middle, turns }, [width, front + back]);
    const ring = expandRect(rect, ringClearance);
    context.flatten(expandRect(ring, 0.8));
    context.placement.reserve(rect);
    draw({ position, turns, pose: { yaw: random.range(-0.05, 0.05) } });
    const park = layPark(context, middle);
    for (const [x0, z0, x1, z1] of [
        [ring.x0, ring.z0, ring.x1, ring.z0],
        [ring.x0, ring.z1, ring.x1, ring.z1],
        [ring.x0, ring.z0, ring.x0, ring.z1],
        [ring.x1, ring.z0, ring.x1, ring.z1],
    ])
        context.placement.reserve(rectOf(x0 - 0.8, z0 - 0.8, x1 + 0.8, z1 + 0.8));
    const ahead = (distance: number): Vec2 => [position[0] + facing[0] * distance, position[1] + facing[1] * distance];
    return { rect, entrance: ahead(front), park, hub: ahead(front + ringClearance) };
};

/** The glass a front lets the day through, or none: a strangeness, since a fair is out in the open at dusk. */
const paneGlass = (context: ChunkContext, odds: number) =>
    context.random.chance(odds)
        ? context.random.pick(['backlitMilk', 'backlitPanesWarm', 'backlitDappled'] as const)
        : undefined;

/**
 * A ghost train: a black front with a skull of two rings over the doorway, white ghosts at its sides, rails
 * running out of the doors to a car left on them. Now and then glass lets a sun that is not there shine
 * through two windows in its face.
 */
export const ghostTrain = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Ghost train',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const width = random.range(5.4, 6.6);
        const reach = random.range(2.8, 3.6);
        const panes = paneGlass(context, 0.4);
        const train = centrePiece(context, { width, front: reach + 0.3, back: 1.5 }, (placement) =>
            addGhostTrain(context, placement, {
                width,
                reach,
                // The festoons and the board stay dark where the glass already shines.
                lights: panes ? 'dark' : lightsOf(context, style, 0.25, placement.position),
                stripe: fairPaint(context, style.stripes),
                panes,
            }),
        );
        const { park } = train;
        fenceRect(context, train.rect, 0.5, train.entrance);
        festoonRing(context, style, [size / 2, size / 2], { radius: 6.9, height: 3.8 });
        plantPark(context, park);
    },
});

/**
 * A chair-o-plane: a mast and a striped crown with its chairs on chains swung out where the spin stopped,
 * hanging at head height round a clear walk to the mast.
 */
export const chairSwing = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Swing ride',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radius = random.range(2.8, 3.4);
        context.flatten(rectAround(centre, radius + 1.5));
        reserveDisc(context, centre, radius + 0.4);
        addChairSwing(context, { position: centre, turns: 0 }, radius, {
            stripe: fairPaint(context, style.stripes),
            lights: lightsOf(context, style, 0.2, centre),
        });
        const park = layPark(context, centre, { plaza: radius + 1.7 });
        railOffRide(context, park, radius + 1.1);
        festoonRing(context, style, centre, { radius: 6.8, height: 3.4 });
        benchRing(context, park, radius + 2.7);
        plantPark(context, park);
    },
});

/** Tea cups: a round deck under a striped pagoda, cups on their turntables turned every which way. */
export const teaCups = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Tea cups',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radius = random.range(3.5, 3.9);
        context.flatten(rectAround(centre, radius + 1.3));
        reserveDisc(context, centre, radius + 0.2);
        addTeaCups(context, { position: centre, turns: 0 }, radius, { stripe: fairPaint(context, style.stripes) });
        const park = layPark(context, centre, { plaza: radius + 1.4 });
        railOffRide(context, park, radius + 0.7);
        benchRing(context, park, radius + 2.3);
        boothAtCorner(context, style, centre);
        plantPark(context, park);
    },
});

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
export const mirrorHall = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Hall of mirrors',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.flatten(rectAround(hub, 6));
        const radius = random.range(3.6, 4.6);
        const park = layPark(context, hub, { plaza: radius + 1 });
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
        if (claimAcrossWays(context, rectAround(hub, 0.7)))
            addMirrorScreen(
                context,
                { position: hub, turns: randomTurns(random) },
                { width: 1.5, height: 2.4, kind: random.pick(['bulge', 'pinch', 'waves'] as const) },
            );
        canvasRing(context, hub, radius + 2.1);
        plantPark(context, park);
    },
});

/**
 * A haunted house: a gabled front of rotted boards with a turret at one corner, a door ajar in the black, a
 * window boarded and others dark, a fence round its garden. At times its panes shine, as if with the day
 * behind them; and now and then the whole front has gone soft and slides.
 */
export const hauntedHouse = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Haunted house',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        const width = random.range(6.4, 8);
        const panes = paneGlass(context, 0.4);
        const house = centrePiece(context, { width: width + 0.6, front: 1.8, back: 3 }, (placement) =>
            addHauntedHouse(
                context,
                { ...placement, ...(random.chance(0.2) ? { decay: randomPropDecay(random) } : {}) },
                { width, lights: panes ? 'dark' : lightsOf(context, style, 0.6, placement.position), panes },
            ),
        );
        const { park, hub } = house;
        fenceRect(context, house.rect, 0.5, house.entrance);
        boothAtCorner(context, style, hub);
        plantPark(context, park);
    },
});

/**
 * A sideshow alley: a lane where nothing is won with a throw. A row all of coconuts on their cups, or of hoopla
 * pegs, or of tin ducks, a high striker with its bell at one end and a popcorn cart at the other.
 */
export const sideshowAlley = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Sideshow alley',
    weight: 2,
    build: (context) => {
        const { random } = context;
        const lane = layStallLane(context);
        const stripe = fairPaint(context, style.stripes);
        const [first, last] = random.shuffle([stallSlots[0], stallSlots[4]]);
        const facing = (at: Vec2) => turnsToward([lane.hub[0] - at[0], lane.hub[1] - at[1]]);
        const striker = lane.frame.point(first, lane.lane + random.pick([-2.8, 2.8]));
        if (context.placement.claim(rectAround(striker, 1.2)))
            addStrongman(context, { position: striker, turns: facing(striker) }, { stripe });
        const cart = lane.frame.point(last, lane.lane + random.pick([-2.8, 2.8]));
        if (context.placement.claim(rectAround(cart, 1.1)))
            addPopcornCart(
                context,
                { position: cart, turns: facing(cart) },
                { stripe, lights: lightsOf(context, style, 0.3, cart) },
            );
        stallRows(context, style, lane, { coconuts: 2, hoopla: 1.6, shooting: 1.6 });
        festoonLane(context, style, lane, 4);
        plantPark(context, lane.park, { lanes: lane.ways });
    },
});

/**
 * Four round tents of striped canvas, all alike, pitched at the corners of a trodden ring with their dark doors
 * turned to its middle, where a king pole stands with a string of bulbs out to the peak of each.
 */
export const tentCamp = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Tent camp',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2, size / 2];
        context.flatten(rectAround(hub, 7));
        const pole = festoonPole(context, hub, 5.4, fairPaint(context, style.stripes)[0]);
        const canvas = random.pick(tentCanvases);
        const radius = random.range(2, 2.5);
        const alike = twinsIn(context);
        const strings: [Vec3, Vec3][] = [];
        const tents = [-1, 1].flatMap((x) => [-1, 1].map((z): Vec2 => [hub[0] + x * 4.7, hub[1] + z * 4.7]));
        for (const position of tents) {
            if (!context.placement.claim(rectAround(position, radius))) continue;

            const pose = { yaw: Math.atan2(hub[0] - position[0], hub[1] - position[1]) };
            alike(() => addCircusTent(context, { position, turns: 0, pose }, radius, { canvas }));
            const peak: Vec3 = [position[0], context.groundHeight(position) + 3, position[1]];
            if (pole) strings.push([pole, peak]);
        }
        const light: Vec3 = [hub[0], context.groundHeight(hub) + 3.4, hub[1]];
        addFestoons(context, strings, 0.5, lightsOf(context, style, 0.3), { light, candela: 5 });
        plantPark(context, layPark(context, hub, { plaza: 2.6 }));
    },
});

const tentCanvases = [
    ['fairCanvasRed', 'fairCanvas'],
    ['fairCanvasBlue', 'fairCanvas'],
    ['fairCanvasBlue', 'fairCanvasRed'],
] as const satisfies readonly FairStripe[];

/** A helter-skelter: a striped tower with a mat winding down it, a booth at its foot, festoons from its top to poles round it. */
export const helterSkelter = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Helter-skelter',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.flatten(rectAround(centre, 3.2));
        reserveDisc(context, centre, 2.2);
        const height = random.range(6, 8);
        const stripe = fairPaint(context, style.stripes);
        addHelterSkelter(context, { position: centre, turns: randomTurns(random) }, { height, stripe });
        const park = layPark(context, centre, { plaza: 3.6 });
        railOffRide(context, park, 2.9);
        const top: Vec3 = [centre[0], height + context.groundHeight(centre) + 0.4, centre[1]];
        festoonRing(context, style, centre, { radius: 6, height: 3.2, top });
        boothAtCorner(context, style, centre);
        plantPark(context, park);
    },
});

/**
 * The dream of a carousel: horses on their brass poles standing in a ring with no deck and no canopy, round
 * the gap where the ride was, every one the same but one, which the dream has slumped, wrung or doubled.
 */
export const horseRing = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Ring of horses',
    weight: 0.8,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2 + random.range(-0.8, 0.8)];
        const radius = random.range(3.4, 4.4);
        context.flatten(rectAround(hub, 5));
        // The horses stand before the paths are laid, which end at them.
        const horses = 8;
        const wrong = random.integer(0, horses - 1);
        const alike = twinsIn(context);
        const first = random.range(0, Math.PI * 2);
        const coat = random.pick(['fairCream', 'plasticWhite', 'fairBone'] as const);
        const saddle = random.pick(['gold', 'velvet', 'fairBlue'] as const);
        for (let index = 0; index < horses; index++) {
            const angle = first + (index / horses) * Math.PI * 2;
            const position: Vec2 = [hub[0] + Math.cos(angle) * radius, hub[1] + Math.sin(angle) * radius];
            if (!context.placement.claim(rectAround(position, 0.6))) continue;

            const pose = { yaw: -angle - Math.PI / 2 };
            const decay = index === wrong ? { decay: randomPropDecay(random, 7) } : {};
            alike(() => addPoleHorse(context, { position, turns: 0, pose, ...decay }, { coat, saddle, fine: false }));
        }
        const park = layPark(context, hub, { plaza: radius + 1.2 });
        festoonRing(context, style, hub, { radius: 6.8, height: 3.8 });
        plantPark(context, park);
    },
});

/**
 * The fair's plaza: a wide round of paving where the paths meet, a fountain, a clock or a bandstand in the middle of
 * it, benches facing in and festoons strung round, beds of soil in the wedges between the paths.
 */
const parkPlaza: Archetype = {
    zone: 'fair',
    label: 'Fair plaza',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const radius = random.range(4.4, 5.2);
        const park = layPark(context, hub, { halfWidth: 1.25, plaza: radius });
        const stripe = fairPaint(context, fairStripes);
        const feature = random.weighted({ fountain: 3, clock: 2, bandstand: 2 });
        if (feature === 'fountain') addFountain(context, hub, 2.1);
        else if (feature === 'clock') addClockTower(context, { position: hub, turns: 0 }, stripe);
        else addBandstand(context, { position: hub, turns: 0 }, 2.4, stripe);
        reserveDisc(context, hub, feature === 'bandstand' ? 2.8 : 2.2);
        benchRing(context, park, radius - 0.9);
        festoonRing(context, abandonedFair, hub, { radius: radius + 0.8, height: 3.8 });
        plantPark(context, park, { beds: [3, 5] });
    },
};

/**
 * A lakeside promenade: a pond with a railing round its edge, a path paved round it between kerbs, a footbridge
 * across its short way, benches facing the water and beds behind them.
 */
const lakeside: Archetype = {
    zone: 'fair',
    label: 'Lakeside promenade',
    weight: 1.6,
    build: (context) => {
        const { size, random, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const park = layPark(context, hub);
        // The lake takes a quarter of the ground between the paths, as many as it takes to find one free.
        let lake = false;
        const quarters = [-1, 1].flatMap((sx) => [-1, 1].map((sz): Vec2 => [sx, sz]));
        for (let attempt = 0; attempt < 24; attempt++) {
            const [sx, sz] = random.pick(quarters);
            const shrink = Math.min(0.7, attempt * 0.04);
            const radii: Vec2 = [random.range(2.2, 3) - shrink, random.range(1.5, 1.9) - shrink * 0.5];
            const centre: Vec2 = [hub[0] + sx * random.range(3.6, 5.4), hub[1] + sz * random.range(3.6, 5.4)];
            const turn = random.pick([0, Math.PI / 2]);
            if (standsOverADrop(context, rectAround(centre, radii[0] + 1.1))) continue;
            if (!placement.claim(rectAround(centre, radii[0] + 0.3), { borderMargin: 0.5 })) continue;

            context.flatten(rectAround(centre, radii[0] + 2.4));
            const outline = ragged(context, centre, radii, { turn, rough: 0.07, corners: 24 });
            addRockPool(context, outline, { depth: 0.35, rim: 'coping', water: 'darkWater', bed: 'gravel' });
            const across: Vec2 = turn ? [1, 0] : [0, 1];
            const landings = [-1, 1].map(
                (end): Vec2 => [
                    centre[0] + across[0] * end * (radii[1] + 0.5),
                    centre[1] + across[1] * end * (radii[1] + 0.5),
                ],
            );
            paveShore(context, park, outline, centre, [0.7, 2], landings);
            addFootbridge(context, centre, across, radii[1] * 2 + 2.2);
            const seats = Array.from({ length: 6 }, (_, seat): Vec2 => {
                // None at a quarter turn, where the footbridge comes ashore.
                const angle = (seat / 6) * Math.PI * 2;
                const [along, off] = [Math.cos(angle) * (radii[0] + 2), Math.sin(angle) * (radii[1] + 2)];
                return turn ? [centre[0] + off, centre[1] + along] : [centre[0] + along, centre[1] + off];
            });
            benchesFacing(context, park.trails, seats, centre);
            lake = true;
            break;
        }
        plantPark(context, park, { beds: [2, 4], pond: lake ? 0 : 0.8 });
    },
};

/** How near a border level water keeps from where the land there falls or climbs away, and how far it may do so. */
const levelShore = { from: 2.5, most: 1.4 } as const;

/** Whether `rect` lies by a border the land falls or climbs away to, where nothing level can stand. */
const standsOverADrop = (context: ChunkContext, { x0, z0, x1, z1 }: Rect): boolean => {
    const { size } = context;
    const { from, most } = levelShore;
    const xs = [x0 < from ? 0 : x0, (x0 + x1) / 2, x1 > size - from ? size : x1];
    const zs = [z0 < from ? 0 : z0, (z0 + z1) / 2, z1 > size - from ? size : z1];
    return xs.some((x) =>
        zs.some((z) => (x % size === 0 || z % size === 0) && Math.abs(context.groundHeight([x, z])) > most),
    );
};

/**
 * The fair's gate: a line of railings across the ground with turnstiles in it, a ticket booth either side, an arch
 * of painted poles and festoons over the way in, and the park's paths beginning beyond.
 */
const parkGate: Archetype = {
    zone: 'fair',
    label: 'Fair gate',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const line = size / 2 + random.range(-1.5, 1.5);
        const inside = random.pick([-1, 1] as const);
        const hub = frame.point(size / 2, line + inside * 4.2);
        const park = layPark(context, hub, { halfWidth: 1.25 });
        const stripe = fairPaint(context, fairStripes);
        fencePath(context, [frame.point(0.8, line), frame.point(size / 2 - 3.2, line)], {});
        fencePath(context, [frame.point(size / 2 + 3.2, line), frame.point(size - 0.8, line)], {});
        for (const along of [-1.5, 0, 1.5]) {
            const position = frame.point(size / 2 + along, line);
            if (context.placement.claim(rectAround(position, 0.75)))
                addTurnstile(context, { position, turns: frame.facingAcross(inside) });
        }
        for (const side of [-1, 1]) {
            const booth = frame.point(size / 2 + side * 3.4, line - inside * 1.1);
            boothFacing(context, abandonedFair, booth, frame.point(size / 2 + side * 3.4, line - inside * 5));
        }
        const poles = [-1, 1].map((side) =>
            festoonPole(context, frame.point(size / 2 + side * 3, line - inside * 0.2), 4.4, stripe[0]),
        );
        stringFestoons(context, abandonedFair, poles);
        plantPark(context, park, { beds: [2, 3] });
    },
};

export const fairArchetypes = {
    midway: midway(abandonedFair),
    carouselSquare: carouselSquare(abandonedFair),
    bigWheel: bigWheel(abandonedFair),
    dodgems: dodgems(abandonedFair),
    ghostTrain: ghostTrain(abandonedFair),
    chairSwing: chairSwing(abandonedFair),
    teaCups: teaCups(abandonedFair),
    mirrorHall: mirrorHall(abandonedFair),
    hauntedHouse: hauntedHouse(abandonedFair),
    sideshowAlley: sideshowAlley(abandonedFair),
    tentCamp: tentCamp(abandonedFair),
    helterSkelter: helterSkelter(abandonedFair),
    horseRing: horseRing(abandonedFair),
    parkPlaza,
    lakeside,
    parkGate,
} satisfies Record<string, Archetype>;
