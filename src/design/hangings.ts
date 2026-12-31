import type { ChunkContext, Surface, SurfaceKind } from '../construction/ChunkContext';
import { wallFacePoint } from '../construction/edgeFrame';
import {
    coverOf,
    fitsOnWall,
    type Hanging,
    hangingOf,
    hangWallDecor,
    isSmallDecor,
    leansAgainstWall,
    leanWallDecor,
    swingsOnNail,
    type WallDecor,
    widthsOf,
} from '../construction/elements/wallDecor';
import { middleOfSpan } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { SeededRandom } from '../shared/random';
import { rectOf } from '../shared/rect';
import type { Tone } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';
import { type Side, sides } from '../types/world';
import { isSolidAt } from './archetypes/recipes';
import { crookednessOf } from './moodBends';
import { worldConfig } from './worldConfig';

/**
 * What hangs on a room's walls, and how it goes up. A room is not hung one thing at a time on a random
 * stretch of wall: a mirror goes over the sideboard between two sconces, photographs gather in a loose
 * cluster, certificates run in a row, a phone hangs beside its calendar, a picture stands on the floor never
 * hung, and in a neglected place half of it hangs askew.
 */

/**
 * What the hangings that may hold the eye stir (see `design/dreamer.ts`): photographs, keepsakes and old
 * calendars a time gone, a wreath, an empty frame or a clock a loss, a wall of clocks wonder, and trophies
 * of dead animals, crossed blades, a mirror under a cloth or days scratched off on a wall dread.
 */
const hangingTones = {
    photo: 'nostalgic',
    silhouette: 'nostalgic',
    shadowBox: 'nostalgic',
    plateRack: 'nostalgic',
    certificate: 'nostalgic',
    calendar: 'nostalgic',
    bunting: 'tender',
    wallPlanter: 'tender',
    mirror: 'sombre',
    wreath: 'sombre',
    emptyFrame: 'sombre',
    wallClock: 'sombre',
    plaque: 'sombre',
    mountedFish: 'sombre',
    antlers: 'dreadful',
    crossedSwords: 'dreadful',
    tapestry: 'wondrous',
    salonHang: 'wondrous',
    map: 'wondrous',
    clockWall: 'wondrous',
    childsDrawing: 'tender',
    childHeights: 'nostalgic',
    coveredMirror: 'dreadful',
    tally: 'dreadful',
} as const satisfies Partial<Record<WallDecor, Tone>>;

/** Marks `hanging`, gone up on the edge wall at `side`, as worth a look where its kind stirs anything. */
const markHanging = (context: ChunkContext, side: Side, hanging: Hanging): void => {
    const tones: Partial<Record<WallDecor, Tone>> = hangingTones;
    const tone = tones[hanging.kind];
    if (!tone) return;

    const [x, , z] = wallFacePoint(side, hanging.along, 0, 0.1);
    context.addLesserSight([x, z], Math.max(hanging.width, hanging.height) / 2, tone);
};

/** What one kind of place hangs on its walls, by odds, how often a piece hangs askew there, and how many times as far as most. */
export type HangingSet = { kinds: Partial<Record<WallDecor, number>>; askew: number; far?: number };

/** Odds of things hung on a room's solid walls, how many arrangements of them at most, and from which set. */
export type WallDressing = { chance: number; most: number; set: HangingSet };

/** Hangings for the walls of kinds of place. */
export const hangings = {
    bath: {
        askew: 0.15,
        kinds: {
            mirror: 1,
            wallClock: 1,
            shelf: 1.5,
            poster: 0.8,
            plateRack: 0.3,
            coatHooks: 1.5,
            certificate: 0.4,
            blackboard: 0.3,
            sconce: 1,
            mountedFish: 0.2,
            shadowBox: 0.3,
            map: 0.2,
            antlers: 0.03,
            lifebuoy: 1.2,
            rulesBoard: 1.2,
            towelRail: 1.5,
            wallPlanter: 0.8,
            photo: 0.5,
            firstAid: 0.5,
            ventGrille: 0.6,
            exitSign: 0.3,
            thermometer: 0.3,
            plaque: 0.3,
            callPoint: 0.2,
            wreath: 0.1,
        },
    },
    sauna: {
        askew: 0.25,
        kinds: {
            wallClock: 1,
            shelf: 1,
            coatHooks: 2,
            mountedFish: 0.3,
            antlers: 0.3,
            calendar: 0.5,
            sconce: 1,
            blackboard: 0.2,
            plateRack: 0.3,
            thermometer: 2.5,
            towelRail: 1.5,
            rulesBoard: 0.6,
            wreath: 0.4,
            photo: 0.6,
            barometer: 0.5,
            ventGrille: 0.4,
            silhouette: 0.2,
        },
    },
    office: {
        askew: 0.2,
        kinds: {
            noticeBoard: 3,
            wallClock: 2,
            certificate: 2,
            extinguisher: 1.5,
            fuseBox: 0.6,
            calendar: 1,
            poster: 1,
            clockWall: 0.3,
            map: 0.5,
            mirror: 0.3,
            shelf: 0.5,
            coatHooks: 1,
            pegboard: 0.1,
            wallPhone: 0.4,
            antlers: 0.05,
            photo: 1,
            wallPlanter: 1,
            firstAid: 0.8,
            exitSign: 0.8,
            plaque: 0.6,
            callPoint: 0.6,
            ventGrille: 0.6,
            directory: 0.4,
            alarmBell: 0.4,
            keyBoard: 0.2,
            timeClock: 0.2,
            dartboard: 0.15,
            emptyFrame: 0.05,
        },
    },
    school: {
        askew: 0.25,
        kinds: {
            noticeBoard: 3,
            blackboard: 1.5,
            wallClock: 2.5,
            poster: 2,
            map: 1.5,
            bunting: 0.8,
            coatHooks: 2,
            certificate: 1,
            photo: 1,
            calendar: 0.6,
            plaque: 0.4,
            extinguisher: 1,
            firstAid: 0.6,
            exitSign: 0.6,
            alarmBell: 0.8,
            callPoint: 0.5,
            ventGrille: 0.4,
            emptyFrame: 0.05,
            childsDrawing: 0.6,
            childHeights: 0.2,
        },
    },
    works: {
        askew: 0.3,
        kinds: {
            extinguisher: 3,
            fuseBox: 2,
            pegboard: 1.5,
            noticeBoard: 2,
            wallClock: 1,
            calendar: 1,
            poster: 1,
            map: 0.3,
            coatHooks: 1,
            shelf: 1,
            blackboard: 0.6,
            wallPhone: 1,
            sconce: 0.2,
            gauges: 2,
            ventGrille: 1.2,
            hoseReel: 1.2,
            firstAid: 1,
            alarmBell: 1,
            callPoint: 1,
            exitSign: 0.8,
            timeClock: 0.8,
            rulesBoard: 0.8,
            dartboard: 0.4,
            keyBoard: 0.3,
            tally: 0.1,
        },
    },
    hall: {
        askew: 0.3,
        kinds: {
            poster: 3,
            wallClock: 1,
            extinguisher: 1.5,
            noticeBoard: 1.5,
            calendar: 0.5,
            wallPhone: 1,
            bunting: 1.2,
            blackboard: 0.4,
            fuseBox: 0.8,
            map: 0.4,
            mountedFish: 0.1,
            plaque: 1.2,
            directory: 1,
            exitSign: 1,
            alarmBell: 0.8,
            callPoint: 0.8,
            rulesBoard: 0.8,
            dartboard: 0.6,
            ventGrille: 0.6,
            hoseReel: 0.5,
            firstAid: 0.5,
            photo: 0.4,
            wreath: 0.2,
        },
    },
    grand: {
        askew: 0.15,
        kinds: {
            mirror: 3,
            salonHang: 3,
            sconce: 3,
            antlers: 1,
            mountedFish: 0.4,
            map: 1,
            clockWall: 0.8,
            plateRack: 1,
            wallClock: 0.6,
            shadowBox: 0.8,
            certificate: 0.6,
            shelf: 0.8,
            tapestry: 2,
            silhouette: 1.2,
            crossedSwords: 0.8,
            barometer: 0.6,
            emptyFrame: 0.6,
            photo: 0.6,
            plaque: 0.4,
            wreath: 0.3,
            wallPlanter: 0.3,
            coveredMirror: 0.2,
        },
    },
    gallery: {
        askew: 0.02,
        kinds: {
            plaque: 3,
            exitSign: 1,
            extinguisher: 0.6,
            callPoint: 0.5,
            thermometer: 0.8,
            ventGrille: 0.6,
            directory: 0.4,
            emptyFrame: 0.3,
        },
    },
    home: {
        askew: 0.25,
        kinds: {
            mirror: 2,
            salonHang: 2,
            wallClock: 1.2,
            sconce: 2,
            map: 0.4,
            shelf: 0.9,
            certificate: 0.5,
            antlers: 0.3,
            mountedFish: 0.2,
            plateRack: 0.5,
            clockWall: 0.3,
            poster: 0.5,
            coatHooks: 0.8,
            wallPhone: 0.3,
            calendar: 0.4,
            shadowBox: 0.4,
            photo: 2.5,
            silhouette: 0.8,
            wallPlanter: 0.8,
            barometer: 0.6,
            keyBoard: 0.6,
            wreath: 0.5,
            tapestry: 0.4,
            emptyFrame: 0.3,
            towelRail: 0.3,
            exitSign: 0.3,
            dartboard: 0.1,
            childsDrawing: 0.5,
            childHeights: 0.4,
            coveredMirror: 0.15,
        },
    },
    store: {
        askew: 0.2,
        kinds: {
            poster: 2,
            mirror: 2,
            wallClock: 1.5,
            salonHang: 2,
            shelf: 2,
            plateRack: 1,
            certificate: 0.5,
            calendar: 0.5,
            map: 0.6,
            clockWall: 1,
            antlers: 0.4,
            mountedFish: 0.3,
            shadowBox: 1,
            sconce: 1.5,
            noticeBoard: 0.3,
            blackboard: 1,
            photo: 1,
            emptyFrame: 1,
            wallPlanter: 0.8,
            wreath: 0.6,
            tapestry: 0.6,
            silhouette: 0.6,
            barometer: 0.5,
            exitSign: 0.4,
            dartboard: 0.3,
            crossedSwords: 0.2,
            lifebuoy: 0.2,
        },
    },
    deep: {
        askew: 0.45,
        kinds: {
            pegboard: 0.6,
            extinguisher: 1,
            fuseBox: 1.5,
            noticeBoard: 0.5,
            wallPhone: 0.5,
            poster: 0.3,
            wallClock: 0.4,
            sconce: 0.6,
            mountedFish: 0.2,
            gauges: 2,
            ventGrille: 1.5,
            alarmBell: 0.6,
            hoseReel: 0.4,
            lifebuoy: 0.4,
            exitSign: 0.4,
            firstAid: 0.3,
            rulesBoard: 0.3,
            callPoint: 0.3,
            tally: 0.3,
        },
    },
    amber: {
        askew: 0.1,
        kinds: {
            sconce: 3,
            mirror: 2,
            map: 1,
            antlers: 0.6,
            salonHang: 1,
            wallClock: 0.5,
            tapestry: 2,
            emptyFrame: 0.8,
            silhouette: 0.6,
            crossedSwords: 0.5,
            plaque: 0.5,
            barometer: 0.4,
            wallPlanter: 0.3,
        },
    },
    concrete: {
        askew: 0.3,
        kinds: {
            poster: 2,
            noticeBoard: 1.5,
            extinguisher: 1.5,
            wallClock: 1,
            fuseBox: 1,
            map: 0.5,
            blackboard: 0.6,
            shadowBox: 0.3,
            mountedFish: 0.1,
            plaque: 1,
            directory: 1,
            exitSign: 1,
            ventGrille: 1,
            alarmBell: 0.6,
            callPoint: 0.6,
            rulesBoard: 0.6,
            firstAid: 0.5,
            hoseReel: 0.4,
            gauges: 0.3,
            photo: 0.3,
            dartboard: 0.2,
            tally: 0.2,
        },
    },
} satisfies Record<string, HangingSet>;

/** Things that hang together: the first, then each next one above the last or beside it. */
const vignettes: readonly { first: WallDecor; then: readonly { kind: WallDecor; place: 'above' | 'beside' }[] }[] = [
    {
        first: 'wallPhone',
        then: [
            { kind: 'calendar', place: 'beside' },
            { kind: 'noticeBoard', place: 'beside' },
        ],
    },
    { first: 'fuseBox', then: [{ kind: 'extinguisher', place: 'beside' }] },
    {
        first: 'firstAid',
        then: [
            { kind: 'extinguisher', place: 'beside' },
            { kind: 'callPoint', place: 'beside' },
        ],
    },
    { first: 'hoseReel', then: [{ kind: 'alarmBell', place: 'above' }] },
    { first: 'hoseReel', then: [{ kind: 'callPoint', place: 'beside' }] },
    { first: 'gauges', then: [{ kind: 'fuseBox', place: 'beside' }] },
    { first: 'timeClock', then: [{ kind: 'noticeBoard', place: 'beside' }] },
    { first: 'calendar', then: [{ kind: 'wallClock', place: 'beside' }] },
    { first: 'coatHooks', then: [{ kind: 'shelf', place: 'above' }] },
    { first: 'shelf', then: [{ kind: 'mirror', place: 'above' }] },
    { first: 'shelf', then: [{ kind: 'shadowBox', place: 'above' }] },
    { first: 'towelRail', then: [{ kind: 'mirror', place: 'beside' }] },
    { first: 'towelRail', then: [{ kind: 'thermometer', place: 'beside' }] },
    { first: 'lifebuoy', then: [{ kind: 'rulesBoard', place: 'beside' }] },
    { first: 'directory', then: [{ kind: 'plaque', place: 'beside' }] },
    { first: 'keyBoard', then: [{ kind: 'wallClock', place: 'above' }] },
    { first: 'barometer', then: [{ kind: 'wallClock', place: 'beside' }] },
    { first: 'dartboard', then: [{ kind: 'blackboard', place: 'beside' }] },
    { first: 'wallPlanter', then: [{ kind: 'mirror', place: 'beside' }] },
];

/** What comes in matched pairs either side of something, and how much likelier each is to than its odds. */
const pairs: Partial<Record<WallDecor, number>> = {
    sconce: 4,
    silhouette: 1.5,
    photo: 1,
    wallPlanter: 1,
    certificate: 1,
    shadowBox: 1,
    plaque: 0.5,
};

/** How far above the top of what stands against the wall a hanging's foot must be, by what it is. */
const clearanceAbove: Record<SurfaceKind, number> = {
    seat: 0.55,
    bed: 0.6,
    table: 0.3,
    desk: 0.5,
    counter: 0.35,
    shelf: 0.2,
};

/** Furniture against an edge wall: the stretch of the wall it stands along, and the lowest a hanging over it may go. */
type Furniture = { side: Side; span: Vec2; above: number };

/**
 * Where an arrangement goes: the wall at `side`, its middle `along` it, and the furniture standing there, if it
 * hangs over some.
 */
type Spot = { side: Side; along: number; over?: Furniture };

/** A hanging in an arrangement, and the seed its details come from where two of a pair must match. */
type Piece = { hanging: Hanging; seed?: number };

/** How far a thing on a nail hangs from level: a hair for most, and now and then, more so where neglected, a good deal. */
const tiltOf = (random: SeededRandom, set: HangingSet, kind: WallDecor): number => {
    if (!swingsOnNail(kind)) return 0;

    const askew = random.chance(set.askew);
    return (askew ? random.range(0.04, 0.14) * (set.far ?? 1) : random.range(0, 0.012)) * (random.chance(0.5) ? 1 : -1);
};

/** Whether the edge wall at `side` is solid for `width` round `along`, with room to spare either side. */
const isSolidFor = (context: ChunkContext, side: Side, along: number, width: number): boolean =>
    context.edgeKind(side) === 'wall' || isSolidAt(context, side, along, width / 2 + 0.4);

/** A stretch of some solid edge wall `width` long, or none. */
const spotOnWall = (context: ChunkContext, random: SeededRandom, width: number): Spot | undefined => {
    if (width > context.size - 1.4) return undefined;
    for (let attempt = 0; attempt < 4; attempt++) {
        const side = random.pick(sides);
        const along = random.range(0.7 + width / 2, context.size - 0.7 - width / 2);
        if (isSolidFor(context, side, along, width)) return { side, along };
    }
    return undefined;
};

/** The furniture standing with its back to an edge wall, low enough to hang something over. */
const furnitureAgainstWalls = (context: ChunkContext): Furniture[] =>
    context.surfaces.flatMap((surface: Surface) => {
        const [x, top, z] = surface.center;
        if (top > 1.6) return [];
        const [cos, sin] = [Math.abs(Math.cos(surface.yaw)), Math.abs(Math.sin(surface.yaw))];
        const [halfX, halfZ] = [
            surface.half[0] * cos + surface.half[1] * sin,
            surface.half[0] * sin + surface.half[1] * cos,
        ];
        const near = worldConfig.wallHalfThickness;
        const far = context.size - near;
        const gaps: Record<Side, number> = {
            n: z - halfZ - near,
            s: far - z - halfZ,
            w: x - halfX - near,
            e: far - x - halfX,
        };
        return sides
            .filter((side) => gaps[side] > -0.1 && gaps[side] < 0.4)
            .map((side): Furniture => {
                const [middle, half] = side === 'n' || side === 's' ? [x, halfX] : [z, halfZ];
                return { side, span: [middle - half, middle + half], above: top + clearanceAbove[surface.kind] };
            });
    });

/**
 * Whether nothing stands in front of `hanging` to hide it: it hangs over the furniture it was hung for, or
 * nothing solid rises in front of it to its height.
 */
const isInView = (context: ChunkContext, spot: Spot, hanging: Hanging): boolean => {
    const { over } = spot;
    if (over && hanging.foot >= over.above && hanging.along >= over.span[0] && hanging.along <= over.span[1])
        return true;

    const [ax, , az] = wallFacePoint(spot.side, hanging.along - hanging.width / 2, 0, 0);
    const [bx, , bz] = wallFacePoint(spot.side, hanging.along + hanging.width / 2, 0, 0.45);
    const floor = rectOf(ax, az, bx, bz);
    return context.clearOfStairs(floor) && !context.isSolidWithin(floor, [hanging.foot, hanging.foot + hanging.height]);
};

/**
 * Hangs the pieces of one arrangement at `spot`, those that fit, if at least `least` of them do. Returns
 * whether it went up.
 */
const hangTogether = (
    context: ChunkContext,
    random: SeededRandom,
    spot: Spot,
    pieces: readonly Piece[],
    least: number,
): boolean => {
    const fitting = pieces.filter(
        ({ hanging }) =>
            isSolidFor(context, spot.side, hanging.along, hanging.width) &&
            fitsOnWall(context, spot.side, hanging) &&
            isInView(context, spot, hanging),
    );
    if (fitting.length < least) return false;
    for (const { hanging, seed } of fitting)
        if (hangWallDecor(context, seed === undefined ? random : new SeededRandom(seed), spot.side, hanging))
            markHanging(context, spot.side, hanging);
    return true;
};

/** Whether two planned hangings would take the same stretch of wall. */
const overlap = (a: Hanging, b: Hanging): boolean => {
    const [first, second] = [coverOf(a), coverOf(b)];
    return (
        first.along[0] < second.along[1] &&
        second.along[0] < first.along[1] &&
        first.heights[0] < second.heights[1] &&
        second.heights[0] < first.heights[1]
    );
};

/** The kinds of `set` that `accept` lets through, at their odds times `weigh`; none if none does. */
const kindsOf = (
    set: HangingSet,
    accept: (kind: WallDecor) => boolean,
    weigh: (kind: WallDecor) => number = () => 1,
): Partial<Record<WallDecor, number>> | undefined => {
    const kept = typedEntries(set.kinds)
        .filter(([kind, odds]) => odds && accept(kind))
        .map(([kind, odds]) => [kind, (odds ?? 0) * weigh(kind)]);
    return kept.length ? Object.fromEntries(kept) : undefined;
};

/** One thing on its own, at its kind's height, or over the furniture at `spot`. */
const single = (context: ChunkContext, random: SeededRandom, set: HangingSet, given?: Spot): boolean => {
    // Over furniture, mostly something of a size to stand over it, and never a fitting such as a fuse box.
    const smallToo = random.chance(0.3);
    const kinds = given?.over
        ? kindsOf(set, (kind) => swingsOnNail(kind) && (smallToo || !isSmallDecor(kind)))
        : set.kinds;
    if (!kinds) return false;
    const hanging = hangingOf(random, random.weighted(kinds), 0, context.ceilingHeight);
    const spot = given ?? spotOnWall(context, random, hanging.width);
    if (!spot) return false;
    const foot = spot.over ? spot.over.above + random.range(0, 0.2) : hanging.foot;
    return hangTogether(
        context,
        random,
        spot,
        [{ hanging: { ...hanging, along: spot.along, foot, tilt: tiltOf(random, set, hanging.kind) } }],
        1,
    );
};

/** Something between a matched pair: a mirror between two sconces, a tapestry between two silhouettes. */
const flanked = (context: ChunkContext, random: SeededRandom, set: HangingSet, given?: Spot): boolean => {
    const middles = kindsOf(set, (kind) => !isSmallDecor(kind) && swingsOnNail(kind));
    const flanks = kindsOf(
        set,
        (kind) => pairs[kind] !== undefined,
        (kind) => pairs[kind] ?? 0,
    );
    if (!middles || !flanks) return false;
    const middle = hangingOf(random, random.weighted(middles), 0, context.ceilingHeight);
    const flank = hangingOf(random, random.weighted(flanks), 0, context.ceilingHeight);
    const gap = random.range(0.12, 0.35);
    const reach = middle.width / 2 + gap + flank.width / 2;
    const spot = given ?? spotOnWall(context, random, reach * 2 + flank.width);
    if (!spot) return false;

    const foot = spot.over ? spot.over.above + random.range(0, 0.15) : middle.foot;
    const flankFoot = foot + middle.height * random.range(0.45, 0.7) - flank.height / 2;
    const seed = random.integer(1, 2 ** 30);
    const tilt = tiltOf(random, set, middle.kind);
    return hangTogether(
        context,
        random,
        spot,
        [
            { hanging: { ...middle, along: spot.along, foot, tilt } },
            ...[-1, 1].map((side) => ({
                hanging: { ...flank, along: spot.along + side * reach, foot: flankFoot },
                seed,
            })),
        ],
        3,
    );
};

/** Small things gathered loosely round a middle at eye height: photographs, plates, certificates, curios. */
const cluster = (context: ChunkContext, random: SeededRandom, set: HangingSet, given?: Spot): boolean => {
    // Only what hangs from a nail: a sign or an alarm keeps to the height it is fixed at.
    const smalls = kindsOf(set, (kind) => isSmallDecor(kind) && swingsOnNail(kind));
    if (!smalls) return false;
    const one = random.chance(0.5) ? random.weighted(smalls) : undefined;
    const spread = given?.over ? Math.max(0.4, (given.over.span[1] - given.over.span[0]) / 2) : random.range(0.5, 1.1);
    const spot = given ?? spotOnWall(context, random, spread * 2 + 0.3);
    if (!spot) return false;

    const eye = spot.over ? spot.over.above + 0.4 : random.range(1.35, 1.7);
    const planned: Hanging[] = [];
    const count = random.integer(3, 7);
    for (let index = 0; index < count; index++)
        for (let attempt = 0; attempt < 10; attempt++) {
            const hanging = hangingOf(random, one ?? random.weighted(smalls), 0, context.ceilingHeight);
            const first = !planned.length;
            const middle = first ? eye : eye + random.range(-0.4, 0.4);
            const placed: Hanging = {
                ...hanging,
                along: spot.along + (first ? 0 : random.range(-spread, spread)),
                foot: Math.max(spot.over?.above ?? 0.6, middle - hanging.height / 2),
                tilt: tiltOf(random, set, hanging.kind),
            };
            if (planned.some((other) => overlap(placed, other))) continue;
            planned.push(placed);
            break;
        }
    return hangTogether(
        context,
        random,
        spot,
        planned.map((hanging) => ({ hanging })),
        2,
    );
};

/** A run of one kind along the wall at one line, unevenly spaced: certificates, posters, hooks, extinguishers. */
const row = (context: ChunkContext, random: SeededRandom, set: HangingSet): boolean => {
    const kinds = kindsOf(set, (kind) => widthsOf(kind)[1] <= 1.2);
    if (!kinds) return false;
    const kind = random.weighted(kinds);
    const first = hangingOf(random, kind, 0, context.ceilingHeight);
    const alike = random.chance(0.6);
    const pieces = [
        first,
        ...Array.from({ length: random.integer(2, 5) }, () =>
            alike ? first : hangingOf(random, kind, 0, context.ceilingHeight),
        ),
    ];
    const gap = random.range(0.15, 0.45);
    const gaps = pieces.map(() => gap * random.range(0.8, 1.2));
    const lengthOf = (count: number) =>
        pieces.slice(0, count).reduce((sum, piece, index) => sum + piece.width + (index ? gaps[index] : 0), 0);
    let count = pieces.length;
    while (count > 2 && lengthOf(count) > context.size - 2) count--;
    const length = lengthOf(count);
    const spot = spotOnWall(context, random, length);
    if (!spot) return false;

    // Hung by their middles, their tops or their feet along one line.
    const line = random.weighted({ middle: 2, top: 1, foot: 1 });
    const level = (piece: Hanging) => (line === 'middle' ? piece.height / 2 : line === 'top' ? piece.height : 0);
    const reference = first.foot + level(first);
    return hangTogether(
        context,
        random,
        spot,
        pieces.slice(0, count).map((piece, index) => ({
            hanging: {
                ...piece,
                along: spot.along - length / 2 + lengthOf(index) + (index ? gaps[index] : 0) + piece.width / 2,
                foot: reference - level(piece) + random.range(-0.02, 0.02),
                tilt: tiltOf(random, set, kind),
            },
        })),
        2,
    );
};

/** Things that belong together, hung beside or above one another (see {@link vignettes}). */
const vignette = (context: ChunkContext, random: SeededRandom, set: HangingSet): boolean => {
    const possible = vignettes.filter(({ first, then }) =>
        [first, ...then.map(({ kind }) => kind)].every((kind) => set.kinds[kind]),
    );
    if (!possible.length) return false;
    const { first, then } = random.pick(possible);
    const toward = random.chance(0.5) ? 1 : -1;
    const planned = [hangingOf(random, first, 0, context.ceilingHeight)];
    for (const { kind, place } of then) {
        const previous = planned[planned.length - 1];
        const next = hangingOf(random, kind, 0, context.ceilingHeight);
        planned.push(
            place === 'above'
                ? {
                      ...next,
                      along: previous.along + random.range(-0.05, 0.05),
                      foot: previous.foot + previous.height + random.range(0.2, 0.35),
                  }
                : {
                      ...next,
                      along: previous.along + toward * (previous.width / 2 + random.range(0.15, 0.4) + next.width / 2),
                  },
        );
    }
    const starts = planned.map((hanging) => hanging.along - hanging.width / 2);
    const ends = planned.map((hanging) => hanging.along + hanging.width / 2);
    const [start, end] = [Math.min(...starts), Math.max(...ends)];
    const spot = spotOnWall(context, random, end - start);
    if (!spot) return false;
    const shift = spot.along - (start + end) / 2;
    return hangTogether(
        context,
        random,
        spot,
        planned.map((hanging) => ({
            hanging: { ...hanging, along: hanging.along + shift, tilt: tiltOf(random, set, hanging.kind) },
        })),
        planned.length,
    );
};

/** Over a sideboard, a desk, a sofa or a bed against the wall: one thing, a matched three or a cluster. */
const overFurniture = (context: ChunkContext, random: SeededRandom, set: HangingSet): boolean => {
    const furniture = furnitureAgainstWalls(context).filter(({ side, span }) =>
        isSolidFor(context, side, middleOfSpan(span), span[1] - span[0]),
    );
    if (!furniture.length) return false;
    const over = random.pick(furniture);
    const spot: Spot = { side: over.side, along: middleOfSpan(over.span) + random.range(-0.05, 0.05), over };
    const ways = { single, flanked, cluster };
    return ways[random.weighted({ single: 3, flanked: 1, cluster: 1.2 })](context, random, set, spot);
};

/** Something flat and framed put down on the floor against the wall, and never hung. */
const leaning = (context: ChunkContext, random: SeededRandom, set: HangingSet): boolean => {
    const kinds = kindsOf(set, leansAgainstWall);
    if (!kinds) return false;
    const hanging = hangingOf(random, random.weighted(kinds), 0, context.ceilingHeight);
    const spot = spotOnWall(context, random, hanging.width);
    if (!spot || !leanWallDecor(context, random, spot.side, { ...hanging, along: spot.along })) return false;

    markHanging(context, spot.side, { ...hanging, along: spot.along });
    return true;
};

/** The ways a room's things go up on its walls. */
const arrangements = { single, overFurniture, cluster, vignette, flanked, row, leaning };

/** Up to `wall.most` arrangements on the solid stretches of the room's edge walls, each of its own kind. */
export const hangOnWalls = (context: ChunkContext, random: SeededRandom, wall: WallDressing): void => {
    if (context.isOutdoor) return;
    const { odds: likelier, far } = crookednessOf(context.info.record);
    const set = { ...wall.set, askew: Math.min(1, wall.set.askew + likelier), far };
    // A neglected place has more put down against the wall and never hung.
    const odds = {
        single: 3,
        overFurniture: 2.5,
        cluster: 1.5,
        vignette: 1.5,
        flanked: 1.2,
        row: 1,
        leaning: 0.15 + set.askew * 1.2,
    } satisfies Record<keyof typeof arrangements, number>;
    const count = random.integer(1, wall.most);
    for (let hung = 0; hung < count; hung++)
        for (let attempt = 0; attempt < 6; attempt++)
            if (arrangements[random.weighted(odds)](context, random, set)) break;
};
