import { endsInRail } from '../../design/cliffs';
import { planDoor } from '../../design/doors';
import { finishedZone } from '../../design/finishes';
import { frontOn } from '../../design/fronts';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceToSegment } from '../../shared/geometry';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { mergeRuns } from '../../shared/rect';
import type { ChunkInfo } from '../../types/chunk';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type ChunkRecord, type EdgeShape, type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { addFern, addTree } from '../props/forestProps';
import { type Field, smoothMin, valueNoise } from '../sculpt/sdf';
import { meshField } from '../sculpt/surfaceNets';
import { distanceToPath } from './caveHollow';
import { clearanceFrom, type Keepout } from './rock';

/**
 * Crags: living rock standing out of open land in place of walls. Along every closed edge between two chunks a
 * ridge rises, split by a cleft or pierced by an arch where the edge has a gap; stacks stand where four open
 * edges meet; and a room may fill itself with rock round its ways, as a gorge does, and tunnel through it.
 *
 * The rock is one distance field over the world, meshed on a lattice set in world space. Each ridge is shaped
 * from its edge alone, and a chunk knows the edges that meet it at its corners (`GroundInfo.corners`), so the
 * chunks either side of a border raise the same rock and each draws its own half.
 */

/**
 * A way under the rock: `half` metres either side of `points` at the ground, `roof` high over its middle. A `low` one is
 * passed crouched: it stops only whoever stands upright.
 */
export type Tunnel = { points: readonly Vec2[]; half: number; roof: number; low?: true };

/** A stack of rock of its own, `radius` round at the ground. */
export type Stack = { center: Vec2; radius: number; height: number };

/** Rock over the whole room, save round its ways. */
export type CragMass = {
    /** What stays open to the sky. */
    ways: readonly Keepout[];
    /** How high the rock stands where it rises from a way, and the most it reaches further back, in metres. */
    heights: Vec2;
    /** How much higher it gets for every metre back from the way. */
    rise: number;
    /** Whether the room beyond an open side is filled with rock alike, so that the way between them runs on unbroken. */
    joins?: (neighbor: ChunkRecord) => boolean;
    /** Where the way crosses a joined side, `along` it, and how far the rock stands back either side. */
    crossing?: (side: Side) => number;
    /** The sides the rock runs right up against, broken off before an open one, so that nobody gets by behind it. */
    against?: readonly Side[];
};

export type CragOptions = {
    mass?: CragMass;
    tunnels?: readonly Tunnel[];
    stacks?: readonly Stack[];
    /** How many cells of the lattice the rock is meshed on lie across the chunk, where the usual number is too coarse for it. */
    across?: number;
};

/** The rock raised in a chunk, for whatever stands on it. */
export type Crags = {
    /** Whether rock stands at a point, at body height over the ground. */
    blocksAt: (point: Vec2) => boolean;
    /** The highest the rock reaches over a point, from the floor plane, if any stands there. */
    topAt: (point: Vec2) => number | undefined;
    /** How high the rock hangs over the ground at a point under it, if it does. */
    roofAt: (point: Vec2) => number | undefined;
};

/** The odds that a gap between two ridges is an arch of rock instead of a cleft open to the sky. */
const archOdds = 0.45;
/** The odds of a stack where four open edges of the woods meet, and its sizes in metres. */
const stackOdds = 0.3;
const stackRadius: Vec2 = [0.9, 1.8];
const stackHeight: Vec2 = [2.5, 11];
/** In the sea they are few, and tall enough to stand out of it: low ones set about its bed would look laid there. */
const seaStacks = { odds: 0.09, radius: [1.6, 3], height: [6, 13] } as const satisfies {
    odds: number;
    radius: Vec2;
    height: Vec2;
};
/** Half the thickness of a ridge at the ground. */
const ridgeRadius: Vec2 = [1.35, 2.2];
/** However the rock is worn, a ridge is at least this thick either side of its edge, so nobody slips through. */
const ridgeCore = 0.45;
/** How far a face leans back for every metre it rises. */
const lean = 0.09;
/** Metres in from an open side over which a room's own rock gives way to the ground beyond. */
const borderFade = 2.8;

/**
 * Whether a room stands among crags: open land of a zone that has them. Terraces climb along the walls of their
 * room, which stay walls.
 */
export const standsInCrags = ({ zone, finish, archetype }: ChunkRecord): boolean =>
    !!finishedZone(zones[zone], finish).form?.crags && archetype !== 'terraces';

/** A ridge or a stack in chunk coordinates. Its crown sinks to `ends` of its height at either end. */
type Ridge = { from: Vec2; to: Vec2; radius: number; height: number; ends: Vec2 };

/** An edge near the chunk, in chunk coordinates. */
type NearEdge = {
    key: string;
    from: Vec2;
    to: Vec2;
    shape: EdgeShape;
    between: readonly [ChunkRecord, ChunkRecord];
    /** For the chunk's own edges, the side it is on. */
    side?: Side;
};

const { chunkSize: size, wallHalfThickness } = worldConfig;

const sideEnds: Record<Side, [Vec2, Vec2]> = {
    n: [
        [0, 0],
        [size, 0],
    ],
    s: [
        [0, size],
        [size, size],
    ],
    w: [
        [0, 0],
        [0, size],
    ],
    e: [
        [size, 0],
        [size, size],
    ],
};

const nearEdges = (info: ChunkInfo): NearEdge[] => {
    const [ox, oz] = [info.coordinates.x * size, info.coordinates.z * size];
    const own = sides.map((side): NearEdge => {
        const { key, shape, neighbor } = info.edges[side];
        const [from, to] = sideEnds[side];
        return { key, from, to, shape, between: [info.record, neighbor], side };
    });
    const beyond = (info.ground?.corners ?? []).map(
        ({ key, from, to, shape, between }): NearEdge => ({
            key,
            from: [from[0] - ox, from[1] - oz],
            to: [to[0] - ox, to[1] - oz],
            shape,
            between,
        }),
    );
    // Always in the same order, since where three ridges meet the blend between them depends on it.
    return [...own, ...beyond].sort((a, b) => (a.key < b.key ? -1 : 1));
};

const within = ([low, high]: Vec2, t: number): number => low + (high - low) * t;

const touches = (edge: NearEdge, [x, z]: Vec2): boolean =>
    [edge.from, edge.to].some((end) => Math.hypot(end[0] - x, end[1] - z) < 0.01);

/**
 * How high a ridge stands at the corner it ends at, as a share of its height: all of it where another ridge
 * takes over, less where it runs out into the open woods, and little by a place without crags, which would
 * otherwise see it cut off flat.
 */
const endShare = (seed: number, edge: NearEdge, corner: Vec2, edges: readonly NearEdge[]): number => {
    const others = edges.filter((other) => other !== edge && touches(other, corner));
    // Only the corners of the chunk itself have all their edges known, and the others lie too far off to show.
    if (others.length < 3) return 1;
    if (others.some(({ shape, between }) => shape.kind === 'open' && !between.every(standsInCrags))) return 0.16;
    return others.some((other) => other.shape.kind !== 'open' && !isRailed(seed, other)) ? 0.85 : 0.4;
};

/** Whether a door hangs in an edge: then a wall stands round it, and the rock stands back. */
const hasDoor = (seed: number, { key, shape, between: [a, b] }: NearEdge): boolean =>
    shape.kind === 'door' && !!planDoor(seed, key, a.zone, b.zone);

/** Whether a building shows its front along an edge, and no rock stands before it. */
const showsFront = ({ between: [a, b] }: NearEdge): boolean => !!(frontOn(a.zone, b.zone) ?? frontOn(b.zone, a.zone));

/** Whether a terrace ends in a railing along an edge, and no rock stands there (`design/cliffs.ts`). */
const isRailed = (seed: number, { key, between: [a, b] }: NearEdge): boolean => endsInRail(seed, key, [a.zone, b.zone]);

/** Whether the wall of an edge is lost in the rock: crags stand on both sides of it, and no door hangs in it. */
const isLost = (seed: number, edge: NearEdge): boolean =>
    !isRailed(seed, edge) && edge.shape.kind !== 'open' && edge.between.every(standsInCrags) && !hasDoor(seed, edge);

const pointAlong = ({ from, to }: NearEdge, along: number): Vec2 => [
    lerp(from[0], to[0], along / size),
    lerp(from[1], to[1], along / size),
];

/** How high the ridge along the edge `key` stands between the two rooms, before it runs down to its ends. */
export const ridgeHeightOf = (seed: number, key: string, between: readonly [ChunkRecord, ChunkRecord]): number => {
    const [least, most] =
        between.flatMap(({ zone, finish }) => finishedZone(zones[zone], finish).form?.crags ?? [])[0]?.height ??
        stackHeight;
    return least + (most - least) * hashUnit(hash(seed, key, 'crag'), 1) ** 1.4;
};

/** The ridges along one closed edge, and the way through them where the edge has a gap. */
const raiseEdge = (
    seed: number,
    edge: NearEdge,
    edges: readonly NearEdge[],
): { ridges: Ridge[]; tunnels: Tunnel[] } => {
    const { shape } = edge;
    if (shape.kind === 'open' || !edge.between.some(standsInCrags) || showsFront(edge) || isRailed(seed, edge))
        return { ridges: [], tunnels: [] };

    const roll = (draw: number) => hashUnit(hash(seed, edge.key, 'crag'), draw);
    const radius = within(ridgeRadius, roll(0));
    const height = ridgeHeightOf(seed, edge.key, edge.between);
    const ends: Vec2 = [endShare(seed, edge, edge.from, edges), endShare(seed, edge, edge.to, edges)];
    const whole: Ridge = { from: edge.from, to: edge.to, radius, height, ends };
    if (shape.kind === 'wall') return { ridges: [whole], tunnels: [] };

    const middle = (shape.start + shape.end) / 2;
    const width = shape.end - shape.start;
    if (isLost(seed, edge) && roll(2) > archOdds) {
        const reach = (room: number) => Math.min(radius, Math.max(ridgeCore, room * 0.8));
        const [before, after] = [reach(shape.start), reach(size - shape.end)];
        const low = 0.45 + roll(3) * 0.35;
        return {
            ridges: [
                {
                    ...whole,
                    to: pointAlong(edge, Math.max(0, shape.start - before * 0.7)),
                    radius: before,
                    ends: [ends[0], low],
                },
                {
                    ...whole,
                    from: pointAlong(edge, Math.min(size, shape.end + after * 0.7)),
                    radius: after,
                    ends: [low, ends[1]],
                },
            ],
            tunnels: [],
        };
    }
    const [dx, dz] = [(edge.to[0] - edge.from[0]) / size, (edge.to[1] - edge.from[1]) / size];
    const across = (depth: number): Vec2 => {
        const [x, z] = pointAlong(edge, middle);
        return [x + dz * depth, z + dx * depth];
    };
    const lost = isLost(seed, edge);
    const half = lost
        ? Math.min(width / 2 - 0.1, 1.7 + roll(4) * 1.1)
        : width / 2 + (shape.kind === 'door' ? 0.8 : 0.3);
    const roof = lost ? 2.7 + half * (0.5 + roll(5) * 0.5) : 4;
    return { ridges: [whole], tunnels: [{ points: [across(-3.6), across(0), across(3.6)], half, roof }] };
};

/** The stacks standing at the chunk's corners where all four edges are open and crags lie all round. */
const cornerStacks = (seed: number, info: ChunkInfo, edges: readonly NearEdge[]): Ridge[] =>
    [0, size].flatMap((x) =>
        [0, size].flatMap((z): Ridge[] => {
            const meeting = edges.filter((edge) => touches(edge, [x, z]));
            const open = meeting.every(({ shape, between }) => shape.kind === 'open' && between.every(standsInCrags));
            if (meeting.length < 4 || !open) return [];

            const [cx, cz] = [info.coordinates.x + x / size, info.coordinates.z + z / size];
            const roll = (draw: number) => hashUnit(hash(seed, cx, cz, 'stack'), draw);
            const {
                odds,
                radius: broad,
                height,
            } = info.record.zone === 'sea' ? seaStacks : { odds: stackOdds, radius: stackRadius, height: stackHeight };
            if (roll(0) > odds) return [];

            const radius = within(broad, roll(1));
            return [{ from: [x, z], to: [x, z], radius, height: within(height, roll(2) ** 1.6), ends: [1, 1] }];
        }),
    );

/** What stands over each point of the lattice's floor, sampled once and read between samples. */
type Columns = {
    /** How far a point lies outside the rock's foot, negative inside. */
    foot: Float32Array;
    /** How high the rock's crown is, and the ground, from the floor plane. */
    crown: Float32Array;
    ground: Float32Array;
    /** How far a point lies from the middle of the nearest tunnel, in its half widths, with its half width and roof. */
    tunnel: Float32Array;
    half: Float32Array;
    roof: Float32Array;
};

/** The foot and the crown of one body of rock at a point. */
type Body = { foot: number; crown: number };

const ridgeAt = ({ from, to, radius, height, ends }: Ridge, point: Vec2, bulge: number): Body => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const away = distanceToSegment(point, from, to);
    const [toStart, toEnd] = [
        Math.hypot(point[0] - from[0], point[1] - from[1]),
        Math.hypot(point[0] - to[0], point[1] - to[1]),
    ];
    const reach = Math.min(5.5, Math.max(1, length * 0.6));
    const share = Math.min(
        lerp(ends[0], 1, smoothstep(0, reach, toStart)),
        lerp(ends[1], 1, smoothstep(0, reach, toEnd)),
    );
    // Low ends are thin ones: a ridge runs out into the open as a tail of rock.
    const thick = radius * lerp(0.55, 1, clamp(share * 1.6, 0, 1));
    return { foot: Math.min(away - thick * (1 + bulge * 0.35), away - ridgeCore), crown: height * share };
};

/** What a room's own rock comes to at each of its sides, as {@link massAt} meets it there. */
type Seam = { side: Side; fade: number; footAt: (along: number, wobble: number) => number };

/** Far enough outside the rock that it changes nothing about a ridge standing there, and well inside it. */
const gone = 4;
const filled = -2;
/** How high the rock stands where it runs on into the next room, so both raise it alike. */
const seamCrown = 6.5;
/** Metres either side of a border where the rock is what the border alone makes it, so the meshes there meet. */
const seamBand = 0.7;
/** Metres in from a closed side over which a room's own rock takes over from the ridge along it. */
const ridgeFade = 1.9;

/**
 * How a room's rock ends at each side. It gives way to open ground or to the ridge there; where the room beyond
 * is filled alike, both sides close in on the way crossing between them, as the edge alone says, and at a corner
 * they leave rock only where all four rooms round it are.
 */
const seamsOf = ({ joins, crossing, against = [] }: CragMass, info: ChunkInfo, edges: readonly NearEdge[]): Seam[] => {
    const filledAt = (corner: Vec2): boolean =>
        edges.filter((edge) => touches(edge, corner)).every(({ between }) => between.every((room) => joins?.(room)));
    const ending = sides.filter((side) => !against.includes(side));
    return ending.map((side): Seam => {
        const { shape, neighbor } = info.edges[side];
        const runsOn = shape.kind === 'open' && joins?.(neighbor) ? crossing?.(side) : undefined;
        const [start, end] = sideEnds[side].map((corner) => (filledAt(corner) ? filled : gone));
        return {
            side,
            fade: shape.kind === 'open' ? borderFade : ridgeFade,
            footAt: (along, wobble) => {
                const foot = runsOn === undefined ? gone : 1.9 + wobble * 0.4 - Math.abs(along - runsOn);
                const near = lerp(foot, start, 1 - smoothstep(seamBand, 3, along));
                return lerp(near, end, 1 - smoothstep(seamBand, 3, size - along));
            },
        };
    });
};

/** The rock a room fills itself with, at a point. */
const massAt = (mass: CragMass, seams: readonly Seam[], [x, z]: Vec2, wobble: number): Body => {
    let away = 9;
    for (const way of mass.ways) away = Math.min(away, clearanceFrom(way, [x, z]));
    let foot = Math.max(-3.5, 0.35 + wobble * 0.4 - away);
    const [low, high] = mass.heights;
    let crown = Math.min(high, low + Math.max(0, away - 0.35) * mass.rise);
    const insets: Record<Side, number> = {
        n: Math.abs(z),
        s: Math.abs(size - z),
        w: Math.abs(x),
        e: Math.abs(size - x),
    };
    // The nearest side comes last, so at a border its seam is all there is.
    for (const { side, fade, footAt } of [...seams].sort((a, b) => insets[b.side] - insets[a.side])) {
        const share = 1 - smoothstep(seamBand, fade, insets[side]);
        if (share <= 0) continue;

        foot = lerp(foot, footAt(clamp(side === 'n' || side === 's' ? x : z, 0, size), wobble), share);
        crown = lerp(crown, seamCrown, share);
    }
    return { foot, crown: crown + wobble * 1.2 };
};

const sampleColumns = (
    context: ChunkContext,
    { count, cell }: { count: number; cell: number },
    ridges: readonly Ridge[],
    tunnels: readonly Tunnel[],
    { mass, stacks = [] }: CragOptions,
    seams: readonly Seam[],
): Columns => {
    const make = () => new Float32Array(count * count);
    const columns: Columns = {
        foot: make(),
        crown: make(),
        ground: make(),
        tunnel: make(),
        half: make(),
        roof: make(),
    };
    const [ox, oz] = context.origin;
    const shift = (context.info.worldSeed % 997) * 1.71;
    for (let j = 0; j < count; j++)
        for (let i = 0; i < count; i++) {
            const point: Vec2 = [(i - 1) * cell, (j - 1) * cell];
            const [wx, wz] = [point[0] + ox + shift, point[1] + oz];
            const bulge = valueNoise(wx * 0.33, 3.3, wz * 0.33);
            const bodies = [
                ...ridges.map((ridge) => ridgeAt(ridge, point, bulge)),
                ...stacks.map(({ center, radius, height }) =>
                    ridgeAt({ from: center, to: center, radius, height, ends: [1, 1] }, point, bulge),
                ),
                ...(mass ? [massAt(mass, seams, point, bulge)] : []),
            ];
            const at = j * count + i;
            let [foot, crown, weights] = [6, 0, 0];
            for (const body of bodies) {
                foot = smoothMin(foot, body.foot, 0.8);
                const weight = Math.exp(-2.2 * clamp(body.foot, -4, 8));
                crown += body.crown * weight;
                weights += weight;
            }
            columns.ground[at] = context.groundHeight(point);
            columns.foot[at] = foot;
            const peaks = valueNoise(wx * 0.5, 9.1, wz * 0.5) * 0.16 + valueNoise(wx * 0.17, 1.7, wz * 0.17) * 0.22;
            columns.crown[at] = columns.ground[at] + (weights > 0 ? (crown / weights) * (1 + peaks) : 0);
            let nearest: Tunnel | undefined;
            columns.tunnel[at] = 9;
            for (const tunnel of tunnels) {
                const away = distanceToPath(tunnel.points, point[0], point[1]) / tunnel.half;
                if (away < columns.tunnel[at]) [columns.tunnel[at], nearest] = [away, tunnel];
            }
            columns.half[at] = nearest?.half ?? 1;
            columns.roof[at] = nearest?.roof ?? 1;
        }
    return columns;
};

/**
 * What the field is scaled by. Crowns and joints change faster than the true distance does, and the mesher skips
 * the blocks a distance says are clear (`sampleGrid`): unscaled, it would skip some of the rock itself.
 */
const caution = 0.55;

/** How thick the beds the rock was laid down in are, in metres, before they warp. */
const bedMeters = 1.7;

/** The blocks the rock has split into: how big they are, in metres, and how far a joint sets one behind the next. */
const block: Vec3 = [1.5, 1.9, 1.5];
const jointMeters = 0.42;

/** How near two blocks must be to a point, in blocks, for their faces to run into one another there. */
const jointWidth = 0.35;

/**
 * How far the face of the block a point belongs to stands forward or back: each is a plane of its own, tilted its
 * own way, so the rock breaks in facets with joints between them.
 */
const splitAt = (x: number, y: number, z: number): number => {
    const at: Vec3 = [x / block[0], y / block[1], z / block[2]];
    const cell = at.map((value) => Math.floor(value - 0.5));
    let [nearest, second] = [9, 9];
    let [face, beside] = [0, 0];
    for (let corner = 0; corner < 8; corner++) {
        const [i, j, k] = [cell[0] + (corner & 1), cell[1] + ((corner >> 1) & 1), cell[2] + (corner >> 2)];
        let bits = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177);
        bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
        bits ^= bits >>> 16;
        const roll = (shift: number) => ((bits >>> shift) & 63) / 63 - 0.5;
        const [dx, dy, dz] = [
            at[0] - i - 0.5 - roll(0) * 0.8,
            at[1] - j - 0.5 - roll(6) * 0.8,
            at[2] - k - 0.5 - roll(12) * 0.8,
        ];
        const away = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (away >= second) continue;

        const own = roll(18) * 1.1 + (dx * roll(3) + dy * roll(9) + dz * roll(15)) * 1.6;
        if (away < nearest) [second, beside, nearest, face] = [nearest, face, away, own];
        else [second, beside] = [away, own];
    }
    return lerp((face + beside) / 2, face, smoothstep(0, jointWidth, second - nearest)) * jointMeters;
};

/** The solid rock over the chunk: negative inside it, a point given in chunk coordinates. */
const rockField = (
    context: ChunkContext,
    columns: Columns,
    { count, cell }: { count: number; cell: number },
    capped: readonly Side[],
    broken: readonly Side[],
): Field => {
    const [ox, oz] = context.origin;
    const { elevation, worldSeed } = context.info;
    const shift = (worldSeed % 997) * 3.17;
    const cap = wallHalfThickness + 0.18;
    return (x, y, z) => {
        const [u, v] = [clamp(x / cell + 1, 0, count - 1.001), clamp(z / cell + 1, 0, count - 1.001)];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [s, t] = [u - i, v - j];
        const at = j * count + i;
        const [w00, w10, w01, w11] = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
        const read = (values: Float32Array) =>
            values[at] * w00 + values[at + 1] * w10 + values[at + count] * w01 + values[at + count + 1] * w11;
        const foot = read(columns.foot);
        if (foot > 3) return foot;

        const over = y - read(columns.ground);
        const [wx, wy, wz] = [x + ox + shift, y + elevation, z + oz];
        const coarse = valueNoise(wx * 0.38, wy * 0.3, wz * 0.38);
        const middle = valueNoise(wx * 0.95 + 31.7, wy * 0.7, wz * 0.95);
        const crease = 0.5 - Math.abs(valueNoise(wx * 0.62, wy * 0.34 + 7.7, wz * 0.62));
        const bed = (wy + coarse * 1.1 + wx * 0.12) / bedMeters;
        const ledge = smoothstep(0.35, 0.95, bed - Math.floor(bed));
        // Over anyone's head the rock folds and steps out as it likes; within reach it keeps to its foot.
        const high = smoothstep(1.7, 4.2, over);
        const rough =
            (0.1 + 0.75 * high) * coarse + (0.12 + 0.2 * high) * middle + high * (0.55 * crease - 0.4 * ledge);
        const smooth = foot + Math.max(0, over) * lean + rough * 0.8;
        const face = Math.abs(smooth) < 1.4 ? smooth + splitAt(wx, wy, wz) * (0.45 + 0.55 * high) : smooth;
        const top = y - read(columns.crown) + 0.5 * middle;
        let solid = -smoothMin(-face, -top, 0.9);
        const away = read(columns.tunnel);
        if (away < 3) {
            const half = read(columns.half);
            const up = Math.max(0, over - 0.3) / (read(columns.roof) - 0.3);
            const round = Math.cbrt(away ** 3 + up ** 3) - 1;
            const way = round * half + (0.08 + 0.25 * smoothstep(1.6, 2.6, over)) * middle;
            solid = -smoothMin(-solid, way, 0.35);
        }
        for (const side of capped) {
            const inset = side === 'n' ? z : side === 's' ? size - z : side === 'w' ? x : size - x;
            // Broken off, its face is as rough as any other.
            const back = broken.includes(side) ? 0.45 + 0.9 * coarse + 0.45 * middle + splitAt(wx, wy, wz) : 0;
            solid = Math.max(solid, cap + Math.max(0, back) - inset);
        }
        return solid * caution;
    };
};

/** What grows on the ledges and the crown of each rock. */
const growthOn: Partial<Record<MaterialKey, MaterialKey>> = {
    cragRock: 'cragMoss',
    cragPale: 'cragTurf',
    cragDark: 'cragFern',
};

/** How far each corner's normal keeps to its own facet instead of the curve of the rock: split stone, not dough. */
const facet = 0.75;

const drawRock = (
    context: ChunkContext,
    field: Field,
    grid: { across: number; cell: number; highest: number },
    capped: readonly Side[],
) => {
    const { mesh, info } = context;
    const { across, cell, highest } = grid;
    const [ox, oz] = context.origin;
    const lowest = Math.floor((-7 + info.elevation) / cell) * cell - info.elevation;
    const slack = cell * 0.01;
    const keeps = (at: number, along: boolean, low: Side, high: Side): boolean =>
        at > (capped.includes(low) ? -cell : 0) - slack &&
        at < size - slack + (along || !capped.includes(high) ? 0 : cell * 0.02);
    const { positions, normals } = meshField(field, {
        origin: [-cell, lowest, -cell],
        counts: [across + 3, Math.ceil((highest - lowest) / cell), across + 3],
        cell,
        keeps: ([x, , z], axis) => keeps(x, axis === 0, 'w', 'e') && keeps(z, axis === 2, 'n', 's'),
    });
    const rock = info.zone.materials.wallLower;
    const growth = growthOn[rock] ?? rock;
    for (let v = 0; v < positions.length; v += 9) {
        const corner = (from: Float32Array, at: number): Vec3 => [from[v + at], from[v + at + 1], from[v + at + 2]];
        const [a, b, c] = [corner(positions, 0), corner(positions, 3), corner(positions, 6)];
        if ([a, b, c].every(([x, y, z]) => y < context.groundHeight([x, z]) - 0.25)) continue;

        const [e, f] = [
            [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
            [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        ];
        const cross: Vec3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const length = Math.hypot(...cross);
        if (length < 1e-6) continue;

        const flat: Vec3 = [cross[0] / length, cross[1] / length, cross[2] / length];
        const shaded = [0, 3, 6].map((at): Vec3 => {
            const own = corner(normals, at);
            const mixed: Vec3 = [
                lerp(own[0], flat[0], facet),
                lerp(own[1], flat[1], facet),
                lerp(own[2], flat[2], facet),
            ];
            const long = Math.hypot(...mixed);
            return long < 0.2 ? flat : [mixed[0] / long, mixed[1] / long, mixed[2] / long];
        });
        const patch = valueNoise((a[0] + ox) * 0.7, a[1] * 0.7, (a[2] + oz) * 0.7) * 0.18;
        const grown = flat[1] > 0.68 + patch;
        mesh.smoothTriangle(grown ? growth : rock, [a, b, c], [shaded[0], shaded[1], shaded[2]], flat);
    }
};

/** What was sampled over the chunk's floor, read at any point of it. */
type Survey = Record<'foot' | 'ground', (x: number, z: number) => number>;

const surveyOf = (columns: Columns, { count, cell }: { count: number; cell: number }): Survey => {
    const reader = (values: Float32Array) => (x: number, z: number) => {
        const [u, v] = [clamp(x / cell + 1, 0, count - 1.001), clamp(z / cell + 1, 0, count - 1.001)];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const at = j * count + i;
        return lerp(
            lerp(values[at], values[at + 1], u - i),
            lerp(values[at + count], values[at + count + 1], u - i),
            v - j,
        );
    };
    return { foot: reader(columns.foot), ground: reader(columns.ground) };
};

/** The furthest beyond its foot that rock leans out at body height, in metres. */
const overhang = 1.5;

/** The corners of a square round a cell, in cells from its middle. */
const besideCell: readonly Vec2[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
];

/** How high over the ground the roof of a low tunnel stops a body: over the head of one crouched, under that of one upright. */
const lowHeadroom = worldConfig.crouch.bodyHeight + 0.1;

/** How far round a cell of a low tunnel the ground is looked at for how high its roof must hang, in metres. */
const lowBeside = 0.35;

/** How coarsely the heights of the boxes over a low tunnel are rounded up, in metres, so that those alike are joined. */
const lowStep = 0.05;

/** Stops bodies wherever the rock stands at their height, and keeps things off the ground there. */
const stopAtCrags = (
    context: ChunkContext,
    field: Field,
    { foot, ground }: Survey,
    lowTunnels: readonly Tunnel[] = [],
) => {
    const step = 0.25;
    const count = Math.round(size / step);
    const standsAt = ([x, z]: Vec2, heights: readonly number[]): boolean => {
        if (foot(x, z) > overhang) return false;

        const floor = ground(x, z);
        return heights.some((up) => field(x, floor + up, z) < 0.03);
    };
    const isLow = ([x, z]: Vec2) => lowTunnels.some(({ points, half }) => distanceToPath(points, x, z) < half);
    const blocksAt = (point: Vec2): boolean =>
        standsAt(point, isLow(point) ? [0.25, 0.7, lowHeadroom - 0.06] : [0.25, 0.8, 1.3, 1.75]);
    const middleOf = (index: number): Vec2 => [
        ((index % count) + 0.5) * step,
        (Math.floor(index / count) + 0.5) * step,
    ];
    const solid = Array.from({ length: count * count }, (_, index) => blocksAt(middleOf(index)));
    const heart = solid.map((isSolid, index) => {
        if (!isSolid) return false;

        const [x, z] = middleOf(index);
        const floor = ground(x, z);
        // The rock is meshed coarsely, and dips in between: round the cell too it must be well inside.
        return [0.1, 0.8, heartHigh + 0.2].every(
            (up) =>
                field(x, floor + up, z) < -0.3 * caution &&
                besideCell.every(([dx, dz]) => field(x + dx * step, floor + up, z + dz * step) < -0.2 * caution),
        );
    });
    const runsOf = (cells: readonly boolean[]): Rect[] =>
        mergeRuns((i, j) => i >= 0 && j >= 0 && i < count && j < count && cells[j * count + i], count, step);
    for (const rect of runsOf(solid)) {
        context.addBoxCollider(rect);
        context.placement.reserve(rect);
    }
    if (lowTunnels.length) roofLow(context, runsOf, (index) => !solid[index] && isLow(middleOf(index)), middleOf);
    blockSun(context, runsOf(heart));
    return blocksAt;
};

/** Stops whoever stands upright in the cells of a low tunnel, and keeps things off the ground there. */
const roofLow = (
    context: ChunkContext,
    runsOf: (cells: readonly boolean[]) => Rect[],
    isUnder: (index: number) => boolean,
    middleOf: (index: number) => Vec2,
): void => {
    const count = Math.round(size / 0.25);
    // On a slope a body's head comes under what hangs over the ground further down.
    const highestBy = ([x, z]: Vec2) =>
        Math.max(
            ...[0, 0.5, 1].flatMap((share) =>
                besideCell.map(([dx, dz]) =>
                    context.groundHeight([x + dx * lowBeside * share, z + dz * lowBeside * share]),
                ),
            ),
        );
    const roofs = Array.from({ length: count * count }, (_, index) =>
        isUnder(index) ? Math.ceil((highestBy(middleOf(index)) + lowHeadroom) / lowStep) * lowStep : undefined,
    );
    for (const bottom of new Set(roofs)) {
        if (bottom === undefined) continue;

        for (const rect of runsOf(roofs.map((roof) => roof === bottom))) {
            context.addBoxCollider(rect, { bottom });
            context.placement.reserve(rect);
        }
    }
};

/** How high over the ground the boxes in the heart of the rock reach. */
const heartHigh = 1.4;

/**
 * Boxes hidden in the heart of the rock. Only faces turned from the sun cast its shadow, and at the foot of a crag
 * that face is too near the ground for the shadow map to tell apart: light would run along it as a thin bright line.
 */
const blockSun = (context: ChunkContext, hearts: readonly Rect[]) => {
    for (const { x0, z0, x1, z1 } of hearts) {
        const ground = context.groundHeight([(x0 + x1) / 2, (z0 + z1) / 2]);
        context.mesh.box(
            context.info.zone.materials.wallLower,
            [x0, ground - 1.5, z0],
            [x1, ground + heartHigh, z1],
            ['bottom'],
        );
    }
};

/**
 * Raises the crags of a chunk: the ridges along its closed edges, the stacks at its corners, and whatever rock
 * its room asks for in `options`. It stops bodies at the rock and reserves the ground under it, so call it
 * before anything else is set down, and once the ground has its shape.
 */
export const raiseCrags = (context: ChunkContext, options: CragOptions = {}): Crags => {
    const { info, mesh } = context;
    const edges = nearEdges(info);
    const raised = edges.map((edge) => raiseEdge(info.worldSeed, edge, edges));
    const ridges = [...raised.flatMap((each) => each.ridges), ...cornerStacks(info.worldSeed, info, edges)];
    const tunnels = [...raised.flatMap((each) => each.tunnels), ...(options.tunnels ?? [])];
    for (const edge of edges) {
        if (!edge.side || !isLost(info.worldSeed, edge)) continue;

        context.cragged.add(edge.side);
        context.mountOnWall(edge.side, [0, size], [0, Number.POSITIVE_INFINITY]);
    }
    if (!ridges.length && !options.mass && !options.stacks?.length)
        return { blocksAt: () => false, topAt: () => undefined, roofAt: () => undefined };

    const across = Math.max(16, Math.round((options.across ?? 36) * Math.min(1, mesh.detail)));
    const cell = size / across;
    const grid = { count: across + 4, cell };
    const capped = sides.filter((side) => !standsInCrags(info.edges[side].neighbor));
    const seams = options.mass ? seamsOf(options.mass, info, edges) : [];
    const columns = sampleColumns(context, grid, ridges, tunnels, options, seams);
    const broken = (options.mass?.against ?? []).filter((side) => info.edges[side].shape.kind === 'open');
    const field = rockField(context, columns, grid, capped, broken);
    drawRock(context, field, { across, cell, highest: Math.max(...columns.crown) + 2 }, capped);
    const blocksAt = stopAtCrags(
        context,
        field,
        surveyOf(columns, grid),
        tunnels.filter(({ low }) => low),
    );
    const search = ([x, z]: Vec2, from: number, step: number, until: (inside: boolean) => boolean, limit: number) => {
        for (let y = from; Math.abs(y - from) < limit; y += step) if (until(field(x, y, z) < 0)) return y;
        return undefined;
    };
    return {
        blocksAt,
        topAt: (point) => search(point, context.groundHeight(point) + 32, -0.2, (inside) => inside, 31),
        roofAt: (point) => {
            const ground = context.groundHeight(point);
            const roof = search(point, ground + 1, 0.15, (inside) => inside, 12);
            return roof === undefined ? undefined : roof - ground;
        },
    };
};

/** How a wood grows on the crags: how many trees it tries for, and how tall they stand. */
export type CrownPlanting = { trees: number; height: Vec2 };

/**
 * Conifers rooted on the ledges and crowns of the crags, out of anyone's reach, and ferns hanging off the lower
 * ones, from a stream of their own. In the winter half of them are dead, the birches bare, and no fern lives.
 */
export const plantCrags = (context: ChunkContext, crags: Crags, { trees, height }: CrownPlanting): void => {
    const { coordinates, record, worldSeed } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'crownWood'));
    const taken: Vec2[] = [];
    const wintry = record.zone === 'winter';
    context.withRandom(random, () =>
        context.outOfReach(() => {
            for (let attempt = 0; attempt < trees * 9 && taken.length < trees; attempt++) {
                const point: Vec2 = [random.range(0.7, size - 0.7), random.range(0.7, size - 0.7)];
                if (!crags.blocksAt(point) || taken.some(([x, z]) => Math.hypot(x - point[0], z - point[1]) < 1.7))
                    continue;

                const top = crags.topAt(point);
                const ground = context.groundHeight(point);
                if (top === undefined || top - ground < 2) continue;

                const steep = [0.4, -0.4].some((step) => {
                    const beside = crags.topAt([point[0] + step, point[1]]);
                    return beside === undefined || beside < top - 1.1;
                });
                if (steep && random.chance(0.7)) continue;

                taken.push(point);
                addTree(
                    context,
                    {
                        position: point,
                        turns: 0,
                        elevation: top - 0.25,
                        pose: {
                            yaw: random.range(-Math.PI, Math.PI),
                            pitch: random.range(-0.07, 0.07),
                            roll: random.range(-0.07, 0.07),
                        },
                        decay: 'whole',
                    },
                    {
                        kind: random.weighted(
                            wintry ? { conifer: 3, dead: 3, birch: 1.6 } : { conifer: 5, dead: 0.7, birch: 0.8 },
                        ),
                        girth: random.range(0.1, 0.2),
                        height: random.range(height[0], height[1]),
                        bare: wintry,
                    },
                );
            }
            for (let fern = 0; !wintry && fern < trees * 3; fern++) {
                const point: Vec2 = [random.range(0.4, size - 0.4), random.range(0.4, size - 0.4)];
                const top = crags.blocksAt(point) ? crags.topAt(point) : undefined;
                if (top === undefined || top - context.groundHeight(point) > 7) continue;

                addFern(
                    context,
                    {
                        position: point,
                        turns: 0,
                        elevation: top - 0.08,
                        pose: { yaw: random.range(0, 6) },
                        decay: 'whole',
                    },
                    random.range(0.4, 0.9),
                );
            }
        }),
    );
};
