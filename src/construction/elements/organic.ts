import { stairLookFor } from '../../design/stairLooks';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { hashUnit } from '../../shared/random';
import { expandRect } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { signedArea } from '../MeshBatcher';
import type { Quad } from '../quads';
import { airOverFloor, hewRock, prismOfRock, slabOfRock } from './hewn';

/**
 * Building blocks for architecture that is not a box: walls of any plan, floors of any outline and at
 * any height, the guards along their edges and shafts dropping out of sight. Angles are in radians on
 * the floor plane: 0 points along +x, π/2 along +z.
 */

/** Points along a circular arc around `center`, from angle `from` to angle `to`. */
export const arcPath = (center: Vec2, radius: number, from: number, to: number, segments: number): Vec2[] =>
    Array.from({ length: segments + 1 }, (_, index) => {
        const angle = from + ((to - from) * index) / segments;
        return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius];
    });

/** The point `distance` metres from `origin` in direction `angle`. */
export const polar = (origin: Vec2, angle: number, distance: number): Vec2 => [
    origin[0] + Math.cos(angle) * distance,
    origin[1] + Math.sin(angle) * distance,
];

/** The unit normal to the left of segment `a`–`b` (`[-dz, dx]`): towards the inside of a growing-angle turn. */
const leftNormal = (a: Vec2, b: Vec2): Vec2 => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
};

/** `path` moved sideways by `distance` towards its left (see {@link leftNormal}), corners mitred. */
export const offsetPath = (path: readonly Vec2[], distance: number, closed = false): Vec2[] =>
    path.map((point, index) => {
        const previous = index > 0 ? path[index - 1] : closed ? path[path.length - 1] : undefined;
        const next = index < path.length - 1 ? path[index + 1] : closed ? path[0] : undefined;
        const before = previous && leftNormal(previous, point);
        const after = next && leftNormal(point, next);
        const normal = before && after ? [before[0] + after[0], before[1] + after[1]] : (before ?? after ?? [0, 0]);
        const length = Math.hypot(normal[0], normal[1]) || 1;
        const mitre: Vec2 = [normal[0] / length, normal[1] / length];
        const reference = before ?? after ?? mitre;
        const stretch = distance / Math.max(0.35, mitre[0] * reference[0] + mitre[1] * reference[1]);
        return [point[0] + mitre[0] * stretch, point[1] + mitre[1] * stretch];
    });

/** A rectangle `length` long and `width` wide, running from `start` in direction `angle`, as an outline. */
export const orientedRect = (start: Vec2, angle: number, length: number, width: number): Vec2[] => {
    const [ax, az] = [Math.cos(angle), Math.sin(angle)];
    const [cx, cz] = [-az * (width / 2), ax * (width / 2)];
    const end: Vec2 = [start[0] + ax * length, start[1] + az * length];
    return [
        [start[0] - cx, start[1] - cz],
        [end[0] - cx, end[1] - cz],
        [end[0] + cx, end[1] + cz],
        [start[0] + cx, start[1] + cz],
    ];
};

export type PathWallOptions = {
    height: number;
    bottom?: number;
    thickness?: number;
    material?: MaterialKey;
    /** The face on the path's left (see {@link leftNormal}) when it differs, such as a tiled inside. */
    leftMaterial?: MaterialKey;
    /** A band of another finish along the foot of both faces. */
    wainscot?: { material: MaterialKey; height: number };
    closed?: boolean;
    smooth?: boolean;
    collides?: boolean;
};

const wallFaces = (
    context: ChunkContext,
    side: Vec2[],
    facing: 1 | -1,
    material: MaterialKey,
    options: PathWallOptions,
) => {
    const bottom = options.bottom ?? 0;
    const flags = { closed: options.closed, smooth: options.smooth };
    const { wainscot } = options;
    if (wainscot && wainscot.height > bottom && wainscot.height < options.height) {
        context.mesh.wall(wainscot.material, side, [bottom, wainscot.height], facing, flags);
        context.mesh.wall(material, side, [wainscot.height, options.height], facing, flags);
    } else {
        context.mesh.wall(material, side, [bottom, options.height], facing, flags);
    }
};

/**
 * A wall of any plan along `path`: curved, slanted or winding, with both faces, its top and its ends.
 * It collides along its length, between its foot and its top.
 */
export const addPathWall = (context: ChunkContext, path: readonly Vec2[], options: PathWallOptions): void => {
    const half = (options.thickness ?? 0.3) / 2;
    const bottom = options.bottom ?? 0;
    const material = options.material ?? context.info.zone.materials.wallUpper;
    const closed = !!options.closed;
    const left = offsetPath(path, half, closed);
    const right = offsetPath(path, -half, closed);
    wallFaces(context, left, 1, options.leftMaterial ?? material, options);
    wallFaces(context, right, -1, material, options);
    const top = (points: Vec2[]): Vec3[] =>
        (closed ? [...points, points[0]] : points).map(([x, z]) => [x, options.height, z]);
    context.mesh.strip(material, top(left), top(right), [0, 1, 0]);
    if (!closed) {
        for (const index of [0, path.length - 1]) {
            const [a, b] = [left[index], right[index]];
            const outward = index === 0 ? -1 : 1;
            const along = leftNormal(right[index], left[index]);
            context.mesh.quad(
                material,
                [
                    [a[0], bottom, a[1]],
                    [b[0], bottom, b[1]],
                    [b[0], options.height, b[1]],
                    [a[0], options.height, a[1]],
                ],
                [along[0] * -outward, 0, along[1] * -outward],
            );
        }
    }
    if (options.collides === false) return;
    const points = closed ? [...path, path[0]] : path;
    for (let i = 0; i < points.length - 1; i++)
        context.addSegmentCollider(points[i], points[i + 1], half, { bottom, top: options.height });
};

export type GuardOptions = {
    /**
     * A railing of posts and rails, a solid parapet, a glass balustrade, a balustrade of close spindles,
     * a railing of several horizontal bars, or only the invisible stop. Some belong to one kind of place:
     * a massive parapet with a seam of cold light along both faces (`seamed`, the megastructure), a pool
     * rail of one thick tube on far-spaced posts (`tube`, the baths), a stone balustrade of turned
     * balusters between a plinth and a broad handrail (`balustrade`, the grand halls), square timber
     * posts carrying a handrail and a middle rail (`timber`, the sauna and the woods), and a lip of a cave's
     * own rock left standing when the rest was cut away (`rock`, hell; see `hewn.ts`).
     */
    style?:
        | 'railing'
        | 'parapet'
        | 'glass'
        | 'balusters'
        | 'bars'
        | 'seamed'
        | 'tube'
        | 'balustrade'
        | 'timber'
        | 'rock'
        | 'none';
    material?: MaterialKey;
    height?: number;
};

/** Points along a guard from `from` to `to`, at its floor, about `spacing` apart: its posts. */
const railingPieces = (from: Vec2, to: Vec2, floor: Vec2, spacing = 1.1) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.max(1, Math.round(length / spacing));
    return Array.from({ length: count + 1 }, (_, index): Vec3 => {
        const t = index / count;
        return [from[0] + (to[0] - from[0]) * t, floor[0] + (floor[1] - floor[0]) * t, from[1] + (to[1] - from[1]) * t];
    });
};

/**
 * A parapet following a slope, such as a stair's string wall: a band `thickness` thick from below the
 * nosings to `height` above.
 */
const addSlopedParapet = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    [low, high]: Vec2,
    { material, height, thickness }: { material: MaterialKey; height: number; thickness: number },
): void => {
    const [nx, nz] = leftNormal(from, to);
    const half = thickness / 2;
    const edge = (sign: number, drop: number, lift: number): Vec3[] => [
        [from[0] + nx * half * sign, low - drop + lift, from[1] + nz * half * sign],
        [to[0] + nx * half * sign, high - drop + lift, to[1] + nz * half * sign],
    ];
    const { mesh } = context;
    for (const sign of [1, -1])
        mesh.strip(material, edge(sign, 0.45, 0), edge(sign, 0, height), [nx * sign, 0, nz * sign]);
    mesh.strip(material, edge(1, 0, height), edge(-1, 0, height), [0, 1, 0]);
    mesh.strip(material, edge(1, 0.45, 0), edge(-1, 0.45, 0), [0, -1, 0]);
    const span = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const [dx, dz] = [(to[0] - from[0]) / span, (to[1] - from[1]) / span];
    for (const [end, direction] of [
        [0, -1],
        [1, 1],
    ] as const) {
        const corners = [edge(1, 0.45, 0), edge(1, 0, height), edge(-1, 0, height), edge(-1, 0.45, 0)].map(
            (pair) => pair[end],
        ) as Quad;
        mesh.quad(material, corners, [dx * direction, 0, dz * direction]);
    }
};

/** The height a guard of `style` stands to, unless it says otherwise. */
export const guardHeightOf = (style: NonNullable<GuardOptions['style']>): number =>
    style === 'seamed' ? 1.1 : style === 'parapet' || style === 'balustrade' || style === 'rock' ? 1.05 : 1;

/** A beam of `size` (width, depth) from `a` to `b`, along any slope: a handrail, a plinth, a timber rail. */
const addBeam = (context: ChunkContext, material: MaterialKey, a: Vec3, b: Vec3, [width, depth]: Vec2): void => {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const run = Math.hypot(dx, dz);
    const length = Math.hypot(run, dy);
    if (length < 1e-4) return;

    const center: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    context.mesh.orientedBox(material, center, [length, depth, width], [0, Math.atan2(-dz, dx), Math.atan2(dy, run)]);
};

/** A solid parapet, level or sloping; `seamed`, it is thicker and carries a line of light along each face. */
const addParapet = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    floor: Vec2,
    { material, height, seamed }: { material: MaterialKey; height: number; seamed: boolean },
): void => {
    const thickness = seamed ? 0.34 : 0.18;
    if (Math.abs(floor[1] - floor[0]) > 0.01) {
        addSlopedParapet(context, from, to, floor, { material, height, thickness });
    } else {
        const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
        const outline = orientedRect(from, angle, Math.hypot(to[0] - from[0], to[1] - from[1]), thickness);
        context.mesh.prism(material, outline, [floor[0] - 0.02, floor[0] + height]);
    }
    if (!seamed) return;

    const [nx, nz] = leftNormal(from, to);
    const out = thickness / 2 + 0.004;
    for (const sign of [1, -1]) {
        const line = (lift: number): Vec3[] => [
            [from[0] + nx * out * sign, floor[0] + lift, from[1] + nz * out * sign],
            [to[0] + nx * out * sign, floor[1] + lift, to[1] + nz * out * sign],
        ];
        context.mesh.strip('lightSeam', line(height * 0.78), line(height * 0.78 + 0.025), [nx * sign, 0, nz * sign]);
    }
};

/**
 * Boulders of `material` heaped along an edge from `from` to `to` at `floor`, about `height` high: what a
 * lip of rock is where no cave melds it. Sized by hashing where each lies, so heaping them draws nothing.
 */
const addRubble = (context: ChunkContext, from: Vec2, to: Vec2, floor: Vec2, material: MaterialKey, height: number) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.max(1, Math.round(length / 0.55));
    for (let index = 0; index <= count; index++) {
        const t = index / count;
        const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        const roll = (salt: string) => hashUnit(Math.round(x * 100), Math.round(z * 100), salt);
        const radius = 0.28 + roll('rubble') * 0.16;
        const y = floor[0] + (floor[1] - floor[0]) * t;
        context.mesh.ellipsoid(
            material,
            [x, y + height * 0.3, z],
            [radius * 1.2, height * (0.45 + roll('high') * 0.25), radius],
            [roll('tilt') * 0.3 - 0.15, 1, roll('lean') * 0.3 - 0.15],
            roll('spin') * Math.PI,
            7,
        );
    }
};

/**
 * A lip of rock along an edge, thick and running down into what is under it, which a carved cave melds into
 * its own rock; where none does, a heap of boulders along it.
 */
const addRockLip = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    floor: Vec2,
    { material, height }: { material: MaterialKey; height: number },
): void =>
    hewRock(
        context,
        [slabOfRock(from, to, 0.3, [floor[0] - 0.6, floor[1] - 0.6], [floor[0] + height, floor[1] + height])],
        () => addRubble(context, from, to, floor, material, height),
    );

/** Turned balusters between a plinth and a broad handrail, as a palace stair or terrace has. */
const addBalustrade = (context: ChunkContext, posts: readonly Vec3[], height: number, material: MaterialKey) => {
    const lift = (point: Vec3, by: number): Vec3 => [point[0], point[1] + by, point[2]];
    const baluster: Vec2[] = [
        [0.045, 0],
        [0.045, 0.06],
        [0.03, 0.1],
        [0.055, 0.32],
        [0.03, 0.52],
        [0.025, 0.62],
        [0.045, 0.68],
        [0, 0.68],
    ];
    const scale = (height - 0.2) / 0.68;
    const profile = baluster.map(([radius, y]): Vec2 => [radius, y * scale]);
    for (let i = 0; i < posts.length - 1; i++) {
        const [a, b] = [posts[i], posts[i + 1]];
        addBeam(context, material, lift(a, 0.06), lift(b, 0.06), [0.16, 0.12]);
        addBeam(context, material, lift(a, height - 0.04), lift(b, height - 0.04), [0.18, 0.08]);
        const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.3));
        for (let k = 0; k < count; k++) {
            const t = (k + 0.5) / count;
            const at: Vec3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.12, a[2] + (b[2] - a[2]) * t];
            context.mesh.lathe(material, at, profile, 6);
        }
    }
    for (const post of [posts[0], posts[posts.length - 1]])
        context.mesh.box(
            material,
            [post[0] - 0.1, post[1], post[2] - 0.1],
            [post[0] + 0.1, post[1] + height, post[2] + 0.1],
        );
};

/** Square timber posts carrying a broad handrail and a middle rail. */
const addTimberRail = (context: ChunkContext, posts: readonly Vec3[], height: number, material: MaterialKey) => {
    const lift = (point: Vec3, by: number): Vec3 => [point[0], point[1] + by, point[2]];
    for (const [x, y, z] of posts)
        context.mesh.box(material, [x - 0.05, y, z - 0.05], [x + 0.05, y + height + 0.03, z + 0.05]);
    for (let i = 0; i < posts.length - 1; i++) {
        const [a, b] = [posts[i], posts[i + 1]];
        addBeam(context, material, lift(a, height), lift(b, height), [0.11, 0.05]);
        addBeam(context, material, lift(a, height * 0.5), lift(b, height * 0.5), [0.04, 0.09]);
    }
};

/** A pool rail: one thick polished tube on posts set far apart. */
const addTubeRail = (context: ChunkContext, posts: readonly Vec3[], height: number, material: MaterialKey) => {
    for (const [x, y, z] of posts) context.mesh.tube(material, [x, y, z], [x, y + height, z], 0.026, 8, true);
    for (let i = 0; i < posts.length - 1; i++) {
        const [a, b] = [posts[i], posts[i + 1]];
        context.mesh.tube(material, [a[0], a[1] + height, a[2]], [b[0], b[1] + height, b[2]], 0.036, 10, true);
    }
};

/** Thin posts under a top rail, filled with glass, close spindles, horizontal bars or one middle rail. */
const addPostRailing = (
    context: ChunkContext,
    posts: readonly Vec3[],
    {
        style,
        height,
        material,
    }: { style: 'railing' | 'glass' | 'balusters' | 'bars'; height: number; material: MaterialKey },
) => {
    const rail = (lift: number, radius: number, slot: MaterialKey) => {
        for (let i = 0; i < posts.length - 1; i++) {
            const [a, b] = [posts[i], posts[i + 1]];
            context.mesh.tube(slot, [a[0], a[1] + lift, a[2]], [b[0], b[1] + lift, b[2]], radius, 6);
        }
    };
    for (const [x, y, z] of posts) context.mesh.tube(material, [x, y, z], [x, y + height, z], 0.022, 6);
    rail(height, 0.028, material);
    if (style === 'glass') {
        for (let i = 0; i < posts.length - 1; i++) {
            const [a, b] = [posts[i], posts[i + 1]];
            const quad: [Vec3, Vec3, Vec3, Vec3] = [
                [a[0], a[1] + 0.08, a[2]],
                [b[0], b[1] + 0.08, b[2]],
                [b[0], b[1] + height - 0.06, b[2]],
                [a[0], a[1] + height - 0.06, a[2]],
            ];
            const normal = leftNormal([a[0], a[2]], [b[0], b[2]]);
            context.mesh.quad('glass', quad, [normal[0], 0, normal[1]]);
            context.mesh.quad('glass', quad, [-normal[0], 0, -normal[1]]);
        }
    } else if (style === 'balusters') {
        rail(0.08, 0.02, material);
        for (let i = 0; i < posts.length - 1; i++) {
            const [a, b] = [posts[i], posts[i + 1]];
            const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.13));
            for (let k = 1; k < count; k++) {
                const t = k / count;
                const [x, y, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
                context.mesh.tube(material, [x, y + 0.08, z], [x, y + height, z], 0.013, 5);
            }
        }
    } else if (style === 'bars') {
        for (const share of [0.22, 0.44, 0.66, 0.86]) rail(height * share, 0.012, material);
    } else {
        rail(height * 0.5, 0.015, material);
    }
};

/** Whether a guard is a mass in itself, such as a parapet, rather than a rail on posts. */
export const isMassive = (style: GuardOptions['style']): boolean =>
    style === 'parapet' || style === 'seamed' || style === 'balustrade' || style === 'rock';

/**
 * The material of the handrail that goes on a wall where `guard` would otherwise stand before it: none where
 * the guard is massive or unseen, since the wall itself is all such a place asks.
 */
export const wallRailOf = (guard: GuardOptions): MaterialKey | undefined =>
    guard.style === 'none' || isMassive(guard.style) ? undefined : (guard.material ?? 'metalDark');

const guardVisual = (context: ChunkContext, from: Vec2, to: Vec2, floor: Vec2, options: GuardOptions) => {
    const style = options.style ?? 'railing';
    const height = options.height ?? guardHeightOf(style);
    const material = options.material ?? (isMassive(style) ? 'concrete' : 'metalDark');
    switch (style) {
        case 'none':
            return;
        case 'rock':
            return addRockLip(context, from, to, floor, { material, height });
        case 'parapet':
        case 'seamed':
            return addParapet(context, from, to, floor, { material, height, seamed: style === 'seamed' });
        case 'balustrade':
            return addBalustrade(context, railingPieces(from, to, floor, 2.4), height, material);
        case 'timber':
            return addTimberRail(context, railingPieces(from, to, floor), height, material);
        case 'tube':
            return addTubeRail(context, railingPieces(from, to, floor, 1.6), height, material);
        default:
            return addPostRailing(context, railingPieces(from, to, floor), { style, height, material });
    }
};

/**
 * The guard asked for, or where it names neither a style nor a material, the guard of the room's stairs: so a
 * bridge or a pool's edge left to the builder is railed in its place's own way, as its stairs and balconies are.
 */
export const guardFor = (context: ChunkContext, options: GuardOptions): GuardOptions =>
    options.style || options.material
        ? options
        : { ...stairLookFor(context).guard, ...(options.height ? { height: options.height } : {}) };

/**
 * Stops anyone walking on a floor at `floor` (or sloping from `floor[0]` to `floor[1]`) from stepping off
 * the edge `from`–`to`, while bodies well below or above pass. Shown as a railing, parapet or glass.
 */
export const addEdgeGuard = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    floor: number | Vec2,
    asked: GuardOptions = {},
): void => {
    const options = guardFor(context, asked);
    const heights: Vec2 = typeof floor === 'number' ? [floor, floor] : floor;
    const pieces = railingPieces(from, to, heights);
    for (let i = 0; i < pieces.length - 1; i++) {
        const [a, b] = [pieces[i], pieces[i + 1]];
        context.addSegmentCollider([a[0], a[2]], [b[0], b[2]], 0.06, {
            bottom: Math.min(a[1], b[1]) - 0.1,
            top: Math.max(a[1], b[1]) + 1.1,
        });
    }
    guardVisual(context, from, to, heights, options);
    const style = options.style ?? 'railing';
    if (style !== 'none' && heights[0] === heights[1])
        context.addRail(from, to, heights[0], options.height ?? guardHeightOf(style));
};

export type SlabOptions = {
    thickness?: number;
    /**
     * Left in the rock of a cave rather than built: the cave melds it into its own rock, and a level top is
     * laid over it to walk on (see `hewn.ts`).
     */
    hewn?: boolean;
    material?: MaterialKey;
    sideMaterial?: MaterialKey;
    /** The soffit seen from below, when it differs from the sides. */
    underside?: MaterialKey;
    /** Guards every edge but those listed in `openEdges` (edge `i` runs from corner `i` to the next). */
    guard?: GuardOptions | false;
    openEdges?: readonly number[];
};

/**
 * A walkable slab of any outline with its top at `top`: a landing, a bridge, a floating terrace. Bodies
 * below walk under it wherever it clears their heads; below that it stops them.
 */
export const addSlab = (
    context: ChunkContext,
    outline: readonly Vec2[],
    top: number,
    options: SlabOptions = {},
): void => {
    const thickness = options.thickness ?? 0.35;
    const material = options.material ?? 'concrete';
    const sides = options.sideMaterial ?? material;
    // A slab laid in a frame is built where the frame puts it, never left to the cave.
    const hewn = options.hewn === true && !context.mesh.framed;
    const build = () => {
        context.mesh.prism(material, outline, [top - thickness, top], {
            sides,
            hidden: hewn ? ['bottom', 'top'] : ['bottom'],
        });
        context.mesh.polygon(options.underside ?? sides, outline, top - thickness, 'down');
    };
    if (hewn) {
        hewRock(context, [prismOfRock(outline, [top - thickness, top - 0.03])], build);
        context.mesh.polygon(material, outline, top, 'up');
        context.hewn.air.push(airOverFloor(outline, top));
    } else {
        build();
    }
    context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, top, z]));
    context.addPolygonCollider(outline, { bottom: top - thickness, top: top - 0.02 });
    if (top - thickness < 2.3) context.placement.reserve(expandRect(boundsOf(outline), 0.3));
    if (options.guard === false) return;
    const open = new Set(options.openEdges ?? []);
    for (let i = 0; i < outline.length; i++) {
        if (!open.has(i)) addEdgeGuard(context, outline[i], outline[(i + 1) % outline.length], top, options.guard);
    }
};

export type ShaftOptions = {
    depth: number;
    wall?: MaterialKey;
    floor?: MaterialKey;
    /**
     * A doorway at the foot of the wall facing `side`, `span` along that wall as the chunk's edge on that
     * side counts it, `height` tall.
     */
    doorway?: { side: Side; span: Vec2; height: number };
    /** Whether its walls are built by whoever asked for it, all but those the doorway is cut in. */
    unwalled?: true;
};

/** Where `span` falls along segment `a`–`b`, as fractions of its length, lowest first. */
const fractionsAlong = (a: Vec2, b: Vec2, side: Side, span: Vec2): Vec2 => {
    const axis = side === 'n' || side === 's' ? 0 : 1;
    const [from, to] = span.map((at) => (at - a[axis]) / (b[axis] - a[axis]));
    return [Math.max(0, Math.min(from, to)), Math.min(1, Math.max(from, to))];
};

const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Whether segment `a`–`b` of an outline round `center` lies on its `side`. */
const facesSide = (a: Vec2, b: Vec2, center: Vec2, side: Side): boolean => {
    const [axis, sign] = { n: [1, -1], s: [1, 1], w: [0, -1], e: [0, 1] }[side];
    return (a[axis] - center[axis]) * sign > 1e-6 && (b[axis] - center[axis]) * sign > 1e-6;
};

/** The part of the wall from corner `index` of a shaft's `shape` to the next that its doorway takes, as fractions of it. */
export const doorwayCut = (
    shape: readonly Vec2[],
    index: number,
    { side, span }: Pick<NonNullable<ShaftOptions['doorway']>, 'side' | 'span'>,
): Vec2 | undefined => {
    const [a, b] = [shape[index], shape[(index + 1) % shape.length]];
    const center: Vec2 = [
        shape.reduce((sum, point) => sum + point[0], 0) / shape.length,
        shape.reduce((sum, point) => sum + point[1], 0) / shape.length,
    ];
    const cut = facesSide(a, b, center, side) ? fractionsAlong(a, b, side, span) : undefined;
    return cut && cut[1] > cut[0] ? cut : undefined;
};

/**
 * The walls of a shaft `depth` deep round `shape` and the colliders behind them along `rim`, the wall
 * facing the doorway's side cut round it.
 */
const addShaftWalls = (
    context: ChunkContext,
    [shape, rim]: [Vec2[], Vec2[]],
    {
        depth,
        wall,
        doorway,
        smooth,
        unwalled,
    }: Pick<ShaftOptions, 'depth' | 'doorway' | 'unwalled'> & { wall: MaterialKey; smooth: boolean },
): void => {
    const inward = signedArea(shape) > 0 ? 1 : -1;
    const span = { bottom: -depth - 1, top: -0.02 };
    if (!doorway) {
        if (!unwalled) context.mesh.wall(wall, shape, [-depth, 0], inward, { closed: true, smooth });
        for (let i = 0; i < rim.length; i++) context.addSegmentCollider(rim[i], rim[(i + 1) % rim.length], 0.06, span);
        return;
    }
    const top = -depth + doorway.height;
    shape.forEach((a, index) => {
        const b = shape[(index + 1) % shape.length];
        const [rimA, rimB] = [rim[index], rim[(index + 1) % shape.length]];
        const cut = doorwayCut(shape, index, doorway);
        const pieces: [Vec2, number][] = cut
            ? [
                  [[0, cut[0]], -depth],
                  [cut, top],
                  [[cut[1], 1], -depth],
              ]
            : [[[0, 1], -depth]];
        for (const [[from, to], bottom] of pieces) {
            if (to - from < 1e-4) continue;
            if (cut || !unwalled) context.mesh.wall(wall, [lerp2(a, b, from), lerp2(a, b, to)], [bottom, 0], inward);
            context.addSegmentCollider(lerp2(rimA, rimB, from), lerp2(rimA, rimB, to), 0.06, {
                ...span,
                bottom: bottom === -depth ? span.bottom : bottom,
            });
        }
    });
};

/**
 * A sheer drop: the floor opens over `outline` (a rect, or any outline inside `rect`) and its walls fall
 * `depth` metres to a floor far below. The walls stop only those down in the shaft; guard its rim
 * yourself, leaving gaps where bridges and stairs meet it.
 */
export const addShaft = (context: ChunkContext, rect: Rect, options: ShaftOptions, outline?: readonly Vec2[]): void => {
    const { depth } = options;
    const wall = options.wall ?? 'concrete';
    const floor = options.floor ?? 'concrete';
    const shape: Vec2[] = outline
        ? [...outline]
        : [
              [rect.x0, rect.z0],
              [rect.x1, rect.z0],
              [rect.x1, rect.z1],
              [rect.x0, rect.z1],
          ];
    context.floorHoles.push(rect);
    context.flatten(expandRect(rect, 1));
    context.placement.reserve(expandRect(rect, 0.4));
    if (outline) {
        context.mesh.polygon(
            context.info.zone.materials.floor,
            [
                [rect.x0, rect.z0],
                [rect.x1, rect.z0],
                [rect.x1, rect.z1],
                [rect.x0, rect.z1],
            ],
            0,
            'up',
            [shape],
        );
    }
    const inward = signedArea(shape) > 0 ? 1 : -1;
    const rim = offsetPath(shape, -inward * 0.06, true);
    addShaftWalls(context, [shape, rim], {
        depth,
        wall,
        doorway: options.doorway,
        smooth: !!outline,
        unwalled: options.unwalled,
    });
    context.mesh.polygon(floor, shape, -depth);
    context.addFloorPolygon(shape.map(([x, z]): Vec3 => [x, -depth, z]));
};

/** The parts of `[start, end]` outside every gap. */
const outsideGaps = ([start, end]: Vec2, gaps: readonly Vec2[]): Vec2[] => {
    const pieces: Vec2[] = [];
    let cursor = start;
    for (const [from, to] of [...gaps].sort((a, b) => a[0] - b[0])) {
        if (to <= cursor || from >= end) continue;
        if (from > cursor) pieces.push([cursor, from]);
        cursor = Math.max(cursor, to);
    }
    if (cursor < end) pieces.push([cursor, end]);
    return pieces.filter(([from, to]) => to - from > 0.05);
};

/**
 * Guards along a whole path at `floor` height, such as the rim of a shaft, except over `gaps`: ranges of
 * distance along the path where bridges and stairs meet it.
 */
export const addPathGuard = (
    context: ChunkContext,
    path: readonly Vec2[],
    floor: number,
    options: GuardOptions & { closed?: boolean; gaps?: readonly Vec2[] } = {},
): void => {
    const points = options.closed ? [...path, path[0]] : path;
    let distance = 0;
    for (let i = 0; i < points.length - 1; i++) {
        const [a, b] = [points[i], points[i + 1]];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const at = (along: number): Vec2 => {
            const t = (along - distance) / length;
            return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        };
        for (const [from, to] of outsideGaps([distance, distance + length], options.gaps ?? []))
            addEdgeGuard(context, at(from), at(to), floor, options);
        distance += length;
    }
};
