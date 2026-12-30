import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';

/**
 * How the dream gets at an ordinary thing: the same ways it gets at its statues (see `degenerate.ts`), worked
 * on whatever a prop was drawn with rather than on a sculpted solid, so a chair, a locker or a stall comes
 * apart as a figure does. Partway along itself it `melted` slumps into a puddle of itself, is `twisted`
 * like a wrung cloth, `sliced` into slabs that slide off one another, `pixelated` into blocks drifting
 * away, swells with tumours and spines (`growth`), is `stretched` up too tall, bored through (`hollow`),
 * or stands `doubled`, two of it in one place.
 */
export type PropDecayKind =
    'melted' | 'twisted' | 'sliced' | 'pixelated' | 'growth' | 'stretched' | 'hollow' | 'doubled';

export const propDecayKinds: readonly PropDecayKind[] = [
    'melted',
    'twisted',
    'sliced',
    'pixelated',
    'growth',
    'stretched',
    'hollow',
    'doubled',
];

/**
 * How a thing may stand where its mood has hold of the room (`design/moodBends.ts`), whole but not where it was put: `adrift`
 * a little off the floor, `sunken` part of the way into it, or `leaning`, gone down at one corner.
 */
export const postures = ['adrift', 'sunken', 'leaning'] as const;
export type Posture = (typeof postures)[number];

export const isPosture = (kind: PropDecay['kind']): kind is Posture => postures.some((posture) => posture === kind);

/**
 * A decay running along the prop's `axis` (0 x, 1 up, 2 z; the other way when `flip`): untouched up to
 * `from` of the way along it, wholly changed from `to`. `ceiling` is the highest, in the prop's own frame,
 * that it may reach when it grows, and `inward` the way to the middle of the room, which whatever leans leans, not through
 * the wall behind it. `seed` sets everything else. `settled` is where a decay that spreads will end up running: its
 * growths stand where they will stand then, each as big as the decay has made it so far.
 */
export type PropDecay = {
    kind: PropDecayKind | Posture;
    seed: number;
    from: number;
    to: number;
    axis: 0 | 1 | 2;
    flip?: boolean;
    ceiling?: number;
    inward?: Vec2;
    settled?: Pick<PropDecay, 'from' | 'to'>;
};

/** A decay drawn from `random`, mostly upwards as gravity would have it. */
export const randomPropDecay = (random: SeededRandom, ceiling?: number): PropDecay => {
    const kind = random.weighted<PropDecayKind>({
        melted: 1.3,
        twisted: 1,
        sliced: 1,
        pixelated: 1.1,
        growth: 0.9,
        stretched: 0.7,
        hollow: 0.8,
        doubled: 0.7,
    });
    const from = random.range(0.12, 0.5);
    return {
        kind,
        seed: random.integer(0, 1_000_000),
        from,
        to: Math.min(1.05, from + random.range(0.35, 0.65)),
        axis: random.chance(0.75) ? 1 : random.pick([0, 2] as const),
        flip: random.chance(0.15),
        ceiling,
    };
};

/** Triangles of one material, three vertices each, in the prop's own frame. */
export type Soup = { positions: number[]; normals: number[]; uvs: number[] };

type Vertex = { p: Vec3; n: Vec3; uv: Vec2 };

type Bounds = { min: Vec3; max: Vec3; size: number };

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const boundsOf = (soups: readonly Soup[]): Bounds => {
    const min: Vec3 = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const max: Vec3 = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const { positions } of soups)
        for (let i = 0; i < positions.length; i += 3)
            for (let axis = 0; axis < 3; axis++) {
                min[axis] = Math.min(min[axis], positions[i + axis]);
                max[axis] = Math.max(max[axis], positions[i + axis]);
            }
    return { min, max, size: Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1e-3) };
};

/** The size of the prop drawn as `soups`, along each axis. */
export const extentOf = (soups: readonly Soup[]): Vec3 => {
    const { min, max } = boundsOf(soups);
    return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
};

const vertexOf = (soup: Soup, index: number): Vertex => ({
    p: [soup.positions[index * 3], soup.positions[index * 3 + 1], soup.positions[index * 3 + 2]],
    n: [soup.normals[index * 3], soup.normals[index * 3 + 1], soup.normals[index * 3 + 2]],
    uv: [soup.uvs[index * 2], soup.uvs[index * 2 + 1]],
});

const push = (soup: Soup, { p, n, uv }: Vertex): void => {
    soup.positions.push(p[0], p[1], p[2]);
    const length = Math.hypot(n[0], n[1], n[2]) || 1;
    soup.normals.push(n[0] / length, n[1] / length, n[2] / length);
    soup.uvs.push(uv[0], uv[1]);
};

const lerpVertex = (a: Vertex, b: Vertex, t: number): Vertex => ({
    p: [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t, a.p[2] + (b.p[2] - a.p[2]) * t],
    n: [a.n[0] + (b.n[0] - a.n[0]) * t, a.n[1] + (b.n[1] - a.n[1]) * t, a.n[2] + (b.n[2] - a.n[2]) * t],
    uv: [a.uv[0] + (b.uv[0] - a.uv[0]) * t, a.uv[1] + (b.uv[1] - a.uv[1]) * t],
});

/** The triangles of a soup, as vertex triples. */
const trianglesOf = (soup: Soup): Vertex[][] => {
    const triangles: Vertex[][] = [];
    for (let i = 0; i < soup.positions.length / 3; i += 3)
        triangles.push([vertexOf(soup, i), vertexOf(soup, i + 1), vertexOf(soup, i + 2)]);
    return triangles;
};

const soupOf = (triangles: readonly (readonly Vertex[])[]): Soup => {
    const soup: Soup = { positions: [], normals: [], uvs: [] };
    for (const triangle of triangles) for (const vertex of triangle) push(soup, vertex);
    return soup;
};

/** Splits a convex polygon by the plane `axis = at` into the parts below and above it. */
const clip = (polygon: readonly Vertex[], axis: number, at: number): [Vertex[], Vertex[]] => {
    const below: Vertex[] = [];
    const above: Vertex[] = [];
    for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        const [da, db] = [a.p[axis] - at, b.p[axis] - at];
        (da <= 0 ? below : above).push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
            const crossing = lerpVertex(a, b, da / (da - db));
            below.push(crossing);
            above.push(crossing);
        }
    }
    return [below, above];
};

/** Cuts every triangle across the planes `axis = at` for each of `planes`, so each piece lies between two. */
const splitAlong = (triangles: readonly Vertex[][], axis: number, planes: readonly number[]): Vertex[][] => {
    let polygons: Vertex[][] = triangles.map((triangle) => [...triangle]);
    for (const at of planes) {
        const next: Vertex[][] = [];
        for (const polygon of polygons) {
            const values = polygon.map((vertex) => vertex.p[axis]);
            if (Math.min(...values) >= at || Math.max(...values) <= at) {
                next.push(polygon);
                continue;
            }
            for (const part of clip(polygon, axis, at)) if (part.length >= 3) next.push(part);
        }
        polygons = next;
    }
    const result: Vertex[][] = [];
    for (const polygon of polygons)
        for (let i = 1; i + 1 < polygon.length; i++) result.push([polygon[0], polygon[i], polygon[i + 1]]);
    return result;
};

/** Evenly spaced planes across the part of `[from, to]` (fractions of the bounds along `axis`) that matters. */
const planesAlong = (bounds: Bounds, decay: PropDecay, count: number, from = decay.from, to = 1): number[] => {
    const { min, max } = bounds;
    const axis = decay.axis;
    const planes: number[] = [];
    for (let i = 0; i <= count; i++) {
        const u = from + ((to - from) * i) / count;
        planes.push(min[axis] + (decay.flip ? 1 - u : u) * (max[axis] - min[axis]));
    }
    return planes;
};

/** How far along the decay a point is, from 0 (whole) to 1 (wholly changed). */
const progressOf =
    (bounds: Bounds, { axis, flip, from, to }: PropDecay) =>
    (p: Vec3): number => {
        const extent = bounds.max[axis] - bounds.min[axis] || 1;
        const along = (p[axis] - bounds.min[axis]) / extent;
        return smooth(((flip ? 1 - along : along) - from) / Math.max(0.05, to - from));
    };

/** The two axes across `axis`. */
const across = (axis: number): [number, number] => (axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1]);

const centerOf = ({ min, max }: Bounds): Vec3 => [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];

/** Turns `v` by `angle` about `axis` through `center` (a direction when `center` is left out). */
const turned = (v: Vec3, axis: number, angle: number, center?: Vec3): Vec3 => {
    const [a, b] = across(axis);
    const [ca, cb] = center ? [center[a], center[b]] : [0, 0];
    const [da, db] = [v[a] - ca, v[b] - cb];
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const out: Vec3 = [v[0], v[1], v[2]];
    out[a] = ca + da * c - db * s;
    out[b] = cb + da * s + db * c;
    return out;
};

const faceNormal = ([a, b, c]: readonly Vertex[]): Vec3 => {
    const [ux, uy, uz] = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]];
    const [vx, vy, vz] = [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]];
    const n: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(...n) || 1;
    return [n[0] / length, n[1] / length, n[2] / length];
};

/**
 * Moves every vertex by `move`, cutting first across the decay so the shape bends smoothly, and blends each
 * normal towards its bent face's as far as `bend` says it has gone.
 */
const deform = (
    soups: readonly Soup[],
    splitAxis: number,
    planes: readonly number[],
    move: (vertex: Vertex) => Vertex,
    bend: (p: Vec3) => number,
): Soup[] =>
    soups.map((soup) => {
        const triangles = splitAlong(trianglesOf(soup), splitAxis, planes);
        return soupOf(
            triangles.map((triangle) => {
                const moved = triangle.map(move);
                const face = faceNormal(moved);
                return moved.map((vertex, index) => {
                    const t = bend(triangle[index].p);
                    if (t <= 0.01) return vertex;
                    const n = vertex.n;
                    return {
                        ...vertex,
                        n: [n[0] + (face[0] - n[0]) * t, n[1] + (face[1] - n[1]) * t, n[2] + (face[2] - n[2]) * t],
                    };
                });
            }),
        );
    });

/** Wrung about its axis, the twist tightening as it goes, swelling a little out of true. */
const twisted = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const random = new SeededRandom(decay.seed);
    const progress = progressOf(bounds, decay);
    const turns = random.range(0.35, 1.1) * (random.chance(0.5) ? 1 : -1);
    const center = centerOf(bounds);
    const planes = planesAlong(bounds, decay, 10);
    return soups.map((soup) => {
        const triangles = splitAlong(trianglesOf(soup), decay.axis, planes);
        return soupOf(
            triangles.map((triangle) =>
                triangle.map((vertex) => {
                    const t = progress(vertex.p);
                    const angle = t * t * turns * Math.PI;
                    return {
                        ...vertex,
                        p: turned(vertex.p, decay.axis, angle, center),
                        n: turned(vertex.n, decay.axis, angle),
                    };
                }),
            ),
        );
    });
};

/** Slumped from the top down, spreading and drooping to one side, sagging into a puddle at its foot. */
const melted = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const random = new SeededRandom(decay.seed);
    const { min, max, size } = bounds;
    const height = max[1] - min[1] || 1;
    const slump = random.range(0.4, 0.62);
    const lean: Vec2 = [random.range(-1, 1) * size * 0.14, random.range(-1, 1) * size * 0.14];
    const center = centerOf(bounds);
    const drips = random.range(3, 7);
    const vertical: PropDecay = { ...decay, axis: 1, flip: false };
    const sag = (p: Vec3) => smooth(((p[1] - min[1]) / height - decay.from * 0.5) / (1 - decay.from * 0.5));
    const move = (vertex: Vertex): Vertex => {
        const [x, y, z] = vertex.p;
        const h = (y - min[1]) / height;
        const t = sag(vertex.p);
        const drip = Math.max(0, Math.sin(Math.atan2(z - center[2], x - center[0]) * drips + decay.seed)) * 0.25;
        const fall = height * h * slump * t * (1 + drip);
        const spread = 1 + t * 0.22;
        return {
            ...vertex,
            p: [
                center[0] + (x - center[0]) * spread + lean[0] * t * t,
                Math.max(min[1] + 0.004, y - fall),
                center[2] + (z - center[2]) * spread + lean[1] * t * t,
            ],
        };
    };
    const bent = deform(soups, 1, planesAlong(bounds, vertical, 8, 0.05, 1), move, (p) => sag(p) * 0.8);
    // The puddle it has left: a low blister of itself round its foot.
    const puddle: Soup = { positions: [], normals: [], uvs: [] };
    const radii: Vec3 = [(max[0] - min[0]) * 0.55, Math.min(0.035, height * 0.04), (max[2] - min[2]) * 0.55];
    addEllipsoid(puddle, [center[0] + lean[0] * 0.5, min[1], center[2] + lean[1] * 0.5], radii, [0, 1, 0], 14, 5);
    return appendTo(bent, largestOf(bent), puddle);
};

/** Drawn up too tall from partway along, never past its ceiling. */
const stretched = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const random = new SeededRandom(decay.seed);
    const { min, max } = bounds;
    const height = max[1] - min[1] || 1;
    const room = decay.ceiling !== undefined ? (decay.ceiling - min[1]) / height - 1 : 2;
    const reach = Math.min(random.range(0.6, 1.8), room);
    if (reach < 0.25) return twisted(soups, bounds, decay);
    const vertical: PropDecay = { ...decay, axis: 1, flip: false };
    const start = min[1] + height * decay.from;
    const move = (vertex: Vertex): Vertex => {
        const above = Math.max(0, vertex.p[1] - start);
        return { ...vertex, p: [vertex.p[0], vertex.p[1] + above * (reach / (1 - decay.from)), vertex.p[2]] };
    };
    return deform(soups, 1, planesAlong(bounds, vertical, 4), move, () => 0);
};

/** Cut across its axis into slabs, each slid and turned a little further off the one below. */
const sliced = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const random = new SeededRandom(decay.seed);
    const progress = progressOf(bounds, decay);
    const { min, max, size } = bounds;
    const axis = decay.axis;
    const extent = max[axis] - min[axis] || 1;
    const count = random.integer(5, 9);
    const planes = Array.from({ length: count - 1 }, (_, i) => min[axis] + (extent * (i + 1)) / count);
    const [a, b] = across(axis);
    const center = centerOf(bounds);
    const slabs = Array.from({ length: count }, () => ({
        shift: [random.range(-1, 1), random.range(-1, 1)] as Vec2,
        turn: random.range(-0.35, 0.35),
    }));
    return soups.map((soup) => {
        const triangles = splitAlong(trianglesOf(soup), axis, planes);
        return soupOf(
            triangles.map((triangle) => {
                const middle = (triangle[0].p[axis] + triangle[1].p[axis] + triangle[2].p[axis]) / 3;
                const index = Math.min(count - 1, Math.max(0, Math.floor(((middle - min[axis]) / extent) * count)));
                const mid: Vec3 = [...center] as Vec3;
                mid[axis] = min[axis] + ((index + 0.5) / count) * extent;
                const t = progress(mid);
                const slab = slabs[index];
                const slide = size * 0.13 * t * t;
                return triangle.map((vertex) => {
                    const p = turned(vertex.p, axis, slab.turn * t, center);
                    p[a] += slab.shift[0] * slide;
                    p[b] += slab.shift[1] * slide;
                    // A sliver of air between slabs, opening as the decay goes.
                    p[axis] += (index - count / 2) * size * 0.012 * t;
                    return { ...vertex, p, n: turned(vertex.n, axis, slab.turn * t) };
                });
            }),
        );
    });
};

/**
 * Snapped to a coarse grid where the decay begins, and gone to blocks beyond: one for each cell of the grid
 * its surface passed through, smaller, sparser, more askew and drifting further the further it has gone.
 */
const pixelated = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const random = new SeededRandom(decay.seed);
    const progress = progressOf(bounds, decay);
    const { min, max, size } = bounds;
    const cell = size * random.range(0.055, 0.09);
    const cut = planesAlong(
        bounds,
        decay,
        1,
        decay.from + (decay.to - decay.from) * 0.5,
        decay.from + (decay.to - decay.from) * 0.5,
    )[0];
    const center = centerOf(bounds);
    const snap = (value: number) => Math.round(value / cell) * cell;
    let blocks = 0;
    return soups.map((soup) => {
        const kept: Vertex[][] = [];
        const cells = new Map<string, Vec3>();
        for (const triangle of splitAlong(trianglesOf(soup), decay.axis, [cut])) {
            const middle: Vec3 = [0, 1, 2].map(
                (axis) => (triangle[0].p[axis] + triangle[1].p[axis] + triangle[2].p[axis]) / 3,
            ) as Vec3;
            const t = progress(middle);
            if (t < 0.5) {
                kept.push(
                    triangle.map((vertex) => {
                        const s = smooth(progress(vertex.p) / 0.5) * 0.85;
                        const p = vertex.p.map((value) => value + (snap(value) - value) * s) as Vec3;
                        return { ...vertex, p };
                    }),
                );
                continue;
            }
            for (const point of [middle, ...triangle.map((vertex) => vertex.p)]) {
                const key = point.map((value) => Math.floor(value / cell)).join(',');
                if (!cells.has(key))
                    cells.set(key, point.map((value) => (Math.floor(value / cell) + 0.5) * cell) as Vec3);
            }
        }
        const out = soupOf(kept);
        for (const point of cells.values()) {
            if (blocks > 160) break;
            const t = progress(point);
            if (random.next() < t * 0.4) continue;
            const drift = t * t * random.range(0, 1);
            const [dx, dz] = [point[0] - center[0], point[2] - center[2]];
            const away = Math.hypot(dx, dz) || 1;
            const lift = Math.min(
                size * 0.3 * drift,
                Math.max(0, (decay.ceiling ?? Number.POSITIVE_INFINITY) - max[1] - cell),
            );
            addCube(
                out,
                [
                    point[0] + (dx / away) * drift * size * 0.14,
                    Math.max(min[1] + cell / 2, point[1] + lift),
                    point[2] + (dz / away) * drift * size * 0.14,
                ],
                cell * (1.02 - t * random.range(0, 0.5)),
                [0, 1, 2].map(() => random.range(-0.6, 0.6) * t * t) as Vec3,
            );
            blocks++;
        }
        return out;
    });
};

/** Tumours swelling out of its surface and spines thrusting from them, more and bigger as it goes. */
const growth = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const shared = new SeededRandom(decay.seed);
    const progress = progressOf(bounds, decay);
    const settling = decay.settled ? progressOf(bounds, { ...decay, ...decay.settled }) : progress;
    const { size } = bounds;
    const out = soups.map((soup) => soupOf(trianglesOf(soup)));
    const candidates: { soup: number; triangle: Vertex[]; weight: number }[] = [];
    soups.forEach((soup, index) => {
        for (const triangle of trianglesOf(soup)) {
            const middle: Vec3 = [0, 1, 2].map(
                (axis) => (triangle[0].p[axis] + triangle[1].p[axis] + triangle[2].p[axis]) / 3,
            ) as Vec3;
            const t = settling(middle);
            if (t < 0.12) continue;
            const [ux, uy, uz] = [0, 1, 2].map((axis) => triangle[1].p[axis] - triangle[0].p[axis]);
            const [vx, vy, vz] = [0, 1, 2].map((axis) => triangle[2].p[axis] - triangle[0].p[axis]);
            const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
            candidates.push({ soup: index, triangle, weight: area * t });
        }
    });
    const total = candidates.reduce((sum, { weight }) => sum + weight, 0);
    if (!total) return out;
    for (let lump = 0; lump < 28; lump++) {
        // One still too small to show must not shift where the next stands.
        const random = decay.settled ? new SeededRandom(hash(decay.seed, 'lump', lump)) : shared;
        let pick = random.next() * total;
        const chosen = candidates.find(({ weight }) => (pick -= weight) <= 0) ?? candidates[candidates.length - 1];
        const [r1, r2] = [random.next(), random.next()];
        const [s, q] = r1 + r2 > 1 ? [1 - r1, 1 - r2] : [r1, r2];
        const [a, b, c] = chosen.triangle;
        const point: Vec3 = [0, 1, 2].map(
            (axis) => a.p[axis] + (b.p[axis] - a.p[axis]) * s + (c.p[axis] - a.p[axis]) * q,
        ) as Vec3;
        const normal = faceNormal(chosen.triangle);
        const t = progress(point);
        const radius = size * random.range(0.025, 0.075) * t;
        if (radius < 0.008) continue;
        const centre: Vec3 = [0, 1, 2].map((axis) => point[axis] + normal[axis] * radius * 0.35) as Vec3;
        const target = out[chosen.soup];
        addEllipsoid(target, centre, [radius, radius * random.range(0.8, 1.5), radius], normal, 9, 6);
        if (random.chance(0.45)) {
            const reach = size * random.range(0.07, 0.24) * t;
            const bend: Vec3 = [random.range(-0.4, 0.4), random.range(-0.2, 0.6), random.range(-0.4, 0.4)];
            const tip: Vec3 = [0, 1, 2].map((axis) => centre[axis] + (normal[axis] + bend[axis]) * reach) as Vec3;
            if (decay.ceiling === undefined || tip[1] < decay.ceiling) addCone(target, centre, tip, radius * 0.55);
        }
    }
    return out;
};

/** Bored clean through, across its axis, in one to three places: nothing at all where the holes go. */
const hollow = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const random = new SeededRandom(decay.seed);
    const progress = progressOf(bounds, decay);
    const { min, max, size } = bounds;
    const bores = Array.from({ length: random.integer(1, 3) }, () => {
        const through = random.pick([0, 2] as const);
        const point: Vec3 = [0, 1, 2].map((axis) => random.range(min[axis], max[axis])) as Vec3;
        return { through, point, radius: size * random.range(0.1, 0.2) };
    });
    // Holes only where the decay has reached; elsewhere the bore passes as if through nothing.
    const usable = bores.filter(({ point }) => progress(point) > 0.3);
    if (!usable.length) usable.push({ ...bores[0], point: centerOf(bounds) });
    return soups.map((soup) => {
        let triangles = trianglesOf(soup);
        for (const { through, point, radius } of usable) {
            const [a, b] = across(through);
            const grid = (axis: number) =>
                Array.from({ length: 7 }, (_, i) => point[axis] - radius + (radius * 2 * i) / 6);
            triangles = splitAlong(splitAlong(triangles, a, grid(a)), b, grid(b));
            triangles = triangles.filter((triangle) => {
                const ma = (triangle[0].p[a] + triangle[1].p[a] + triangle[2].p[a]) / 3;
                const mb = (triangle[0].p[b] + triangle[1].p[b] + triangle[2].p[b]) / 3;
                return Math.hypot(ma - point[a], mb - point[b]) > radius;
            });
        }
        return soupOf(triangles);
    });
};

/** Two of it in one place, the second turned and slid through the first like a double exposure. */
const doubled = (soups: readonly Soup[], bounds: Bounds, decay: PropDecay): Soup[] => {
    const random = new SeededRandom(decay.seed);
    const { size } = bounds;
    const center = centerOf(bounds);
    const angle = random.range(0.25, 0.7) * (random.chance(0.5) ? 1 : -1);
    const shift: Vec3 = [
        random.range(-1, 1) * size * 0.14,
        random.chance(0.3) ? size * random.range(0.05, 0.2) : 0,
        random.range(-1, 1) * size * 0.14,
    ];
    if (decay.ceiling !== undefined) shift[1] = Math.min(shift[1], Math.max(0, decay.ceiling - bounds.max[1]));
    return soups.map((soup) => {
        const triangles = trianglesOf(soup);
        const ghost = triangles.map((triangle) =>
            triangle.map((vertex) => {
                const p = turned(vertex.p, 1, angle, center);
                return {
                    ...vertex,
                    p: [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]] as Vec3,
                    n: turned(vertex.n, 1, angle),
                };
            }),
        );
        return soupOf([...triangles, ...ghost]);
    });
};

/**
 * The whole of it moved, tipped about a level axis through the middle of its foot: up off the floor, down into it, or down at
 * one side. What has gone under the floor for good is left out, so it never has more triangles than it had.
 */
const outOfPlace = (soups: readonly Soup[], bounds: Bounds, { kind, seed, ceiling, inward }: PropDecay): Soup[] => {
    const random = new SeededRandom(seed);
    const { min, max } = bounds;
    const height = max[1] - min[1];
    const [inwardX, inwardZ] = inward ?? [random.range(-1, 1), random.range(-1, 1)];
    const axis = Math.abs(inwardX) > Math.abs(inwardZ) ? 2 : 0;
    const sense = axis === 2 ? -Math.sign(inwardX) : Math.sign(inwardZ) || 1;
    const [mx, , mz] = centerOf(bounds);
    const foot: Vec3 = [mx, min[1], mz];
    const halfWidth = (axis === 0 ? max[2] - min[2] : max[0] - min[0]) / 2;
    let tip = random.range(0.02, 0.1);
    let rise: number;
    if (kind === 'adrift') {
        const room = (ceiling ?? Number.POSITIVE_INFINITY) - max[1] - halfWidth * Math.sin(tip) - 0.1;
        rise = Math.max(0, Math.min(halfWidth * Math.sin(tip) + random.range(0.12, 0.65), room));
    } else if (kind === 'sunken') {
        rise = -Math.min(height * random.range(0.2, 0.55), 1.2);
    } else {
        tip = random.range(0.1, 0.24);
        rise = -halfWidth * Math.sin(tip) * 0.85;
    }
    const lowest = min[1] - 0.05;
    return soups.map((soup) => {
        const moved: Soup = { positions: [], normals: [], uvs: [] };
        for (const triangle of trianglesOf(soup)) {
            const vertices = triangle.map((vertex) => {
                const p = turned(vertex.p, axis, tip * sense, foot);
                p[1] += rise;
                return { ...vertex, p, n: turned(vertex.n, axis, tip * sense) };
            });
            if (kind !== 'adrift' && vertices.every(({ p }) => p[1] < lowest)) continue;

            for (const vertex of vertices) push(moved, vertex);
        }
        return moved;
    });
};

/** The soups of a prop with `decay` worked into them, one for each it was given and in the same order. */
export const decaySoups = (soups: readonly Soup[], decay: PropDecay): Soup[] => {
    if (!soups.some((soup) => soup.positions.length)) return [...soups];
    const bounds = boundsOf(soups);
    switch (decay.kind) {
        case 'twisted':
            return twisted(soups, bounds, decay);
        case 'melted':
            return melted(soups, bounds, decay);
        case 'stretched':
            return stretched(soups, bounds, decay);
        case 'sliced':
            return sliced(soups, bounds, decay);
        case 'pixelated':
            return pixelated(soups, bounds, decay);
        case 'growth':
            return growth(soups, bounds, decay);
        case 'hollow':
            return hollow(soups, bounds, decay);
        case 'doubled':
            return doubled(soups, bounds, decay);
        case 'adrift':
        case 'sunken':
        case 'leaning':
            return outOfPlace(soups, bounds, decay);
    }
};

const largestOf = (soups: readonly Soup[]): number =>
    soups.reduce((best, soup, index) => (soup.positions.length > soups[best].positions.length ? index : best), 0);

const appendTo = (soups: Soup[], index: number, extra: Soup): Soup[] => {
    const target = soups[index];
    for (const value of extra.positions) target.positions.push(value);
    for (const value of extra.normals) target.normals.push(value);
    for (const value of extra.uvs) target.uvs.push(value);
    return soups;
};

/** Texture coordinates for new geometry, projected from its place, as a quad's are by default. */
const planar = (p: Vec3, n: Vec3): Vec2 => {
    const [ax, ay, az] = n.map(Math.abs);
    if (ay >= ax && ay >= az) return [p[0], p[2]];
    return ax >= az ? [p[2], p[1]] : [p[0], p[1]];
};

const pushTriangle = (soup: Soup, a: Vec3, b: Vec3, c: Vec3, normals?: [Vec3, Vec3, Vec3]): void => {
    const face = faceNormal([a, b, c].map((p) => ({ p, n: [0, 1, 0], uv: [0, 0] }) as Vertex));
    const [na, nb, nc] = normals ?? [face, face, face];
    for (const [p, n] of [
        [a, na],
        [b, nb],
        [c, nc],
    ] as [Vec3, Vec3][])
        push(soup, { p, n, uv: planar(p, n) });
};

/** A cube of side `edge` about `center`, turned by the Euler angles `rotation`. */
const addCube = (soup: Soup, center: Vec3, edge: number, [rx, ry, rz]: Vec3): void => {
    const h = edge / 2;
    const rotate = (v: Vec3): Vec3 => turned(turned(turned(v, 0, rx), 1, ry), 2, rz);
    const corner = (x: number, y: number, z: number): Vec3 => {
        const r = rotate([x * h, y * h, z * h]);
        return [center[0] + r[0], center[1] + r[1], center[2] + r[2]];
    };
    const faces: [Vec3, Vec3, Vec3, Vec3][] = [
        [corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(1, -1, 1)],
        [corner(-1, -1, 1), corner(-1, 1, 1), corner(-1, 1, -1), corner(-1, -1, -1)],
        [corner(-1, 1, -1), corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1)],
        [corner(-1, -1, 1), corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1)],
        [corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)],
        [corner(1, -1, -1), corner(-1, -1, -1), corner(-1, 1, -1), corner(1, 1, -1)],
    ];
    for (const [a, b, c, d] of faces) {
        pushTriangle(soup, a, b, c);
        pushTriangle(soup, a, c, d);
    }
};

/** An ellipsoid of `radii` about `center`, its y radius along `up`, as rings of quads. */
const addEllipsoid = (soup: Soup, center: Vec3, given: Vec3, up: Vec3, segments: number, rings: number): void => {
    // Never flat: a radius of nothing would leave its normals undefined.
    const radii = given.map((radius) => Math.max(0.01, radius)) as Vec3;
    // A frame with `up` as its second axis.
    const length = Math.hypot(...up) || 1;
    const u: Vec3 = [up[0] / length, up[1] / length, up[2] / length];
    const helper: Vec3 = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const cross = (a: Vec3, b: Vec3): Vec3 => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
    const normalise = (v: Vec3): Vec3 => {
        const l = Math.hypot(...v) || 1;
        return [v[0] / l, v[1] / l, v[2] / l];
    };
    const e1 = normalise(cross(helper, u));
    const e2 = cross(u, e1);
    const at = (ring: number, segment: number): [Vec3, Vec3] => {
        const theta = (ring / rings) * Math.PI;
        const phi = (segment / segments) * Math.PI * 2;
        const local: Vec3 = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
        const p: Vec3 = [0, 1, 2].map(
            (axis) =>
                center[axis] +
                e1[axis] * local[0] * radii[0] +
                u[axis] * local[1] * radii[1] +
                e2[axis] * local[2] * radii[2],
        ) as Vec3;
        const n = normalise(
            [0, 1, 2].map(
                (axis) =>
                    (e1[axis] * local[0]) / radii[0] +
                    (u[axis] * local[1]) / radii[1] +
                    (e2[axis] * local[2]) / radii[2],
            ) as Vec3,
        );
        return [p, n];
    };
    for (let ring = 0; ring < rings; ring++)
        for (let segment = 0; segment < segments; segment++) {
            const [a, na] = at(ring, segment);
            const [b, nb] = at(ring + 1, segment);
            const [c, nc] = at(ring + 1, segment + 1);
            const [d, nd] = at(ring, segment + 1);
            if (ring > 0) pushTriangle(soup, a, c, b, [na, nc, nb]);
            if (ring < rings - 1) pushTriangle(soup, a, d, c, [na, nd, nc]);
        }
};

/** A cone from a base of `radius` at `base` to a point at `tip`. */
const addCone = (soup: Soup, base: Vec3, tip: Vec3, radius: number): void => {
    const axis: Vec3 = [tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]];
    const length = Math.hypot(...axis) || 1;
    const u: Vec3 = [axis[0] / length, axis[1] / length, axis[2] / length];
    const helper: Vec3 = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const e1Raw: Vec3 = [
        helper[1] * u[2] - helper[2] * u[1],
        helper[2] * u[0] - helper[0] * u[2],
        helper[0] * u[1] - helper[1] * u[0],
    ];
    const l1 = Math.hypot(...e1Raw) || 1;
    const e1: Vec3 = [e1Raw[0] / l1, e1Raw[1] / l1, e1Raw[2] / l1];
    const e2: Vec3 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
    const segments = 7;
    const rim = (i: number): Vec3 => {
        const angle = (i / segments) * Math.PI * 2;
        const [c, s] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
        return [0, 1, 2].map((k) => base[k] + e1[k] * c + e2[k] * s) as Vec3;
    };
    for (let i = 0; i < segments; i++) pushTriangle(soup, rim(i), tip, rim(i + 1));
};
