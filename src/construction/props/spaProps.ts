import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/** The woods a bench top, slat or lounger rail is cut from, as they weather by the water. */
const benchWoods = ['teak', 'teak', 'saunaWood', 'saunaBench', 'woodPanel', 'plasticWhite'] as const;

/** The bright, faded fabrics of poolside pads, towels and slings. */
const padColours = [
    'linen',
    'plasticBeige',
    'fabric',
    'fairTeal',
    'fairBlue',
    'fairYellow',
    'fairCream',
    'plasticRed',
] as const;

/** Slats on two chamfered concrete blocks, or on side boards, or on a splayed tubular trestle. */
const benchLegs = (context: ChunkContext, half: number, depth: number): void => {
    const { mesh, random } = context;
    const legs = random.pick(['blocks', 'blocks', 'boards', 'trestle'] as const);
    for (const x of [-half + 0.25, half - 0.25]) {
        if (legs === 'blocks') {
            mesh.roundedBox('concrete', [x - 0.12, 0, -depth], [x + 0.12, 0.37, depth], 0.025);
            mesh.box('metalDark', [x - 0.13, 0.37, -depth - 0.02], [x + 0.13, 0.385, depth + 0.02]);
        } else if (legs === 'boards') {
            mesh.box('saunaWood', [x - 0.025, 0, -depth], [x + 0.025, 0.385, depth]);
        } else {
            for (const z of [-depth + 0.03, depth - 0.03]) {
                mesh.tube('metalDark', [x, 0.385, z * 0.6], [x, 0, z * 1.1], 0.016, 6);
            }
            mesh.tube('metalDark', [x, 0.385, -depth], [x, 0.385, depth], 0.016, 6);
        }
    }
    if (legs === 'trestle') mesh.tube('metalDark', [-half + 0.25, 0.12, 0], [half - 0.25, 0.12, 0], 0.012, 6);
};

/** What a bench's builder says about itself: how deep its seat is, and whether it has a back to lean on. */
interface BenchBuilt {
    depth: number;
    backless: boolean;
}

/** Teak (or other) slats across the legs, and now and then a back of rails on two posts. */
const slatBench = (context: ChunkContext, half: number): BenchBuilt => {
    const { mesh, random } = context;
    const depth = 0.2;
    benchLegs(context, half, depth);
    const wood = random.pick(benchWoods);
    const count = random.integer(3, 5);
    const pitch = (depth * 2 + 0.02) / count;
    const missing = random.chance(0.12) ? random.integer(0, count - 1) : -1;
    for (let slat = 0; slat < count; slat++) {
        if (slat === missing) continue;
        const z = -depth - 0.01 + slat * pitch;
        const trim = random.chance(0.15) ? random.range(0.05, 0.2) : 0;
        mesh.roundedBox(wood, [-half + trim, 0.385, z], [half, 0.43, z + pitch - 0.015], 0.012, 1);
    }
    if (!random.chance(0.25)) return { depth, backless: true };

    for (const x of [-half + 0.25, half - 0.25])
        mesh.box('metalDark', [x - 0.02, 0.43, -depth], [x + 0.02, 0.78, -depth + 0.03]);
    for (const y of [0.55, 0.68]) mesh.box(wood, [-half + 0.25, y, -depth], [half - 0.25, y + 0.09, -depth + 0.025]);
    return { depth, backless: false };
};

/** A single slab of stone or tile on two piers. */
const slabBench = (context: ChunkContext, half: number): BenchBuilt => {
    const { mesh, random } = context;
    const depth = random.range(0.22, 0.27);
    const stone = random.pick(['concrete', 'marbleWhite', 'porcelain', 'concreteBlock'] as const);
    for (const x of [-half + 0.3, half - 0.3])
        mesh.box(stone, [x - 0.14, 0, -depth + 0.03], [x + 0.14, 0.37, depth - 0.03]);
    mesh.roundedBox(stone, [-half, 0.37, -depth], [half, 0.43, depth], 0.02, 1);
    if (random.chance(0.2)) mesh.box('concrete', [-half + 0.3, 0.43, -depth], [-half + 0.55, 0.436, depth]);
    return { depth, backless: true };
};

/** Wire rods across a tubular frame, one gone now and then. */
const meshBench = (context: ChunkContext, half: number): BenchBuilt => {
    const { mesh, random } = context;
    const depth = 0.2;
    const frame = random.pick(['chrome', 'metalPaint', 'metalDark', 'plasticWhite'] as const);
    for (const x of [-half + 0.1, half - 0.1]) {
        mesh.tube(frame, [x, 0.4, -depth], [x, 0.4, depth], 0.014, 6);
        for (const z of [-depth, depth]) mesh.tube(frame, [x, 0.4, z], [x, 0, z], 0.014, 6);
    }
    const rods = Math.round((half * 2) / 0.06);
    const gone = random.chance(0.2) ? random.integer(0, rods - 1) : -1;
    for (let rod = 0; rod < rods; rod++) {
        if (rod === gone) continue;
        const x = -half + 0.1 + (rod / (rods - 1)) * (half * 2 - 0.2);
        mesh.box(frame, [x - 0.008, 0.41, -depth], [x + 0.008, 0.43, depth]);
    }
    return { depth, backless: true };
};

/** A changing bench: slats over a shoe shelf, a rail of hooks above it, a towel on one. */
const changingBench = (context: ChunkContext, half: number): BenchBuilt => {
    const { mesh, random } = context;
    const depth = 0.2;
    benchLegs(context, half, depth);
    const wood = random.pick(benchWoods);
    for (let slat = 0; slat < 4; slat++) {
        const z = -depth + slat * 0.105;
        mesh.box(wood, [-half, 0.385, z], [half, 0.43, z + 0.09]);
    }
    mesh.box('metalDark', [-half + 0.1, 0.1, -depth + 0.02], [half - 0.1, 0.115, depth - 0.02]);
    for (const x of [-half + 0.05, half - 0.05])
        mesh.box('metalDark', [x - 0.02, 0.43, -depth], [x + 0.02, 1.35, -depth + 0.04]);
    mesh.box(wood, [-half, 1.2, -depth], [half, 1.3, -depth + 0.03]);
    const hooks = Math.max(2, Math.round((half * 2) / 0.35));
    for (let hook = 0; hook < hooks; hook++) {
        const x = -half + 0.2 + (hook / (hooks - 1)) * (half * 2 - 0.4);
        mesh.cylinder('chrome', [x, -depth + 0.07], 0.01, [1.22, 1.26], { segments: 6 });
        if (random.chance(0.3)) {
            const yaw = random.range(-0.1, 0.1);
            mesh.orientedBox(random.pick(padColours), [x, 0.95, -depth + 0.09], [0.28, 0.5, 0.04], [0, yaw, 0], 0.01);
        }
    }
    return { depth, backless: false };
};

/** Zones whose benches may be changing benches, hooks and all: the baths and their back rooms. */
const changingZones = new Set(['spa', 'sauna', 'service', 'poolrooms', 'nightPools']);

/**
 * A poolside bench, its length along x, its seat 0.43 m up and its back (where it has one) at -z: teak
 * slats, a stone slab, a wire mesh or, in the baths, a changing bench with a rail of hooks over a shoe
 * shelf. Now and then a slat is gone or a leg stands crooked.
 */
export const addBench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const changing = changingZones.has(context.info.record.zone) ? 1.5 : 0;
        const build = random.weighted({ slats: 4, slab: 1.5, mesh: 1.5, changing });
        const half = (length * random.range(0.85, 1)) / 2;
        const make = { slats: slatBench, slab: slabBench, mesh: meshBench, changing: changingBench }[build];
        const { depth, backless } = make(context, half);
        context.addBoxCollider({
            x0: -half,
            z0: -Math.max(0.24, depth + 0.02),
            x1: half,
            z1: Math.max(0.24, depth + 0.02),
        });
        context.addSurface({ x0: -half + 0.04, z0: -depth + 0.02, x1: half - 0.04, z1: depth - 0.02 }, 0.43, 'seat');
        context.addSeat([0, 0.43, 0], { span: Math.max(0, half - 0.3), backless });
    });

/** A round stool of moulded plastic, teak or tile, on three or four splayed legs: somewhere to sit by a bath. */
export const addSpaStool = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = random.pick(['plasticWhite', 'teak', 'porcelain', 'plasticBeige', 'fairTeal'] as const);
        const radius = random.range(0.18, 0.23);
        const legs = random.pick([3, 4] as const);
        mesh.cylinder(top, [0, 0], radius, [0.4, 0.43], { segments: 12 });
        const frame = top === 'teak' ? 'teak' : random.pick(['chrome', 'metalDark', 'plasticWhite'] as const);
        for (let leg = 0; leg < legs; leg++) {
            const angle = (leg / legs) * Math.PI * 2 + 0.4;
            mesh.tube(
                frame,
                [Math.cos(angle) * radius * 0.7, 0.4, Math.sin(angle) * radius * 0.7],
                [Math.cos(angle) * radius * 1.1, 0, Math.sin(angle) * radius * 1.1],
                0.015,
                6,
            );
        }
        context.addCircleCollider([0, 0], radius + 0.04);
        context.addSurface({ x0: -radius * 0.7, z0: -radius * 0.7, x1: radius * 0.7, z1: radius * 0.7 }, 0.43, 'seat');
        context.addSeat([0, 0.43, 0], { backless: true });
    });

/** A small table by a lounger: a round plastic top on a post, a square slatted one, or a stack of crates. */
export const addPoolsideTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.pick(['round', 'round', 'square', 'drum', 'crates'] as const);
        const height = random.range(0.42, 0.62);
        const half = random.range(0.22, 0.32);
        if (style === 'round') {
            const top = random.pick(['plasticWhite', 'plasticBeige', 'fairTeal', 'metalPaint'] as const);
            mesh.cylinder(top, [0, 0], half, [height - 0.03, height], { segments: 12 });
            mesh.cylinder('plasticWhite', [0, 0], 0.025, [0, height - 0.03], { segments: 6 });
            mesh.cylinder('plasticWhite', [0, 0], half * 0.7, [0, 0.03], { segments: 10 });
        } else if (style === 'square') {
            const wood = random.pick(benchWoods);
            mesh.box(wood, [-half, height - 0.04, -half], [half, height, half]);
            for (const x of [-half + 0.03, half - 0.03])
                for (const z of [-half + 0.03, half - 0.03])
                    mesh.box('metalDark', [x - 0.015, 0, z - 0.015], [x + 0.015, height - 0.04, z + 0.015]);
        } else if (style === 'drum') {
            mesh.cylinder(random.pick(['metalPaint', 'metalRust', 'plasticRed'] as const), [0, 0], half, [0, height], {
                segments: 12,
            });
            mesh.cylinder('metalDark', [0, 0], half + 0.005, [height - 0.02, height + 0.003], { segments: 12 });
        } else {
            mesh.box('cardboard', [-half, 0, -half], [half, height, half]);
            mesh.box(
                'cardboard',
                [-half, height * 0.5 - 0.01, -half - 0.003],
                [half, height * 0.5 + 0.01, half + 0.003],
            );
        }
        const inset = half * 0.7;
        context.addCircleCollider([0, 0], half + 0.03);
        context.addSurface({ x0: -inset, z0: -inset, x1: inset, z1: inset }, height, 'table');
    });

/** A free-standing rail with two or three towels and perhaps a robe hung over it, one end slipping. */
export const addTowelStand = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = random.range(0.4, 0.6);
        const frame = random.pick(['chrome', 'metalDark', 'teak', 'plasticWhite'] as const);
        for (const x of [-half, half]) {
            mesh.tube(frame, [x, 0, -0.14], [x, 1.1, 0], 0.016, 6);
            mesh.tube(frame, [x, 0, 0.14], [x, 1.1, 0], 0.016, 6);
        }
        const rails = random.integer(1, 2);
        let hung = 0;
        for (let rail = 0; rail < rails; rail++) {
            const y = 1.1 - rail * 0.22;
            mesh.tube(frame, [-half, y, 0], [half, y, 0], 0.014, 6);
            const towels = random.integer(1, 3);
            for (let towel = 0; towel < towels; towel++) {
                const x = random.range(-half + 0.2, half - 0.2);
                const drop = random.range(0.4, 0.7);
                const colour = random.pick(padColours);
                // Each towel hangs over the ones before it, a little further out and lower on the rail.
                const [out, sag] = [hung * 0.005, hung * 0.004];
                hung++;
                mesh.orientedBox(
                    colour,
                    [x, y - sag - drop / 2, 0.018 + out],
                    [0.3, drop, 0.012],
                    [0, 0, random.range(-0.04, 0.04)],
                );
                mesh.orientedBox(colour, [x, y - sag - drop * 0.4, -0.018 - out], [0.3, drop * 0.8, 0.012], [0, 0, 0]);
            }
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.17, x1: half + 0.05, z1: 0.17 });
    });

/**
 * A sun lounger on a tubular frame, its backrest raised at the head end (-z), so whoever lies on it looks
 * out over its foot, the way it faces (+z). White plastic slats, a canvas sling, a teak frame or a padded
 * one, with wheels or without, some with arms.
 */
export const addLounger = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        context.mesh.withFrame({ position: [0, 0], turns: 2 }, () => drawLounger(context));
        context.addSeat([0, 0.3, -0.2], { posture: 'reclined' });
    });

/** The lounger itself, its head end at +z. */
const drawLounger = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const style = random.weighted({ slatted: 4, sling: 2, padded: 2.5, wooden: 1.5 });
    const frame =
        style === 'wooden'
            ? 'teak'
            : random.pick(['plasticWhite', 'plasticWhite', 'chrome', 'metalPaint', 'metalDark'] as const);
    const slats = style === 'wooden' ? random.pick(['teak', 'saunaWood'] as const) : 'plasticWhite';
    const sling = random.pick(padColours);
    const wheels = random.chance(0.6);
    const arms = random.chance(0.25);
    const wide = random.range(0.27, 0.32);
    for (const side of [-1, 1]) {
        const x = side * 0.3;
        mesh.tube(frame, [x, 0.26, -0.95], [x, 0.26, 0.45], 0.022, 8);
        mesh.tube(frame, [x, 0.02, -0.88], [x, 0.26, -0.8], 0.02, 8);
        mesh.tube(frame, [x, 0.02, 0.38], [x, 0.26, 0.32], 0.02, 8);
        mesh.cylinder('rubber', [x, -0.88], 0.03, [0, 0.03], { segments: 8 });
        if (wheels) mesh.torus('rubber', [x, 0.06, 0.38], 0.05, 0.018, { axis: 'x' });
        else mesh.cylinder('rubber', [x, 0.38], 0.03, [0, 0.03], { segments: 8 });
        if (arms) {
            mesh.tube(frame, [x, 0.26, -0.45], [x, 0.5, -0.45], 0.016, 6);
            mesh.tube(frame, [x, 0.26, -0.05], [x, 0.5, -0.05], 0.016, 6);
            mesh.box(slats, [x - 0.03, 0.5, -0.5], [x + 0.03, 0.525, 0], ['n']);
        }
    }
    mesh.tube(frame, [-0.3, 0.26, -0.95], [0.3, 0.26, -0.95], 0.022, 8);
    const tilt = random.range(0.4, 1.25);
    const reach = 0.72;
    const [dy, dz] = [Math.sin(tilt), Math.cos(tilt)];
    if (style === 'sling') {
        mesh.box(sling, [-wide, 0.272, -0.93], [wide, 0.282, 0.45]);
        const lean = random.range(-0.02, 0.02);
        mesh.orientedBox(
            sling,
            [0, 0.3 + (reach / 2) * dy, 0.45 + (reach / 2) * dz],
            [wide * 2, 0.012, reach],
            [-tilt, 0, lean],
        );
    } else {
        const count = style === 'wooden' ? 9 : 11;
        const pitch = 1.38 / count;
        for (let slat = 0; slat < count; slat++) {
            if (random.chance(0.015)) continue;
            const z = -0.93 + slat * pitch;
            mesh.box(slats, [-0.3, 0.27, z], [0.3, 0.3, z + pitch - 0.025]);
        }
        const rest = style === 'wooden' ? 5 : 6;
        for (let slat = 0; slat < rest; slat++) {
            const along = 0.06 + slat * (0.69 / rest);
            mesh.orientedBox(slats, [0, 0.3 + along * dy, 0.45 + along * dz], [0.6, 0.03, 0.09], [-tilt, 0, 0]);
        }
    }
    for (const x of [-0.3, 0.3]) mesh.tube(frame, [x, 0.28, 0.45], [x, 0.28 + reach * dy, 0.45 + reach * dz], 0.02, 8);
    mesh.tube(
        frame,
        [-0.3, 0.28 + reach * dy, 0.45 + reach * dz],
        [0.3, 0.28 + reach * dy, 0.45 + reach * dz],
        0.02,
        8,
    );
    // A thin pad over the slats; the seat is the flat of it.
    const pad = style === 'padded' ? 0.04 : 0;
    const seatTop = style === 'sling' ? 0.282 : 0.3 + pad;
    if (pad) {
        mesh.roundedBox(sling, [-0.26, 0.3, -0.9], [0.26, 0.3 + pad, 0.4], 0.02, 1);
        if (random.chance(0.6))
            mesh.roundedBox(sling, [-0.24, 0.3 + pad, 0.1], [0.24, 0.3 + pad + 0.07, 0.38], 0.03, 1);
    }
    const left = random.pick(['fallen', 'fallen', 'none', 'none', 'none'] as const);
    if (left === 'fallen')
        mesh.orientedBox(
            random.pick(padColours),
            [0.45, 0.04, -0.3],
            [0.5, 0.03, 0.4],
            [0, random.range(0, 0.6), 0],
            0.02,
        );
    context.addBoxCollider({ x0: -0.35, z0: -1, x1: 0.35, z1: 0.95 });
    context.addSurface({ x0: -0.26, z0: -0.85, x1: 0.26, z1: 0.06 }, seatTop, 'seat');
};

/** One arching palm frond from `base`, reaching `length` towards `angle`, its tip drooping. */
const addFrond = (
    mesh: MeshBatcher,
    base: Vec3,
    angle: number,
    length: number,
    rise: number,
    leaf: 'leaf' | 'cardboard' = 'leaf',
): void => {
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
        mesh.orientedBox(leaf, middle, [Math.hypot(run, next[1] - point[1]) + 0.02, 0.012, width], [0, -angle, pitch]);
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
const addPot = (context: ChunkContext, kind: 'terracotta' | 'plasticBeige' | 'concrete' | 'tub' | 'drum'): number => {
    const { mesh } = context;
    if (kind === 'tub') {
        mesh.cylinder('plasticWhite', [0, 0], 0.3, [0, 0.4], { topRadius: 0.34, segments: 14 });
        mesh.torus('plasticWhite', [0, 0.4, 0], 0.34, 0.015, { axis: 'y' });
        mesh.disc('cardboard', [0, 0], [0, 0.33], 0.401);
        return 0.4;
    }
    if (kind === 'drum') {
        mesh.cylinder('metalRust', [0, 0], 0.26, [0, 0.55], { segments: 12 });
        mesh.disc('cardboard', [0, 0], [0, 0.26], 0.551);
        return 0.55;
    }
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

/** A fern: a low fountain of arching fronds. */
const addFern = (context: ChunkContext, rim: number, height: number, dry: boolean): void => {
    const { mesh, random } = context;
    const fronds = random.integer(7, 11);
    for (let frond = 0; frond < fronds; frond++) {
        const angle = (frond / fronds) * Math.PI * 2 + random.range(-0.3, 0.3);
        addFrond(
            mesh,
            [0, rim, 0],
            angle,
            fittedFrond(context, [0, rim, 0], angle, height * 1.3, height),
            height * (dry ? 0.5 : 1),
            dry ? 'cardboard' : 'leaf',
        );
    }
};

/** A rubber plant: a thick stem with broad dark leaves held out on short stalks. */
const addRubberPlant = (context: ChunkContext, rim: number, height: number, dry: boolean): void => {
    const { mesh, random } = context;
    mesh.tube('teak', [0, rim, 0], [random.range(-0.05, 0.05), rim + height, random.range(-0.05, 0.05)], 0.02, 5);
    const leaves = random.integer(6, 9);
    for (let leaf = 0; leaf < leaves; leaf++) {
        const angle = random.range(0, Math.PI * 2);
        const y = rim + height * (0.25 + (leaf / leaves) * 0.75);
        const reach = random.range(0.1, 0.2);
        const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
        mesh.ellipsoid(
            dry && random.chance(0.6) ? 'cardboard' : 'leaf',
            [x, y, z],
            [0.1, 0.012, 0.055],
            [Math.cos(angle) * 0.4, 1, Math.sin(angle) * 0.4],
            -angle,
            6,
        );
    }
};

/**
 * A potted plant: most often a palm with a ringed trunk and a crown of arching fronds, but also a snake plant
 * or a shrub, in a terracotta, plastic or concrete pot of its own.
 */
export const addPlant = (context: ChunkContext, placement: PropPlacement, height = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const kind = random.pick(['palm', 'palm', 'blades', 'shrub', 'fern', 'rubber'] as const);
        const pot =
            kind === 'palm'
                ? random.pick(['terracotta', 'terracotta', 'tub', 'drum'] as const)
                : random.pick(['terracotta', 'plasticBeige', 'concrete', 'tub', 'drum'] as const);
        // One in six has been forgotten: its leaves have gone the colour of paper.
        const dry = random.chance(0.17);
        const rim = addPot(context, pot);
        context.addCircleCollider([0, 0], 0.3);
        if (kind === 'blades') return addBlades(context, rim, height * random.range(0.5, 0.9));
        if (kind === 'shrub') return addShrub(context, rim, height * random.range(0.5, 0.8));
        if (kind === 'fern') return addFern(context, rim, height * random.range(0.35, 0.6), dry);
        if (kind === 'rubber') return addRubberPlant(context, rim, height * random.range(0.6, 1), dry);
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
            addFrond(
                mesh,
                lean,
                angle,
                fittedFrond(context, lean, angle, random.range(0.4, 0.8), rise),
                dry ? rise * 0.4 : rise,
                dry ? 'cardboard' : 'leaf',
            );
        }
        for (let shoot = 0; shoot < 3; shoot++)
            addFrond(mesh, lean, random.range(0, Math.PI * 2), random.range(0.2, 0.3), random.range(0.35, 0.5));
    });

/** What can be left floating in a pool. */
export type PoolToy = 'ring' | 'noodle' | 'kickboard' | 'ball' | 'lilo' | 'duck';

/** The bright plastics a pool toy comes in, faded by the water. */
const toyColours = ['toyRed', 'toyYellow', 'toyTeal', 'toyBlue', 'toyWhite', 'toyBrick'] as const;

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
 * an airbed going soft at one end, or a rubber duck. Each sits a little low in the water, tipped by the
 * last ripple, nobody near it; its plastics ride the swell and drift (see `afloat.vert.glsl`).
 */
export const addPoolToy = (context: ChunkContext, placement: PropPlacement, toy: PoolToy): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour = random.pick(toyColours);
        switch (toy) {
            case 'ring': {
                const girth = random.range(0.08, 0.12);
                mesh.torus(colour, [0, 0.02, 0], 0.34, girth, { axis: 'y' });
                if (random.chance(0.2)) mesh.torus(colour, [0, 0.02, 0], 0.34, girth * 0.4, { axis: 'x' });
                // A ring in two colours has its stripes painted on in quarters.
                if (random.chance(0.6))
                    for (const turn of [0, Math.PI])
                        mesh.torus(random.pick(toyColours), [0, 0.021, 0], 0.34, girth + 0.002, {
                            axis: 'y',
                            arc: Math.PI / 2,
                            turn,
                        });
                return;
            }
            case 'noodle': {
                // Bent by the water into a slow curve.
                const bend = random.range(0.05, 0.25) * random.pick([-1, 1]);
                const points: Vec3[] = [-0.75, -0.25, 0.25, 0.75].map((x) => [x, 0.02, bend * (1 - (x / 0.75) ** 2)]);
                const girth = random.range(0.032, 0.05);
                for (let index = 0; index < points.length - 1; index++)
                    mesh.tube(colour, points[index], points[index + 1], girth, 8, true);
                // Some have a second, in another colour, drifted alongside.
                if (random.chance(0.25))
                    for (let index = 0; index < points.length - 1; index++)
                        mesh.tube(
                            random.pick(toyColours),
                            [points[index][0], 0.02, points[index][2] + 0.14],
                            [points[index + 1][0], 0.02, points[index + 1][2] + 0.14],
                            girth,
                            8,
                            true,
                        );
                return;
            }
            case 'kickboard':
                mesh.roundedBox(colour, [-0.2, -0.02, -0.28], [0.2, 0.035, 0.24], random.pick([0.02, 0.06]), 1);
                mesh.roundedBox(colour, [-0.14, -0.02, 0.2], [0.14, 0.035, 0.3], 0.03, 1);
                return;
            case 'ball': {
                const second = random.pick(toyColours);
                const size = random.range(0.13, 0.19);
                mesh.sphere(colour, [0, 0.1, 0], size, 12);
                mesh.ellipsoid(second, [0, 0.1, 0], [size + 0.003, size + 0.003, 0.06], [1, 0, 0], 0, 12);
                if (random.chance(0.4))
                    mesh.ellipsoid(
                        random.pick(toyColours),
                        [0, 0.1, 0],
                        [size + 0.002, 0.05, size + 0.002],
                        [0, 1, 0],
                        0,
                        12,
                    );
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
            case 'duck': {
                const body = random.pick(['toyYellow', 'toyYellow', 'toyWhite', 'toyRed'] as const);
                const flip = random.chance(0.15);
                mesh.ellipsoid(body, [0, 0.03, 0], [0.06, 0.045, 0.08], [0, flip ? -1 : 1, 0], 0, 10);
                mesh.sphere(body, [0, flip ? -0.02 : 0.1, 0.05], 0.035, 8);
                mesh.box('toyRed', [-0.012, flip ? -0.03 : 0.09, 0.08], [0.012, flip ? -0.02 : 0.1, 0.11]);
                return;
            }
        }
    });
