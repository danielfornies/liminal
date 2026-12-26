import { closestOnSegment, cubicPath, distanceBetween, distanceToSegment } from '../shared/geometry';
import { clamp } from '../shared/math';
import type { SkySlide } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { chunkAt } from '../world/chunkKeys';
import { worldConfig } from './worldConfig';

/**
 * The slide out of the sky: one straight run from beside a way over the clouds, several rooms back along it, all the way
 * down to the foot of the sky. It crosses the open air of every room between, so it is laid out here once, in world
 * metres, and each room builds its own stretch of it.
 */
export const skySlideConfig = {
    /** How far the ways are followed back from the foot of the sky for somewhere to set off from, in rooms. */
    rooms: 7,
    /** How steeply it may fall, in metres for each metre along, and how steeply it best does. */
    grade: { least: 0.5, most: 1.35, best: 0.85 },
    /** Where no such slide is clear: how steeply one may fall at the most, its end tried at more places. */
    tight: { most: 1.75, ends: 17 },
    /** How many places across the room at the foot its end is tried at, each way. */
    ends: 9,
    width: 1.2,
    /** Half the square landing it sets off from, and half the one it runs out onto. */
    pad: 1.1,
    /** How far from the middle of the way that landing lies. */
    beside: 2.45,
    /** The least its middle keeps from the middle of any way, until it has fallen this far `under` the way, whose bridge leaves room for it there. */
    clearOfWays: 2.4,
    under: 6,
    /** The least it keeps from the round terrace where three ways meet. */
    clearOfTerraces: 5.5,
    /** The least it keeps over the ground, before it is over the room it comes down in. */
    clearOfGround: 1,
    /** At the foot: the least it keeps from the middle of the tower there, and its end from the borders of the room. */
    clearOfTower: 4.1,
    fromBorder: 2.2,
    /** How high over the floor it still stops whoever would walk under it, and the least it keeps from the ways in where it does. */
    low: 2.8,
    clearOfMouths: 2.2,
    /** The most the way from its end to the tower may lead back the way it came: the cosine of the angle between them. */
    together: 0.4,
} as const;

/** Where a way over the clouds crosses a border: the point in world metres, and the way it runs there, away from the foot. */
export type SkyWayPoint = { point: Vec2; heading: number };

/** The middle line of a way, or the middle of a terrace, how high it lies, and the least a slide keeps from it. */
type KeptClear = { line: readonly Vec2[]; level: number; clear: number };

/** What a slide is planned round, all in world metres. */
export type SkySlideSite = {
    /** The room at the foot of the sky, its zone, its floor's height, how deep a crater it lies in, and where its other ways cross its borders. */
    foot: ChunkCoordinates;
    zone: SkySlide['zone'];
    floor: number;
    crater: number;
    mouths: readonly Vec2[];
    /** The way back up over the clouds from the foot's border on, one crossing to a room, and the height of each room it runs through; none for a room nothing may set off from. */
    way: readonly SkyWayPoint[];
    levels: readonly (number | undefined)[];
    /** Every way and terrace in the sky round the foot. */
    ways: readonly KeptClear[];
    /** How far the ways are lifted at a point by their long slopes, besides. */
    swellAt: (point: Vec2) => number;
    /** Whether a room is open for the slide to cross: one over the clouds that stands on no ground. */
    isOpen: (chunk: ChunkCoordinates) => boolean;
    /** The height of the ground, at its highest, at a point. */
    groundAt: (point: Vec2) => number;
};

/** The middle line of the way over the clouds from one border to the next, as its room lays it. */
export const wayBetween = (from: SkyWayPoint, to: SkyWayPoint): Vec2[] => {
    const bend = distanceBetween(from.point, to.point) * 0.4;
    const along = ([x, z]: Vec2, heading: number, by: number): Vec2 => [
        x + Math.cos(heading) * by,
        z + Math.sin(heading) * by,
    ];
    return cubicPath(
        from.point,
        along(from.point, from.heading, bend),
        along(to.point, to.heading, -bend),
        to.point,
        8,
    );
};

/** What a slide must keep clear of in a room over the clouds: one way between two mouths, or a terrace and the ways to it. */
export const waysThrough = (mouths: readonly SkyWayPoint[], { x, z }: ChunkCoordinates, level: number): KeptClear[] => {
    const { clearOfWays: clear, clearOfTerraces } = skySlideConfig;
    const { chunkSize } = worldConfig;
    const [first, second, ...more] = mouths;
    if (first && second && !more.length)
        return [{ line: wayBetween({ ...first, heading: first.heading + Math.PI }, second), level, clear }];

    const middle: Vec2 = [(x + 0.5) * chunkSize, (z + 0.5) * chunkSize];
    return mouths.length
        ? [
              { line: [middle, middle], level, clear: clearOfTerraces },
              ...mouths.map(({ point }) => ({ line: [middle, point], level, clear: clear + 1 })),
          ]
        : [];
};

type Head = { from: Vec2; pad: Vec2; height: number };

/** Every place beside the way a slide could set off from: a landing's breadth off it, on either hand, well inside its room. */
const headsBeside = ({ way, levels }: SkySlideSite): Head[] => {
    const { chunkSize } = worldConfig;
    const { beside, pad } = skySlideConfig;
    const isInside = (point: Vec2, room: Vec2): boolean =>
        [0, 1].every((axis) => {
            const within = point[axis] - Math.floor(room[axis] / chunkSize) * chunkSize;
            return within > pad + 0.3 && within < chunkSize - pad - 0.3;
        });
    return way.slice(1).flatMap((to, index) => {
        const height = levels[index];
        if (height === undefined) return [];

        const line = wayBetween(way[index], to);
        return line.slice(1, -1).flatMap((from, step): Head[] => {
            const [before, after] = [line[step], line[step + 2]];
            const heading = Math.atan2(after[1] - before[1], after[0] - before[0]);
            return [1, -1].flatMap((hand): Head[] => {
                const across = heading + (hand * Math.PI) / 2;
                const off: Vec2 = [from[0] + Math.cos(across) * beside, from[1] + Math.sin(across) * beside];
                return isInside(off, from) ? [{ from, pad: off, height }] : [];
            });
        });
    });
};

/** Every place in the room at the foot a slide could end at: clear of its borders and of the tower in its middle. */
const endsAt = ({ foot }: SkySlideSite, count: number): Vec2[] => {
    const { chunkSize } = worldConfig;
    const { clearOfTower, fromBorder, pad } = skySlideConfig;
    const steps = Array.from(
        { length: count },
        (_, index) => fromBorder + ((chunkSize - 2 * fromBorder) * index) / (count - 1),
    );
    const middle: Vec2 = [chunkSize / 2, chunkSize / 2];
    return steps.flatMap((x) =>
        steps.flatMap((z): Vec2[] =>
            distanceBetween([x, z], middle) > clearOfTower + pad
                ? [[foot.x * chunkSize + x, foot.z * chunkSize + z]]
                : [],
        ),
    );
};

/** How near `point` comes to a line. */
const distanceToLine = (point: Vec2, line: readonly Vec2[]): number =>
    line
        .slice(1)
        .reduce(
            (least, to, index) => Math.min(least, distanceToSegment(point, line[index], to)),
            Number.POSITIVE_INFINITY,
        );

/** Points along the straight line from `top` to `end`, no more than `step` metres apart on the floor plane. */
const pointsDown = (top: Vec3, end: Vec3, step: number): Vec3[] => {
    const steps = Math.ceil(Math.hypot(end[0] - top[0], end[2] - top[2]) / step);
    return Array.from({ length: steps + 1 }, (_, index): Vec3 => {
        const share = index / steps;
        return [
            top[0] + (end[0] - top[0]) * share,
            top[1] + (end[1] - top[1]) * share,
            top[2] + (end[2] - top[2]) * share,
        ];
    });
};

/** Whether a slide from `top` to `end` leaves the tower at the foot, the ways in to it and the way from its own end free. */
const isClearAtFoot = ({ foot, floor, mouths }: SkySlideSite, top: Vec3, end: Vec3): boolean => {
    const { chunkSize } = worldConfig;
    const { clearOfTower, low, clearOfMouths, together } = skySlideConfig;
    const middle: Vec2 = [(foot.x + 0.5) * chunkSize, (foot.z + 0.5) * chunkSize];
    const back: Vec2 = [top[0] - end[0], top[2] - end[2]];
    const inward: Vec2 = [middle[0] - end[0], middle[1] - end[2]];
    const alike = (back[0] * inward[0] + back[1] * inward[1]) / (Math.hypot(...back) * Math.hypot(...inward));
    if (alike > together || distanceToSegment(middle, [top[0], top[2]], [end[0], end[2]]) < clearOfTower) return false;

    const lowest = pointsDown(top, end, 0.5).filter(([, y]) => y < floor + low);
    return lowest.every(([x, , z]) =>
        mouths.every((mouth) => distanceToSegment([x, z], mouth, middle) >= clearOfMouths),
    );
};

/** Whether a slide from `top` to `end` keeps clear, before it is over the foot, of every way, every other room and the ground. */
const isClearInTheAir = ({ foot, crater, ways, isOpen, groundAt }: SkySlideSite, top: Vec3, end: Vec3): boolean => {
    const { chunkSize } = worldConfig;
    const { clearOfGround, under, width } = skySlideConfig;
    const run = Math.hypot(end[0] - top[0], end[2] - top[2]);
    const across: Vec2 = [-(end[2] - top[2]) / run, (end[0] - top[0]) / run];
    const isOutside = (x: number, z: number): boolean => {
        const room = chunkAt(x, z, chunkSize);
        return room.x !== foot.x || room.z !== foot.z;
    };
    const aloft = pointsDown(top, end, 1).filter(([x, , z]) => isOutside(x, z));
    const isBlocked = ([x, y, z]: Vec3): boolean =>
        ways.some(({ line, level, clear }) => y > level - under && distanceToLine([x, z], line) < clear);
    if (aloft.some(isBlocked)) return false;

    return [0, width / 2 + 0.3, -width / 2 - 0.3].every((side) =>
        aloft.every(([x, y, z]) => {
            const point: Vec2 = [x + across[0] * side, z + across[1] * side];
            if (!isOutside(...point)) return true;
            // Into a crater it comes by a cleft in the ground round it (`slideCleft`).
            return isOpen(chunkAt(...point, chunkSize)) && y >= groundAt(point) - crater + clearOfGround;
        }),
    );
};

/**
 * The slide down to the foot of the sky at `site`: of all that are clear, the one whose fall is nearest the best.
 * Nothing where none is.
 */
export const planSkySlide = (site: SkySlideSite): SkySlide | undefined => {
    const { grade, ends, tight } = skySlideConfig;
    return clearSlide(site, ends, grade.most) ?? clearSlide(site, tight.ends, tight.most);
};

/** The best clear slide of those ending at one of `ends` places each way across the foot, and falling at most `most`. */
const clearSlide = (site: SkySlideSite, ends: number, most: number): SkySlide | undefined => {
    const { grade, pad } = skySlideConfig;
    const { floor } = site;
    const places = endsAt(site, ends);
    const runs = headsBeside(site).flatMap((head) =>
        places.flatMap((end) => {
            const run = distanceBetween(head.pad, end) - 2 * pad;
            const fall = (head.height - floor) / run;
            return run > 0 && fall >= grade.least && fall <= most
                ? [{ head, end, cost: Math.abs(fall - grade.best) }]
                : [];
        }),
    );
    runs.sort((a, b) => a.cost - b.cost);
    for (const { head, end } of runs) {
        const span = distanceBetween(head.pad, end);
        const at = (along: number, height: number): Vec3 => [
            head.pad[0] + ((end[0] - head.pad[0]) * along) / span,
            height,
            head.pad[1] + ((end[1] - head.pad[1]) * along) / span,
        ];
        const [edge, foot] = [at(pad, head.height), at(span - pad, floor)];
        const top: Vec3 = [edge[0], edge[1] + site.swellAt([edge[0], edge[2]]), edge[2]];
        if (isClearAtFoot(site, top, foot) && isClearInTheAir(site, top, foot))
            return { from: head.from, top, foot, zone: site.zone };
    }
    return undefined;
};

/** How far under a slide the ground is cut away where it would stand in its way, and how broad that cleft is at its foot and its head. */
const cleft = { under: 1.1, floor: 1.3, brim: 4 } as const;
/** How steeply the sides of a cleft lean out, in metres up for each metre across. */
const cleftLean = 4;

/**
 * The most the ground may stand at a point round the slides by it, in world metres: under each of them in a cleft
 * with leaning sides, so that a slide comes in under the ground through the edge of a crater.
 */
export const slideCleft = (slides: readonly SkySlide[], point: Vec2): number =>
    slides.reduce((least, { top, foot }) => {
        const [from, to]: Vec2[] = [
            [top[0], top[2]],
            [foot[0], foot[2]],
        ];
        const nearest = closestOnSegment(point, from, to);
        const off = distanceBetween(point, nearest);
        if (off > cleft.brim) return least;

        const share = distanceBetween(from, nearest) / distanceBetween(from, to);
        const lean = Math.max(0, off - cleft.floor) * cleftLean;
        return Math.min(least, top[1] + (foot[1] - top[1]) * share - cleft.under + lean);
    }, Number.POSITIVE_INFINITY);

/** Whether a slide, a landing of its or its cleft in the ground reaches into a room. */
export const slideCrosses = ({ top, foot }: SkySlide, { x, z }: ChunkCoordinates): boolean => {
    const { chunkSize } = worldConfig;
    const reach = skySlideConfig.pad * 2 + 0.3;
    const run = Math.hypot(foot[0] - top[0], foot[2] - top[2]);
    const steps = Math.ceil(run * 2);
    for (let step = 0; step <= steps; step++) {
        // On past both its ends, over the landings there.
        const share = -reach / run + (step / steps) * (1 + (2 * reach) / run);
        const point = [top[0] + (foot[0] - top[0]) * share, top[2] + (foot[2] - top[2]) * share];
        const [nearX, nearZ] = [x, z].map((at, axis) => clamp(point[axis], at * chunkSize, (at + 1) * chunkSize));
        if (Math.hypot(point[0] - nearX, point[1] - nearZ) < cleft.brim) return true;
    }
    return false;
};
