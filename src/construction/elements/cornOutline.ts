import type { Vec2 } from '../../types/geometry';

/** A line round a stand of corn, or along one of its faces, with the way out of the stand at each of its points. */
export type CornLine = { points: readonly Vec2[]; outward: readonly Vec2[]; length: number };

type Step = { from: Vec2; to: Vec2; cell: string };

/** The sides of the filled cells that face an empty cell, each walked with the stand on the same hand. */
const facesOf = (count: number, stands: (i: number, j: number) => boolean): Step[] => {
    const isWay = (i: number, j: number) => i >= 0 && j >= 0 && i < count && j < count && !stands(i, j);
    const steps: Step[] = [];
    for (let j = 0; j < count; j++)
        for (let i = 0; i < count; i++) {
            if (!stands(i, j)) continue;

            const cell = `${i}:${j}`;
            if (isWay(i, j - 1)) steps.push({ from: [i, j], to: [i + 1, j], cell });
            if (isWay(i + 1, j)) steps.push({ from: [i + 1, j], to: [i + 1, j + 1], cell });
            if (isWay(i, j + 1)) steps.push({ from: [i + 1, j + 1], to: [i, j + 1], cell });
            if (isWay(i - 1, j)) steps.push({ from: [i, j + 1], to: [i, j], cell });
        }
    return steps;
};

/** Joins steps end to start into chains. Where two stands touch at a corner, each chain keeps to its own cell. */
const chainsOf = (steps: readonly Step[]): Step[][] => {
    const leaving = new Map<string, Step[]>();
    for (const step of steps) leaving.set(`${step.from}`, [...(leaving.get(`${step.from}`) ?? []), step]);
    const arrived = new Set(steps.map(({ to }) => `${to}`));
    const left = new Set(steps);
    // The open chains first, which start at the edge of the chunk, then the rings.
    const starts = [...steps.filter(({ from }) => !arrived.has(`${from}`)), ...steps];
    return starts.flatMap((start) => {
        if (!left.has(start)) return [];

        const chain: Step[] = [];
        for (let step: Step | undefined = start; step; ) {
            left.delete(step);
            chain.push(step);
            const { to, cell }: Step = step;
            const next: Step[] = (leaving.get(`${to}`) ?? []).filter((each) => left.has(each));
            step = next.find((each) => each.cell === cell) ?? next[0];
        }
        return [chain];
    });
};

/** Cuts the corners off a line, once. */
export const eased = (points: readonly Vec2[], isRing = false): Vec2[] => {
    const last = points.length - 1;
    const cut = points.flatMap((point, index): Vec2[] => {
        if (index === last && !isRing) return [];

        const next = points[(index + 1) % points.length];
        return [0.25, 0.75].map((t) => [point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t]);
    });
    return isRing ? cut : [points[0], ...cut, points[last]];
};

/** How far a line strays from true, at most, in metres along each axis. */
const stray = 0.13;

/** A slow wander over the ground at world point `x`, `z`, the same from whichever chunk it is asked. */
const strayAt = (x: number, z: number): Vec2 => [
    stray * (0.6 * Math.sin(x * 1.31 + z * 2.17) + 0.4 * Math.sin(z * 4.3 - x * 2.9)),
    stray * (0.6 * Math.sin(z * 1.47 - x * 1.93) + 0.4 * Math.sin(x * 4.7 + z * 2.3)),
];

/**
 * How tall the corn grows at world point `x`, `z`, against its usual height: it rises and falls over a few strides, so
 * no stand has a level top.
 */
export const cornGrowthAt = (x: number, z: number): number =>
    1.02 + 0.12 * Math.sin(x * 0.37 + z * 0.23) + 0.08 * Math.sin(z * 0.71 - x * 0.53);

/** The line through `points`, walked with its stand on the right hand as seen from above. */
export const cornLine = (points: readonly Vec2[], isRing = false): CornLine => {
    const closed = isRing ? [...points, points[0]] : points;
    const last = closed.length - 1;
    let length = 0;
    const outward = closed.map(([x, z], index): Vec2 => {
        if (index) length += Math.hypot(x - closed[index - 1][0], z - closed[index - 1][1]);
        const before = index ? closed[index - 1] : isRing ? closed[last - 1] : closed[0];
        const after = index < last ? closed[index + 1] : isRing ? closed[1] : closed[last];
        const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
        const run = Math.hypot(dx, dz) || 1;
        return [dz / run, -dx / run];
    });
    return { points: closed, outward, length };
};

/**
 * The lines along which a stand of corn meets its ways. The corn fills the cells, `cell` metres across, of a grid where
 * `stands` says so, but grows to no grid: the lines run through the middles of the cells' sides, so steps become slants
 * and corners round, and they wander a little.
 */
export const cornLines = (
    { count, cell, origin }: { count: number; cell: number; origin: Vec2 },
    stands: (i: number, j: number) => boolean,
): CornLine[] =>
    chainsOf(facesOf(count, stands)).map((chain) => {
        const [first, last] = [chain[0].from, chain[chain.length - 1].to];
        const isRing = first[0] === last[0] && first[1] === last[1];
        const middles = chain.map(({ from, to }): Vec2 => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
        const points = eased(isRing ? middles : [first, ...middles, last], isRing).map(([i, j]): Vec2 => {
            const [x, z] = [i * cell, j * cell];
            const [sx, sz] = strayAt(origin[0] + x, origin[1] + z);
            return [x + sx, z + sz];
        });
        return cornLine(points, isRing);
    });
