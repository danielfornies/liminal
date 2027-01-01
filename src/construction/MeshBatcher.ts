import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    CylinderGeometry,
    Euler,
    ExtrudeGeometry,
    LatheGeometry,
    Matrix3,
    Matrix4,
    Quaternion,
    Shape,
    ShapeUtils,
    SphereGeometry,
    TorusGeometry,
    Vector2,
    Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ScanId } from '../design/scans';
import { type MaterialKey, repeatMetersOf } from '../materials/materialCatalog';
import { driveStride, encodedDrive, liftDrive } from '../shared/drives';
import { flameCard } from '../shared/flameCard';
import { cornersRound, distanceBetween } from '../shared/geometry';
import { clamp } from '../shared/math';
import { swellAt, swellSlope } from '../shared/swell';
import { dot, length3, minus } from '../shared/vectors';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../types/geometry';
import type { Hang, LightBehavior } from '../types/lights';
import type { Drive } from '../types/machinery';
import type { Side, Swell } from '../types/world';
import { axisQuad, levelQuad, type Quad } from './quads';
import { decaySoups, extentOf, type PropDecay, type Soup } from './sculpt/propDecay';
import { scanBounds, scanMesh, scanTriangles } from './sculpt/scans';
import type { Solid } from './sculpt/sdf';
import { meshSolid, type SculptedMesh } from './sculpt/surfaceNets';
import { cutAlongCreases } from './swellFaces';

/**
 * A material plus how its light animates. Animated slots get their own material instance per chunk. What stands
 * `indoors` ({@link MeshBatcher.indoors}) is batched apart from the rest, and so is what is `seen` only from near by or
 * from far off ({@link MeshBatcher.within}, {@link MeshBatcher.scan}), and a ground `laid` over another
 * ({@link MeshBatcher.laidQuad}).
 */
export type BatchSlot = {
    material: MaterialKey;
    animation?: LightBehavior;
    indoors?: true;
    seen?: SeenAt;
    laid?: true;
};

/** From how many metres to its chunk a thing is drawn: any nearer, or any farther. */
export type SeenAt = { kind: 'within' | 'beyond'; metres: number };

/** A material key, or a full slot when the geometry animates. */
export type SlotInput = MaterialKey | BatchSlot;

export type BoxFace = Side | 'top' | 'bottom';

/** What a drawing left in one material slot: its triangles, in the frame it was drawn in. */
export type DrawnPart = { slot: BatchSlot; soup: Soup };

/**
 * A slot's triangles. Those the wind moves whole, lamps on their cables and trees ({@link MeshBatcher.hanging} and
 * {@link MeshBatcher.rooted}), are batched apart and carry `hangs`: for each vertex, the hook it swings from and the
 * cable's length, `x, y, z, length`, or the root and the height below 0. Parts of machines
 * ({@link MeshBatcher.driven}) are batched apart too and carry `drives`, `driveStride` numbers each. A ground laid over
 * another carries `covers`: how much of what lies under it each vertex hides, from 0 to 1.
 */
export type BatchedGeometry = {
    slot: BatchSlot;
    positions: Float32Array;
    normals: Float32Array;
    uvs: Float32Array;
    hangs?: Float32Array;
    drives?: Float32Array;
    covers?: Float32Array;
};

/** What moves a batch, per vertex: how each corner is carried, by the name the batch keeps it under. */
type Carried = { channel: 'hangs' | 'drives'; values: readonly number[] };

type Bucket = {
    slot: BatchSlot;
    positions: number[];
    normals: number[];
    uvs: number[];
    hangs?: number[];
    drives?: number[];
    covers?: number[];
};

const slotOf = (input: SlotInput): BatchSlot => (typeof input === 'string' ? { material: input } : input);

const slotKey = ({ material, animation, indoors, seen, laid }: BatchSlot) =>
    [
        material,
        animation && animation.kind !== 'steady' && JSON.stringify(animation),
        indoors && 'indoors',
        seen && `${seen.kind} ${seen.metres}`,
        laid && 'laid',
    ]
        .filter(Boolean)
        .join(':');

const scratchVector = new Vector3();
const scratchNormalMatrix = new Matrix3();
const scratchLocalNormalMatrix = new Matrix3();
const scratchTransform = new Matrix4();
const scratchShapeMatrix = new Matrix4();
const scratchInverse = new Matrix4();
const unitScale = new Vector3(1, 1, 1);
const quarterTurnBack = new Matrix4().makeRotationY(-Math.PI / 2);

/**
 * Prepared (non-indexed) shapes by their construction parameters. Props repeat the same parts dozens of
 * times per chunk, and building a lathe or a rounded box costs far more than copying it.
 */
const shapeCache = new Map<string, BufferGeometry>();
const shapeCacheLimit = 800;

const cachedShape = (key: string, create: () => BufferGeometry): BufferGeometry => {
    let shape = shapeCache.get(key);
    if (!shape) {
        if (shapeCache.size >= shapeCacheLimit) {
            for (const old of shapeCache.values()) old.dispose();
            shapeCache.clear();
        }
        const built = create();
        shape = built.index ? built.toNonIndexed() : built;
        if (shape !== built) built.dispose();
        shapeCache.set(key, shape);
    }
    return shape;
};

/**
 * The boxes a prop's eased edges reach: none larger than a counter, and none thinner than a chair's leg,
 * whose arris is too slight to catch the eye and would only cost its triangles in rooms full of chairs.
 */
/**
 * Which boxes {@link MeshBatcher.box} eases: none thinner than `thinnest` or longer than `largest`, and none at
 * a geometry detail below `leastDetail`, where each would cost 44 triangles instead of 12 on a slow machine.
 */
const easedBoxLimits = { thinnest: 0.04, largest: 3, leastDetail: 0.75 } as const;

/** From how many metres to its chunk a scan's coarse surface stands in for its fine one, unless it is taller than `tallest`. */
const scanFineness = { metres: 20, tallest: 4 } as const;

/** The geometry detail from which the finest parts of props are drawn: see {@link MeshBatcher.showsFineParts}. */
const fineDetail = 1;

/** Up to how many metres in radius a ball or a turned piece, and a bar, is too small for finer sides to show. */
const [smallRadius, slenderRadius] = [0.05, 0.02];
/** Up to how many metres in radius a bar is a wire, and the sides a wire gets. */
const [wireRadius, wireSides] = [0.005, 4];
/**
 * How far, in metres, the sides of a small thing looked at from close by may stray from a true circle, and the most it gets: fewer
 * where it is round both ways, as a ball is, and each side more is a whole row.
 */
const closeRound = { strays: 0.0008, most: 32, mostOfBall: 16 } as const;
/** The sides a round thing is drawn with, and those the room's detail would give it, by which it weighs. */
type Sides = { drawn: number; refined: number };

/** Triangles gathered for a shape, each wound to face away from the origin. */
type OutwardSoup = { positions: number[]; normals: number[] };

/** Adds a triangle of a solid round the origin, wound to face outward, with a normal at each corner. */
const addOutward = (soup: OutwardSoup, corners: readonly Vec3[], cornerNormals: readonly Vec3[]) => {
    const [a, b, c] = corners;
    const cross = [
        (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
        (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    ];
    const outward = [0, 1, 2].map((axis) => a[axis] + b[axis] + c[axis]);
    const inward = cross[0] * outward[0] + cross[1] * outward[1] + cross[2] * outward[2] < 0;
    for (const index of inward ? [0, 2, 1] : [0, 1, 2]) {
        soup.positions.push(...corners[index]);
        soup.normals.push(...cornerNormals[index]);
    }
};

const addOutwardQuad = (soup: OutwardSoup, corners: readonly Vec3[], cornerNormals: readonly Vec3[]) => {
    addOutward(soup, [corners[0], corners[1], corners[2]], [cornerNormals[0], cornerNormals[1], cornerNormals[2]]);
    addOutward(soup, [corners[0], corners[2], corners[3]], [cornerNormals[0], cornerNormals[2], cornerNormals[3]]);
};

/** Signs picking a corner of a box: `sign` along `axis`, and `first` and `second` along the next two axes. */
const signsOf = (axis: number, sign: number, first: number, second: number): Vec3 => {
    const signs: Vec3 = [0, 0, 0];
    signs[axis] = sign;
    signs[(axis + 1) % 3] = first;
    signs[(axis + 2) % 3] = second;
    return signs;
};

const faceNormal = (axis: number, sign: number): Vec3 => signsOf(axis, sign, 0, 0);

/**
 * A box `size` big round the origin with its edges cut back by `radius` and its corners clipped. Each
 * vertex keeps the normal of the face it belongs to, so light rolls across the cut as over a rounded edge,
 * for 44 triangles where a rounded box takes over a hundred.
 */
const easedBoxGeometry = (size: Vec3, radius: number): BufferGeometry => {
    const outer = size.map((length) => length / 2);
    const inner = outer.map((half) => half - radius);
    const soup: OutwardSoup = { positions: [], normals: [] };
    /** The point on the face facing `axis` at the corner `signs` of the inner box. */
    const onFace = (axis: number, signs: Vec3): Vec3 => {
        const at = (other: number) => signs[other] * (other === axis ? outer[other] : inner[other]);
        return [at(0), at(1), at(2)];
    };
    const around = cornersRound;
    for (const axis of [0, 1, 2]) {
        const next = (axis + 1) % 3;
        for (const sign of [-1, 1]) {
            const normal = faceNormal(axis, sign);
            const face = around.map(([first, second]) => onFace(axis, signsOf(axis, sign, first, second)));
            addOutwardQuad(soup, face, [normal, normal, normal, normal]);
            // The cut between this face and each face of the next axis round, so every edge is cut once.
            for (const edgeSign of [-1, 1]) {
                const ends = [-1, 1].map((along) => signsOf(axis, sign, edgeSign, along));
                const beside = faceNormal(next, edgeSign);
                addOutwardQuad(
                    soup,
                    [onFace(axis, ends[0]), onFace(axis, ends[1]), onFace(next, ends[1]), onFace(next, ends[0])],
                    [normal, normal, beside, beside],
                );
            }
        }
    }
    for (const [first, second] of around)
        for (const sign of [-1, 1]) {
            const signs = signsOf(0, sign, first, second);
            addOutward(
                soup,
                [0, 1, 2].map((axis) => onFace(axis, signs)),
                [0, 1, 2].map((axis) => faceNormal(axis, signs[axis])),
            );
        }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(soup.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(soup.normals), 3));
    return geometry;
};

/** What a lathe turns `profile` into, `around` sides round. */
const latheShape = (profile: readonly Vec2[], around: number) =>
    cachedShape(`lathe:${profile.join(';')}:${around}`, () => {
        const points = profile.map(([radius, height]) => new Vector2(Math.max(radius, 0), height));
        return new LatheGeometry(points, around);
    });

/**
 * Meshed sculptures by name and fineness. Meshing a solid is far slower than building a lathe, and the same
 * figure in the same pose turns up in room after room.
 */
const sculptureCache = new Map<string, BufferGeometry>();
const sculptureCacheLimit = 160;

const geometryOf = ({ positions, normals, uvs }: SculptedMesh): BufferGeometry => {
    const geometry = new BufferGeometry()
        .setAttribute('position', new BufferAttribute(positions, 3))
        .setAttribute('normal', new BufferAttribute(normals, 3));
    return uvs ? geometry.setAttribute('uv', new BufferAttribute(uvs, 2)) : geometry;
};

/** The geometry remembered under `key`, made from `mesh` the first time it is asked for. */
const sculptedGeometry = (key: string, mesh: () => SculptedMesh): BufferGeometry => {
    let geometry = sculptureCache.get(key);
    if (!geometry) {
        if (sculptureCache.size >= sculptureCacheLimit) {
            for (const old of sculptureCache.values()) old.dispose();
            sculptureCache.clear();
        }
        geometry = geometryOf(mesh());
        sculptureCache.set(key, geometry);
    }
    return geometry;
};

const identity = new Matrix4();

/** Texture coordinates from the plane a face lies in, so textures keep their real-world size. */
export const planarUv = ([x, y, z]: Vec3, [nx, ny, nz]: Vec3, [repeatU, repeatV]: Vec2): Vec2 => {
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    if (ay >= ax && ay >= az) return [x / repeatU, z / repeatV];
    if (ax >= az) return [z / repeatU, y / repeatV];
    return [x / repeatU, y / repeatV];
};

/** Twice the signed area of an outline on the floor plane: positive when its angle grows as it goes round. */
export const signedArea = (outline: readonly Vec2[]): number => {
    let area = 0;
    for (let i = 0; i < outline.length; i++) {
        const [x0, z0] = outline[i];
        const [x1, z1] = outline[(i + 1) % outline.length];
        area += x0 * z1 - x1 * z0;
    }
    return area;
};

const sideNormal = ([x0, z0]: Vec2, [x1, z1]: Vec2, facing: 1 | -1): Vec3 => {
    const length = Math.hypot(x1 - x0, z1 - z0) || 1;
    return [(-(z1 - z0) / length) * facing, 0, ((x1 - x0) / length) * facing];
};

const isClockwiseAgainst = (a: Vec3, b: Vec3, c: Vec3, normal: Vec3) => {
    const e1 = minus(b, a);
    const e2 = minus(c, a);
    const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    return cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] < 0;
};

/**
 * Collects a chunk's geometry into one vertex buffer per material slot. Coordinates are chunk-local,
 * UVs world-space, so textures flow across chunk borders. A prop frame (see {@link withFrame}) moves
 * and turns everything drawn inside it.
 */
/**
 * A bucket's triangles, fit to draw: a vertex whose normal came out undefined or of no length, as where a
 * shape was cut to a sliver, takes its triangle's facing, and a triangle of no size at all is left out.
 */
const soundTriangles = ({ positions, normals, uvs, hangs, drives, covers }: Bucket) => {
    const sound = (i: number) => {
        const length = length3(normals[i], normals[i + 1], normals[i + 2]);
        return length > 0.5 && Number.isFinite(length);
    };
    let broken = false;
    for (let i = 0; i < normals.length && !broken; i += 3) broken = !sound(i);
    if (!broken)
        return {
            positions: new Float32Array(positions),
            normals: new Float32Array(normals),
            uvs: new Float32Array(uvs),
            ...(hangs ? { hangs: new Float32Array(hangs) } : {}),
            ...(drives ? { drives: new Float32Array(drives) } : {}),
            ...(covers ? { covers: new Float32Array(covers) } : {}),
        };

    const kept = { positions: [] as number[], normals: [] as number[], uvs: [] as number[] };
    const keptHangs: number[] = [];
    const keptDrives: number[] = [];
    const keptCovers: number[] = [];
    for (let t = 0; t < positions.length; t += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = positions.slice(t, t + 9);
        const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
        const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const area = Math.hypot(face[0], face[1], face[2]);
        const whole = [t, t + 3, t + 6].every(sound);
        if (!whole && !(area > 1e-12)) continue;
        for (let k = 0; k < 9; k += 3) {
            kept.positions.push(positions[t + k], positions[t + k + 1], positions[t + k + 2]);
            if (sound(t + k)) kept.normals.push(normals[t + k], normals[t + k + 1], normals[t + k + 2]);
            else kept.normals.push(face[0] / area, face[1] / area, face[2] / area);
        }
        const uv = (t / 3) * 2;
        kept.uvs.push(...uvs.slice(uv, uv + 6));
        const hang = (t / 3) * 4;
        if (hangs) keptHangs.push(...hangs.slice(hang, hang + 12));
        const drive = (t / 3) * driveStride;
        if (drives) keptDrives.push(...drives.slice(drive, drive + driveStride * 3));
        if (covers) keptCovers.push(...covers.slice(t / 3, t / 3 + 3));
    }
    return {
        positions: new Float32Array(kept.positions),
        normals: new Float32Array(kept.normals),
        uvs: new Float32Array(kept.uvs),
        ...(hangs ? { hangs: new Float32Array(keptHangs) } : {}),
        ...(drives ? { drives: new Float32Array(keptDrives) } : {}),
        ...(covers ? { covers: new Float32Array(keptCovers) } : {}),
    };
};

export class MeshBatcher {
    private buckets = new Map<string, Bucket>();
    /** The corners drawn {@link steadily}, from the first of each run to the one after its last. */
    private readonly steady = new Map<Bucket, Vec2[]>();
    private frame: Matrix4 | null = null;
    /** See {@link layoutTriangles}. */
    private held = 0;
    /** How deep drawing is inside {@link withoutHolding}. */
    private unheld = 0;
    /**
     * How the triangles being drawn grow with the detail: 0 for flat faces, 1 for curves round one way
     * (cylinders, lathes, rings), 2 for curves round two (spheres, tori, sculptures).
     */
    private growth = 0;
    /** What moves what is drawn now, in chunk coordinates, if the wind or a machine does. */
    private carrier: Carried | null = null;
    private isIndoors = false;
    /** See {@link closely}. */
    private isClose = false;
    private seen: SeenAt | undefined;

    /**
     * @param origin The chunk's corner in world metres.
     * @param detail Scales the segments of every curved surface: 1 at full quality, less to save triangles.
     * @param propEdgeRadius Eases the edges of boxes drawn inside a prop's frame (see {@link box}).
     * @param swell Lifts all that is drawn once it is done, but what is drawn {@link steadily}.
     */
    constructor(
        private readonly origin: Vec2,
        private readonly fullDetail = 1,
        private readonly propEdgeRadius = 0,
        private readonly swell?: Swell,
    ) {}

    /** The most {@link detail} can be inside {@link withoutRefinement}. */
    private detailCap = Number.POSITIVE_INFINITY;

    /** Scales the segments of every curved surface being drawn: 1 at full quality, less to save triangles. */
    get detail(): number {
        return Math.min(this.fullDetail, this.detailCap);
    }

    /**
     * Draws `draw` no finer than at detail `most`, for surfaces whose finer facets would cost more than they show:
     * bark, boughs, rock and moss, rough enough to hide them and seen by the hundred in a wood, rounded boxes, whose
     * every face is a grid as fine as their corners, and one thing set out in ranks, seen as a whole. Where finer
     * detail would be drawn, it weighs `heavier` times what it has (see {@link layoutTriangles}).
     */
    withoutRefinement(draw: () => void, most = 1, heavier = 1): void {
        const previous = this.detailCap;
        const [isPlainer, held] = [this.detail > most, this.held];
        this.detailCap = Math.min(previous, most);
        try {
            draw();
        } finally {
            this.detailCap = previous;
        }
        if (isPlainer) this.held += (this.held - held) * (heavier - 1);
    }

    /** Whether the finest parts of props are drawn (screws, seams, labels): from detail 1 up, not at the low preset. */
    get showsFineParts(): boolean {
        return this.detail >= fineDetail;
    }

    /** How many segments a curve that wants `wanted` at full detail gets. */
    segments(wanted: number, minimum = 3): number {
        return Math.max(minimum, Math.round(wanted * this.detail));
    }

    /**
     * How many sides a round thing `radius` thick gets that wants `wanted`: no more than that where it is so
     * small, a castor, a tap, a wire, that finer sides would show nowhere, and fewest in a wire. `refined` is
     * what it would have at the room's detail, by which it weighs.
     */
    private sidesOf(
        wanted: number,
        minimum: number,
        radius: number,
        smallest: number,
        least = this.closeSides(radius),
    ): Sides {
        const refined = this.segments(wanted, minimum);
        if (radius > smallest) return { drawn: Math.max(refined, least), refined };

        const enough = radius <= wireRadius ? Math.min(wanted, wireSides) : wanted;
        return { drawn: Math.max(Math.min(refined, Math.max(minimum, enough)), least), refined };
    }

    /**
     * Draws `draw` as what somebody may bend down to and look at from a hand's breadth away: no cup, bowl or plate in it shows its
     * sides. It weighs in the room as it would without (see {@link layoutTriangles}).
     */
    closely(draw: () => void): void {
        const previous = this.isClose;
        this.isClose = this.showsFineParts;
        try {
            draw();
        } finally {
            this.isClose = previous;
        }
    }

    /** The fewest sides a round thing `radius` thick may have where it is looked at {@link closely}. A wire never shows its own. */
    private closeSides(radius: number, most: number = closeRound.most): number {
        const thick = radius * this.frameScale;
        if (!this.isClose || thick <= wireRadius) return 0;

        const sides = Math.PI / Math.acos(1 - closeRound.strays / thick);
        return Math.min(most, Math.ceil(sides / 2) * 2);
    }

    /** How many triangles have been drawn so far, in every material. */
    get triangleCount(): number {
        let count = 0;
        for (const bucket of this.buckets.values()) count += bucket.positions.length / 9;
        return count;
    }

    /**
     * How heavy the room is to the rules that thin out a crowded room: its triangles as drawn at detail 1,
     * leaving out the finer parts drawn inside {@link withoutHolding}. Neither the quality preset nor a prop's
     * finer parts change it, so neither changes what a room holds.
     */
    get layoutTriangles(): number {
        return this.held;
    }

    /** Draws `draw` without counting it in {@link layoutTriangles}. */
    withoutHolding(draw: () => void): void {
        this.unheld++;
        try {
            draw();
        } finally {
            this.unheld--;
        }
    }

    /** Lets `draw` draw nothing at all, for whoever wants only what else it does. */
    unseen(draw: () => void): void {
        const own = this.buckets;
        this.buckets = new Map();
        try {
            this.withoutHolding(draw);
        } finally {
            this.buckets = own;
        }
    }

    /**
     * Draws `draw`, which counts as `triangles` in {@link layoutTriangles} however many it has. A prop drawn afresh
     * weighs what it did before, so no room thins out anything else on its account.
     */
    weighing(triangles: number, draw: () => void): void {
        this.withoutHolding(draw);
        this.hold(triangles);
    }

    /** How many triangles a box of furniture has in a prop's frame, its edges eased or not: what one weighs. */
    get furnitureBoxTriangles(): number {
        return this.propEdgeRadius > 0 && this.detail >= easedBoxLimits.leastDetail ? 44 : 12;
    }

    /** Draws `draw`, whose triangles grow with the detail to the power `growth` (see {@link growth}). */
    private growing(growth: number, draw: () => void): void {
        const previous = this.growth;
        this.growth = growth;
        try {
            draw();
        } finally {
            this.growth = previous;
        }
    }

    /** Counts `triangles` just drawn in {@link layoutTriangles}, as they would be at detail 1. */
    private hold(triangles: number): void {
        if (!this.unheld) this.held += triangles / this.detail ** this.growth;
    }

    /** Hands `look` the corners of every triangle drawn so far, in chunk coordinates, and what it is drawn in. */
    eachTriangle(look: (positions: readonly number[], start: number, material: MaterialKey) => void): void {
        for (const { slot, positions } of this.buckets.values())
            for (let start = 0; start < positions.length; start += 9) look(positions, start, slot.material);
    }

    /** Whether drawing happens inside a prop frame. */
    get isInFrame(): boolean {
        return this.frame !== null;
    }

    /**
     * Draws with `placement` as the local frame, raised by `elevation`: +z is the prop's front. Frames nest.
     * A placement's pose turns, tips and scales the frame about its origin.
     */
    withFrame(placement: PropPlacement, draw: () => void, elevation = 0): void {
        const previous = this.frame;
        const [x, z] = placement.position;
        const pose = placement.pose ?? {};
        const local = new Matrix4()
            .makeRotationY((placement.turns * Math.PI) / 2 + (pose.yaw ?? 0))
            .setPosition(x, elevation, z);
        if (pose.pitch) local.multiply(new Matrix4().makeRotationX(pose.pitch));
        if (pose.roll) local.multiply(new Matrix4().makeRotationZ(pose.roll));
        if (pose.scale !== undefined && pose.scale !== 1) local.scale(new Vector3(pose.scale, pose.scale, pose.scale));
        this.frame = previous ? previous.clone().multiply(local) : local;
        try {
            draw();
        } finally {
            this.frame = previous;
        }
    }

    /**
     * Draws `draw` as a lamp hanging from `pivot` (in the current frame) on a cable `length` metres long, so
     * that it swings whole about its hook in the wind (see `rendering/weather/swing.ts`).
     */
    hanging(hang: Hang, draw: () => void): void {
        this.carried(hang, draw);
    }

    /**
     * Draws `draw` as a tree growing from `root` (in the current frame), so that it bends in the wind as one
     * `height` metres tall does (see `rendering/weather/treeSway.ts`).
     */
    rooted(root: Vec3, height: number, draw: () => void): void {
        this.carried({ pivot: root, length: -height }, draw);
    }

    /** Draws `draw` as what stands inside a closed cabin, drawn only from near enough to be seen (`world/Shelter.ts`). */
    indoors(draw: () => void): void {
        const previous = this.isIndoors;
        this.isIndoors = true;
        try {
            draw();
        } finally {
            this.isIndoors = previous;
        }
    }

    /**
     * Draws `draw` as what shows only while its chunk is within `metres` of the eye: small things by the hundred, with
     * something standing behind them that carries their look on from there. Each distance is a draw of its own.
     */
    within(metres: number, draw: () => void): void {
        this.seenAt({ kind: 'within', metres }, draw);
    }

    /**
     * Draws `draw` as what nobody ever sees but for the shade it throws: the patches a crown of leaves keeps the sun off, which
     * cost the shadows next to nothing where the leaves themselves, thousands of cards with holes in them, would cost a great deal.
     */
    shading(draw: () => void): void {
        this.seenAt({ kind: 'beyond', metres: Number.POSITIVE_INFINITY }, draw);
    }

    private seenAt(seen: SeenAt, draw: () => void): void {
        const previous = this.seen;
        this.seen = seen;
        try {
            draw();
        } finally {
            this.seen = previous;
        }
    }

    /** Draws `draw` where it says, whatever swell lifts the rest. */
    steadily(draw: () => void): void {
        const starts = new Map([...this.buckets.values()].map((bucket) => [bucket, bucket.positions.length / 3]));
        draw();
        for (const bucket of this.buckets.values()) {
            const [from, to] = [starts.get(bucket) ?? 0, bucket.positions.length / 3];
            if (to > from) this.steady.set(bucket, [...(this.steady.get(bucket) ?? []), [from, to]]);
        }
    }

    /** Draws `draw` `height` metres higher, in chunk coordinates. */
    raised(height: number, draw: () => void): void {
        const starts = new Map([...this.buckets.values()].map((bucket) => [bucket, bucket.positions.length]));
        draw();
        for (const bucket of this.buckets.values())
            for (let at = (starts.get(bucket) ?? 0) + 1; at < bucket.positions.length; at += 3)
                bucket.positions[at] += height;
    }

    private carried({ pivot, length }: Hang, draw: () => void): void {
        this.carriedBy({ channel: 'hangs', values: [...this.toChunk(pivot), length] }, draw);
    }

    /** Draws `draw` as a part of a machine, moved by `drive` (in the current frame): see `types/machinery.ts`. */
    driven(drive: Drive, draw: () => void): void {
        this.carriedBy({ channel: 'drives', values: this.placedDrive(drive) }, draw);
    }

    /** What the corners of a part moved by `drive` carry, placed by the current frame. */
    private placedDrive(drive: Drive): number[] {
        const placed = { ...drive };
        if ('pivot' in placed) placed.pivot = this.toChunk(placed.pivot);
        if ('axis' in placed) placed.axis = this.toChunkDirection(placed.axis);
        if ('up' in placed) placed.up = this.toChunkDirection(placed.up);
        if ('radius' in placed) placed.radius *= this.frameScale;
        if ('sag' in placed) placed.sag *= this.frameScale;
        if ('scale' in placed) placed.scale *= this.frameScale;
        if ('travel' in placed) {
            const [from, to] = [this.toChunk([0, 0, 0]), this.toChunk(placed.travel)];
            placed.travel = minus(to, from);
        }
        const [x, , z] = this.toChunkDirection([0, 0, 1]);
        return encodedDrive(placed, Math.atan2(x, z));
    }

    /** Draws `draw`, every corner of it carrying `carrier`. */
    private carriedBy(carrier: Carried, draw: () => void): void {
        const previous = this.carrier;
        this.settleCarried();
        this.carrier = carrier;
        try {
            draw();
        } finally {
            this.settleCarried();
            this.carrier = previous;
        }
    }

    /** Gives every corner drawn since the last change of carrier what the present one says. */
    private settleCarried(): void {
        if (!this.carrier) return;

        const { channel, values } = this.carrier;
        for (const bucket of this.buckets.values()) {
            const carried = bucket[channel];
            while (carried && carried.length / values.length < bucket.positions.length / 3) carried.push(...values);
        }
    }

    /**
     * Draws `draw` and then works `decay` into everything it drew (see `sculpt/propDecay.ts`), in the current
     * frame's own coordinates, so the prop comes apart along its own axes. `accept` is asked first, with the
     * size of what was drawn along each axis of the frame; it may refuse, and the drawing stays whole.
     */
    withDecay(decay: PropDecay, draw: () => void, accept: (extent: Vec3) => boolean = () => true): void {
        this.rework(draw, (drawn) => {
            const soups = drawn.map(({ soup }) => soup);
            if (!accept(extentOf(soups))) return undefined;

            return decaySoups(soups, decay).map((soup, index) => ({ slot: drawn[index].slot, soup }));
        });
    }

    /**
     * Draws `draw`, then hands what it drew to `rework`, one part per material, in the current frame's own
     * coordinates. Whatever `rework` returns is drawn in its place, in whatever materials it names; returning
     * nothing leaves the drawing as it was.
     */
    rework(draw: () => void, rework: (drawn: DrawnPart[]) => readonly DrawnPart[] | undefined): void {
        const starts = new Map<Bucket, number>();
        for (const bucket of this.buckets.values()) starts.set(bucket, bucket.positions.length);
        const heldBefore = this.held;
        draw();
        const drawn = [...this.buckets.values()]
            .map((bucket) => ({ bucket, start: (starts.get(bucket) ?? 0) / 3 }))
            .filter(({ bucket, start }) => bucket.positions.length / 3 > start);
        if (!drawn.length) return;

        const toLocal = this.frame ? new Matrix4().copy(this.frame).invert() : new Matrix4();
        const toChunk = this.frame ? this.frame.clone() : new Matrix4();
        const localNormals = new Matrix3().getNormalMatrix(toLocal);
        const point = new Vector3();
        const parts: DrawnPart[] = drawn.map(({ bucket, start }) => {
            const soup: Soup = { positions: [], normals: [], uvs: bucket.uvs.slice(start * 2) };
            for (let i = start; i < bucket.positions.length / 3; i++) {
                point.fromArray(bucket.positions, i * 3).applyMatrix4(toLocal);
                soup.positions.push(point.x, point.y, point.z);
                point
                    .fromArray(bucket.normals, i * 3)
                    .applyMatrix3(localNormals)
                    .normalize();
                soup.normals.push(point.x, point.y, point.z);
            }
            return { slot: bucket.slot, soup };
        });
        const reworked = rework(parts);
        if (!reworked) return;

        // What the rework adds or takes away weighs as what it worked on did.
        const trianglesOf = (list: readonly DrawnPart[]) =>
            list.reduce((sum, { soup }) => sum + soup.positions.length / 9, 0);
        const drawnTriangles = trianglesOf(parts);
        if (drawnTriangles && !this.unheld)
            this.held += ((this.held - heldBefore) / drawnTriangles) * (trianglesOf(reworked) - drawnTriangles);

        for (const { bucket, start } of drawn) {
            bucket.positions.length = start * 3;
            bucket.normals.length = start * 3;
            bucket.uvs.length = start * 2;
            if (bucket.hangs) bucket.hangs.length = Math.min(bucket.hangs.length, start * 4);
            if (bucket.drives) bucket.drives.length = Math.min(bucket.drives.length, start * driveStride);
        }
        this.put(reworked, toChunk);
    }

    /**
     * Draws `draw` and takes it out again, one part per material in the current frame's own coordinates, for
     * something that moves apart from the chunk. The room weighs as if it had stayed (see {@link layoutTriangles}).
     */
    lift(draw: () => void): readonly DrawnPart[] {
        let lifted: readonly DrawnPart[] = [];
        let held = this.held;
        this.rework(draw, (drawn) => {
            lifted = drawn;
            held = this.held;
            return [];
        });
        this.held = held;
        return lifted;
    }

    /** Adds `parts` as they are, each corner moved by `placed`. */
    put(parts: readonly DrawnPart[], placed: Matrix4): void {
        const normals = new Matrix3().getNormalMatrix(placed);
        const point = new Vector3();
        for (const { slot, soup } of parts) {
            const bucket = this.bucketOf(slot);
            for (let i = 0; i < soup.positions.length / 3; i++) {
                point.fromArray(soup.positions, i * 3).applyMatrix4(placed);
                bucket.positions.push(point.x, point.y, point.z);
                point
                    .fromArray(soup.normals, i * 3)
                    .applyMatrix3(normals)
                    .normalize();
                bucket.normals.push(point.x, point.y, point.z);
            }
            for (const uv of soup.uvs) bucket.uvs.push(uv);
        }
    }

    /** A point of the current frame, in chunk coordinates. */
    toChunk(point: Vec3): Vec3 {
        if (!this.frame) return point;

        scratchVector.set(...point).applyMatrix4(this.frame);
        return [scratchVector.x, scratchVector.y, scratchVector.z];
    }

    /** A point of the current frame, in world metres on the floor plane. */
    worldPoint(point: Vec3): Vec2 {
        const [x, , z] = this.toChunk(point);
        return [x + this.origin[0], z + this.origin[1]];
    }

    /** A point in chunk coordinates, in the current frame: the inverse of {@link toChunk}. */
    fromChunk(point: Vec3): Vec3 {
        if (!this.frame) return point;

        scratchInverse.copy(this.frame).invert();
        scratchVector.set(...point).applyMatrix4(scratchInverse);
        return [scratchVector.x, scratchVector.y, scratchVector.z];
    }

    /**
     * A rect of the current frame, in chunk coordinates: the bounds of its four corners, exact when the
     * frame turns by quarters and covering it when a pose sets it askew.
     */
    toChunkRect(rect: Rect): Rect {
        const corners = [
            this.toChunk([rect.x0, 0, rect.z0]),
            this.toChunk([rect.x1, 0, rect.z0]),
            this.toChunk([rect.x1, 0, rect.z1]),
            this.toChunk([rect.x0, 0, rect.z1]),
        ];
        const xs = corners.map(([x]) => x);
        const zs = corners.map(([, , z]) => z);
        return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
    }

    /** Whether a frame is set, so what is drawn now is placed by it. */
    get framed(): boolean {
        return this.frame !== null;
    }

    /** How much the current frame scales lengths: 1 unless a pose grows or shrinks a prop. */
    get frameScale(): number {
        return this.frame ? scratchVector.setFromMatrixColumn(this.frame, 0).length() : 1;
    }

    /** A flat quad. Corner order does not matter: winding follows `normal`. UVs default to planar. */
    quad(input: SlotInput, corners: Quad, normal: Vec3, uvs?: [Vec2, Vec2, Vec2, Vec2]): void {
        const slot = slotOf(input);
        let [a, b, c, d] = corners;
        let [ua, ub, uc, ud] = uvs ?? corners.map((corner) => this.planarUvOf(slot, corner, normal));
        if (isClockwiseAgainst(a, b, c, normal)) {
            [b, d] = [d, b];
            [ub, ud] = [ud, ub];
        }
        const n = this.toChunkDirection(normal);
        const [pa, pb, pc, pd] = [a, b, c, d].map((corner) => this.toChunk(corner));
        this.appendChunkSpace(slot, [pa, pb, pc, pa, pc, pd], [n, n, n, n, n, n], [ua, ub, uc, ua, uc, ud]);
    }

    /** A flat triangle. Corner order does not matter: winding follows `normal`. UVs default to planar. */
    triangle(
        input: SlotInput,
        corners: readonly [Vec3, Vec3, Vec3],
        normal: Vec3,
        uvs?: readonly [Vec2, Vec2, Vec2],
    ): void {
        const slot = slotOf(input);
        let [a, b, c] = corners;
        let [ua, ub, uc] = uvs ?? corners.map((corner) => this.planarUvOf(slot, corner, normal));
        if (isClockwiseAgainst(a, b, c, normal)) {
            [b, c] = [c, b];
            [ub, uc] = [uc, ub];
        }
        const n = this.toChunkDirection(normal);
        this.appendChunkSpace(
            slot,
            [a, b, c].map((corner) => this.toChunk(corner)),
            [n, n, n],
            [ua, ub, uc],
        );
    }

    /**
     * A quad with a normal per corner, for smooth curved surfaces such as terrain. Winding follows the
     * first. UVs default to planar from above.
     */
    smoothQuad(input: SlotInput, corners: Quad, normals: Quad, cornerUvs?: [Vec2, Vec2, Vec2, Vec2]): void {
        const slot = slotOf(input);
        let [a, b, c, d] = corners;
        let [na, nb, nc, nd] = normals;
        let uvs = cornerUvs ?? [a, b, c, d].map((corner) => this.planarUvOf(slot, corner, [0, 1, 0]));
        if (isClockwiseAgainst(a, b, c, na)) {
            [b, d] = [d, b];
            [nb, nd] = [nd, nb];
            uvs = [uvs[0], uvs[3], uvs[2], uvs[1]];
        }
        const [pa, pb, pc, pd] = [a, b, c, d].map((corner) => this.toChunk(corner));
        const [ma, mb, mc, md] = [na, nb, nc, nd].map((normal) => this.toChunkDirection(normal));
        this.appendChunkSpace(
            slot,
            [pa, pb, pc, pa, pc, pd],
            [ma, mb, mc, ma, mc, md],
            [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]],
        );
    }

    /**
     * A piece of ground laid over another, hiding as much of it at each corner as `covers` says, from 0 to 1. Its material
     * breaks the line between the two up into its own grain. Otherwise as {@link smoothQuad}.
     */
    laidQuad(
        material: MaterialKey,
        corners: Quad,
        normals: Quad,
        covers: readonly number[],
        cornerUvs?: [Vec2, Vec2, Vec2, Vec2],
    ): void {
        const slot: BatchSlot = { material, laid: true };
        const bucket = this.bucketOf(slot);
        bucket.covers ??= [];
        const [a, b, c] = corners;
        const isTurned = isClockwiseAgainst(a, b, c, normals[0]);
        const [ca, cb, cc, cd] = isTurned ? [covers[0], covers[3], covers[2], covers[1]] : covers;
        this.smoothQuad(slot, corners, normals, cornerUvs);
        bucket.covers.push(ca, cb, cc, ca, cc, cd);
    }

    /**
     * A triangle with a normal per corner, wound to face the way they point. UVs default to planar,
     * projected along whichever axis `projection` most faces: from above unless told otherwise.
     */
    smoothTriangle(
        input: SlotInput,
        corners: readonly [Vec3, Vec3, Vec3],
        normals: readonly [Vec3, Vec3, Vec3],
        projection: Vec3 = [0, 1, 0],
        cornerUvs?: readonly [Vec2, Vec2, Vec2],
    ): void {
        const slot = slotOf(input);
        let [a, b, c] = corners;
        let [na, nb, nc] = normals;
        let uvs = cornerUvs ? [...cornerUvs] : corners.map((corner) => this.planarUvOf(slot, corner, projection));
        const facing: Vec3 = [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]];
        if (isClockwiseAgainst(a, b, c, facing)) {
            [b, c] = [c, b];
            [nb, nc] = [nc, nb];
            uvs = [uvs[0], uvs[2], uvs[1]];
        }
        this.appendChunkSpace(
            slot,
            [a, b, c].map((corner) => this.toChunk(corner)),
            [na, nb, nc].map((normal) => this.toChunkDirection(normal)),
            uvs,
        );
    }

    /** A horizontal rectangle at `height`, facing up or down. */
    level(input: SlotInput, rect: Rect, height: number, facing: 'up' | 'down' = 'up'): void {
        this.quad(input, levelQuad(rect, height), [0, facing === 'up' ? 1 : -1, 0]);
    }

    /**
     * An axis-aligned box between any two opposite corners. Inside a prop's frame, with every face showing,
     * a box the size of a piece of furniture has its edges eased by the batcher's `propEdgeRadius`.
     */
    box(input: SlotInput, cornerA: Vec3, cornerB: Vec3, hidden: readonly BoxFace[] = []): void {
        const [x0, y0, z0] = cornerA.map((value, axis) => Math.min(value, cornerB[axis]));
        const [x1, y1, z1] = cornerA.map((value, axis) => Math.max(value, cornerB[axis]));
        const min: Vec3 = [x0, y0, z0];
        const max: Vec3 = [x1, y1, z1];
        if (this.frame && !hidden.length && this.easedBox(input, min, max)) return;

        const faces: [BoxFace, Quad, Vec3][] = [
            ['top', axisQuad('y', y1, min, max), [0, 1, 0]],
            ['bottom', axisQuad('y', y0, min, max), [0, -1, 0]],
            ['e', axisQuad('x', x1, min, max), [1, 0, 0]],
            ['w', axisQuad('x', x0, min, max), [-1, 0, 0]],
            ['s', axisQuad('z', z1, min, max), [0, 0, 1]],
            ['n', axisQuad('z', z0, min, max), [0, 0, -1]],
        ];
        for (const [face, corners, normal] of faces) {
            if (!hidden.includes(face)) this.quad(input, corners, normal);
        }
    }

    /**
     * Appends a three.js geometry placed by `matrix` (in the current frame), then disposes of it. UVs are the
     * geometry's own scaled by `uvFactor`, or with `'planar'` projected at the material's real-world scale,
     * as boxes and quads are.
     */
    geometry(input: SlotInput, geometry: BufferGeometry, matrix: Matrix4, uvFactor: Vec2 | 'planar' = [1, 1]): void {
        const flat = geometry.index ? geometry.toNonIndexed() : geometry;
        this.appendShape(input, flat, matrix, uvFactor);
        flat.dispose();
        geometry.dispose();
    }

    /**
     * A shape of many small parts, such as a plant, made once by `make`, remembered under `name` and placed by
     * `matrix` (in the current frame). UVs are the shape's own.
     */
    prepared(input: SlotInput, name: string, make: () => BufferGeometry, matrix: Matrix4): void {
        this.appendShape(input, cachedShape(name, make), matrix);
    }

    /** A vertical cylinder standing on `heightRange[0]`. UVs wrap at the material's real-world scale. */
    cylinder(
        input: SlotInput,
        center: Vec2,
        radius: number,
        heightRange: Vec2,
        options: { segments?: number; topRadius?: number; capped?: boolean } = {},
    ): void {
        const [y0, y1] = heightRange;
        const topRadius = options.topRadius ?? radius;
        const height = y1 - y0;
        const [repeatU, repeatV] = repeatMetersOf(slotOf(input).material);
        const sides = this.sidesOf(options.segments ?? 20, 3, Math.max(radius, topRadius), slenderRadius);
        const segments = sides.drawn;
        const open = options.capped === false;
        const shape = cachedShape(
            `cylinder:${topRadius}:${radius}:${height}:${segments}:${open}`,
            () => new CylinderGeometry(topRadius, radius, height, segments, 1, open),
        );
        const matrix = scratchShapeMatrix.makeTranslation(center[0], y0 + height / 2, center[1]);
        this.appendShape(
            input,
            shape,
            matrix,
            [(Math.PI * 2 * Math.max(radius, topRadius)) / repeatU, height / repeatV],
            1,
            sides.refined / sides.drawn,
        );
    }

    /** A straight round bar from `from` to `to`, open-ended unless `capped`. */
    tube(input: SlotInput, from: Vec3, to: Vec3, radius: number, segments = 10, capped = false): void {
        const start = new Vector3(...from);
        const direction = new Vector3(...to).sub(start);
        const length = direction.length();
        if (length < 1e-6) return;

        const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
        const middle = start.addScaledVector(direction, length / 2);
        const matrix = scratchShapeMatrix.compose(middle, rotation, unitScale);
        const { drawn: around, refined } = this.sidesOf(segments, 3, radius, slenderRadius);
        const shape = cachedShape(
            `tube:${radius}:${length}:${around}:${capped}`,
            () => new CylinderGeometry(radius, radius, length, around, 1, !capped),
        );
        this.appendShape(input, shape, matrix, [1, 1], 1, refined / around);
    }

    /**
     * A round bar from `from` to `to` whose radius runs from `radii[0]` to `radii[1]`, capped unless it `isOpen`:
     * limbs, horns, tapering struts.
     */
    taperedTube(input: SlotInput, from: Vec3, to: Vec3, radii: Vec2, segments = 10, isOpen = false): void {
        const start = new Vector3(...from);
        const direction = new Vector3(...to).sub(start);
        const length = direction.length();
        if (length < 1e-6) return;

        const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
        const middle = start.addScaledVector(direction, length / 2);
        const matrix = scratchShapeMatrix.compose(middle, rotation, unitScale);
        const { drawn: around, refined } = this.sidesOf(segments, 4, Math.max(...radii), slenderRadius);
        // Rounded to a tenth of a millimetre, so tubes alike to that share one mesh, whichever is drawn first.
        const [bottom, top, rounded] = [...radii, length].map((value) => Math.round(value * 1e4) / 1e4);
        const shape = cachedShape(
            `taper:${bottom}:${top}:${rounded}:${around}:${isOpen}`,
            () => new CylinderGeometry(top, bottom, rounded, around, 1, isOpen),
        );
        this.appendShape(input, shape, matrix, 'planar', 1, refined / around);
    }

    /**
     * A sphere stretched to `radii` along its own x, y and z, its y axis turned to point along `up` and then
     * spun `spin` radians about it: heads, torsos, pebbles, eggs, cushions.
     */
    ellipsoid(input: SlotInput, center: Vec3, radii: Vec3, up: Vec3 = [0, 1, 0], spin = 0, segments = 12): void {
        const direction = new Vector3(...up).normalize();
        const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction);
        if (spin) rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));
        const matrix = scratchShapeMatrix.compose(new Vector3(...center), rotation, new Vector3(...radii));
        const { drawn: around, refined } = this.sidesOf(
            segments,
            5,
            Math.max(...radii),
            smallRadius,
            // A flat one, such as a leaf or a fold of cloth, is round nowhere that shows.
            this.closeSides(Math.min(...radii), closeRound.mostOfBall),
        );
        const rowsOf = (sides: number) => Math.max(4, Math.ceil(sides * 0.6));
        const shape = cachedShape(`unitSphere:${around}`, () => new SphereGeometry(1, around, rowsOf(around)));
        const heavier = (refined * (rowsOf(refined) - 1)) / (around * (rowsOf(around) - 1));
        this.appendShape(input, shape, matrix, 'planar', 2, heavier);
    }

    /**
     * A lathed solid (see {@link lathe}) squashed by `scale` along its own axes and turned by `rotation`
     * (Euler angles, XYZ) about `base`: a flattened torso, a drape, a tilted bowl.
     */
    shapedLathe(
        input: SlotInput,
        base: Vec3,
        profile: readonly Vec2[],
        options: { scale?: Vec3; rotation?: Vec3; segments?: number } = {},
    ): void {
        const [wide, , deep] = options.scale ?? [1, 1, 1];
        const widest = Math.max(...profile.map(([radius]) => radius)) * Math.max(wide, deep);
        const { drawn: around, refined } = this.sidesOf(options.segments ?? 20, 5, widest, 0);
        const shape = latheShape(profile, around);
        const matrix = scratchShapeMatrix.compose(
            new Vector3(...base),
            new Quaternion().setFromEuler(new Euler(...(options.rotation ?? [0, 0, 0]))),
            new Vector3(...(options.scale ?? [1, 1, 1])),
        );
        this.appendShape(input, shape, matrix, 'planar', 1, refined / around);
    }

    sphere(input: SlotInput, center: Vec3, radius: number, segments = 16): void {
        const matrix = scratchShapeMatrix.makeTranslation(...center);
        const { drawn: around, refined } = this.sidesOf(
            segments,
            4,
            radius,
            smallRadius,
            this.closeSides(radius, closeRound.mostOfBall),
        );
        const wantedOf = (sides: number) => Math.max(3, Math.ceil(sides * 0.75));
        // Half as many rows as sides leaves it as round seen from beside as from above.
        const rows = Math.min(wantedOf(around), Math.max(8, Math.ceil(around / 2)));
        const shape = cachedShape(`sphere:${radius}:${around}`, () => new SphereGeometry(radius, around, rows));
        this.withoutHolding(() => this.appendShape(input, shape, matrix));
        // It weighs in a room what one with every row wanted would.
        this.growing(2, () => this.hold(2 * refined * (wantedOf(refined) - 1)));
    }

    /**
     * A solid modelled as a distance field (see `sculpt/sdf.ts`), meshed with cubes `cell` metres across in
     * its own frame (finer at higher detail) and remembered under `name`, which must say everything that
     * shapes it. `solid` is only called when no mesh is remembered, and `settle` then has the last word on
     * the mesh.
     */
    sculpture(
        input: SlotInput,
        name: string,
        cell: number,
        solid: () => Solid,
        settle: (mesh: SculptedMesh) => SculptedMesh = (mesh) => mesh,
    ): void {
        const size = cell / Math.max(this.detail, 0.25);
        const geometry = sculptedGeometry(`${name}@${size.toFixed(4)}`, () => settle(meshSolid(solid(), size)));
        if (geometry.attributes.position.count) this.appendShape(input, geometry, identity, 'planar', 2);
    }

    /**
     * Triangles as `make` has them at any detail, such as a sculpture made of flat planes, remembered under `name` as
     * {@link sculpture} is.
     */
    faceted(input: SlotInput, name: string, make: () => SculptedMesh): void {
        this.appendShape(input, sculptedGeometry(name, make), identity, 'planar');
    }

    /**
     * Triangles cut for one place alone, as a thing on uneven ground is, and so not remembered. They count in
     * {@link layoutTriangles} as the same thing on level ground does, which `level` has as {@link faceted} is given it.
     */
    facetedOnce(input: SlotInput, mesh: SculptedMesh, level: { name: string; make: () => SculptedMesh }): void {
        const { count } = sculptedGeometry(level.name, level.make).attributes.position;
        this.weighing(count / 3, () => this.appendShape(input, geometryOf(mesh), identity, 'planar'));
    }

    /**
     * A sculpture scanned in a museum (`sculpt/scans.ts`) as it was carved, its fine surface from detail 1
     * up and its coarse one below, or always its coarse one where many stand together. One no taller than
     * `scanFineness.tallest` shows its fine surface only from near by, and its coarse one from far off and to the
     * sun. It counts in {@link layoutTriangles} as its fine surface, whichever is drawn.
     */
    scan(input: SlotInput, id: ScanId, coarse = false): void {
        const [, [, tall]] = scanBounds(id);
        const make = (fine: boolean) => scanMesh(id, fine);
        this.carved(input, { name: `scan:${id}`, tall, triangles: scanTriangles(id), make }, coarse);
    }

    /**
     * A sculpture `tall` metres tall that `make` has both fine, in `triangles`, and coarse, remembered under `name` and
     * drawn the one way near by and the other far off, as {@link scan} says.
     */
    carved(
        input: SlotInput,
        {
            name,
            tall,
            triangles,
            make,
        }: { name: string; tall: number; triangles: number; make: (fine: boolean) => SculptedMesh },
        coarse = false,
    ): void {
        const append = (fine: boolean) => {
            const geometry = sculptedGeometry(`${name}:${fine}`, () => make(fine));
            const laid = geometry.hasAttribute('uv') ? undefined : 'planar';
            this.withoutHolding(() => this.appendShape(input, geometry, identity, laid));
        };
        const { metres, tallest } = scanFineness;
        const fine = !coarse && this.detail >= 1;
        if (!fine || this.seen || tall * this.frameScale > tallest) append(fine);
        else {
            this.seenAt({ kind: 'within', metres }, () => append(true));
            this.seenAt({ kind: 'beyond', metres }, () => append(false));
        }
        this.hold(triangles);
    }

    /**
     * A flame burning upwards from `foot`, `height` metres tall, in a `flame` material: one card, which the
     * shader turns to the eye (`materials/flameMaterial.ts`). Its normals run across it and its texture
     * coordinates are the metres across from its middle and the flame's heights up, so the shader finds its foot.
     * It counts as `weight` triangles in {@link layoutTriangles}.
     */
    flame(input: SlotInput, foot: Vec3, height: number, weight: number): void {
        const { halfWidth, top } = flameCard;
        const tall = height * this.frameScale;
        const half = tall * halfWidth;
        const [x, y, z] = this.toChunk(foot);
        const corner = (side: -1 | 1, up: number): Vec3 => [x + side * half, y + up * tall, z];
        const corners = [corner(-1, 0), corner(1, 0), corner(1, top), corner(-1, 0), corner(1, top), corner(-1, top)];
        const uvs: Vec2[] = [
            [-half, 0],
            [half, 0],
            [half, top],
            [-half, 0],
            [half, top],
            [-half, top],
        ];
        this.withoutHolding(() =>
            this.appendChunkSpace(
                slotOf(input),
                corners,
                corners.map((): Vec3 => [1, 0, 0]),
                uvs,
            ),
        );
        this.hold(weight);
    }

    /** The side of a vertical cylinder, facing out of or into it, without caps. */
    ring(input: SlotInput, center: Vec2, radius: number, heightRange: Vec2, facing: 'outward' | 'inward'): void {
        this.growing(1, () => {
            const segments = this.segments(40, 8);
            const sign = facing === 'outward' ? 1 : -1;
            const [y0, y1] = heightRange;
            const slot = slotOf(input);
            const [repeatU, repeatV] = repeatMetersOf(slot.material);
            for (let i = 0; i < segments; i++) {
                const angles = [i, i + 1].map((step) => (step / segments) * Math.PI * 2);
                const [c0, c1] = angles.map(Math.cos);
                const [s0, s1] = angles.map(Math.sin);
                const corners: Quad = [
                    [center[0] + c0 * radius, y0, center[1] + s0 * radius],
                    [center[0] + c1 * radius, y0, center[1] + s1 * radius],
                    [center[0] + c1 * radius, y1, center[1] + s1 * radius],
                    [center[0] + c0 * radius, y1, center[1] + s0 * radius],
                ];
                const [u0, u1] = angles.map((angle) => (angle * radius) / repeatU);
                const uvs: [Vec2, Vec2, Vec2, Vec2] = [
                    [u0, y0 / repeatV],
                    [u1, y0 / repeatV],
                    [u1, y1 / repeatV],
                    [u0, y1 / repeatV],
                ];
                const middle = (angles[0] + angles[1]) / 2;
                this.quad(slot, corners, [Math.cos(middle) * sign, 0, Math.sin(middle) * sign], uvs);
            }
        });
    }

    /** A horizontal disc, or an annulus when `radii[0] > 0`. */
    disc(input: SlotInput, center: Vec2, radii: Vec2, height: number, facing: 'up' | 'down' = 'up'): void {
        this.growing(1, () => {
            const segments = this.segments(40, 8);
            const normal: Vec3 = facing === 'up' ? [0, 1, 0] : [0, -1, 0];
            const [inner, outer] = radii;
            const point = (radius: number, angle: number): Vec3 => [
                center[0] + Math.cos(angle) * radius,
                height,
                center[1] + Math.sin(angle) * radius,
            ];
            for (let i = 0; i < segments; i++) {
                const a0 = (i / segments) * Math.PI * 2;
                const a1 = ((i + 1) / segments) * Math.PI * 2;
                this.quad(input, [point(inner, a0), point(outer, a0), point(outer, a1), point(inner, a1)], normal);
            }
        });
    }

    /** A box between two opposite corners with its edges rounded off by `radius`. */
    roundedBox(input: SlotInput, cornerA: Vec3, cornerB: Vec3, radius: number, segments = 1): void {
        const size = cornerA.map((value, axis) => Math.abs(cornerB[axis] - value));
        const center = cornerA.map((value, axis) => (value + cornerB[axis]) / 2);
        const rounding = Math.min(radius, ...size.map((length) => length / 2 - 0.001));
        this.withoutRefinement(() => {
            const steps = this.segments(segments, 1);
            const shape = cachedShape(
                `roundedBox:${size.join(':')}:${steps}:${rounding}`,
                () => new RoundedBoxGeometry(size[0], size[1], size[2], steps, Math.max(0.001, rounding)),
            );
            this.appendShape(
                input,
                shape,
                scratchShapeMatrix.makeTranslation(center[0], center[1], center[2]),
                'planar',
                2,
            );
        });
    }

    /**
     * An upright box on `rect` from `heights[0]` to `heights[1]`, its four vertical edges rounded over
     * `radius`: a bullnosed pier or column shaft. Textures run round it.
     */
    roundedPillar(
        input: SlotInput,
        rect: Rect,
        heights: Vec2,
        radius: number,
        hidden: readonly ('top' | 'bottom')[] = [],
    ): void {
        const rounding = Math.min(radius, (rect.x1 - rect.x0) / 2 - 0.001, (rect.z1 - rect.z0) / 2 - 0.001);
        if (rounding < 0.005) {
            this.box(input, [rect.x0, heights[0], rect.z0], [rect.x1, heights[1], rect.z1], hidden);
            return;
        }
        this.growing(1, () => {
            const count = this.segments(Math.max(2, Math.round(rounding * 40)), 2);
            const centers: Vec2[] = [
                [rect.x1 - rounding, rect.z1 - rounding],
                [rect.x0 + rounding, rect.z1 - rounding],
                [rect.x0 + rounding, rect.z0 + rounding],
                [rect.x1 - rounding, rect.z0 + rounding],
            ];
            // Round each corner from where one side leaves it to where the next begins, so a side's two ends
            // share its facing and it shades flat.
            const outline = centers.flatMap(([x, z], corner) =>
                Array.from({ length: count + 1 }, (_, step) => {
                    const angle = (corner + step / count) * (Math.PI / 2);
                    const normal: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
                    const point: Vec2 = [x + normal[0] * rounding, z + normal[2] * rounding];
                    return { point, normal };
                }),
            );
            const [repeatU, repeatV] = repeatMetersOf(slotOf(input).material);
            const [y0, y1] = heights;
            let distance = 0;
            outline.forEach((from, index) => {
                const to = outline[(index + 1) % outline.length];
                const length = distanceBetween(from.point, to.point);
                if (length < 1e-6) return;

                const [u0, u1] = [distance / repeatU, (distance + length) / repeatU];
                distance += length;
                this.smoothQuad(
                    input,
                    [
                        [from.point[0], y0, from.point[1]],
                        [to.point[0], y0, to.point[1]],
                        [to.point[0], y1, to.point[1]],
                        [from.point[0], y1, from.point[1]],
                    ],
                    [from.normal, to.normal, to.normal, from.normal],
                    [
                        [u0, y0 / repeatV],
                        [u1, y0 / repeatV],
                        [u1, y1 / repeatV],
                        [u0, y1 / repeatV],
                    ],
                );
            });
            const points = outline.map(({ point }) => point);
            if (!hidden.includes('top')) this.polygon(input, points, y1, 'up');
            if (!hidden.includes('bottom')) this.polygon(input, points, y0, 'down');
        });
    }

    /** A box `size` big around `center`, turned by `rotation` (Euler angles in radians, XYZ order). */
    orientedBox(input: SlotInput, center: Vec3, size: Vec3, rotation: Vec3, radius = 0): void {
        const matrix = scratchShapeMatrix.compose(
            scratchVector.set(...center),
            new Quaternion().setFromEuler(new Euler(...rotation)),
            unitScale,
        );
        const rounding = Math.min(radius, ...size.map((length) => length / 2 - 0.001));
        const shape = cachedShape(`orientedBox:${size.join(':')}:${Math.max(rounding, 0)}`, () =>
            rounding > 0 ? new RoundedBoxGeometry(size[0], size[1], size[2], 1, rounding) : new BoxGeometry(...size),
        );
        this.appendShape(input, shape, matrix, 'planar');
    }

    /**
     * A solid of revolution around the vertical axis through `base`: `profile` lists `[radius, height]`
     * points from bottom to top, as on a lathe. Vases, lamp bases, bollards, turned legs. `stretch` draws it
     * oval, its radius scaled along x and along z: a toilet bowl, a basin.
     */
    lathe(input: SlotInput, base: Vec3, profile: readonly Vec2[], segments = 24, stretch: Vec2 = [1, 1]): void {
        const widest = Math.max(...profile.map(([radius]) => radius)) * Math.max(...stretch);
        const { drawn: around, refined } = this.sidesOf(segments, 5, widest, smallRadius);
        const shape = latheShape(profile, around);
        const matrix = scratchShapeMatrix.makeScale(stretch[0], 1, stretch[1]).setPosition(...base);
        this.appendShape(input, shape, matrix, 'planar', 1, refined / around);
    }

    /**
     * A ring of tube `tube` thick, `radius` from `center`, lying in the plane facing `axis`. `arc` draws
     * only part of it, starting along the plane's first axis. Rims, handles, hoops, wreaths.
     */
    torus(
        input: SlotInput,
        center: Vec3,
        radius: number,
        tube: number,
        options: { axis?: 'x' | 'y' | 'z'; arc?: number; turn?: number } = {},
    ): void {
        const axis = options.axis ?? 'y';
        const rotation = new Euler(axis === 'y' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, options.turn ?? 0);
        const matrix = scratchShapeMatrix.compose(
            scratchVector.set(...center),
            new Quaternion().setFromEuler(rotation),
            unitScale,
        );
        const arc = options.arc ?? Math.PI * 2;
        const wanted = Math.max(8, Math.round((radius * 48 * arc) / (Math.PI * 2)));
        // Joints as far apart as leaves a wide ring within 2 mm of a true circle.
        const enough = Math.max(8, Math.round((50 * Math.sqrt(radius) * arc) / (Math.PI * 2)));
        // Finer than that, no detail shows.
        const plain = Math.min(this.segments(Math.min(wanted, enough), 4), Math.max(enough, 4));
        const around = Math.max(plain, Math.round((this.closeSides(radius) * arc) / (Math.PI * 2)));
        // A thin wire needs few sides round its section: a plate's rim or a napkin ring is a millimetre or two.
        const radial = this.segments(clamp(Math.round(tube * 400), 4, 8), 3);
        const shape = cachedShape(
            `torus:${radius}:${tube}:${radial}:${around}:${arc}`,
            () => new TorusGeometry(radius, tube, radial, around, arc),
        );
        this.withoutHolding(() => this.appendShape(input, shape, matrix, 'planar'));
        // A ring weighs in a room as it always has, eight sides round its section, however thin it is drawn.
        this.growing(0, () => this.hold(2 * 8 * wanted));
    }

    /**
     * A flat outline extruded across x from `xRange[0]` to `xRange[1]`: `outline` lists `[z, y]` points, as
     * the shape seen from the side. With `bevel`, its edges are rounded off. Car bodies, chair sides, signs.
     */
    extrudeSide(input: SlotInput, given: readonly Vec2[], xRange: Vec2, bevel = 0): void {
        // A point repeated (as clipping an outline leaves) would make a side of no size, and no facing.
        const outline = given.filter((point, index) => {
            const next = given[(index + 1) % given.length];
            return distanceBetween(next, point) > 1e-5;
        });
        if (outline.length < 3) return;
        const width = xRange[1] - xRange[0] - bevel * 2;
        const [bevelSegments, curveSegments] = [this.segments(2, 1), this.segments(8, 2)];
        const geometry = cachedShape(`extrude:${outline.join(';')}:${width}:${bevel}:${bevelSegments}`, () => {
            const shape = new Shape(outline.map(([z, y]) => new Vector2(z, y)));
            return new ExtrudeGeometry(shape, {
                depth: Math.max(0.001, width),
                bevelEnabled: bevel > 0,
                bevelThickness: bevel,
                bevelSize: bevel,
                bevelSegments,
                curveSegments,
            });
        });
        const matrix = scratchShapeMatrix.makeTranslation(xRange[1] - bevel, 0, 0).multiply(quarterTurnBack);
        this.appendShape(input, geometry, matrix, 'planar', 1);
    }

    /**
     * A flat horizontal outline at `height` minus its `holes`, facing up or down: any simple polygon, in
     * either winding, such as a curved landing or a slanted slab.
     */
    polygon(
        input: SlotInput,
        outline: readonly Vec2[],
        height: number,
        facing: 'up' | 'down' = 'up',
        holes: readonly (readonly Vec2[])[] = [],
    ): void {
        const slot = slotOf(input);
        const contour = outline.map(([x, z]) => new Vector2(x, z));
        const holeContours = holes.map((hole) => hole.map(([x, z]) => new Vector2(x, z)));
        const triangles = ShapeUtils.triangulateShape(contour, holeContours);
        const all = [...contour, ...holeContours.flat()];
        const normal: Vec3 = [0, facing === 'up' ? 1 : -1, 0];
        const n = this.toChunkDirection(normal);
        for (const [i, j, k] of triangles) {
            let [a, b, c] = [all[i], all[j], all[k]].map((point): Vec3 => [point.x, height, point.y]);
            if (isClockwiseAgainst(a, b, c, normal)) [b, c] = [c, b];
            const uvs = [a, b, c].map((point) => this.planarUvOf(slot, point, normal));
            const positions = [a, b, c].map((point) => this.toChunk(point));
            this.appendChunkSpace(slot, positions, [n, n, n], uvs);
        }
    }

    /**
     * A vertical surface along `path`, between `heights`: a curved or slanted wall face. `facing` 1 faces
     * the inside of a path that turns with growing angle (a circle traced as `[cos a, sin a]`), -1 the
     * outside. Smooth paths share normals at their corners; textures run along the path's length.
     */
    wall(
        input: SlotInput,
        path: readonly Vec2[],
        heights: Vec2,
        facing: 1 | -1,
        options: { closed?: boolean; smooth?: boolean } = {},
    ): void {
        const slot = slotOf(input);
        const points = options.closed ? [...path, path[0]] : [...path];
        const [repeatU, repeatV] = repeatMetersOf(slot.material);
        const [y0, y1] = heights;
        const normals = points.slice(1).map((point, index) => sideNormal(points[index], point, facing));
        const last = normals.length - 1;
        const vertexNormal = (index: number): Vec3 => {
            const before = index > 0 ? normals[index - 1] : options.closed ? normals[last] : normals[0];
            const after = index <= last ? normals[index] : options.closed ? normals[0] : normals[last];
            const sum: Vec3 = [before[0] + after[0], 0, before[2] + after[2]];
            const length = Math.hypot(sum[0], sum[2]) || 1;
            return [sum[0] / length, 0, sum[2] / length];
        };
        let distance = 0;
        for (let i = 0; i <= last; i++) {
            const [a, b] = [points[i], points[i + 1]];
            const length = distanceBetween(a, b);
            if (length < 1e-6) continue;

            const [u0, u1] = [distance / repeatU, (distance + length) / repeatU];
            distance += length;
            const corners: Quad = [
                [a[0], y0, a[1]],
                [b[0], y0, b[1]],
                [b[0], y1, b[1]],
                [a[0], y1, a[1]],
            ];
            const uvs: [Vec2, Vec2, Vec2, Vec2] = [
                [u0, y0 / repeatV],
                [u1, y0 / repeatV],
                [u1, y1 / repeatV],
                [u0, y1 / repeatV],
            ];
            if (!options.smooth) {
                this.quad(slot, corners, normals[i], uvs);
                continue;
            }
            const [na, nb] = [vertexNormal(i), vertexNormal(i + 1)];
            this.appendQuad(slot, corners, [na, nb, nb, na], uvs, normals[i]);
        }
    }

    /** A solid with a horizontal outline from `heights[0]` to `heights[1]`: a slab, a wedge, a slanted pier. */
    prism(
        input: SlotInput,
        outline: readonly Vec2[],
        heights: Vec2,
        options: { hidden?: readonly ('top' | 'bottom')[]; sides?: SlotInput; smooth?: boolean } = {},
    ): void {
        const hidden = options.hidden ?? [];
        if (!hidden.includes('top')) this.polygon(input, outline, heights[1], 'up');
        if (!hidden.includes('bottom')) this.polygon(input, outline, heights[0], 'down');
        const outward = signedArea(outline) > 0 ? -1 : 1;
        this.wall(options.sides ?? input, outline, heights, outward, { closed: true, smooth: options.smooth });
    }

    /** Quads between two polylines of as many points, such as a ramp or a stair's soffit, facing `toward`. */
    strip(input: SlotInput, a: readonly Vec3[], b: readonly Vec3[], toward: Vec3): void {
        for (let i = 0; i < a.length - 1; i++) {
            const quad: Quad = [a[i], a[i + 1], b[i + 1], b[i]];
            const e1 = minus(a[i + 1], a[i]);
            const e2 = minus(b[i], a[i]);
            const cross: Vec3 = [
                e1[1] * e2[2] - e1[2] * e2[1],
                e1[2] * e2[0] - e1[0] * e2[2],
                e1[0] * e2[1] - e1[1] * e2[0],
            ];
            const length = Math.hypot(...cross);
            if (length < 1e-9) continue;

            const sign = dot(cross, toward) < 0 ? -1 : 1;
            this.quad(input, quad, [
                (cross[0] / length) * sign,
                (cross[1] / length) * sign,
                (cross[2] / length) * sign,
            ]);
        }
    }

    entries(): BatchedGeometry[] {
        return [...this.buckets.values()]
            .map((bucket) => ({ slot: bucket.slot, ...soundTriangles(this.lifted(bucket)) }))
            .filter((entry) => entry.positions.length);
    }

    /** A bucket's corners lifted by the swell, their normals leaning as its slopes do, and what carries them with them. */
    private lifted(bucket: Bucket): Bucket {
        const { swell } = this;
        if (!swell) return bucket;

        const { still, moved } = this.partedBySwell(bucket);
        const { hangs, drives } = moved;
        // What hangs or is driven keeps its corners as they are, each with the pivot that carries it.
        // Nor does what only throws a shade need to follow the slope between its corners.
        const isWhole = hangs || drives || bucket.slot.seen?.metres === Number.POSITIVE_INFINITY;
        const { positions, normals, uvs } = isWhole ? moved : cutAlongCreases(moved, swell);
        for (let corner = 0; corner < positions.length / 3; corner++) {
            const at = corner * 3;
            const point: Vec2 = [positions[at], positions[at + 2]];
            positions[at + 1] += swellAt(swell, point);
            const [slopeX, slopeZ] = swellSlope(swell, point);
            const [x, y, z] = [
                normals[at] - slopeX * normals[at + 1],
                normals[at + 1],
                normals[at + 2] - slopeZ * normals[at + 1],
            ];
            const length = Math.hypot(x, y, z) || 1;
            [normals[at], normals[at + 1], normals[at + 2]] = [x / length, y / length, z / length];
            if (hangs) hangs[corner * 4 + 1] += swellAt(swell, [hangs[corner * 4], hangs[corner * 4 + 2]]);
            if (drives) liftDrive(drives, corner, (pivot) => swellAt(swell, pivot));
        }
        if (!still.positions.length)
            return { slot: bucket.slot, positions, normals, uvs, ...(hangs && { hangs }), ...(drives && { drives }) };

        return {
            slot: bucket.slot,
            positions: still.positions.concat(positions),
            normals: still.normals.concat(normals),
            uvs: still.uvs.concat(uvs),
            ...(hangs ? { hangs: (still.hangs ?? []).concat(hangs) } : {}),
            ...(drives ? { drives: (still.drives ?? []).concat(drives) } : {}),
        };
    }

    /** Copies of the corners of a bucket drawn {@link steadily}, and of all the others, which the swell moves. */
    private partedBySwell(bucket: Bucket): { still: Bucket; moved: Bucket } {
        const { slot, positions, normals, uvs, hangs, drives } = bucket;
        const steady = this.steady.get(bucket) ?? [];
        const count = positions.length / 3;
        const edges = [0, ...steady.flat(), count];
        const between: Vec2[] = [];
        for (let index = 0; index < edges.length; index += 2) between.push([edges[index], edges[index + 1]]);
        const taken = (ranges: readonly Vec2[]): Bucket => {
            const from = (values: readonly number[], stride: number) =>
                ranges.length === 1
                    ? values.slice(ranges[0][0] * stride, ranges[0][1] * stride)
                    : ranges.flatMap(([first, last]) => values.slice(first * stride, last * stride));
            return {
                slot,
                positions: from(positions, 3),
                normals: from(normals, 3),
                uvs: from(uvs, 2),
                ...(hangs ? { hangs: from(hangs, 4) } : {}),
                ...(drives ? { drives: from(drives, driveStride) } : {}),
            };
        };
        return { still: taken(steady), moved: taken(between) };
    }

    /**
     * Draws a box with its edges eased, if it is big enough to show it and small enough to be furniture
     * rather than a wall or a floor; says whether it did.
     */
    private easedBox(input: SlotInput, min: Vec3, max: Vec3): boolean {
        const size = minus(max, min);
        const [smallest, largest] = [Math.min(...size), Math.max(...size)];
        const { thinnest, largest: longest, leastDetail } = easedBoxLimits;
        if (this.propEdgeRadius <= 0 || this.detail < leastDetail || smallest < thinnest || largest > longest)
            return false;

        const radius = Math.min(this.propEdgeRadius, smallest * 0.3);
        const shape = cachedShape(`easedBox:${size.join(':')}:${radius}`, () => easedBoxGeometry(size, radius));
        const center = min.map((value, axis) => (value + max[axis]) / 2);
        this.appendShape(input, shape, scratchShapeMatrix.makeTranslation(center[0], center[1], center[2]), 'planar');
        return true;
    }

    /**
     * The texture coordinates a flat face facing `normal` gives `point` (in the current frame), so a curved
     * surface drawn by hand can run on from it without a seam.
     */
    planarUvOf(input: SlotInput, point: Vec3, normal: Vec3): Vec2 {
        const slot = slotOf(input);
        const local = !!this.frame;
        const world: Vec3 = local ? point : [point[0] + this.origin[0], point[1], point[2] + this.origin[1]];
        return planarUv(world, normal, repeatMetersOf(slot.material));
    }

    private toChunkDirection(direction: Vec3): Vec3 {
        if (!this.frame) return direction;

        scratchVector.set(...direction).transformDirection(this.frame);
        return [scratchVector.x, scratchVector.y, scratchVector.z];
    }

    private bucketOf(given: BatchSlot): Bucket {
        const slot: BatchSlot = {
            ...given,
            ...(this.isIndoors && { indoors: true }),
            ...(this.seen && { seen: this.seen }),
        };
        const channel = this.carrier?.channel;
        const key = channel ? `${slotKey(slot)}:${channel}` : slotKey(slot);
        let bucket = this.buckets.get(key);
        if (!bucket) {
            bucket = { slot, positions: [], normals: [], uvs: [], ...(channel ? { [channel]: [] } : {}) };
            this.buckets.set(key, bucket);
        }
        return bucket;
    }

    /** A quad with its own normals and UVs, wound to face `faceNormal`. */
    private appendQuad(slot: BatchSlot, corners: Quad, normals: Quad, uvs: [Vec2, Vec2, Vec2, Vec2], faceNormal: Vec3) {
        let [a, b, c, d] = corners;
        let [na, nb, nc, nd] = normals;
        let [ua, ub, uc, ud] = uvs;
        if (isClockwiseAgainst(a, b, c, faceNormal)) {
            [b, d] = [d, b];
            [nb, nd] = [nd, nb];
            [ub, ud] = [ud, ub];
        }
        const [pa, pb, pc, pd] = [a, b, c, d].map((corner) => this.toChunk(corner));
        const [ma, mb, mc, md] = [na, nb, nc, nd].map((normal) => this.toChunkDirection(normal));
        this.appendChunkSpace(slot, [pa, pb, pc, pa, pc, pd], [ma, mb, mc, ma, mc, md], [ua, ub, uc, ua, uc, ud]);
    }

    private appendChunkSpace(slot: BatchSlot, positions: Vec3[], normals: Vec3[], uvs: Vec2[]): void {
        const bucket = this.bucketOf(slot);
        this.hold(positions.length / 3);
        for (let i = 0; i < positions.length; i++) {
            const p = positions[i];
            const n = normals[i];
            const uv = uvs[i];
            bucket.positions.push(p[0], p[1], p[2]);
            bucket.normals.push(n[0], n[1], n[2]);
            bucket.uvs.push(uv[0], uv[1]);
        }
    }

    /**
     * Copies a non-indexed shape placed by `matrix` (in the current frame) into its bucket, transforming
     * as it goes. Planar UVs are projected from the shape's place before the frame, as quads' are. It weighs
     * `heavier` times what it has, where it is drawn plainer than the room's detail (see {@link sidesOf}).
     */
    private appendShape(
        input: SlotInput,
        shape: BufferGeometry,
        matrix: Matrix4,
        uvFactor: Vec2 | 'planar' = [1, 1],
        growth = 0,
        heavier = 1,
    ) {
        const slot = slotOf(input);
        const bucket = this.bucketOf(slot);
        this.growing(growth, () => this.hold((shape.attributes.position.count / 3) * heavier));
        const transform = this.frame ? scratchTransform.multiplyMatrices(this.frame, matrix) : matrix;
        const t = transform.elements;
        const n = scratchNormalMatrix.getNormalMatrix(transform).elements;
        const m = matrix.elements;
        const ln = scratchLocalNormalMatrix.getNormalMatrix(matrix).elements;
        const position = shape.attributes.position.array;
        const normal = shape.attributes.normal.array;
        const uv = shape.attributes.uv?.array;
        const [repeatU, repeatV] = repeatMetersOf(slot.material);
        const [offsetX, offsetZ] = this.frame ? [0, 0] : this.origin;
        const count = shape.attributes.position.count;
        for (let i = 0; i < count; i++) {
            const x = position[i * 3];
            const y = position[i * 3 + 1];
            const z = position[i * 3 + 2];
            const nx = normal[i * 3];
            const ny = normal[i * 3 + 1];
            const nz = normal[i * 3 + 2];
            bucket.positions.push(
                t[0] * x + t[4] * y + t[8] * z + t[12],
                t[1] * x + t[5] * y + t[9] * z + t[13],
                t[2] * x + t[6] * y + t[10] * z + t[14],
            );
            const cx = n[0] * nx + n[3] * ny + n[6] * nz;
            const cy = n[1] * nx + n[4] * ny + n[7] * nz;
            const cz = n[2] * nx + n[5] * ny + n[8] * nz;
            const length = Math.hypot(cx, cy, cz) || 1;
            bucket.normals.push(cx / length, cy / length, cz / length);
            if (uvFactor !== 'planar') {
                bucket.uvs.push(uv ? uv[i * 2] * uvFactor[0] : 0, uv ? uv[i * 2 + 1] * uvFactor[1] : 0);
                continue;
            }
            const lx = m[0] * x + m[4] * y + m[8] * z + m[12] + offsetX;
            const ly = m[1] * x + m[5] * y + m[9] * z + m[13];
            const lz = m[2] * x + m[6] * y + m[10] * z + m[14] + offsetZ;
            const ax = Math.abs(ln[0] * nx + ln[3] * ny + ln[6] * nz);
            const ay = Math.abs(ln[1] * nx + ln[4] * ny + ln[7] * nz);
            const az = Math.abs(ln[2] * nx + ln[5] * ny + ln[8] * nz);
            if (ay >= ax && ay >= az) bucket.uvs.push(lx / repeatU, lz / repeatV);
            else if (ax >= az) bucket.uvs.push(lz / repeatU, ly / repeatV);
            else bucket.uvs.push(lx / repeatU, ly / repeatV);
        }
    }
}
