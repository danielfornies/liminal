import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { type RaisedOpening, raisedOpenings, wallFrame } from '../../construction/elements/levels';
import { addPendant } from '../../construction/elements/lighting';
import { addEdgeGuard, polar } from '../../construction/elements/organic';
import { addPodium, type PodiumOptions, type PodiumTop, podiumGround } from '../../construction/elements/podium';
import { addArchRib, addClusteredPier, addRoseWindow } from '../../construction/elements/sacred';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { addColumn, addSkylight, type ColumnOptions } from '../../construction/elements/structure';
import { addChandelier, addUrn } from '../../construction/props/grandProps';
import {
    addAltar,
    addCandelabrum,
    addCandleCrown,
    addGoldenAltar,
    addLightColumn,
    addReredos,
} from '../../construction/props/sacredProps';
import { addAbstractForm, addGiantEgg, addMonolith, addStatue } from '../../construction/props/sculptureProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { expandRect, rectAround, rectCenter, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides, type ZoneId } from '../../types/world';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { buildStairHall, climbToTheRest, raisedCeiling, raisedOpeningWithin } from './levels';
import { coldBulb } from './megastructureParts';
import { solidSides, turnsToward } from './recipes';
import { lightFromWindows } from './sacredKit';

/**
 * Broad steps, as before a temple, a cathedral or a great museum: rooms where a short run of steps, as wide
 * as the hall or falling away on every side, goes up to a platform among columns; and a hall whose one wide
 * flight climbs straight to a doorway a storey up.
 */

/** Steps and platforms are laid before the furniture, and may stand against the walls. */
const structure = { borderMargin: -1, ignoreCorners: true };

/** Something set down on a podium or beside its steps, with the height free above it. */
type Setting = (context: ChunkContext, placement: PropPlacement, headroom: number) => void;

/** How a place builds its broad steps. */
type StepStyle = {
    /** What the steps are cut from. */
    stone: MaterialKey;
    /** The columns that stand along them, or clustered piers joined by ribs. */
    column: { style: ColumnOptions['style']; radius: number } | 'piers';
    /** Whether columns may carry a lintel under the ceiling rather than the ceiling itself. */
    lintels: boolean;
    /** How high the hall is. */
    ceiling: Vec2;
    /** What the steps lead up to. */
    crown: Setting;
    /** What stands either side at the foot of the steps. */
    flank?: Setting;
    /** What hangs on the wall over a terrace. */
    backdrop?: (context: ChunkContext, side: Side, height: number) => void;
    /** Lights the hall, over the podium's top. */
    light: (context: ChunkContext, over: Rect) => void;
};

const glassRoof =
    (strength: number, frame?: MaterialKey) =>
    (context: ChunkContext, over: Rect): void =>
        addBacklitCeiling(context, expandRect(over, -0.6), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame,
            strength,
        });

/** Pendants in the four corners of the hall, for places where little day comes in. */
const cornerLamps = (context: ChunkContext): void => {
    for (const x of [2.6, context.size - 2.6])
        for (const z of [2.6, context.size - 2.6]) if (!context.lampsOffAt([x, z])) addPendant(context, [x, z], 3.4);
};

const statueOf =
    (material: MaterialKey, plinth: MaterialKey, scale: number): Setting =>
    (context, placement, headroom) =>
        addStatue(context, placement, {
            pose: context.random.pick(['standing', 'reaching', 'mourning', 'praying'] as const),
            material,
            plinth,
            plinthHeight: 0.8,
            scale: Math.min(scale, (headroom - 1.2) / 2.3),
        });

const urns: Setting = (context, placement) => addUrn(context, placement, 1.4);
const candles: Setting = (context, placement) => addCandelabrum(context, placement, 2);

const styles = {
    palace: {
        stone: 'marbleWhite',
        column: { style: 'round', radius: 0.36 },
        lintels: true,
        ceiling: [8.5, 10],
        crown: statueOf('marbleWhite', 'marbleChecker', 1.5),
        flank: urns,
        light: (context, over) => {
            glassRoof(1.8, 'gold')(context, over);
            addChandelier(context, rectCenter(over), context.ceilingHeight - 3.4, 1.1);
        },
    },
    cathedral: {
        stone: 'gothicStone',
        column: 'piers',
        lintels: false,
        ceiling: [18, 22],
        crown: (context, placement) => addAltar(context, placement, 2.4),
        flank: candles,
        backdrop: (context, side, height) => {
            const { point } = wallFrame(side);
            const [position, facing] = [point(context.size / 2, 0.5), point(context.size / 2, 1.5)];
            const turns = turnsToward([facing[0] - position[0], facing[1] - position[1]]);
            addReredos(context, { position, turns, elevation: height }, 6);
            addRoseWindow(context, side, context.size / 2, height + 10, 2.4, 'gothicStone');
        },
        light: (context, over) => {
            addCandleCrown(context, rectCenter(over), 6.5);
            for (const [x, z] of [
                [2.6, 2.6],
                [context.size - 2.6, context.size - 2.6],
            ] as const)
                addCandleCrown(context, [x, z], 5);
            lightFromWindows(context, 2, 12);
        },
    },
    amberHalls: {
        stone: 'amberStone',
        column: { style: 'square', radius: 0.4 },
        lintels: true,
        ceiling: [10, 13],
        crown: statueOf('bronze', 'amberStone', 1.4),
        flank: urns,
        light: (context, over) => {
            addSkylight(context, rectAround(rectCenter(over), 2), { mullionSpacing: 2 });
            cornerLamps(context);
        },
    },
    spa: {
        stone: 'marbleWhite',
        column: { style: 'round', radius: 0.34 },
        lintels: true,
        ceiling: [6.8, 8],
        crown: statueOf('marbleWhite', 'marbleWhite', 1.2),
        flank: urns,
        light: glassRoof(2),
    },
    celestial: {
        stone: 'spireMarble',
        column: { style: 'round', radius: 0.32 },
        lintels: true,
        ceiling: [11, 14],
        crown: (context, placement) => addGoldenAltar(context, placement, 2.2),
        light: (context, over) => {
            glassRoof(3, 'spireGold')(context, over);
            addLightColumn(context, rectCenter(over), 1.2, context.ceilingHeight - 0.2);
        },
    },
    gallery: {
        stone: 'marbleWhite',
        column: { style: 'shaft', radius: 0.36 },
        lintels: true,
        ceiling: [7, 9],
        crown: statueOf('bronze', 'galleryWhite', 1.5),
        light: glassRoof(2.2),
    },
    brutalist: {
        stone: 'boardConcrete',
        column: { style: 'bare', radius: 0.45 },
        lintels: true,
        ceiling: [9, 12],
        crown: (context, placement, headroom) => addMonolith(context, placement, Math.min(4.2, headroom - 1), 'basalt'),
        light: (context, over) => {
            addSkylight(context, rectAround(rectCenter(over), 2), { mullionSpacing: 2 });
            cornerLamps(context);
        },
    },
    megastructure: {
        stone: 'megaConcrete',
        column: { style: 'pylon', radius: 0.6 },
        lintels: false,
        ceiling: [26, 32],
        crown: (context, placement) => addMonolith(context, placement, 7),
        flank: (context, { position: [x, z] }) => coldBulb(context, [x, 3.4, z], 5, { neverDead: true, candela: 12 }),
        light: (context, over) => {
            const [x, z] = rectCenter(over);
            coldBulb(context, [x, 10, z], context.ceilingHeight, { neverDead: true, candela: 26 });
        },
    },
    poolrooms: {
        stone: 'dreamFloor',
        column: { style: 'shaft', radius: 0.4 },
        lintels: true,
        ceiling: [6.5, 8],
        crown: (context, placement, headroom) => {
            if (context.random.chance(0.5)) addGiantEgg(context, placement, Math.min(2.6, headroom - 1), 'marbleWhite');
            else addAbstractForm(context, placement, 'gate', Math.min(3, headroom - 1), 'dreamWall');
        },
        light: glassRoof(2),
    },
} as const satisfies Partial<Record<ZoneId, StepStyle>>;

/** The places that build broad steps. */
type SteppedZone = keyof typeof styles;

const isStepped = (zone: ZoneId): zone is SteppedZone => zone in styles;

/** Columns at `spots` from `floor` up to the ceiling, or to a lintel laid along each of `rows` over them. */
const raiseColumns = (
    context: ChunkContext,
    style: StepStyle,
    { spots, rows, floor }: { spots: readonly Vec2[]; rows: readonly [Vec2, Vec2][]; floor: number },
): void => {
    const { mesh, ceilingHeight } = context;
    const { column, stone } = style;
    if (column === 'piers') {
        const top = ceilingHeight - 3;
        mesh.withFrame(
            { position: [0, 0], turns: 0 },
            () => {
                for (const spot of spots)
                    addClusteredPier(context, spot, { height: top - floor, radius: 0.5, material: stone });
            },
            floor,
        );
        for (const row of rows) addArchRib(context, row, top - 0.4, { material: stone });
        return;
    }
    const lintel = style.lintels && ceilingHeight - floor > 6.4 && context.random.chance(0.6);
    const head = lintel ? floor + Math.min(5.4, ceilingHeight - floor - 1.6) : ceilingHeight;
    for (const spot of spots) addColumn(context, spot, { ...column, material: stone, between: [floor, head] });
    if (!lintel) return;

    for (const [from, to] of rows) {
        const beam: Rect = {
            x0: Math.min(from[0], to[0]),
            z0: Math.min(from[1], to[1]),
            x1: Math.max(from[0], to[0]),
            z1: Math.max(from[1], to[1]),
        };
        // An architrave, a frieze set back over it and a cornice standing out over both.
        for (const [half, low, high] of [
            [0.46, 0, 0.3],
            [0.42, 0.3, 0.72],
            [0.62, 0.72, 0.9],
        ]) {
            const course = expandRect(beam, half);
            mesh.box(stone, [course.x0, head + low, course.z0], [course.x1, head + high, course.z1]);
        }
    }
};

/** A podium on its spot: its top, how it is stepped, and the side it stands against, if any. */
type Site = { top: PodiumTop; steps: PodiumOptions; against?: Side };

const opposite = { n: 's', s: 'n', w: 'e', e: 'w' } as const satisfies Record<Side, Side>;

/** A terrace across the hall against the wall at `side`, stepped along its front, or round three sides if `inset`. */
const terraceAt = (context: ChunkContext, side: Side, steps: PodiumOptions, depth: number, inset: number): Site => {
    const { size } = context;
    const rect = wallFrame(side).rect([inset, size - inset], [-0.1, depth]);
    const open = inset ? sides.filter((each) => each !== side) : [opposite[side]];
    return { top: { kind: 'square', rect, open }, steps, against: side };
};

/**
 * Where a room's podium stands: against a solid wall no doorway stands too near, or else, and now and then
 * anyway, out in the middle with a walk all round it.
 */
const siteOf = (context: ChunkContext, stone: MaterialKey): Site => {
    const { random, size } = context;
    const steps: PodiumOptions = {
        steps: random.integer(6, 9),
        rise: random.range(0.145, 0.16),
        tread: random.range(0.34, 0.4),
        material: stone,
    };
    const depth = random.range(4.4, 5.6);
    const terraces = random
        .shuffle(solidSides(context))
        .flatMap((side) =>
            [0, 2.35 + (steps.steps - 1) * steps.tread].map((inset) => terraceAt(context, side, steps, depth, inset)),
        );
    const free = ({ top }: Site) => context.placement.isFree(podiumGround(top, steps), structure);
    const terrace = terraces.find(free);
    const middle: Vec2 = [size / 2, size / 2];
    const round = random.chance(0.4);
    if (terrace && !random.chance(0.3)) return terrace;

    const low = { ...steps, steps: Math.min(steps.steps, 7) };
    const reach = size / 2 - 2.3 - (low.steps - 1) * low.tread;
    const top: PodiumTop = round
        ? { kind: 'round', center: middle, radius: reach }
        : { kind: 'square', rect: rectAround(middle, reach), open: sides };
    return { top, steps: low };
};

/** The columns of a terrace: a row along the head of its steps, the middle bay the widest. */
const terraceColumns = (side: Side, rect: Rect, depth: number): { spots: Vec2[]; rows: [Vec2, Vec2][] } => {
    const { point } = wallFrame(side);
    const across = side === 'n' || side === 's' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
    const middle = (across[0] + across[1]) / 2;
    const half = (across[1] - across[0]) / 2 - 0.8;
    const bays = Math.max(1, Math.round((half - 1.7) / 2.6));
    const reaches = Array.from({ length: bays + 1 }, (_, index) => 1.7 + ((half - 1.7) * index) / bays);
    const line = depth - 0.75;
    return {
        spots: reaches.flatMap((reach) => [point(middle - reach, line), point(middle + reach, line)]),
        rows: [[point(middle - half, line), point(middle + half, line)]],
    };
};

/** The columns round the edge of a podium out in the hall: a ring of them, or four to a side, or stout ones at its corners alone. */
const islandColumns = (top: PodiumTop, column: StepStyle['column']): { spots: Vec2[]; rows: [Vec2, Vec2][] } => {
    const stout = column === 'piers' || column.radius > 0.5;
    if (top.kind === 'round') {
        const count = stout ? 6 : 8;
        const spots = Array.from({ length: count }, (_, index) =>
            polar(top.center, ((index + 0.5) / count) * Math.PI * 2, top.radius - 0.7),
        );
        return { spots, rows: [] };
    }
    const { x0, z0, x1, z1 } = expandRect(top.rect, -0.75);
    const corners: Vec2[] = [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
    ];
    const rows = corners.map((corner, index): [Vec2, Vec2] => [corner, corners[(index + 1) % 4]]);
    if (stout) return { spots: corners, rows };

    // The middle bay of each side stays wider than those by the corners.
    const spots = rows.flatMap(([from, to]) =>
        [0, 0.29, 0.71].map(
            (share): Vec2 => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share],
        ),
    );
    return { spots, rows };
};

/** What stands either side at the foot of a podium's steps, on the side `towards` which its front looks. */
const flankSteps = (context: ChunkContext, flank: Setting, ground: Rect, towards: Side): void => {
    const [cx, cz] = rectCenter(ground);
    const { heading, alongAngle } = wallFrame(opposite[towards]);
    const deep = towards === 'n' || towards === 's' ? ground.z1 - ground.z0 : ground.x1 - ground.x0;
    const foot = polar([cx, cz], heading, deep / 2 + 0.7);
    for (const reach of [-3.6, 3.6]) {
        const position = polar(foot, alongAngle, reach);
        if (context.placement.claim(rectAround(position, 0.45)))
            flank(context, { position, turns: turnsToward(polar([0, 0], heading, 1)) }, context.ceilingHeight);
    }
};

const buildSteppedHall =
    (style: StepStyle) =>
    (context: ChunkContext): void => {
        const { random } = context;
        context.raiseCeiling(random.range(...style.ceiling));
        const { top, steps, against } = siteOf(context, style.stone);
        const ground = podiumGround(top, steps);
        const floor = addPodium(context, top, steps);
        const over = top.kind === 'square' ? top.rect : rectAround(top.center, top.radius * 0.7);
        const front = against ? opposite[against] : random.pick(sides);
        const depth = against === 'n' || against === 's' ? over.z1 - over.z0 : over.x1 - over.x0;
        const columns = against ? terraceColumns(against, over, depth - 0.1) : islandColumns(top, style.column);
        raiseColumns(context, style, { ...columns, floor });

        const { heading } = wallFrame(opposite[front]);
        const middle = against
            ? wallFrame(against).point(context.size / 2, style.backdrop ? 2.3 : 1.5)
            : rectCenter(over);
        const turns = turnsToward(polar([0, 0], heading, 1));
        style.crown(context, { position: middle, turns, elevation: floor }, context.ceilingHeight - floor);
        context.addSight(middle, 1);
        if (against) style.backdrop?.(context, against, floor);
        if (style.flank) flankSteps(context, style.flank, ground, front);
        style.light(context, over);
    };

/** A hall of broad steps in `zone`, up to a platform among columns. */
const steppedHall = (zone: SteppedZone, label: string, weight: number): Archetype => ({
    zone,
    label,
    weight,
    takesStairs: false,
    build: buildSteppedHall(styles[zone]),
});

/** The tread of the wide flight, and how far the floor before the doorway reaches out from its wall. */
const flightTread = 0.32;
const headDepth = 3.4;
/** Metres up a doorway may be for one straight flight to reach it with floor left at its foot. */
const flightReach: Vec2 = [1.2, 5.2];

/** The ground a wide flight up to `opening` stands on: the platform before the doorway and the steps below it. */
const flightGround = (
    context: ChunkContext,
    { side, level, span }: RaisedOpening,
    { width, shift, beyond }: { width: number; shift: number; beyond: number },
) => {
    const { size } = context;
    const middle = clamp((span[0] + span[1]) / 2 + shift, width / 2 + 2.4, size - width / 2 - 2.4);
    const along: Vec2 = [
        Math.max(0, Math.min(span[0] - 0.4, middle - width / 2 - beyond)),
        Math.min(size, Math.max(span[1] + 0.4, middle + width / 2 + beyond)),
    ];
    const frame = wallFrame(side);
    const run = flightLength(level, flightTread);
    return {
        frame,
        width,
        middle,
        along,
        run,
        platform: frame.rect(along, [-0.1, headDepth]),
        steps: frame.rect([middle - width / 2 - 0.3, middle + width / 2 + 0.3], [headDepth, headDepth + run + 0.4]),
    };
};

/** Whether a wide flight to `opening` stands clear of the doorways, and of the floor before every other raised one. */
const flightFits = (context: ChunkContext, opening: RaisedOpening, rects: readonly Rect[]): boolean => {
    const others = raisedOpenings(context)
        .filter((other) => other.side !== opening.side)
        .map(({ side, span }) => wallFrame(side).rect([span[0] - 0.6, span[1] + 0.6], [0, headDepth]));
    // With two more to reach, the hall keeps its floor for their stairs.
    return (
        others.length < 2 &&
        rects.every(
            (rect) => context.placement.isFree(rect, structure) && !others.some((other) => rectsOverlap(rect, other)),
        )
    );
};

/**
 * The widest wide flight to `opening` that fits the room: narrower, or moved along its wall, or with less of
 * its platform either side, where a doorway stands too near.
 */
const layFlight = (context: ChunkContext, opening: RaisedOpening) => {
    const widest = clamp(opening.span[1] - opening.span[0] + 2.4, 5.5, 8);
    return [widest, 4.4]
        .flatMap((width) =>
            [1.5, 0.3].flatMap((beyond) =>
                [0, 1.5, -1.5, 3, -3].map((shift) => flightGround(context, opening, { width, shift, beyond })),
            ),
        )
        .find(({ platform, steps }) => flightFits(context, opening, [platform, steps]));
};

/** The columns a wide flight climbs between, either side of its head and along its foot, and its lamps. */
const lineFlight = (
    context: ChunkContext,
    style: StepStyle,
    { frame, width, middle, along, run }: ReturnType<typeof flightGround>,
    level: number,
): void => {
    const plain = { ...style, lintels: false };
    const beside = width / 2 + 0.75;
    const head = [-beside, beside].map((reach) => frame.point(middle + reach, headDepth - 0.75));
    if (along[1] - along[0] > width + 2) raiseColumns(context, plain, { spots: head, rows: [], floor: level });
    const foot = [headDepth + run * 0.42, headDepth + run]
        .flatMap((depth) => [-beside - 0.4, beside + 0.4].map((reach) => frame.point(middle + reach, depth)))
        .filter((spot) => context.placement.claim(rectAround(spot, 0.5)));
    raiseColumns(context, plain, { spots: foot, rows: [], floor: 0 });
    for (const depth of [headDepth * 0.6, headDepth + run * 0.7])
        addPendant(context, frame.point(middle, depth), Math.min(level + 3.4, context.ceilingHeight - 0.8));
};

/**
 * A hall climbed by one flight as wide as a street: it rises straight from the floor, between columns, to a
 * platform before a doorway a storey up. Any other doorway above the floor is reached along the walls.
 */
const grandFlight: Archetype = {
    zone: 'service',
    label: 'Grand flight',
    weight: 0,
    // No room of the back-of-house: other places build it among theirs (`sharedConnectors`).
    connector: 0,
    build: (context) => {
        const opening = raisedOpeningWithin(context, flightReach);
        const ground = opening && layFlight(context, opening);
        const { zone } = context.info.record;
        if (!opening || !ground) {
            buildStairHall(context);
            return;
        }
        const style: StepStyle = isStepped(zone) ? styles[zone] : styles.palace;
        const { frame, width, middle, along, run, platform } = ground;
        const { level } = opening;
        context.raiseCeiling(Math.max(context.info.zone.ceilingHeight, raisedCeiling(context, 5)));
        const look = stairLookFor(context, { allowed: solidForms });
        const { stone } = style;

        context.mesh.box(stone, [platform.x0, 0, platform.z0], [platform.x1, level, platform.z1], ['bottom']);
        context.addFloorRegion(platform, level);
        context.addBoxCollider(platform, { bottom: 0, top: level - 0.02 });
        context.placement.reserve(platform);
        addFlight(context, {
            ...stairOf(look),
            material: stone,
            sideMaterial: stone,
            start: frame.point(middle, headDepth + run),
            heading: frame.heading + Math.PI,
            width,
            from: 0,
            to: level,
            tread: flightTread,
            left: look.guard,
            right: look.guard,
        });
        const corners = along.map((at) => frame.point(at, headDepth));
        for (const [index, at] of along.entries()) {
            addEdgeGuard(
                context,
                corners[index],
                frame.point(middle + (index ? 1 : -1) * (width / 2), headDepth),
                level,
                look.guard,
            );
            if (at > 0.01 && at < context.size - 0.01)
                addEdgeGuard(context, frame.point(at, 0), corners[index], level, look.guard);
        }
        climbToTheRest(context, [opening], [platform, ground.steps]);

        lineFlight(context, style, ground, level);
    },
};

export const grandStepArchetypes = {
    grandFlight,
    templeHall: steppedHall('palace', 'Temple hall', 1.5),
    greatSteps: steppedHall('cathedral', 'Great steps', 1.6),
    sunTerrace: steppedHall('amberHalls', 'Sun terrace', 1.5),
    marbleSteps: steppedHall('spa', 'Marble steps', 1.3),
    goldenSteps: steppedHall('celestial', 'Golden steps', 1.6),
    sculptureSteps: steppedHall('gallery', 'Sculpture steps', 1.4),
    tribune: steppedHall('brutalist', 'Tribune', 1.5),
    pylonSteps: steppedHall('megastructure', 'Pylon steps', 1.3),
    dreamSteps: steppedHall('poolrooms', 'Tiled steps', 1.3),
} satisfies Record<string, Archetype>;
