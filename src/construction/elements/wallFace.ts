import { materialCatalog } from '../../materials/materialCatalog';
import { spanOf } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { straightSpan } from '../perimeter';
import { planCorners, wallHeadOf } from '../softening';
import { edgeArch, edgeOpeningLevel, edgeOpeningTop, edgeWallHeight } from '../walls';

/**
 * The faces of a finished room's walls, its edge walls and its own partitions alike, and where on them
 * there is room for something flat. What is free is read off what the room has really drawn, so nothing lands
 * behind a locker, over a board or on a pane of glass, whatever put it there.
 */

/** A stretch of a face, `x` along it and `y` up it, taken by something that begins `off` metres out from it. */
type Block = { x: Vec2; y: Vec2; off: number };

/** A triangle of a wall's own surface: its three corners on the face. */
type Backing = readonly [Vec2, Vec2, Vec2];

/** One face of a wall, met from the room: x runs along it from its left end, y up from the floor. */
export type WallFace = {
    /** The edge the wall stands on; none for a wall inside the chunk. */
    side?: Side;
    normal: Vec2;
    /** The foot of its left end, in chunk coordinates. */
    origin: Vec2;
    width: number;
    top: number;
    /** Where it runs straight, clear of rounded corners. */
    straight: Vec2;
    /** What stands before it, hangs on it or opens through it. */
    blocks: Block[];
    /** The surface it shows. An edge wall has none yet, since it goes up after the room. */
    backing?: Backing[];
};

/** Room for something flat on a face: its middle, its foot and its size. */
export type WallSpot = { face: WallFace; x: number; bottom: number; width: number; height: number };

/** What begins no further than this from a wall lies on it; past it, water would run down behind. */
const flush = 0.04;

/** Everything between these distances from a wall hides it. */
const nearest = 0.012;
const furthest = 0.5;

/** Bare wall left round whatever goes up. */
const margin = 0.06;

/** The most walls of its own a room is searched for. */
const mostInner = 14;

/** Shorter walls, such as the cheek of a niche, take nothing. */
const shortestWall = 1.2;

/** How wide a cell of floor the search for floor in reach steps by. */
const cell = 0.4;

/** How many steps nearer the way on one end of an arrow must be than the other, of the four or five along it. */
const plainlyAlong = 3;

const overlaps = (a: Vec2, b: Vec2): boolean => a[0] < b[1] && b[0] < a[1];

/** The way along a face to the right, met from the room. */
const rightOf = ([nx, nz]: Vec2): Vec2 => [nz, -nx];

const pointOn = ({ origin, normal }: WallFace, x: number, out: number): Vec2 => {
    const right = rightOf(normal);
    return [origin[0] + right[0] * x + normal[0] * out, origin[1] + right[1] * x + normal[1] * out];
};

/** The frame of something hung with its middle at `x`: its own x along the wall, z out of it. */
export const placementOn = (face: WallFace, x: number): PropPlacement => ({
    position: pointOn(face, x, 0),
    turns: face.normal[1] > 0 ? 0 : face.normal[0] > 0 ? 1 : face.normal[1] < 0 ? 2 : 3,
});

/** Metres along an edge wall from its lower coordinate, for `x` along its face; and the way back. */
export const alongEdge = (side: Side, x: number, size: number): number => (side === 'n' || side === 'e' ? x : size - x);

const middleOf = ([column, row]: Vec2): Vec2 => [(column + 0.5) * cell, (row + 0.5) * cell];

/**
 * How far every place on the open floor is on foot from the openings at `from`, in steps of a cell, for
 * someone standing at eye level. None where nobody gets to.
 */
const stepsFrom = (context: ChunkContext, from: readonly Side[]): ((point: Vec2) => number | undefined) => {
    const count = Math.ceil(context.size / cell);
    const steps = new Map<number, number>();
    const queue: Vec2[] = [];
    /** Steps into a cell from `came`, the middle of the last one, unless something solid lies between the two. */
    const visit = (column: number, row: number, step: number, [cameX, cameZ]: Vec2) => {
        const key = row * count + column;
        if (column < 0 || row < 0 || column >= count || row >= count || steps.has(key)) return;

        const [x, z] = middleOf([column, row]);
        const way = expandRect(rectOf(cameX, cameZ, x, z), 0.1);
        if (context.isSolidWithin(way, [1, 1.6])) return;

        steps.set(key, step);
        queue.push([column, row]);
    };
    for (const side of from) {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) continue;

        for (let along = span[0] + cell / 2; along < span[1]; along += cell) {
            const [x, , z] = wallFacePoint(side, along, 0, 0.1);
            const first: Vec2 = [Math.floor(x / cell), Math.floor(z / cell)];
            visit(...first, 0, middleOf(first));
        }
    }
    // The queue grows as it is read, nearest places first.
    for (const [column, row] of queue) {
        const next = (steps.get(row * count + column) ?? 0) + 1;
        const here = middleOf([column, row]);
        visit(column + 1, row, next, here);
        visit(column - 1, row, next, here);
        visit(column, row + 1, next, here);
        visit(column, row - 1, next, here);
    }
    return ([x, z]) => steps.get(Math.floor(z / cell) * count + Math.floor(x / cell));
};

const edgeFace = (context: ChunkContext, side: Side, straight: Vec2, top: number): WallFace | undefined => {
    const { size } = context;
    const { shape } = context.info.edges[side];
    if (shape.kind === 'open') return undefined;

    const [nx, , nz] = wallFaceNormal(side);
    const [x, , z] = wallFacePoint(side, alongEdge(side, 0, size), 0);
    const onFace = ([from, to]: Vec2): Vec2 => spanOf(alongEdge(side, from, size), alongEdge(side, to, size));
    const blocks = context
        .mountsOn(side)
        .map(({ along, heights }): Block => ({ x: onFace(along), y: heights, off: 0 }));
    const span = openSpanOf(shape);
    if (span) {
        const crown = edgeArch(context, side)?.crown ?? edgeOpeningTop(context, side);
        blocks.push({
            x: onFace([span[0] - 0.25, span[1] + 0.25]),
            y: [edgeOpeningLevel(context, side) - 0.2, crown + 0.25],
            off: 0,
        });
    }
    return {
        side,
        normal: [nx, nz],
        origin: [x, z],
        width: size,
        top: Math.min(top, edgeWallHeight(context, side)),
        straight: onFace(straight),
        blocks,
    };
};

/** The four faces of a wall standing on `rect`, less those too short to take anything. */
const facesOf = ({ x0, z0, x1, z1 }: Rect, top: number): WallFace[] => {
    const face = (normal: Vec2, origin: Vec2, width: number): WallFace => ({
        normal,
        origin,
        width,
        top,
        straight: [0, width],
        blocks: [],
        backing: [],
    });
    return [
        face([0, -1], [x1, z0], x1 - x0),
        face([0, 1], [x0, z1], x1 - x0),
        face([-1, 0], [x0, z0], z1 - z0),
        face([1, 0], [x1, z1], z1 - z0),
    ].filter(({ width }) => width >= shortestWall);
};

/** The room's own walls: its partitions and, out of doors, the blocks of buildings standing in it. */
const innerWalls = (context: ChunkContext): Rect[] =>
    context.solidWalls.filter(
        ({ x0, z0, x1, z1, wall }) => wall || (context.isOutdoor && Math.max(x1 - x0, z1 - z0) > 3),
    );

/**
 * A range of chunk coordinates seen from a face, which looks along one of the two axes: how far out of it, or
 * how far to the right along it, the range lies.
 */
const seenAlong = (direction: number, from: number, range: Vec2): Vec2 => [
    nearAlong(direction, from, range),
    farAlong(direction, from, range),
];

const nearAlong = (direction: number, from: number, [low, high]: Vec2): number =>
    direction > 0 ? low - from : from - high;

const farAlong = (direction: number, from: number, [low, high]: Vec2): number =>
    direction > 0 ? high - from : from - low;

/**
 * A range widened to whole steps of 5 cm: a curve is cut into fewer flats at a lower quality, and what it
 * leaves free must be the same at any.
 */
const coarsely = ([low, high]: Vec2): Vec2 => [Math.floor(low * 20 + 0.1) / 20, Math.ceil(high * 20 - 0.1) / 20];

/** Tells `span` how far the triangle whose corners begin at `start` reaches along `axis`. */
const reachInto = (span: Vec2, positions: readonly number[], start: number, axis: number): Vec2 => {
    const a = positions[start + axis];
    const b = positions[start + 3 + axis];
    const c = positions[start + 6 + axis];
    span[0] = Math.min(a, b, c);
    span[1] = Math.max(a, b, c);
    return span;
};

/** Reads what the room has drawn on and before each face into its blocks and its backing. */
const readDrawing = (context: ChunkContext, faces: readonly WallFace[]): void => {
    const read = faces.map((face) => ({ face, right: rightOf(face.normal) }));
    /** The triangle's reach along x and along z, told again for each, since a room has a hundred thousand. */
    const spans: [Vec2, Vec2] = [
        [0, 0],
        [0, 0],
    ];
    context.mesh.eachTriangle((positions, start, material) => {
        reachInto(spans[0], positions, start, 0);
        reachInto(spans[1], positions, start, 2);
        for (let index = 0; index < read.length; index++) {
            const { face, right } = read[index];
            const across = face.normal[0] ? 0 : 1;
            const near = nearAlong(face.normal[across], face.origin[across], spans[across]);
            const far = farAlong(face.normal[across], face.origin[across], spans[across]);
            if (far < -nearest || near > furthest) continue;

            const along = across ? 0 : 1;
            const x = seenAlong(right[along], face.origin[along], spans[along]);
            if (x[1] < 0 || x[0] > face.width) continue;

            if (far > nearest)
                face.blocks.push({
                    x: coarsely(x),
                    y: coarsely(reachInto([0, 0], positions, start, 1)),
                    off: Math.max(near, 0),
                });
            else if (near > -nearest && face.backing && materialCatalog[material].kind === 'standard') {
                const corner = (index: number): Vec2 => {
                    const place = positions[start + index * 3 + (along ? 2 : 0)] - face.origin[along];
                    return [place * right[along], positions[start + index * 3 + 1]];
                };
                face.backing.push([corner(0), corner(1), corner(2)]);
            }
        }
    });
};

const cross = (a: Vec2, b: Vec2, [x, y]: Vec2): number => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

const isBacked = ({ backing }: WallFace, point: Vec2): boolean =>
    !backing ||
    backing.some(([a, b, c]) => {
        const [p, q, r] = [cross(a, b, point), cross(b, c, point), cross(c, a, point)];
        return (p >= -1e-6 && q >= -1e-6 && r >= -1e-6) || (p <= 1e-6 && q <= 1e-6 && r <= 1e-6);
    });

/** Points from one end of a range to the other, no further than `step` apart. */
const spread = ([from, to]: Vec2, step = 0.3): number[] => {
    const count = Math.max(1, Math.ceil((to - from) / step));
    return Array.from({ length: count + 1 }, (_, index) => from + ((to - from) * index) / count);
};

/** The walls of a room as built so far, for whatever is worked on them last. */
export type WallFaces = {
    faces: readonly WallFace[];
    /** Whether the stretch `x` along `face` is bare between the heights `y`, with floor in reach before it. */
    isFree: (face: WallFace, x: Vec2, y: Vec2) => boolean;
    /** Whether the stretch is wall with nothing on it, whatever stands before it and whoever can get there. */
    isBare: (face: WallFace, x: Vec2, y: Vec2) => boolean;
    /** Takes a stretch, so nothing else goes up there. */
    take: (face: WallFace, x: Vec2, y: Vec2) => void;
    /**
     * Which way along `face` from `x` the way on to the exit goes on foot, round every wall between: right (`1`)
     * or left (`-1`). None where it is not known or leads away from the wall: then **draw no arrow**.
     */
    wayOn: (face: WallFace, x: number) => 1 | -1 | undefined;
};

/** Finds the faces of the walls of a room furnished in full, before its shell goes up. */
export const wallFacesOf = (context: ChunkContext, random: SeededRandom): WallFaces => {
    const corners = planCorners(context);
    const top = Math.min(wallHeadOf(context).springing, context.headroom) - 0.05;
    const stepsIn = stepsFrom(context, sides);
    // The second look finds the floor past a cabinet with bare wall over it.
    const meetsFloor = (face: WallFace, x: number) =>
        [0.45, 0.9].some((out) => stepsIn(pointOn(face, x, out)) !== undefined);
    // An edge wall dressed as the front of a building when it goes up takes nothing before it, but for the
    // backs of the alleys, whose dressing begins over the doors.
    const { facade } = context.info.zone.form ?? {};
    const edgeTop = facade === 'backs' ? 2.3 : facade ? 0 : top;
    const edges = edgeTop
        ? sides.flatMap((side) => edgeFace(context, side, straightSpan(corners, side), edgeTop) ?? [])
        : [];
    const inner = innerWalls(context)
        .flatMap((rect) => facesOf(rect, context.isOutdoor ? 4 : top))
        .filter((face) => [0.25, 0.5, 0.75].some((share) => meetsFloor(face, face.width * share)));
    const faces = [...edges, ...random.shuffle(inner).slice(0, mostInner)];
    readDrawing(context, faces);

    const isWall = (face: WallFace, x: Vec2, y: Vec2): boolean => {
        const heights = spread(y);
        return spread(x).every((along) => heights.every((height) => isBacked(face, [along, height])));
    };
    /** Whether the stretch lies on the face, clear of everything that begins less than `off` metres out. */
    const isClearTo = (off: number, face: WallFace, x: Vec2, y: Vec2): boolean =>
        y[1] <= face.top &&
        x[0] >= 0 &&
        x[1] <= face.width &&
        !face.blocks.some((block) => block.off < off && overlaps(block.x, x) && overlaps(block.y, y));
    const isFree = (face: WallFace, x: Vec2, y: Vec2): boolean =>
        isClearTo(Number.POSITIVE_INFINITY, face, x, y) &&
        spread([x[0] + 0.05, x[1] - 0.05], 0.8).every((along) => meetsFloor(face, along)) &&
        isWall(face, x, y);
    const isBare = (face: WallFace, x: Vec2, y: Vec2): boolean => isClearTo(flush, face, x, y) && isWall(face, x, y);
    const take = (face: WallFace, x: Vec2, y: Vec2): void => {
        face.blocks.push({ x, y, off: 0 });
        if (face.side)
            context.mountOnWall(
                face.side,
                spanOf(alongEdge(face.side, x[0], context.size), alongEdge(face.side, x[1], context.size)),
                y,
            );
    };
    const { onward } = context.info;
    const stepsOn = onward && stepsFrom(context, [onward]);
    const wayOn = (face: WallFace, x: number): 1 | -1 | undefined => {
        const [left, right] = [-1, 1].map((side) => stepsOn?.(pointOn(face, x + side * 0.9, 0.45)));
        if (left === undefined || right === undefined || Math.abs(left - right) < plainlyAlong) return undefined;

        return right < left ? 1 : -1;
    };
    return { faces, isFree, isBare, take, wayOn };
};

/** Bare wall for something `width` by `height`, its foot somewhere in `bottom`, and takes it. */
export const takeSpot = (
    { faces, isFree, take }: WallFaces,
    random: SeededRandom,
    [width, height]: Vec2,
    bottom: Vec2,
    suits: (spot: WallSpot) => boolean = () => true,
): WallSpot | undefined => {
    const wide = faces.filter(({ straight: [from, to], top }) => to - from > width && top > bottom[0] + height);
    if (!wide.length) return undefined;

    for (let attempt = 0; attempt < 30; attempt++) {
        const face = random.pick(wide);
        const x = random.range(face.straight[0] + width / 2, face.straight[1] - width / 2);
        const foot = random.range(bottom[0], Math.max(bottom[0], Math.min(bottom[1], face.top - height)));
        const spot = { face, x, bottom: foot, width, height };
        const across: Vec2 = [x - width / 2 - margin, x + width / 2 + margin];
        const up: Vec2 = [foot - margin, foot + height + margin];
        if (!isFree(face, across, up) || !suits(spot)) continue;

        take(face, across, up);
        return spot;
    }
    return undefined;
};

/** The bare stretches of `face` between the heights `y`, each at least `least` long, from left to right. */
export const freeStretches = ({ isFree }: WallFaces, whole: WallFace, y: Vec2, least: number): Vec2[] => {
    const face = { ...whole, blocks: whole.blocks.filter((block) => overlaps(block.y, y)) };
    const step = 0.1;
    const stretches: Vec2[] = [];
    let from: number | undefined;
    for (let x = 0; x < face.width + step / 2; x += step) {
        const free = x + step <= face.width + 1e-6 && isFree(face, [x, x + step], y);
        if (free) from ??= x;
        else if (from !== undefined) {
            if (x - from >= least) stretches.push([from, x]);
            from = undefined;
        }
    }
    return stretches;
};
