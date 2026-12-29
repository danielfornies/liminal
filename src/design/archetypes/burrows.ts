import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import {
    type Burrow,
    type BurrowFinish,
    type BurrowPit,
    type BurrowShape,
    type BurrowSpace,
    buildBurrow,
    type Hollowed,
    snapToBurrow,
} from '../../construction/elements/burrows';
import { addBulb } from '../../construction/elements/lighting';
import { addTank } from '../../construction/props/basementProps';
import { addBoneHeap, drawCandle } from '../../construction/props/catacombProps';
import { addCableDrum, addCrateStack } from '../../construction/props/sculptureProps';
import { addServiceDrum } from '../../construction/props/serviceProps';
import { addSmallThing } from '../../construction/props/smallThings';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectCenter } from '../../shared/rect';
import type { Axis, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { anyWay, fixtureState, randomTurns } from './recipes';

/**
 * Rooms that are mostly solid: a hall inside each opening, a chamber somewhere in the middle, and between
 * them only passages too low to walk upright, too narrow to pass two abreast, or flooded to the waist under
 * a vault that leaves a hand's breadth over the head. They are the small end of every zone's range of
 * sizes, and its creepiest: the dark is close, and there is one way on.
 */

/** How a zone shapes its passages: their width, and how they are roofed, sunk and lit. */
type PassageStyle = {
    width: Vec2;
    roof: BurrowShape['roof'];
    /** Height of the passage walls, where the vault springs or the soffit runs. */
    spring: Vec2;
    /** Floor sunk under water through the passages and the chamber, its depth below the floor plane. */
    flooded?: number;
    /** How tall the halls stand, at most the zone's ceiling. */
    hallHeight: number;
};

/** Where each opening's hall lies, and the passage from it to the chamber, `mouth` wide across its axis. */
type Approach = { side: Side; hall: Rect; passage: Rect; axis: Axis; mouth: Vec2 };

/** A burrow laid out for the chunk: the chamber, and each opening's way in to it. */
type BurrowLayout = { burrow: Burrow; chamber: Rect; approaches: Approach[]; shape: BurrowShape };

const inward: Record<Side, 1 | -1> = { n: 1, s: -1, w: 1, e: -1 };

/** Runs along a side: x on the north and south, z on the west and east. */
const alongAxis = (side: Side): Axis => (side === 'n' || side === 's' ? 'x' : 'z');

/** A rectangle from ranges along a side and in from it. */
const sideRect = (side: Side, along: Vec2, depth: Vec2, size: number): Rect => {
    const [d0, d1] = side === 'n' || side === 'w' ? depth : [size - depth[1], size - depth[0]];
    return alongAxis(side) === 'x'
        ? { x0: along[0], x1: along[1], z0: d0, z1: d1 }
        : { x0: d0, x1: d1, z0: along[0], z1: along[1] };
};

/** Steps out of the water: as many as it takes, each about this tall, and this deep. */
const stepRise = 0.25;
const stepTread = 0.3;

/** The chamber in the middle: big enough for any passage to meet it, and far enough in for each to be long. */
const placeChamber = (context: ChunkContext, width: number, hallDepth: number): Rect => {
    const { random, size } = context;
    const half = () => snapToBurrow(Math.max(random.range(1.3, 2.6), width / 2 + 0.4));
    const [halfX, halfZ] = [half(), half()];
    const centre = (extent: number) => {
        const low = hallDepth + 1.4 + extent;
        return snapToBurrow(random.range(low, size - low));
    };
    const [cx, cz] = [centre(halfX), centre(halfZ)];
    return { x0: cx - halfX, x1: cx + halfX, z0: cz - halfZ, z1: cz + halfZ };
};

/**
 * The way in from the opening at `side`: a hall along the wall from the opening to where a passage of
 * `width` lines up with the chamber, and the passage on in to it.
 */
const approachFrom = (
    context: ChunkContext,
    side: Side,
    span: Vec2,
    chamber: Rect,
    width: number,
    hallDepth: number,
): Approach => {
    const { random, size } = context;
    const axis = alongAxis(side);
    const [lo, hi] = axis === 'x' ? [chamber.x0, chamber.x1] : [chamber.z0, chamber.z1];
    const opening = (span[0] + span[1]) / 2;
    const middle = snapToBurrow(
        Math.min(hi - width / 2 - 0.2, Math.max(lo + width / 2 + 0.2, opening + random.range(-1.5, 1.5))),
    );
    const mouth: Vec2 = [middle - width / 2, middle + width / 2];
    const along: Vec2 = [
        snapToBurrow(Math.max(0, Math.min(span[0] - 0.4, mouth[0] - 0.4))),
        snapToBurrow(Math.min(size, Math.max(span[1] + 0.4, mouth[1] + 0.4))),
    ];
    const chamberIn = { n: chamber.z0, s: size - chamber.z1, w: chamber.x0, e: size - chamber.x1 }[side];
    return {
        side,
        hall: sideRect(side, along, [0, hallDepth], size),
        passage: sideRect(side, mouth, [hallDepth, chamberIn], size),
        axis: axis === 'x' ? 'z' : 'x',
        mouth,
    };
};

/** The water through a flooded approach: down steps in its hall, on through its passage. */
const floodApproach = (approach: Approach, depth: number, descent: number, hallDepth: number, size: number) => [
    { rect: approach.passage, floor: -depth, water: true },
    {
        rect: sideRect(approach.side, approach.mouth, [hallDepth - descent, hallDepth], size),
        floor: -depth,
        water: true,
        // The steps climb back towards the opening.
        stepsFrom: { axis: approach.axis, towards: -inward[approach.side] as 1 | -1 },
    },
];

/**
 * Lays out the chunk's burrow: a hall in from each opening, a chamber whose sides line up with every
 * passage, and straight passages between. Flooded burrows sink the passages and the chamber, with steps
 * down in each hall.
 */
const layBurrow = (context: ChunkContext, style: PassageStyle): BurrowLayout => {
    const { random, size } = context;
    // Even on the carving grid, so the passage's middle lies on it too.
    const width = snapToBurrow(random.range(...style.width) / 2) * 2;
    const spring = random.range(...style.spring);
    const depth = style.flooded ?? 0;
    const steps = depth > 0 ? Math.max(2, Math.round(depth / stepRise)) : 0;
    const descent = depth > 0 ? steps * stepTread + 0.4 : 0;
    const hallDepth = snapToBurrow(Math.max(random.range(1.5, 2.3), descent + 1));
    const chamber = placeChamber(context, width, hallDepth);
    const open = sides.flatMap((side) => {
        const span = openSpanOf(context.info.edges[side].shape);
        return span ? [{ side, span }] : [];
    });
    const approaches = open.map(({ side, span }) => approachFrom(context, side, span, chamber, width, hallDepth));
    const spaces: BurrowSpace[] = [
        { kind: 'hall', rect: chamber },
        ...approaches.flatMap(({ hall, passage, axis }): BurrowSpace[] => [
            { kind: 'hall', rect: hall },
            { kind: 'passage', rect: passage, axis },
        ]),
    ];
    const pits: BurrowPit[] = depth
        ? [
              ...approaches.flatMap((approach) => floodApproach(approach, depth, descent, hallDepth, size)),
              { rect: chamber, floor: -depth, water: true },
          ]
        : [];
    const tops = open.map(({ side }) => edgeOpeningTop(context, side) + 0.4);
    const hallHeight = Math.min(context.ceilingHeight, Math.max(style.hallHeight, ...tops));
    const crown = style.roof === 'vault' ? spring + width / 2 : spring;
    // Upright, no body stands under the crown less a hand; a body wading in the flood stands that much lower.
    const shape: BurrowShape = { roof: style.roof, spring, headroom: crown - 0.1, hallHeight };
    return { burrow: { spaces, pits }, chamber, approaches, shape };
};

/**
 * Keeps the way through clear of anything placed later: the halls, and across the chamber a strip on
 * from each passage and a cross through its middle, which every strip meets. What is left of the
 * chamber, its corners, is where things may stand.
 */
const keepWayClear = (context: ChunkContext, { approaches, chamber }: BurrowLayout): void => {
    const [cx, cz] = rectCenter(chamber);
    const strips: Rect[] = [
        { ...chamber, z0: cz - 0.45, z1: cz + 0.45 },
        { ...chamber, x0: cx - 0.45, x1: cx + 0.45 },
        ...approaches.map(({ mouth, axis }) =>
            axis === 'z' ? { ...chamber, x0: mouth[0], x1: mouth[1] } : { ...chamber, z0: mouth[0], z1: mouth[1] },
        ),
    ];
    for (const rect of [...strips, ...approaches.map(({ hall }) => hall)]) context.placement.reserve(rect);
    context.keptClear.push(...strips, ...approaches.map(({ passage }) => passage));
};

/** The middles of the chamber's four corners, for things to stand in, out of the way. */
const chamberCorners = ({ chamber }: BurrowLayout): Vec2[] => {
    const inset = 0.45;
    return [
        [chamber.x0 + inset, chamber.z0 + inset],
        [chamber.x1 - inset, chamber.z0 + inset],
        [chamber.x0 + inset, chamber.z1 - inset],
        [chamber.x1 - inset, chamber.z1 - inset],
    ];
};

/** Lamps' odds of being dead or flickering in passages where nobody comes. */
const neglected = { flickering: 0.3, dead: 0.45 };

/** Points along the middle of `passage`, `spacing` apart, and the wall each is fixed to. */
const alongPassage = (approach: Approach, spacing: number, offset: number): { at: Vec2; wall: Vec2 }[] => {
    const { passage, axis } = approach;
    const [start, end] = axis === 'x' ? [passage.x0, passage.x1] : [passage.z0, passage.z1];
    const length = end - start;
    const count = Math.floor(length / spacing);
    const points: { at: Vec2; wall: Vec2 }[] = [];
    for (let index = 0; index < count; index++) {
        const along = start + (index + 0.5) * (length / count);
        const [left, right] = axis === 'x' ? [passage.z0, passage.z1] : [passage.x0, passage.x1];
        const wall = index % 2 === 0 ? left + offset : right - offset;
        const middle = (left + right) / 2;
        points.push(
            axis === 'x' ? { at: [along, middle], wall: [along, wall] } : { at: [middle, along], wall: [wall, along] },
        );
    }
    return points;
};

/** Caged bulbs fixed high on the passage walls, `spacing` apart, most of them long dead. */
const wallBulbs = (context: ChunkContext, layout: BurrowLayout, spacing: number, candela: number): void => {
    for (const approach of layout.approaches) {
        for (const { wall } of alongPassage(approach, spacing, 0.12)) {
            const state = fixtureState(context.random, neglected, context.blackoutAt(wall));
            addBulb(context, [wall[0], layout.shape.spring - 0.06, wall[1]], { state, candela });
        }
    }
};

/** A bulb hanging in the middle of `rect` from the hall ceiling, as often dead as not. */
const hallBulb = (
    context: ChunkContext,
    layout: BurrowLayout,
    rect: Rect,
    odds = neglected,
    material: MaterialKey = 'bulbWarm',
): void => {
    const [x, z] = rectCenter(rect);
    const top = layout.shape.hallHeight;
    addBulb(context, [x, Math.min(top - 0.6, 2.6), z], {
        state: fixtureState(context.random, odds, context.blackoutAt([x, z])),
        cableTop: top,
        material,
        candela: 9,
    });
};

/** Light glowing up out of the flooded passages and the chamber pool, from lamps under the water. */
const lampsUnderWater = (context: ChunkContext, layout: BurrowLayout, behavior: LightBehavior, candela: number) => {
    const depth = -(layout.burrow.pits[0]?.floor ?? 0);
    const height = -Math.min(0.5, depth * 0.55);
    for (const pit of layout.burrow.pits) {
        if (pit.stepsFrom) continue;
        if (context.random.chance(0.35)) {
            context.addPoolLamps(pit.rect, height, { color: 0, candela: 0, behavior: steadyLight });
            continue;
        }
        context.addPoolLamps(pit.rect, height, { color: 0x9fd8d0, candela, behavior });
        const { x0, x1, z0, z1 } = pit.rect;
        const long = x1 - x0 >= z1 - z0;
        // The lamp's lens in the wall, glowing under the water at the middle of the pit.
        const lens: Vec3 = long ? [(x0 + x1) / 2, height, z0 + 0.004] : [x0 + 0.004, height, (z0 + z1) / 2];
        const [lx, ly, lz] = lens;
        context.mesh.quad(
            'poolLightDim',
            long
                ? [
                      [lx - 0.13, ly - 0.13, lz],
                      [lx + 0.13, ly - 0.13, lz],
                      [lx + 0.13, ly + 0.13, lz],
                      [lx - 0.13, ly + 0.13, lz],
                  ]
                : [
                      [lx, ly - 0.13, lz - 0.13],
                      [lx, ly - 0.13, lz + 0.13],
                      [lx, ly + 0.13, lz + 0.13],
                      [lx, ly + 0.13, lz - 0.13],
                  ],
            long ? [0, 0, 1] : [1, 0, 0],
        );
    }
};

const flicker = { kind: 'flicker' } as const satisfies LightBehavior;

/** Builds the burrow in `finish` and `style`, then hands what was hollowed to `furnish`. */
const burrowRoom =
    (
        style: (context: ChunkContext) => PassageStyle,
        finish: (context: ChunkContext) => BurrowFinish,
        furnish: (context: ChunkContext, layout: BurrowLayout, hollowed: Hollowed) => void,
    ) =>
    (context: ChunkContext): void => {
        const layout = layBurrow(context, style(context));
        const hollowed = buildBurrow(context, layout.burrow, finish(context), layout.shape);
        keepWayClear(context, layout);
        furnish(context, layout, hollowed);
    };

/** The zone's own walls for the halls, and `passage`, `roof` and `basin` in the passages. */
const zoneFinish = (
    context: ChunkContext,
    own: Pick<BurrowFinish, 'passage' | 'roof' | 'basin'> & Partial<BurrowFinish>,
): BurrowFinish => {
    const { materials, wainscotHeight } = context.info.zone;
    return {
        hallLower: materials.wallLower,
        hallUpper: materials.wallUpper,
        wainscot: wainscotHeight,
        water: 'water',
        ceiling: materials.ceiling,
        ...own,
    };
};

/**
 * Culverts under the baths: from a tiled lobby, steps go down into water to the thigh and on under a tiled
 * vault that springs just above it, so low that wading you keep your head bowed, to a cistern where the
 * water stands still. The only light comes up through the water, where a lamp still works.
 */
const floodedCulverts: Archetype = {
    zone: 'spa',
    label: 'Flooded culverts',
    weight: 0.9,
    takesStairs: false,
    build: burrowRoom(
        (context) => ({
            width: [1.3, 1.5],
            roof: 'vault',
            spring: [0.42, 0.48],
            flooded: 0.8,
            hallHeight: context.random.range(3.4, 4.4),
        }),
        (context) => zoneFinish(context, { passage: 'poolTile', roof: 'poolTile', basin: 'poolTile' }),
        (context, layout) => {
            lampsUnderWater(context, layout, context.random.chance(0.4) ? flicker : steadyLight, 2.2);
            hallBulb(context, layout, layout.chamber, { flickering: 0.35, dead: 0.5 });
        },
    ),
};

/**
 * The drowned way between night pools: dark water to the chest under a vault of black tile, so low that
 * only your head clears it, opening on a cistern no lamp reaches.
 */
const drownedPassage: Archetype = {
    zone: 'nightPools',
    label: 'Drowned passage',
    weight: 1,
    takesStairs: false,
    holdsOddities: false,
    build: burrowRoom(
        (context) => ({
            width: [1.3, 1.5],
            roof: 'vault',
            spring: [0.26, 0.3],
            flooded: 1.05,
            hallHeight: context.random.range(3.4, 4.6),
        }),
        (context) =>
            zoneFinish(context, {
                passage: 'nightTile',
                roof: 'nightPoolTile',
                basin: 'nightPoolTile',
                water: 'darkWater',
            }),
        (context, layout) => {
            lampsUnderWater(context, layout, flicker, 1.4);
        },
    ),
};

/** Pipes along the soffit of a duct, a hand below it. */
const soffitPipes = (context: ChunkContext, layout: BurrowLayout, material: MaterialKey): void => {
    const { random } = context;
    for (const { passage, axis } of layout.approaches) {
        const [start, end] = axis === 'x' ? [passage.x0, passage.x1] : [passage.z0, passage.z1];
        const [left, right] = axis === 'x' ? [passage.z0, passage.z1] : [passage.x0, passage.x1];
        for (const offset of random.chance(0.5) ? [0.16] : [0.14, 0.32]) {
            const across = random.chance(0.5) ? left + offset : right - offset;
            const y = layout.shape.spring - 0.1;
            const [a, b]: [Vec3, Vec3] =
                axis === 'x'
                    ? [
                          [start, y, across],
                          [end, y, across],
                      ]
                    : [
                          [across, y, start],
                          [across, y, end],
                      ];
            context.mesh.tube(material, a, b, random.range(0.04, 0.07), 8, true);
        }
    }
};

/**
 * Crawl ducts behind the back-of-house: concrete ducts a metre and a bit high, pipes along the soffit and
 * the odd caged bulb, between a plant room and the doors that lead into them.
 */
const crawlDucts: Archetype = {
    zone: 'service',
    label: 'Crawl ducts',
    weight: 0.8,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [1, 1.25], roof: 'flat', spring: [1.3, 1.42], hallHeight: 3 }),
        (context) => zoneFinish(context, { passage: 'concrete', roof: 'concrete', basin: 'serviceFloor' }),
        (context, layout) => {
            const { random } = context;
            soffitPipes(context, layout, 'metalPaint');
            dressChamber(context, layout, { kinds: { drum: 2 } });
            wallBulbs(context, layout, 3.2, 5);
            hallBulb(context, layout, layout.chamber, { flickering: 0.25, dead: 0.2 });
            const tank = chamberCorners(layout).find((each) => context.placement.claim(rectAround(each, 0.4)));
            if (tank) {
                if (random.chance(0.5)) addTank(context, tank, 0.32, random.range(1.2, 1.8));
                else addServiceDrum(context, { position: tank, turns: randomTurns(random) });
            }
        },
    ),
};

/** Low box culverts of shuttered concrete between tall slots of halls, unlit but for the chamber. */
const culverts: Archetype = {
    zone: 'brutalist',
    label: 'Culverts',
    weight: 0.9,
    takesStairs: false,
    build: burrowRoom(
        (context) => ({
            width: [1.1, 1.6],
            roof: 'flat',
            spring: [1.32, 1.45],
            hallHeight: context.random.range(4, 6.5),
        }),
        (context) =>
            zoneFinish(context, { passage: 'boardConcrete', roof: 'boardConcrete', basin: 'polishedConcrete' }),
        (context, layout) => {
            dressChamber(context, layout, { daylit: 0.4, kinds: { empty: 4 } });
            hallBulb(context, layout, layout.chamber, { flickering: 0.3, dead: 0.3 });
        },
    ),
};

/** Maintenance crawlways in the megastructure: grated ducts with cable runs, lit by a strip here and there. */
const crawlway: Archetype = {
    zone: 'megastructure',
    label: 'Maintenance crawlways',
    weight: 0.8,
    takesStairs: false,
    build: burrowRoom(
        (context) => ({ width: [1.1, 1.3], roof: 'flat', spring: [1.3, 1.4], hallHeight: context.random.range(5, 9) }),
        (context) => zoneFinish(context, { passage: 'megaPanel', roof: 'grating', basin: 'megaFloor' }),
        (context, layout) => {
            soffitPipes(context, layout, 'cable');
            dressChamber(context, layout, { daylit: 0.2 });
            wallBulbs(context, layout, 4, 4);
            hallBulb(context, layout, layout.chamber, { flickering: 0.3, dead: 0.35 });
        },
    ),
};

/**
 * The servants' passages of the hotel: plain corridors a shoulder wide behind the guest rooms, ceiling at
 * a hand over the head, a bulb at each turn, most of them out.
 */
const servantsPassages: Archetype = {
    zone: 'hotel',
    label: "Servants' passages",
    weight: 0.8,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.04], roof: 'flat', spring: [2.05, 2.2], hallHeight: 2.6 }),
        (context) => zoneFinish(context, { passage: 'plasterWall', roof: 'plaster', basin: 'woodPanel' }),
        (context, layout) => {
            dressChamber(context, layout, { daylit: 0.25, kinds: { dropped: 2.4 } });
            wallBulbs(context, layout, 3.5, 4);
            hallBulb(context, layout, layout.chamber, { flickering: 0.25, dead: 0.35 });
        },
    ),
};

/** Passages inside the palace walls: shoulder-wide, vaulted in bare plaster, between hidden doors. */
const wallPassages: Archetype = {
    zone: 'palace',
    label: 'Passages in the walls',
    weight: 0.7,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.14], roof: 'vault', spring: [1.6, 1.75], hallHeight: 3.6 }),
        (context) => zoneFinish(context, { passage: 'plasterWall', roof: 'plaster', basin: 'marbleWhite' }),
        (context, layout) => {
            dressChamber(context, layout, { kinds: { dropped: 2.4 } });
            wallBulbs(context, layout, 4, 3);
            hallBulb(context, layout, layout.chamber, { flickering: 0.3, dead: 0.4 }, 'bulbWarm');
        },
    ),
};

/**
 * Ginnels through a block of houses: covered passages a body wide, brick to either hand, opening on yards
 * no wider than a room and walled to the sky.
 */
const ginnels: Archetype = {
    zone: 'alley',
    label: 'Ginnels',
    weight: 0.9,
    takesStairs: false,
    build: burrowRoom(
        (context) => ({ width: [0.95, 1.25], roof: 'flat', spring: [2.05, 2.3], hallHeight: context.ceilingHeight }),
        (context) => zoneFinish(context, { passage: 'brickRed', roof: 'grimeConcrete', basin: 'alleyAsphalt' }),
        (context, layout) => {
            wallBulbs(context, layout, 5, 5);
        },
    ),
};

/** What a burrow's chamber holds besides its light: nothing, a cache of crates, a drum, or a dropped thing. */
type ChamberKind = 'empty' | 'cache' | 'drum' | 'dropped';

/**
 * Dresses one corner of a dry chamber with a kind of leavings, now and then with the dream got at the thing, and
 * lets a pane of day in through the roof over it with odds `daylit`.
 */
const dressChamber = (
    context: ChunkContext,
    layout: BurrowLayout,
    options: { kinds?: Partial<Record<ChamberKind, number>>; daylit?: number } = {},
): void => {
    const { random } = context;
    if (options.daylit && random.chance(options.daylit))
        addBacklitCeiling(context, rectAround(rectCenter(layout.chamber), 0.9), layout.shape.hallHeight, {
            glass: random.pick(['backlitMilk', 'backlitPaper', 'backlitReeded'] as const),
            frame: 'metalDark',
            strength: 0.5,
        });
    const kind = random.weighted<ChamberKind>({
        empty: 2,
        cache: 2,
        drum: 1.4,
        dropped: 1.6,
        ...options.kinds,
    });
    if (kind === 'empty' || layout.burrow.pits.length) return;

    // Something dropped may lie in the way through; the rest needs a corner the ways leave free.
    const corners = random.shuffle(chamberCorners(layout));
    const corner =
        kind === 'dropped' ? corners[0] : corners.find((each) => context.placement.claim(rectAround(each, 0.4)));
    if (!corner) return;

    const placement = {
        ...anyWay(random, corner),
        ...(random.chance(0.25) ? { decay: randomPropDecay(random) } : {}),
    };
    if (kind === 'cache') addCrateStack(context, placement);
    else if (kind === 'drum' && random.chance(0.5)) addServiceDrum(context, placement);
    else if (kind === 'drum') addCableDrum(context, placement, random.range(0.22, 0.32));
    else
        addSmallThing(
            context,
            placement,
            random.pick(['hardHat', 'thermos', 'gloves', 'lunchbox', 'rag'] as const),
            random,
        );
};

/** Cables bundled along the soffit of a duct, a hand below it, one over another. */
const cableRuns = (context: ChunkContext, layout: BurrowLayout): void => {
    for (let run = context.random.integer(1, 2); run > 0; run--) soffitPipes(context, layout, 'cable');
};

/**
 * The cable crawl behind the office walls: a duct under a tiled soffit a stooped back wide, bundles of cable
 * along it, and a stop at a chamber with a flask in it where someone once waited out a shift.
 */
const officeCableCrawl: Archetype = {
    zone: 'office',
    label: 'Cable crawl',
    weight: 0.8,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.1], roof: 'flat', spring: [1.25, 1.35], hallHeight: 2.7 }),
        (context) =>
            zoneFinish(context, {
                passage: context.random.pick(['darkPaint', 'plasterWall'] as const),
                roof: 'ceilingTile',
                basin: 'carpet',
            }),
        (context, layout) => {
            dressChamber(context, layout, { daylit: 0.35, kinds: { dropped: 3 } });
            cableRuns(context, layout);
            wallBulbs(context, layout, 3.6, 4);
            hallBulb(context, layout, layout.chamber, { flickering: 0.3, dead: 0.3 });
        },
    ),
};

/** Stock tunnels behind the showrooms: cardboard-walled lanes between towers of flat-packed boxes, lit by almost nothing. */
const stockTunnels: Archetype = {
    zone: 'furnitureStore',
    label: 'Stock tunnels',
    weight: 0.8,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [1.2, 1.5], roof: 'flat', spring: [1.55, 1.7], hallHeight: 3.2 }),
        (context) =>
            zoneFinish(context, {
                passage: context.random.pick(['cardboard', 'woodPanel'] as const),
                roof: 'darkPaint',
                basin: 'showroomFloor',
            }),
        (context, layout) => {
            dressChamber(context, layout, { daylit: 0.3, kinds: { cache: 4 } });
            wallBulbs(context, layout, 4.4, 4);
            hallBulb(context, layout, layout.chamber, { flickering: 0.2, dead: 0.3 });
        },
    ),
};

/**
 * Priest holes in the palace walls: a hand wider than a shoulder, vaulted, to a cell hardly bigger than a bed
 * where something was hidden once and a lamp is left to burn.
 */
const priestHoles: Archetype = {
    zone: 'palace',
    label: 'Priest holes',
    weight: 0.7,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.04], roof: 'vault', spring: [0.8, 0.95], hallHeight: 2.9 }),
        (context) => zoneFinish(context, { passage: 'plaster', roof: 'plaster', basin: 'woodPanel' }),
        (context, layout) => {
            dressChamber(context, layout, { kinds: { dropped: 4 } });
            wallBulbs(context, layout, 5, 2.5);
            hallBulb(context, layout, layout.chamber, { flickering: 0.4, dead: 0.2 }, 'bulbWarm');
        },
    ),
};

/** The duct warren under a megablock: pipe-lined crawls of painted concrete, tight enough to scrape both shoulders. */
const ductWarren: Archetype = {
    zone: 'megablock',
    label: 'Duct warren',
    weight: 0.8,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.05], roof: 'flat', spring: [1.25, 1.35], hallHeight: 3 }),
        (context) =>
            zoneFinish(context, {
                passage: context.random.pick(['blockPanel', 'grimeConcrete'] as const),
                roof: 'metalPaint',
                basin: 'blockPaving',
            }),
        (context, layout) => {
            soffitPipes(context, layout, 'metalRust');
            cableRuns(context, layout);
            dressChamber(context, layout, { kinds: { drum: 3 } });
            wallBulbs(context, layout, 3, 5);
            hallBulb(context, layout, layout.chamber, { flickering: 0.4, dead: 0.35 });
        },
    ),
};

/** A squeeze through the rock, a vault so low that you go on in a stoop, to a pocket with a lamp left in it. */
const caveSqueeze: Archetype = {
    zone: 'cave',
    label: 'Cave squeeze',
    weight: 0.9,
    takesStairs: false,
    holdsOddities: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.2], roof: 'vault', spring: [0.75, 0.9], hallHeight: 3.4 }),
        (context) =>
            zoneFinish(context, {
                passage: context.random.pick(['caveRock', 'caveRockWet'] as const),
                roof: 'caveRock',
                basin: 'caveFloor',
            }),
        (context, layout) => {
            dressChamber(context, layout, { kinds: { dropped: 3, empty: 3 } });
            hallBulb(context, layout, layout.chamber, { flickering: 0.45, dead: 0.35 });
        },
    ),
};

/**
 * A squeeze through scorched rock, a vault so low that you go on in a stoop, to a pocket where a seam of
 * glowing stone runs along the foot of a wall and the heat comes up red from below.
 */
const scorchedSqueeze: Archetype = {
    zone: 'hell',
    label: 'Scorched squeeze',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.2], roof: 'vault', spring: [0.75, 0.9], hallHeight: 3.2 }),
        (context) =>
            zoneFinish(context, {
                passage: context.random.pick(['hellBasalt', 'hellBasaltRed'] as const),
                roof: 'hellBasalt',
                basin: 'hellFloor',
            }),
        (context, layout) => {
            const { chamber } = layout;
            const [x, z] = rectCenter(chamber);
            context.mesh.box(
                'lavaSeam',
                [chamber.x0 + 0.15, 0, chamber.z0 + 0.05],
                [chamber.x1 - 0.15, 0.05, chamber.z0 + 0.14],
            );
            context.addLight([x, 0.25, chamber.z0 + 0.6], { color: 0xff4a14, candela: 11, behavior: { kind: 'fire' } });
            dressChamber(context, layout, { kinds: { dropped: 3, empty: 3 } });
            hallBulb(context, layout, layout.chamber, { flickering: 0.5, dead: 0.3 }, 'fireGlow');
            if (context.random.chance(0.5))
                context.addLight([x, 0.3, z + 0.5], { color: 0xff4a14, candela: 6, behavior: { kind: 'fire' } });
        },
    ),
};

/** Three candles stood together on the floor at `at`, lit or burnt out. */
const drawCandlesAt = (context: ChunkContext, at: Vec2, lit: boolean): void => {
    for (const [index, [dx, dz]] of (
        [
            [0, 0],
            [0.09, 0.05],
            [-0.06, 0.09],
        ] as const
    ).entries())
        drawCandle(context, [at[0] + dx, 0, at[1] + dz], lit && index === 0, context.random.range(0.05, 0.16));
};

/** Candles on the floor of the hall inside an opening, in the corner beside the mouth of the passage. */
const hallCandle = (context: ChunkContext, { side, hall, axis, mouth }: Approach, lit: boolean): void => {
    const deep = axis === 'x' ? hall.x1 - hall.x0 : hall.z1 - hall.z0;
    const beside: Vec2 = [mouth[0] - 0.25, mouth[0] - 0.15];
    drawCandlesAt(context, rectCenter(sideRect(side, beside, [deep - 0.3, deep - 0.2], context.size)), lit);
};

/**
 * A crawl through the bones: a vault so low that you go on in a stoop between walls of skulls and thigh bones
 * laid ends out, to a pocket where the dead were heaped in the corners and a candle left lit, if one is.
 */
const boneCrawl: Archetype = {
    zone: 'catacombs',
    label: 'Bone crawl',
    weight: 0.9,
    takesStairs: false,
    holdsOddities: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.15], roof: 'vault', spring: [0.75, 0.9], hallHeight: 3.2 }),
        (context) => zoneFinish(context, { passage: 'boneStack', roof: 'catacombRock', basin: 'catacombFloor' }),
        (context, layout) => {
            const { random } = context;
            const [cx, cz] = rectCenter(layout.chamber);
            const heaped = random
                .shuffle(chamberCorners(layout))
                .filter((corner) => context.placement.claim(rectAround(corner, 0.42)));
            for (const corner of heaped) addBoneHeap(context, anyWay(random, corner), 0.55);
            for (const [x, z] of heaped.slice(0, 1))
                drawCandlesAt(
                    context,
                    [x + Math.sign(cx - x) * 0.45, z + Math.sign(cz - z) * 0.45],
                    random.chance(0.7),
                );
            for (const approach of layout.approaches) hallCandle(context, approach, random.chance(0.5));
        },
    ),
};

/** Brick storm pipes gone dry, a vault a stoop high, the walls furred with slime, to a sump where the water stood. */
const stormPipes: Archetype = {
    zone: 'sewer',
    label: 'Storm pipes',
    weight: 0.8,
    takesStairs: false,
    holdsOddities: false,
    build: burrowRoom(
        () => ({ width: [1.2, 1.4], roof: 'vault', spring: [0.75, 0.9], hallHeight: 3.6 }),
        (context) =>
            zoneFinish(context, {
                passage: 'sewerBrick',
                roof: 'sewerBrick',
                basin: 'sewerConcrete',
            }),
        (context, layout) => {
            wallBulbs(context, layout, 4.5, 4);
            hallBulb(context, layout, layout.chamber, { flickering: 0.4, dead: 0.5 });
        },
    ),
};

/** Drain runs in the back-of-house: flat concrete ducts a hand deep in standing water, to a chamber where a pump gave out. */
const drainRuns: Archetype = {
    zone: 'service',
    label: 'Drain runs',
    weight: 0.7,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [1.3, 1.5], roof: 'flat', spring: [1.15, 1.3], flooded: 0.8, hallHeight: 3 }),
        (context) => zoneFinish(context, { passage: 'concrete', roof: 'concrete', basin: 'serviceFloor' }),
        (context, layout) => {
            soffitPipes(context, layout, 'metalPaint');
            lampsUnderWater(context, layout, flicker, 1.2);
            wallBulbs(context, layout, 4, 4);
        },
    ),
};

/** Luggage lifts' old chases in the hotel: boarded passages hardly wider than a trunk, a stoop high. */
const trunkPassages: Archetype = {
    zone: 'hotel',
    label: 'Trunk passages',
    weight: 0.7,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.04], roof: 'flat', spring: [1.25, 1.4], hallHeight: 2.6 }),
        (context) => zoneFinish(context, { passage: 'woodPanel', roof: 'plaster', basin: 'woodPanel' }),
        (context, layout) => {
            dressChamber(context, layout, { daylit: 0.25, kinds: { dropped: 2.6 } });
            wallBulbs(context, layout, 3.8, 3);
            hallBulb(context, layout, layout.chamber, { flickering: 0.3, dead: 0.3 });
        },
    ),
};

/** A rat run between the houses: brick passages under a slab, hardly two hands wider than a body, dripping. */
const ratRuns: Archetype = {
    zone: 'alley',
    label: 'Rat runs',
    weight: 0.7,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [0.96, 1.06], roof: 'vault', spring: [0.85, 1], hallHeight: 2.8 }),
        (context) => zoneFinish(context, { passage: 'brickDark', roof: 'brickDark', basin: 'alleyAsphalt' }),
        (context, layout) => {
            dressChamber(context, layout, { kinds: { dropped: 3 } });
            wallBulbs(context, layout, 6, 3);
        },
    ),
};

/** A cistern culvert of the concrete halls: shuttered concrete a stoop high, with a slit of day over its chamber. */
const cisternCulverts: Archetype = {
    zone: 'brutalist',
    label: 'Cistern culverts',
    weight: 0.7,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [1.2, 1.5], roof: 'flat', spring: [1.25, 1.4], hallHeight: 5 }),
        (context) =>
            zoneFinish(context, { passage: 'boardConcrete', roof: 'boardConcrete', basin: 'polishedConcrete' }),
        (context, layout) => {
            dressChamber(context, layout, { daylit: 0.6, kinds: { empty: 4 } });
            wallBulbs(context, layout, 5, 3);
        },
    ),
};

/** A cable duct of the megastructure: wide enough for two, vaulted in steel, its walls lined with cable on cable. */
const cableDucts: Archetype = {
    zone: 'megastructure',
    label: 'Cable ducts',
    weight: 0.8,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [1.4, 1.8], roof: 'vault', spring: [1.2, 1.4], hallHeight: 6 }),
        (context) =>
            zoneFinish(context, {
                passage: context.random.pick(['megaRivetedPlate', 'megaFluted'] as const),
                roof: 'megaPlate',
                basin: 'megaFloor',
            }),
        (context, layout) => {
            cableRuns(context, layout);
            dressChamber(context, layout, { daylit: 0.3, kinds: { drum: 3 } });
            wallBulbs(context, layout, 4.6, 4);
        },
    ),
};

/** Slots cut through the floor overhead, and the light of the aisles above falling through them in stripes. */
const lightThroughFloor = (context: ChunkContext, layout: BurrowLayout): void => {
    const { mesh, random } = context;
    const y = layout.shape.spring - 0.004;
    for (const approach of layout.approaches)
        for (const { at } of alongPassage(approach, 1.7, 0.1)) {
            if (random.chance(0.15)) continue;

            for (let slot = 0; slot < 5; slot++) {
                const [x, z] = [at[0] - 0.2 + slot * 0.09, at[1]];
                mesh.level('coolantGlow', { x0: x, z0: z - 0.2, x1: x + 0.04, z1: z + 0.2 }, y, 'down');
            }
            context.addLight([at[0], y - 0.2, at[1]], { color: 0x5fd0ff, candela: 3.2, behavior: steadyLight });
        }
};

/** Small lamps along both walls of a crawl, at the height of a hand: whatever they belong to is behind the panels. */
const lampsInTheWalls = (context: ChunkContext, layout: BurrowLayout): void => {
    const { mesh, random } = context;
    for (const { passage, axis } of layout.approaches) {
        const [start, end] = axis === 'x' ? [passage.x0, passage.x1] : [passage.z0, passage.z1];
        const [left, right] = axis === 'x' ? [passage.z0, passage.z1] : [passage.x0, passage.x1];
        for (const [wall, out] of [
            [left, 1],
            [right, -1],
        ])
            for (let along = start + 0.2; along < end - 0.2; along += 0.16) {
                if (random.chance(0.5)) continue;

                const material = random.pick(['rackGreen', 'rackGreen', 'rackBlue', 'rackAmber'] as const);
                const animation: LightBehavior = random.pick(crawlLamps);
                const [y, face] = [random.pick([0.42, 0.5, 0.58]), wall + out * 0.006];
                const corner = (a: number, up: number): Vec3 => (axis === 'x' ? [a, up, face] : [face, up, a]);
                mesh.quad(
                    { material, animation },
                    [
                        corner(along, y),
                        corner(along + 0.03, y),
                        corner(along + 0.03, y + 0.02),
                        corner(along, y + 0.02),
                    ],
                    axis === 'x' ? [0, 0, out] : [out, 0, 0],
                );
            }
    }
};

/** The few ways those lamps burn, so that all of them are a few rows of paint. */
const crawlLamps: readonly LightBehavior[] = [
    steadyLight,
    { kind: 'blink', periodSeconds: 1.1, duty: 0.4 },
    { kind: 'blink', periodSeconds: 2.3, duty: 0.6, phase: 0.4 },
];

/**
 * The crawl under the floor of the machine halls: too low to stand in, cable upon cable along it, and the light of the
 * aisles overhead coming down through the slots. Whoever laid the last of the cable left in a hurry, or did not leave.
 */
const underFloor: Archetype = {
    zone: 'mainframe',
    label: 'Under the floor',
    weight: 1,
    takesStairs: false,
    build: burrowRoom(
        () => ({ width: [1.1, 1.4], roof: 'flat', spring: [1.25, 1.36], hallHeight: 3.8 }),
        (context) => zoneFinish(context, { passage: 'framePanel', roof: 'serverBlack', basin: 'raisedFloor' }),
        (context, layout) => {
            for (let run = 0; run < 3; run++) cableRuns(context, layout);
            lightThroughFloor(context, layout);
            lampsInTheWalls(context, layout);
            dressChamber(context, layout, { kinds: { drum: 3, dropped: 2 } });
            hallBulb(context, layout, layout.chamber, { flickering: 0.4, dead: 0.2 }, 'coldLight');
        },
    ),
};

/** The crawl of a place newer than the rest, kept apart so that it can go last (`stairSeatOf` in `index.ts`). */
export const mainframeBurrows = { underFloor } satisfies Record<string, Archetype>;

export const burrowArchetypes = {
    floodedCulverts,
    drownedPassage,
    crawlDucts,
    culverts,
    crawlway,
    servantsPassages,
    wallPassages,
    ginnels,
    officeCableCrawl,
    stockTunnels,
    priestHoles,
    ductWarren,
    caveSqueeze,
    scorchedSqueeze,
    boneCrawl,
    stormPipes,
    drainRuns,
    trunkPassages,
    ratRuns,
    cisternCulverts,
    cableDucts,
} satisfies Record<string, Archetype>;
