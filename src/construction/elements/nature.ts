import {
    BufferAttribute,
    BufferGeometry,
    CatmullRomCurve3,
    IcosahedronGeometry,
    Matrix4,
    Quaternion,
    Vector3,
} from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * Shapes that grew or weathered rather than were built: limbs that bend as they go and are never quite
 * round, and lumps of rock or leaves that bulge, dent and break off flat where something split them.
 * Nothing here is a box, and nothing here stands quite straight.
 */

const identity = new Matrix4();

/** A random direction, even over the sphere. */
const anyDirection = (context: ChunkContext): Vector3 => {
    const y = context.random.range(-1, 1);
    const angle = context.random.range(0, Math.PI * 2);
    const ring = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
};

/**
 * Normals for a triangle soup, each the average of the faces round its corner that turn less than
 * `crease` radians away from its own face: smooth over a bulge, sharp along a break.
 */
const creasedNormals = (geometry: BufferGeometry, crease: number): void => {
    const position = geometry.attributes.position;
    const faces = position.count / 3;
    const faceNormals: Vector3[] = [];
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    const corners = new Map<string, number[]>();
    const keyOf = (index: number) =>
        `${Math.round(position.getX(index) * 1e4)},${Math.round(position.getY(index) * 1e4)},${Math.round(position.getZ(index) * 1e4)}`;
    for (let face = 0; face < faces; face++) {
        a.fromBufferAttribute(position, face * 3);
        b.fromBufferAttribute(position, face * 3 + 1);
        c.fromBufferAttribute(position, face * 3 + 2);
        const normal = new Vector3().subVectors(c, b).cross(new Vector3().subVectors(a, b));
        // A face folded flat by the cuts still needs a direction: up is as good as any.
        faceNormals.push(normal.lengthSq() > 1e-12 ? normal.normalize() : new Vector3(0, 1, 0));
        for (let corner = 0; corner < 3; corner++) {
            const key = keyOf(face * 3 + corner);
            const list = corners.get(key);
            if (list) list.push(face);
            else corners.set(key, [face]);
        }
    }
    const limit = Math.cos(crease);
    const normals = new Float32Array(position.count * 3);
    const sum = new Vector3();
    for (let index = 0; index < position.count; index++) {
        const own = faceNormals[Math.floor(index / 3)];
        sum.set(0, 0, 0);
        for (const face of corners.get(keyOf(index)) ?? []) {
            if (faceNormals[face].dot(own) >= limit) sum.add(faceNormals[face]);
        }
        if (sum.lengthSq() < 1e-12) sum.copy(own);
        sum.normalize();
        normals.set([sum.x, sum.y, sum.z], index * 3);
    }
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
};

export type LumpOptions = {
    /** Half its size along its own x, y and z before it is turned. */
    radii: Vec3;
    /** How far it bulges and dents, as a fraction of its size. */
    roughness?: number;
    /** How many flat faces are broken off it, as rock splits; none for leaves or moss. */
    facets?: number;
    /** How deep those breaks cut, as a fraction of its size. */
    cut?: number;
    /** How much its underside slumps and spreads, as a heavy thing settles. */
    sag?: number;
    /** 1 for something small or far off, 2 for anything that fills the eye. */
    detail?: 1 | 2;
    /** Which way its own y points, and how far it is spun about that. */
    up?: Vec3;
    spin?: number;
};

/**
 * A lump centred on `center`: a boulder, a crag, a clump of leaves, a heap of moss. Broad bulges and
 * dents, never symmetrical, with flat breaks across it where `facets` asks for rock.
 */
export const addLump = (context: ChunkContext, material: MaterialKey, center: Vec3, options: LumpOptions): void => {
    const { random } = context;
    const rough = options.roughness ?? 0.22;
    // One step coarser where the player has turned geometry detail down.
    const geometry = new IcosahedronGeometry(
        1,
        Math.max(0, (options.detail ?? 2) - (context.mesh.detail < 0.75 ? 1 : 0)),
    );
    const lobes = Array.from({ length: 7 }, (_, index) => ({
        toward: anyDirection(context),
        // A few broad swellings, then smaller knuckles on top of them.
        amount: random.range(-1, 1) * rough * (index < 4 ? 1 : 0.45),
        sharpness: index < 4 ? random.range(1.5, 3) : random.range(6, 12),
    }));
    const cut = options.cut ?? 0.22;
    const breaks = Array.from({ length: options.facets ?? 0 }, () => ({
        toward: anyDirection(context),
        at: 1 - random.range(0.25, 1) * cut,
    }));
    const sag = options.sag ?? 0;
    const position = geometry.attributes.position;
    const point = new Vector3();
    for (let index = 0; index < position.count; index++) {
        point.fromBufferAttribute(position, index).normalize();
        let reach = 1;
        for (const lobe of lobes) reach += lobe.amount * Math.max(0, point.dot(lobe.toward)) ** lobe.sharpness;
        for (const split of breaks) {
            const facing = point.dot(split.toward);
            if (facing > 1e-3) reach = Math.min(reach, split.at / facing);
        }
        point.multiplyScalar(Math.max(0.35, reach));
        if (point.y < 0 && sag) {
            const spread = 1 + sag * -point.y * 0.45;
            point.set(point.x * spread, point.y * (1 - sag * 0.6), point.z * spread);
        }
        const [rx, ry, rz] = options.radii;
        position.setXYZ(index, point.x * rx, point.y * ry, point.z * rz);
    }
    creasedNormals(geometry, options.facets ? 0.75 : Math.PI);
    const rotation = new Quaternion().setFromUnitVectors(
        new Vector3(0, 1, 0),
        new Vector3(...(options.up ?? [0, 1, 0])).normalize(),
    );
    if (options.spin) rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), options.spin));
    const matrix = new Matrix4().compose(new Vector3(...center), rotation, new Vector3(1, 1, 1));
    context.mesh.geometry(material, geometry, matrix, 'planar');
};

export type LimbOptions = {
    /** Its radius where it starts and where it ends. */
    radii: Vec2;
    /** Corners round it, at full detail. */
    sides?: number;
    /** Rings along it. */
    rings?: number;
    /** How far from round it is, as bark ridges and knots make a trunk. */
    gnarl?: number;
    /** How much wider it swells at its start, as a trunk flares into its roots. */
    flare?: number;
    /** Close its start or its end, where either would show: a sawn log, a snapped limb. */
    caps?: { start?: boolean; end?: boolean };
};

/** A point `side` of the way round a ring centred on `middle`, framed by `normal` and `binormal`. */
const onRing = (middle: Vector3, normal: Vector3, binormal: Vector3, angle: number, radius: number): Vector3 =>
    middle
        .clone()
        .addScaledVector(normal, Math.cos(angle) * radius)
        .addScaledVector(binormal, Math.sin(angle) * radius);

/** The radius of a limb `t` of the way along it, `angle` round it: tapering, flared at its foot, out of round. */
const limbSection = (context: ChunkContext, options: LimbOptions): ((t: number, angle: number) => number) => {
    const { random } = context;
    const gnarl = options.gnarl ?? 0.08;
    const flare = options.flare ?? 0;
    const [r0, r1] = options.radii;
    const phases = [random.range(0, Math.PI * 2), random.range(0, Math.PI * 2), random.range(0, Math.PI * 2)];
    const twists = [random.range(-3, 3), random.range(-5, 5)];
    return (t, angle) => {
        const taper = r0 + (r1 - r0) * t;
        const swell = 1 + flare * Math.exp(-t * 12);
        const section =
            1 +
            gnarl *
                (0.55 * Math.cos(2 * angle + phases[0] + t * twists[0]) +
                    0.3 * Math.cos(3 * angle + phases[1] + t * twists[1]) +
                    0.15 * Math.sin(5 * angle + phases[2]));
        return Math.max(0.004, taper * swell * section);
    };
};

type LimbFrame = { middle: Vector3; normal: Vector3; binormal: Vector3 };

/** Frames at `rings + 1` even steps along `curve`, each carried on from the last so the rings never twist. */
const carriedFrames = (curve: CatmullRomCurve3, rings: number): LimbFrame[] => {
    const frames: LimbFrame[] = [];
    let tangent = curve.getTangentAt(0).normalize();
    let normal = new Vector3(0, 1, 0).cross(tangent);
    if (normal.lengthSq() < 1e-6) normal = new Vector3(1, 0, 0).cross(tangent);
    normal.normalize();
    for (let ring = 0; ring <= rings; ring++) {
        const t = ring / rings;
        const next = curve.getTangentAt(t).normalize();
        normal = normal.clone().applyQuaternion(new Quaternion().setFromUnitVectors(tangent, next)).normalize();
        tangent = next;
        const binormal = new Vector3().crossVectors(tangent, normal).normalize();
        frames.push({ middle: curve.getPointAt(t), normal, binormal });
    }
    return frames;
};

/**
 * A limb, trunk or root following a smooth curve through `points`, tapering from `radii[0]` to
 * `radii[1]`, its section wandering out of round along it. Open at both ends unless `caps` closes them.
 */
export const addLimb = (
    context: ChunkContext,
    material: MaterialKey,
    points: readonly Vec3[],
    options: LimbOptions,
): void => {
    const { mesh } = context;
    if (points.length < 2) return;

    const curve = new CatmullRomCurve3(
        points.map((point) => new Vector3(...point)),
        false,
        'centripetal',
    );
    const sides = mesh.segments(options.sides ?? 7, 4);
    const rings = Math.max(2, options.rings ?? points.length * 2);
    const radiusAt = limbSection(context, options);
    const frames = carriedFrames(curve, rings);
    const vertices: number[] = [];
    const indices: number[] = [];
    frames.forEach(({ middle, normal, binormal }, ring) => {
        for (let side = 0; side < sides; side++) {
            const angle = (side / sides) * Math.PI * 2;
            const at = onRing(middle, normal, binormal, angle, radiusAt(ring / rings, angle));
            vertices.push(at.x, at.y, at.z);
            if (ring === rings) continue;

            const next = (side + 1) % sides;
            const [a, b, c, d] = [
                ring * sides + side,
                ring * sides + next,
                (ring + 1) * sides + side,
                (ring + 1) * sides + next,
            ];
            indices.push(a, b, c, b, d, c);
        }
    });
    // Caps take copies of their rim, so their flat shading does not bleed into the round of the limb.
    const cap = (ring: number, outward: boolean) => {
        const start = vertices.length / 3;
        const { middle } = frames[ring];
        vertices.push(middle.x, middle.y, middle.z, ...vertices.slice(ring * sides * 3, (ring + 1) * sides * 3));
        for (let side = 0; side < sides; side++) {
            const [a, b] = [start + 1 + side, start + 1 + ((side + 1) % sides)];
            indices.push(...(outward ? [start, a, b] : [start, b, a]));
        }
    };
    if (options.caps?.start) cap(0, false);
    if (options.caps?.end) cap(rings, true);

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    mesh.geometry(material, geometry, identity, 'planar');
};

/**
 * Points for a limb that sets off along `from`→`toward` and bends as it goes: each step turns a little off
 * the last, and `rise` lifts it towards the light (or lets it droop, below zero).
 */
export const wanderingPath = (
    context: ChunkContext,
    from: Vec3,
    toward: Vec3,
    options: { steps: number; wander: number; rise?: number },
): Vec3[] => {
    const { random } = context;
    const [dx, dy, dz] = [toward[0] - from[0], toward[1] - from[1], toward[2] - from[2]];
    const length = Math.hypot(dx, dy, dz) || 1;
    const points: Vec3[] = [from];
    let drift: Vec3 = [0, 0, 0];
    for (let step = 1; step <= options.steps; step++) {
        const t = step / options.steps;
        const off = options.wander * length;
        drift = [
            drift[0] * 0.6 + random.range(-off, off) * 0.5,
            drift[1] * 0.6 + random.range(-off, off) * 0.25,
            drift[2] * 0.6 + random.range(-off, off) * 0.5,
        ];
        // The last point is pinned, so a trunk still ends where its crown was meant to sit.
        const pull = step === options.steps ? 0 : Math.sin(t * Math.PI);
        const lift = (options.rise ?? 0) * length * Math.sin(t * Math.PI * 0.5) * (1 - t);
        points.push([
            from[0] + dx * t + drift[0] * pull,
            from[1] + dy * t + drift[1] * pull + lift,
            from[2] + dz * t + drift[2] * pull,
        ]);
    }
    return points;
};

export type SkirtOptions = {
    /** Where the skirt's peak is, against the trunk. */
    apex: Vec3;
    /** How far out its rim reaches, and how far below the apex the rim hangs. */
    radius: number;
    drop: number;
    /** How far the rim wanders in and out, and up and down, as a fraction of its radius. */
    ragged?: number;
    sides?: number;
};

/**
 * A tier of drooping boughs round a trunk: a skirt that bellies out from its peak and hangs at its rim,
 * the rim torn in and out where one bough reaches further than the next, the underside dark and hollow.
 */
export const addSkirt = (context: ChunkContext, material: MaterialKey, options: SkirtOptions): void => {
    const { random, mesh } = context;
    const sides = mesh.segments(options.sides ?? 9, 5);
    const ragged = options.ragged ?? 0.25;
    const [x, y, z] = options.apex;
    const { radius, drop } = options;
    const turn = random.range(0, Math.PI * 2);
    const vertices: number[] = [x, y, z];
    const reaches = Array.from({ length: sides }, () => random.range(1 - ragged, 1 + ragged * 0.6));
    for (let side = 0; side < sides; side++) {
        const angle = turn + (side / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const reach = radius * reaches[side];
        // The boughs rise a little out of the trunk before they droop, so the skirt bellies.
        vertices.push(x + c * reach * 0.5, y - drop * 0.25, z + s * reach * 0.5);
        vertices.push(x + c * reach, y - drop * random.range(0.85, 1.15 + ragged), z + s * reach);
    }
    // Under the skirt, where the boughs leave the trunk.
    const under = vertices.length / 3;
    vertices.push(x, y - drop * 0.55, z);
    const indices: number[] = [];
    for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        const [middleA, rimA, middleB, rimB] = [1 + side * 2, 2 + side * 2, 1 + next * 2, 2 + next * 2];
        indices.push(0, middleB, middleA, middleA, middleB, rimB, middleA, rimB, rimA, under, rimA, rimB);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
    geometry.setIndex(indices);
    const flat = geometry.toNonIndexed();
    geometry.dispose();
    creasedNormals(flat, 1.1);
    mesh.geometry(material, flat, identity, 'planar');
};
