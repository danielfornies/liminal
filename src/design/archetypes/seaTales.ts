import type { ChunkContext } from '../../construction/ChunkContext';
import { addCar } from '../../construction/props/car';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addObelisk } from '../../construction/props/desertProps';
import { addCarousel } from '../../construction/props/fairProps';
import { addFigure } from '../../construction/props/figures';
import { addBed } from '../../construction/props/grandProps';
import { addGraveLantern } from '../../construction/props/graveProps';
import { addColumnStump, addLotChair, addSwingSet } from '../../construction/props/outdoorProps';
import { addRowBoat } from '../../construction/props/rockProps';
import { addBathingCabin } from '../../construction/props/seaProps';
import { addLounger } from '../../construction/props/spaProps';
import { addSinkingPerson, sinkingPersonFrom } from '../../construction/props/swampProps';
import { addSled } from '../../construction/props/winterProps';
import { outFrom } from '../../construction/terrain';
import { distanceBetween } from '../../shared/geometry';
import { lerp, smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { rectAround, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { lampsOutConfig } from '../lampsOut';
import type { ShoreStyle } from '../shores';
import { askew } from './recipes';
import { depthAt, shoreOfRoom } from './seaGround';

/**
 * What was done on a stretch of the coast, before the sea or for it: an audience of chairs set out in rows, a queue of
 * cars on their way out, an avenue of lamps going down into the dark. A stretch has one tale or, as often, none. Its
 * things are of one kind, stand in lines that run on from room to room, all face the sea, and go on under the water as if
 * it were not there.
 */

/** One kind of thing in lines: where they run, the floor each takes, how many are still there, and how one is laid. */
type Line = {
    /**
     * Where they stand along the shore, in metres: every so many the whole length of the stretch, which must divide a
     * room so that no line falls on a border, or at offsets from its middle, which makes an avenue into the sea.
     */
    along: { every: number } | { offsets: readonly number[] };
    /** How far out from the waterline the first and the last stand, and how far apart. */
    out: { from: number; to: number; every: number };
    radius: number;
    /** How far it keeps from the border of its room, where it reaches past the floor it takes. */
    border?: number;
    kept: number;
    lay: (context: ChunkContext, placement: PropPlacement) => void;
};

/** How long a stretch is along the shore, how much of each of its ends is left bare, and how many have no tale at all. */
const stretch = { long: 96, bare: 14, untold: 0.45 } as const;

const lampAvenue = (from: number, to: number): Line => ({
    along: { offsets: [-5.5, 5.5] },
    out: { from, to, every: 14 },
    radius: 0.5,
    kept: 0.9,
    lay: (context, placement) =>
        addStreetLamp(context, placement, {
            state: context.random.weighted({ lit: 5, flickering: 0.5, dead: 1.5 }),
            height: 4.8,
        }),
});

const tales: Record<ShoreStyle, readonly (readonly Line[])[]> = {
    strand: [
        // An audience for the sea. The front rows are under it.
        [{ along: { every: 2 }, out: { from: -8, to: 24, every: 2.4 }, radius: 0.45, kept: 0.86, lay: addLotChair }],
        [{ along: { every: 16 / 5 }, out: { from: -7, to: -7, every: 1 }, radius: 1.1, kept: 0.9, lay: addRowBoat }],
        [
            {
                along: { every: 16 / 5 },
                out: { from: -12, to: -12, every: 1 },
                radius: 1.1,
                kept: 0.92,
                lay: (context, placement) =>
                    addBathingCabin(
                        context,
                        placement,
                        context.random.pick(['fairRed', 'fairBlue', 'fairTeal'] as const),
                    ),
            },
        ],
    ],
    dunes: [
        [
            {
                along: { offsets: [-3.4, 3.4] },
                out: { from: -12, to: 66, every: 5 },
                radius: 0.7,
                kept: 0.88,
                lay: (context, placement) =>
                    addColumnStump(context, placement, {
                        height: context.random.chance(0.6) ? 4.6 : context.random.range(0.8, 3.6),
                        radius: 0.42,
                    }),
            },
        ],
        [
            {
                along: { offsets: [-6, 6] },
                out: { from: -10, to: 74, every: 11 },
                radius: 1.1,
                kept: 0.94,
                lay: (context, placement) => addObelisk(context, placement, 6.5),
            },
        ],
    ],
    wood: [
        [
            {
                along: { every: 16 / 3 },
                out: { from: -5, to: 13, every: 6 },
                radius: 1.8,
                border: 2.2,
                kept: 0.85,
                lay: addSwingSet,
            },
        ],
        [{ along: { every: 16 / 5 }, out: { from: -6, to: -6, every: 1 }, radius: 1.1, kept: 0.85, lay: addRowBoat }],
    ],
    ice: [
        // Whoever pulled them went on without them.
        [{ along: { every: 4 }, out: { from: -8, to: 4, every: 4 }, radius: 0.9, kept: 0.8, lay: addSled }],
        [lampAvenue(-9, 74)],
    ],
    city: [
        [
            {
                along: { offsets: [-1.9, 1.9] },
                out: { from: -7, to: 58, every: 6.4 },
                radius: 1.7,
                border: 2.4,
                kept: 0.86,
                lay: (context, placement) =>
                    addCar(
                        context,
                        placement,
                        context.random.pick(['wreckTeal', 'wreckOchre', 'wreckBone', 'wreckOxblood'] as const),
                        { model: context.random.pick(['saloon', 'estate'] as const), state: 'parked', form: 'whole' },
                    ),
            },
            lampAvenue(-9, 74),
        ],
        [lampAvenue(-9, 90)],
    ],
    seawall: [
        [
            {
                along: { every: 8 },
                out: { from: 6, to: 78, every: 8 },
                radius: 0.9,
                kept: 0.92,
                lay: (context, placement) =>
                    addColumnStump(context, placement, { height: 9, radius: 0.6, material: 'seaConcrete' }),
            },
        ],
        [lampAvenue(-9, 90)],
    ],
    resort: [
        [{ along: { every: 16 / 6 }, out: { from: -9, to: 22, every: 3.4 }, radius: 1, kept: 0.88, lay: addLounger }],
        // The rooms are gone from round them. They are still made.
        [{ along: { every: 4 }, out: { from: 12, to: 60, every: 5 }, radius: 1.4, kept: 0.86, lay: addBed }],
    ],
    pier: [
        [{ along: { every: 2 }, out: { from: -8, to: 18, every: 2.4 }, radius: 0.45, kept: 0.8, lay: addLotChair }],
        // The rides, one behind another, the first of them with its canopy still out of the water.
        [
            {
                along: { offsets: [0] },
                out: { from: 14, to: 74, every: 15 },
                radius: 3.4,
                kept: 1,
                lay: (context, { position: at }) => {
                    context.flatten(rectAround(at, 3.4));
                    addCarousel(context, at, 3.1, {
                        stripe: ['fairTeal', 'fairYellow'],
                        lights: context.random.chance(0.7) ? 'bulbs' : 'dark',
                    });
                },
            },
        ],
    ],
    graves: [
        [
            {
                along: { offsets: [-2.2, 2.2] },
                out: { from: -10, to: 80, every: 7 },
                radius: 0.35,
                kept: 0.92,
                lay: (context, placement) => addGraveLantern(context, placement, true),
            },
        ],
        [
            {
                along: { every: 8 },
                out: { from: -5, to: 51, every: 8 },
                radius: 0.9,
                kept: 0.88,
                lay: (context, placement) =>
                    addFigure(context, placement, { pose: 'mourning', material: 'drownedStone' }),
            },
        ],
    ],
    black: [
        [
            {
                along: { offsets: [-5, 5] },
                out: { from: -9, to: 78, every: 9 },
                radius: 1.1,
                kept: 0.94,
                lay: (context, placement) => addObelisk(context, placement, 5.5),
            },
        ],
    ],
    // They were all making for the sea.
    riviera: [
        [{ along: { every: 16 / 4 }, out: { from: -7, to: 6, every: 4.4 }, radius: 1.1, kept: 0.85, lay: addRowBoat }],
        [{ along: { every: 16 / 6 }, out: { from: -9, to: 22, every: 3.4 }, radius: 1, kept: 0.88, lay: addLounger }],
    ],
    mudflat: [
        [
            {
                along: { offsets: [-1.6, 1.6] },
                out: { from: -13, to: 5, every: 3 },
                radius: 0.6,
                kept: 0.8,
                lay: (context, placement) =>
                    addSinkingPerson(context, placement, {
                        person: sinkingPersonFrom(context.random),
                        gone: context.random.pick([0, 1] as const),
                    }),
            },
        ],
    ],
};

/** Lamps someone set down the slope of the deep in single file, some of them still burning: where they went is that way. */
const lampsDown: readonly Line[] = [
    {
        along: { offsets: [0] },
        out: { from: 96, to: 262, every: 21 },
        radius: 0.6,
        kept: 0.95,
        lay: (context, placement) =>
            addStreetLamp(context, placement, {
                state: context.random.weighted({ lit: 4, flickering: 0.7, dead: 1.6 }),
                height: 4.6,
            }),
    },
];

/** The way straight out to sea from a room: along which axis of the world, and which way down it. */
const seaward = (context: ChunkContext): { axis: 0 | 1; sign: 1 | -1 } => {
    const { size, terrain } = context;
    const at = (x: number, z: number): number => outFrom(terrain, [x * size, z * size]) ?? 0;
    const [x, z] = [at(1, 0.5) - at(0, 0.5), at(0.5, 1) - at(0.5, 0)];
    const axis = Math.abs(x) > Math.abs(z) ? 0 : 1;
    return { axis, sign: (axis ? z : x) < 0 ? -1 : 1 };
};

/** Where in the room, `along` the shore, a line `out` metres from the water runs, if it does. */
const crossing = (context: ChunkContext, axis: 0 | 1, along: number, out: number): Vec2 | undefined => {
    const { size, terrain } = context;
    const point = (across: number): Vec2 => (axis ? [along, across] : [across, along]);
    let previous = (outFrom(terrain, point(0)) ?? 0) - out;
    for (let across = 1; across <= size; across++) {
        const next = (outFrom(terrain, point(across)) ?? 0) - out;
        if (previous === 0 || previous * next < 0) return point(across - 1 + previous / (previous - next));

        previous = next;
    }
    return undefined;
};

/** The places along the shore, in the room's own metres, where things of `line` stand in the stretch about `middle`, the middle of a room. */
const placesAlong = ({ along }: Line, size: number, origin: number, middle: number): number[] => {
    const reach = stretch.long / 2 - stretch.bare;
    const places =
        'offsets' in along
            ? along.offsets.map((offset) => middle + offset - origin)
            : Array.from({ length: Math.round(size / along.every) }, (_, index) => (index + 0.5) * along.every);
    return places.filter((place) => place >= 0 && place < size && Math.abs(place + origin - middle) <= reach);
};

/** Stands one thing of a line at `at`, `facing` the sea, unless it has gone: more of them have, the further out. */
const standAt = (context: ChunkContext, line: Line, at: Vec2, out: number, facing: number): boolean => {
    const { random, size } = context;
    const border = Math.max(0.5, line.border ?? line.radius);
    if (Math.min(...at) < border || Math.max(...at) > size - border) return false;

    const { from, to } = line.out;
    const gone = 0.75 * smoothstep(0.55, 1, (out - from) / (to - from || 1));
    if (!random.chance(line.kept - gone)) return false;
    if (!context.placement.claim(rectAround(at, line.radius), { borderMargin: 0, ignoreOpenEdges: true })) return false;

    const under = depthAt(context, at) > 0.5;
    const pose = askew(random, 0.07, under ? 0.05 : 0.02);
    line.lay(context, {
        position: at,
        turns: 0,
        elevation: context.groundHeight(at) - (under ? 0.08 : 0.03),
        pose: { ...pose, yaw: facing + (pose.yaw ?? 0) },
    });
    return true;
};

/** Lays whatever of one of `choices` falls in the room, by the stretch of the coast it lies on; true if anything did. */
const layLines = (
    context: ChunkContext,
    choices: readonly (readonly Line[])[],
    tale: string,
    untold: number,
): boolean => {
    const { size, origin, info } = context;
    const { axis, sign } = seaward(context);
    const facing = (axis ? 0 : Math.PI / 2) + (sign < 0 ? Math.PI : 0);
    const start = origin[axis ? 0 : 1];
    // A room may have the end of one stretch in it and the start of the next.
    const cells = [...new Set([start, start + size - 0.01].map((at) => Math.floor(at / stretch.long)))];
    const places = cells
        .filter((cell) => hashUnit(info.worldSeed, cell, axis, tale) >= untold)
        .flatMap((cell) =>
            choices[hash(info.worldSeed, cell, axis, tale, 'which') % choices.length].flatMap((line) =>
                placesAlong(line, size, start, (cell + 0.5) * stretch.long + size / 2).map((along) => ({
                    line,
                    along,
                })),
            ),
        );
    let laid = false;
    for (const { line, along } of places)
        for (let { from: out } = line.out; out <= line.out.to; out += line.out.every) {
            const at = crossing(context, axis, along, out);
            if (at && standAt(context, line, at, out, facing)) laid = true;
        }
    return laid;
};

/**
 * Stands the lamps that lead to the way out of a cove, and keeps the way along them clear, before anything else is there.
 * True if they lead through the room, whether or not one stands in it.
 */
export const layLampsOut = (context: ChunkContext): boolean => {
    const { lampsOut } = context.info;
    if (!lampsOut) return false;

    const { from, to, lamps } = lampsOut;
    const room = { x0: 0, z0: 0, x1: context.size, z1: context.size };
    const steps = Math.ceil(distanceBetween(from, to));
    for (let step = 0; step <= steps; step++) {
        const at: Vec2 = [lerp(from[0], to[0], step / steps), lerp(from[1], to[1], step / steps)];
        const kept = rectAround(at, lampsOutConfig.clear);
        if (rectsOverlap(kept, room)) context.placement.reserve(kept);
    }

    const { axis, sign } = seaward(context);
    for (const at of lamps)
        addStreetLamp(
            context,
            {
                position: at,
                turns: 0,
                elevation: context.groundHeight(at) - 0.08,
                pose: { ...askew(context.random, 0, 0.03), yaw: (axis ? 0 : Math.PI / 2) + (sign < 0 ? Math.PI : 0) },
            },
            { state: 'lit', height: 4.8, head: 'globe' },
        );
    return true;
};

/** Lays what the tale of its stretch of the coast sets down in a room, before anything else is; true if it has any. */
export const layTale = (context: ChunkContext): boolean => {
    const shore = shoreOfRoom(context);
    return layLines(context, tales[shore], `sea tale ${shore}`, stretch.untold);
};

/** Lays what there is in a room of the deep of a line of lamps going down it. */
export const layLampsDown = (context: ChunkContext): boolean => layLines(context, [lampsDown], 'lamps down', 0.4);
