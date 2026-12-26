import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { type Descent, shaftDescent } from '../../construction/elements/descent';
import { type RaisedOpening, raisedOpenings, wallFrame } from '../../construction/elements/levels';
import { addPathGuard, addSlab, arcPath, type GuardOptions, polar } from '../../construction/elements/organic';
import {
    addRoundTower,
    type TowerSize,
    towerReach,
    towerSizes,
    towerWalkingLine,
} from '../../construction/elements/roundTower';
import { buildBridge, skyBridges } from '../../construction/elements/skyBridges';
import { addSlide, type SlideOptions } from '../../construction/elements/slides';
import { addFlight, addSpiralStair, type FlightOptions, flightLength } from '../../construction/elements/stairs';
import { traceField, type WayField, wallNormal } from '../../construction/elements/sweep';
import { sideAngle } from '../../construction/elements/windingShaft';
import { signedArea } from '../../construction/MeshBatcher';
import { addAdrift, pickAdrift } from '../../construction/props/adriftDreams';
import { addGrassTuft } from '../../construction/props/groundCover';
import {
    addArchway,
    addOrbLamp,
    addRainbow,
    addWhiteBench,
    type SkyGlow,
    skyGlows,
} from '../../construction/props/heavenProps';
import { addBlossomTree } from '../../construction/props/sacredProps';
import { buildLandBelow, landBelowAt } from '../../construction/shell';
import type { MaterialKey } from '../../materials/materialCatalog';
import {
    boundsOf,
    closestOnSegment,
    cubicPath,
    distanceBetween,
    headingTo,
    pointInPolygon,
    shareWithin,
} from '../../shared/geometry';
import { clamp } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { expandRect, rectAround, rectContains, rectsOverlap } from '../../shared/rect';
import { swellAt } from '../../shared/swell';
import type { SkySlide } from '../../types/chunk';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { isSkyway, skyThresholds, standsOnLand } from '../skyLines';
import { skySlideConfig } from '../skySlides';
import { type StairLook, stairLookFor } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { crossingOf, turnsToward } from './recipes';

/**
 * Above the Clouds: the floor gives way, and ways of white stone, or now and then of glass, cross the air on
 * railed slabs, in long straights and long sweeping curves from opening to opening, meeting on a round
 * terrace where three or more come together. A sea of cloud lies over the flower hills far below
 * (`Atmosphere.cloudSea`), so the ways, climbing from the hills, pass under it, up through it and out over it.
 * They climb by straight stairs, each with a straight slide beside it for coming back down. Hell on earth
 * (`fallenSky`) is built of the same ways under a dark sky, its lamps and gates burning red.
 */

/** Whether the room is of hell on earth. */
const fallen = (context: ChunkContext): boolean => context.info.record.zone === 'fallenSky';

/** The glow of the room's lamps and gates: warm over the fair ways, blood red over the fallen. */
const glowOf = (context: ChunkContext): SkyGlow => (fallen(context) ? skyGlows.fallen : skyGlows.fair);

/** The colour of the room's glass, one for a stretch of rooms at a time. */
const glassOf = (context: ChunkContext): MaterialKey => {
    const { worldSeed, coordinates } = context.info;
    const tints = glassTints[fallen(context) ? 'fallen' : 'fair'];
    const [x, z] = [coordinates.x, coordinates.z].map((value) => Math.floor(value / glassTints.stretch));
    return tints[hash(worldSeed, 'sky glass', x, z) % tints.length];
};

/** How many rooms across a stretch of ways carried by one kind of bridge is. */
const bridgeStretch = 5;

/** The kind of bridge that carries the room's ways, one for a long stretch of rooms at a time. */
const bridgeOf = (context: ChunkContext) => {
    const { worldSeed, coordinates } = context.info;
    const kinds = skyBridges[fallen(context) ? 'fallen' : 'fair'];
    const [x, z] = [coordinates.x, coordinates.z].map((value) => Math.floor(value / bridgeStretch));
    return kinds[hash(worldSeed, 'sky bridge', x, z) % kinds.length];
};

/** Half the width of a way over the clouds. */
const wayHalf = 1.1;
/** How wide the straight stairs are. */
const stairWidth = 1.5;
/** The ring of terrace round a tower, walked round to its door. */
const padRing = 1.2;
/** The round terrace where three ways or more meet, unless the room asks for a larger one. */
const hubRadius = 2.2;
/** How far past a mouth a way's line runs on, so it crosses the border square. */
const runOn = 1.2;
const landStep = 2;
/** The least the land lies under the ways. */
const landClearance = 0.6;
export const slabThickness = 0.5;
/**
 * How far the ways swing from side to side of the rooms they run through, and over what length a swing
 * runs, in metres: a way runs on through a line of rooms in curves several rooms long.
 */
const swing = { amplitude: 4.2, wavelength: 60 } as const;
/** The depths a straight stair's treads may take, deepest first: a long climb squeezes them a little. */
const treads = [0.3, 0.28, 0.26] as const;
/** How far a straight stair's landing reaches into the room from its opening. */
const landingDepth = 1.5;
/** The least floor left beyond a straight stair's foot, for a way to come round to it. */
const footRoom = 2.6;
/** The slide beside each straight stair: the width of its bed, and the gap between it and the stair. */
const slide = { width: 0.9, gap: 0.16, wall: 0.08 } as const;
/**
 * The foot of the sky: the odds that it is climbed by a round tower where a straight stair would fit too, the
 * furthest and least far the slide down from the tower's bridge runs, and the flowers on the land round it.
 */
const foot = { towerOdds: 0.7, slideRun: [11, 7], tufts: 260, trees: [1, 3], footing: 1.5 } as const;
/**
 * The odds that the terrace of a room whose ways are floored with glass is too; how thick the glass is, how long each
 * pane runs along the way and how wide the gilt joint between two panes is.
 */
const glass = { terraceOdds: 0.4, thickness: 0.12, paneMeters: 1.6, jointWidth: 0.05 } as const;
/** The glass of the ways, fair and fallen; and how many rooms across a stretch of one colour is. */
const glassTints = {
    fair: ['skyGlass', 'skyGlassRose', 'skyGlassAmber', 'skyGlassViolet'],
    fallen: ['skyGlassRuby', 'skyGlassSmoke'],
    stretch: 4,
} as const;
/** How far to either side of a way its bridge may reach, over the deck. */
const besideWay = 1.7;
/** How much headroom over a way lets it pass under a stair. */
const headroom = 2.5;

/** An opening at the floor, where across it the way meets it, and the way the way runs there, heading out. */
type Mouth = { side: Side; along: number; half: number; heading: number };

/** A round piece of terrace. */
type Disc = { center: Vec2; radius: number };

/**
 * Where a way ends at the floor, the way it runs on there and its half width: out over the border at a
 * mouth, or up the flight whose foot it `stops` square at.
 */
type WayEnd = { point: Vec2; heading: number; half: number; stops: boolean };

/** A way across the air: its middle line, its half width at its two ends, and the lines it stops square at. */
type Ribbon = { path: Vec2[]; halves: Vec2; cuts: { point: Vec2; heading: number }[] };

/**
 * A way up from the floor: a straight stair from a way's end, the floor it stands on too low to walk under
 * (`ground`), all it takes with its slide and landing its `span`; or, where a climb is too tall for a straight stair to fit, a round tower standing on a
 * terrace, its bridge high in the air (`aloft`) `half` either side of a line `along` the wall, the tower standing on
 * the `hand` side of it.
 */
type Climb =
    | { kind: 'flight'; end: WayEnd; ground: Rect; span: Rect; build: () => void }
    | {
          kind: 'tower';
          center: Vec2;
          reach: number;
          aloft: Rect;
          bridge: { along: number; half: number; hand: number };
          build: () => void;
      };

type Tower = Extract<Climb, { kind: 'tower' }>;
type Flight = Extract<Climb, { kind: 'flight' }>;

/** A room's ways over the clouds: where they meet, if anywhere, its ways, its climbs and what stands on it. */
type Ways = { hub?: Disc; ribbons: Ribbon[]; climbs: Climb[]; look: StairLook; spots: Rect[] };

/** A room's ways once laid: how far any point is from their floor, their railed sides, and where those rails are open. */
type LaidWays = Ways & { field: WayField; sides: Vec2[][]; gaps: Rect[]; hasChute: boolean };

/**
 * What a room over the clouds asks of its ways: a round terrace that large, and slides down from the
 * terrace into hell (`chute`), or to stand on the land at the `foot` of the sky, climbed by a tower.
 */
type WayOptions = { hub?: number; chute?: true; foot?: true };

/** The way out of the room at `side`, as an angle on the floor plane. */
const outwardOf = (side: Side): number => wallFrame(side).heading + Math.PI;

/**
 * Where the way between two rooms over the clouds crosses their border, and the way it runs there heading
 * out, on a slow swing from side to side that every room along one line of the world shares: so the way
 * runs on from room to room in long curves. Both rooms find the same.
 */
const swingAt = (context: ChunkContext, side: Side): { along: number; heading: number } => {
    const { crossing } = context.info.edges[side];
    if (crossing) {
        // The lane runs one way through both rooms: here it is turned to run out of this one.
        const heading = Math.atan2(crossing.heading[1], crossing.heading[0]);
        const goesOut = Math.cos(heading - outwardOf(side)) >= 0;
        return { along: crossing.along, heading: goesOut ? heading : heading + Math.PI };
    }
    const { size } = context;
    const { worldSeed, coordinates } = context.info;
    // A way across the north and south sides runs along z, down a column of rooms; across the others, a row.
    const lengthwise = side === 'n' || side === 's';
    const outward = side === 'n' || side === 'w' ? -1 : 1;
    const own = lengthwise ? coordinates.z : coordinates.x;
    const at = (own + (outward > 0 ? 1 : 0)) * size;
    const seed = hash(
        worldSeed,
        'sky swing',
        lengthwise ? 'column' : 'row',
        lengthwise ? coordinates.x : coordinates.z,
    );
    const offset = (t: number) => swing.amplitude * valueNoise(t / swing.wavelength, 0.5, seed);
    const along = clamp(size / 2 + offset(at), 3, size - 3);
    const slope = offset(at + 0.5) - offset(at - 0.5);
    const [dx, dz] = lengthwise ? [slope * outward, outward] : [outward, slope * outward];
    return { along, heading: Math.atan2(dz, dx) };
};

/** Where across an opening the way meets it, and the way it runs there heading out. */
const crossingAt = (context: ChunkContext, side: Side, span: Vec2): { along: number; heading: number } => {
    const edge = context.info.edges[side];
    if (edge.shape.kind !== 'open') return { along: (span[0] + span[1]) / 2, heading: outwardOf(side) };
    if (isSkyway(edge.neighbor.zone)) return swingAt(context, side);
    return { along: crossingOf(context, side), heading: outwardOf(side) };
};

/** The openings at the floor, not above it or sunk below it, each with the way's half width as far as the opening allows. */
const mouthsOf = (context: ChunkContext): Mouth[] =>
    sides.flatMap((side) => {
        const edge = context.info.edges[side];
        const span = openSpanOf(edge.shape);
        if (!span || Math.abs(edge.level) > 0.05) return [];
        const half = edge.shape.kind === 'open' ? wayHalf : Math.min(wayHalf, (span[1] - span[0]) / 2 - 0.05);
        return [{ side, half, ...crossingAt(context, side, span) }];
    });

/** How far either side of a mouth's crossing its way covers the border, slanting across it. */
const mouthSpread = ({ side, half, heading }: Mouth): number =>
    half / Math.max(0.5, Math.abs(Math.cos(heading - outwardOf(side)))) + 0.05;

/** The strip from the border at `side`, `half` either side of `along`, in to `depth`. */
const stripRect = (context: ChunkContext, side: Side, along: number, half: number, depth: number): Rect => {
    const { size } = context;
    const [a0, a1] = [along - half, along + half];
    switch (side) {
        case 'n':
            return { x0: a0, x1: a1, z0: 0, z1: depth };
        case 's':
            return { x0: a0, x1: a1, z0: size - depth, z1: size };
        case 'w':
            return { x0: 0, x1: depth, z0: a0, z1: a1 };
        default:
            return { x0: size - depth, x1: size, z0: a0, z1: a1 };
    }
};

/** Where the way from `mouth` crosses the border, heading out. */
const mouthEnd = (context: ChunkContext, { side, along, half, heading }: Mouth): WayEnd => {
    const { size } = context;
    const point: Vec2 = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] }[side] as Vec2;
    return { point, heading, half, stops: false };
};

/** Guards along the straight line `from`–`to` at the floor, but over `gaps`: ranges of the coordinate it runs along. */
const guardLine = (
    context: ChunkContext,
    [from, to]: [Vec2, Vec2],
    gaps: readonly Vec2[],
    guard: GuardOptions,
): void => {
    const axis = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 0 : 1;
    const sign = Math.sign(to[axis] - from[axis]);
    const distances = gaps.map(([a, b]): Vec2 => {
        const [p, q] = [(a - from[axis]) * sign, (b - from[axis]) * sign];
        return [Math.min(p, q), Math.max(p, q)];
    });
    addPathGuard(context, [from, to], 0, { ...guard, gaps: distances });
};

/**
 * Two lanes side by side down from a landing at `level`, `along` metres from their middle line: a straight
 * stair `length` long and, on the `hand` side of it, a straight slide. Seen from the stair's foot: their
 * outer edges either side, and where the slide's middle runs.
 */
const lanesOf = (along: number, hand: number) => {
    const slideAlong = along + hand * (stairWidth / 2 + slide.gap + slide.width / 2 + slide.wall);
    const [stairSide, slideSide] = [
        along - (hand * stairWidth) / 2,
        slideAlong + hand * (slide.width / 2 + slide.wall),
    ];
    return { slideAlong, span: [Math.min(stairSide, slideSide), Math.max(stairSide, slideSide)] as Vec2 };
};

/** A landing slab of the ways at `level` over `outline`, railed but along its `openEdges`. */
const addLanding = (
    context: ChunkContext,
    look: StairLook,
    outline: Vec2[],
    level: number,
    openEdges: number[],
): void =>
    addSlab(context, outline, level, {
        thickness: 0.3,
        material: 'skyPaving',
        sideMaterial: 'heavenWhite',
        guard: look.guard,
        openEdges,
    });

/** A floating straight stair in the room's look, and a straight slide of white beside it down to the floor. */
const addStairAndSlide = (
    context: ChunkContext,
    look: StairLook,
    stair: Pick<FlightOptions, 'start' | 'heading' | 'from' | 'to' | 'tread'>,
    chute: Pick<SlideOptions, 'top' | 'heading' | 'length' | 'from'>,
): void => {
    addFlight(context, {
        ...stair,
        width: stairWidth,
        material: look.material,
        sideMaterial: look.sideMaterial,
        support: { kind: 'floating' },
        left: look.guard,
        right: look.guard,
        finish: look.finish,
    });
    addSlide(context, {
        ...chute,
        to: 0.02,
        width: slide.width,
        material: glassOf(context),
        sideMaterial: 'heavenWhite',
    });
};

/** How far up from its foot a straight stair `length` long rising `rise` is too low to walk under. */
const lowLengthOf = (length: number, rise: number): number => Math.min(length, (length * (headroom + 0.4)) / rise);

/** The tilts a straight stair may take from square to its wall, squarest first, so a long one fits across the room. */
const tilts = [0, 0.4, -0.4, 0.7, -0.7] as const;

/** How far a slanting stair's foot room keeps from every border, so a way can swing round into it. */
const slantedFootClear = 2.5;

/** The ways a straight stair may be set at one tilt, best first: its treads, its slide's side, and what its foot's way faces. */
const placings = (preferred: number) =>
    treads.flatMap((tread) =>
        [preferred, -preferred].flatMap((hand) =>
            (['stair', 'both'] as const).map((faces) => [tread, hand, faces] as const),
        ),
    );

/**
 * A straight stair up to `opening` from the room, a straight slide beside it coming back down, and a landing
 * across both from the opening: square to the wall, or slanting across the room where a long climb needs the
 * room to fit, with floor left beyond its foot for a way to come round to it. Nothing where none fits.
 */
const flightTo = (context: ChunkContext, opening: RaisedOpening, look: StairLook): Flight | undefined => {
    const { size } = context;
    const frame = wallFrame(opening.side);
    const { along } = crossingAt(context, opening.side, opening.span);
    const preferred = along < size / 2 ? 1 : -1;
    const top = frame.point(along, landingDepth);
    for (const tilt of tilts)
        for (const [tread, hand, faces] of placings(preferred)) {
            const down = frame.heading + tilt;
            const length = flightLength(opening.level, tread);
            const at = (across: number, on: number): Vec2 =>
                polar(polar(top, frame.alongAngle + tilt, across), down, on);
            const { slideAlong, span } = lanesOf(0, hand);
            const corners = [at(span[0], 0), at(span[1], 0), at(span[0], length), at(span[1], length)];
            // Straight on from the way lies the stair where there is room for it, the slide off to its side.
            const middle = faces === 'stair' ? 0 : (span[0] + span[1]) / 2;
            const half = Math.max(span[1] - middle, middle - span[0]) + 0.1;
            if (
                !insideChunk(context, corners, 0.3) ||
                !insideChunk(context, [at(middle, length + footRoom)], tilt === 0 ? 0.4 : slantedFootClear) ||
                !insideChunk(context, [at(middle - half, length), at(middle + half, length)], 0.2)
            )
                continue;
            // The landing reaches back to the border at least as wide as the way that meets it there.
            const border = (across: number): Vec2 => frame.point(across, -worldConfig.wallHalfThickness);
            const reach = [
                Math.min(along + span[0] * Math.cos(tilt), along - wayHalf),
                Math.max(along + span[1] * Math.cos(tilt), along + wayHalf),
            ];
            const landing = [border(reach[0]), border(reach[1]), corners[1], corners[0]];
            return {
                kind: 'flight',
                end: {
                    point: at(middle, length),
                    heading: down + Math.PI,
                    half,
                    stops: true,
                },
                span: boundsOf([...landing, ...corners]),
                // Only the stair's foot is too low to walk under; higher, a way may pass beneath it.
                ground: boundsOf(
                    [span[0], span[1]].flatMap((across) => [
                        at(across, length),
                        at(across, Math.max(0, length - lowLengthOf(length, opening.level))),
                    ]),
                ),
                build: () => {
                    addLanding(context, look, landing, opening.level, [0, 2]);
                    addStairAndSlide(
                        context,
                        look,
                        { start: top, heading: down, from: opening.level, to: 0, tread },
                        { top: at(slideAlong, 0), heading: down, length, from: opening.level },
                    );
                },
            };
        }
    return undefined;
};

/** Whether the terrace round a tower of `size` lies whole within the chunk. */
const padFits = (context: ChunkContext, [x, z]: Vec2, size: TowerSize): boolean => {
    const reach = towerReach(size) + padRing + 0.15;
    return Math.min(x, z) > reach && Math.max(x, z) < context.size - reach;
};

/** A round tower at `center`, its stair winding up to leave it over `top` on the way `heading`. */
const buildTower = (
    context: ChunkContext,
    look: StairLook,
    { center, size, top, level, heading }: { center: Vec2; size: TowerSize; top: Vec2; level: number; heading: number },
): void => {
    const { record, zone } = context.info;
    const { aloft } = zone;
    const grounded = aloft && (standsOnLand(record) || Object.values<string>(skyThresholds).includes(record.archetype));
    const angle = Math.atan2(top[1] - center[1], top[0] - center[0]);
    addRoundTower(context, {
        center,
        size,
        level,
        ...(grounded ? { footing: foot.footing - landBelowAt(context.info, aloft.depth, center, landClearance) } : {}),
        angle,
        // Climbing turns the way that walks the steps at `top` towards `heading`.
        turning: Math.cos(angle + Math.PI / 2 - heading) > 0 ? 1 : -1,
        material: 'skyPaving',
        finish: look.finish.form === 'nosed' ? look.finish : { form: 'nosed', trim: 'spireGold' },
        wall: 'heavenWhite',
        window: glassOf(context),
        glow: glowOf(context),
    });
};

/**
 * Every place a round tower could stand to climb to `opening`, too high for a straight stair, its bridge
 * running straight from its head to `bridgeTo` from the opening: the widest first, and of those the farthest out
 * into the room.
 */
const towersTo = (
    context: ChunkContext,
    opening: RaisedOpening,
    look: StairLook,
    bridgeTo = -worldConfig.wallHalfThickness,
): Tower[] => {
    const { size: chunk } = context;
    const frame = wallFrame(opening.side);
    const { along } = crossingAt(context, opening.side, opening.span);
    const inward = along < chunk / 2 ? 1 : -1;
    return towerSizes.flatMap((size) =>
        [chunk / 2 - 0.5, 6.5, 5.5, 4.5, 3.6].flatMap((depth) =>
            [inward, -inward].flatMap((hand): Tower[] => {
                const center = frame.point(along + hand * towerWalkingLine(size), depth);
                if (!padFits(context, center, size)) return [];

                const half = (size.outer - size.inner) / 2;
                const across: Vec2 = [along - half, along + half];
                return [
                    {
                        kind: 'tower',
                        center,
                        reach: towerReach(size),
                        aloft: frame.rect(across, [0, depth]),
                        bridge: { along, half, hand },
                        build: () => {
                            buildTower(context, look, {
                                center,
                                size,
                                top: frame.point(along, depth),
                                level: opening.level,
                                heading: frame.heading + Math.PI,
                            });
                            addLanding(context, look, frame.outline(across, [bridgeTo, depth]), opening.level, [0, 2]);
                        },
                    },
                ];
            }),
        ),
    );
};

/**
 * A straight slide down to the floor from a landing before `opening`, on the far side of the bridge of `tower` from
 * the tower, the landing across both: as long as the room allows, and nothing where there is no floor to come
 * down to.
 */
const slideBeside = (
    context: ChunkContext,
    opening: RaisedOpening,
    { bridge }: Tower,
    look: StairLook,
): Flight | undefined => {
    const frame = wallFrame(opening.side);
    const half = slide.width / 2 + slide.wall;
    const middle = bridge.along - bridge.hand * (bridge.half + slide.gap + half);
    const ends = [bridge.along + bridge.hand * bridge.half, middle - bridge.hand * half];
    const across: Vec2 = [Math.min(...ends), Math.max(...ends)];
    for (const length of foot.slideRun) {
        const end = frame.point(middle, landingDepth + length);
        const strip = frame.outline([middle - half, middle + half], [landingDepth, landingDepth + length]);
        if (
            !insideChunk(context, strip, 0.3) ||
            !insideChunk(context, [frame.point(middle, landingDepth + length + footRoom)], 0.4)
        )
            continue;
        const low = lowLengthOf(length, opening.level);
        return {
            kind: 'flight',
            end: { point: end, heading: frame.heading + Math.PI, half: half + 0.1, stops: true },
            span: boundsOf([...strip, frame.point(middle, 0)]),
            ground: boundsOf(
                frame.outline([middle - half, middle + half], [landingDepth + length - low, landingDepth + length]),
            ),
            build: () => {
                addLanding(
                    context,
                    look,
                    frame.outline(across, [-worldConfig.wallHalfThickness, landingDepth]),
                    opening.level,
                    [0, 2],
                );
                addSlide(context, {
                    top: frame.point(middle, landingDepth),
                    heading: frame.heading,
                    length,
                    from: opening.level,
                    to: 0.02,
                    width: slide.width,
                    material: glassOf(context),
                    sideMaterial: 'heavenWhite',
                });
            },
        };
    }
    return undefined;
};

/** Whether every corner of `outline` lies `margin` inside the chunk. */
const insideChunk = (context: ChunkContext, outline: readonly Vec2[], margin: number): boolean =>
    outline.every(([x, z]) => Math.min(x, z) > margin && Math.max(x, z) < context.size - margin);

/** A stretch of a way within any of `rects`, unless the way stops at a stair whose foot the rect is. */
const blockedBy = (point: Vec2, climb: Climb, cuts: Ribbon['cuts']): boolean =>
    climb.kind === 'tower'
        ? distanceBetween(point, climb.center) <= climb.reach + 0.3
        : !cuts.some((cut) => cut.point === climb.end.point) && rectContains(expandRect(climb.ground, 0.5), point);

/** The way from `end` back into the room, and on past it where it crosses the border. */
const endOf = (end: WayEnd, bend: number) => ({
    inside: polar(end.point, end.heading + Math.PI, bend),
    beyond: end.stops ? [] : [polar(end.point, end.heading, runOn)],
    cuts: end.stops ? [{ point: end.point, heading: end.heading }] : [],
});

/** A way from `start`, on a terrace, sweeping out to `end`. */
const wayOut = (start: Vec2, end: WayEnd): Ribbon => {
    const bend = distanceBetween(start, end.point) * 0.45;
    const { inside, beyond, cuts } = endOf(end, bend);
    const leaving = polar(start, headingTo(start, inside), bend * 0.5);
    // A way in by a narrow door widens as it comes to the terrace.
    const halves: Vec2 = [Math.max(end.half, wayHalf), end.half];
    return { path: [...cubicPath(start, leaving, inside, end.point), ...beyond], halves, cuts };
};

/** One way from `a` to `b`: straight where they face each other, else a long sweeping curve. */
const wayAcross = (a: WayEnd, b: WayEnd): Ribbon => {
    const bend = distanceBetween(a.point, b.point) * 0.4;
    const [from, to] = [endOf(a, bend), endOf(b, bend)];
    return {
        path: [...from.beyond, ...cubicPath(a.point, from.inside, to.inside, b.point), ...to.beyond],
        halves: [a.half, b.half],
        cuts: [...from.cuts, ...to.cuts],
    };
};

/** The point on the ring round `tower` facing `target`, where a way meets it. */
const ringPoint = (tower: Tower, target: Vec2): Vec2 =>
    polar(tower.center, headingTo(tower.center, target), tower.reach + padRing / 2);

/**
 * The ways joining every end and every tower: to the round terrace or the tower at `main`, or with
 * neither, from one end straight or sweeping to the other.
 */
const connect = (ends: readonly WayEnd[], towers: readonly Tower[], main: Disc | Tower | undefined): Ribbon[] => {
    if (!main) return ends.length === 2 ? [wayAcross(ends[0], ends[1])] : [];
    const from = (target: Vec2) => ('kind' in main ? ringPoint(main, target) : main.center);
    return [
        ...ends.map((end) => wayOut(from(end.point), end)),
        ...towers
            .filter((tower) => tower !== main)
            .map(
                (tower): Ribbon => ({
                    path: [from(tower.center), ringPoint(tower, main.center)],
                    halves: [wayHalf, wayHalf],
                    cuts: [],
                }),
            ),
    ];
};

/**
 * Whether the middle of every way keeps off every tower's steps and every stair it does not end at, and
 * inside the chunk but where it crosses the border at a mouth.
 */
const waysFit = (context: ChunkContext, ribbons: readonly Ribbon[], climbs: readonly Climb[]): boolean => {
    const { size } = context;
    const margin = wayHalf + 0.3;
    return ribbons.every(({ path, cuts }) => {
        const mouths = [path[0], path[path.length - 1]].filter(
            (point) => Math.min(point[0], point[1]) < 0 || Math.max(point[0], point[1]) > size,
        );
        return path.every((point) => {
            const inside = Math.min(point[0], point[1]) > margin && Math.max(point[0], point[1]) < size - margin;
            if (!inside && !mouths.some((mouth) => distanceBetween(point, mouth) < runOn + 2)) return false;
            return climbs.every((climb) => !blockedBy(point, climb, cuts));
        });
    });
};

/** Whether `tower` stands clear of the climbs already placed and of the first few metres of every mouth's way. */
const towerFits = (context: ChunkContext, tower: Tower, placed: readonly Climb[], mouths: readonly Mouth[]) => {
    const steps = rectAround(tower.center, tower.reach + 0.3);
    if (mouths.some((mouth) => rectsOverlap(steps, stripRect(context, mouth.side, mouth.along, mouthSpread(mouth), 3))))
        return false;
    return placed.every((other) =>
        other.kind === 'flight'
            ? !rectsOverlap(steps, expandRect(other.ground, 0.6))
            : distanceBetween(tower.center, other.center) > tower.reach + other.reach + 1.2 &&
              !rectsOverlap(tower.aloft, rectAround(other.center, other.reach + 0.2)) &&
              !rectsOverlap(other.aloft, rectAround(tower.center, tower.reach + 0.2)),
    );
};

/**
 * The climbs to every raised opening, a straight stair where one fits clear of those already placed, the
 * highest first; and the openings left over, which a tower must climb to.
 */
const straightClimbs = (context: ChunkContext, look: StairLook) =>
    raisedOpenings(context).reduce<{ flights: Flight[]; left: RaisedOpening[] }>(
        ({ flights, left }, opening) => {
            const flight = flightTo(context, opening, look);
            const clear =
                flight && flights.every((other) => !rectsOverlap(expandRect(flight.ground, 0.6), other.ground));
            return clear ? { flights: [...flights, flight], left } : { flights, left: [...left, opening] };
        },
        { flights: [], left: [] },
    );

/**
 * The towers to try for the openings no straight stair reaches, best first: each place the tower to the
 * highest can stand, the others where they first fit beside it.
 */
const towerPlans = (
    context: ChunkContext,
    look: StairLook,
    mouths: readonly Mouth[],
    flights: readonly Climb[],
    left: readonly RaisedOpening[],
): Tower[][] => {
    const [first, ...rest] = left.map((opening) => towersTo(context, opening, look));
    if (!first) return [[]];
    const plans = first
        .filter((tower) => towerFits(context, tower, flights, mouths))
        .map((tower) =>
            rest.reduce<Tower[]>(
                (placed, choices) => {
                    const fits = choices.find((choice) => towerFits(context, choice, [...flights, ...placed], mouths));
                    return fits ? [...placed, fits] : placed;
                },
                [tower],
            ),
        );
    return plans.length ? plans : [[]];
};

/** One way of laying a room's ways: where they meet, if anywhere, the ways, and the climbs they reach. */
type Layout = { hub?: Disc; ribbons: Ribbon[]; climbs: Climb[] };

/**
 * The ways of a room at the foot of the sky with a round tower to climb by and a slide to come down by, for each
 * place the tower could stand. None where it climbs to no opening, or to more than one.
 */
const footPlans = (context: ChunkContext, look: StairLook, mouths: readonly Mouth[]): Layout[] => {
    const [opening, ...others] = raisedOpenings(context);
    if (!opening || others.length || !context.random.chance(foot.towerOdds)) return [];

    return towersTo(context, opening, look, landingDepth).flatMap((tower): Layout[] => {
        const down = slideBeside(context, opening, tower, look);
        if (!down || !towerFits(context, tower, [down], mouths)) return [];

        const ends = [...mouths.map((mouth) => mouthEnd(context, mouth)), down.end];
        return [{ ribbons: connect(ends, [tower], tower), climbs: [down, tower] }];
    });
};

/** Lays out a room's ways and climbs: the first plan whose ways fit, or the first of all where none does. */
const planWays = (context: ChunkContext, look: StairLook, options: WayOptions): Ways => {
    const { size } = context;
    const mouths = mouthsOf(context);
    const finish = (layout: Layout): Ways => ({ ...layout, look, spots: [] });
    const { flights, left } = straightClimbs(context, look);
    const ends = [...mouths.map((mouth) => mouthEnd(context, mouth)), ...flights.map((flight) => flight.end)];
    const middle = size / 2;
    const hubs = [
        [0, 0],
        [1.5, 0],
        [-1.5, 0],
        [0, 1.5],
        [0, -1.5],
    ].map(([dx, dz]): Disc => ({ center: [middle + dx, middle + dz], radius: options.hub ?? hubRadius }));
    const tries = towerPlans(context, look, mouths, flights, left).flatMap((towers): Layout[] => {
        const climbs = [...flights, ...towers];
        if (towers.length && options.hub === undefined) return [{ ribbons: connect(ends, towers, towers[0]), climbs }];
        if (ends.length === 2 && !towers.length && options.hub === undefined)
            return [{ ribbons: connect(ends, towers, undefined), climbs }];
        return hubs.map((hub) => ({ hub, ribbons: connect(ends, towers, hub), climbs }));
    });
    const feet = options.foot && !context.info.skySlides ? footPlans(context, look, mouths) : [];
    return finish([...feet, ...tries].find((each) => waysFit(context, each.ribbons, each.climbs)) ?? tries[0]);
};

/** The signed distance from the side of `ribbon`, negative on it. */
const ribbonField =
    ({ path, halves, cuts }: Ribbon): WayField =>
    (point) => {
        let nearest = Number.POSITIVE_INFINITY;
        for (let i = 0; i < path.length - 1; i++) {
            const closest = closestOnSegment(point, path[i], path[i + 1]);
            const along = distanceBetween(path[i], closest) / (distanceBetween(path[i], path[i + 1]) || 1);
            const t = (i + along) / (path.length - 1);
            nearest = Math.min(nearest, distanceBetween(point, closest) - (halves[0] + (halves[1] - halves[0]) * t));
        }
        for (const { point: at, heading } of cuts)
            nearest = Math.max(
                nearest,
                (point[0] - at[0]) * Math.cos(heading) + (point[1] - at[1]) * Math.sin(heading),
            );
        return nearest;
    };

/** Where on the chunk's border a point lies, as the distance round it from the north-west corner, clockwise. */
const roundBorder = (size: number, [x, z]: Vec2): number => {
    if (z < 1e-3) return x;
    if (x > size - 1e-3) return size + z;
    if (z > size - 1e-3) return 3 * size - x;
    return 4 * size - z;
};

/** The point `distance` round the border from the north-west corner, clockwise. */
const onBorder = (size: number, distance: number): Vec2 => {
    const d = ((distance % (4 * size)) + 4 * size) % (4 * size);
    if (d < size) return [d, 0];
    if (d < 2 * size) return [size, d - size];
    if (d < 3 * size) return [3 * size - d, size];
    return [0, 4 * size - d];
};

/**
 * The outlines of the floor `field` leaves open: each loop round open floor, and the chains that meet the
 * border joined along it through the mouths between them.
 */
const outlinesOf = (context: ChunkContext, chains: readonly Vec2[][], field: WayField): Vec2[][] => {
    const { size } = context;
    const closed = (chain: readonly Vec2[]) =>
        chain.length > 3 && distanceBetween(chain[0], chain[chain.length - 1]) < 1e-6;
    const loops = chains.filter(closed).filter((loop) => {
        const normal = wallNormal(loop[0], loop[1]);
        const middle: Vec2 = [(loop[0][0] + loop[1][0]) / 2, (loop[0][1] + loop[1][1]) / 2];
        return pointInPolygon([middle[0] + normal[0] * 0.05, middle[1] + normal[1] * 0.05], loop);
    });
    const open = chains.filter((chain) => !closed(chain));
    const left = new Set(open);
    const outlines: Vec2[][] = loops.map((loop) => loop.slice(0, -1));
    for (const startChain of open) {
        if (!left.has(startChain)) continue;

        const outline: Vec2[] = [];
        let chain: Vec2[] | undefined = startChain;
        while (chain && left.has(chain)) {
            left.delete(chain);
            outline.push(...chain);
            const from = roundBorder(size, chain[chain.length - 1]);
            const way = field(onBorder(size, from + 0.05)) < 0 ? 1 : -1;
            const gapTo = (other: Vec2[]) =>
                ((((roundBorder(size, other[0]) - from) * way) % (4 * size)) + 4 * size) % (4 * size);
            const next: Vec2[] | undefined = open.reduce<Vec2[] | undefined>(
                (best, other) => (best === undefined || gapTo(other) < gapTo(best) ? other : best),
                undefined,
            );
            if (!next) break;
            const gap = gapTo(next);
            for (let corner = 0; corner < 4 * size; corner += size) {
                const passed = ((((corner - from) * way) % (4 * size)) + 4 * size) % (4 * size);
                if (passed > 0 && passed < gap) outline.push(onBorder(size, corner));
            }
            chain = next;
        }
        outlines.push(outline);
    }
    return outlines;
};

/** The stretches of `path` within any of `rects`, as distances along it. */
const stretchesWithin = (path: readonly Vec2[], rects: readonly Rect[]): Vec2[] => {
    const stretches: Vec2[] = [];
    let distance = 0;
    for (let i = 0; i < path.length - 1; i++) {
        const [a, b] = [path[i], path[i + 1]];
        const length = distanceBetween(a, b);
        for (const rect of rects) {
            const share = shareWithin(a, b, rect);
            if (share) stretches.push([distance + share[0] * length, distance + share[1] * length]);
        }
        distance += length;
    }
    return stretches;
};

/**
 * Guards along each side open at the floor but over the way's mouth, so nobody steps off the next place's
 * edge into the air. Two ways over the clouds side by side at one height need none: each guards its own.
 */
const borderGuards = (context: ChunkContext, mouths: readonly Mouth[], guard: GuardOptions): void => {
    const { size } = context;
    const inset = 0.15;
    for (const side of sides) {
        const edge = context.info.edges[side];
        if (edge.shape.kind === 'wall' || edge.level > 0.05) continue;
        if (isSkyway(edge.neighbor.zone) && Math.abs(edge.rise) < 0.05) continue;
        const line: [Vec2, Vec2] = {
            n: [
                [inset, inset],
                [size - inset, inset],
            ],
            s: [
                [inset, size - inset],
                [size - inset, size - inset],
            ],
            w: [
                [inset, inset],
                [inset, size - inset],
            ],
            e: [
                [size - inset, inset],
                [size - inset, size - inset],
            ],
        }[side] as [Vec2, Vec2];
        const gaps = mouths
            .filter((mouth) => mouth.side === side)
            .map((mouth): Vec2 => [mouth.along - mouthSpread(mouth), mouth.along + mouthSpread(mouth)]);
        guardLine(context, line, gaps, guard);
    }
};

/** The floor `field` leaves open, traced, laid as a slab of `material` at `level`, and its traced sides. */
const paveField = (
    context: ChunkContext,
    field: WayField,
    { material, thickness, level }: { material: MaterialKey; thickness: number; level: number },
    hole?: readonly Vec2[],
): Vec2[][] => {
    const chains = traceField(field).filter((chain) => chain.length > 1);
    for (const outline of outlinesOf(context, chains, field))
        addSlab(context, hole ? pierced(outline, hole) : outline, level, {
            thickness,
            material,
            sideMaterial: 'heavenWhite',
            guard: false,
        });
    return chains;
};

/**
 * `outline` with `hole` cut out of it, where it lies inside: the hole joined to the outline's nearest corner
 * by a seam of no width, so the slab is still one outline.
 */
const pierced = (outline: readonly Vec2[], hole: readonly Vec2[]): Vec2[] => {
    if (!hole.every((point) => pointInPolygon(point, outline))) return [...outline];

    const distanceTo = (point: Vec2) => Math.min(...hole.map((corner) => distanceBetween(point, corner)));
    const nearest = outline.reduce(
        (best, point, index) => (distanceTo(point) < distanceTo(outline[best]) ? index : best),
        0,
    );
    const entry = hole.reduce(
        (best, corner, index) =>
            distanceBetween(corner, outline[nearest]) < distanceBetween(hole[best], outline[nearest]) ? index : best,
        0,
    );
    // Round the hole the other way from the outline, so the cut is a hole and not more slab.
    const round = [...hole.slice(entry), ...hole.slice(0, entry + 1)];
    const turned = Math.sign(signedArea(outline)) === Math.sign(signedArea(hole)) ? round.reverse() : round;
    return [...outline.slice(0, nearest + 1), ...turned, ...outline.slice(nearest)];
};

/** The signed distance from the edge of the polygon `outline`, negative inside it. */
const polygonField =
    (outline: readonly Vec2[]): WayField =>
    (point) => {
        let nearest = Number.POSITIVE_INFINITY;
        for (let i = 0; i < outline.length; i++) {
            const closest = closestOnSegment(point, outline[i], outline[(i + 1) % outline.length]);
            nearest = Math.min(nearest, distanceBetween(point, closest));
        }
        return pointInPolygon(point, outline) ? -nearest : nearest;
    };

/**
 * The gilt joints across a way of glass between one pane and the next, every `glass.paneMeters` along it,
 * each flush with the glass and as deep as it. None lies on the stone of `terraces`.
 */
const addPaneJoints = (context: ChunkContext, ribbon: Ribbon, terraces: WayField | undefined): void => {
    const { path, halves } = ribbon;
    const onWay = ribbonField(ribbon);
    let walked = 0;
    let next = glass.paneMeters;
    for (let i = 0; i < path.length - 1; i++) {
        const [from, to] = [path[i], path[i + 1]];
        const length = distanceBetween(from, to);
        const heading = Math.atan2(to[1] - from[1], to[0] - from[0]);
        for (; next <= walked + length; next += glass.paneMeters) {
            const along = (next - walked) / length;
            const at: Vec2 = [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along];
            const inside = at.every((value) => value > 0.1 && value < context.size - 0.1);
            if (!inside || onWay(at) > -0.2 || (terraces && terraces(at) < 0.3)) continue;

            const half = halves[0] + ((halves[1] - halves[0]) * (i + along)) / (path.length - 1);
            context.mesh.orientedBox(
                'spireGold',
                [at[0], 0.004 - glass.thickness / 2, at[1]],
                [glass.jointWidth, glass.thickness + 0.008, 2 * half],
                [0, -heading, 0],
            );
        }
        walked += length;
    }
};

/** The nearest of `fields` at each point: the floor any of them leaves open. */
const unionOf =
    (fields: readonly WayField[]): WayField =>
    (point) =>
        fields.reduce((nearest, each) => Math.min(nearest, each(point)), Number.POSITIVE_INFINITY);

/**
 * The slides into hell and the tower they run round, in metres. The round terrace (`hub`) rings a stairwell
 * down the hollow tower (`well` inside, `column` outside); a spiral stair against its wall, `eye` from its
 * middle, falls `stairPerTurn` a turn from a landing `landingSweep` radians round. Straight slides run round
 * the tower along the sides of the chunk, each falling at most `fall` from one square landing (`pad` either
 * side of its middle, `inset` from both borders) to the next. At the foot a floor rings the tower, `landing` out.
 */
const chuteLook = {
    hub: 4.2,
    well: 2.95,
    column: 3.2,
    eye: 1.2,
    landingSweep: 0.8,
    stairPerTurn: 4.4,
    width: 1,
    fall: 10,
    inset: 1.6,
    pad: 1.3,
    landing: 5.2,
} as const;

/** The least a slide has fallen where a way crosses over it, so whoever rides it passes under. */
const chuteClearance = 2.9;

/**
 * Slides into hell from the round terrace: the floor out to where the first is stepped onto, the outline of the
 * stairwell cut out of the terrace, the gaps in the rail where the slides and the stair begin, and how to
 * build it.
 */
type Chute = { floor: WayField; path: Vec2[]; well?: Vec2[]; gaps: Rect[]; build: () => void };

/** `angle` brought within half a turn either side of nothing. */
const wrapped = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * The sweep that winds from `start` about `nominal` round and on to face `toward`, never less than `least`.
 */
const sweepToward = (start: number, nominal: number, toward: number, least: number): number => {
    let sweep = nominal + wrapped(toward - (start + nominal));
    while (sweep < least) sweep += Math.PI * 2;
    return sweep;
};

/** The signed distance from the edge of a square landing round `center`, negative on it. */
const padField =
    (center: Vec2): WayField =>
    (point) =>
        Math.max(Math.abs(point[0] - center[0]), Math.abs(point[1] - center[1])) - chuteLook.pad;

/** The corners the slides turn at, from the north-west one round clockwise, and the side between each and the next. */
const chuteCorners = (size: number): { point: Vec2; next: Side }[] => {
    const [near, far] = [chuteLook.inset, size - chuteLook.inset];
    return [
        { point: [near, near], next: 'n' },
        { point: [far, near], next: 'e' },
        { point: [far, far], next: 's' },
        { point: [near, far], next: 'w' },
    ];
};

/** The landings of the slides falling `depth` in runs of `fall`: the first corner and the way round that leave most room under every way. */
const chuteRun = (context: ChunkContext, depth: number): { corners: Vec2[]; fall: number } => {
    const { size } = context;
    const runs = Math.max(2, Math.ceil(depth / chuteLook.fall));
    const fall = depth / runs;
    const round = chuteCorners(size);
    const mouths = mouthsOf(context);
    const length = size - 2 * (chuteLook.inset + chuteLook.pad);
    const plans = [0, 1, 2, 3].flatMap((first) =>
        [1, -1].map((turn) => {
            const corner = (index: number) => round[(((first + turn * index) % 4) + 4) % 4];
            const side = turn > 0 ? corner(0).next : corner(1).next;
            const axis = side === 'n' || side === 's' ? 0 : 1;
            const clearance = mouths
                .filter((mouth) => mouth.side === side)
                .map((mouth) => {
                    const run = Math.abs(mouth.along - corner(0).point[axis]) - mouthSpread(mouth) - chuteLook.pad;
                    return (fall * run) / length;
                });
            return {
                corners: Array.from({ length: runs + 1 }, (_, index) => corner(index).point),
                clearance: Math.min(chuteClearance, ...clearance),
            };
        }),
    );
    const best = plans.reduce((chosen, plan) => (plan.clearance > chosen.clearance + 1e-6 ? plan : chosen));
    return { corners: best.corners, fall };
};

/**
 * The hollow tower of black rock the slides run round, `depth` down from under the terrace, ringed outside
 * with seams of red light, a doorway at its foot facing `side`. A stair winds down against the inside of its
 * wall from `top` round to the doorway, a thread of red light hanging down its open eye.
 */
const addChuteTower = (context: ChunkContext, center: Vec2, depth: number, side: Side, top: number): void => {
    const { well, column, eye, stairPerTurn } = chuteLook;
    const { mesh } = context;
    const glow = glowOf(context);
    const [stone, paving] = fallen(context)
        ? (['hellBasalt', 'hellFloor'] as const)
        : (['heavenWhite', 'skyPaving'] as const);
    const facing = sideAngle[side];
    const doorHeight = 2.4;
    // The tower's walls, inside and out, open at the doorway and over it from the doorway's head up.
    for (const [radius, inward] of [
        [column, -1],
        [well, 1],
    ] as const) {
        const gap = Math.asin(0.7 / radius);
        const round = arcPath(center, radius, facing + gap, facing + Math.PI * 2 - gap, 30);
        const over = arcPath(center, radius, facing - gap, facing + gap, 3);
        mesh.wall(stone, round, [-depth, -slabThickness], inward, { smooth: true });
        mesh.wall(stone, over, [-depth + doorHeight, -slabThickness], inward, { smooth: true });
        const span = { bottom: -depth - 1, top: -slabThickness };
        for (let i = 0; i < round.length - 1; i++) context.addSegmentCollider(round[i], round[i + 1], 0.06, span);
        context.addSegmentCollider(over[0], over[over.length - 1], 0.06, { ...span, bottom: -depth + doorHeight });
    }
    const floor = arcPath(center, well, 0, Math.PI * 2, 32).slice(0, -1);
    mesh.polygon(paving, floor, -depth);
    context.addFloorPolygon(floor.map(([x, z]): Vec3 => [x, -depth, z]));
    for (let y = -slabThickness - 6; y > -depth + 3; y -= 9)
        mesh.cylinder(glow.material, center, column + 0.02, [y, y + 0.1], { segments: 28, capped: false });

    const sweep = sweepToward(top, (depth / stairPerTurn) * Math.PI * 2, facing - 0.6, Math.PI);
    addSpiralStair(context, {
        center,
        inner: eye,
        outer: well - 0.1,
        startAngle: top,
        sweep,
        from: 0,
        to: -depth,
        material: stone,
        guard: { style: 'none' },
    });
    // One rail winds down the eye the whole way, on a post every few steps.
    const pieces = Math.ceil(sweep / 0.35);
    const railAt = (index: number, lift: number): Vec3 => {
        const [x, z] = polar(center, top + (sweep * index) / pieces, eye + 0.05);
        return [x, (-depth * index) / pieces + lift, z];
    };
    for (let index = 0; index < pieces; index++) {
        mesh.tube('spireGold', railAt(index, 1), railAt(index + 1, 1), 0.025, 5);
        if (index % 2 === 0) mesh.tube('spireGold', railAt(index, -0.2), railAt(index, 1), 0.014, 4);
    }
    mesh.cylinder(glow.material, center, 0.03, [-depth, -0.6], { segments: 6 });
    context.addCircleCollider(center, 0.1, { bottom: -depth, top: -0.6 });
    for (let y = -6; y > -Math.min(depth, 38); y -= 9)
        context.addLight([center[0], y, center[1]], {
            color: glow.color,
            candela: 6,
            behavior: steadyLight,
        });
};

/** A gap in the rail of a landing round `corner` where a slide meets it on its way to or from `other`. */
const chuteGap = (corner: Vec2, other: Vec2): Rect =>
    rectAround(polar(corner, headingTo(corner, other), chuteLook.pad), chuteLook.width / 2 + 0.04);

/** One straight slide from the landing at `from` to the one at `to`, its rims lined with light. */
const addChuteSlide = (context: ChunkContext, [from, to]: [Vec2, Vec2], [high, low]: Vec2): void => {
    const glow = glowOf(context).material;
    const heading = headingTo(from, to);
    const { pad, width } = chuteLook;
    const [top, foot] = [polar(from, heading, pad - 0.02), polar(to, heading, -pad + 0.02)];
    addSlide(context, {
        top,
        heading,
        length: distanceBetween(top, foot),
        from: high,
        to: low + 0.02,
        width,
        material: glassOf(context),
        sideMaterial: fallen(context) ? 'hellBasalt' : 'heavenWhite',
    });
    for (const across of [1, -1]) {
        const [a, b] = [top, foot].map((point) => polar(point, heading + Math.PI / 2, across * (width / 2 + 0.04)));
        context.mesh.tube(glow, [a[0], high + 0.43, a[1]], [b[0], low + 0.45, b[1]], 0.022, 5);
    }
};

/** The slides from landing to landing down round the tower from `top`, but the last landing, which is the floor at its foot. */
const addChuteSlides = (
    context: ChunkContext,
    corners: readonly Vec2[],
    { top, fall }: { top: number; fall: number },
    guard: GuardOptions,
): void => {
    const { pad } = chuteLook;
    for (let index = 0; index < corners.length - 1; index++) {
        const [corner, next] = [corners[index], corners[index + 1]];
        const level = top - index * fall;
        addChuteSlide(context, [corner, next], [level, level - fall]);
        if (index === 0) continue;

        const outline: Vec2[] = [
            [corner[0] - pad, corner[1] - pad],
            [corner[0] + pad, corner[1] - pad],
            [corner[0] + pad, corner[1] + pad],
            [corner[0] - pad, corner[1] + pad],
        ];
        addSlab(context, outline, level, {
            thickness: 0.3,
            material: 'skyPaving',
            sideMaterial: 'heavenWhite',
            guard: false,
        });
        const gaps = stretchesWithin(
            [...outline, outline[0]],
            [chuteGap(corner, corners[index - 1]), chuteGap(corner, next)],
        );
        addPathGuard(context, outline, level, { ...guard, closed: true, gaps });
    }
};

/**
 * The floor ringing the foot of the tower, `descent.depth` down, reaching out to where the last slide runs off
 * at `foot` and to the doorway of `descent`: railed, a red lamp on it, its rail open at the tower's doorway.
 */
const addChuteLanding = (
    context: ChunkContext,
    center: Vec2,
    descent: Descent,
    [before, foot]: [Vec2, Vec2],
    guard: GuardOptions,
): void => {
    const { landing, column } = chuteLook;
    const depth = descent.depth;
    const door = borderPoint(context.size, descent.side, (descent.span[0] + descent.span[1]) / 2);
    const half = Math.min(wayHalf, (descent.span[1] - descent.span[0]) / 2 - 0.05);
    const ground = unionOf([
        (point: Vec2) => distanceBetween(point, center) - landing,
        padField(foot),
        ribbonField({ path: [center, foot], halves: [wayHalf, wayHalf], cuts: [] }),
        ribbonField({ path: [center, door], halves: [wayHalf, half], cuts: [] }),
    ]);
    const field: WayField = (point) => Math.max(ground(point), column - 0.1 - distanceBetween(point, center));
    const chains = paveField(context, field, { material: 'skyPaving', thickness: slabThickness, level: -depth });
    const gaps = [
        rectAround(door, half + 0.3),
        rectAround(polar(center, sideAngle[descent.side], column), 0.9),
        chuteGap(foot, before),
    ];
    for (const chain of chains) addPathGuard(context, chain, -depth, { ...guard, gaps: stretchesWithin(chain, gaps) });
    const lamp = polar(center, sideAngle[descent.side] + Math.PI, landing - 0.4);
    if (depth < 36) addOrbLamp(context, { position: lamp, turns: 0, elevation: -depth }, 2.6, glowOf(context));
};

/**
 * The slides into hell, where the room descends to a neighbour far below (`shaftDescent`): from a landing out
 * beyond the round terrace, straight slides run down round a hollow tower of black rock, side after side, and
 * off onto a floor by the doorway at the neighbour's level; a stair winds back up inside the tower. With no
 * neighbour below, there is only the terrace.
 */
const planChute = (context: ChunkContext, ways: Ways, { center }: Disc): Chute | undefined => {
    const descent = shaftDescent(context);
    if (!descent) return undefined;

    const { well, landingSweep } = chuteLook;
    const { corners, fall } = chuteRun(context, descent.depth);
    const [first, second] = corners;
    const path: Vec2[] = [center, first];
    const stairTop = headingTo(center, first) + Math.PI;
    return {
        floor: unionOf([padField(first), ribbonField({ path, halves: [wayHalf, wayHalf], cuts: [] })]),
        path: [polar(center, headingTo(center, first), well + 0.6), first],
        // The well, but for a landing before the stair's top step.
        well: [center, ...arcPath(center, well, stairTop, stairTop + Math.PI * 2 - landingSweep, 28)],
        gaps: [
            chuteGap(first, second),
            ...[0.6, 1.2, 1.8, 2.4].map((out) => rectAround(polar(center, stairTop - 0.03, out), 0.35)),
        ],
        build: () => {
            addChuteTower(context, center, descent.depth, descent.side, stairTop);
            addChuteSlides(context, corners, { top: 0, fall }, ways.look.guard);
            const [before, foot] = corners.slice(-2);
            addChuteLanding(context, center, descent, [before, foot], ways.look.guard);
        },
    };
};

/** The great climb at the foot of the sky: how high it is at the least, how steeply its slides may fall, and the least room over a way. */
const ascentLook = { least: 20, falls: [6.5, 11.5], clearance: 2.7, bridge: 3.8 } as const;

/**
 * The corners slides fall round from beside the opening at `side`, `level` up, down to the floor: off along
 * the side next to it first, in as few runs as leave room under them for every way in at the floor. Nothing where none do.
 */
const ascentCorners = (context: ChunkContext, side: Side, level: number): Vec2[] | undefined => {
    const round = chuteCorners(context.size);
    const start = round.findIndex(({ next }) => next === side);
    const mouths = mouthsOf(context);
    const [gentle, steep] = ascentLook.falls;
    const length = context.size - 2 * (chuteLook.inset + chuteLook.pad);
    for (let runs = Math.ceil(level / steep); runs <= Math.floor(level / gentle); runs++)
        for (const turn of [1, -1]) {
            // The corner at the end of the opening's side that turns off it.
            const first = turn > 0 ? start + 1 : start;
            const corner = (index: number) => round[(((first + turn * index) % 4) + 4) % 4];
            const last = corner(runs).point;
            const under = turn > 0 ? corner(runs - 1).next : corner(runs).next;
            const axis = under === 'n' || under === 's' ? 0 : 1;
            const clear = mouths
                .filter((mouth) => mouth.side === under)
                .every((mouth) => {
                    const from = Math.abs(mouth.along - last[axis]) - mouthSpread(mouth) - chuteLook.pad;
                    return ((level / runs) * from) / length > ascentLook.clearance;
                });
            if (clear) return Array.from({ length: runs + 1 }, (_, index) => corner(index).point);
        }
    return undefined;
};

/**
 * The floor high at the head of the great climb, `level` up: from the last step of the tower at `top` out over its
 * wall, on to the opening, and to the corner the slides set off from; railed, but where any of them begins.
 */
const addAscentHead = (
    context: ChunkContext,
    look: StairLook,
    {
        opening,
        center,
        top,
        corners: [first, second],
    }: { opening: RaisedOpening; center: Vec2; top: Vec2; corners: readonly Vec2[] },
): void => {
    const { level, side, span } = opening;
    const outward = outwardOf(side);
    const half = (towerSizes[0].outer - towerSizes[0].inner) / 2;
    const bridgeEnd = polar(top, outward, ascentLook.bridge);
    const crossing = crossingAt(context, side, span);
    const mouth = mouthEnd(context, { side, half: wayHalf, ...crossing });
    const reach = towerReach(towerSizes[0]);
    const bridge = ribbonField({
        path: [top, bridgeEnd],
        halves: [half, half],
        // Just short of the last step, off the grid the outline is traced on, which would break it there.
        cuts: [{ point: polar(top, outward, -0.03), heading: outward + Math.PI }],
    });
    const beyond = unionOf([
        ribbonField(
            wayAcross({ point: polar(top, outward, 3.2), heading: outward + Math.PI, half, stops: false }, mouth),
        ),
        ...(first
            ? [ribbonField({ path: [bridgeEnd, first], halves: [half, wayHalf], cuts: [] }), padField(first)]
            : []),
    ]);
    const field: WayField = (point) =>
        Math.min(bridge(point), Math.max(beyond(point), reach + 0.05 - distanceBetween(point, center)));
    const chains = paveField(context, field, { material: glassOf(context), thickness: glass.thickness, level });
    const gaps = [rectAround(top, half + 0.1, half + 0.1), ...(first ? [chuteGap(first, second)] : [])];
    for (const chain of chains)
        addPathGuard(context, chain, level, { ...look.guard, gaps: stretchesWithin(chain, gaps) });
};

/**
 * The great climb from the land up to the ways over the clouds: a tall round tower standing in the middle of the room,
 * its stair winding up to a floor of glass by the opening. In the worlds whose slides wind, straight slides fall from
 * there side after side round the tower to the ways at its foot. Nothing where the room climbs to no single opening
 * high enough.
 */
const planAscent = (context: ChunkContext, look: StairLook): { ways: Ways; slides?: Chute } | undefined => {
    const [opening, ...others] = raisedOpenings(context);
    if (!opening || others.length || opening.level < ascentLook.least) return undefined;

    // Where one straight slide comes down out of the sky (`design/skySlides.ts`), none winds round the tower.
    const corners = context.info.skySlides ? [] : ascentCorners(context, opening.side, opening.level);
    if (!corners) return undefined;

    const { size: chunk } = context;
    const [size] = towerSizes;
    const frame = wallFrame(opening.side);
    const center: Vec2 = [chunk / 2, chunk / 2];
    const { along } = crossingAt(context, opening.side, opening.span);
    const hand = along < chunk / 2 ? 1 : -1;
    const line = chunk / 2 - hand * towerWalkingLine(size);
    const half = (size.outer - size.inner) / 2;
    const top = frame.point(line, chunk / 2 - worldConfig.wallHalfThickness);
    const tower: Tower = {
        kind: 'tower',
        center,
        reach: towerReach(size),
        aloft: frame.rect([line - half, line + half], [0, chunk / 2]),
        bridge: { along: line, half, hand },
        build: () => {
            buildTower(context, look, { center, size, top, level: opening.level, heading: outwardOf(opening.side) });
            addAscentHead(context, look, { opening, center, top, corners });
        },
    };
    const ends = mouthsOf(context).map((mouth) => mouthEnd(context, mouth));
    const ways: Ways = { ribbons: connect(ends, [tower], tower), climbs: [tower], look, spots: [] };
    if (!corners.length) return { ways };

    const [before, last] = corners.slice(-2);
    const landing = [ringPoint(tower, last), last];
    return {
        ways,
        slides: {
            floor: unionOf([padField(last), ribbonField({ path: landing, halves: [wayHalf, wayHalf], cuts: [] })]),
            path: landing,
            gaps: [chuteGap(last, before)],
            build: () =>
                addChuteSlides(
                    context,
                    corners,
                    { top: opening.level, fall: opening.level / (corners.length - 1) },
                    look.guard,
                ),
        },
    };
};

/** A stretch of the one straight slide out of the sky in the room's own frame, and the way it runs down. */
type StraightSlide = SkySlide & { heading: number };

/** The slides out of the sky across the room. */
const straightSlides = ({ info, size }: ChunkContext): StraightSlide[] =>
    (info.skySlides ?? []).map(({ from, top, foot, zone }) => {
        const [x, z] = [info.coordinates.x * size, info.coordinates.z * size];
        const here = ([px, py, pz]: Vec3): Vec3 => [px - x, py - info.elevation, pz - z];
        return {
            from: [from[0] - x, from[1] - z],
            top: here(top),
            foot: here(foot),
            zone,
            heading: Math.atan2(foot[2] - top[2], foot[0] - top[0]),
        };
    });

/** The signed distance from the edge of the square landing of a slide round `center`, turned to run as it does. */
const landingField =
    (center: Vec2, heading: number): WayField =>
    ([x, z]) => {
        const [dx, dz] = [x - center[0], z - center[1]];
        const [along, across] = [
            dx * Math.cos(heading) + dz * Math.sin(heading),
            dz * Math.cos(heading) - dx * Math.sin(heading),
        ];
        return Math.max(Math.abs(along), Math.abs(across)) - skySlideConfig.pad;
    };

/** A landing of the slide out of the sky, joined to the ways of its room, the rail open where the slide begins or ends. */
type SlideLanding = { floor: WayField; path: Vec2[]; gap: Rect };

/** The landings of the slides out of the sky that lie in the room: one beside the way at a slide's head, one by the tower at its foot. */
const slideLandings = (context: ChunkContext, { climbs, hub }: Ways): SlideLanding[] => {
    const { size } = context;
    const { pad, width } = skySlideConfig;
    const tower = climbs.find((climb) => climb.kind === 'tower');
    const joined = (point: Vec2) => (tower ? ringPoint(tower, point) : (hub?.center ?? [size / 2, size / 2]));
    return straightSlides(context).flatMap(({ from, top, foot, heading }) =>
        [
            { end: top, sense: -1, level: top[1], to: () => from },
            { end: foot, sense: 1, level: foot[1], to: joined },
        ].flatMap(({ end, sense, level, to }): SlideLanding[] => {
            const edge: Vec2 = [end[0], end[2]];
            const center = polar(edge, heading, sense * pad);
            // The slide says how high it sets off with the slopes of the ways, which its landing is lifted by after.
            const floor = swellAt(context.info.swell, edge);
            if (Math.abs(level - floor) > 0.05 || !insideChunk(context, [center], 0)) return [];

            const path = [to(center), center];
            return [
                {
                    floor: unionOf([
                        landingField(center, heading),
                        ribbonField({ path, halves: [wayHalf - 0.1, wayHalf - 0.1], cuts: [] }),
                    ]),
                    path,
                    gap: rectAround(edge, width / 2 + 0.04),
                },
            ];
        }),
    );
};

/** How a spine runs under the slide out of the sky: how far under its bed, and how far apart its struts stand. */
const slideSpine = { under: 0.75, every: 3 } as const;

/** What a slide out of the sky is made of, the same in every room it crosses. */
const straightLooks = {
    skyway: { bed: 'skyGlassAmber', metal: 'heavenWhite', glow: skyGlows.fair.material },
    fallenSky: { bed: 'skyGlassRuby', metal: 'hellBasalt', glow: skyGlows.fallen.material },
} as const satisfies Record<SkySlide['zone'], Record<'bed' | 'metal' | 'glow', MaterialKey>>;

/**
 * The room's stretch of each slide out of the sky: its bed of glass, its rims lined with light, and under it the spine that
 * carries it from end to end through the air.
 */
const buildStraightSlides = (context: ChunkContext): void => {
    const { mesh, size } = context;
    const within: Rect = { x0: 0, z0: 0, x1: size, z1: size };
    const { width } = skySlideConfig;
    for (const { top, foot: end, heading, zone } of straightSlides(context)) {
        const { glow, metal, bed } = straightLooks[zone];
        const [from, to]: Vec2[] = [
            [top[0], top[2]],
            [end[0], end[2]],
        ];
        const length = distanceBetween(from, to);
        addSlide(context, {
            top: from,
            heading,
            length,
            from: top[1],
            to: end[1] + 0.02,
            width,
            material: bed,
            sideMaterial: metal,
            within,
        });
        const share = shareWithin(from, to, within);
        if (!share) continue;

        const at = (along: number, across: number, lift: number): Vec3 => {
            const [x, z] = polar(polar(from, heading, along), heading + Math.PI / 2, across);
            return [x, top[1] + ((end[1] - top[1]) * along) / length + lift, z];
        };
        const [start, stop] = share.map((each) => each * length);
        for (const across of [1, -1])
            mesh.tube(
                glow,
                at(start, across * (width / 2 + 0.04), 0.44),
                at(stop, across * (width / 2 + 0.04), 0.44),
                0.022,
                5,
            );
        const { under, every } = slideSpine;
        const [first, last] = [Math.max(start, every), Math.min(stop, length - every)];
        if (last <= first) continue;

        mesh.tube(metal, at(first, 0, -under), at(last, 0, -under), 0.09, 6);
        for (let along = Math.ceil(first / every) * every; along <= last; along += every)
            for (const across of [1, -1])
                mesh.tube(metal, at(along, 0, -under), at(along, (across * width) / 2, -0.12), 0.035, 4);
    }
};

/** The point on the chunk's border `along` the side `side`. */
const borderPoint = (size: number, side: Side, along: number): Vec2 => {
    const points: Record<Side, Vec2> = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] };
    return points[side];
};

/**
 * Lays the floor of the ways over all `field` leaves open: of stone, or of glass in panes where their bridge is
 * (`skyBridges`), its `terraces` of stone or now and then of glass too where one is `plainTerrace`, nothing standing on it. Returns its traced sides.
 */
const layFloor = (
    context: ChunkContext,
    ways: Ways,
    {
        field,
        terraces,
        cut,
        well,
        plainTerrace,
    }: {
        field: WayField;
        terraces: WayField | undefined;
        cut?: WayField;
        well?: readonly Vec2[];
        plainTerrace: boolean;
    },
): Vec2[][] => {
    const stone: { material: MaterialKey; thickness: number; level: number } = {
        material: 'skyPaving',
        thickness: slabThickness,
        level: 0,
    };
    const { random } = context;
    const { glazed } = bridgeOf(context);
    const stoneTerraces = !glazed || !plainTerrace || !random.chance(glass.terraceOdds);
    const chains = paveField(
        context,
        field,
        glazed ? { ...stone, material: glassOf(context), thickness: glass.thickness } : stone,
        well,
    );
    if (glazed) {
        for (const ribbon of ways.ribbons) addPaneJoints(context, ribbon, terraces);
        if (terraces && stoneTerraces)
            paveField(
                context,
                cut ? (point) => Math.max(terraces(point), -cut(point)) : terraces,
                { ...stone, level: 0.02 },
                well,
            );
    }
    return chains;
};

/** Carries each of the room's ways on its bridge, clear of its terrace, its stairs and its other ways. */
const carryWays = (context: ChunkContext, { ribbons, climbs, hub }: Ways): void => {
    const { size } = context;
    const bridge = bridgeOf(context);
    const slides = straightSlides(context);
    const { pad, width } = skySlideConfig;
    // A bridge leaves room beside it for the landing a slide sets off from, and under it for one that passes there.
    const clearOfSlides = (point: Vec2) =>
        slides.every(({ top, foot: end, heading }) => {
            const back = polar([top[0], top[2]], heading, -2 * pad);
            return (
                distanceBetween(point, closestOnSegment(point, back, [end[0], end[2]])) > besideWay + width / 2 + 0.2
            );
        });
    for (const ribbon of ribbons) {
        const others = ribbons.filter((other) => other !== ribbon).map(ribbonField);
        buildBridge(context, bridge, {
            path: ribbon.path.filter((point) => point.every((value) => value > -1e-6 && value < size + 1e-6)),
            half: Math.max(...ribbon.halves),
            isFree: (point) =>
                clearOfClimbs(climbs, point, besideWay) &&
                clearOfSlides(point) &&
                (!hub || distanceBetween(point, hub.center) > hub.radius + 0.6) &&
                others.every((field) => field(point) > besideWay),
        });
    }
};

/**
 * Lays a room over the clouds: cuts away the floor for the sky below, and lays the railed ways from every
 * opening at the floor, every stair's foot and every tower's round terrace, as one slab traced round them
 * all, and carried on a bridge of one kind (`skyBridges`). The middle of every way is kept clear, and every other
 * spot of floor is taken but what the room sets on its round terrace. A room no way crosses is open air. The land lies
 * far below.
 */
export const layWays = (context: ChunkContext, options: WayOptions = {}): LaidWays => {
    const { size } = context;
    context.floorHoles.push({ x0: 0, z0: 0, x1: size, z1: size });
    context.steadily(() => buildLandBelow(context.mesh, context.info, landStep, landClearance));
    const look = stairLookFor(context);
    context.placement.reserve({ x0: 0, z0: 0, x1: size, z1: size });
    context.steadily(() => buildStraightSlides(context));
    if (!mouthsOf(context).length && !raisedOpenings(context).length)
        return {
            ribbons: [],
            climbs: [],
            look,
            spots: [],
            field: () => Number.POSITIVE_INFINITY,
            sides: [],
            gaps: [],
            hasChute: false,
        };

    const { guard } = bridgeOf(context);
    const ascent = options.foot ? planAscent(context, look) : undefined;
    const ways = ascent?.ways ?? planWays(context, look, options);
    const towers = ways.climbs.flatMap((climb) => (climb.kind === 'tower' ? [climb] : []));
    const chute = ascent?.slides ?? (options.chute && ways.hub ? planChute(context, ways, ways.hub) : undefined);
    const discs = [
        ...(ways.hub ? [ways.hub] : []),
        ...towers.map((tower): Disc => ({ center: tower.center, radius: tower.reach + padRing })),
    ];
    const terraces = unionOf(
        discs.map(
            ({ center, radius }): WayField =>
                (point) =>
                    distanceBetween(point, center) - radius,
        ),
    );
    const landings = slideLandings(context, ways);
    const ground = unionOf([
        ...ways.ribbons.map(ribbonField),
        terraces,
        ...(chute ? [chute.floor] : []),
        ...landings.map(({ floor }) => floor),
    ]);
    const well = chute?.well;
    const cut = well && polygonField(well);
    const field: WayField = cut ? (point) => Math.max(ground(point), -cut(point)) : ground;
    const chains = layFloor(context, ways, {
        field,
        terraces: discs.length ? terraces : undefined,
        cut,
        well,
        plainTerrace: options.hub === undefined && towers.length === 0,
    });
    const feet = [
        ...ways.climbs.flatMap((climb) => (climb.kind === 'flight' ? [expandRect(climb.ground, 0.02)] : [])),
        ...(chute?.gaps ?? []),
        ...landings.map(({ gap }) => gap),
    ];
    for (const chain of chains) addPathGuard(context, chain, 0, { ...guard, gaps: stretchesWithin(chain, feet) });
    borderGuards(context, mouthsOf(context), guard);
    for (const climb of ways.climbs) climb.build();
    chute?.build();
    const lanes = [
        ...ways.ribbons.map(({ path }) => path),
        ...(chute ? [chute.path] : []),
        ...landings.map(({ path }) => path),
    ].flatMap((path) => path.map((point) => rectAround(point, 0.5)));
    context.keptClear.push(...lanes, ...(well ? [expandRect(boundsOf(well), 0.3)] : []));
    if (!chute && !towers.length) carryWays(context, ways);
    return { ...ways, field, sides: chains, gaps: feet, hasChute: chute !== undefined };
};

/** A free spot `radius` across on the round terrace, off the ways across it and clear of its tower, or nothing. */
export const terraceSpot = (context: ChunkContext, ways: Ways, radius: number): Vec2 | undefined => {
    const { random } = context;
    const { hub } = ways;
    if (!hub) return undefined;
    for (let attempt = 0; attempt < 12; attempt++) {
        const position = polar(
            hub.center,
            random.range(0, Math.PI * 2),
            Math.sqrt(random.next()) * (hub.radius - radius - 0.35),
        );
        const spot = rectAround(position, radius);
        if (context.isKeptClear(position, radius) || ways.spots.some((other) => rectsOverlap(spot, other))) continue;
        const onStairs = ways.climbs.some(
            (climb) => climb.kind === 'tower' && distanceBetween(position, climb.center) < climb.reach + radius + 0.3,
        );
        if (onStairs) continue;

        ways.spots.push(spot);
        return position;
    }
    return undefined;
};

/** Whether a thing reaching `reach` round `position` keeps off every stair, slide, tower and bridge. */
const clearOfClimbs = (climbs: readonly Climb[], position: Vec2, reach: number): boolean =>
    climbs.every((climb) =>
        climb.kind === 'tower'
            ? distanceBetween(position, climb.center) > climb.reach + reach + 0.3 &&
              !rectsOverlap(climb.aloft, rectAround(position, reach + 0.3))
            : !rectsOverlap(climb.span, rectAround(position, reach + 0.3)),
    );

/** Now and then a bench facing the middle of the round terrace, where there is one. */
export const furnishWays = (context: ChunkContext, ways: LaidWays): void => {
    const { hub } = ways;
    if (!hub || !context.random.chance(0.4)) return;

    const position = terraceSpot(context, ways, 1.1);
    if (position)
        addWhiteBench(context, {
            position,
            turns: turnsToward([hub.center[0] - position[0], hub.center[1] - position[1]]),
        });
};

/**
 * A way over the clouds: railed white stone, or now and then glass with the sky beneath it, running long and
 * straight or sweeping in a long curve from opening to opening, the sea of cloud far below and a lamp of soft
 * light by the rail.
 */
const cloudWalk: Archetype = {
    zone: 'skyway',
    label: 'Path above the clouds',
    weight: 3,
    holdsOddities: false,
    build: (context) => furnishWays(context, layWays(context)),
};

/**
 * A stair straight up into the sky to the next height, a slide beside it coming back down, or a round tower
 * where the climb is too tall. The layout builds it only where there is somewhere to climb to.
 */
const skyStair: Archetype = {
    zone: 'skyway',
    label: 'Stair into the sky',
    weight: 0,
    connector: 1,
    holdsOddities: false,
    build: (context) => furnishWays(context, layWays(context)),
};

/**
 * An island adrift in the sky: a round lawn in flower with a tree in blossom on it, its underside a cone of
 * rock hanging over the clouds, and ways of white stone sweeping out from it.
 */
const skyIsland: Archetype = {
    zone: 'skyway',
    label: 'Island in the sky',
    weight: 1.3,
    holdsOddities: false,
    build: (context) => {
        const { random, mesh } = context;
        const ways = layWays(context, { hub: 3.4 });
        const { hub } = ways;
        if (!hub) return;
        const { center, radius } = hub;
        mesh.polygon('heavenLawn', arcPath(center, radius - 0.05, 0, Math.PI * 2, 40).slice(0, -1), 0.01, 'up');
        mesh.lathe(
            'canyonRockBuff',
            [center[0], -slabThickness, center[1]],
            [
                [radius, 0],
                [radius * 0.8, -1.2],
                [radius * 0.45, -3.4],
                [radius * 0.12, -6],
                [0, -6.6],
            ],
            12,
        );
        const tree = terraceSpot(context, ways, 1.2);
        if (tree)
            context.withFrame({ position: tree, turns: 0 }, () =>
                addBlossomTree(context, [0, 0], random.range(3.2, 4.2), random.chance(0.6) ? 'blossomPink' : 'blossom'),
            );
        for (let tuft = 0; tuft < 120; tuft++) {
            const point = polar(center, random.range(0, Math.PI * 2), Math.sqrt(random.next()) * (radius - 0.4));
            const spot = rectAround(point, 0.12);
            if (!ways.spots.some((other) => rectsOverlap(spot, other)) && !context.isKeptClear(point, 0.12))
                addGrassTuft(
                    context,
                    random,
                    point,
                    random.range(0.25, 0.5),
                    random.chance(0.7) ? 'flowerTuft' : 'grassTuft',
                );
        }
        furnishWays(context, ways);
    },
};

/**
 * A gate in the clouds: a white arch standing across the round terrace where the ways meet, and a rainbow
 * arching over all of it, its feet lost in the cloud below.
 */
const cloudGate: Archetype = {
    zone: 'skyway',
    label: 'Gate in the clouds',
    weight: 0.9,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const ways = layWays(context, { hub: 3.2 });
        const { hub } = ways;
        if (hub) {
            const way = ways.ribbons[0]?.path;
            const [dx, dz] = way ? [way[2][0] - way[0][0], way[2][1] - way[0][1]] : [1, 0];
            // The arch faces the first way in, so it walks straight through.
            const turns: QuarterTurns = Math.abs(dx) > Math.abs(dz) ? 0 : 1;
            const width = 4.2;
            const spot = rectAround(hub.center, turns === 0 ? 0.3 : width / 2, turns === 0 ? width / 2 : 0.3);
            ways.spots.push(spot);
            addArchway(
                context,
                { position: hub.center, turns, elevation: 0 },
                { width, height: 4.2, opening: 3, spring: 2.8, thickness: 0.4 },
            );
        }
        if (!fallen(context))
            addRainbow(context, [size / 2, -8, size / 2], random.range(14, 17), random.range(0, Math.PI));
        furnishWays(context, ways);
    },
};

/**
 * The slide into hell: the ways of hell on earth meet on a round terrace crowning a tower of black rock, and
 * from beside it straight slides run down and down round the tower, through the storm in the cloud, to a
 * doorway into hell far below. It stands only above a room of hell it can descend to.
 */
const hellChute: Archetype = {
    zone: 'fallenSky',
    label: 'The slide into hell',
    weight: 0,
    holdsOddities: false,
    descender: { weight: 4, drops: [13.5, 90], into: ['hell'] },
    build: (context) => furnishWays(context, layWays(context, { hub: chuteLook.hub, chute: true })),
};

/**
 * The land at the foot of the sky in flower round the ways, with a tree or two in blossom, or left bare under hell
 * on earth. Nobody walks on it: the ways cross it a step above.
 */
const growLand = (context: ChunkContext, ways: LaidWays): void => {
    const { random, size, info } = context;
    const { aloft } = info.zone;
    if (!aloft || fallen(context)) return;

    const spotOf = (margin: number) =>
        [random.range(margin, size - margin), random.range(margin, size - margin)] as Vec2;
    const onLand = (position: Vec2, draw: () => void) =>
        context.withFrame(
            { position, turns: 0, elevation: landBelowAt(info, aloft.depth, position, landClearance) },
            draw,
        );
    context.outOfReach(() => {
        for (let tree = random.integer(...foot.trees); tree > 0; tree--) {
            const position = spotOf(2);
            if (ways.field(position) < 2.2 || !clearOfClimbs(ways.climbs, position, 1.6)) continue;
            onLand(position, () =>
                addBlossomTree(context, [0, 0], random.range(3.2, 4.6), random.pick(['blossom', 'blossomPink'])),
            );
        }
        for (let tuft = 0; tuft < foot.tufts; tuft++) {
            const position = spotOf(0.3);
            if (ways.field(position) > 0.3)
                onLand(position, () => addGrassTuft(context, random, [0, 0], random.range(0.35, 0.7), 'flowerTuft'));
        }
    });
};

/**
 * The foot of the sky: where the hills end, the ways cross them a step above the flowers to a tall round tower
 * standing on the ground, and climb it to the ways far overhead. One long straight slide comes down beside it from
 * several rooms back along the ways (`design/skySlides.ts`), or in older worlds slides fall round the tower. Where the
 * climb is low, a small tower or a straight stair makes it, a straight slide beside it. The layout builds it wherever a
 * room over the clouds lies beside open ground, and wherever a lane leaves the sky.
 */
const skyFoot: Archetype = {
    zone: 'skyway',
    label: 'Foot of the sky',
    weight: 0,
    connector: 0,
    holdsOddities: false,
    build: (context) => {
        const ways = layWays(context, { foot: true });
        furnishWays(context, ways);
        growLand(context, ways);
    },
};

/**
 * The first room of a dream over the clouds, outside the door of a home that hangs among them: the same tall tower, with no
 * land under it, its wall going down through the clouds and its terrace in the open air.
 */
const cloudTower: Archetype = {
    zone: 'skyway',
    label: 'Tower out of the clouds',
    weight: 0,
    connector: 0,
    holdsOddities: false,
    build: (context) => furnishWays(context, layWays(context, { foot: true })),
};

/**
 * The way down out of the sky: straight slides falling side after side round a hollow tower, to the door of a built
 * place far below, and a stair winding up inside it. The layout builds it only where a lane comes to one.
 */
const skyChute: Archetype = {
    zone: 'skyway',
    label: 'Slides out of the sky',
    weight: 0,
    holdsOddities: false,
    descender: { weight: 0, drops: [13.5, 90] },
    build: (context) => furnishWays(context, layWays(context, { hub: chuteLook.hub, chute: true })),
};
const stormChute: Archetype = { ...skyChute, zone: 'fallenSky', label: 'Slides out of the red sky' };

/** The odds that something alive swims by in the open air over the clouds. */
const swimsBy = 0.05;

/**
 * The open air between the ways over the clouds, with nothing in it but the land far below; and once in a long while a
 * whale, a shoal or jellyfish swimming past.
 */
const openSky: Archetype = {
    zone: 'skyway',
    label: 'Open sky',
    weight: 0,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        growLand(context, layWays(context));
        if (fallen(context) || !random.chance(swimsBy) || context.info.skySlides?.length) return;

        const thing = pickAdrift(context);
        const position: Vec2 = [random.range(5, size - 5), random.range(5, size - 5)];
        addAdrift(
            context,
            thing,
            { position, elevation: random.range(-7, 5), yaw: random.range(0, Math.PI * 2) },
            {
                glass: glassOf(context),
                glow: glowOf(context),
            },
        );
    },
};

/** Hell on earth: the same ways over the clouds, gone dark. Its gates stand with no rainbow over them. */
const fallenWalk: Archetype = { ...cloudWalk, zone: 'fallenSky', label: 'Path above the storm' };
const fallenStair: Archetype = { ...skyStair, zone: 'fallenSky', label: 'Stair into the red sky' };
const fallenFoot: Archetype = { ...skyFoot, zone: 'fallenSky', label: 'Foot of the red sky' };
const stormTower: Archetype = { ...cloudTower, zone: 'fallenSky', label: 'Tower out of the storm' };
const fallenGate: Archetype = { ...cloudGate, zone: 'fallenSky', label: 'Gate over the storm' };
const stormSky: Archetype = { ...openSky, zone: 'fallenSky', label: 'Open sky over the storm' };

export const skywayArchetypes = {
    cloudWalk,
    openSky,
    stormSky,
    skyChute,
    stormChute,
    skyStair,
    skyFoot,
    cloudTower,
    skyIsland,
    cloudGate,
    fallenWalk,
    fallenStair,
    fallenFoot,
    stormTower,
    fallenGate,
    hellChute,
} satisfies Record<string, Archetype>;
