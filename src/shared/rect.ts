import type { Axis, Rect, Vec2 } from '../types/geometry';

/** A rect from any two opposite corners. */
export const rectOf = (ax: number, az: number, bx: number, bz: number): Rect => ({
    x0: Math.min(ax, bx),
    z0: Math.min(az, bz),
    x1: Math.max(ax, bx),
    z1: Math.max(az, bz),
});

/** The rect with two points at its opposite corners. */
export const rectBetween = (a: Readonly<Vec2>, b: Readonly<Vec2>): Rect => rectOf(a[0], a[1], b[0], b[1]);

export const rectAround = ([x, z]: Vec2, halfWidth: number, halfDepth = halfWidth): Rect =>
    rectOf(x - halfWidth, z - halfDepth, x + halfWidth, z + halfDepth);

export const expandRect = (rect: Rect, margin: number): Rect => ({
    x0: rect.x0 - margin,
    z0: rect.z0 - margin,
    x1: rect.x1 + margin,
    z1: rect.z1 + margin,
});

export const offsetRect = (rect: Rect, [dx, dz]: Vec2): Rect => ({
    x0: rect.x0 + dx,
    z0: rect.z0 + dz,
    x1: rect.x1 + dx,
    z1: rect.z1 + dz,
});

/** Open-interval overlap: rects that only touch along an edge do not overlap. */
export const rectsOverlap = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

export const rectContains = (rect: Rect, [x, z]: Vec2) => x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1;

/** Whether a point lies inside a rect grown by `margin`, and not on its edge. */
export const rectEncloses = (rect: Rect, [x, z]: Vec2, margin = 0): boolean =>
    x > rect.x0 - margin && x < rect.x1 + margin && z > rect.z0 - margin && z < rect.z1 + margin;

/** How far a point lies outside a rect, or, less than 0, how deep inside it. */
export const depthOutside = (rect: Rect, [x, z]: Vec2): number => {
    const [dx, dz] = [Math.max(rect.x0 - x, x - rect.x1), Math.max(rect.z0 - z, z - rect.z1)];
    return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
};

/** How far a point lies from a rect: 0 inside it. */
export const distanceToRect = ([x, z]: Vec2, rect: Rect): number =>
    Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1));

export const rectCenter = (rect: Rect): Vec2 => [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];

export const rectSize = (rect: Rect): Vec2 => [rect.x1 - rect.x0, rect.z1 - rect.z0];

/** The extent of a rect along an axis. */
export const rectSpan = (rect: Rect, axis: Axis): Vec2 => (axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1]);

export const rectArea = (rect: Rect): number => (rect.x1 - rect.x0) * (rect.z1 - rect.z0);

/** The smallest rect holding both. */
export const unionRect = (a: Rect, b: Rect): Rect => ({
    x0: Math.min(a.x0, b.x0),
    z0: Math.min(a.z0, b.z0),
    x1: Math.max(a.x1, b.x1),
    z1: Math.max(a.z1, b.z1),
});

const sortedCuts = (low: number, high: number, cuts: number[]) =>
    [...new Set([low, high, ...cuts.filter((cut) => cut > low && cut < high)])].sort((a, b) => a - b);

/** Covers `area` minus `holes` with as few row-merged rects as a grid split allows. */
export const subtractRects = (area: Rect, holes: readonly Rect[]): Rect[] => {
    if (!holes.length) return [area];

    const xs = sortedCuts(
        area.x0,
        area.x1,
        holes.flatMap((hole) => [hole.x0, hole.x1]),
    );
    const zs = sortedCuts(
        area.z0,
        area.z1,
        holes.flatMap((hole) => [hole.z0, hole.z1]),
    );
    const covered: Rect[] = [];
    for (let j = 0; j < zs.length - 1; j++) {
        const z0 = zs[j];
        const z1 = zs[j + 1];
        let run: Rect | null = null;
        for (let i = 0; i < xs.length - 1; i++) {
            const x0 = xs[i];
            const x1 = xs[i + 1];
            const inHole = holes.some((hole) => rectContains(hole, [(x0 + x1) / 2, (z0 + z1) / 2]));
            if (inHole) {
                if (run) covered.push(run);
                run = null;
            } else if (run) {
                run.x1 = x1;
            } else {
                run = { x0, z0, x1, z1 };
            }
        }
        if (run) covered.push(run);
    }
    return covered;
};

/** Runs of solid cells of a square grid, `count` each way and `step` across, row by row, merged with the same run in the rows after it into one rect. */
export const mergeRuns = (solidAt: (i: number, j: number) => boolean, count: number, step: number): Rect[] => {
    const runs = new Map<string, Rect>();
    const rects: Rect[] = [];
    for (let j = 0; j < count; j++) {
        const open = new Map<string, Rect>();
        for (let i = 0; i < count; ) {
            if (!solidAt(i, j)) {
                i++;
                continue;
            }
            const first = i;
            while (solidAt(i, j)) i++;
            const key = `${first}:${i}`;
            const rect = runs.get(key);
            if (rect) rect.z1 = (j + 1) * step;
            const grown = rect ?? { x0: first * step, z0: j * step, x1: i * step, z1: (j + 1) * step };
            if (!rect) rects.push(grown);
            open.set(key, grown);
        }
        runs.clear();
        for (const [key, rect] of open) runs.set(key, rect);
    }
    return rects;
};

/** The corners of a rect, in order round it. */
export const rectCorners = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];
