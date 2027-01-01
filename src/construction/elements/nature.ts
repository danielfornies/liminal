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
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { minus, times } from '../../shared/vectors';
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
    /**
     * 0 for something hidden under something else, 1 for something small or far off, 2 for anything that
     * fills the eye, 3 for a rock taller than the eye that is walked up to.
     */
    detail?: 0 | 1 | 2 | 3;
    /** Which way its own y points, and how far it is spun about that. */
    up?: Vec3;
    spin?: number;
};

/**
 * A lump centred on `center`: a boulder, a crag, a clump of leaves, a heap of moss. Broad bulges and
 * dents, never symmetrical, with flat breaks across it where `facets` asks for rock.
 */
export const addLump = (context: ChunkContext, material: MaterialKey, center: Vec3, options: LumpOptions): void =>
    context.mesh.withoutRefinement(() => drawLump(context, material, center, options));

const drawLump = (context: ChunkContext, material: MaterialKey, center: Vec3, options: LumpOptions): void => {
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
        const taper = lerp(r0, r1, t);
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
 * The leaves a crown is made of: the shaded core of each clump, darker where the leaves would hide the
 * light, and the sprays of leaves round it.
 */
const foliages = {
    foliageDark: { core: 'foliageDark', spray: 'leafDark' },
    yewHedge: { core: 'yewHedge', spray: 'leafDark' },
    leaf: { core: 'leaf', spray: 'leafGreen' },
    clippedHedge: { core: 'clippedHedge', spray: 'leafGreen' },
    foliageOlive: { core: 'foliageOlive', spray: 'leafOlive' },
    leafPine: { core: 'foliageOlive', spray: 'leafPine' },
    bougainvillea: { core: 'azaleaShade', spray: 'bougainvillea' },
    autumnLeaf: { core: 'autumnShade', spray: 'leafAutumn' },
    birchLeaf: { core: 'birchShade', spray: 'leafBirch' },
    cropGreen: { core: 'foliageOlive', spray: 'leafGreen' },
    leafGold: { core: 'goldShade', spray: 'leafGold' },
    blossom: { core: 'blossomShade', spray: 'blossom' },
    blossomPink: { core: 'blossomPinkShade', spray: 'blossomPink' },
    mapleRed: { core: 'mapleRedShade', spray: 'mapleRed' },
    mapleGold: { core: 'mapleGoldShade', spray: 'mapleGold' },
    cherry: { core: 'cherryShade', spray: 'cherry' },
    azalea: { core: 'azaleaShade', spray: 'azalea' },
    azaleaPale: { core: 'azaleaShade', spray: 'azaleaPale' },
} as const satisfies Partial<Record<MaterialKey, { core: MaterialKey; spray: MaterialKey }>>;

export type Foliage = keyof typeof foliages;

/** How far a clump's core is drawn in from its sprays, so they stand out round it and break its edge. */
const coreShrink = 0.5;

/**
 * A random stream of its own for what grows at `at`, so sprays and needles leave the room's own stream
 * alone and come out the same wherever the same thing hangs in the same place.
 */
const streamAt = (context: ChunkContext, at: Vec3, label: string): SeededRandom => {
    const { coordinates, worldSeed } = context.info;
    const [x, y, z] = context.mesh.toChunk(at).map((value) => Math.round(value * 100));
    return new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, x, y, z, label));
};

/**
 * One spray: a square card `half` across from its middle, facing `facing`, turned `turn` in its own plane,
 * and lit as if it faced `lit`. Lighting every spray of a crown from its heart outward lets the whole crown
 * shade as one soft body. `facing` and `lit` must not point apart by more than a right angle.
 */
export const addSpray = (
    context: ChunkContext,
    material: MaterialKey,
    centre: Vector3,
    { facing, lit, half, turn }: { facing: Vector3; lit: Vector3; half: number; turn: number },
): void => {
    const side = new Vector3(0, 1, 0).cross(facing);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const upward = new Vector3().crossVectors(facing, side).normalize();
    const across = side
        .clone()
        .multiplyScalar(Math.cos(turn) * half)
        .addScaledVector(upward, Math.sin(turn) * half);
    const up = upward
        .clone()
        .multiplyScalar(Math.cos(turn) * half)
        .addScaledVector(side, -Math.sin(turn) * half);
    const corner = (a: number, b: number): Vec3 => {
        const point = centre.clone().addScaledVector(across, a).addScaledVector(up, b);
        return [point.x, point.y, point.z];
    };
    context.mesh.quad(
        material,
        [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
        [lit.x, lit.y, lit.z],
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );
};

/** Where a spray of a bush or a crown grows: `rise` up it, from -1 to 1, and `reach` of the way out to its skin at `angle`. */
type SprayPlace = { rise: number; angle: number; reach: number };

/**
 * A spray's middle on a lump of leaves about `at`, the way it is lit from, out from the lump's `heart` and so much `lifted`,
 * and the way it faces, which strays from that.
 */
export const sprayOn = (
    random: SeededRandom,
    { at, heart, radii }: { at: Vec3; heart: Vec3; radii: Vec3 },
    { rise, angle, reach }: SprayPlace,
    { lifted, strays }: { lifted: number; strays: number },
): { centre: Vector3; lit: Vector3; facing: Vector3 } => {
    const ring = Math.sqrt(Math.max(0, 1 - rise * rise));
    const centre = new Vector3(
        at[0] + Math.cos(angle) * ring * radii[0] * reach,
        at[1] + rise * radii[1] * reach,
        at[2] + Math.sin(angle) * ring * radii[2] * reach,
    );
    // Out from the heart, and a little up, so the tops of a crown catch the most of the sky.
    const lit = new Vector3(
        centre.x - heart[0],
        centre.y - heart[1] + radii[1] * lifted,
        centre.z - heart[2],
    ).normalize();
    const facing = new Vector3(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1))
        .multiplyScalar(strays)
        .add(lit)
        .normalize();
    return { centre, lit, facing };
};

/**
 * A lump of leaves. `cover` is its share of the usual sprays: a crown of many clumps that lie over one another needs fewer
 * on each, since every spray is drawn in full even where the next one hides it.
 */
type LeafClump = LumpOptions & { cover?: number };

/**
 * A clump of leaves centred on `at`: a dark core of `lump` drawn in a little, under sprays of leaves
 * scattered over its surface, most over the top and round the sides, each lit as if it faced out from
 * `heart`, the middle of the mass the clump belongs to.
 */
export const addLeafClump = (
    context: ChunkContext,
    leaves: Foliage,
    at: Vec3,
    lump: LeafClump,
    heart: Vec3 = at,
): void =>
    context.mesh.withoutRefinement(() => {
        const radii = lump.radii;
        addLump(context, foliages[leaves].core, at, {
            ...lump,
            detail: 0,
            radii: times(radii, coreShrink),
        });
        const random = streamAt(context, at, 'leaves');
        const sprays = Math.round((context.mesh.detail < 0.75 ? 8 : 14) * (lump.cover ?? 1));
        for (let spray = 0; spray < sprays; spray++) {
            const rise = random.range(-0.55, 1);
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(0.65, 1.05);
            const { centre, lit, facing } = sprayOn(
                random,
                { at, heart, radii },
                { rise, angle, reach },
                { lifted: 0.4, strays: 0.55 },
            );
            const half = Math.max(radii[0], radii[2]) * random.range(0.55, 0.8);
            addSpray(context, foliages[leaves].spray, centre, { facing, lit, half, turn: random.range(-0.5, 0.5) });
        }
    });

/** How much of the sun a crown keeps off what is under it: how many times over its patches cover the ground, and how wide each is. */
const crownShadeConfig = { cover: 1.35, patch: [0.42, 1.05], lean: 0.62 } as const;

/**
 * The shade of a crown of leaves about `at`, `radii` across: patches strewn through it that only the sun's shadows see
 * (`MeshBatcher.shading`), with gaps between them for the light to fall through. Its leaves throw none of their own. Each patch
 * is as good as a dozen leaves, so the road under a tree is dappled as far off as there are shadows, and the crown darkens
 * towards its heart.
 */
export const addCrownShade = (context: ChunkContext, at: Vec3, radii: Vec3, cover = 1): void =>
    context.mesh.withoutRefinement(() =>
        context.mesh.shading(() => {
            const random = streamAt(context, at, 'shade');
            const { cover: usual, patch, lean } = crownShadeConfig;
            const [rx, ry, rz] = radii;
            const most = Math.min(patch[1], Math.max(rx, rz) * 0.6);
            const least = Math.min(patch[0], most * 0.6);
            const area = 0.5 * ((least + most) / 2) ** 2 * lean;
            const patches = Math.ceil((usual * cover * Math.PI * rx * rz) / area);
            const facing = new Vector3();
            for (let index = 0; index < patches; index++) {
                // By the golden angle, so that the gaps lie all over it, and smaller towards the rim, which frays.
                const out = Math.sqrt((index + random.next()) / patches);
                const angle = index * 2.39996 + random.range(-0.4, 0.4);
                const high = Math.sqrt(Math.max(0, 1 - out * out)) * random.range(-0.75, 0.8);
                const centre: Vec3 = [
                    at[0] + Math.cos(angle) * out * rx * 0.97,
                    at[1] + high * ry,
                    at[2] + Math.sin(angle) * out * rz * 0.97,
                ];
                const wide = lerp(most, least, out) * random.range(0.8, 1.2);
                facing.set(random.range(-0.8, 0.8), 1, random.range(-0.8, 0.8)).normalize();
                const turn = random.range(0, Math.PI * 2);
                const corners = [0, 1, 2].map((corner): Vec3 => {
                    const round = turn + ((corner + random.range(-0.25, 0.25)) / 3) * Math.PI * 2;
                    const [x, z] = [Math.cos(round) * wide * 0.72, Math.sin(round) * wide * 0.72];
                    return [centre[0] + x, centre[1] - (facing.x * x + facing.z * z) / facing.y, centre[2] + z];
                });
                // The shadows are drawn by the backs of faces, and the sun may stand on either side of these.
                for (const side of [1, -1])
                    context.mesh.triangle(
                        'deadwood',
                        [corners[0], corners[1], corners[2]],
                        times(facing.toArray(), side),
                    );
            }
        }),
    );

/**
 * Fronds of needles hung round a spruce's tier, `radius` out from `apex` and `drop` below it: an inner ring
 * over the skirt and an outer one drooping past its rim, so the tier feathers out instead of ending in a
 * hard fold. Each frond's stem runs out from the trunk.
 */
export const addBoughSprays = (
    context: ChunkContext,
    material: MaterialKey,
    { apex, radius, drop }: Pick<SkirtOptions, 'apex' | 'radius' | 'drop'>,
): void =>
    context.mesh.withoutRefinement(() => {
        const random = streamAt(context, apex, 'needles');
        const sprays = context.mesh.segments(11, 6);
        const start = random.range(0, Math.PI * 2);
        for (const [out, sag, size, tilt] of [
            [0.45, 0.45, 0.55, 0.9],
            [0.85, 0.95, 0.6, 0.6],
        ] as const) {
            for (let spray = 0; spray < sprays; spray++) {
                const angle = start + ((spray + out + random.range(-0.3, 0.3)) / sprays) * Math.PI * 2;
                const [c, s] = [Math.cos(angle), Math.sin(angle)];
                const reach = radius * out * random.range(0.9, 1.1);
                const centre = new Vector3(
                    apex[0] + c * reach,
                    apex[1] - drop * sag * random.range(0.85, 1.1),
                    apex[2] + s * reach,
                );
                const lit = new Vector3(c, 0.9, s).normalize();
                // Laid along the bough as it droops: tilted out from the trunk, the more so the further out.
                const facing = new Vector3(c * tilt, 1, s * tilt).normalize();
                const half = radius * size * random.range(0.85, 1.15);
                addSpray(context, material, centre, { facing, lit, half, turn: random.range(-0.25, 0.25) });
            }
        }
    });

/**
 * A limb, trunk or root following a smooth curve through `points`, tapering from `radii[0]` to
 * `radii[1]`, its section wandering out of round along it. Open at both ends unless `caps` closes them.
 */
export const addLimb = (
    context: ChunkContext,
    material: MaterialKey,
    points: readonly Vec3[],
    options: LimbOptions,
): void =>
    context.mesh.withoutRefinement(() => {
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
    });

/** Where a trunk `radius` thick at its foot starts, `depth` under the lowest of the ground it stands on. */
export const trunkFoot = (context: ChunkContext, radius: number, depth = 0.3): Vec3 => [
    0,
    context.lowestGround(radius) - depth,
    0,
];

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
    const [dx, dy, dz] = minus(toward, from);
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
export const addSkirt = (context: ChunkContext, material: MaterialKey, options: SkirtOptions): void =>
    context.mesh.withoutRefinement(() => {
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
    });
