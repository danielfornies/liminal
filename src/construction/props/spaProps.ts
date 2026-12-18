import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/** A teak-slatted bench on two chamfered concrete blocks, its length along x. */
export const addBench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const half = length / 2;
        const { mesh } = context;
        for (const x of [-half + 0.25, half - 0.25]) {
            mesh.roundedBox('concrete', [x - 0.12, 0, -0.2], [x + 0.12, 0.37, 0.2], 0.025);
            mesh.box('metalDark', [x - 0.13, 0.37, -0.22], [x + 0.13, 0.385, 0.22]);
        }
        const { random } = context;
        const missing = random.chance(0.12) ? random.integer(0, 3) : -1;
        for (let slat = 0; slat < 4; slat++) {
            if (slat === missing) continue;
            const z = -0.21 + slat * 0.11;
            const trim = random.chance(0.15) ? random.range(0.05, 0.2) : 0;
            mesh.roundedBox('teak', [-half + trim, 0.385, z], [half, 0.43, z + 0.095], 0.012, 1);
        }
        addLeftOnBench(context, half);
        context.addBoxCollider({ x0: -half, z0: -0.24, x1: half, z1: 0.24 });
        context.addSeat([0, 0.43, 0], { span: Math.max(0, half - 0.3), backless: true });
    });

/** Whatever someone left on a bench: a folded towel, a bottle, a pair of flip-flops, or nothing. */
const addLeftOnBench = (context: ChunkContext, half: number): void => {
    const { mesh, random } = context;
    const x = random.range(-half + 0.35, half - 0.35);
    const kind = random.pick(['towel', 'bottle', 'flipflops', 'none', 'none'] as const);
    if (kind === 'towel') {
        const colour = random.pick(['linen', 'plasticBeige', 'fabric'] as const);
        mesh.orientedBox(colour, [x, 0.455, 0], [0.42, 0.05, 0.3], [0, random.range(-0.4, 0.4), 0], 0.015);
    } else if (kind === 'bottle') {
        mesh.cylinder('bottle', [x, random.range(-0.05, 0.05)], 0.032, [0.43, 0.63], { segments: 8 });
    } else if (kind === 'flipflops') {
        for (const dx of [0, 0.14]) {
            mesh.orientedBox('plasticRed', [x + dx, 0.44, 0.02], [0.1, 0.02, 0.26], [0, random.range(-0.5, 0.5), 0]);
        }
    }
};

/**
 * A white sun lounger on a tubular frame, its slatted backrest raised at the head end (-z), so whoever lies
 * on it looks out over its foot, the way it faces (+z).
 */
export const addLounger = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        context.mesh.withFrame({ position: [0, 0], turns: 2 }, () => drawLounger(context));
        context.addSeat([0, 0.3, -0.2], { posture: 'reclined' });
    });

/** The lounger itself, its head end at +z. */
const drawLounger = (context: ChunkContext): void => {
    const { mesh, random } = context;
    for (const side of [-1, 1]) {
        const x = side * 0.3;
        mesh.tube('plasticWhite', [x, 0.26, -0.95], [x, 0.26, 0.45], 0.022, 8);
        mesh.tube('plasticWhite', [x, 0.02, -0.88], [x, 0.26, -0.8], 0.02, 8);
        mesh.tube('plasticWhite', [x, 0.02, 0.38], [x, 0.26, 0.32], 0.02, 8);
        mesh.cylinder('rubber', [x, -0.88], 0.03, [0, 0.03], { segments: 8 });
        mesh.torus('rubber', [x, 0.06, 0.38], 0.05, 0.018, { axis: 'x' });
    }
    mesh.tube('plasticWhite', [-0.3, 0.26, -0.95], [0.3, 0.26, -0.95], 0.022, 8);
    for (let slat = 0; slat < 11; slat++) {
        const z = -0.93 + slat * 0.125;
        mesh.box('plasticWhite', [-0.3, 0.27, z], [0.3, 0.3, z + 0.1]);
    }
    const tilt = random.range(0.55, 1.2);
    const reach = 0.72;
    const [dy, dz] = [Math.sin(tilt), Math.cos(tilt)];
    mesh.withFrame(
        { position: [0, 0.45], turns: 0 },
        () => {
            for (let slat = 0; slat < 6; slat++) {
                const along = 0.06 + slat * 0.115;
                mesh.orientedBox('plasticWhite', [0, 0.3 + along * dy, along * dz], [0.6, 0.03, 0.095], [-tilt, 0, 0]);
            }
            for (const x of [-0.3, 0.3])
                mesh.tube('plasticWhite', [x, 0.28, 0], [x, 0.28 + reach * dy, reach * dz], 0.02, 8);
        },
        0,
    );
    mesh.tube(
        'plasticWhite',
        [-0.3, 0.28 + reach * dy, 0.45 + reach * dz],
        [0.3, 0.28 + reach * dy, 0.45 + reach * dz],
        0.02,
        8,
    );
    const extra = random.pick(['towel', 'cushion', 'fallen', 'none', 'none'] as const);
    if (extra === 'towel') {
        const colour = random.pick(['linen', 'plasticBeige', 'fabric'] as const);
        mesh.box(colour, [-0.3, 0.3, -0.5], [0.3, 0.325, -0.1]);
    } else if (extra === 'cushion') {
        mesh.roundedBox('linen', [-0.26, 0.3, -0.85], [0.26, 0.37, -0.45], 0.03, 1);
    } else if (extra === 'fallen') {
        mesh.orientedBox('linen', [0.45, 0.04, -0.3], [0.5, 0.07, 0.4], [0, 0.3, 0], 0.03);
    }
    context.addBoxCollider({ x0: -0.35, z0: -1, x1: 0.35, z1: 0.95 });
};

/** One arching palm frond from `base`, reaching `length` towards `angle`, its tip drooping. */
const addFrond = (mesh: MeshBatcher, base: Vec3, angle: number, length: number, rise: number): void => {
    const pieces = 5;
    let point = base;
    for (let piece = 0; piece < pieces; piece++) {
        const t = (piece + 1) / pieces;
        const next: Vec3 = [
            base[0] + Math.cos(angle) * length * t,
            base[1] + rise * Math.sin(t * Math.PI * 0.85) - length * 0.25 * t * t,
            base[2] + Math.sin(angle) * length * t,
        ];
        const middle: Vec3 = [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2, (point[2] + next[2]) / 2];
        const run = Math.hypot(next[0] - point[0], next[2] - point[2]);
        const pitch = Math.atan2(next[1] - point[1], run);
        const width = 0.2 * Math.sin((t - 0.1) * Math.PI) + 0.04;
        mesh.orientedBox(
            'leaf',
            middle,
            [Math.hypot(run, next[1] - point[1]) + 0.02, 0.012, width],
            [0, -angle, pitch],
        );
        point = next;
    }
};

/**
 * `length` cut back, a fifth at a time, until a frond from `base` towards `angle` reaches nothing solid, as a palm
 * stood by a wall grows its fronds along it rather than through it.
 */
const fittedFrond = (context: ChunkContext, base: Vec3, angle: number, length: number, rise: number): number => {
    const tip = (reach: number): Vec3 => [
        base[0] + Math.cos(angle) * reach,
        base[1] + rise * Math.sin(Math.PI * 0.85) - reach * 0.25,
        base[2] + Math.sin(angle) * reach,
    ];
    let fitted = length;
    while (fitted > 0.3 && context.isSolidNear(tip(fitted + 0.05), 0.08)) fitted = Math.max(0.3, fitted * 0.8);
    return fitted;
};

/** A pot of one of three sorts: flared terracotta, plain beige plastic or a squat concrete tub. */
const addPot = (context: ChunkContext, kind: 'terracotta' | 'plasticBeige' | 'concrete'): number => {
    const { mesh } = context;
    if (kind === 'terracotta') {
        mesh.lathe(
            'terracotta',
            [0, 0, 0],
            [
                [0, 0],
                [0.18, 0],
                [0.2, 0.03],
                [0.25, 0.38],
                [0.29, 0.39],
                [0.29, 0.45],
                [0.25, 0.46],
                [0.25, 0.42],
                [0, 0.42],
            ],
            20,
        );
        mesh.disc('cardboard', [0, 0], [0, 0.25], 0.421);
        return 0.42;
    }
    if (kind === 'plasticBeige') {
        mesh.cylinder(kind, [0, 0], 0.22, [0, 0.3], { topRadius: 0.27, segments: 14 });
        mesh.disc('cardboard', [0, 0], [0, 0.24], 0.295);
        return 0.3;
    }
    mesh.cylinder('concrete', [0, 0], 0.3, [0, 0.26], { segments: 14 });
    mesh.disc('cardboard', [0, 0], [0, 0.27], 0.261);
    return 0.26;
};

/** A snake plant: a clump of stiff blades standing up out of the pot, a few leaning. */
const addBlades = (context: ChunkContext, rim: number, height: number): void => {
    const { mesh, random } = context;
    const count = random.integer(6, 9);
    for (let blade = 0; blade < count; blade++) {
        const angle = random.range(0, Math.PI * 2);
        const r = random.range(0, 0.12);
        const lean = random.range(0, 0.12);
        const base: Vec3 = [Math.cos(angle) * r, rim, Math.sin(angle) * r];
        const tip: Vec3 = [base[0] + Math.cos(angle) * lean, rim + height * random.range(0.5, 1), base[2]];
        mesh.tube('leaf', base, tip, 0.022, 4);
    }
};

/** A leafy shrub: a few lobes of foliage heaped on short stems. */
const addShrub = (context: ChunkContext, rim: number, height: number): void => {
    const { mesh, random } = context;
    const lobes = random.integer(4, 6);
    for (let lobe = 0; lobe < lobes; lobe++) {
        const angle = random.range(0, Math.PI * 2);
        const r = random.range(0, 0.15);
        const y = rim + height * random.range(0.35, 0.85);
        const center: Vec3 = [Math.cos(angle) * r, y, Math.sin(angle) * r];
        mesh.tube('teak', [0, rim, 0], center, 0.012, 4);
        mesh.sphere('leaf', center, random.range(0.12, 0.2), 6);
    }
};

/**
 * A potted plant: most often a palm with a ringed trunk and a crown of arching fronds, but also a snake plant
 * or a shrub, in a terracotta, plastic or concrete pot of its own.
 */
export const addPlant = (context: ChunkContext, placement: PropPlacement, height = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const kind = random.pick(['palm', 'palm', 'blades', 'shrub'] as const);
        const pot = kind === 'palm' ? 'terracotta' : random.pick(['terracotta', 'plasticBeige', 'concrete'] as const);
        const rim = addPot(context, pot);
        context.addCircleCollider([0, 0], 0.3);
        if (kind === 'blades') return addBlades(context, rim, height * random.range(0.5, 0.9));
        if (kind === 'shrub') return addShrub(context, rim, height * random.range(0.5, 0.8));
        const crown = height * random.range(0.6, 0.95);
        const lean: Vec3 = [random.range(-0.1, 0.1), crown, random.range(-0.1, 0.1)];
        const rings = Math.max(3, Math.round(crown / 0.12));
        for (let ring = 0; ring < rings; ring++) {
            const t = ring / rings;
            const y = 0.42 + (crown - 0.42) * t;
            const radius = 0.055 - t * 0.02;
            mesh.cylinder('teak', [lean[0] * t, lean[2] * t], radius, [y, y + (crown - 0.42) / rings], {
                topRadius: radius * 0.8,
                segments: 8,
            });
        }
        const fronds = random.integer(6, 10);
        for (let frond = 0; frond < fronds; frond++) {
            const angle = (frond / fronds) * Math.PI * 2 + random.range(-0.25, 0.25);
            const rise = random.range(0.1, 0.35);
            addFrond(mesh, lean, angle, fittedFrond(context, lean, angle, random.range(0.4, 0.8), rise), rise);
        }
        for (let shoot = 0; shoot < 3; shoot++)
            addFrond(mesh, lean, random.range(0, Math.PI * 2), random.range(0.2, 0.3), random.range(0.35, 0.5));
    });

/** What can be left floating in a pool. */
export type PoolToy = 'ring' | 'noodle' | 'kickboard' | 'ball' | 'lilo' | 'duck';

/** The bright plastics a pool toy comes in, faded by the water. */
const toyColours = ['plasticRed', 'plasticYellow', 'fairTeal', 'fairBlue', 'plasticWhite', 'fairRed'] as const;

/** Half the width of each toy on the water, for finding it room. */
export const poolToyReach: Record<PoolToy, number> = {
    ring: 0.5,
    noodle: 0.8,
    kickboard: 0.3,
    ball: 0.2,
    lilo: 0.95,
    duck: 0.1,
};

/**
 * A pool toy afloat, its origin on the water's surface: a swim ring, a noodle, a kickboard, a beach ball,
 * an airbed going soft at one end, or a rubber duck. Each sits a little low in the water and tipped by the
 * last ripple, nobody near it.
 */
export const addPoolToy = (context: ChunkContext, placement: PropPlacement, toy: PoolToy): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour = random.pick(toyColours);
        switch (toy) {
            case 'ring': {
                mesh.torus(colour, [0, 0.02, 0], 0.34, 0.11, { axis: 'y' });
                // A ring in two colours has its stripes painted on in quarters.
                if (random.chance(0.6))
                    for (const turn of [0, Math.PI])
                        mesh.torus(random.pick(toyColours), [0, 0.021, 0], 0.34, 0.112, {
                            axis: 'y',
                            arc: Math.PI / 2,
                            turn,
                        });
                return;
            }
            case 'noodle': {
                // Bent by the water into a slow curve.
                const bend = random.range(0.05, 0.25);
                const points: Vec3[] = [-0.75, -0.25, 0.25, 0.75].map((x) => [x, 0.02, bend * (1 - (x / 0.75) ** 2)]);
                for (let index = 0; index < points.length - 1; index++)
                    mesh.tube(colour, points[index], points[index + 1], 0.04, 8, true);
                return;
            }
            case 'kickboard':
                mesh.roundedBox(colour, [-0.2, -0.02, -0.28], [0.2, 0.035, 0.24], 0.02, 1);
                mesh.roundedBox(colour, [-0.14, -0.02, 0.2], [0.14, 0.035, 0.3], 0.03, 1);
                return;
            case 'ball': {
                const second = random.pick(toyColours);
                mesh.sphere(colour, [0, 0.1, 0], 0.18, 12);
                mesh.ellipsoid(second, [0, 0.1, 0], [0.183, 0.183, 0.06], [1, 0, 0], 0, 12);
                return;
            }
            case 'lilo': {
                // Ribbed lengthwise; the foot end has let its air go and slumps into the water.
                const soft = random.chance(0.4) ? random.range(0.03, 0.06) : 0;
                for (let rib = 0; rib < 5; rib++) {
                    const x = -0.28 + rib * 0.14;
                    mesh.tube(colour, [x, 0.04, -0.85], [x, 0.04 - soft, 0.7], 0.07, 8, true);
                }
                mesh.roundedBox(colour, [-0.34, 0.02, 0.72], [0.34, 0.14, 0.92], 0.06, 1);
                return;
            }
            case 'duck':
                mesh.ellipsoid('plasticYellow', [0, 0.03, 0], [0.06, 0.045, 0.08], [0, 1, 0], 0, 10);
                mesh.sphere('plasticYellow', [0, 0.1, 0.05], 0.035, 8);
                mesh.box('plasticRed', [-0.012, 0.09, 0.08], [0.012, 0.1, 0.11]);
                return;
        }
    });
