import { clamp, lerp } from '../shared/math';
import { hashUnit, valueNoise } from '../shared/random';

/**
 * The way down a cliff that is wound down, in the shape of the ground itself: legs of one path laid back and forth across the
 * face, each under the last, and level at every turn. It is the same all along the shore, so it is a net of ways rather than
 * one: a turn is shared by the ways on both sides of it, and whoever goes down may come up somewhere else.
 */
export type CliffWay = {
    /** How high the brink lies over the sea, and at the `least` where the land is lower, and how wide the beach at the foot is. */
    top: number;
    least: number;
    beach: number;
    /** How high over the sea the last leg comes to its end. */
    lowest: number;
    /** How many legs it has, how `wide` each is, and how far apart the turns are along the shore, each level so far either way. */
    legs: number;
    wide: number;
    turns: number;
    level: number;
    /** How far a turn strays from its place along the shore, and how far the whole face sways in and out. */
    strays: number;
    sways: number;
    /** How far the rock runs out from the brink to the first leg, from each leg to the one under it, and from the last to its foot. */
    rock: { first: number; between: number; last: number };
    /** The ledges of garden the cliff goes down in before the first leg, where it has any. */
    gardens?: Gardens;
};

/**
 * Broad level ledges, `count` of them, each `deep` and under a `wall` it lies `fall` metres below the top of; the wall itself takes
 * so many metres across. Flights of steps go down along each wall, `apart` from one to the next, `wide` and `long`, from a
 * `landing` level with the ledge over it.
 */
export type Gardens = {
    count: number;
    deep: number;
    wall: number;
    fall: number;
    flights: { apart: number; wide: number; long: number; landing: number };
};

/**
 * The ways down there are. `winding` is a broad path in a slope of rock. `carved` is a stair no wider than one body needs, cut
 * into a cliff half as high again that goes down nearly sheer, and in and out as a cliff does. `hanging` is the same cliff with a
 * great house built down it: three ledges of garden, one under another, and the stair from the last of them.
 */
export const cliffWays = {
    winding: {
        top: 25,
        least: 20,
        beach: 2.5,
        lowest: 5.6,
        legs: 4,
        wide: 2.6,
        turns: 18,
        level: 1.9,
        strays: 0,
        sways: 0,
        rock: { first: 2.2, between: 2.6, last: 3.6 },
    },
    carved: {
        top: 36,
        least: 29,
        beach: 2.4,
        lowest: 7,
        legs: 4,
        wide: 2.4,
        turns: 20,
        level: 1.7,
        strays: 2.4,
        sways: 1.6,
        rock: { first: 1.7, between: 1.7, last: 2.6 },
    },
    hanging: {
        top: 36,
        least: 36,
        beach: 2.4,
        lowest: 7,
        legs: 3,
        wide: 2.4,
        turns: 20,
        level: 1.7,
        strays: 2.4,
        sways: 1.6,
        rock: { first: 1.7, between: 1.7, last: 2.6 },
        gardens: {
            count: 3,
            deep: 9.5,
            wall: 1,
            fall: 4.2,
            flights: { apart: 26, wide: 1.5, long: 8, landing: 1.4 },
        },
    },
} as const satisfies Record<string, CliffWay>;

/** The ends of the land that have a way down. */
export type WoundEnd = keyof typeof cliffWays;

/** How far apart the walls of two ledges lie, across the face. */
export const gardenPitch = ({ deep, wall }: Gardens): number => deep + wall;

/** How far past the brink the ledges of garden run, to the edge that the rock goes down from. */
export const gardensAcross = ({ gardens }: CliffWay): number => (gardens ? gardens.count * gardenPitch(gardens) : 0);

/** How much of the whole way down lies in the ledges of garden, from 0 to 1. */
const gardensShare = ({ gardens, top, lowest }: CliffWay): number =>
    gardens ? (gardens.count * gardens.fall) / (top - lowest) : 0;

/** A flight of steps down one of the walls: where along the shore its top is, and which way along the shore it goes down. */
export type Flight = { start: number; toward: 1 | -1 };

/** The flights down a wall about a place `along` it: any that comes near lies among them. */
export const flightsBy = ({ flights: { apart } }: Gardens, wall: number, along: number): Flight[] => {
    // No flight stands under the one over it.
    const shift = 0.37 * wall;
    const nearest = Math.round(along / apart - shift - 0.5);
    return [nearest - 1, nearest, nearest + 1].map((flight) => ({
        start: (flight + shift + 0.5) * apart + (hashUnit(flight, wall, 'flight') - 0.5) * 5,
        toward: hashUnit(flight, wall, 'flight way') < 0.5 ? 1 : -1,
    }));
};

/** How far down a wall the foot of it lies at a place `along` it: wholly, but where a flight goes down there. */
export const footOfWall = (gardens: Gardens, wall: number, along: number): number => {
    const { long, landing } = gardens.flights;
    const past = flightsBy(gardens, wall, along)
        .map(({ start, toward }) => (along - start) * toward)
        .reduce((best, each) => (Math.abs(each - long / 2) < Math.abs(best - long / 2) ? each : best));
    if (past < -landing - 0.25) return 1;
    if (past < -landing) return (-landing - past) / 0.25;

    return clamp(past / long, 0, 1);
};

/** Whether a point of the ledges is the masonry of a flight or of a wall rather than their floor. */
export const isMasonry = (gardens: Gardens, along: number, across: number): boolean => {
    const { count, wall, flights } = gardens;
    const over = Math.min(count - 1, Math.floor(across / gardenPitch(gardens)));
    const past = across - over * gardenPitch(gardens);
    return past < wall || (past < wall + flights.wide + 0.7 && footOfWall(gardens, over, along) < 0.97);
};

/** How far under the brink the ground lies among the ledges of garden, in metres. */
export const gardenDown = (gardens: Gardens, along: number, across: number): number => {
    const { count, wall, fall, flights } = gardens;
    if (across <= 0) return 0;

    const over = Math.min(count - 1, Math.floor(across / gardenPitch(gardens)));
    const past = across - over * gardenPitch(gardens);
    const foot = over + footOfWall(gardens, over, along);
    if (past < wall) return lerp(over, foot, past / wall) * fall;

    return lerp(foot, over + 1, clamp((past - wall - flights.wide) / 0.3, 0, 1)) * fall;
};

/** How far from the brink a leg lies, at its edge towards the rock and at its edge towards the sea. */
export const legAcross = (way: CliffWay, leg: number): readonly [number, number] => {
    const { wide, rock } = way;
    const from = gardensAcross(way) + rock.first + leg * (wide + rock.between);
    return [from, from + wide];
};

/** How far the whole face runs out, from its brink to its foot. */
export const faceOf = (way: CliffWay): number => legAcross(way, way.legs - 1)[1] + way.rock.last;

/** How far out the face stands from its line at a place `along` the shore. */
export const swayAt = ({ sways }: CliffWay, along: number): number =>
    sways && sways * (0.75 * valueNoise(along / 15, 0.5, 4190) + 0.4 * valueNoise(along / 6.5, 0.5, 4191));

/** Where along the shore a turn lies, by its number. */
export const turnAlong = ({ turns, strays }: CliffWay, turn: number): number =>
    turn * turns + (hashUnit(turn, 'cliff turn') * 2 - 1) * strays;

/** The number of the last turn before a place `along` the shore, and how far it is past it towards the next, of how far there is. */
export const betweenTurns = (way: CliffWay, along: number): { turn: number; past: number; long: number } => {
    let turn = Math.floor(along / way.turns);
    if (along < turnAlong(way, turn)) turn--;
    else if (along >= turnAlong(way, turn + 1)) turn++;
    const from = turnAlong(way, turn);
    return { turn, past: along - from, long: turnAlong(way, turn + 1) - from };
};

/** How much of the way down a leg has come `along` the shore, from 0 at the brink to 1 where the last ends. */
export const downBy = (way: CliffWay, leg: number, along: number): number => {
    const { legs, level } = way;
    const { turn, past, long } = betweenTurns(way, along);
    const share = clamp((past - level) / (long - 2 * level), 0, 1);
    // The even legs come down from every second turn, and the odd ones towards it.
    const over = turn % 2 ? 1 - share : share;
    return lerp(gardensShare(way), 1, (leg + (leg % 2 ? 1 - over : over)) / legs);
};

/** Where the ground of the face lies: how far down the way it is, and past the last leg how far on it is to the foot. */
export const windingDown = (way: CliffWay, along: number, across: number): { down: number; toFoot: number } => {
    const { legs, wide, rock, gardens } = way;
    if (across <= 0) return { down: 0, toFoot: 0 };

    const brink = gardensAcross(way);
    if (gardens && across <= brink)
        return { down: gardenDown(gardens, along, across) / (way.top - way.lowest), toFoot: 0 };

    const past = across - brink - rock.first;
    if (past < 0)
        return { down: lerp(gardensShare(way), downBy(way, 0, along), (across - brink) / rock.first), toFoot: 0 };

    const leg = Math.min(legs - 1, Math.floor(past / (wide + rock.between)));
    const over = across - legAcross(way, leg)[1];
    const down = downBy(way, leg, along);
    if (over <= 0) return { down, toFoot: 0 };
    if (leg === legs - 1) return { down, toFoot: Math.min(1, over / rock.last) };

    return { down: lerp(down, downBy(way, leg + 1, along), over / rock.between), toFoot: 0 };
};

/** Whether anyone walks at a point of the face: on a leg, or at a turn between two. */
export const isOnWay = (way: CliffWay, along: number, across: number): boolean => {
    const { legs, wide, rock } = way;
    const brink = gardensAcross(way);
    const past = across - brink - rock.first;
    if (past < 0) return across > brink && downBy(way, 0, along) - gardensShare(way) < 0.02;

    const leg = Math.floor(past / (wide + rock.between));
    if (leg >= legs) return false;
    if (across <= legAcross(way, leg)[1]) return true;

    return leg + 1 < legs && downBy(way, leg + 1, along) - downBy(way, leg, along) < 0.02;
};
