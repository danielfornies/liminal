import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addBulb } from '../../construction/elements/lighting';
import { addPathGuard } from '../../construction/elements/organic';
import { addRampFlight } from '../../construction/elements/ramps';
import { addParkedCar } from '../../construction/props/car';
import { addBollard, addTrafficCones } from '../../construction/props/cityProps';
import { addSpeedHump } from '../../construction/props/parkingProps';
import { buildInteriorWall } from '../../construction/walls';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { addTubesAround, bayRow, bayWidth, deckLamps, deckLitter, laneArrow, paint } from './parking';
import { type AxisFrame, axisFrame, nudged, preferredAxis, randomTurns } from './recipes';

/**
 * A bay hall: an island of bays back to back, ten metres deep, a lane either side of it, every bay drawn in
 * paint and many of them taken.
 */
const bayHall: Archetype = {
    zone: 'parking',
    label: 'Bay hall',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const taken = random.range(0.3, 0.75);
        const count = 5;
        const start = (size - bayWidth * count) / 2;
        const middle = size / 2;
        bayRow(context, frame, { across: [3, middle - 0.1], nose: 1 }, start, taken, count);
        bayRow(context, frame, { across: [middle + 0.1, size - 3], nose: -1 }, start, taken, count);
        for (const lane of [1.5, size - 1.5]) {
            for (let along = 1; along < size - 1; along += 3)
                paint(context, frame.rect([along, along + 1.5], [lane - 0.05, lane + 0.05]));
            laneArrow(context, frame, size * 0.3, lane);
            laneArrow(context, frame, size * 0.75, lane);
        }
        deckLitter(context, 0.2);
        deckLamps(context, frame, 4);
    },
};

const parallelBayLength = 5;

/** Bays along a wall lengthwise, lines across them and a car in some, a lane's width left clear beside them. */
const parallelBays = (context: ChunkContext, frame: AxisFrame, across: number, taken: number): void => {
    const { size, random } = context;
    const count = Math.floor((size - 0.6) / parallelBayLength);
    const start = (size - count * parallelBayLength) / 2;
    paint(context, frame.rect([start, start + count * parallelBayLength], [across - 1.15, across - 1.05]));
    for (let index = 0; index <= count; index++) {
        const along = start + index * parallelBayLength;
        paint(context, frame.rect([along - 0.05, along + 0.05], [across - 1.15, across + 1.15]));
    }
    for (let index = 0; index < count; index++) {
        const centre = start + (index + 0.5) * parallelBayLength;
        if (!random.chance(taken)) continue;

        const footprint = frame.rect([centre - 2.35, centre + 2.35], [across - 1.05, across + 1.05]);
        if (context.placement.claim(footprint, { borderMargin: 0.1, ignoreOpenEdges: true }))
            addParkedCar(
                context,
                nudged(
                    random,
                    { position: frame.point(centre, across), turns: frame.facingAlong(random.chance(0.5) ? 1 : -1) },
                    0.05,
                    0.08,
                ),
                random,
            );
    }
};

/** A drive lane four metres wide between two long walls with a gap at their middle, bays and plant behind them. */
const driveTunnel: Archetype = {
    zone: 'parking',
    label: 'Drive tunnel',
    takesStairs: false,
    weight: 2.4,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const gap = { start: middle - 1.8, end: middle + 1.8, height: 2.3 };
        for (const across of [middle - 2.1, middle + 2.1]) {
            const [from, to] = [frame.point(0, across), frame.point(size, across)];
            buildInteriorWall(context, from, to, {
                thickness: 0.3,
                openings: [gap],
                finish: { lower: 'garageConcrete', upper: 'garageConcrete', wainscotHeight: 1.2 },
            });
            context.placement.reserve(frame.rect([0, size], [across - 0.3, across + 0.3]));
        }
        for (let along = 0.8; along < size - 1; along += 2)
            paint(context, frame.rect([along, along + 1], [middle - 0.06, middle + 0.06]));
        for (const side of [-1, 1]) {
            paint(
                context,
                frame.rect([0, size], [middle + side * 1.65 - 0.05, middle + side * 1.65 + 0.05]),
                'roadPaint',
            );
        }
        laneArrow(context, frame, size * 0.25, middle + 0.9);
        laneArrow(context, frame, size * 0.75, middle + 0.9);
        const hump = random.range(3, size - 3);
        if (random.chance(0.4))
            addSpeedHump(context, { position: frame.point(hump, middle), turns: frame.facingAlong(1) }, 3.4);
        if (random.chance(0.5)) {
            const position = frame.point(random.range(2, size - 2), middle + random.pick([-1.6, 1.6]));
            if (context.placement.claim(rectAround(position, 0.5))) addBollard(context, { position, turns: 0 });
        }
        const taken = random.range(0.2, 0.65);
        for (const across of [1.4, size - 1.4]) parallelBays(context, frame, across, taken);
        if (random.chance(0.3)) {
            const position = frame.point(random.range(2, size - 2), middle + random.range(-1, 1));
            if (context.placement.claim(rectAround(position, 0.9)))
                addTrafficCones(context, { position, turns: randomTurns(random) });
        }
        deckLamps(context, frame, 4);
    },
};

/** The corners of a square ring round the middle, clockwise from the north-west. */
const ringCorners = (centre: Vec2, half: number): Vec2[] => [
    [centre[0] - half, centre[1] - half],
    [centre[0] + half, centre[1] - half],
    [centre[0] + half, centre[1] + half],
    [centre[0] - half, centre[1] + half],
];

const sideOfRing: Record<Side, number> = { n: 0, e: 1, s: 2, w: 3 };
const modulo = (value: number, by: number): number => ((value % by) + by) % by;

const wellReach = 6.5;
const wellBand = 3.1;
const wellFlights = 5;

/**
 * Lays the ramp round a square well: a landing at each corner it passes, a flight down between each. It
 * starts at `start`, a corner, and winds `direction` (1 clockwise, -1 the other way) to `depth` below.
 */
const layRamp = (context: ChunkContext, centre: Vec2, start: number, direction: number, depth: number): void => {
    const corners = ringCorners(centre, wellReach - wellBand / 2);
    const cornerAt = (step: number): Vec2 => corners[modulo(start + direction * step, 4)];
    const drop = depth / wellFlights;
    const material = 'garageConcrete';
    for (let step = 0; step <= wellFlights; step++) {
        const [x, z] = cornerAt(step);
        const level = -step * drop;
        addRampFlight(context, {
            from: [x - wellBand / 2, z],
            to: [x + wellBand / 2, z],
            halfWidth: wellBand / 2,
            heights: [level, level],
            material,
        });
    }
    for (let step = 0; step < wellFlights; step++) {
        const [from, to] = [cornerAt(step), cornerAt(step + 1)];
        const [ux, uz] = [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])];
        addRampFlight(context, {
            from: [from[0] + (ux * wellBand) / 2, from[1] + (uz * wellBand) / 2],
            to: [to[0] - (ux * wellBand) / 2, to[1] - (uz * wellBand) / 2],
            halfWidth: wellBand / 2,
            heights: [-step * drop, -(step + 1) * drop],
            material,
        });
    }
};

/** A parapet round the well's rim, open over the landing at its top corner. */
const guardRim = (context: ChunkContext, pit: Rect, corner: number): void => {
    const rim: Vec2[] = [
        [pit.x0, pit.z0],
        [pit.x1, pit.z0],
        [pit.x1, pit.z1],
        [pit.x0, pit.z1],
    ];
    const [side, perimeter] = [wellReach * 2, wellReach * 8];
    const at = corner * side;
    const gaps: Vec2[] =
        at === 0
            ? [
                  [0, wellBand],
                  [perimeter - wellBand, perimeter],
              ]
            : [[at - wellBand, at + wellBand]];
    addPathGuard(context, rim, 0, { closed: true, style: 'parapet', material: 'garageConcrete', gaps });
};

/**
 * A square well with a ramp winding down it round a block of concrete, five flights between landings at the
 * corners, as the ramps of an underground car park wind from level to level. Its foot opens onto the storey
 * below through a passage; with nowhere below to reach, it ends on a floor of its own.
 */
const rampWell: Archetype = {
    zone: 'parking',
    label: 'Ramp well',
    weight: 0,
    descender: { weight: 2, drops: [4.5, 4.5] },
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const wall = 'garageConcrete';
        const pit = rectAround(centre, wellReach);
        const { depth, descent } = addDescendingShaft(context, pit, { fallback: 4.5, wall, floor: wall, height: 2.25 });
        const direction = random.pick([1, -1]);
        // The last flight ends at the foot of the second flight's side, so the way to the passage runs under
        // the second flight, more than two metres clear of it.
        const lastSide = descent ? sideOfRing[descent.side] : random.integer(0, 3);
        const start = modulo(lastSide - direction + (direction > 0 ? 0 : 1), 4);
        layRamp(context, centre, start, direction, depth);
        guardRim(context, pit, start);
        const core = rectAround(centre, wellReach - wellBand - 0.05);
        context.mesh.box(wall, [core.x0, -depth, core.z0], [core.x1, context.ceilingHeight, core.z1]);
        context.addBoxCollider(core, { bottom: -depth - 1, top: context.ceilingHeight });
        const faces: Vec2[] = [
            [centre[0], core.z0 - 0.12],
            [core.x1 + 0.12, centre[1]],
            [centre[0], core.z1 + 0.12],
            [core.x0 - 0.12, centre[1]],
        ];
        faces.forEach(([x, z], face) => {
            addBulb(context, [x, -depth * (0.2 + face * 0.25) + 1.9, z], { material: 'sodium', candela: 6 });
        });
        addTubesAround(context, centre, wellReach + 0.6);
    },
};

export const parkingLevelArchetypes = { bayHall, driveTunnel, rampWell } satisfies Record<string, Archetype>;
