import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { type CornStrip, cornStandSize, cornStandSolid, cornStrips } from '../../materials/textures/cornTextures';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { type CornLine, cornGrowthAt } from './cornOutline';

/**
 * A stand of corn taller than a head. Whole plants stand in two ranks along each face it shows, their leaves arching
 * out over the way and their dead ones hanging down the stalk. Close behind them a painted rank too thick to see
 * through (`cornStand`). Only the faces have plants, so a field costs what its ways are long.
 */

/** The metres between the plants of each rank, and how far in it stands. */
const ranks = [
    { spacing: 0.31, inset: 0.09, kind: 'full' },
    { spacing: 0.46, inset: 0.36, kind: 'spare' },
] as const;

/**
 * From how many metres off their chunk the plants and the leaves lying on the ground are drawn. Further off the haze
 * and the painted rank stand for them, and mostly there is other corn in the way.
 */
const plantsWithin = 8;

/** How many times further apart plants stand round a clearing, where a long face of corn is in view at once. */
const sparseSpread = 1.4;

/** How far behind a face its painted rank stands, in metres: deep in a broad stand, close where the stand is narrow. */
const paintedInset = { broad: 0.62, narrow: 0.36 } as const;

/** How far corn that closes over a way leans out over it, in radians, and how much taller it grows. */
const arching = { lean: 0.33, taller: 1.18 } as const;

/** How many plants of each kind are grown, to be turned, leant and scaled each time one is set. */
const plantVariants = 9;

type PlantKind = (typeof ranks)[number]['kind'];

/** The corn's own stream, so however many plants stand in a room, nothing else in it moves. */
export const cornStream = (context: ChunkContext, part: string): SeededRandom => {
    const { worldSeed, coordinates } = context.info;
    return new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'corn', part));
};

/** Triangles being put together into a plant. */
class PlantShape {
    private readonly positions: number[] = [];
    private readonly normals: number[] = [];
    private readonly uvs: number[] = [];

    /** Quads between rings of points, each ring with its normals, on `strip` of the corn's sheet from foot to tip. */
    loft(strip: CornStrip, rings: { points: Vector3[]; normals: Vector3[]; along: number }[]): void {
        const column = cornStrips.indexOf(strip);
        const uv = (side: number, last: number, along: number): Vec2 => [
            (column + 0.06 + (0.88 * side) / last) / cornStrips.length,
            0.01 + along * 0.98,
        ];
        for (let ring = 0; ring + 1 < rings.length; ring++) {
            const [low, high] = [rings[ring], rings[ring + 1]];
            const last = low.points.length - 1;
            for (let side = 0; side < last; side++) {
                this.corner(low, side, uv(side, last, low.along));
                this.corner(low, side + 1, uv(side + 1, last, low.along));
                this.corner(high, side + 1, uv(side + 1, last, high.along));
                if (high.points[side].distanceToSquared(high.points[side + 1]) < 1e-9) continue;

                this.corner(low, side, uv(side, last, low.along));
                this.corner(high, side + 1, uv(side + 1, last, high.along));
                this.corner(high, side, uv(side, last, high.along));
            }
        }
    }

    geometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
        geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
        geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
        return geometry;
    }

    private corner(ring: { points: Vector3[]; normals: Vector3[] }, side: number, uv: Vec2): void {
        this.positions.push(...ring.points[side].toArray());
        this.normals.push(...ring.normals[side].toArray());
        this.uvs.push(...uv);
    }
}

type Leaf = {
    strip: CornStrip;
    from: Vector3;
    /** The way it grows out from the stalk, about the vertical. */
    angle: number;
    length: number;
    width: number;
    /** How steeply it leaves the stalk, and how far it has bowed over by its tip, in radians. */
    rise: number;
    droop: number;
    /** How far it has turned over about its own length by its tip, in radians. */
    twist: number;
    segments: number;
};

/** A leaf: a ribbon that leaves its stalk steeply, broadens, bows over under its weight and narrows to a point. */
const growLeaf = (shape: PlantShape, leaf: Leaf): void => {
    const { from, angle, length, width, rise, droop, twist, segments } = leaf;
    const outward = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const level = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const point = from.clone();
    const rings = [];
    for (let ring = 0; ring <= segments; ring++) {
        const t = ring / segments;
        const steep = rise - droop * t ** 1.3;
        const tangent = outward.clone().multiplyScalar(Math.cos(steep)).setY(Math.sin(steep));
        const turned = new Quaternion().setFromAxisAngle(tangent, twist * t);
        const across = level.clone().applyQuaternion(turned);
        const facing = new Vector3().crossVectors(across, tangent).normalize();
        const half = (width / 2) * Math.min(1, 0.45 + t * 2.6) * (1 - t ** 2.4);
        // Cupped along its rib: each edge is lit as if it turned up a little.
        rings.push({
            points: [-half, half].map((side) => point.clone().addScaledVector(across, side)),
            normals: [0.45, -0.45].map((lean) => facing.clone().addScaledVector(across, lean).normalize()),
            along: t,
        });
        point.addScaledVector(tangent, length / segments);
    }
    shape.loft(leaf.strip, rings);
};

/** A round part standing about `axis`: each ring its height, its radius and how far up its strip it lies. */
const growRound = (
    shape: PlantShape,
    strip: CornStrip,
    rings: { at: Vector3; radius: number; along: number }[],
    sides: number,
): void =>
    shape.loft(
        strip,
        rings.map(({ at, radius, along }) => {
            const normals = Array.from({ length: sides + 1 }, (_, side) => {
                const angle = (side / sides) * Math.PI * 2;
                return new Vector3(Math.cos(angle), 0, -Math.sin(angle));
            });
            return { points: normals.map((normal) => at.clone().addScaledVector(normal, radius)), normals, along };
        }),
    );

/** Which strip a leaf `up` the plant (0 foot, 1 head) is cut from: dead at the foot, green at the head. */
const stripAt = (random: SeededRandom, up: number): CornStrip => {
    const withering = up + random.range(-0.28, 0.28);
    if (withering < 0.24) return 'dead';
    if (withering < 0.46) return 'dry';
    return withering < 0.72 ? 'turning' : 'green';
};

/** A plant being grown: its own stream, and the way its stalk bows, asked for by how far `up` it (0 foot, 1 head). */
type Growing = { shape: PlantShape; random: SeededRandom; isFull: boolean; stalkAt: (up: number) => Vector3 };

/** The leaves up a stalk, one side and then the other, dying from the foot up. */
const growLeaves = ({ shape, random, isFull, stalkAt }: Growing, segments: number): void => {
    const leaves = isFull ? 9 : 6;
    for (let index = 0; index < leaves; index++) {
        const up = 0.07 + ((index + random.range(0, 0.6)) / leaves) * 0.86;
        const strip = isFull || random.chance(0.4) ? stripAt(random, up) : 'shaded';
        const isWithered = strip === 'dead' || (strip === 'dry' && random.chance(0.5));
        const length = random.range(0.62, 0.95) * (1.08 - 0.42 * up);
        const width = random.range(0.065, 0.1);
        const twist = random.range(-0.9, 0.9);
        growLeaf(shape, {
            strip,
            from: stalkAt(up),
            angle: (index % 2) * Math.PI + random.range(-0.5, 0.5),
            segments,
            ...(isWithered
                ? {
                      length: length * 0.8,
                      width: width * 0.7,
                      twist: twist * 2.2,
                      rise: random.range(0.2, 0.9),
                      droop: random.range(2, 2.7),
                  }
                : { length, width, twist, rise: random.range(1.05, 1.35), droop: random.range(1.5, 2.6) }),
        });
    }
};

/** A cob in its husk, standing out from the stalk at about waist height. */
const growCob = ({ shape, random, stalkAt }: Growing): void => {
    const [foot, tilt] = [stalkAt(random.range(0.38, 0.5)), random.range(0, Math.PI * 2)];
    const out = new Vector3(Math.cos(tilt) * 0.3, 1, Math.sin(tilt) * 0.3).normalize();
    const rings = [0, 0.25, 0.65, 1].map((along) => ({
        at: foot.clone().addScaledVector(out, along * 0.24),
        radius: 0.01 + 0.021 * Math.sin(Math.PI * Math.min(1, 0.1 + along * 0.95)),
        along,
    }));
    growRound(shape, 'husk', rings, 5);
};

/** The tassel: a few wiry branches springing from the head, each bowing under its seed. */
const growTassel = ({ shape, random, isFull, stalkAt }: Growing): void => {
    const branches = isFull ? 4 : 1;
    for (let branch = 0; branch < branches; branch++)
        growLeaf(shape, {
            strip: 'tassel',
            from: stalkAt(branch ? 0.985 : 1),
            angle: (branch / branches) * Math.PI * 2 + random.range(-0.4, 0.4),
            length: random.range(0.2, 0.32),
            width: isFull ? 0.014 : 0.02,
            rise: branch ? random.range(0.85, 1.3) : 1.5,
            droop: branch ? random.range(0.5, 1.3) : 0.2,
            twist: 0,
            segments: 2,
        });
};

/**
 * A plant of corn 3 m tall rooted at the origin, its leaves in one plane about the x axis. A `spare` one, which stands
 * behind the others, has fewer leaves of fewer folds, in the shade.
 */
const growPlant = (kind: PlantKind, variant: number, segments: number): BufferGeometry => {
    const random = new SeededRandom(hash('corn plant', kind, variant));
    const isFull = kind === 'full';
    const bow: Vec2 = [random.range(-0.1, 0.1), random.range(-0.1, 0.1)];
    const stalkAt = (up: number) => new Vector3(bow[0] * up * up, 2.72 * up, bow[1] * up * up);
    const growing: Growing = { shape: new PlantShape(), random, isFull, stalkAt };
    const stalk = (isFull ? [0, 0.35, 0.7, 1] : [0, 1]).map((up) => ({
        at: stalkAt(up),
        radius: 0.015 - 0.009 * up,
        along: up,
    }));
    growRound(growing.shape, 'stalk', stalk, 3);
    growLeaves(growing, isFull ? segments : Math.max(2, segments - 3));
    if (isFull && random.chance(0.6)) growCob(growing);
    growTassel(growing);
    return growing.shape.geometry();
};

/** How tall the corn grows at `point` of the chunk, against its usual height. */
const growthAt = ({ origin }: ChunkContext, [x, z]: Vec2): number => cornGrowthAt(origin[0] + x, origin[1] + z);

type Setting = { at: Vec2; outward: Vec2; isArched: boolean };

/** Sets a plant of `kind` in the ground, its leaves reaching out over the way and back the other way. */
const setPlant = (context: ChunkContext, random: SeededRandom, kind: PlantKind, setting: Setting): void => {
    const { mesh } = context;
    const { at, outward, isArched } = setting;
    const variant = random.integer(0, plantVariants - 1);
    const segments = mesh.detail < 1 ? 3 : 5;
    const lean = new Quaternion().setFromAxisAngle(
        new Vector3(random.range(-1, 1), 0, random.range(-1, 1)).normalize(),
        random.range(0, 0.1),
    );
    if (isArched)
        lean.premultiply(
            new Quaternion().setFromAxisAngle(
                new Vector3(outward[1], 0, -outward[0]),
                arching.lean * random.range(0.6, 1.3),
            ),
        );
    const turn = new Quaternion().setFromAxisAngle(
        new Vector3(0, 1, 0),
        -Math.atan2(outward[1], outward[0]) + random.range(-0.65, 0.65) + (random.chance(0.5) ? Math.PI : 0),
    );
    const tall = random.range(0.9, 1.14) * growthAt(context, at) * (isArched ? arching.taller : 1);
    mesh.prepared(
        'corn',
        `corn:${kind}:${variant}:${segments}`,
        () => growPlant(kind, variant, segments),
        new Matrix4().compose(
            new Vector3(at[0], context.groundHeight(at) - 0.04, at[1]),
            lean.multiply(turn),
            new Vector3(1, tall, 1),
        ),
    );
};

/** A dead leaf lying on the ground at `at`, curled off it a little. */
const dropLeaf = (context: ChunkContext, random: SeededRandom, at: Vec2): void => {
    const variant = random.integer(0, 5);
    context.mesh.prepared(
        'corn',
        `corn:fallen:${variant}`,
        () => {
            const own = new SeededRandom(hash('fallen corn leaf', variant));
            const shape = new PlantShape();
            growLeaf(shape, {
                strip: own.chance(0.6) ? 'dry' : 'dead',
                from: new Vector3(0, 0.008, 0),
                angle: 0,
                length: own.range(0.35, 0.7),
                width: own.range(0.045, 0.075),
                rise: own.range(0.1, 0.24),
                droop: own.range(0.25, 0.45),
                twist: own.range(-0.5, 0.5),
                segments: 3,
            });
            return shape.geometry();
        },
        new Matrix4().makeRotationY(random.range(0, Math.PI * 2)).setPosition(at[0], context.groundHeight(at), at[1]),
    );
};

/**
 * An upright sheet of the painted stand from `from` to `to`, `height` metres tall where the
 * corn grows to its usual height, without its solid foot if `topOnly`.
 * `start` is how many repeats of the drawing lie before it. It is lit as the ground is, whichever way it faces, so no
 * turn of it shows as a corner.
 */
const addPaintedCorn = (
    context: ChunkContext,
    [from, to]: readonly [Vec2, Vec2],
    height: number,
    { start = 0, topOnly = false }: { start?: number; topOnly?: boolean } = {},
): void => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    if (length < 0.02) return;

    const [a, b] = [context.groundHeight(from) - 0.05, context.groundHeight(to) - 0.05];
    const end = start + length / cornStandSize[0];
    const [tallA, tallB] = [height * growthAt(context, from), height * growthAt(context, to)];
    const band = (material: MaterialKey, low: number, high: number) =>
        context.mesh.quad(
            material,
            [
                [from[0], a + tallA * low, from[1]],
                [to[0], b + tallB * low, to[1]],
                [to[0], b + tallB * high, to[1]],
                [from[0], a + tallA * high, from[1]],
            ],
            [(dz / length) * 0.1, 0.995, (-dx / length) * 0.1],
            [
                [start, low],
                [end, low],
                [end, high],
                [start, high],
            ],
        );
    const solid = cornStandSolid / cornStandSize[1];
    if (!topOnly) band('cornThicket', 0, solid);
    band('cornStand', solid, 0.998);
};

/** What a face `length` metres long counts for to the rules that thin out a crowded room. */
const weightOf = (length: number): number => Math.round(length * 4.7);

/** The point `metres` along `line` and the way out of the stand there. */
const walked = ({ points, outward }: CornLine, metres: number): { at: Vec2; outward: Vec2 } => {
    let left = metres;
    for (let index = 0; index + 1 < points.length; index++) {
        const [from, to] = [points[index], points[index + 1]];
        const run = Math.hypot(to[0] - from[0], to[1] - from[1]);
        if (left > run && index + 2 < points.length) {
            left -= run;
            continue;
        }
        const t = run ? Math.min(1, left / run) : 0;
        const between = (a: Vec2, b: Vec2): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const [x, z] = between(outward[index], outward[index + 1]);
        const size = Math.hypot(x, z) || 1;
        return { at: between(from, to), outward: [x / size, z / size] };
    }
    return { at: points[0], outward: outward[0] };
};

const movedOut = ({ at, outward }: { at: Vec2; outward: Vec2 }, metres: number): Vec2 => [
    at[0] + outward[0] * metres,
    at[1] + outward[1] * metres,
];

/** The painted rank behind a line, sunk as deep into its stand as the stand is broad. */
const backWithPaint = (context: ChunkContext, line: CornLine, isBroad: (point: Vec2) => boolean): void => {
    const steps = Math.max(1, Math.round(line.length / 0.7));
    const stops = Array.from({ length: steps + 1 }, (_, step) => {
        const spot = walked(line, (step / steps) * line.length);
        return { spot, depth: isBroad(movedOut(spot, -1.25)) ? paintedInset.broad : paintedInset.narrow };
    });
    const sheet = stops.map(({ spot }, index) => {
        const near = stops.slice(Math.max(0, index - 1), index + 2);
        return movedOut(spot, -near.reduce((sum, { depth }) => sum + depth, 0) / near.length);
    });
    let start = 0;
    for (let step = 0; step < steps; step++) {
        const [from, to] = [sheet[step], sheet[step + 1]];
        addPaintedCorn(context, [from, to], 3.1, { start });
        start += Math.hypot(to[0] - from[0], to[1] - from[1]) / cornStandSize[0];
    }
};

/**
 * The corn along the `line` where a stand meets a way: ranks of plants, the painted rank behind them, and dead leaves
 * dropped at their feet. `isBroad` says whether a point still lies within the stand, and `isArched` whether the corn
 * at a point leans out to close over the way. `isSparse` thins it (`sparseSpread`).
 */
export const addCornFace = (
    context: ChunkContext,
    random: SeededRandom,
    line: CornLine,
    {
        isBroad = () => false,
        isArched = () => false,
        isSparse = false,
    }: { isBroad?: (point: Vec2) => boolean; isArched?: (point: Vec2) => boolean; isSparse?: boolean } = {},
): void => {
    const { length } = line;
    if (length < 0.2) return;

    const { mesh } = context;
    const spread = isSparse ? sparseSpread : 1;
    mesh.weighing(weightOf(length), () => {
        for (const { spacing, inset, kind } of ranks) {
            const count = Math.max(1, Math.round(length / (spacing * spread)));
            mesh.within(plantsWithin, () => {
                for (let index = 0; index < count; index++) {
                    const spot = walked(line, ((index + random.range(0.1, 0.9)) * length) / count);
                    const at = movedOut(spot, random.range(-0.12, 0.08) - inset);
                    // Those behind stay upright, so the leaning ones bare nothing at their feet.
                    const leans = kind === 'full' && isArched(spot.at);
                    setPlant(context, random, kind, { at, outward: spot.outward, isArched: leans });
                }
            });
        }
        backWithPaint(context, line, isBroad);
        const fallen = Math.round((length * 1.6) / spread);
        mesh.within(plantsWithin, () => {
            for (let leaf = 0; leaf < fallen; leaf++) {
                const out = random.range(-0.3, 1) * random.range(0.2, 0.9);
                dropLeaf(context, random, movedOut(walked(line, random.range(0, length)), out));
            }
        });
    });
};

/** The painted stand along a closed side of the chunk, for whoever looks at the corn from the land beyond it. */
export const addCornBack = (context: ChunkContext, from: Vec2, to: Vec2): void =>
    context.mesh.withoutHolding(() => addPaintedCorn(context, [from, to], 3.1));

/** The tops of the plants deep in a stand, seen over its faces: painted sheets standing every way about `at`. */
export const addCornTop = (context: ChunkContext, random: SeededRandom, at: Vec2): void => {
    const kept = (value: number) => Math.min(context.size, Math.max(0, value));
    const angle = random.range(0, Math.PI);
    const [dx, dz] = [Math.cos(angle) * 0.6, Math.sin(angle) * 0.6];
    const sheet: [Vec2, Vec2] = [
        [kept(at[0] - dx), kept(at[1] - dz)],
        [kept(at[0] + dx), kept(at[1] + dz)],
    ];
    addPaintedCorn(context, sheet, random.range(2.8, 3.3), { start: random.next(), topOnly: true });
};
