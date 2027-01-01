import type { ChunkContext } from '../../construction/ChunkContext';
import type { FixtureState } from '../../construction/elements/lighting';
import { archBandOutline } from '../../construction/elements/ruins';
import { stepCount } from '../../construction/elements/stairs';
import { addClayPot } from '../../construction/props/conventProps';
import { addWell } from '../../construction/props/farmProps';
import {
    pushedOut,
    raiseBellTower,
    raiseTownHouse,
    type TownFront,
    type TownHouse,
    type TownManner,
} from '../../construction/props/oldTownHouse';
import { addWashingLine } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, lerp } from '../../shared/math';
import { expandRect, rectAround, rectCenter, rectContains, rectCorners, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Mood } from '../../types/moods';
import { sides } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { buildTerraces } from './levels';
import { bendOf, type LanePiece, laneLevel, planHouses, planLanes, type TownPlan, type TownStyle } from './oldTownPlan';

/**
 * The old town: a hill with a town heaped on it before anybody thought of streets. Its lanes are as wide as whoever walks
 * them, go up in steps and never straight on, and are shut in by houses that lean together overhead. By its mood it is
 * the cosiest place in the dream, every window lit and flowers under it, or the one with nobody behind any of its doors.
 */

/** How lived in the town is by its mood, from 0, where every window is dark, to 1. */
export const warmthOf: Record<Mood, number> = {
    serene: 1,
    hopeful: 1,
    dreamy: 0.8,
    curious: 0.7,
    solitary: 0.5,
    melancholy: 0.35,
    lonely: 0.25,
    eerie: 0.12,
    creepy: 0.04,
    menacing: 0,
};

/** What a wing of the town is built of: two kinds of stone, and three plasters that go together. */
const builds = {
    honey: {
        stones: ['estateStone', 'carvedRock'],
        plasters: ['washOchre', 'washCream', 'washRose'],
        roof: 'pantile',
    },
    chalk: {
        stones: ['fieldStone', 'carvedRock'],
        plasters: ['washCream', 'washSage', 'washOchre'],
        roof: 'slate',
    },
    moss: {
        stones: ['fieldStone', 'carvedRock'],
        plasters: ['washSage', 'washCream', 'washRose'],
        roof: 'pantile',
    },
} as const satisfies Record<string, { stones: MaterialKey[]; plasters: MaterialKey[]; roof: MaterialKey }>;

const mannerOf = ({ info }: ChunkContext): TownManner => {
    const random = wingRandom(info, 'old town');
    const build = builds[random.pick(['honey', 'chalk', 'moss'] as const)];
    const warmth = info.record.mood ? warmthOf[info.record.mood] : 0.6;
    return {
        ...build,
        timber: random.pick(['oldBeam', 'plankOld'] as const),
        paints: warmth > 0.3 ? ['boardsTeal', 'boardsRose', 'boardsGreen'] : ['oldBeam', 'plankOld'],
        warmth,
        burnsBehind: candlesFor(warmth),
        fittings: { kind: 'timber' },
    };
};

/** How far the floor of a lane runs on under the houses beside it, whose walls are bent a little otherwise than it is. */
const tucked = 0.34;
/** How far it runs in under a stair, so that no crack is left between them. */
const lapped = 0.02;
/** How far each floor is stood on past its own edge. */
const overlap = 0.08;

/** The ground a flat piece of a lane is laid on: out under the houses, but only just as far as whatever goes on from it. */
const spread = ({ rect }: LanePiece, lanes: readonly LanePiece[], level: number, size: number): Rect => {
    const others = lanes.filter((piece) => piece.kind === 'steps' || Math.abs(piece.level - level) > 0.02);
    const reachOf = (strip: Rect): number =>
        others.some((other) => rectsOverlap(other.rect, strip)) ? lapped : tucked;
    const { x0, z0, x1, z1 } = rect;
    return {
        x0: Math.max(0, x0 - reachOf({ x0: x0 - tucked, z0, x1: x0, z1 })),
        z0: Math.max(0, z0 - reachOf({ x0, z0: z0 - tucked, x1, z1: z0 })),
        x1: Math.min(size, x1 + reachOf({ x0: x1, z0, x1: x1 + tucked, z1 })),
        z1: Math.min(size, z1 + reachOf({ x0, z0: z1, x1, z1: z1 + tucked })),
    };
};

/** A block of the hill with a floor on it, as high as `level`. */
type Block = { outline: readonly Vec2[]; level: number; top: MaterialKey };

/** The steps of a run, each between two lines across the lane, so that they bend with it and no two are cut alike. */
const stepsOf = (
    { start, end, from, to, rect }: Extract<LanePiece, { kind: 'steps' }>,
    bend: (at: Vec2) => Vec2,
    top: MaterialKey,
): Block[] => {
    const steps = stepCount(to - from);
    const isUpright = Math.abs(start[0] - end[0]) < 0.01;
    const half = (isUpright ? rect.x1 - rect.x0 : rect.z1 - rect.z0) / 2 + tucked;
    const lineAt = (share: number): [Vec2, Vec2] => {
        const [x, z] = [lerp(start[0], end[0], share), lerp(start[1], end[1], share)];
        return isUpright ? [bend([x - half, z]), bend([x + half, z])] : [bend([x, z - half]), bend([x, z + half])];
    };
    return Array.from({ length: steps }, (_, step): Block => {
        const [[a, b], [c, d]] = [lineAt(step / steps), lineAt((step + 1) / steps)];
        return { outline: [a, b, d, c], level: from + ((to - from) * (step + 1)) / steps, top };
    });
};

/** The outline of a rect with a corner at least every so many metres along it, for the bend to work on. */
const finely = (rect: Rect, every = 0.7): Vec2[] =>
    rectCorners(rect).flatMap((from, index, corners) => {
        const to = corners[(index + 1) % corners.length];
        const pieces = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / every));
        return Array.from(
            { length: pieces },
            (_, piece): Vec2 => [lerp(from[0], to[0], piece / pieces), lerp(from[1], to[1], piece / pieces)],
        );
    });

/** Lays the lanes: cobbles on the flat and worn steps between, every one solid down to the foot of the hill. */
const layLanes = (
    context: ChunkContext,
    lanes: readonly LanePiece[],
    { bend, stone, paving }: { bend: (at: Vec2) => Vec2; stone: MaterialKey; paving?: MaterialKey },
): void => {
    const { mesh, size } = context;
    const floor = paving ?? context.info.zone.materials.floor;
    const blocks = lanes.flatMap((piece): Block[] =>
        piece.kind === 'steps'
            ? stepsOf(piece, bend, stone)
            : [
                  {
                      outline: finely(spread(piece, lanes, piece.level, size)).map(bend),
                      level: piece.level,
                      top: floor,
                  },
              ],
    );
    for (const { rect } of lanes) context.keptClear.push(rect);
    // Each floor laps over the edge of the lower one beside it, and the higher is laid later and so is the one stood on: two
    // edges bent apart leave no crack to fall through.
    for (const { outline, level, top } of blocks
        .filter((block) => block.level > 0.02)
        .sort((a, b) => a.level - b.level)) {
        mesh.prism(top, outline, [0, level], { hidden: ['bottom'], sides: stone });
        const lapping = pushedOut(
            outline,
            outline.map(() => overlap),
        );
        context.addFloorPolygon(lapping.map(([x, z]): Vec3 => [clamp(x, 0, size), level, clamp(z, 0, size)]));
        context.addPolygonCollider(outline, { bottom: 0, top: level - 0.02 });
    }
};

/** How far off the wall of a house the lane before it is asked for. */
const before = 0.12;
/** The furthest a house looks for the one across the lane. */
const farthest = 4;

/** A house of the plan with its sides on the lanes, all of it bent as the town is. */
const houseAt = (
    rect: Rect,
    { lanes, size, coverings }: { lanes: readonly LanePiece[]; size: number; coverings: readonly Covering[] },
    bend: (at: Vec2) => Vec2,
): Pick<TownHouse, 'outline' | 'fronts'> => {
    const { x0, z0, x1, z1 } = rect;
    const corners: [Vec2, Vec2, Vec2, Vec2] = [
        [x0, z0],
        [x0, z1],
        [x1, z1],
        [x1, z0],
    ];
    const outwards: Vec2[] = [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1],
    ];
    const isInside = ([x, z]: Vec2) => x > 0 && z > 0 && x < size && z < size;
    const fronts = corners.map((from, index): TownFront | undefined => {
        const to = corners[(index + 1) % 4];
        const [ox, oz] = outwards[index];
        const [bentFrom, bentTo] = [bend(from), bend(to)];
        const long = Math.hypot(bentTo[0] - bentFrom[0], bentTo[1] - bentFrom[1]);
        const pointAt = (along: number, off: number): Vec2 => {
            const share = clamp(along / long, 0.02, 0.98);
            return [from[0] + (to[0] - from[0]) * share + ox * off, from[1] + (to[1] - from[1]) * share + oz * off];
        };
        const levelAt = (along: number, off: number) => {
            const point = pointAt(along, off);
            return isInside(point) ? laneLevel(lanes, point) : undefined;
        };
        const front: TownFront = {
            from: bentFrom,
            to: bentTo,
            floorAt: (along) => levelAt(along, before),
            isCovered: (along) =>
                [-0.4, 0, 0.4].some((by) =>
                    coverings.some((each) => rectContains(each.rect, pointAt(along + by, before))),
                ),
            gapAt: (along) => {
                let off = before;
                while (off < farthest && levelAt(along, off) !== undefined) off += 0.1;
                return off;
            },
        };
        const isOnLane = [0.1, 0.3, 0.5, 0.7, 0.9].some((share) => front.floorAt(long * share) !== undefined);
        return isOnLane ? front : undefined;
    });
    return { outline: corners.map(bend) as unknown as TownHouse['outline'], fronts };
};

/** The most lamps a room of the town has over its doors, and how far apart they hang at the least, in metres. */
const lampConfig = { most: 7, apart: 4.2 } as const;

/**
 * How many of them have oil in them, from where nobody lives to where everybody does, and how many windows a candle behind them, and how
 * far apart either stand. **Nothing else lights a lane**, so most of it lies in the dark, and one goes from lamp to lamp.
 */
const burning = {
    lamps: { most: [3, 4], apart: 5 },
    windows: { most: [0, 3], apart: 3.4 },
} as const;

/** Whether one more light may burn at a place, told of each in turn: so many of them at the most, and none near another. */
const spacedOut = (warmth: number, { most, apart }: { most: readonly [number, number]; apart: number }) => {
    const lights: Vec3[] = [];
    return (at: Vec3): boolean => {
        if (lights.length >= Math.round(lerp(most[0], most[1], warmth))) return false;
        if (lights.some((light) => Math.hypot(light[0] - at[0], light[1] - at[1], light[2] - at[2]) < apart))
            return false;

        lights.push(at);
        return true;
    };
};

/** Which windows a candle burns behind, in a room as lived in as `warmth`. */
export const candlesFor = (warmth: number): ((at: Vec3) => boolean) => spacedOut(warmth, burning.windows);

/** Hangs the lamps over the doors, none near another, the first few `kept` whole, and tells the state each has come to. */
const hangLamps = (context: ChunkContext, warmth: number, kept: number): ((at: Vec2) => FixtureState | undefined) => {
    const hung: Vec2[] = [];
    return ([x, z]) => {
        if (hung.length >= lampConfig.most) return undefined;
        if (hung.some((lamp) => Math.hypot(lamp[0] - x, lamp[1] - z) < lampConfig.apart)) return undefined;
        if (hung.length < kept) {
            hung.push([x, z]);
            return context.random.chance(warmth) || hung.length > 1 ? 'lit' : 'flickering';
        }
        if (!context.random.chance(0.6 + warmth * 0.4)) return undefined;

        hung.push([x, z]);
        const odds: Record<FixtureState, number> = {
            lit: 1.2 + warmth * 8,
            flickering: 0.6 * (1 - warmth),
            dead: 1.6 * (1 - warmth),
        };
        return context.random.weighted(odds);
    };
};

/**
 * Deals out the oil among the lamps that hang over the doors. Most of them are dry, the more the fewer live there, but the first
 * two are always found burning, however low, so that nobody comes into a lane with no light in it at all.
 */
const lampsFor = (context: ChunkContext, warmth: number, kept: number): ((at: Vec2) => FixtureState | undefined) => {
    const hang = hangLamps(context, warmth, kept);
    const mayBurn = spacedOut(warmth, burning.lamps);
    let found = 0;
    return (at) => {
        const [x, , z] = context.mesh.toChunk([at[0], 0, at[1]]);
        const state = hang([x, z]);
        if (!state || (state === 'dead' && found > 1) || !mayBurn([x, 0, z])) return state && 'dead';

        found++;
        return state === 'dead' ? 'flickering' : state;
    };
};

/** A house right over a lane: the ground it covers, how high over the floor of the room it begins, and which way the lane goes under it. */
type Covering = { rect: Rect; over: number; isAlongX: boolean };

/** Where houses stand over the lanes, `most` of them. */
const planOver = ({ random }: ChunkContext, lanes: readonly LanePiece[], most: number): Covering[] => {
    const long = ({ rect }: LanePiece) => Math.max(rect.x1 - rect.x0, rect.z1 - rect.z0);
    const planned: Covering[] = [];
    for (const piece of random.shuffle(lanes.filter((each) => long(each) > 1.9 && long(each) < 6))) {
        if (planned.length >= most) break;

        const { rect } = piece;
        const isAlongX = rect.x1 - rect.x0 > rect.z1 - rect.z0;
        const across = isAlongX ? rect.z1 - rect.z0 : rect.x1 - rect.x0;
        if (across > 1.9) continue;

        const deep = Math.min(long(piece), random.range(1.7, 2.7)) / 2;
        const half = across / 2 + 0.1;
        planned.push({
            rect: rectAround(rectCenter(rect), isAlongX ? deep : half, isAlongX ? half : deep),
            over: (piece.kind === 'flat' ? piece.level : Math.max(piece.from, piece.to)) + 2.25,
            isAlongX,
        });
    }
    return planned;
};

/** Raises the houses that stand over the lanes, which go under them in the dark. */
const buildOver = (
    context: ChunkContext,
    coverings: readonly Covering[],
    { lanes, bend, manner }: { lanes: readonly LanePiece[]; bend: (at: Vec2) => Vec2; manner: TownManner },
): void => {
    for (const { rect, over, isAlongX } of coverings) {
        const { outline, fronts } = houseAt(rect, { lanes, size: context.size, coverings: [] }, bend);
        const ends = fronts.map((front, index) => ((index % 2 === 0) === isAlongX ? front : undefined));
        const storeys = context.random.integer(1, 3);
        raiseTownHouse(context, { outline, fronts: ends, storeys, over }, manner, () => undefined);
    }
};

/** Arches thrown from house to house over the lanes, to keep them from falling into each other's arms. */
const throwArches = (
    context: ChunkContext,
    { lanes, covered, most }: { lanes: readonly LanePiece[]; covered: readonly Rect[]; most: number },
    { bend, stone }: { bend: (at: Vec2) => Vec2; stone: MaterialKey },
): void => {
    const { random } = context;
    let thrown = 0;
    for (const piece of random.shuffle([...lanes])) {
        if (thrown >= most) return;

        const { x0, z0, x1, z1 } = piece.rect;
        const isAlongX = x1 - x0 > z1 - z0;
        const across = isAlongX ? z1 - z0 : x1 - x0;
        const at = rectCenter(piece.rect);
        const isShut = covered.some((over) => rectContains(expandRect(over, 0.5), at));
        if (across > 1.9 || Math.max(x1 - x0, z1 - z0) < 1 || isShut) continue;

        const level = piece.kind === 'flat' ? piece.level : Math.max(piece.from, piece.to);
        const placement = { position: bend(at), turns: isAlongX ? 0 : 1, elevation: 0, decay: 'whole' } as const;
        const outline = archBandOutline(across + 0.3, level + random.range(2.5, 4.4), 0.3);
        context.withFrame(placement, () => context.mesh.extrudeSide(stone, outline, [-0.17, 0.17]));
        thrown++;
    }
};

/** Washing hung from house to house, over anybody's reach. */
const hangWashing = (
    context: ChunkContext,
    { lanes }: TownPlan,
    bend: (at: Vec2) => Vec2,
    covered: readonly Rect[],
    most: number,
): void => {
    const { random } = context;
    let hung = 0;
    for (const piece of random.shuffle([...lanes])) {
        if (hung >= most) return;

        const { rect } = piece;
        if (covered.some((over) => rectsOverlap(expandRect(over, 0.4), rect))) continue;

        const [x, z] = rectCenter(rect);
        const isAlongX = rect.x1 - rect.x0 > rect.z1 - rect.z0;
        const [from, to]: [Vec2, Vec2] = isAlongX
            ? [
                  [x, rect.z0],
                  [x, rect.z1],
              ]
            : [
                  [rect.x0, z],
                  [rect.x1, z],
              ];
        const level = piece.kind === 'flat' ? piece.level : Math.max(piece.from, piece.to);
        context.outOfReach(() => addWashingLine(context, bend(from), bend(to), level + random.range(3.6, 5.6)));
        hung++;
    }
};

export type TownRecipe = TownStyle & {
    /** How many houses stand right over its lanes. */
    over: number;
    storeys: Vec2;
    /** How many arches are thrown over them. */
    arches: number;
    /** How many of its lamps are hung whole whatever its mood. */
    lampsKept?: number;
    /** Whether the bell tower stands by its yard, in place of a house. */
    hasTower?: true;
    /** Whatever stands in the yard, on the level of it. */
    furnish?: (context: ChunkContext, plan: Omit<TownPlan, 'houses'>, manner: TownManner) => void;
};

/** Which house gives its ground to the bell tower: the broadest there is, and one by the yard before any other. */
const towerGround = (houses: readonly Rect[], yard: Rect): Rect | undefined => {
    const suits = (rect: Rect) =>
        Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) * (rectsOverlap(rect, expandRect(yard, 0.1)) ? 2 : 1);
    return houses.reduce<Rect | undefined>(
        (best, rect) => (best && suits(best) >= suits(rect) ? best : rect),
        undefined,
    );
};

/** Lays the lanes of a room and heaps its houses on all the rest, built and fitted out in a `manner`. */
export const buildTown = (context: ChunkContext, recipe: TownRecipe, manner = mannerOf(context)): void => {
    const { random, size } = context;
    // Laid again where a doorway was left cut off, the town comes out another.
    for (let failed = 0; failed < context.climbsFailed; failed++) random.next();
    const plan = planLanes(context, recipe);
    if (!plan) {
        buildTerraces(context);
        return;
    }
    context.standAlone();
    context.isWarren = true;
    const { lanes } = plan;
    const bend = bendOf(context);
    layLanes(context, lanes, { bend, stone: manner.stones[1], paving: manner.paving });
    const coverings = planOver(context, lanes, recipe.over);
    const lampOf = lampsFor(context, manner.warmth, recipe.lampsKept ?? 0);
    for (const side of sides) context.builtOver.add(side);
    const houses = planHouses(context, lanes);
    const tower = recipe.hasTower ? towerGround(houses, plan.yard) : undefined;
    for (const rect of houses) {
        context.placement.reserve(rect);
        const house = houseAt(rect, { lanes, size, coverings }, bend);
        if (rect === tower) {
            raiseBellTower(context, house, manner, lampOf);
            continue;
        }
        // What stands behind the front row goes up over it, so that there is always more town above.
        const isBehind = !house.fronts.some(Boolean);
        const storeys = random.integer(...recipe.storeys) + (isBehind ? 1 : 0);
        raiseTownHouse(context, { ...house, storeys }, manner, lampOf);
    }
    buildOver(context, coverings, { lanes, bend, manner });
    const covered = coverings.map(({ rect }) => rect);
    throwArches(context, { lanes, covered, most: recipe.arches }, { bend, stone: manner.stones[1] });
    hangWashing(
        context,
        { ...plan, houses: [] },
        bend,
        covered,
        manner.warmth > 0.3 ? random.integer(1, 3) : random.integer(0, 1),
    );
    recipe.furnish?.(context, plan, manner);
};

/** Pots in the corners of a yard, wherever somebody still waters them and no lane comes in. */
const potsIn = (
    context: ChunkContext,
    { yard, level, lanes }: Omit<TownPlan, 'houses'>,
    { warmth }: TownManner,
): void => {
    const { random } = context;
    const ways = lanes.filter(({ rect }) => rect !== yard);
    for (const corner of rectCorners(expandRect(yard, -0.42)))
        if (random.chance(warmth * 0.7) && !ways.some(({ rect }) => rectsOverlap(rect, rectAround(corner, 0.95))))
            addClayPot(
                context,
                { position: corner, turns: 0, elevation: level },
                {
                    leaves: random.pick(['bougainvillea', 'leaf'] as const),
                    size: random.range(0.16, 0.24),
                },
            );
};

/** The lanes themselves: steps up, a turn, steps down, and doors on every level. */
const oldTownLanes: Archetype = {
    zone: 'oldTown',
    label: 'Lanes of the old town',
    weight: 4,
    connector: 4,
    holdsOddities: false,
    build: (context) =>
        buildTown(context, { yard: [0.75, 1.1], hill: [1.4, 3.2], over: 2, arches: 2, storeys: [3, 5] }),
};

/** A knot of stairs over the top of the hill: every lane goes up into the middle of it, and there is no other way across. */
const oldTownStairs: Archetype = {
    zone: 'oldTown',
    label: 'Stairs over the hill',
    weight: 3,
    connector: 3,
    holdsOddities: false,
    build: (context) => buildTown(context, { yard: [0.75, 0.95], hill: [3.6, 6], over: 1, arches: 3, storeys: [3, 6] }),
};

/** A yard with a well in it, at the bottom of as many windows as anywhere in the town. */
const oldTownWell: Archetype = {
    zone: 'oldTown',
    label: 'The yard with the well',
    weight: 1.6,
    connector: 1,
    holdsOddities: false,
    build: (context) =>
        buildTown(context, {
            yard: [2.1, 2.5],
            hill: [0.9, 2.2],
            over: 2,
            arches: 1,
            storeys: [4, 6],
            furnish: (room, plan, manner) => {
                addWell(room, { position: rectCenter(plan.yard), turns: 0, elevation: plan.level });
                potsIn(room, plan, manner);
            },
        }),
};

/** The square under the bell tower, which leans over every roof in the town. Its clock has stopped, and its bell is heard all the same. */
const oldTownBelfry: Archetype = {
    zone: 'oldTown',
    label: 'Under the bell tower',
    weight: 1,
    connector: 0.6,
    holdsOddities: false,
    build: (context) =>
        buildTown(context, {
            yard: [2, 2.6],
            hill: [1.4, 3],
            over: 1,
            arches: 2,
            storeys: [3, 5],
            hasTower: true,
            furnish: potsIn,
        }),
};

/** Houses over nearly all of it, so that a lane goes from one low archway to the next with a slot of sky between. */
const oldTownArchways: Archetype = {
    zone: 'oldTown',
    label: 'Under the houses',
    weight: 2,
    connector: 1,
    holdsOddities: false,
    build: (context) => buildTown(context, { yard: [0.75, 1], hill: [0.8, 2.4], over: 6, arches: 0, storeys: [3, 5] }),
};

/**
 * A court at the foot of the houses with nothing in it, on the level for once. It is what a blind lane comes to, and
 * whatever has been left in the middle of it was not left by the town.
 */
const oldTownCourt: Archetype = {
    zone: 'oldTown',
    label: 'The empty court',
    weight: 0.8,
    connector: 0.4,
    build: (context) =>
        buildTown(context, { yard: [2.5, 3.1], hill: [0, 0], over: 2, arches: 1, storeys: [4, 6], furnish: potsIn }),
};

export const oldTownArchetypes = {
    oldTownLanes,
    oldTownStairs,
    oldTownWell,
    oldTownArchways,
    oldTownBelfry,
    oldTownCourt,
} satisfies Record<string, Archetype>;
