import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { simplifyPath } from '../../shared/geometry';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';

/**
 * A chunk built as solid mass with a way swept through it: corridors that curve or run on the slant between
 * the openings, and halls, round or many-sided, where they meet. The way is a distance field over the
 * floor, negative in the open and positive in the mass. Its walls are traced along the field's zero line,
 * so they follow whatever curve or angle the field draws.
 *
 * Indoors the shell's ceiling closes over it. Out of doors the mass is a block of buildings, roofed. Where
 * an edge stands open the mass shows the neighbour a face of its own, so a street beyond meets a frontage.
 */

/** Signed distance from the side of the way at a point, in chunk coordinates: negative in the open. */
export type WayField = (point: Vec2) => number;

/** The mass's faces below and above `wainscot`; out of doors the upper finish roofs it too. */
export type SweepFinish = { lower: MaterialKey; upper: MaterialKey; wainscot: number };

/** A run of wall, its points in order, seen from the side {@link wallNormal} points to. */
export type WayWall = readonly Vec2[];

/** What was swept, for the room to light and furnish: its walls, and whether a point lies in the open. */
export type Swept = { walls: WayWall[]; isOpen: (point: Vec2) => boolean };

/** Metres to a cell of the grid a way is sampled on. */
export const wayCell = 0.2;
const cell = wayCell;
/** Cells along a side of the chunk, and corners along a row of them. */
export const wayCells = Math.round(worldConfig.chunkSize / cell);
const count = wayCells;
const row = count + 1;

/** The unit normal of a wall from `a` to `b`, pointing to the side it is seen from. */
export const wallNormal = ([x0, z0]: Vec2, [x1, z1]: Vec2): Vec2 => {
    const length = Math.hypot(x1 - x0, z1 - z0) || 1;
    return [-(z1 - z0) / length, (x1 - x0) / length];
};

/**
 * `field`, remembering what it said at the corners of the grid, so the walls, the floor and whatever is traced
 * along the way after them ask for each only once.
 */
export const rememberedField = (field: WayField): WayField => {
    const values = new Float64Array(row * row).fill(Number.NaN);
    return (point) => {
        const [i, j] = [Math.round(point[0] / cell), Math.round(point[1] / cell)];
        if (i < 0 || j < 0 || i > count || j > count || i * cell !== point[0] || j * cell !== point[1])
            return field(point);

        const index = j * row + i;
        if (Number.isNaN(values[index])) values[index] = field(point);
        return values[index];
    };
};

/** Cells to a block, where the field is first sampled coarsely. */
const block = 4;

/**
 * The field sampled on the grid's corners. It is sampled first at the corners of blocks of cells; a block
 * whose corners all lie far enough from the way's side, on one side of it, cannot be crossed by it, so its
 * inside is only blended between them. A distance changes no faster than the distance moved, and a way
 * that narrows a little faster, so the margin allows half again.
 */
export const sampleWay = (field: WayField): Float32Array => {
    const values = new Float32Array(row * row).fill(Number.NaN);
    const exact = (i: number, j: number): number => {
        const index = j * row + i;
        if (Number.isNaN(values[index])) values[index] = field([i * cell, j * cell]);
        return values[index];
    };
    const far = block * cell * Math.SQRT2 * 1.5;
    for (let bj = 0; bj < count; bj += block) {
        for (let bi = 0; bi < count; bi += block) {
            const [i1, j1] = [Math.min(count, bi + block), Math.min(count, bj + block)];
            const corners = [exact(bi, bj), exact(i1, bj), exact(bi, j1), exact(i1, j1)];
            const settled = corners.every((value) => value > far) || corners.every((value) => value < -far);
            for (let j = bj; j <= j1; j++) {
                for (let i = bi; i <= i1; i++) {
                    if (!settled) {
                        exact(i, j);
                        continue;
                    }
                    const index = j * row + i;
                    if (!Number.isNaN(values[index])) continue;

                    const [u, v] = [(i - bi) / (i1 - bi), (j - bj) / (j1 - bj)];
                    values[index] =
                        corners[0] * (1 - u) * (1 - v) +
                        corners[1] * u * (1 - v) +
                        corners[2] * (1 - u) * v +
                        corners[3] * u * v;
                }
            }
        }
    }
    return values;
};

const isSolid = (value: number) => value >= 0;

/**
 * The zero line of the field, as chains of points with the open way on the side {@link wallNormal} gives:
 * chains that start and end at the chunk's border, and loops round whatever stands free in the open.
 */
const trace = (values: Float32Array): Vec2[][] => {
    // A crossing is keyed by the grid edge it lies on: those along x first, then those along z.
    const points = new Map<number, Vec2>();
    const alongX = (i: number, j: number) => j * row + i;
    const alongZ = (i: number, j: number) => row * row + j * row + i;
    const pointOf = (key: number): Vec2 => {
        const known = points.get(key);
        if (known) return known;

        const alongZEdge = key >= row * row;
        const index = alongZEdge ? key - row * row : key;
        const [i, j] = [index % row, Math.floor(index / row)];
        const [a, b] = alongZEdge ? [values[index], values[index + row]] : [values[index], values[index + 1]];
        const t = a / (a - b);
        const point: Vec2 = alongZEdge ? [i * cell, (j + t) * cell] : [(i + t) * cell, j * cell];
        points.set(key, point);
        return point;
    };
    const next = new Map<number, number>();
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            // Corners round the cell, and the edge after each: a to b along x, b to c along z, and so on.
            const corners: Vec2[] = [
                [i, j],
                [i + 1, j],
                [i + 1, j + 1],
                [i, j + 1],
            ];
            const value = corners.map(([ci, cj]) => values[cj * row + ci]);
            const solid = value.map(isSolid);
            if (solid.every((s) => s === solid[0])) continue;

            const edges = [alongX(i, j), alongZ(i + 1, j), alongX(i, j + 1), alongZ(i, j)];
            const crossed = [0, 1, 2, 3].filter((edge) => solid[edge] !== solid[(edge + 1) % 4]);
            let pairs: [number, number][];
            if (crossed.length === 2) pairs = [[crossed[0], crossed[1]]];
            else {
                const middle = isSolid((value[0] + value[1] + value[2] + value[3]) / 4);
                // Where the middle sides with the first corner, the other two corners are cut off alone.
                pairs =
                    middle === solid[0]
                        ? [
                              [0, 1],
                              [2, 3],
                          ]
                        : [
                              [3, 0],
                              [1, 2],
                          ];
            }
            for (const [first, second] of pairs) {
                const [keyA, keyB] = [edges[first], edges[second]];
                const [a, b] = [pointOf(keyA), pointOf(keyB)];
                // A corner on one side of the crossing: shared by two neighbouring edges, or else the first's.
                const shared = (second + 4 - first) % 4 === 1 ? second : (first + 4 - second) % 4 === 1 ? first : -1;
                const corner = shared >= 0 ? shared : first;
                const [ci, cj] = corners[corner];
                const towards: Vec2 = [ci * cell - (a[0] + b[0]) / 2, cj * cell - (a[1] + b[1]) / 2];
                const normal = wallNormal(a, b);
                const facesCorner = normal[0] * towards[0] + normal[1] * towards[1] > 0;
                if (facesCorner === !solid[corner]) next.set(keyA, keyB);
                else next.set(keyB, keyA);
            }
        }
    }
    const ends = new Set(next.values());
    const visited = new Set<number>();
    const walk = (start: number): Vec2[] => {
        const keys = [start];
        visited.add(start);
        let key = next.get(start);
        while (key !== undefined && !visited.has(key)) {
            keys.push(key);
            visited.add(key);
            key = next.get(key);
        }
        if (key === start) keys.push(start);
        return keys.map(pointOf);
    };
    const chains = [...next.keys()].filter((key) => !ends.has(key)).map(walk);
    for (const key of next.keys()) if (!visited.has(key)) chains.push(walk(key));
    return chains;
};

/**
 * The zero line of `field` over the chunk, smoothed of the grid's steps: chains from border to border with
 * the open side where {@link wallNormal} points, and loops, their last point their first.
 */
export const traceField = (field: WayField): Vec2[][] =>
    // A side passing exactly through a corner of the grid would break its line there, so it is nudged off.
    trace(sampleWay((point) => field(point) || 1e-6)).map((chain) => {
        const [first, last] = [chain[0], chain[chain.length - 1]];
        if (chain.length < 4 || first[0] !== last[0] || first[1] !== last[1]) return simplifyPath(chain, 0.012);
        // A loop is simplified in two halves, as its ends meet.
        const middle = Math.floor(chain.length / 2);
        return [
            ...simplifyPath(chain.slice(0, middle + 1), 0.012),
            ...simplifyPath(chain.slice(middle), 0.012).slice(1),
        ];
    });

/** `chain` broken where it turns sharper than a corner should be shaded round. */
const breakAtCorners = (chain: readonly Vec2[]): Vec2[][] => {
    const pieces: Vec2[][] = [[chain[0]]];
    for (let i = 1; i < chain.length; i++) {
        pieces[pieces.length - 1].push(chain[i]);
        if (i === chain.length - 1) break;

        const [a, b, c] = [chain[i - 1], chain[i], chain[i + 1]];
        const turn = Math.abs(
            Math.atan2(
                (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]),
                (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]),
            ),
        );
        if (turn > 0.6) pieces.push([chain[i]]);
    }
    return pieces.filter((piece) => piece.length > 1);
};

/** Where the mass meets the border at `side`, along it: the stretches an open edge would leave hollow. */
const solidAlongSide = (values: Float32Array, side: Side): Vec2[] => {
    const valueAt = (k: number) => {
        const [i, j] = { n: [k, 0], s: [k, count], w: [0, k], e: [count, k] }[side];
        return values[j * row + i];
    };
    const stretches: Vec2[] = [];
    let start: number | undefined = isSolid(valueAt(0)) ? 0 : undefined;
    for (let k = 1; k <= count; k++) {
        const [a, b] = [valueAt(k - 1), valueAt(k)];
        if (isSolid(a) === isSolid(b)) continue;

        const crossing = (k - 1 + a / (a - b)) * cell;
        if (isSolid(b)) start = crossing;
        else if (start !== undefined) {
            stretches.push([start, crossing]);
            start = undefined;
        }
    }
    if (start !== undefined) stretches.push([start, worldConfig.chunkSize]);
    return stretches.filter(([a, b]) => b - a > 0.05);
};

/** A face on the border at `side` over `stretch` of it, seen from beyond. */
const borderFace = (side: Side, [a, b]: Vec2): Vec2[] => {
    const size = worldConfig.chunkSize;
    const at = (along: number): Vec2 => {
        const points: Record<Side, Vec2> = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] };
        return points[side];
    };
    // Seen from beyond: north looks back along -z, so its face runs from high x to low; and so round.
    return side === 'n' || side === 'e' ? [at(b), at(a)] : [at(a), at(b)];
};

/** Cells passing `test`, merged into as few rectangles as rows allow. */
export const mergeCells = (test: (i: number, j: number) => boolean): Rect[] => {
    const rects: Rect[] = [];
    const taken = new Uint8Array(count * count);
    const free = (i: number, j: number) => !taken[j * count + i] && test(i, j);
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            if (!free(i, j)) continue;

            let i1 = i;
            while (i1 < count && free(i1, j)) i1++;
            let j1 = j + 1;
            const rowFits = (r: number) => {
                for (let k = i; k < i1; k++) if (!free(k, r)) return false;
                return true;
            };
            while (j1 < count && rowFits(j1)) j1++;
            for (let r = j; r < j1; r++) for (let k = i; k < i1; k++) taken[r * count + k] = 1;
            rects.push({ x0: i * cell, z0: j * cell, x1: i1 * cell, z1: j1 * cell });
        }
    }
    return rects;
};

/** The roof over the mass at `height`: whole cells merged, and the part of each cell the wall cuts across. */
const roofOver = (context: ChunkContext, values: Float32Array, material: MaterialKey, height: number): void => {
    const solidCorner = (i: number, j: number) => isSolid(values[j * row + i]);
    const whole = (i: number, j: number) =>
        solidCorner(i, j) && solidCorner(i + 1, j) && solidCorner(i, j + 1) && solidCorner(i + 1, j + 1);
    for (const rect of mergeCells(whole)) context.mesh.level(material, rect, height, 'up');
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            const corners: Vec2[] = [
                [i, j],
                [i + 1, j],
                [i + 1, j + 1],
                [i, j + 1],
            ];
            const value = corners.map(([ci, cj]) => values[cj * row + ci]);
            const solid = value.map(isSolid);
            if (solid.every((s) => s === solid[0])) continue;

            const outline: Vec2[] = [];
            for (let k = 0; k < 4; k++) {
                const [a, b] = [value[k], value[(k + 1) % 4]];
                const [p, q] = [corners[k], corners[(k + 1) % 4]];
                if (solid[k]) outline.push([p[0] * cell, p[1] * cell]);
                if (solid[k] !== isSolid(b)) {
                    const t = a / (a - b);
                    outline.push([(p[0] + (q[0] - p[0]) * t) * cell, (p[1] + (q[1] - p[1]) * t) * cell]);
                }
            }
            if (outline.length >= 3) context.mesh.polygon(material, outline, height, 'up');
        }
    }
};

/** Draws a wall along `piece` between `heights`, in the lower finish below the wainscot and the upper above. */
const wallAlong = (context: ChunkContext, piece: readonly Vec2[], finish: SweepFinish, [bottom, top]: Vec2) => {
    const { mesh } = context;
    const { lower, upper, wainscot } = finish;
    if (wainscot > bottom && wainscot < top) {
        mesh.wall(lower, piece, [bottom, wainscot], 1, { smooth: true });
        mesh.wall(upper, piece, [wainscot, top], 1, { smooth: true });
        return;
    }
    mesh.wall(wainscot >= top ? lower : upper, piece, [bottom, top], 1, { smooth: true });
};

/** Stops a body along `wall`. A coarse line holds it off just as well, and leaves fewer colliders to test. */
export const stopAlong = (context: ChunkContext, wall: WayWall, [bottom, top]: Vec2): void => {
    const outline = simplifyPath(wall, 0.05);
    for (let i = 0; i + 1 < outline.length; i++)
        context.addSegmentCollider(outline[i], outline[i + 1], 0.06, { bottom, top });
};

/** Keeps furniture out of the mass, and out of every cell its side passes through. */
export const reserveMass = (context: ChunkContext, values: Float32Array): void => {
    const touchesMass = (i: number, j: number) =>
        isSolid(values[j * row + i]) ||
        isSolid(values[j * row + i + 1]) ||
        isSolid(values[(j + 1) * row + i]) ||
        isSolid(values[(j + 1) * row + i + 1]);
    for (const rect of mergeCells(touchesMass)) context.placement.reserve(rect);
};

/**
 * Sweeps the way `field` draws through a mass filling the chunk, up to `height`: its walls and their
 * colliders, the faces it shows across open edges, its roof out of doors, and the mass kept from furniture.
 * The shell adds the floor, the ceiling and the edge walls.
 */
export const buildSweep = (context: ChunkContext, field: WayField, finish: SweepFinish, height: number): Swept => {
    const values = sampleWay(field);
    // Out of doors the ground may roll, so the mass goes down into it.
    const bottom = context.isOutdoor ? -3 : 0;
    const traced = trace(values).map((chain) => simplifyPath(chain, 0.012));
    const faces = sides
        .filter((side) => context.info.edges[side].shape.kind === 'open')
        .flatMap((side) => solidAlongSide(values, side).map((stretch) => borderFace(side, stretch)));
    const walls = [...traced, ...faces].filter((wall) => wall.length > 1);
    for (const wall of walls) {
        for (const piece of breakAtCorners(wall)) wallAlong(context, piece, finish, [bottom, height]);
        stopAlong(context, wall, [bottom, height]);
    }
    if (context.isOutdoor) roofOver(context, values, finish.upper, height);
    reserveMass(context, values);
    return { walls, isOpen: (point) => field(point) < 0 };
};
/**
 * Windows up the faces of a mass out of doors, `spacing` apart along each wall and a storey apart from
 * `firstFloor` to under the roof: most dark, a few lit by someone still awake.
 */
export const windowsAlong = (
    context: ChunkContext,
    walls: readonly WayWall[],
    options: { firstFloor: number; storey: number; spacing: number; lit: number; top: number },
): void => {
    const { random, mesh } = context;
    const [halfWidth, tall] = [0.6, 1.5];
    for (const wall of walls) {
        const lengths = wall.slice(1).map((point, i) => Math.hypot(point[0] - wall[i][0], point[1] - wall[i][1]));
        const total = lengths.reduce((sum, length) => sum + length, 0);
        const pointAt = (distance: number): Vec2 => {
            let left = distance;
            for (let i = 0; i < lengths.length; i++) {
                if (left <= lengths[i] || i === lengths.length - 1) {
                    const t = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
                    return [
                        wall[i][0] + (wall[i + 1][0] - wall[i][0]) * t,
                        wall[i][1] + (wall[i + 1][1] - wall[i][1]) * t,
                    ];
                }
                left -= lengths[i];
            }
            return wall[wall.length - 1];
        };
        const bays = Math.floor((total - 0.6) / options.spacing);
        for (let bay = 0; bay < bays; bay++) {
            const middle = (total - bays * options.spacing) / 2 + (bay + 0.5) * options.spacing;
            const [a, b, m] = [pointAt(middle - halfWidth), pointAt(middle + halfWidth), pointAt(middle)];
            const normal = wallNormal(a, b);
            // Stands proud of the face wherever the wall bows out towards the window's middle.
            const bow = (m[0] - (a[0] + b[0]) / 2) * normal[0] + (m[1] - (a[1] + b[1]) / 2) * normal[1];
            const out = Math.max(0, bow) + 0.03;
            const [p, q] = [a, b].map(([x, z]): Vec2 => [x + normal[0] * out, z + normal[1] * out]);
            for (let floor = options.firstFloor; floor + tall < options.top - 0.6; floor += options.storey) {
                const material = random.chance(options.lit) ? 'litWindow' : 'darkWindow';
                mesh.wall(material, [p, q], [floor, floor + tall], 1);
            }
        }
    }
};
