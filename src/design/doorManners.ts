import { lerp } from '../shared/math';
import { recordOf, typedKeys } from '../shared/objects';
import { type DoorManner, type DoorMotion, doorMotions } from '../types/doors';
import type { Vec2 } from '../types/geometry';

/** How fast a leaf goes along its way: its speed, against any other point's, at each share of the way gone. */
type Pace = readonly Vec2[];

const paces = {
    /** Pushed by a hand: it takes a moment to give, goes easily, and drifts to its stop. */
    pushed: [
        [0, 0.35],
        [0.08, 1.1],
        [0.35, 1.25],
        [0.7, 0.8],
        [1, 0.22],
    ],
    /** Drawn shut by a hand, which still has hold of it as it meets its frame. */
    drawn: [
        [0, 0.3],
        [0.2, 1],
        [0.6, 1.15],
        [0.9, 0.85],
        [1, 0.75],
    ],
    /** Pushed against a closer on its head, which gives way slowly. */
    againstCloser: [
        [0, 0.25],
        [0.12, 1],
        [0.5, 1],
        [0.85, 0.6],
        [1, 0.18],
    ],
    /** Swept shut by its closer, checked just short of the frame, and then thrown home. */
    closer: [
        [0, 0.5],
        [0.25, 1.1],
        [0.72, 1],
        [0.84, 0.34],
        [0.93, 0.42],
        [1, 1.9],
    ],
    /** On sprung hinges: flung open at a touch, and back again. */
    flung: [
        [0, 0.7],
        [0.15, 1.5],
        [0.6, 1],
        [1, 0.3],
    ],
    sprungBack: [
        [0, 0.35],
        [0.4, 1.2],
        [1, 1.3],
    ],
    /** On old hinges that catch: it starts, sticks, gives, and sticks once more. */
    sticking: [
        [0, 0.25],
        [0.04, 0.9],
        [0.09, 0.14],
        [0.17, 0.85],
        [0.42, 1.2],
        [0.56, 0.45],
        [0.7, 0.95],
        [1, 0.2],
    ],
    dragged: [
        [0, 0.25],
        [0.1, 0.9],
        [0.3, 0.5],
        [0.5, 1.1],
        [0.8, 0.9],
        [0.92, 0.4],
        [1, 0.8],
    ],
    /** So heavy that it must first be got moving, and then can hardly be stopped. */
    ponderous: [
        [0, 0.1],
        [0.12, 0.45],
        [0.5, 1.1],
        [0.85, 1],
        [1, 0.15],
    ],
    ponderousShut: [
        [0, 0.1],
        [0.15, 0.5],
        [0.6, 1.15],
        [1, 0.9],
    ],
    /** Moving by itself, as nothing with any weight does. */
    floating: [
        [0, 0.3],
        [0.5, 1],
        [1, 0.3],
    ],
    /** Driven by a motor, or run along a track: up to its pace, along at it, and down again at the end. */
    driven: [
        [0, 0.3],
        [0.12, 1],
        [0.86, 1],
        [1, 0.35],
    ],
    /** Stone let down through stone: it breaks loose, catches and grinds on. */
    grinding: [
        [0, 0.15],
        [0.05, 0.9],
        [0.09, 0.3],
        [0.2, 1.05],
        [0.9, 1],
        [1, 0.25],
    ],
} as const satisfies Record<string, Pace>;

type PaceName = keyof typeof paces;

/**
 * How something springs back off what it met: `reach` metres at the free edge of the leaf, `rate` times a second,
 * stilling the sooner the greater its `stilling`.
 */
export type Bounce = { reach: number; rate: number; stilling: number };

/**
 * How a kind of door moves:
 *
 * - `work`: seconds a hand takes to work its handle all the way, or a lock to draw its bolts;
 * - `seconds`: how long its leaf takes to open on its hinges, and to shut;
 * - `paces`: how its weight and its hinges show on the way open, and on the way shut;
 * - `shut`, `rest`: how it springs back off its frame, and off its stop when flung wide;
 * - `shudder`: how far it shakes as it goes, in metres, and how many times on its way;
 * - `bolted`: bolts hold it, however it opens, and are drawn before it moves.
 */
type MannerOfMoving = {
    work: number;
    seconds: Vec2;
    paces: readonly [PaceName, PaceName];
    shut: Bounce;
    rest: Bounce;
    shudder?: { reach: number; shakes: number };
    bolted?: true;
};

const still: Bounce = { reach: 0, rate: 1, stilling: 60 };

export const doorManners = {
    panel: {
        work: 0.22,
        seconds: [1.15, 1],
        paces: ['pushed', 'drawn'],
        shut: { reach: 0.005, rate: 7, stilling: 9 },
        rest: { reach: 0.025, rate: 1.6, stilling: 4 },
    },
    grand: {
        work: 0.24,
        seconds: [1.5, 1.35],
        paces: ['pushed', 'drawn'],
        shut: { reach: 0.004, rate: 7, stilling: 9 },
        rest: { reach: 0.02, rate: 1.4, stilling: 4 },
    },
    flush: {
        work: 0.2,
        seconds: [1, 0.95],
        paces: ['pushed', 'drawn'],
        shut: { reach: 0.005, rate: 8, stilling: 9 },
        rest: { reach: 0.03, rate: 1.8, stilling: 4 },
    },
    glass: {
        work: 0.12,
        seconds: [1.1, 1.3],
        paces: ['flung', 'sprungBack'],
        shut: { reach: 0.02, rate: 1.8, stilling: 3.6 },
        rest: { reach: 0.05, rate: 1.1, stilling: 2.6 },
    },
    metal: {
        work: 0.14,
        seconds: [1.2, 1.9],
        paces: ['againstCloser', 'closer'],
        shut: { reach: 0.006, rate: 9, stilling: 10 },
        rest: { reach: 0.02, rate: 2, stilling: 5 },
    },
    sauna: {
        work: 0.14,
        seconds: [0.9, 0.85],
        paces: ['pushed', 'sprungBack'],
        shut: { reach: 0.012, rate: 6, stilling: 7 },
        rest: { reach: 0.04, rate: 1.8, stilling: 3.5 },
    },
    gate: {
        work: 0.3,
        seconds: [1.5, 1.35],
        paces: ['pushed', 'sprungBack'],
        shut: { reach: 0.022, rate: 5, stilling: 4.5 },
        rest: { reach: 0.05, rate: 1.5, stilling: 2.4 },
        shudder: { reach: 0.005, shakes: 9 },
    },
    dream: { work: 0.35, seconds: [2.1, 2.3], paces: ['floating', 'floating'], shut: still, rest: still },
    blast: {
        work: 0.65,
        seconds: [3.1, 2.9],
        paces: ['driven', 'driven'],
        shut: { reach: 0.003, rate: 11, stilling: 8 },
        rest: { reach: 0.004, rate: 9, stilling: 8 },
        shudder: { reach: 0.0012, shakes: 45 },
        bolted: true,
    },
    boarded: {
        work: 0.18,
        seconds: [1.45, 1.3],
        paces: ['pushed', 'drawn'],
        shut: { reach: 0.005, rate: 6, stilling: 8 },
        rest: { reach: 0.02, rate: 1.4, stilling: 4 },
    },
    bronze: {
        work: 0.4,
        seconds: [2.3, 2.1],
        paces: ['ponderous', 'ponderousShut'],
        shut: { reach: 0.003, rate: 8, stilling: 8 },
        rest: { reach: 0.012, rate: 1.1, stilling: 4 },
    },
    plank: {
        work: 0.28,
        seconds: [1.45, 1.3],
        paces: ['sticking', 'dragged'],
        shut: { reach: 0.012, rate: 6, stilling: 7 },
        rest: { reach: 0.03, rate: 1.5, stilling: 3 },
    },
    paling: {
        work: 0.26,
        seconds: [1.2, 1.05],
        paces: ['sticking', 'sprungBack'],
        shut: { reach: 0.03, rate: 4.5, stilling: 4 },
        rest: { reach: 0.07, rate: 1.7, stilling: 2.4 },
        shudder: { reach: 0.007, shakes: 6 },
    },
    security: {
        work: 0.5,
        seconds: [1.4, 1.7],
        paces: ['againstCloser', 'closer'],
        shut: { reach: 0.004, rate: 10, stilling: 10 },
        rest: { reach: 0.015, rate: 2, stilling: 5 },
        bolted: true,
    },
    porthole: {
        work: 0.08,
        seconds: [0.95, 1.05],
        paces: ['flung', 'sprungBack'],
        shut: { reach: 0.09, rate: 1.15, stilling: 2.2 },
        rest: { reach: 0.05, rate: 1.2, stilling: 2.4 },
    },
    padded: {
        work: 0.14,
        seconds: [1.25, 1.35],
        paces: ['flung', 'sprungBack'],
        shut: { reach: 0.06, rate: 1, stilling: 2.4 },
        rest: { reach: 0.04, rate: 1, stilling: 2.6 },
    },
    oak: {
        work: 0.42,
        seconds: [2.3, 2.1],
        paces: ['sticking', 'ponderousShut'],
        shut: { reach: 0.003, rate: 6, stilling: 7 },
        rest: { reach: 0.012, rate: 1.1, stilling: 4 },
    },
    stall: {
        work: 0.12,
        seconds: [0.75, 0.7],
        paces: ['flung', 'sprungBack'],
        shut: { reach: 0.025, rate: 6, stilling: 5 },
        rest: { reach: 0.06, rate: 2, stilling: 3 },
    },
    shutter: { work: 0.2, seconds: [1.6, 1.4], paces: ['driven', 'driven'], shut: still, rest: still },
    lift: { work: 0.2, seconds: [1.8, 1.8], paces: ['driven', 'driven'], shut: still, rest: still },
} as const satisfies Record<DoorManner, MannerOfMoving>;

/** What the way a door opens makes of that: a leaf in a track or a slot goes by those, not by its hinges. */
const hidden = {
    slide: {
        pace: 'driven',
        stretch: 0.85,
        shut: { reach: 0.01, rate: 5, stilling: 8 },
        rest: { reach: 0.012, rate: 4, stilling: 7 },
        shudder: { reach: 0.0008, shakes: 20 },
    },
    sink: { pace: 'grinding', stretch: 1.8, shut: still, rest: still, shudder: { reach: 0.002, shakes: 30 } },
} as const satisfies Record<
    Exclude<DoorMotion, 'swing'>,
    { pace: PaceName; stretch: number; shut: Bounce; rest: Bounce; shudder: MannerOfMoving['shudder'] }
>;

/** How many steps a pace is measured in. */
const steps = 200;

/** A pace as the leaf keeps it, so that the whole way takes 1: how fast it goes, and how long is left. */
type Measured = { speedAt: (gone: number) => number; leftAt: (gone: number) => number };

const measured = (pace: Pace): Measured => {
    const rawAt = (gone: number): number => {
        const next = Math.max(
            1,
            pace.findIndex(([share]) => share >= gone),
        );
        const [[from, slower], [to, faster]] = [pace[next - 1], pace[next]];
        return lerp(slower, faster, (gone - from) / (to - from));
    };
    const spent = Array.from({ length: steps }, (_, step) => 1 / (steps * rawAt((step + 0.5) / steps)));
    const whole = spent.reduce((sum, each) => sum + each, 0);
    return {
        speedAt: (gone) => rawAt(gone) * whole,
        leftAt: (gone) => spent.slice(Math.floor(gone * steps)).reduce((sum, each) => sum + each, 0) / whole,
    };
};

const measuredPaces = Object.fromEntries(Object.entries(paces).map(([name, pace]) => [name, measured(pace)])) as Record<
    PaceName,
    Measured
>;

/** How a leaf goes one way: `seconds` for the whole of it, at the `speedAt` each share gone, with `leftAt` of it to go. */
export type Way = Measured & { seconds: number };

/** How a door of this manner, opening this way, moves. */
export type Moving = Pick<MannerOfMoving, 'work' | 'shut' | 'rest' | 'shudder'> & {
    opening: Way;
    closing: Way;
    /** Whether something must let go of a shut leaf before it moves: a latch on hinges, or bolts. */
    isHeld: boolean;
};

const workedOut = (manner: DoorManner, motion: DoorMotion): Moving => {
    const own: MannerOfMoving = doorManners[manner];
    const { work, seconds, bolted = false } = own;
    if (motion === 'swing') {
        const [opening, closing] = own.paces.map((pace) => measuredPaces[pace]);
        return {
            ...own,
            opening: { ...opening, seconds: seconds[0] },
            closing: { ...closing, seconds: seconds[1] },
            isHeld: true,
        };
    }
    const { pace, stretch, ...by } = hidden[motion];
    const [opening, closing] = seconds.map((each) => ({ ...measuredPaces[pace], seconds: each * stretch }));
    return { work, ...by, opening, closing, isHeld: bolted };
};

/** Worked out once for them all, since every door near the player asks each frame. */
const movings = recordOf(typedKeys(doorManners), (manner) =>
    recordOf(doorMotions, (motion) => workedOut(manner, motion)),
);

export const movingOf = (manner: DoorManner, motion: DoorMotion): Moving => movings[manner][motion];
