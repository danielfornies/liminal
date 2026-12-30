import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import { cross, plus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { DrawnPart } from '../MeshBatcher';
import { drawFigure, type FigurePose } from '../props/figures';
import type { Decay } from '../sculpt/degenerate';
import { decaySoups, type PropDecay, type Soup } from '../sculpt/propDecay';
import { addLimb, addLump } from './nature';

/**
 * Nature where the dream has got at it, after the Shimmer: mould spreading over walls in rings of colour,
 * lichen in colours no wood grows, flowers of many kinds on one stem, wood turning to crystal, and roots and
 * boughs grown into the walls and the floor and out again. Each piece draws in the current frame; those on a
 * wall draw in a frame whose x runs along the wall, y up it and z out of its face into the room.
 */

/** The colours mould and lichen grow in, in the order they ring out from where they began. */
const lichens = [
    'lichenBone',
    'lichenSaffron',
    'lichenCoral',
    'lichenRose',
    'lichenViolet',
    'lichenTeal',
] as const satisfies readonly MaterialKey[];

const petals = [...lichens, 'petalPale', 'petalBlue', 'petalPale'] as const satisfies readonly MaterialKey[];

/** Two directions across `normal`, so a ring can be laid on the surface it faces out of. */
const tangentsOf = (normal: Vec3): [Vec3, Vec3] => {
    const helper: Vec3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const first = unit(cross(helper, normal));
    return [first, cross(normal, first)];
};

/** A run of colours, starting anywhere along the rings of `lichens`, one for each of `count` bands. */
const bandsOf = (random: SeededRandom, count: number): MaterialKey[] => {
    const start = random.integer(0, lichens.length - 1);
    const step = random.chance(0.5) ? 1 : lichens.length - 1;
    return Array.from({ length: count }, (_, band) => lichens[(start + band * step) % lichens.length]);
};

/**
 * Mould spreading over a flat wall from `center` (x along the wall, y up it) in rings of colour, each a band
 * wavering the same way as the one inside it, with spots thrown out beyond the last. Nothing goes below the
 * floor or above `top`. `spread`, from 0 to 1, is how much of the way out to `radius` it has got.
 */
export const addMouldRings = (context: ChunkContext, center: Vec2, radius: number, top: number, spread = 1): void => {
    const { mesh, random } = context;
    const bands = random.integer(3, 6);
    const colours = bandsOf(random, bands);
    const phases = [random.range(0, Math.PI * 2), random.range(0, Math.PI * 2), random.range(0, Math.PI * 2)];
    const segments = mesh.segments(Math.round(24 + radius * 18), 12);
    const shapeAt = (angle: number) =>
        1 +
        0.14 * Math.sin(3 * angle + phases[0]) +
        0.08 * Math.sin(5 * angle + phases[1]) +
        0.05 * Math.sin(9 * angle + phases[2]);
    const onWall = (angle: number, reach: number, z: number): Vec3 => {
        const r = reach * shapeAt(angle);
        return [center[0] + Math.cos(angle) * r, Math.min(top, Math.max(0.01, center[1] + Math.sin(angle) * r)), z];
    };
    for (let band = 0; band < bands; band++) {
        const outer = radius * ((band + 1) / bands);
        const inner = band === 0 ? 0 : outer - (radius / bands) * random.range(0.6, 0.95);
        // Each band stands a hair proud of the one beneath, so none flickers through another.
        const z = 0.004 + (bands - band) * 0.0012;
        const wobble = random.range(0.9, 1.1);
        const outerRing: Vec3[] = [];
        const innerRing: Vec3[] = [];
        for (let step = 0; step <= segments; step++) {
            const angle = (step / segments) * Math.PI * 2;
            outerRing.push(onWall(angle, outer * wobble * spread, z));
            innerRing.push(onWall(angle, inner * wobble * spread, z));
        }
        mesh.strip(colours[band], innerRing, outerRing, [0, 0, 1]);
    }
    for (let spot = random.integer(4, 9); spot > 0; spot--) {
        const angle = random.range(0, Math.PI * 2);
        const reach = radius * random.range(1.1, 1.45);
        const [, furthest] = onWall(angle, reach, 0);
        if (furthest <= 0.05 || furthest >= top) continue;

        const [x, y] = onWall(angle, reach * spread, 0);
        const size = radius * spread * random.range(0.04, 0.1);
        mesh.ellipsoid(random.pick(lichens), [x, y, 0], [size, size * 0.9, size * 0.25], [0, 0, 1], 0, 7);
    }
};

/**
 * Cushions of lichen heaped on a surface at `at`, facing out along `normal`: a broad pale one, smaller and
 * brighter ones on top of it towards where it began, and a few strays round about.
 */
export const addLichen = (context: ChunkContext, at: Vec3, normal: Vec3, radius: number): void => {
    const { mesh, random } = context;
    const n = unit(normal);
    const [u, v] = tangentsOf(n);
    const layers = random.integer(2, 3);
    const colours = bandsOf(random, layers);
    // A ragged cushion beneath, smoother ones heaped on it.
    addLump(context, colours[0], plus(at, times(n, radius * 0.1)), {
        radii: [radius, radius * 0.2, radius * random.range(0.7, 1)],
        roughness: 0.35,
        detail: 1,
        up: n,
        spin: random.range(0, Math.PI),
    });
    for (let layer = 1; layer < layers; layer++) {
        const size = radius * (1 - layer / (layers + 0.5));
        const drift = radius * 0.25 * (layer / layers);
        const center = plus(plus(at, times(u, random.range(-drift, drift))), times(n, size * 0.12 + layer * 0.006));
        mesh.ellipsoid(colours[layer], center, [size, size * 0.2, size * random.range(0.7, 1)], n, 0, 7);
    }
    for (let stray = random.integer(0, 2); stray > 0; stray--) {
        const angle = random.range(0, Math.PI * 2);
        const reach = radius * random.range(1.2, 1.8);
        const center = plus(plus(at, times(u, Math.cos(angle) * reach)), times(v, Math.sin(angle) * reach));
        const size = radius * random.range(0.15, 0.3);
        mesh.ellipsoid(random.pick(lichens), center, [size, size * 0.25, size], n, 0, 5);
    }
};

/**
 * One head of a flower of no one kind, at `at`, facing `facing`: an open cup, a hanging bell, a flat disc or
 * a spike of buds, in any colour, a few triangles each, since a turned tree bears dozens.
 */
export const addBloom = (context: ChunkContext, at: Vec3, facing: Vec3, size: number): void => {
    const { mesh, random } = context;
    const petal = random.pick(petals);
    const heart = random.pick(lichens);
    const n = unit(facing);
    const dot = (center: Vec3, radius: number) => mesh.ellipsoid(heart, center, [radius, radius, radius], n, 0, 5);
    switch (random.weighted({ cup: 3, bell: 2, disc: 2, spike: 1.2 })) {
        case 'cup':
            mesh.taperedTube(petal, at, plus(at, times(n, size * 0.6)), [size * 0.1, size * 0.55], 6);
            dot(plus(at, times(n, size * 0.4)), size * 0.16);
            return;
        case 'bell':
            mesh.taperedTube(
                petal,
                plus(at, times(n, size * 0.1)),
                plus(at, times(n, -size * 0.8)),
                [size * 0.08, size * 0.45],
                6,
            );
            return;
        case 'disc':
            mesh.ellipsoid(petal, at, [size * 0.75, size * 0.07, size * 0.75], n, random.range(0, Math.PI), 6);
            dot(plus(at, times(n, size * 0.06)), size * 0.2);
            return;
        case 'spike':
            for (let bud = 0; bud < 3; bud++) dot(plus(at, times(n, bud * size * 0.3)), size * (0.26 - bud * 0.06));
            return;
    }
};

/**
 * Flowers of many kinds on one plant: a few stalks from `base` leaning out about `up`, each forking, and
 * every fork ending in a head of another kind and colour, as if the plant could not decide what it was.
 */
export const addHybridFlowers = (context: ChunkContext, base: Vec3, up: Vec3, size: number): void => {
    const { mesh, random } = context;
    const n = unit(up);
    const [u, v] = tangentsOf(n);
    for (let stalk = random.integer(2, 3); stalk > 0; stalk--) {
        const lean = plus(times(u, random.range(-0.5, 0.5)), times(v, random.range(-0.5, 0.5)));
        const direction = unit(plus(n, lean));
        const fork = plus(base, times(direction, size * random.range(0.5, 0.9)));
        mesh.taperedTube('foliageOlive', base, fork, [size * 0.035, size * 0.025], 4);
        for (let head = random.integer(1, 2); head > 0; head--) {
            const spread = unit(
                plus(direction, plus(times(u, random.range(-0.7, 0.7)), times(v, random.range(-0.7, 0.7)))),
            );
            const tip = plus(fork, times(spread, size * random.range(0.25, 0.55)));
            mesh.taperedTube('foliageOlive', fork, tip, [size * 0.025, size * 0.015], 4);
            addBloom(context, tip, spread, size * random.range(0.22, 0.38));
        }
    }
};

/** A cluster of crystal shards breaking out of a surface at `at`, pointing out along `direction`. */
export const addCrystals = (context: ChunkContext, at: Vec3, direction: Vec3, length: number): void => {
    const { mesh, random } = context;
    const n = unit(direction);
    const [u, v] = tangentsOf(n);
    for (let shard = random.integer(2, 5); shard > 0; shard--) {
        const tilt = plus(times(u, random.range(-0.6, 0.6)), times(v, random.range(-0.6, 0.6)));
        const reach = length * random.range(0.4, 1);
        const pointing = unit(plus(n, tilt));
        const root = plus(at, times(pointing, -reach * 0.15));
        mesh.taperedTube('shimmerCrystal', root, plus(root, times(pointing, reach)), [reach * 0.13, reach * 0.01], 5);
    }
};

/** A thin root forking off a thicker one at `from` on a wall, running off to one side, in and out of it. */
const addRootlet = (context: ChunkContext, from: Vec3, radius: number, half: number, top: number): void => {
    const { random } = context;
    const side = random.chance(0.5) ? 1 : -1;
    const twig: Vec3[] = [from];
    for (let step = 1; step <= 3; step++) {
        const [x, y] = twig[twig.length - 1];
        twig.push([
            Math.max(-half, Math.min(half, x + side * random.range(0.15, 0.35))),
            Math.min(top, y + random.range(0.05, 0.3)),
            random.chance(0.35) ? -0.03 : random.range(0.015, 0.03),
        ]);
    }
    addLimb(context, 'bark', twig, { radii: [radius, 0.008], sides: 4, rings: 6, gnarl: 0.2 });
};

/**
 * Roots grown up a wall from the floor, `half` either side of the frame's middle and no higher than `top`:
 * a few thick ones splaying over the floor at their feet, climbing, wandering, sinking into the wall and
 * coming out again higher up, with thinner ones forking off them and lichen where they surface.
 */
export const addCreepingRoots = (context: ChunkContext, half: number, top: number): void => {
    const { random } = context;
    for (let root = random.integer(2, 4); root > 0; root--) {
        let x = random.range(-half * 0.7, half * 0.7);
        const points: Vec3[] = [
            [x + random.range(-0.4, 0.4), -0.05, random.range(0.45, 0.8)],
            [x + random.range(-0.15, 0.15), 0.04, random.range(0.12, 0.2)],
        ];
        const reach = random.range(0.5, 0.95) * top;
        for (let y = 0.25; y < reach; y += random.range(0.3, 0.55)) {
            x = Math.max(-half, Math.min(half, x + random.range(-0.35, 0.35)));
            points.push([x, y, random.chance(0.22) ? -0.06 : random.range(0.03, 0.07)]);
        }
        const girth = random.range(0.07, 0.13);
        addLimb(context, 'bark', points, { radii: [girth, 0.015], sides: 6, rings: points.length * 3, gnarl: 0.25 });
        const surfaced = points.slice(2).filter(([, , z]) => z > 0);
        if (!surfaced.length) continue;

        for (let branch = random.integer(1, 3); branch > 0; branch--)
            addRootlet(context, random.pick(surfaced), girth * 0.5, half, top);
        for (let patch = random.integer(0, 2); patch > 0; patch--) {
            const [px, py] = random.pick(surfaced);
            addLichen(context, [px + random.range(-0.15, 0.15), py, 0], [0, 0, 1], random.range(0.08, 0.16));
        }
    }
};

/**
 * A bough burst out of the wall at `height`, thick as a thigh where it leaves it, reaching `reach` into the
 * room and turning up to the light; its limbs bear leaves, and flowers of no one kind, no higher than `top`.
 */
export const addBoughFromWall = (
    context: ChunkContext,
    { height, reach, top, girth }: { height: number; reach: number; top: number; girth: number },
): void => {
    const { random } = context;
    const rise = Math.min(top - height - 0.6, reach * random.range(0.3, 0.6));
    const tip: Vec3 = [random.range(-0.4, 0.4) * reach, height + rise, reach];
    const elbow: Vec3 = [tip[0] * 0.4, height - random.range(0, 0.15), reach * 0.5];
    addLimb(context, 'bark', [[0, height, -0.4], [0, height, 0.1], elbow, tip], {
        radii: [girth, girth * 0.4],
        flare: 0.4,
        gnarl: 0.18,
        sides: 8,
        rings: 10,
    });
    for (let limb = random.integer(2, 3); limb > 0; limb--) {
        const end: Vec3 = [
            tip[0] + random.range(-0.9, 0.9),
            Math.min(top - 0.5, tip[1] + random.range(0.2, 0.7)),
            tip[2] + random.range(-0.3, 0.6),
        ];
        addLimb(context, 'bark', [tip, plus(times(plus(tip, end), 0.5), [0, 0.1, 0]), end], {
            radii: [girth * 0.35, girth * 0.08],
            sides: 5,
            rings: 5,
            gnarl: 0.12,
        });
        const leaves = Math.min(0.6, (top - end[1]) * 0.8);
        if (leaves > 0.2)
            addLump(context, random.pick(['foliageDark', 'foliageOlive'] as const), end, {
                radii: [leaves * 1.3, leaves * 0.7, leaves],
                roughness: 0.32,
                sag: 0.35,
                detail: 1,
                spin: random.range(0, Math.PI),
            });
        addHybridFlowers(context, plus(end, [0, -0.05, 0.1]), [0, 1, 0.4], random.range(0.25, 0.4));
    }
    addLichen(context, [elbow[0], elbow[1] + girth * 0.6, elbow[2]], [0, 1, 0], girth * 1.2);
};

/**
 * Roots heaving up through the floor round the frame's origin, `radius` across: thick arches out of the
 * broken ground and back into it further off, knotted where they rise, flowering where they crest.
 */
export const addRootHeave = (context: ChunkContext, radius: number): void => {
    const { random } = context;
    const roots = random.integer(4, 6);
    const start = random.range(0, Math.PI * 2);
    for (let root = 0; root < roots; root++) {
        const angle = start + (root / roots) * Math.PI * 2 + random.range(-0.3, 0.3);
        const out = radius * random.range(1.3, 2);
        const crest = random.range(0.25, 0.6);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const at = (distance: number, y: number): Vec3 => [cos * distance, y, sin * distance];
        addLimb(context, 'bark', [at(0, -0.3), at(radius * 0.4, crest), at(out * 0.75, crest * 0.6), at(out, -0.25)], {
            radii: [random.range(0.1, 0.16), 0.04],
            sides: 6,
            rings: 9,
            gnarl: 0.22,
        });
        if (random.chance(0.5)) addHybridFlowers(context, at(radius * 0.45, crest + 0.06), [0, 1, 0], 0.3);
        else addLichen(context, at(radius * 0.6, crest + 0.08), [0, 1, 0], 0.12);
    }
    addLump(context, 'bark', [0, 0.05, 0], {
        radii: [radius * 0.5, 0.3, radius * 0.45],
        roughness: 0.4,
        sag: 0.5,
        detail: 1,
    });
};

/** How high up a wall the chest of a body sunk in it is, where the mould round it rings out from. */
export const bodyMiddle = 1.25;

/**
 * A body half sunk into a wall, grown over from the feet up, the mould round it spreading over the wall in
 * rings out to `rings` from its chest, `spread` of the way there so far; nothing reaches above `top`.
 */
export const addBodyInWall = (
    context: ChunkContext,
    {
        pose,
        material,
        rings,
        top,
        spread = 1,
    }: { pose: FigurePose; material: MaterialKey; rings: number; top: number; spread?: number },
): void => {
    const { mesh, random } = context;
    // In whole centimetres, as `decayName` remembers the mesh by.
    const decay: Decay = {
        kind: 'growth',
        seed: random.integer(0, 3),
        from: -random.integer(100, 140) / 100,
        to: -random.integer(0, 30) / 100,
        axis: [0, -1, 0],
    };
    // Its back just inside the wall, so the wall's face crosses it behind the shoulders.
    mesh.withFrame({ position: [0, 0.05], turns: 0 }, () => drawFigure(mesh, pose, material, 'classical', decay));
    addMouldRings(context, [0, bodyMiddle], rings, top, spread);
    // Veins of root run out from it through the mould, in and out of the wall.
    for (let vein = random.integer(3, 5); vein > 0; vein--) {
        const angle = random.range(0, Math.PI * 2);
        const points: Vec3[] = [0, 1, 2, 3].map((step) => {
            const reach = 0.25 + step * rings * spread * 0.3;
            const bend = angle + random.range(-0.3, 0.3);
            return [
                Math.cos(bend) * reach,
                Math.max(0.05, bodyMiddle + Math.sin(bend) * reach),
                step % 2 ? 0.02 : -0.02,
            ];
        });
        addLimb(context, 'bark', points, { radii: [0.05, 0.008], sides: 5, rings: 9, gnarl: 0.25 });
    }
    for (let patch = random.integer(2, 4); patch > 0; patch--)
        addLichen(context, [random.range(-0.2, 0.2), random.range(0.4, 1.5), 0.12], [0, 0.3, 1], 0.07);
};

/** A body grown out of a tree's trunk of `girth`, its back still inside the wood, overgrown from the feet. */
const addBodyInTrunk = (context: ChunkContext, girth: number): void => {
    const { mesh, random } = context;
    const facing = random.range(0, Math.PI * 2);
    const pose = random.pick<FigurePose>(['standing', 'reaching', 'armsOpen', 'praying', 'coveringEyes']);
    const decay: Decay = { kind: 'growth', seed: random.integer(0, 3), from: -1.2, to: -0.1, axis: [0, -1, 0] };
    mesh.withFrame(
        {
            position: [Math.sin(facing) * girth * 0.7, Math.cos(facing) * girth * 0.7],
            turns: 0,
            pose: { yaw: facing },
        },
        () => {
            drawFigure(mesh, pose, random.pick(['lichenGrey', 'moss'] as const), 'classical', decay);
            for (let twig = random.integer(2, 4); twig > 0; twig--) {
                const from: Vec3 = [random.range(-0.15, 0.15), random.range(1.45, 1.7), random.range(-0.05, 0.05)];
                const to: Vec3 = [from[0] * 4 + random.range(-0.3, 0.3), from[1] + random.range(0.4, 0.9), -0.1];
                addLimb(context, 'bark', [from, plus(times(plus(from, to), 0.5), [0, 0.05, 0.05]), to], {
                    radii: [0.025, 0.004],
                    sides: 4,
                    rings: 5,
                });
                addHybridFlowers(context, to, [0, 1, 0.2], 0.22);
            }
        },
    );
};

/**
 * The ways a natural thing may turn: blooming with flowers of no one kind, mottled with lichen, wrung like
 * a cloth, swollen with tumours, standing twice in one place, turning to crystal from the ground up, or
 * grown round a body.
 */
export type NatureTurn = 'blooming' | 'lichen' | 'wrung' | 'tumorous' | 'doubled' | 'crystal' | 'body';

export const natureTurns = [
    'blooming',
    'lichen',
    'wrung',
    'tumorous',
    'doubled',
    'crystal',
    'body',
] as const satisfies readonly NatureTurn[];

/** What a natural thing is shaped like: a tree standing tall, a plant low on the ground, wood lying along x. */
export type NaturalForm = 'tree' | 'plant' | 'lying';

type SurfacePoint = { at: Vec3; normal: Vec3 };

/** Points spread evenly over what was drawn, `count` of them that `keep` keeps, each with its facing. */
const pointsOn = (
    drawn: readonly DrawnPart[],
    random: SeededRandom,
    count: number,
    keep: (point: SurfacePoint) => boolean,
): SurfacePoint[] => {
    const triangles: { soup: Soup; index: number; area: number }[] = [];
    let total = 0;
    for (const { soup } of drawn)
        for (let index = 0; index < soup.positions.length / 9; index++) {
            const p = soup.positions;
            const o = index * 9;
            const e1 = [p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]];
            const e2 = [p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]];
            const area =
                Math.hypot(
                    e1[1] * e2[2] - e1[2] * e2[1],
                    e1[2] * e2[0] - e1[0] * e2[2],
                    e1[0] * e2[1] - e1[1] * e2[0],
                ) / 2;
            total += area;
            triangles.push({ soup, index, area });
        }
    const points: SurfacePoint[] = [];
    for (let attempt = 0; attempt < count * 6 && points.length < count && total > 0; attempt++) {
        let remaining = random.next() * total;
        const triangle = triangles.find(({ area }) => (remaining -= area) <= 0) ?? triangles[triangles.length - 1];
        const [a, b] = [random.next(), random.next()];
        const [s, t] = a + b > 1 ? [1 - a, 1 - b] : [a, b];
        const corner = (soupArray: number[], k: number, axis: number) => soupArray[triangle.index * 9 + k * 3 + axis];
        const blend = (soupArray: number[], axis: number) =>
            corner(soupArray, 0, axis) * (1 - s - t) + corner(soupArray, 1, axis) * s + corner(soupArray, 2, axis) * t;
        const at: Vec3 = [0, 1, 2].map((axis) => blend(triangle.soup.positions, axis)) as Vec3;
        const normal = unit([0, 1, 2].map((axis) => blend(triangle.soup.normals, axis)) as Vec3);
        const point = { at, normal };
        if (keep(point)) points.push(point);
    }
    return points;
};

/** How high what was drawn reaches, along the frame's y for what stands and its x for what lies. */
const spanOf = (drawn: readonly DrawnPart[], axis: 0 | 1): Vec2 => {
    let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const { soup } of drawn)
        for (let i = axis; i < soup.positions.length; i += 3) {
            low = Math.min(low, soup.positions[i]);
            high = Math.max(high, soup.positions[i]);
        }
    return [low, high];
};

/**
 * The decay a wrung, swollen or doubled natural thing takes, partway up it, or along it when it lies: from
 * lower down the further nature has turned (`amount`).
 */
const decayOfTurn = (turn: 'wrung' | 'tumorous' | 'doubled', { form, random, ceiling, amount }: Turning): PropDecay => {
    const from = 0.45 - amount * 0.4 + random.range(0, 0.15);
    return {
        kind: turn === 'wrung' ? 'twisted' : turn === 'tumorous' ? 'growth' : 'doubled',
        seed: random.integer(0, 1_000_000),
        from,
        to: Math.min(1.05, from + random.range(0.4, 0.65)),
        axis: form === 'lying' ? 0 : 1,
        ceiling,
    };
};

/**
 * How a natural thing of `form` turns: in which way, and how far nature has turned where it stands
 * (`amount`, from 0 to 1). Whatever the turn adds is drawn from `random`. `girth` is a tree's trunk, for a
 * body to grow out of, and `ceiling` the highest a swollen thing may reach.
 */
export type Turning = {
    turn: NatureTurn;
    form: NaturalForm;
    amount: number;
    random: SeededRandom;
    girth: number;
    ceiling: number;
};

/** The turns that dress a thing's surface at points spread over it, where the others work on its shape. */
type SurfaceTurn = 'blooming' | 'lichen' | 'crystal';

/** How many points a turn dresses, on a tree and on anything smaller, halfway to nature turned as far as it goes. */
const pointCounts = {
    blooming: { tree: 12, small: 5 },
    lichen: { tree: 4, small: 2 },
    crystal: { tree: 6, small: 3 },
} as const satisfies Record<SurfaceTurn, { tree: number; small: number }>;

const pointCount = (turn: SurfaceTurn, form: NaturalForm, amount: number): number =>
    Math.round(pointCounts[turn][form === 'tree' ? 'tree' : 'small'] * (0.5 + amount));

/** How far along what was drawn a point lies, from 0 to 1 over `span` of `axis`. */
const alongOf = ([low, high]: Vec2, axis: 0 | 1, { at }: SurfacePoint): number => (at[axis] - low) / (high - low || 1);

/** Whether flowers, or lichen, would come at a point `along` the way up a thing of `form`, or along one that lies. */
const suitsPoint = (
    turn: 'blooming' | 'lichen',
    form: NaturalForm,
    { normal: [, up] }: SurfacePoint,
    along: number,
): boolean => {
    if (turn === 'blooming') return form === 'lying' ? up > 0.3 : along > 0.35 && up > -0.3;

    return form === 'tree' ? along < 0.45 && Math.abs(up) < 0.75 : up > -0.2;
};

/** Dresses one point of a thing `size` high, or long, as `turn` does. */
const dressPoint = (context: ChunkContext, turn: SurfaceTurn, { at, normal }: SurfacePoint, size: number): void => {
    if (turn === 'blooming') addBloom(context, at, plus(normal, [0, 0.6, 0]), Math.min(0.3, 0.08 + size * 0.025));
    else if (turn === 'lichen') addLichen(context, at, normal, Math.min(0.22, 0.05 + size * 0.025));
    else addCrystals(context, at, plus(normal, [0, 0.5, 0]), Math.min(1.1, 0.15 + size * 0.09));
};

/** How far crystal has crept up from the ground, or along from one end, from 0 to 1 and past it: it stops partway, ragged. */
const crystalReach = (amount: number, random: SeededRandom): number => 0.25 + amount * 0.6 + random.range(0, 0.3);

/**
 * Draws a natural thing with its turn worked into it, in the current frame. `draw` draws it as it would be,
 * from the room's own stream, so the room builds on as it would have.
 */
export const drawTurned = (context: ChunkContext, turning: Turning, draw: () => void): void => {
    const { mesh } = context;
    const { turn, form, amount, random, girth } = turning;
    if (turn === 'wrung' || turn === 'tumorous' || turn === 'doubled') {
        mesh.withDecay(decayOfTurn(turn, turning), draw);
        return;
    }
    if (turn === 'body') {
        draw();
        context.withRandom(random, () => addBodyInTrunk(context, girth));
        return;
    }
    const axis = form === 'lying' ? 0 : 1;
    let span: Vec2 = [0, 1];
    let points: SurfacePoint[] = [];
    mesh.rework(draw, (drawn) => {
        span = spanOf(drawn, axis);
        const count = pointCount(turn, form, amount);
        if (turn !== 'crystal') {
            points = pointsOn(drawn, random, count, (point) =>
                suitsPoint(turn, form, point, alongOf(span, axis, point)),
            );
            return undefined;
        }
        const reach = crystalReach(amount, random);
        points = pointsOn(drawn, random, count, (point) => alongOf(span, axis, point) < reach);
        return crystallised(drawn, axis, span[0] + (span[1] - span[0]) * reach);
    });
    context.withRandom(random, () => {
        for (const point of points) dressPoint(context, turn, point, span[1] - span[0]);
    });
};

/**
 * How a natural thing has ripened: it flowers or gathers lichen `first`, if it does, and may then turn `stranger`, keeping
 * what came first. What it is at one `amount` is all still there at any greater one. Everything it adds is drawn from `seed`.
 */
export type Ripening = Pick<Turning, 'form' | 'amount' | 'girth' | 'ceiling'> & {
    first?: FirstTurn;
    stranger?: StrangerTurn;
    /** How thickly what came first grows, beside a thing that turns no stranger. */
    thickness: number;
    seed: number;
};

/** The turns a thing begins with, and those it may go on to. */
export type FirstTurn = 'blooming' | 'lichen';
export type StrangerTurn = Exclude<NatureTurn, FirstTurn>;

/** The decay of a ripening thing at its `amount`, and where it will end up running. */
const ripeningDecay = (turn: 'wrung' | 'tumorous' | 'doubled', ripening: Ripening): PropDecay => {
    const at = (amount: number) =>
        decayOfTurn(turn, { ...ripening, turn, amount, random: new SeededRandom(hash(ripening.seed, 'decay')) });
    const { from, to } = at(1);
    return { ...at(ripening.amount), settled: { from, to } };
};

/** Points spread over what was drawn for `turn` to dress, `count` of them, always the same first few, each with its own seed. */
const seededPoints = (
    drawn: readonly DrawnPart[],
    turn: SurfaceTurn,
    seed: number,
    count: number,
    keep: (point: SurfacePoint) => boolean,
): (SurfacePoint & { seed: number })[] =>
    pointsOn(drawn, new SeededRandom(hash(seed, turn)), count, keep).map((point, index) => ({
        ...point,
        seed: hash(seed, turn, index),
    }));

/** Draws a natural thing as far as it has ripened, in the current frame. `draw` draws it as {@link drawTurned}'s does. */
export const drawRipened = (context: ChunkContext, ripening: Ripening, draw: () => void): void => {
    const { mesh } = context;
    const { first, stranger, form, amount, thickness, seed, girth } = ripening;
    const axis = form === 'lying' ? 0 : 1;
    const drawDressed = () => {
        let size = 0;
        const dressings: { turn: SurfaceTurn; points: ReturnType<typeof seededPoints> }[] = [];
        // Every point is found on the thing as it grew, so none moves as it turns.
        mesh.rework(draw, (drawn) => {
            const span = spanOf(drawn, axis);
            size = span[1] - span[0];
            if (first) {
                const count = Math.round(pointCount(first, form, amount) * thickness);
                const suits = (point: SurfacePoint) => suitsPoint(first, form, point, alongOf(span, axis, point));
                dressings.push({ turn: first, points: seededPoints(drawn, first, seed, count, suits) });
            }
            if (stranger === 'crystal') {
                const reach = crystalReach(amount, new SeededRandom(hash(seed, 'reach')));
                const shards = seededPoints(drawn, 'crystal', seed, pointCount('crystal', form, 1), () => true);
                dressings.push({
                    turn: 'crystal',
                    points: shards.filter((point) => alongOf(span, axis, point) < reach),
                });
                return crystallised(drawn, axis, span[0] + size * reach);
            }
            if (stranger !== 'tumorous' && stranger !== 'doubled') return undefined;

            const soups = drawn.map(({ soup }) => soup);
            const decayed = decaySoups(soups, ripeningDecay(stranger, ripening));
            return decayed.map((soup, index) => ({ slot: drawn[index].slot, soup }));
        });
        for (const { turn, points } of dressings)
            for (const point of points)
                context.withRandom(new SeededRandom(point.seed), () => dressPoint(context, turn, point, size));
    };
    if (stranger === 'wrung') mesh.withDecay(ripeningDecay(stranger, ripening), drawDressed);
    else drawDressed();
    if (stranger === 'body')
        context.withRandom(new SeededRandom(hash(seed, 'body')), () => addBodyInTrunk(context, girth));
};

/** What was drawn, its every triangle below `below` along `axis` turned to crystal and the rest as it was. */
const crystallised = (drawn: readonly DrawnPart[], axis: number, below: number): DrawnPart[] => {
    const crystal: Soup = { positions: [], normals: [], uvs: [] };
    const kept = drawn.map(({ slot, soup }) => {
        const rest: Soup = { positions: [], normals: [], uvs: [] };
        for (let index = 0; index < soup.positions.length / 9; index++) {
            const o = index * 9;
            const middle = (soup.positions[o + axis] + soup.positions[o + 3 + axis] + soup.positions[o + 6 + axis]) / 3;
            const into = middle < below ? crystal : rest;
            into.positions.push(...soup.positions.slice(o, o + 9));
            into.normals.push(...soup.normals.slice(o, o + 9));
            into.uvs.push(...soup.uvs.slice(index * 6, index * 6 + 6));
        }
        return { slot, soup: rest };
    });
    return [...kept, { slot: { material: 'shimmerCrystal' }, soup: crystal }];
};
