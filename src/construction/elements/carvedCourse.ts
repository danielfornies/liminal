import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import { edgeOpeningTop } from '../walls';
import { cornerSide, type RaisedOpening } from './levels';

/**
 * The course a stair cut into a room's walls takes: down from the landing before a raised opening, along that
 * wall and round the corners onto the next ones. It passes over the doorways in its way, which become deep
 * portals through its mass, and lands before every other raised opening it meets. Only the plan is laid here;
 * `carvedStairs.ts` builds it. Heights are from the floor plane, and `along` runs along a wall.
 */

/** How a stair climbs: the steepest rise of one step, and how deep its tread is. */
export type Pitch = { rise: number; tread: number };
export const easyPitch: Pitch = { rise: 0.18, tread: 0.3 };
/** As steep as old stairs cut in stone, for walls too short for an easy climb. */
export const steepPitch: Pitch = { rise: 0.2, tread: 0.26 };

/** The floor kept clear before the lowest step. */
export const apron = 1.5;
/** The least mass left over a doorway, the room left above its head and either side of it. */
const lintel = 0.45;
const portalHead = 0.1;
const portalJamb = 0.35;
/** The most walls one course runs along. */
const mostWalls = 4;

/** A doorway the stair passes over: a passage `head` metres high through its mass, `along` its wall. */
export type Portal = { side: Side; along: Vec2; head: number };

/** One piece of a course, listed from the top down. `toward` is the way down along the wall. */
export type CoursePiece =
    /** A flight from its head at `along[0]` down to its foot at `along[1]`, between `heights`, its foot's first. */
    | { kind: 'flight'; side: Side; toward: 1 | -1; along: Vec2; heights: Vec2; steps: number }
    /** A level stretch, from the upper end to the lower. */
    | { kind: 'level'; side: Side; toward: 1 | -1; along: Vec2; height: number }
    /** The square where the course turns from `side`, at its start or its end, onto the wall `next`. */
    | { kind: 'corner'; side: Side; atStart: boolean; next: Side; height: number };

export type Course = {
    pieces: CoursePiece[];
    portals: Portal[];
    /** Every raised opening it lands before, the one it was asked for first. */
    serves: RaisedOpening[];
    /** Where its lowest step stands, on which wall, and the way on from there. */
    foot: { side: Side; along: number; toward: 1 | -1 };
    /** How deep its treads are. */
    tread: number;
    /** How far it runs in all, in metres. */
    length: number;
};

export type CourseOptions = {
    pitch: Pitch;
    /** Along the opening's wall: where the stair leaves the landing at either end. */
    heads: Vec2;
    /** How far from the walls the stair and its cheek reach. */
    depth: number;
    /** Whether it may pass over doorways. */
    portals: boolean;
    openings: readonly RaisedOpening[];
};

/** A wall as the course walks it, `from` its upper end `to` its lower. */
type Stretch = { side: Side; toward: 1 | -1; from: number; to: number; start: number };

/** Something in a wall the course meets between two distances: it may stand no lower than `least` there. */
type Meeting = { from: number; to: number; least: number; raised?: RaisedOpening; portal?: Portal };

/** The walls a course may run along, setting off from `head` `toward` a corner. */
const stretchesFrom = (size: number, side: Side, head: number, toward: 1 | -1, depth: number): Stretch[] => {
    const edge = worldConfig.wallHalfThickness;
    const low = edge + depth;
    const high = size - edge - depth;
    const stretches: Stretch[] = [];
    let [at, from, way, start] = [side, head, toward, 0];
    for (let index = 0; index < mostWalls; index++) {
        // Back beside the opening's own wall, it stops short of the landing it left.
        const short = index === mostWalls - 1 ? apron : 0;
        const to = way === 1 ? high - short : low + short;
        // An opening close to the corner has its landing run into it.
        if (index === 0 && (to - from) * way < 0) from = to;
        if ((to - from) * way < 0) return stretches;
        stretches.push({ side: at, toward: way, from, to, start });
        start += Math.abs(to - from) + depth;
        const next = cornerSide(at, way === -1);
        way = cornerSide(next, true) === at ? 1 : -1;
        from = way === 1 ? low : high;
        at = next;
    }
    return stretches;
};

/** What the course meets in the walls it walks, in order. */
const meetingsAlong = (
    context: ChunkContext,
    opening: RaisedOpening,
    stretches: readonly Stretch[],
    { depth, openings }: CourseOptions,
): Meeting[] =>
    stretches
        .flatMap(({ side, toward, from, to, start }, index): Meeting[] => {
            const { shape } = context.info.edges[side];
            const span = openSpanOf(shape);
            if (!span || side === opening.side) return [];

            const raised = openings.find((each) => each.side === side);
            const margin = raised ? 0.3 : portalJamb;
            const along: Vec2 = [span[0] - margin, span[1] + margin];
            const [near, far] = toward === 1 ? along : [along[1], along[0]];
            const distance = (at: number) => start + (at - from) * toward;
            // What reaches into a corner takes all of it, since the stair turns there on the level.
            const end = start + Math.abs(to - from);
            const begins = distance(near) < start + 0.01 && index > 0 ? start - depth : distance(near);
            const ends = distance(far) > end - 0.01 ? end + depth : distance(far);
            if (raised) return [{ from: begins, to: ends, least: raised.level, raised }];

            const head = edgeOpeningTop(context, side) + portalHead;
            // A doorway in the corner would open onto the stair's own flank on the next wall.
            const clear = Math.min(along[1], Math.max(from, to)) - Math.max(along[0], Math.min(from, to));
            const passable = shape.kind !== 'open' && context.info.edges[side].level > -0.05 && clear > 1.1;
            const least = passable ? head + lintel : Number.POSITIVE_INFINITY;
            return [{ from: begins, to: ends, least, portal: { side, along, head } }];
        })
        .sort((a, b) => a.from - b.from);

/** Lays pieces down the stretches, joining what runs on alike. */
const pieceLayer = (tread: number) => {
    const pieces: CoursePiece[] = [];
    const push = (stretch: Stretch, [from, to]: Vec2, height: number) => {
        if (to - from < 1e-6) return;
        const at = (distance: number) => stretch.from + (distance - stretch.start) * stretch.toward;
        const last = pieces[pieces.length - 1];
        if (last?.kind === 'level' && last.side === stretch.side && Math.abs(last.height - height) < 1e-6)
            last.along = [last.along[0], at(to)];
        else
            pieces.push({
                kind: 'level',
                side: stretch.side,
                toward: stretch.toward,
                along: [at(from), at(to)],
                height,
            });
    };
    const step = (stretch: Stretch, from: number, [high, low]: Vec2) => {
        const at = (distance: number) => stretch.from + (distance - stretch.start) * stretch.toward;
        const last = pieces[pieces.length - 1];
        const rise = high - low;
        if (
            last?.kind === 'flight' &&
            last.side === stretch.side &&
            Math.abs((last.heights[1] - last.heights[0]) / last.steps - rise) < 1e-6
        ) {
            last.along = [last.along[0], at(from + tread)];
            last.heights = [low, last.heights[1]];
            last.steps++;
        } else
            pieces.push({
                kind: 'flight',
                side: stretch.side,
                toward: stretch.toward,
                along: [at(from), at(from + tread)],
                heights: [low, high],
                steps: 1,
            });
    };
    const turn = (stretch: Stretch, next: Stretch, height: number) =>
        pieces.push({ kind: 'corner', side: stretch.side, atStart: stretch.toward === -1, next: next.side, height });
    return { pieces, push, step, turn };
};

/** Walks down from the landing, passing `passed` and reaching the floor before `barred`, if there is a way. */
const descend = (
    opening: RaisedOpening,
    stretches: readonly Stretch[],
    passed: readonly Meeting[],
    barred: number,
    { rise: maximumRise, tread }: Pitch,
): Pick<Course, 'pieces' | 'foot' | 'length'> | undefined => {
    const lay = pieceLayer(tread);
    let height = opening.level;
    const anchors = passed.flatMap(({ raised }) => (raised ? [raised.level] : []));
    // Each landing on the way lies below the one before it.
    if (anchors.some((level, index) => level > (anchors[index - 1] ?? opening.level) + 1e-6)) return undefined;

    const riseTo = (target: number) => {
        const drop = height - target;
        return drop > 1e-6 ? drop / Math.ceil(drop / maximumRise - 1e-6) : maximumRise;
    };
    let rise = 0;
    let target = Number.POSITIVE_INFINITY;
    for (const [index, stretch] of stretches.entries()) {
        const end = stretch.start + Math.abs(stretch.to - stretch.from);
        let at = stretch.start;
        while (at < end - 1e-6) {
            // Down to the next landing on the way, or to the floor.
            const ahead = passed.findIndex((each) => each.raised && each.to > at + 1e-6);
            const level = ahead >= 0 ? passed[ahead].least : 0;
            if (level !== target) {
                target = level;
                rise = riseTo(target);
            }
            if (height < 1e-6)
                return at <= barred
                    ? {
                          pieces: lay.pieces,
                          foot: {
                              side: stretch.side,
                              along: stretch.from + (at - stretch.start) * stretch.toward,
                              toward: stretch.toward,
                          },
                          length: at,
                      }
                    : undefined;

            const holding = passed.filter((each) => each.to > at + 1e-6 && height - rise < each.least - 1e-6);
            if (holding.length) {
                const on = Math.min(end, Math.max(...holding.map((each) => each.to)));
                lay.push(stretch, [at, on], height);
                at = on;
            } else if (end - at < tread - 1e-6) {
                lay.push(stretch, [at, end], height);
                at = end;
            } else {
                lay.step(stretch, at, [height, height - rise]);
                height = Math.abs(height - rise - target) < 1e-6 ? target : height - rise;
                at += tread;
            }
        }
        // A landing on the way must have been come down to before its opening.
        if (height < 1e-6 && end <= barred)
            return {
                pieces: lay.pieces,
                foot: { side: stretch.side, along: stretch.to, toward: stretch.toward },
                length: end,
            };
        const next = stretches[index + 1];
        if (!next) return undefined;
        lay.turn(stretch, next, height);
    }
    return undefined;
};

/** Whether the course stands at each opening's own floor all along it. */
const landsBefore = (pieces: readonly CoursePiece[], meeting: Meeting, stretches: readonly Stretch[]): boolean => {
    const stretch = stretches.find(({ side }) => side === meeting.raised?.side);
    if (!stretch) return false;
    const at = (distance: number) => stretch.from + (distance - stretch.start) * stretch.toward;
    const ends = [at(meeting.from), at(meeting.to)];
    const [low, high] = [Math.min(...ends), Math.max(...ends)];
    return !pieces.some((piece) => {
        if (piece.side !== stretch.side || piece.kind === 'corner') return false;
        const overlap = Math.min(high, Math.max(...piece.along)) - Math.max(low, Math.min(...piece.along));
        const level = piece.kind === 'level' && Math.abs(piece.height - meeting.least) < 1e-6;
        return overlap > 0.01 && !level;
    });
};

/** Every course down from `opening` there is, setting off either way, the best first. */
export const coursesFrom = (context: ChunkContext, opening: RaisedOpening, options: CourseOptions): Course[] => {
    const courses = ([1, -1] as const).flatMap((toward): Course[] => {
        const head = options.heads[toward === 1 ? 1 : 0];
        const stretches = stretchesFrom(context.size, opening.side, head, toward, options.depth);
        const meetings = meetingsAlong(context, opening, stretches, options);
        const found: Course[] = [];
        for (let count = 0; count <= meetings.length; count++) {
            const passed = meetings.slice(0, count);
            if (passed.some((each) => each.least > opening.level + 1e-6 || (each.portal && !options.portals))) break;

            const barred = meetings[count]?.from ?? Number.POSITIVE_INFINITY;
            const down = descend(opening, stretches, passed, barred, options.pitch);
            if (!down || !passed.every((each) => !each.raised || landsBefore(down.pieces, each, stretches))) continue;

            found.push({
                ...down,
                tread: options.pitch.tread,
                portals: passed.flatMap(({ portal }) => portal ?? []),
                serves: [opening, ...passed.flatMap(({ raised }) => raised ?? [])],
            });
        }
        return found;
    });
    // A longer way is worth it where it reaches another opening too.
    const cost = ({ length, serves }: Course) => length - serves.length * 9;
    return courses.sort((a, b) => cost(a) - cost(b));
};
