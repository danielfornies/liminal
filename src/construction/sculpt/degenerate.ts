import type { MaterialKey } from '../../materials/materialCatalog';
import { SeededRandom } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import {
    type Bounds,
    displace,
    ellipsoid,
    intersect,
    roundCone,
    type Solid,
    smoothUnion,
    valueNoise,
    warp,
} from './sdf';

/**
 * How a sculpture comes apart partway along itself: what starts as a body ends as something else.
 * `growth` swells into tumours and spines, `twisted` wrings itself into a knot of stone, `sliced` is cut
 * into slabs that slide off one another, and `pixelated` breaks into blocks that drift apart.
 */
export type DecayKind = 'growth' | 'twisted' | 'sliced' | 'pixelated';

export const decayKinds: readonly DecayKind[] = ['growth', 'twisted', 'sliced', 'pixelated'];

/**
 * A decay running along `axis` (in the solid's own frame): untouched up to `from`, wholly changed from `to`
 * on. `seed` picks one of a few ways it comes out, so the same few shapes are meshed again and again.
 */
export type Decay = { kind: DecayKind; seed: number; from: number; to: number; axis: Vec3 };

/** A name for a decay that says everything that shapes it, for caching what it meshes to. */
export const decayName = ({ kind, seed, from, to, axis }: Decay): string =>
    `${kind}:${seed}:${from.toFixed(2)}:${to.toFixed(2)}:${axis.map((value) => value.toFixed(2)).join(',')}`;

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** How far along its decay a point is, from 0 (whole) to 1 (wholly changed). */
const progressOf =
    ({ from, to, axis }: Decay) =>
    (x: number, y: number, z: number): number =>
        smooth((x * axis[0] + y * axis[1] + z * axis[2] - from) / (to - from));

const sizeOf = ([min, max]: Bounds): number => Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);

/** The gradient of a field, for which way is out of the surface at a point. */
const outward = (solid: Solid, [x, y, z]: Vec3, step: number): Vec3 => {
    const f = solid.field;
    const g: Vec3 = [
        f(x + step, y, z) - f(x - step, y, z),
        f(x, y + step, z) - f(x, y - step, z),
        f(x, y, z + step) - f(x, y, z - step),
    ];
    const length = Math.hypot(...g) || 1;
    return [g[0] / length, g[1] / length, g[2] / length];
};

/** Tumours swelling out of the surface and spines thrusting from them, more and bigger the further it goes. */
const growth = (solid: Solid, decay: Decay): Solid => {
    const random = new SeededRandom(decay.seed * 7919 + 17);
    const progress = progressOf(decay);
    const size = sizeOf(solid.bounds);
    const [min, max] = solid.bounds;
    const lumps: Solid[] = [];
    for (let attempt = 0; attempt < 3000 && lumps.length < 46; attempt++) {
        const point: Vec3 = [0, 1, 2].map((axis) => random.range(min[axis], max[axis])) as Vec3;
        const t = progress(...point);
        if (t < 0.12 || Math.abs(solid.field(...point)) > size * 0.012) continue;
        const normal = outward(solid, point, size * 0.005);
        const radius = size * random.range(0.02, 0.07) * t;
        const center: Vec3 = [0, 1, 2].map((axis) => point[axis] + normal[axis] * radius * 0.4) as Vec3;
        lumps.push(ellipsoid(center, [radius, radius * random.range(0.8, 1.5), radius], normal));
        if (random.chance(0.45)) {
            const reach = size * random.range(0.08, 0.28) * t;
            const bend: Vec3 = [random.range(-0.4, 0.4), random.range(-0.2, 0.6), random.range(-0.4, 0.4)];
            const tip: Vec3 = [0, 1, 2].map((axis) => center[axis] + (normal[axis] + bend[axis]) * reach) as Vec3;
            lumps.push(roundCone(center, tip, radius * 0.6, size * 0.004));
        }
    }
    const grown = smoothUnion(size * 0.035, solid, ...lumps);
    return displace(
        grown,
        (x, y, z) => {
            const f = 9 / size;
            return progress(x, y, z) * size * 0.018 * valueNoise(x * f, y * f, z * f + decay.seed);
        },
        size * 0.02,
    );
};

/** Wrung about the decay's axis and swollen out of true, the twist tightening as it goes. */
const twisted = (solid: Solid, decay: Decay): Solid => {
    const progress = progressOf(decay);
    const size = sizeOf(solid.bounds);
    const [min, max] = solid.bounds;
    const middle: Vec3 = [0, 1, 2].map((axis) => (min[axis] + max[axis]) / 2) as Vec3;
    const turns = 1.4 + (decay.seed % 3) * 0.7;
    const swell = size * 0.07;
    const reach = Math.hypot(max[0] - min[0], max[2] - min[2]) / 2 + swell;
    return warp(
        solid,
        ([x, y, z]) => {
            const t = progress(x, y, z);
            const angle = t * t * turns * Math.PI;
            const [dx, dz] = [x - middle[0], z - middle[2]];
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const f = 5 / size;
            const wobble = t * swell * valueNoise(x * f, y * f + decay.seed, z * f);
            return [middle[0] + dx * c - dz * s + wobble, y, middle[2] + dx * s + dz * c - wobble];
        },
        [
            [middle[0] - reach, min[1], middle[2] - reach],
            [middle[0] + reach, max[1], middle[2] + reach],
        ],
        1 + turns * 2.2,
    );
};

/** Cut across the axis into slabs, each slid and turned a little further off the one below. */
const sliced = (solid: Solid, decay: Decay): Solid => {
    const size = sizeOf(solid.bounds);
    const progress = progressOf(decay);
    const thickness = size * (0.05 + (decay.seed % 2) * 0.025);
    const gap = thickness * 0.06;
    const [ax, ay, az] = decay.axis;
    const slide = size * 0.16;
    /** How far a slab has slid, and how wide the cut under it has opened: nothing below the decay. */
    const slabOf = (slab: number): [number, number, number] => {
        const random = new SeededRandom(decay.seed * 104729 + slab * 31 + 7);
        const middle = (slab + 0.5) * thickness;
        const t = progress(ax * middle, ay * middle, az * middle);
        return [random.range(-1, 1) * slide * t * t, random.range(-1, 1) * slide * t * t, Math.min(1, t * 4)];
    };
    const slabs = new Map<number, [number, number, number]>();
    const [min, max] = solid.bounds;
    return {
        field: (x, y, z) => {
            const along = x * ax + y * ay + z * az;
            const slab = Math.floor(along / thickness);
            let shift = slabs.get(slab);
            if (!shift) {
                shift = slabOf(slab);
                slabs.set(slab, shift);
            }
            const [dx, dz, open] = shift;
            if (open <= 0) return solid.field(x, y, z);
            const within = Math.abs(along - (slab + 0.5) * thickness) - (thickness / 2 - gap * open);
            return Math.max(solid.field(x - dx, y, z - dz), within);
        },
        bounds: [
            [min[0] - slide, min[1], min[2] - slide],
            [max[0] + slide, max[1], max[2] + slide],
        ],
    };
};

/** The solid with its decay worked into its shape; `pixelated` keeps only what is still whole (see below). */
export const decayed = (solid: Solid, decay: Decay): Solid => {
    switch (decay.kind) {
        case 'growth':
            return growth(solid, decay);
        case 'twisted':
            return twisted(solid, decay);
        case 'sliced':
            return sliced(solid, decay);
        case 'pixelated': {
            // Whole up to the middle of the change; blocks take over from there.
            const progress = progressOf(decay);
            const size = sizeOf(solid.bounds);
            return intersect(solid, {
                field: (x, y, z) => (progress(x, y, z) - 0.45) * size * 0.25,
                bounds: solid.bounds,
            });
        }
    }
};

type Block = { center: Vec3; size: number; rotation: Vec3 };

/** Blocks of a pixelated decay by its solid's name, worked out once. */
const blockCache = new Map<string, Block[]>();

/**
 * Where a pixelated solid has come apart: a block for each cell of a coarse grid that the solid fills,
 * smaller, sparser, more askew and drifting further off the further the decay has gone.
 */
const blocksOf = (solid: Solid, decay: Decay): Block[] => {
    const random = new SeededRandom(decay.seed * 15485863 + 3);
    const progress = progressOf(decay);
    const size = sizeOf(solid.bounds);
    const cell = size * (0.045 + (decay.seed % 3) * 0.012);
    const [min, max] = solid.bounds;
    const [middleX, middleZ] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
    const blocks: Block[] = [];
    for (let x = min[0] + cell / 2; x < max[0]; x += cell)
        for (let y = min[1] + cell / 2; y < max[1]; y += cell)
            for (let z = min[2] + cell / 2; z < max[2]; z += cell) {
                const t = progress(x, y, z);
                if (t < 0.3 || solid.field(x, y, z) > cell * 0.25) continue;
                if (random.next() < t * 0.45) continue;
                const drift = t * t * random.range(0, 1);
                const away = Math.hypot(x - middleX, z - middleZ) || 1;
                blocks.push({
                    center: [
                        x + ((x - middleX) / away) * drift * size * 0.15,
                        y + drift * size * 0.22,
                        z + ((z - middleZ) / away) * drift * size * 0.15,
                    ],
                    size: cell * (1.02 - t * random.range(0, 0.55)),
                    rotation: [0, 1, 2].map(() => random.range(-0.7, 0.7) * t * t) as Vec3,
                });
            }
    return blocks;
};

/**
 * Draws a sculpted solid as `name` with `decay` worked into it (none leaves it whole). Pixelated blocks are
 * real boxes with sharp edges, not part of the meshed surface.
 */
export const drawDecayed = (
    mesh: MeshBatcher,
    material: MaterialKey,
    name: string,
    cell: number,
    solid: () => Solid,
    decay?: Decay,
): void => {
    if (!decay) {
        mesh.sculpture(material, name, cell, solid);
        return;
    }
    const key = `${name}~${decayName(decay)}`;
    mesh.sculpture(material, key, cell, () => decayed(solid(), decay));
    if (decay.kind !== 'pixelated') return;
    let blocks = blockCache.get(key);
    if (!blocks) {
        if (blockCache.size > 64) blockCache.clear();
        blocks = blocksOf(solid(), decay);
        blockCache.set(key, blocks);
    }
    for (const { center, size, rotation } of blocks) mesh.orientedBox(material, center, [size, size, size], rotation);
};
