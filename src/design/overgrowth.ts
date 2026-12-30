import type { ChunkContext } from '../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addFloorBreach, addWallBreach } from '../construction/elements/breach';
import { addMould } from '../construction/elements/mould';
import {
    addBodyInWall,
    addBoughFromWall,
    addCreepingRoots,
    addHybridFlowers,
    addRootHeave,
    bodyMiddle,
    drawRipened,
    drawTurned,
    type FirstTurn,
    type NaturalForm,
    type NatureTurn,
    type StrangerTurn,
} from '../construction/elements/overgrowth';
import type { FigurePose } from '../construction/props/figures';
import { clamp, lerp } from '../shared/math';
import { typedEntries, typedKeys } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import { expandRect, rectAround, rectOf, rectsOverlap } from '../shared/rect';
import type { PropPlacement, Vec2 } from '../types/geometry';
import type { Mood } from '../types/moods';
import { type Side, sides } from '../types/world';
import { claimFreeSpot, turnsToward } from './archetypes/recipes';
import { moodConfig } from './moods';
import { chunkStrangeness, frayingOf } from './strangeness';

/**
 * How far nature turns where the world frays, after the Shimmer. A room's `overgrowth`, from 0 to 1, rises
 * with how far its wing has frayed and its mood's `strangeness` (see `moods.ts`), and more at the end of a
 * dead end. The further it has gone, the more of the room's trees, plants and logs have turned, the stranger
 * the ways they turn, and the more the growth has got into the walls and the floor.
 *
 * A room whose record `ripens` turns by stages: the same things turn first, whatever came at one overgrowth is there at
 * any greater one, and more comes on top of it. In a room built before any did, each overgrowth is a throw of its own.
 */
export const overgrowthConfig = {
    /** Added at the end of a dead end, however plausible its wing. */
    deadEnd: 0.3,
    /** Odds that a natural thing of each form has turned, where overgrowth is full. */
    turnOdds: { tree: 0.6, plant: 0.45, lying: 0.5 } satisfies Record<NaturalForm, number>,
    /** The least overgrowth each turn comes at: flowers and lichen first, a body in a trunk last. */
    turnsFrom: {
        blooming: 0,
        lichen: 0,
        wrung: 0.25,
        tumorous: 0.3,
        doubled: 0.35,
        crystal: 0.4,
        body: 0.55,
    } satisfies Record<NatureTurn, number>,
    /** The forms each turn can take hold of. */
    turnForms: {
        blooming: ['tree', 'plant', 'lying'],
        lichen: ['tree', 'plant', 'lying'],
        wrung: ['tree', 'plant'],
        tumorous: ['tree', 'plant', 'lying'],
        doubled: ['tree', 'plant'],
        crystal: ['tree', 'plant', 'lying'],
        body: ['tree'],
    } satisfies Record<NatureTurn, readonly NaturalForm[]>,
    /**
     * How a mood leans the ways nature turns: a dreamy wing blooms and crystallises and stands twice, a
     * hopeful one only flowers, a creepy one swells and grows bodies, a menacing one wrings and swells.
     */
    turnsByMood: {
        serene: { blooming: 3, lichen: 1.5, crystal: 1.2 },
        dreamy: { crystal: 2.5, blooming: 2, doubled: 2, lichen: 1.5 },
        curious: { crystal: 2, lichen: 2, doubled: 1.5, blooming: 1.5, tumorous: 0.6 },
        hopeful: { blooming: 4, lichen: 1 },
        solitary: { lichen: 2, crystal: 1.5, wrung: 1, blooming: 1 },
        lonely: { lichen: 2, wrung: 1.5, blooming: 1, body: 0.6 },
        melancholy: { wrung: 2, lichen: 2, blooming: 1.5, body: 1 },
        eerie: { body: 2, doubled: 2, lichen: 1.5, crystal: 1, tumorous: 1 },
        creepy: { tumorous: 2.5, body: 2, wrung: 1.5, lichen: 1 },
        menacing: { tumorous: 2.5, wrung: 2, crystal: 1, body: 1 },
    } satisfies Record<Mood, Partial<Record<NatureTurn, number>>> as Record<Mood, Partial<Record<NatureTurn, number>>>,
    /** How a room with no mood leans them. */
    turnsUnmooded: { blooming: 2, lichen: 2, tumorous: 1, wrung: 1, crystal: 1, doubled: 1, body: 1 } satisfies Record<
        NatureTurn,
        number
    >,
    /** The most pieces of growth a room holds in its walls and floor, where overgrowth is full. */
    mostPieces: 4,
    /**
     * The most triangles nature's turning may add to one room, over what it would hold untouched: a turned
     * tree costs two or three times its own, so the thickest woods turn only some of theirs.
     */
    allowance: 8_000,
    /** What a body grown in a trunk or a wall costs: as much as a statue, so only one comes, and early. */
    bodyCost: 7_000,
    /** How a room that ripens does so. */
    ripening: {
        /**
         * What a room may spend over what it would hold untouched, in place of `allowance`. Nothing starts to turn that
         * would not fit in it fully ripe, so it is not overrun by the last to turn.
         */
        allowance: 9_900,
        /** How much of it goes to things turning stranger, and how much is kept for the walls and the floor. */
        stranger: 7_400,
        kept: 1_000,
        /** What each turn costs fully ripe, as a tree or as anything smaller. */
        costs: {
            blooming: { tree: 1_050, small: 480 },
            lichen: { tree: 1_000, small: 700 },
            wrung: { tree: 1_700, small: 950 },
            tumorous: { tree: 2_700, small: 2_700 },
            doubled: { tree: 1_600, small: 750 },
            crystal: { tree: 1_300, small: 650 },
            body: { tree: 7_400, small: 7_400 },
        } satisfies Record<NatureTurn, { tree: number; small: number }>,
        /** Above 1, more of what will turn does so early on, since a room can only pay for so few. */
        soon: 1.6,
        /** How thickly flowers or lichen grow on what goes on to turn stranger. */
        thicknessBelow: 0.5,
        /** How far a growth spreading over a wall has got as it comes, as a share of where it ends up. */
        spreadFrom: 0.45,
        /** How much likelier a piece is for each step of `from`, so the last to come into a room are its strangest. */
        strangerLater: 2,
        /** Odds that a room with walls for it comes to a body sunk in one: it costs so much that the room saves up for it. */
        bodyInWallOdds: 0.6,
    },
} as const;

/** How far nature has turned in the room `context` builds, from 0 (not at all) to 1. Never at home. */
export const overgrowthOf = (context: ChunkContext): number => {
    const { info } = context;
    if (info.overgrowth !== undefined) return info.overgrowth;
    if (context.isHome) return 0;

    const { record, worldSeed, coordinates } = info;
    const mood = record.mood ? moodConfig.traits[record.mood].strangeness : 1;
    const fraying = frayingOf(chunkStrangeness(worldSeed, coordinates)) * mood;
    return clamp(fraying + (record.deadEnd ? overgrowthConfig.deadEnd : 0), 0, 1);
};

/** The turns a thing begins to ripen with. */
const firstTurns = ['blooming', 'lichen'] as const satisfies readonly FirstTurn[];

const isFirstTurn = (turn: NatureTurn): turn is FirstTurn => firstTurns.some((first) => first === turn);

/** How many triangles nature's turning has added to each room so far (see `allowance`). */
const spentIn = new WeakMap<ChunkContext, number>();

/** What is left of a room's allowance. */
const leftIn = (context: ChunkContext): number =>
    (context.info.record.ripens ? overgrowthConfig.ripening.allowance : overgrowthConfig.allowance) -
    (spentIn.get(context) ?? 0);

const spend = (context: ChunkContext, triangles: number): void => {
    spentIn.set(context, (spentIn.get(context) ?? 0) + triangles);
};

/**
 * Draws `draw` and counts what it adds against the room's allowance. `draw` is handed `own`, to draw what
 * would have stood there anyway, untouched, which is not counted.
 */
const spending = (context: ChunkContext, draw: (own: () => void) => void, own: () => void = () => {}): void => {
    const start = context.mesh.triangleCount;
    let owned = 0;
    draw(() => {
        const before = context.mesh.triangleCount;
        own();
        owned = context.mesh.triangleCount - before;
    });
    spend(context, context.mesh.triangleCount - start - owned);
};

/** Seeded by where a thing stands in its room, so the room's own stream is left alone. */
const streamAt = (context: ChunkContext, placement: PropPlacement): SeededRandom => {
    const { worldSeed, coordinates } = context.info;
    const [x, , z] = context.mesh.toChunk([placement.position[0], 0, placement.position[1]]);
    return new SeededRandom(
        hash(worldSeed, coordinates.x, coordinates.z, 'nature', Math.round(x * 100), Math.round(z * 100)),
    );
};

/** How a room's mood leans the ways nature turns in it. */
const leansOf = ({ info: { record } }: ChunkContext): Partial<Record<NatureTurn, number>> =>
    record.mood ? overgrowthConfig.turnsByMood[record.mood] : overgrowthConfig.turnsUnmooded;

/**
 * How the natural thing of `form` set down at `placement` has turned, if it has, and the stream whatever
 * the turn adds draws from.
 */
const turnAt = (
    context: ChunkContext,
    placement: PropPlacement,
    form: NaturalForm,
): { turn: NatureTurn; random: SeededRandom; amount: number } | undefined => {
    const amount = overgrowthOf(context);
    if (amount <= 0 || leftIn(context) <= 0) return undefined;

    const random = streamAt(context, placement);
    if (!random.chance(overgrowthConfig.turnOdds[form] * amount)) return undefined;

    const weights: Partial<Record<NatureTurn, number>> = {};
    for (const [turn, weight] of typedEntries(leansOf(context)))
        if (overgrowthConfig.turnsFrom[turn] <= amount && overgrowthConfig.turnForms[turn].some((f) => f === form))
            weights[turn] = weight;
    if (leftIn(context) < overgrowthConfig.bodyCost) weights.body = 0;
    if (!Object.values(weights).some((weight) => (weight ?? 0) > 0)) return undefined;

    return { turn: random.weighted(weights), random, amount };
};

/** What stranger turns have cost each room that ripens. */
const spentOnStranger = new WeakMap<ChunkContext, number>();

/**
 * What a natural thing comes to as its room ripens: what it begins with, and from which overgrowth on it is what. Where the
 * mood knows neither flowers nor lichen, it begins with nothing and goes straight to turning stranger.
 */
type Course = { first?: FirstTurn; from: number; stranger?: { turn: StrangerTurn; from: number }; seed: number };

/**
 * The course of the natural thing of `form` set down at `placement`, if it ever turns. It is the same however far the room
 * has ripened, and pays for all it will come to at once, so a thing never makes way for one that turned later.
 */
const courseAt = (context: ChunkContext, placement: PropPlacement, form: NaturalForm): Course | undefined => {
    const { ripening, turnOdds, turnsFrom, turnForms } = overgrowthConfig;
    const random = streamAt(context, placement);
    const roll = random.next() / turnOdds[form];
    if (roll >= 1) return undefined;

    const from = roll ** ripening.soon;
    const firsts: Partial<Record<FirstTurn, number>> = {};
    const all: Partial<Record<NatureTurn, number>> = {};
    for (const [turn, weight] of typedEntries(leansOf(context))) {
        if (!turnForms[turn].some((suited) => suited === form)) continue;

        all[turn] = weight;
        if (isFirstTurn(turn)) firsts[turn] = weight;
    }
    const last = random.weighted(all);
    const begins = Object.keys(firsts).length > 0;
    const first = isFirstTurn(last) ? last : begins ? random.weighted(firsts) : undefined;
    const seed = random.integer(0, 1_000_000_000);

    const costOf = (turn: NatureTurn) => ripening.costs[turn][form === 'tree' ? 'tree' : 'small'];
    const left = leftIn(context) - ripening.kept;
    const strangerSpent = spentOnStranger.get(context) ?? 0;
    if (!isFirstTurn(last)) {
        const cost = (first ? costOf(first) * ripening.thicknessBelow : 0) + costOf(last);
        if (cost <= left && strangerSpent + costOf(last) <= ripening.stranger) {
            spend(context, cost);
            spentOnStranger.set(context, strangerSpent + costOf(last));
            return { first, from, stranger: { turn: last, from: Math.max(from, turnsFrom[last]) }, seed };
        }
    }
    if (!first || costOf(first) > left) return undefined;

    spend(context, costOf(first));
    return { first, from, seed };
};

/** Draws a natural thing of a room that ripens as far along its course as the room has got. What a room has brought apart itself stays so. */
const addRipening = (
    context: ChunkContext,
    placement: PropPlacement,
    { form, girth, draw }: { form: NaturalForm; girth: number; draw: () => void },
): void => {
    const amount = overgrowthOf(context);
    const isApart = placement.decay !== undefined && placement.decay !== 'whole';
    const course = amount > 0 && !isApart ? courseAt(context, placement, form) : undefined;
    if (!course) {
        context.withFrame(placement, draw);
        return;
    }
    if (course.from > amount) {
        context.withFrame({ ...placement, decay: 'whole' }, draw);
        return;
    }
    const { first, stranger, seed } = course;
    const ceiling = context.reachAbove(placement.elevation ?? 0);
    context.withFrame({ ...placement, decay: 'whole' }, () =>
        drawRipened(
            context,
            {
                first,
                stranger: stranger && stranger.from <= amount ? stranger.turn : undefined,
                thickness: stranger ? overgrowthConfig.ripening.thicknessBelow : 1,
                form,
                amount,
                seed,
                girth,
                ceiling,
            },
            draw,
        ),
    );
};

/**
 * Draws a natural thing of `form` at `placement`, in its own frame, as the dream has turned it there, if it
 * has (see {@link overgrowthConfig}); otherwise as `draw` draws it. `girth` is a tree's trunk.
 */
export const addNatural = (
    context: ChunkContext,
    placement: PropPlacement,
    form: NaturalForm,
    draw: () => void,
    girth = 0.25,
): void => {
    if (context.info.record.ripens) {
        addRipening(context, placement, { form, girth, draw });
        return;
    }
    const turned = turnAt(context, placement, form);
    if (!turned) {
        context.withFrame(placement, draw);
        return;
    }
    const ceiling = context.reachAbove(placement.elevation ?? 0);
    spending(
        context,
        (own) =>
            context.withFrame({ ...placement, decay: 'whole' }, () =>
                drawTurned(context, { ...turned, form, girth, ceiling }, own),
            ),
        draw,
    );
};

/** The headroom of a room for what grows on its walls: under its ceiling, short of any cove. */
const wallTop = (context: ChunkContext): number =>
    context.ceilingHeight - 0.15 - (context.info.zone.form?.ceilingCove ?? 0);

/**
 * A free stretch of edge wall, `half` either side of its middle and between `heights`, clear of any opening in
 * it, with `depth` of free floor in front of it. Takes the stretch, keeps the floor in front free, and says
 * where it is. What stands out from the wall and only `touches` it over some of those heights takes no more of it than that.
 */
const takeWall = (
    context: ChunkContext,
    random: SeededRandom,
    { half, heights, touches = heights, depth }: { half: number; heights: Vec2; touches?: Vec2; depth: number },
): { side: Side; along: number } | undefined => {
    const { size } = context;
    const stretches = sides.flatMap((side) => {
        const open = openSpanOf(context.info.edges[side].shape);
        const spans: Vec2[] = open
            ? [
                  [0, open[0]],
                  [open[1], size],
              ]
            : [[0, size]];
        // Clear of the corners, which may curve, and of the jambs of an opening.
        return spans
            .map(([from, to]): Vec2 => [Math.max(from + 0.4, 1.5) + half, Math.min(to - 0.4, size - 1.5) - half])
            .filter(([from, to]) => to > from)
            .map((span) => ({ side, span }));
    });
    for (let attempt = 0; attempt < 12 && stretches.length; attempt++) {
        const { side, span } = random.pick(stretches);
        const along = random.range(span[0], span[1]);
        const [x0, , z0] = wallFacePoint(side, along - half, 0);
        const [x1, , z1] = wallFacePoint(side, along + half, 0, depth);
        const front = rectOf(x0, z0, x1, z1);
        if (!context.isClear(front) || !context.placement.isFree(front, { borderMargin: 0 })) continue;
        if (context.raisedFloors.some((floor) => rectsOverlap(floor, front))) continue;
        const stretch: Vec2 = [along - half, along + half];
        if (!context.isWallFree(side, stretch, heights) || !context.mountOnWall(side, stretch, touches)) continue;

        context.placement.reserve(front);
        return { side, along };
    }
    return undefined;
};

/** The frame of an edge wall's face at `along`: x along the wall, y up it, z out into the room. */
const wallFrame = (side: Side, along: number): PropPlacement => {
    const [x, , z] = wallFacePoint(side, along, 0);
    const [nx, , nz] = wallFaceNormal(side);
    return { position: [x, z], turns: turnsToward([nx, nz]), elevation: 0, decay: 'whole' };
};

type Piece = {
    /** The least overgrowth it comes at. */
    from: number;
    /** Relative odds in a given room; 0 where it cannot grow. */
    weight: (context: ChunkContext) => number;
    /** Grows it in the room, drawing from `random`, `spread` of the way to its full size; false when it found no place. */
    place: (context: ChunkContext, random: SeededRandom, spread: number) => boolean;
};

/** Roots grown up a wall from the floor, sinking into it and out again. */
const roots = (context: ChunkContext, random: SeededRandom): boolean => {
    const half = random.range(0.9, 1.8);
    const top = wallTop(context);
    const spot = takeWall(context, random, { half, heights: [0, top], depth: 0.9 });
    if (!spot) return false;

    context.withFrame(wallFrame(spot.side, spot.along), () => addCreepingRoots(context, half, top));
    return true;
};

/** Mould spreading over a wall. */
const mould = (context: ChunkContext, random: SeededRandom, spread: number): boolean => {
    const top = wallTop(context);
    const radius = Math.min(random.range(0.5, 1.5), (top - 0.3) / 2);
    if (radius < 0.4) return false;

    const middle = random.range(radius * 0.6, top - radius);
    const spot = takeWall(context, random, {
        half: radius * 1.5,
        heights: [middle - radius * 1.5, middle + radius * 1.5],
        depth: 0.4,
    });
    if (!spot) return false;

    context.withFrame(wallFrame(spot.side, spot.along), () => addMould(context, [0, middle], radius, top, { spread }));
    return true;
};

/** A bough burst out of a wall above head height, turning up into the room with leaves and flowers. */
const bough = (context: ChunkContext, random: SeededRandom): boolean => {
    const top = wallTop(context);
    const height = random.range(2.2, Math.min(2.8, top - 1.2));
    const reach = random.range(1.2, 2.4);
    const girth = random.range(0.14, 0.24);
    const breach = girth * 1.3;
    const broken = breach + 0.6;
    const foot = height - girth - 0.5;
    const spot = takeWall(context, random, {
        half: 1.4,
        heights: [foot, top],
        touches: [foot, Math.min(top, height + broken)],
        depth: reach + 0.6,
    });
    if (!spot) return false;

    context.withFrame(wallFrame(spot.side, spot.along), () => addBoughFromWall(context, { height, reach, top, girth }));
    addWallBreach(context, spot.side, spot.along, height, {
        radii: [breach, breach],
        sense: 'bursting',
        reach: [breach + 0.5, broken],
    });
    return true;
};

/** Roots heaving up through the floor, breaking it round them. */
const heave = (context: ChunkContext, random: SeededRandom): boolean => {
    const radius = random.range(0.5, 0.9);
    const reach = radius * 2.1;
    const position = claimFreeSpot(context, random, [reach, reach], { clearance: 0.6 });
    if (!position) return false;

    const placement: PropPlacement = { position, turns: 0, decay: 'whole' };
    context.withFrame(placement, () => {
        addRootHeave(context, radius);
        context.addCircleCollider([0, 0], radius * 0.7);
    });
    addFloorBreach(context, placement, { radii: [radius, radius], reach: [reach, reach], sense: 'bursting' });
    return true;
};

/** A body sunk into a wall to the shoulders, grown over, the mould round it ringing out over the wall. */
const bodyInWall = (context: ChunkContext, random: SeededRandom, spread: number): boolean => {
    const top = wallTop(context);
    const rings = Math.min(random.range(1.1, 1.8), top - 1.3);
    if (rings < 0.9) return false;

    const spot = takeWall(context, random, {
        half: rings * 1.2,
        heights: [0, top],
        touches: [0, Math.min(top, bodyMiddle + rings * 1.5)],
        depth: 0.9,
    });
    if (!spot) return false;

    const pose = random.pick<FigurePose>(['armsOpen', 'standing', 'reaching', 'coveringEyes']);
    const material = random.pick(['lichenGrey', 'moss', 'plasterCast'] as const);
    context.withFrame(wallFrame(spot.side, spot.along), () => {
        addBodyInWall(context, { pose, material, rings, top, spread });
        context.addBoxCollider({ x0: -0.4, z0: 0, x1: 0.4, z1: 0.35 });
    });
    return true;
};

/** Flowers of no one kind come up through the open ground in clumps. */
const meadow = (context: ChunkContext, random: SeededRandom): boolean => {
    let grown = 0;
    for (let attempt = 0; attempt < 30 && grown < random.integer(4, 9); attempt++) {
        const position: Vec2 = [random.range(1, context.size - 1), random.range(1, context.size - 1)];
        const around = expandRect(rectAround(position, 0.3, 0.3), 0.1);
        if (!context.isClear(around) || !context.placement.isFree(around)) continue;

        context.withFrame({ position, turns: 0, decay: 'whole' }, () =>
            addHybridFlowers(context, [0, 0, 0], [0, 1, 0], random.range(0.35, 0.6)),
        );
        grown++;
    }
    return grown > 0;
};

const indoors = (context: ChunkContext) => !context.isOutdoor && context.info.record.zone !== 'cave';

const pieces = {
    roots: { from: 0, weight: (context) => (indoors(context) ? 3 : 0), place: roots },
    mould: { from: 0, weight: (context) => (indoors(context) ? 2.5 : 0), place: mould },
    meadow: { from: 0, weight: (context) => (context.isOutdoor ? 3 : 0), place: meadow },
    heave: { from: 0.3, weight: () => 1.2, place: heave },
    bough: {
        from: 0.35,
        weight: (context) => (indoors(context) && wallTop(context) > 3.4 ? 1.6 : 0),
        place: bough,
    },
    bodyInWall: {
        from: 0.6,
        weight: (context) =>
            indoors(context) && wallTop(context) > 2.4 && leftIn(context) >= overgrowthConfig.bodyCost ? 1.2 : 0,
        place: bodyInWall,
    },
} satisfies Record<string, Piece>;

type PieceId = keyof typeof pieces;

/** Pieces that may come into a room more than once. */
const comesAgain = (id: PieceId): boolean => id === 'roots' || id === 'mould';

/** The odds of each piece but a body to come into a room that ripens at overgrowth `from`, after those already `grown`. */
const weightsAt = (
    context: ChunkContext,
    from: number,
    grown: readonly PieceId[],
): Partial<Record<PieceId, number>> => {
    const weights: Partial<Record<PieceId, number>> = {};
    for (const id of typedKeys(pieces))
        if (id !== 'bodyInWall' && pieces[id].from <= from && (comesAgain(id) || !grown.includes(id)))
            weights[id] = pieces[id].weight(context) * (1 + pieces[id].from * overgrowthConfig.ripening.strangerLater);
    return weights;
};

/**
 * Lets nature into a room that ripens, one piece after another, each at an overgrowth of its own and from a stream of its
 * own. So a room holds what it held at any lesser overgrowth, where it was, the mould spread further, and more besides.
 */
const ripenRoom = (context: ChunkContext, amount: number): PieceId[] => {
    const { ripening, mostPieces, bodyCost } = overgrowthConfig;
    const { worldSeed, coordinates, record } = context.info;
    const streamOf = (...of: (string | number)[]) =>
        new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'ripening', ...of));
    const early = streamOf('early').next();
    const comesAt = (index: number) => (index + 1 - early) / mostPieces;
    const comesToBody = pieces.bodyInWall.weight(context) > 0 && streamOf('body').chance(ripening.bodyInWallOdds);
    const bodyIndex = comesToBody
        ? Array.from({ length: mostPieces }, (_, index) => index).find(
              (index) => comesAt(index) >= pieces.bodyInWall.from,
          )
        : undefined;
    const grown: PieceId[] = [];
    for (let index = 0; index < mostPieces; index++) {
        const from = comesAt(index);
        if (from > amount) break;
        // What a body will cost is saved for it until it has come.
        if (index !== bodyIndex && leftIn(context) - (index < (bodyIndex ?? 0) ? bodyCost : 0) <= 0) continue;

        const random = streamOf(index);
        const spread = lerp(ripening.spreadFrom, 1, from < 1 ? (amount - from) / (1 - from) : 1);
        const weights: Partial<Record<PieceId, number>> =
            index === bodyIndex ? { bodyInWall: 1 } : weightsAt(context, from, grown);
        context.withRandom(random, () => {
            for (let attempt = 0; attempt < 3; attempt++) {
                if (!Object.values(weights).some((weight) => (weight ?? 0) > 0)) return;

                const id = random.weighted(weights);
                let placed = false;
                spending(context, () => {
                    placed = pieces[id].place(context, random, spread);
                });
                if (placed) {
                    grown.push(id);
                    return;
                }
                weights[id] = 0;
            }
        });
    }
    return grown;
};

/**
 * Lets nature grow into a finished room as far as it has turned there: roots up the walls, mould ringing
 * over them, boughs burst out of them, roots heaving the floor, a body sunk in a wall; and in the open,
 * flowers of no one kind. Draws from a stream of its own, after the room is dressed. Returns what grew.
 */
export const overgrowRoom = (context: ChunkContext): PieceId[] => {
    const amount = overgrowthOf(context);
    if (amount <= 0 || leftIn(context) <= 0) return [];
    if (context.info.record.ripens) return ripenRoom(context, amount);

    const { worldSeed, coordinates, record } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'overgrowth'));
    const count = Math.floor(amount * overgrowthConfig.mostPieces + random.next());
    const weights: Partial<Record<PieceId, number>> = {};
    for (const id of typedKeys(pieces)) weights[id] = pieces[id].from <= amount ? pieces[id].weight(context) : 0;
    const grown: PieceId[] = [];
    context.withRandom(random, () => {
        for (let attempt = 0; grown.length < count && attempt < count * 3; attempt++) {
            if (!Object.values(weights).some((weight) => (weight ?? 0) > 0)) break;

            const id = random.weighted(weights);
            let placed = false;
            spending(context, () => {
                placed = pieces[id].place(context, random, 1);
            });
            if (placed) grown.push(id);
            if (leftIn(context) <= 0) break;
            if (!comesAgain(id)) weights[id] = 0;
        }
    });
    return grown;
};
