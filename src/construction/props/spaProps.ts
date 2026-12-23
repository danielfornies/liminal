import { furnitureOf } from '../../design/furnitureLooks';
import { addNatural } from '../../design/overgrowth';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { band, rivet } from '../elements/fixings';
import { addLeafClump } from '../elements/nature';
import { drawDrape } from '../elements/soft';
import type { MeshBatcher } from '../MeshBatcher';
import { addParkBench } from './outdoorProps';

/** The woods the room's zone cuts a bench top or slat from. */
const benchWoodOf = (context: ChunkContext) => context.random.pick(furnitureOf(context.info.record.zone).woods);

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
    context.withDetail(
        'benchFeet',
        () => {
            // Rubber feet or end caps on every leg, bolts through the blocks' plates, a brace between the legs.
            for (const x of [-half + 0.25, half - 0.25])
                for (const z of [-depth + 0.02, depth - 0.02])
                    if (legs === 'trestle') mesh.cylinder('rubber', [x, z * 1.1], 0.022, [0, 0.02], { segments: 6 });
                    else if (legs === 'blocks') rivet(mesh, 'metalDark', [x + (z > 0 ? 0.08 : -0.08), 0.386, z], 0.01);
                    else mesh.box('rubber', [x - 0.03, 0, z - 0.02], [x + 0.03, 0.012, z + 0.02]);
            if (legs !== 'trestle') mesh.tube('metalDark', [-half + 0.25, 0.3, 0], [half - 0.25, 0.3, 0], 0.01, 5);
        },
        true,
    );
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
    const wood = benchWoodOf(context);
    const count = random.integer(3, 5);
    const pitch = (depth * 2 + 0.02) / count;
    const missing = random.chance(0.12) ? random.integer(0, count - 1) : -1;
    for (let slat = 0; slat < count; slat++) {
        if (slat === missing) continue;
        const z = -depth - 0.01 + slat * pitch;
        const trim = random.chance(0.15) ? random.range(0.05, 0.2) : 0;
        mesh.roundedBox(wood, [-half + trim, 0.385, z], [half, 0.43, z + pitch - 0.015], 0.012, 1);
    }
    context.withDetail(
        'slatScrews',
        () => {
            for (let slat = 0; slat < count; slat++) {
                if (slat === missing) continue;
                for (const x of [-half + 0.25, half - 0.25])
                    for (const dx of [-0.07, 0.07])
                        context.mesh.cylinder(
                            'chrome',
                            [x + dx, -depth - 0.01 + (slat + 0.5) * pitch],
                            0.006,
                            [0.43, 0.432],
                            { segments: 5 },
                        );
            }
        },
        true,
    );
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
    context.withDetail('slabFixings', () => {
        // A steel plate and a shadow gap between each pier and the slab, a drip groove under its front edge.
        for (const x of [-half + 0.3, half - 0.3]) {
            mesh.box('metalDark', [x - 0.12, 0.36, -depth + 0.06], [x + 0.12, 0.37, depth - 0.06]);
            mesh.box('metalDark', [x - 0.14, 0, -depth + 0.02], [x + 0.14, 0.012, depth - 0.02]);
        }
        mesh.box('metalDark', [-half + 0.03, 0.375, depth - 0.012], [half - 0.03, 0.385, depth - 0.004]);
    });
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
    context.withDetail('meshBenchFrame', () => {
        for (const z of [-depth, depth]) mesh.tube(frame, [-half + 0.1, 0.4, z], [half - 0.1, 0.4, z], 0.012, 6);
        mesh.tube(frame, [-half + 0.1, 0.2, 0], [half - 0.1, 0.2, 0], 0.01, 5);
        for (const x of [-half + 0.1, half - 0.1])
            for (const z of [-depth, depth]) mesh.cylinder('rubber', [x, z], 0.02, [0, 0.025], { segments: 6 });
        for (const x of [-half + 0.1, half - 0.1]) rivet(mesh, frame, [x, 0.4, 0], 0.016);
    });
    return { depth, backless: true };
};

/** A changing bench: slats over a shoe shelf, a rail of hooks above it, a towel on one. */
const changingBench = (context: ChunkContext, half: number): BenchBuilt => {
    const { mesh, random } = context;
    const depth = 0.2;
    benchLegs(context, half, depth);
    const wood = benchWoodOf(context);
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
    context.withDetail('changingBenchFittings', () => {
        // Slotted shoe shelf with a pair of sandals, bronze tag on the rail, hooks' backing plates and a lip.
        for (let slot = 0; slot < 8; slot++)
            mesh.box(
                'metalDark',
                [-half + 0.15 + slot * ((half * 2 - 0.3) / 7) - 0.01, 0.115, -depth + 0.03],
                [-half + 0.15 + slot * ((half * 2 - 0.3) / 7) + 0.01, 0.118, depth - 0.03],
            );
        mesh.box('metalDark', [-half + 0.1, 0.115, depth - 0.03], [half - 0.1, 0.14, depth - 0.02]);
        mesh.box('rubber', [-half + 0.2, 0.118, -0.1], [-half + 0.42, 0.14, 0.1]);
        mesh.box('rubber', [-half + 0.45, 0.118, -0.1], [-half + 0.67, 0.14, 0.1]);
        mesh.box('brass', [-0.06, 1.23, -depth + 0.03], [0.06, 1.27, -depth + 0.035]);
        mesh.box('metalDark', [-half + 0.1, 1.2, -depth + 0.03], [half - 0.1, 1.3, -depth + 0.034]);
        for (const x of [-half + 0.05, half - 0.05]) rivet(mesh, 'chrome', [x, 1.35, -depth + 0.02], 0.02);
    });
    return { depth, backless: false };
};

/** A block of cast concrete on a plinth set back under it, a seam of cold light along the shadow. */
const monolithBench = (context: ChunkContext, half: number): BenchBuilt => {
    const { mesh } = context;
    const depth = 0.26;
    mesh.box('megaConcrete', [-half, 0.07, -depth], [half, 0.43, depth]);
    mesh.box('megaConcrete', [-half + 0.1, 0, -depth + 0.07], [half - 0.1, 0.07, depth - 0.07]);
    for (const z of [-depth + 0.065, depth - 0.075])
        mesh.box('lightSeam', [-half + 0.1, 0.025, z], [half - 0.1, 0.04, z + 0.01]);
    context.withDetail('monolithFormwork', () => {
        // The tie holes the formwork left, a groove along the face and a drain slot under the seat's edge.
        const ties = Math.max(2, Math.round((half * 2) / 0.7));
        for (let tie = 0; tie < ties; tie++) {
            const x = -half + 0.2 + tie * ((half * 2 - 0.4) / (ties - 1));
            for (const y of [0.17, 0.33])
                mesh.cylinder('metalDark', [x, depth + 0.001], 0.012, [y, y + 0.002], {
                    segments: 6,
                    topRadius: 0.012,
                });
        }
        mesh.box('metalDark', [-half + 0.05, 0.245, depth - 0.006], [half - 0.05, 0.252, depth + 0.001]);
        mesh.box('metalDark', [-half, 0.425, -depth], [half, 0.43, -depth + 0.012]);
    });
    return { depth, backless: true };
};

/** A thick split plank on two sawn stumps. */
const logBench = (context: ChunkContext, half: number): BenchBuilt => {
    const { mesh, random } = context;
    const depth = 0.17;
    const stumps = [-half + 0.25, half - 0.25].map((x): Vec3 => {
        const at = x + random.range(-0.03, 0.03);
        const radius = random.range(0.12, 0.15);
        mesh.cylinder('bark', [at, 0], radius, [0, 0.31], { segments: 8 });
        return [at, radius, 0];
    });
    mesh.roundedBox(benchWoodOf(context), [-half, 0.31, -depth], [half, 0.43, depth], 0.035, 1);
    context.withDetail('logBenchCuts', () => {
        // Flared roots at each stump's foot, pegs driven through the plank, cracks and knots in the bark.
        for (const [x, radius] of stumps) {
            mesh.cylinder('bark', [x, 0], radius * 1.18, [0, 0.05], { segments: 8, topRadius: radius });
            mesh.cylinder('birchWood', [x, 0], 0.016, [0.43, 0.445], { segments: 6 });
            mesh.cylinder('birchWood', [x, 0.1], 0.012, [0.43, 0.442], { segments: 5 });
            mesh.cylinder('birchWood', [x + radius, 0], 0.03, [0.1, 0.12], { segments: 5 });
            mesh.ellipsoid('bark', [x + radius * 0.8, 0.18, radius * 0.5], [0.03, 0.04, 0.02], [0, 1, 0], 0, 5);
        }
        mesh.box('saunaWood', [-half + 0.02, 0.37, depth - 0.003], [half - 0.02, 0.376, depth + 0.001]);
    });
    return { depth, backless: true };
};

/** The kinds of bench, each a builder of its own. */
const benches = {
    slats: slatBench,
    slab: slabBench,
    mesh: meshBench,
    changing: changingBench,
    monolith: monolithBench,
    log: logBench,
} satisfies Record<string, (context: ChunkContext, half: number) => BenchBuilt>;

/**
 * A kind of bench, or a `park` bench of the open air (`addParkBench`): which a zone sets out is in
 * `design/furnitureLooks.ts`.
 */
export type BenchKind = keyof typeof benches | 'park';

/**
 * A bench of the zone's own kind, its length along x, its seat 0.43 m up and its back (where it has one) at
 * -z: teak slats or a changing bench in the baths, a slab in the concrete halls, a split plank on stumps in
 * the woods, a park bench at the fair, a cast block lit along its foot in the megastructure. Now and then a
 * slat is gone or a leg stands crooked.
 */
export const addBench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void => {
    const build = context.random.weighted(furnitureOf(context.info.record.zone).bench);
    if (build === 'park') return addParkBench(context, placement, length);

    context.withFrame(placement, () => {
        const { random } = context;
        const half = (length * random.range(0.85, 1)) / 2;
        const { depth, backless } = benches[build](context, half);
        context.addBoxCollider({
            x0: -half,
            z0: -Math.max(0.24, depth + 0.02),
            x1: half,
            z1: Math.max(0.24, depth + 0.02),
        });
        context.addSurface({ x0: -half + 0.04, z0: -depth + 0.02, x1: half - 0.04, z1: depth - 0.02 }, 0.43, 'seat');
        context.addSeat([0, 0.43, 0], { span: Math.max(0, half - 0.3), backless });
    });
};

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
        context.withDetail('stoolFittings', () => {
            // A rolled rim, drain slots in the seat, a ring joining the legs and rubber feet.
            band(mesh, top, [0, 0.415, 0], radius, 0.014 * 2);
            band(mesh, frame, [0, 0.16, 0], radius * 0.95, 0.008 * 2);
            for (let slot = 0; slot < 4; slot++) {
                const turn = (slot / 4) * Math.PI * 2 + 0.4;
                mesh.orientedBox(
                    'metalDark',
                    [Math.cos(turn) * radius * 0.45, 0.4305, Math.sin(turn) * radius * 0.45],
                    [radius * 0.4, 0.002, 0.012],
                    [0, -turn + Math.PI / 2, 0],
                );
            }
            for (let leg = 0; leg < legs; leg++) {
                const angle = (leg / legs) * Math.PI * 2 + 0.4;
                mesh.cylinder(
                    'rubber',
                    [Math.cos(angle) * radius * 1.1, Math.sin(angle) * radius * 1.1],
                    0.02,
                    [0, 0.02],
                    { segments: 6 },
                );
            }
        });
        context.addCircleCollider([0, 0], radius + 0.04);
        context.addSurface({ x0: -radius * 0.7, z0: -radius * 0.7, x1: radius * 0.7, z1: radius * 0.7 }, 0.43, 'seat');
        context.addSeat([0, 0.43, 0], { backless: true });
    });

type PoolsideTableStyle = 'round' | 'square' | 'drum' | 'crates';

/** A poolside table's finer parts: banding on the plastic, battens on the slats, hoops on the drum and cleats on the crates. */
const drawPoolsideTableFittings = (
    context: ChunkContext,
    style: PoolsideTableStyle,
    height: number,
    half: number,
): void => {
    const { mesh } = context;
    if (style === 'round') {
        band(mesh, 'plasticWhite', [0, height - 0.015, 0], half, 0.012 * 2);
        band(mesh, 'plasticWhite', [0, 0.03, 0], half * 0.7, 0.012 * 2);
        mesh.cylinder('plasticWhite', [0, 0], 0.045, [height - 0.06, height - 0.03], {
            segments: 8,
            topRadius: 0.025,
        });
    } else if (style === 'square') {
        for (let board = 1; board < 4; board++)
            mesh.box(
                'metalDark',
                [-half, height - 0.002, -half + (board * half * 2) / 4 - 0.004],
                [half, height + 0.001, -half + (board * half * 2) / 4 + 0.004],
            );
        for (const x of [-half + 0.03, half - 0.03])
            mesh.box('metalDark', [x - 0.012, 0.12, -half + 0.03], [x + 0.012, 0.135, half - 0.03]);
        for (const z of [-half + 0.03, half - 0.03])
            mesh.box('metalDark', [-half + 0.03, 0.12, z - 0.012], [half - 0.03, 0.135, z + 0.012]);
    } else if (style === 'drum') {
        for (const y of [0.12 * height, 0.5 * height, 0.88 * height])
            band(mesh, 'metalDark', [0, y, 0], half + 0.005, 0.01 * 2);
        mesh.cylinder('metalDark', [0, 0], 0.025, [height + 0.003, height + 0.014], { segments: 6 });
    } else {
        for (const y of [height * 0.25, height * 0.75])
            mesh.box('woodPanel', [-half - 0.005, y - 0.01, -half - 0.005], [half + 0.005, y + 0.01, half + 0.005]);
        mesh.box('metalDark', [-0.08, height * 0.62, half + 0.001], [0.08, height * 0.62 + 0.03, half + 0.004]);
    }
};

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
            const wood = benchWoodOf(context);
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
        context.withDetail('poolsideTableFittings', () => {
            drawPoolsideTableFittings(context, style, height, half);
        });
        const inset = half * 0.7;
        context.addCircleCollider([0, 0], half + 0.03);
        context.addSurface({ x0: -inset, z0: -inset, x1: inset, z1: inset }, height, 'table');
    });

/** The floor the widest towel stand takes, along its rail and across it. */
export const towelStandSize: Vec2 = [1.35, 0.5];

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
                const roll = random.range(-0.04, 0.04);
                mesh.withFrame({ position: [x, 0], turns: 0, pose: { roll } }, () =>
                    drawDrape(mesh, colour, {
                        top: { x0: -0.15, z0: -0.014 - out, x1: 0.15, z1: 0.014 + out },
                        height: y + 0.014 - sag,
                        hang: { n: drop * 0.8, s: drop },
                        shoulder: 0.016,
                        folds: 0.02,
                    }),
                );
            }
        }
        context.withDetail('towelStandFittings', () => {
            // End caps and rubber feet, a stretcher low between the legs and a robe hook on each side.
            for (const x of [-half, half]) {
                rivet(mesh, frame, [x, 1.1, 0], 0.022);
                for (const z of [-0.14, 0.14])
                    mesh.cylinder('rubber', [x, z * 1.02], 0.022, [0, 0.015], { segments: 6 });
                mesh.tube(frame, [x, 0.3, -0.07], [x, 0.3, 0.07], 0.01, 5);
                mesh.tube(frame, [x, 0.9, 0.02], [x + (x > 0 ? 0.05 : -0.05), 0.9, 0.08], 0.008, 4);
            }
            mesh.tube(frame, [-half, 0.12, 0.1], [half, 0.12, 0.1], 0.01, 5);
        });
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
    context.withDetail('loungerHinges', () => {
        // The backrest's hinge knuckles, a notched stay, axle and hub caps for the wheels, end caps on every tube.
        for (const x of [-0.3, 0.3]) {
            mesh.cylinder('metalDark', [x, 0.45], 0.026, [0.25, 0.31], { segments: 6 });
            mesh.tube('metalDark', [x, 0.28, -0.1], [x, 0.28 + 0.4 * dy, 0.45 + 0.4 * dz], 0.008, 5);
            rivet(mesh, frame, [x, 0.26, -0.95], 0.024);
            rivet(mesh, frame, [x, 0.28 + reach * dy, 0.45 + reach * dz], 0.024);
            if (wheels) mesh.cylinder('chrome', [x, 0.38], 0.02, [0.04, 0.08], { segments: 6 });
        }
        if (wheels) mesh.tube('metalDark', [-0.3, 0.06, 0.38], [0.3, 0.06, 0.38], 0.008, 5);
        mesh.tube(frame, [-0.3, 0.12, 0.35], [0.3, 0.12, 0.35], 0.012, 6);
        if (style !== 'sling')
            for (const x of [-0.3, 0.3]) mesh.box('metalDark', [x - 0.022, 0.25, -0.5], [x + 0.022, 0.275, -0.46]);
    });
    context.withDetail(
        'loungerScrews',
        () => {
            if (style === 'sling' || style === 'padded') return;
            const [count, pitch] = [style === 'wooden' ? 9 : 11, 1.38 / (style === 'wooden' ? 9 : 11)];
            for (let slat = 0; slat < count; slat += 2)
                for (const x of [-0.27, 0.27])
                    mesh.cylinder('chrome', [x, -0.93 + slat * pitch + (pitch - 0.025) / 2], 0.007, [0.3, 0.302], {
                        segments: 5,
                    });
        },
        true,
    );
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

type PotKind = 'terracotta' | 'plasticBeige' | 'concrete' | 'tub' | 'drum';

/** A saucer under a pot, a pebble mulch and a bead round the rim. */
const drawPotSaucer = (context: ChunkContext, kind: PotKind): void => {
    const { mesh } = context;
    mesh.lathe(
        'terracotta',
        [0, 0, 0],
        [
            [0, 0],
            [0.24, 0],
            [0.27, 0.025],
            [0.25, 0.028],
            [0, 0.015],
        ],
        14,
    );
    const rimHeight = { tub: 0.4, drum: 0.55, terracotta: 0.42, plasticBeige: 0.3, concrete: 0.26 }[kind];
    for (let pebble = 0; pebble < 7; pebble++) {
        const turn = pebble * 2.3;
        const reach = 0.08 + (pebble % 3) * 0.05;
        rivet(mesh, 'stonePath', [Math.cos(turn) * reach, rimHeight + 0.006, Math.sin(turn) * reach], 0.022);
    }
};

/** A pot of one of three sorts: flared terracotta, plain beige plastic or a squat concrete tub. */
const addPot = (context: ChunkContext, kind: PotKind): number => {
    const { mesh } = context;
    context.withDetail(
        'potSaucer',
        () => {
            drawPotSaucer(context, kind);
        },
        true,
    );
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
    const clumps: [Vec3, number][] = [];
    for (let lobe = 0; lobe < lobes; lobe++) {
        const angle = random.range(0, Math.PI * 2);
        const r = random.range(0, 0.15);
        const y = rim + height * random.range(0.35, 0.85);
        const center: Vec3 = [Math.cos(angle) * r, y, Math.sin(angle) * r];
        mesh.tube('teak', [0, rim, 0], center, 0.012, 4);
        clumps.push([center, random.range(0.12, 0.2)]);
    }
    const heart: Vec3 = [0, rim + height * 0.6, 0];
    context.withDetail('shrub leaves', () => {
        for (const [center, radius] of clumps)
            addLeafClump(
                context,
                'foliageDark',
                center,
                { radii: [radius, radius * 0.85, radius], roughness: 0.3, detail: 1 },
                heart,
            );
    });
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
    addNatural(context, placement, 'plant', () => {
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

/** What a pool toy carries besides its body: valves, seams, finger holes, the duck's eyes and wing. */
const drawToyFittings = ({ mesh }: ChunkContext, toy: PoolToy, colour: (typeof toyColours)[number]): void => {
    if (toy === 'ring') {
        mesh.cylinder('toyWhite', [0.34, 0.1], 0.016, [0.02, 0.08], { segments: 6 });
        mesh.cylinder(colour, [0.34, 0.1], 0.022, [0.02, 0.04], { segments: 6 });
        mesh.torus('toyWhite', [0, 0.02, 0], 0.34, 0.004, { axis: 'y', arc: 1.2, turn: 2 });
    } else if (toy === 'noodle') {
        for (const x of [-0.75, 0.75]) rivet(mesh, 'toyWhite', [x, 0.02, 0], 0.012);
        mesh.torus('toyWhite', [0, 0.02, 0], 0.4, 0.003, { axis: 'y', arc: 0.5, turn: 1 });
    } else if (toy === 'kickboard') {
        for (const x of [-0.08, 0.08]) mesh.box('darkWater', [x - 0.025, 0.034, -0.12], [x + 0.025, 0.037, 0.0]);
        mesh.box('toyWhite', [-0.15, 0.034, 0.1], [0.15, 0.037, 0.12]);
    } else if (toy === 'ball') {
        for (const turn of [0, 1, 2])
            mesh.ellipsoid(
                'toyWhite',
                [Math.cos(turn * 2.1) * 0.1, 0.1, Math.sin(turn * 2.1) * 0.1],
                [0.04, 0.003, 0.04],
                [Math.cos(turn * 2.1), 0.5, Math.sin(turn * 2.1)],
                0,
                6,
            );
        mesh.cylinder('toyWhite', [0, 0], 0.012, [0.265, 0.275], { segments: 6 });
    } else if (toy === 'lilo') {
        for (const x of [-0.34, 0.34]) mesh.tube('toyWhite', [x, 0.06, -0.85], [x, 0.06, 0.7], 0.012, 5);
        mesh.cylinder('toyWhite', [0.25, 0.8], 0.018, [0.14, 0.16], { segments: 6 });
        mesh.torus('toyWhite', [0, 0.1, -0.84], 0.2, 0.01, { axis: 'z', arc: Math.PI });
    } else {
        for (const x of [-0.025, 0.025]) rivet(mesh, 'metalDark', [x, 0.11, 0.075], 0.006);
        mesh.ellipsoid('toyYellow', [0.055, 0.04, -0.005], [0.015, 0.03, 0.05], [0, 1, 0], 0, 5);
        mesh.ellipsoid('toyYellow', [-0.055, 0.04, -0.005], [0.015, 0.03, 0.05], [0, 1, 0], 0, 5);
        mesh.ellipsoid('toyRed', [0, 0.07, -0.085], [0.02, 0.03, 0.03], [0, 1, 0.6], 0, 5);
        mesh.box('toyWhite', [-0.02, 0.095, 0.075], [0.02, 0.1, 0.11]);
    }
};

/**
 * A pool toy afloat, its origin on the water's surface: a swim ring, a noodle, a kickboard, a beach ball,
 * an airbed going soft at one end, or a rubber duck. Each sits a little low in the water, tipped by the
 * last ripple, nobody near it; its plastics ride the swell and drift (see `Surface.position` in `surfaceMaterial.ts`).
 */
export const addPoolToy = (context: ChunkContext, placement: PropPlacement, toy: PoolToy): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour = random.pick(toyColours);
        context.withDetail('toyFittings', () => drawToyFittings(context, toy, colour));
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

/**
 * A tiled foot-bath trough `length` long along x, knee-high, a pillar tap at one end, water in it to a
 * finger below the rim. Some are lined, some are bare stone, some have run dry and been left with a towel.
 */
export const addFootBath = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const shell = random.pick(['poolTile', 'columnTile', 'zelligeWall', 'stonePath', 'marbleWhite'] as const);
        const height = random.range(0.3, 0.42);
        const [near, far] = [-0.24, 0.24];
        mesh.box(shell, [-half, 0, near - 0.06], [half, height, near], ['bottom']);
        mesh.box(shell, [-half, 0, far], [half, height, far + 0.06], ['bottom']);
        mesh.box(shell, [-half - 0.06, 0, near - 0.06], [-half, height, far + 0.06], ['bottom']);
        mesh.box(shell, [half, 0, near - 0.06], [half + 0.06, height, far + 0.06], ['bottom']);
        mesh.box(shell, [-half, 0, near], [half, 0.08, far], ['bottom']);
        if (random.chance(0.8)) mesh.level('water', { x0: -half, z0: near, x1: half, z1: far }, height - 0.06);
        const tap = random.pick(['brass', 'chrome'] as const);
        mesh.cylinder(tap, [half + 0.02, 0], 0.03, [0, 0.62], { segments: 8 });
        mesh.tube(tap, [half + 0.02, 0.62, 0], [half - 0.12, 0.58, 0], 0.014, 6);
        if (random.chance(0.4))
            mesh.orientedBox(
                random.pick(padColours),
                [random.range(-half, half) * 0.6, height + 0.01, far + 0.14],
                [0.4, 0.02, 0.3],
                [0, random.range(-0.5, 0.5), 0],
            );
        context.withDetail('footBathFittings', () => {
            // A bullnosed coping round the rim, a drain grate in the floor, the tap's handles and a spout rose.
            mesh.box('coping', [-half - 0.07, height, near - 0.07], [half + 0.07, height + 0.03, near]);
            mesh.box('coping', [-half - 0.07, height, far], [half + 0.07, height + 0.03, far + 0.07]);
            mesh.box('coping', [-half - 0.07, height, near], [-half, height + 0.03, far]);
            mesh.box('coping', [half, height, near], [half + 0.07, height + 0.03, far]);
            for (let slot = 0; slot < 5; slot++)
                mesh.box(
                    'metalDark',
                    [-0.1 + slot * 0.05 - 0.01, 0.081, -0.05],
                    [-0.1 + slot * 0.05 + 0.01, 0.083, 0.05],
                );
            band(mesh, tap, [half + 0.02, 0.4, 0], 0.045, 0.008 * 2);
            mesh.tube(tap, [half + 0.02, 0.5, 0], [half + 0.1, 0.5, 0], 0.01, 5);
            rivet(mesh, tap, [half + 0.11, 0.5, 0], 0.018);
            mesh.cylinder(tap, [half - 0.12, 0], 0.02, [0.55, 0.585], { segments: 8, topRadius: 0.013 });
            mesh.cylinder('metalDark', [half + 0.02, 0], 0.045, [0, 0.03], { segments: 8 });
        });
        context.addBoxCollider({ x0: -half - 0.06, z0: near - 0.06, x1: half + 0.06, z1: far + 0.06 });
    });

/** A free-standing shower post: a tiled plinth, a chrome stem, a rose high up and a push button, no walls. */
export const addShowerColumn = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const pipe = random.pick(['chrome', 'brass', 'metalDark'] as const);
        mesh.cylinder(random.pick(['columnTile', 'coping', 'zelligeWall'] as const), [0, 0], 0.32, [0, 0.04], {
            segments: 14,
        });
        mesh.cylinder(pipe, [0, 0], 0.03, [0.04, 2.3], { segments: 8 });
        mesh.tube(pipe, [0, 2.3, 0], [0, 2.3, 0.28], 0.025, 8);
        mesh.cylinder(pipe, [0, 0.28], 0.12, [2.26, 2.3], { segments: 12 });
        mesh.disc('metalDark', [0, 0.28], [0, 0.11], 2.259, 'down');
        mesh.cylinder('chrome', [0.04, 0.0], 0.03, [1.1, 1.14], { segments: 8 });
        context.withDetail('showerFittings', () => {
            // Spray nozzles studding the rose, a collar on its arm, two cross handles on the valve, a drain grate,
            // a hand shower on a bracket with its hose looping down and a footing round the stem.
            for (let ring = 0; ring < 2; ring++)
                for (let nozzle = 0; nozzle < 6 + ring * 6; nozzle++) {
                    const turn = (nozzle / (6 + ring * 6)) * Math.PI * 2;
                    mesh.cylinder(
                        'metalDark',
                        [Math.cos(turn) * (0.04 + ring * 0.05), 0.28 + Math.sin(turn) * (0.04 + ring * 0.05)],
                        0.006,
                        [2.253, 2.259],
                        { segments: 4 },
                    );
                }
            mesh.torus(pipe, [0, 2.3, 0.1], 0.03, 0.008, { axis: 'z' });
            mesh.cylinder(pipe, [0, 0], 0.05, [0.04, 0.1], { segments: 8, topRadius: 0.035 });
            mesh.cylinder(pipe, [0.04, 0], 0.04, [1.14, 1.2], { segments: 8 });
            for (const x of [-1, 1]) {
                mesh.tube('chrome', [0.04 + x * 0.04, 1.12, 0], [0.04 + x * 0.1, 1.12, 0], 0.008, 5);
                rivet(mesh, 'chrome', [0.04 + x * 0.105, 1.12, 0], 0.016);
            }
            mesh.box('metalDark', [-0.08, 0.04, -0.08], [0.08, 0.042, 0.08]);
            mesh.tube('chrome', [-0.03, 1.5, 0], [-0.1, 1.5, 0], 0.01, 5);
            mesh.taperedTube('chrome', [-0.1, 1.5, 0], [-0.18, 1.4, 0], [0.006, 0.02], 6);
            mesh.torus('rubber', [-0.05, 1.05, 0.03], 0.1, 0.007, { axis: 'z', arc: Math.PI * 1.2, turn: 3 });
            mesh.cylinder('metalDark', [0, 0], 0.37, [0, 0.02], { segments: 14, topRadius: 0.34 });
        });
        if (random.chance(0.5)) mesh.level('water', { x0: -0.2, z0: -0.2, x1: 0.2, z1: 0.2 }, 0.045);
        context.addCircleCollider([0, 0], 0.1);
    });

/**
 * A lane rope across the water, along x, its origin on the surface: a string of plastic floats in two or
 * three colours, a little slack, riding the swell.
 */
export const addLaneRope = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colours = random.pick([
            ['toyRed', 'toyWhite'],
            ['toyBlue', 'toyWhite'],
            ['toyTeal', 'toyYellow', 'toyTeal'],
            ['toyBrick', 'toyWhite', 'toyBlue'],
        ] as const);
        const floats = Math.round(length / 0.22);
        for (let float = 0; float < floats; float++) {
            const x = -length / 2 + (float + 0.5) * (length / floats);
            const sag = Math.sin((float / floats) * Math.PI) * 0.03 * random.range(0.5, 1.2);
            mesh.cylinder(colours[Math.floor(float / 4) % colours.length], [x, sag * 3], 0.045, [0, 0.07], {
                segments: 8,
            });
        }
        mesh.tube('toyWhite', [-length / 2, 0.03, 0], [length / 2, 0.03, 0], 0.01, 4);
        context.withDetail('laneRopeEnds', () => {
            // A spool and an anchor eye at each end, and a spacer disc after every fourth float.
            for (const x of [-length / 2, length / 2]) {
                mesh.cylinder('metalDark', [x, 0], 0.05, [0, 0.08], { segments: 8 });
                mesh.torus('chrome', [x, 0.09, 0], 0.03, 0.007, { axis: 'z' });
                mesh.cylinder('toyWhite', [x + (x > 0 ? -0.06 : 0.06), 0], 0.055, [0, 0.075], { segments: 8 });
            }
            for (let float = 3; float < floats - 1; float += 4)
                mesh.cylinder('toyWhite', [-length / 2 + (float + 1) * (length / floats), 0], 0.05, [0, 0.015], {
                    segments: 8,
                });
        });
    });

/** A starting block at the pool's edge: a tilted top on a plinth, a grip bar, and the lane's number on the front. */
export const addStartingBlock = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = random.pick(['plasticWhite', 'metalPaint', 'concrete'] as const);
        mesh.box(body, [-0.3, 0, -0.35], [0.3, 0.38, 0.3]);
        mesh.orientedBox(
            random.pick(['plasticYellow', 'plasticWhite', 'plasticRed'] as const),
            [0, 0.55, -0.05],
            [0.58, 0.04, 0.7],
            [0.12, 0, 0],
        );
        mesh.tube('chrome', [-0.24, 0.38, -0.25], [-0.24, 0.6, -0.3], 0.012, 6);
        mesh.tube('chrome', [0.24, 0.38, -0.25], [0.24, 0.6, -0.3], 0.012, 6);
        mesh.tube('chrome', [-0.24, 0.6, -0.3], [0.24, 0.6, -0.3], 0.012, 6);
        mesh.box('metalDark', [-0.08, 0.1, 0.301], [0.08, 0.3, 0.305]);
        context.withDetail('startingBlockFittings', () => {
            // Grip ribs across the tilted top, a heel wedge on its back, a lip at the front, bolts and a bar for backstroke starts.
            for (let rib = 0; rib < 6; rib++)
                mesh.orientedBox(
                    'rubber',
                    [0, 0.572 - rib * 0.007, -0.28 + rib * 0.11],
                    [0.5, 0.008, 0.02],
                    [0.12, 0, 0],
                );
            mesh.orientedBox('metalDark', [0, 0.5, 0.31], [0.58, 0.03, 0.03], [0.12, 0, 0]);
            mesh.box('rubber', [-0.2, 0.38, -0.45], [0.2, 0.46, -0.35]);
            mesh.box('metalDark', [-0.32, 0.36, -0.37], [0.32, 0.38, 0.32]);
            for (const x of [-0.26, 0.26]) for (const z of [-0.3, 0.26]) rivet(mesh, 'chrome', [x, 0.382, z], 0.012);
            for (const x of [-0.18, 0.18]) mesh.tube('chrome', [x, 0.38, -0.25], [x, 0.38, 0.1], 0.01, 5);
        });
        context.addBoxCollider({ x0: -0.32, z0: -0.37, x1: 0.32, z1: 0.32 });
    });

/**
 * Backstroke flags across a pool along x, their origin on the deck at the middle: a line pulled taut between two
 * poles `span` apart, a string of red and white pennants hanging from it for a swimmer on their back to count
 * strokes by.
 */
export const addBackstrokeFlags = (context: ChunkContext, placement: PropPlacement, span: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [line, drop] = [2.4, 0.38];
        for (const x of [-span / 2, span / 2]) {
            mesh.cylinder('metalDark', [x, 0], 0.07, [0, 0.03], { segments: 10 });
            mesh.tube('chrome', [x, 0, 0], [x, line + 0.1, 0], 0.024, 8);
            mesh.sphere('chrome', [x, line + 0.1, 0], 0.03, 6);
            context.addCircleCollider([x, 0], 0.06);
        }
        mesh.tube('toyWhite', [-span / 2, line, 0], [span / 2, line, 0], 0.006, 4);
        const flags = Math.floor(span / 0.3);
        for (let flag = 0; flag < flags; flag++) {
            const x = -span / 2 + 0.3 + flag * ((span - 0.6) / (flags - 1));
            const colour = flag % 2 ? 'toyWhite' : 'toyRed';
            for (const normal of [1, -1] as const)
                mesh.triangle(
                    colour,
                    [
                        [x - 0.15, line, 0],
                        [x + 0.15, line, 0],
                        [x, line - drop, 0],
                    ],
                    [0, 0, normal],
                );
        }
    });

/**
 * A pace clock on a wall facing +z, its origin the dial's centre: a white face the width of two hands, sixty ticks
 * round its rim and a red and a black hand, as a swimmer reads the interval at the end of a lane.
 */
export const addPaceClock = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.ellipsoid('plasticWhite', [0, 0, 0.03], [0.34, 0.34, 0.02], [0, 1, 0], 0, 16);
        mesh.torus('metalDark', [0, 0, 0.04], 0.34, 0.02, { axis: 'z' });
        for (let tick = 0; tick < 60; tick++) {
            const angle = (tick / 60) * Math.PI * 2;
            const long = tick % 5 === 0;
            const reach = long ? 0.26 : 0.29;
            mesh.orientedBox(
                'metalDark',
                [Math.sin(angle) * reach, Math.cos(angle) * reach, 0.052],
                [long ? 0.02 : 0.008, long ? 0.1 : 0.05, 0.004],
                [0, 0, -angle],
            );
        }
        mesh.orientedBox('metalDark', [0, 0, 0.058], [0.016, 0.46, 0.004], [0, 0, random.range(0, Math.PI * 2)]);
        mesh.orientedBox('plasticRed', [0, 0, 0.064], [0.008, 0.56, 0.004], [0, 0, random.range(0, Math.PI * 2)]);
        mesh.sphere('metalDark', [0, 0, 0.068], 0.025, 8);
    });

/** A diving board reaching out over the water at +z from a pedestal, springy and a little worn. */
export const addDivingBoard = (context: ChunkContext, placement: PropPlacement, reach = 1.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.pick([0.5, 0.9, 1.1]);
        mesh.box('concrete', [-0.35, 0, -0.5], [0.35, height - 0.1, 0.4]);
        mesh.box('metalPaint', [-0.35, height - 0.1, -0.5], [0.35, height - 0.06, 0.5]);
        mesh.orientedBox('plasticWhite', [0, height, reach / 2 - 0.4], [0.5, 0.055, reach + 0.8], [-0.03, 0, 0], 0.01);
        mesh.box('rubber', [-0.25, height + 0.028, -0.4], [0.25, height + 0.034, 0.3]);
        mesh.tube('chrome', [-0.3, height - 0.06, -0.45], [-0.3, height + 0.7, -0.45], 0.015, 6);
        mesh.tube('chrome', [0.3, height - 0.06, -0.45], [0.3, height + 0.7, -0.45], 0.015, 6);
        context.withDetail('divingBoardFittings', () => {
            // A fulcrum roller under the board, anchor bolts on its base, a cap on each rail, a bar between them and a grit strip.
            mesh.cylinder('chrome', [0, 0.1], 0.04, [height - 0.09, height - 0.02], { segments: 8 });
            mesh.tube('chrome', [-0.2, height - 0.05, 0.1], [0.2, height - 0.05, 0.1], 0.03, 8, true);
            for (const x of [-0.3, 0.3]) {
                rivet(mesh, 'chrome', [x, height + 0.7, -0.45], 0.022);
                mesh.tube('chrome', [x, height + 0.4, -0.45], [x, height + 0.4, -0.2], 0.012, 5);
                for (const z of [-0.45, 0.35]) rivet(mesh, 'metalDark', [x, height - 0.055, z], 0.018);
            }
            mesh.tube('chrome', [-0.3, height + 0.7, -0.45], [0.3, height + 0.7, -0.45], 0.012, 6);
            for (let strip = 0; strip < 4; strip++)
                mesh.box(
                    'rubber',
                    [-0.2, height + 0.027, 0.5 + strip * 0.22 - 0.02],
                    [0.2, height + 0.03, 0.5 + strip * 0.22 + 0.02],
                );
            mesh.box('metalDark', [-0.35, height - 0.06, 0.45], [0.35, height - 0.03, 0.5]);
        });
        context.addBoxCollider({ x0: -0.37, z0: -0.52, x1: 0.37, z1: 0.42 });
    });

/** A tall white lifeguard chair on four braced legs with a ladder up the back, nobody in it. */
export const addLifeguardChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(['plasticWhite', 'metalPaint', 'chrome'] as const);
        const seat = random.range(1.5, 1.9);
        for (const x of [-0.3, 0.3]) {
            mesh.tube(frame, [x, 0, -0.55], [x, seat, -0.3], 0.03, 8);
            mesh.tube(frame, [x, 0, 0.45], [x, seat, 0.25], 0.03, 8);
        }
        for (const y of [0.5, 1.0]) mesh.tube(frame, [-0.3, y, -0.45], [0.3, y, -0.45], 0.016, 6);
        mesh.box('plasticYellow', [-0.36, seat, -0.32], [0.36, seat + 0.05, 0.3]);
        mesh.box('plasticYellow', [-0.36, seat + 0.05, -0.32], [0.36, seat + 0.7, -0.28]);
        for (let rung = 1; rung < 5; rung++)
            mesh.tube(
                'chrome',
                [-0.22, rung * (seat / 5), -0.62 + rung * 0.06],
                [0.22, rung * (seat / 5), -0.62 + rung * 0.06],
                0.014,
                6,
            );
        mesh.orientedBox('plasticRed', [0, seat + 1.9, -0.1], [1.3, 0.04, 1.3], [0.08, 0, 0]);
        for (const x of [-0.6, 0.6]) mesh.tube(frame, [x, seat + 0.05, -0.28], [x, seat + 1.88, -0.1], 0.015, 6);
        context.withDetail('lifeguardChairFittings', () => {
            // Side rails to the ladder, armrests, a footrest, an umbrella pole and ribs, a valance round the canopy,
            // a rescue buoy on the back and a cross brace between the legs.
            for (const x of [-0.22, 0.22]) mesh.tube('chrome', [x, 0, -0.62], [x, seat, -0.32], 0.014, 6);
            for (const x of [-0.37, 0.37]) {
                mesh.tube(frame, [x, seat + 0.2, -0.28], [x, seat + 0.2, 0.25], 0.016, 6);
                mesh.tube(frame, [x, seat, 0.2], [x, seat + 0.2, 0.25], 0.014, 5);
                mesh.tube(frame, [x, seat, -0.28], [x, seat + 0.2, -0.28], 0.014, 5);
            }
            mesh.tube(frame, [-0.3, 0.6, 0.35], [0.3, 0.6, 0.35], 0.016, 6);
            mesh.tube(frame, [0, seat, -0.3], [0, seat + 1.9, -0.1], 0.02, 6);
            mesh.torus('plasticRed', [0, seat + 0.45, -0.3], 0.18, 0.035, { axis: 'z' });
            for (const turn of [0, 1.57, 3.14, 4.71])
                mesh.torus('plasticWhite', [0, seat + 0.45, -0.3], 0.18, 0.037, { axis: 'z', arc: 0.7, turn });
            mesh.box('plasticRed', [-0.6, seat + 1.84, 0.54], [0.6, seat + 1.9, 0.58], ['bottom']);
            for (const x of [-0.45, -0.15, 0.15, 0.45])
                mesh.box('plasticRed', [x - 0.004, seat + 1.88, -0.7], [x + 0.004, seat + 1.9, 0.5], ['bottom']);
            mesh.cylinder('chrome', [0, -0.1], 0.03, [seat + 1.92, seat + 2.0], { segments: 6, topRadius: 0.008 });
            for (const x of [-0.3, 0.3]) mesh.tube(frame, [x, 0.25, -0.5], [x, seat * 0.55, 0.35], 0.01, 5);
            mesh.box('plasticRed', [-0.2, seat + 0.35, -0.282], [0.2, seat + 0.6, -0.275]);
        });
        context.addBoxCollider({ x0: -0.4, z0: -0.7, x1: 0.4, z1: 0.5 });
    });

/** A wall rack at -z with kickboards slotted in it, in the colours the pool bought them in, one on the floor. */
export const addKickboardRack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('metalDark', [-0.55, 0.2, -0.02], [0.55, 1.1, 0.02]);
        mesh.box('metalDark', [-0.55, 0.2, -0.02], [0.55, 0.24, 0.3]);
        const colours = ['toyRed', 'toyYellow', 'toyTeal', 'toyBlue', 'toyWhite'] as const;
        const held: number[] = [];
        for (let slot = 0; slot < 6; slot++)
            if (random.chance(0.8)) {
                held.push(slot);
                mesh.roundedBox(
                    random.pick(colours),
                    [-0.5 + slot * 0.17, 0.24, 0.02],
                    [-0.5 + slot * 0.17 + 0.04, 0.95, 0.26],
                    0.012,
                    1,
                );
            }
        context.withDetail('kickboardRackFittings', () => {
            // Slot dividers on the shelf, a front lip, a hand hole in each board, wall bolts and a name strip.
            for (let slot = 0; slot <= 6; slot++)
                mesh.box('metalDark', [-0.53 + slot * 0.17, 0.24, 0.02], [-0.51 + slot * 0.17, 0.5, 0.28]);
            mesh.box('metalDark', [-0.55, 0.24, 0.28], [0.55, 0.3, 0.3]);
            for (const slot of held)
                mesh.box('darkWater', [-0.5 + slot * 0.17 + 0.005, 0.8, 0.12], [-0.5 + slot * 0.17 + 0.035, 0.88, 0.2]);
            for (const x of [-0.5, 0.5]) for (const y of [0.3, 1.0]) rivet(mesh, 'chrome', [x, y, 0.025], 0.014);
            mesh.box('plasticWhite', [-0.3, 1.1, -0.015], [0.3, 1.18, 0.0], ['n']);
            mesh.box('metalDark', [-0.57, 1.08, -0.03], [0.57, 1.12, 0.04]);
        });
        if (random.chance(0.4))
            mesh.orientedBox(
                random.pick(colours),
                [0.3, 0.02, 0.5],
                [0.4, 0.035, 0.5],
                [0, random.range(0, 3), 0],
                0.02,
            );
        context.addBoxCollider({ x0: -0.55, z0: -0.04, x1: 0.55, z1: 0.32 });
    });

/** A padded massage table with a face hole, a folded sheet and a towel roll, on a steel base. */
export const addMassageTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const pad = random.pick(['plasticBeige', 'fairTeal', 'plasticWhite', 'linen'] as const);
        mesh.box('metalDark', [-0.3, 0, -0.9], [0.3, 0.05, 0.9], ['bottom']);
        mesh.box('chrome', [-0.05, 0.05, -0.1], [0.05, 0.62, 0.1]);
        mesh.roundedBox(pad, [-0.35, 0.62, -1], [0.35, 0.72, 1], 0.04, 1);
        mesh.roundedBox(pad, [-0.15, 0.72, -1.12], [0.15, 0.76, -0.95], 0.02, 1);
        mesh.roundedBox('linen', [-0.34, 0.725, 0.1], [0.34, 0.74, 0.95], 0.006, 1);
        mesh.cylinder('linen', [0, 0.6], 0.07, [0.74, 0.8], { segments: 8 });
        context.withDetail('massageTableFrame', () => {
            // Crossed steel legs under the pad, the ring of the face cradle, side rails with wing nuts, wheels and an arm shelf.
            for (const z of [-0.6, 0.6]) {
                mesh.tube('chrome', [-0.3, 0.05, z - 0.2], [0.3, 0.62, z + 0.2], 0.014, 6);
                mesh.tube('chrome', [0.3, 0.05, z - 0.2], [-0.3, 0.62, z + 0.2], 0.014, 6);
            }
            mesh.box('metalDark', [-0.34, 0.6, -1.0], [0.34, 0.62, 1.0]);
            band(mesh, 'chrome', [0, 0.76, -1.04], 0.07, 0.008 * 2);
            mesh.box('rubber', [-0.14, 0.7, -1.1], [0.14, 0.715, -1.05]);
            for (const z of [-0.6, 0.6]) for (const x of [-0.36, 0.36]) rivet(mesh, 'chrome', [x, 0.6, z], 0.016);
            for (const x of [-0.28, 0.28])
                mesh.tube('rubber', [x - 0.015, 0.035, 0.8], [x + 0.015, 0.035, 0.8], 0.035, 8, true);
            mesh.box('plasticWhite', [-0.12, 0.72, 0.96], [0.12, 0.78, 1.1]);
        });
        context.addBoxCollider({ x0: -0.38, z0: -1.12, x1: 0.38, z1: 1.02 });
        context.addSurface({ x0: -0.3, z0: -0.9, x1: 0.3, z1: 0.9 }, 0.72, 'table');
    });

/** A wall spout's moulded frame on the backplate, bolt heads, a mane of curls round a lion, a scalloped basin foot and drips. */
const drawSpoutDressing = (
    context: ChunkContext,
    kind: 'lion' | 'dolphin' | 'shell',
    metal: MaterialKey,
    height: number,
): void => {
    const { mesh } = context;
    for (const x of [-0.25, 0.25])
        mesh.box('marbleWhite', [x - 0.02, height - 0.27, 0.02], [x + 0.02, height + 0.32, 0.04]);
    for (const y of [height - 0.27, height + 0.3]) mesh.box('marbleWhite', [-0.27, y, 0.02], [0.27, y + 0.04, 0.04]);
    for (const x of [-0.2, 0.2])
        for (const y of [height - 0.15, height + 0.2]) rivet(mesh, 'brass', [x, y, 0.03], 0.012);
    if (kind === 'lion')
        for (let curl = 0; curl < 10; curl++) {
            const turn = (curl / 10) * Math.PI * 2;
            mesh.sphere(metal, [Math.cos(turn) * 0.21, height + Math.sin(turn) * 0.21, 0.07], 0.035, 5);
        }
    else mesh.torus(metal, [0, height, 0.05], 0.22, 0.012, { axis: 'z' });
    mesh.cylinder('marbleWhite', [0, 0.3], 0.1, [0, 0.05], { segments: 10, topRadius: 0.08 });
    band(mesh, 'marbleWhite', [0, 0.4, 0.3], 0.11, 0.015 * 2);
    rivet(mesh, 'water', [0, 0.52, 0.3], 0.01);
};

/**
 * A water spout on a wall at -z: a lion's head, a dolphin, or a plain shell, in brass or stone, a thin
 * stream falling into a small basin below. The stream is a taut pale thread, not a pour.
 */
export const addWallSpout = (context: ChunkContext, placement: PropPlacement, height = 1.25): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('spout', [0, height - 0.6, 0.2]);
        const kind = random.pick(['lion', 'dolphin', 'shell', 'lion'] as const);
        const metal = random.pick(['brass', 'brass', 'marbleWhite', 'metalRust'] as const);
        mesh.box('marbleWhite', [-0.25, height - 0.25, -0.02], [0.25, height + 0.3, 0.02], ['n']);
        if (kind === 'lion') {
            mesh.sphere(metal, [0, height, 0.08], 0.17, 12);
            mesh.ellipsoid(metal, [0, height - 0.08, 0.2], [0.09, 0.08, 0.1], [0, 1, 0], 0, 8);
            mesh.cylinder('metalDark', [0, 0.28], 0.03, [height - 0.12, height - 0.06], { segments: 8 });
            for (const x of [-0.14, 0.14]) mesh.sphere(metal, [x, height + 0.13, 0.08], 0.06, 6);
            mesh.torus(metal, [0, height, 0.06], 0.2, 0.025, { axis: 'z' });
        } else if (kind === 'dolphin') {
            for (let piece = 0; piece < 6; piece++) {
                const t = piece / 5;
                const y = height + 0.25 - Math.sin(t * Math.PI * 0.9) * 0.25 - t * 0.15;
                mesh.sphere(metal, [0, y, 0.05 + t * 0.2], 0.09 * (1 - t * 0.5), 8);
            }
            mesh.tube(metal, [0, height + 0.2, 0.04], [0, height + 0.38, 0.0], 0.03, 6);
        } else {
            mesh.ellipsoid(metal, [0, height, 0.1], [0.18, 0.14, 0.1], [0, 0, 1], 0, 10);
            mesh.cylinder('metalDark', [0, 0.2], 0.025, [height - 0.12, height - 0.04], { segments: 8 });
        }
        mesh.tube('water', [0, height - 0.1, 0.3], [0, 0.46, 0.3], 0.008, 4);
        mesh.lathe(
            random.pick(['marbleWhite', 'poolTile', 'zelligeWall'] as const),
            [0, 0, 0.3],
            [
                [0, 0.38],
                [0.22, 0.4],
                [0.26, 0.5],
                [0.22, 0.49],
                [0.2, 0.43],
                [0, 0.43],
            ],
            14,
        );
        mesh.level('water', { x0: -0.18, z0: 0.12, x1: 0.18, z1: 0.48 }, 0.47);
        context.withDetail('spoutDressing', () => {
            drawSpoutDressing(context, kind, metal, height);
        });
        mesh.cylinder('marbleWhite', [0, 0.3], 0.07, [0, 0.4], { segments: 10 });
        context.addBoxCollider({ x0: -0.28, z0: -0.04, x1: 0.28, z1: 0.58 });
    });

/** The hot marble slab at the heart of a hammam: a raised eight-sided platform, warm to lie on, worn in the middle. */
export const addMarbleSlab = (context: ChunkContext, placement: PropPlacement, radius = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone = random.pick(['marbleWhite', 'marbleWhite', 'porcelain', 'hammamFloor'] as const);
        const outline: Vec2[] = Array.from({ length: 8 }, (_, step) => {
            const angle = (step / 8) * Math.PI * 2 + Math.PI / 8;
            return [Math.cos(angle) * radius, Math.sin(angle) * radius];
        });
        mesh.prism(stone, outline, [0, 0.52]);
        mesh.prism(
            'coping',
            outline.map(([x, z]): Vec2 => [x * 1.02, z * 1.02]),
            [0.5, 0.54],
        );
        for (let step = 0; step < 8; step++) {
            const angle = (step / 8) * Math.PI * 2;
            if (random.chance(0.4))
                mesh.orientedBox(
                    random.pick(padColours),
                    [Math.cos(angle) * radius * 0.5, 0.545, Math.sin(angle) * radius * 0.5],
                    [0.5, 0.012, 0.3],
                    [0, -angle + random.range(-0.4, 0.4), 0],
                );
        }
        context.withDetail('slabInlay', () => {
            // Brass-pale veins radiating from the middle, a ring of bored steam holes round the centre and a plinth skirt.
            for (let spoke = 0; spoke < 8; spoke++) {
                const angle = (spoke / 8) * Math.PI * 2;
                mesh.orientedBox(
                    'coping',
                    [Math.cos(angle) * radius * 0.5, 0.5405, Math.sin(angle) * radius * 0.5],
                    [radius * 0.9, 0.001, 0.025],
                    [0, -angle, 0],
                );
            }
            for (let hole = 0; hole < 12; hole++) {
                const angle = (hole / 12) * Math.PI * 2;
                mesh.cylinder(
                    'metalDark',
                    [Math.cos(angle) * radius * 0.22, Math.sin(angle) * radius * 0.22],
                    0.018,
                    [0.5402, 0.5408],
                    { segments: 6 },
                );
            }
            mesh.prism(
                'coping',
                outline.map(([x, z]): Vec2 => [x * 0.98, z * 0.98]),
                [0, 0.04],
            );
            for (const [x, z] of outline) mesh.sphere('coping', [x * 1.02, 0.54, z * 1.02], 0.03, 6);
        });
        context.addPolygonCollider(outline);
        context.addSurface({ x0: -radius * 0.8, z0: -radius * 0.8, x1: radius * 0.8, z1: radius * 0.8 }, 0.54, 'seat');
        context.addSeat([radius * 0.5, 0.54, 0], { backless: true, span: 0.4 });
        context.addSeat([-radius * 0.5, 0.54, 0], { backless: true, span: 0.4 });
    });

/** A kurna: a marble basin set in a wall at -z with a pair of brass taps over it, and a copper-coloured bowl. */
export const addKurna = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('marbleWhite', [-0.45, 0.3, 0], [0.45, 0.82, 0.5], ['n']);
        mesh.box('coping', [-0.47, 0.82, -0.02], [0.47, 0.86, 0.52]);
        mesh.level('water', { x0: -0.35, z0: 0.08, x1: 0.35, z1: 0.42 }, 0.8);
        mesh.box('zelligeWall', [-0.45, 0, 0.02], [0.45, 0.3, 0.46], ['bottom']);
        for (const x of [-0.14, 0.14]) {
            mesh.cylinder('brass', [x, 0.06], 0.02, [0.86, 1.0], { segments: 8 });
            mesh.tube('brass', [x, 1.0, 0.06], [x, 0.95, 0.2], 0.014, 6);
        }
        if (random.chance(0.7))
            mesh.lathe(
                'metalRust',
                [random.range(-0.2, 0.2), 0.86, 0.3],
                [
                    [0, 0],
                    [0.1, 0],
                    [0.14, 0.05],
                    [0.15, 0.08],
                    [0.13, 0.08],
                    [0.1, 0.03],
                    [0, 0.02],
                ],
                12,
            );
        context.withDetail('kurnaFittings', () => {
            // A moulded back, tap handles and escutcheons, a drain ring in the basin and a tiled step.
            mesh.box('coping', [-0.5, 0.9, -0.02], [0.5, 1.5, 0.0], ['n']);
            for (const x of [-0.14, 0.14]) {
                mesh.cylinder('brass', [x, 0.06], 0.035, [0.86, 0.9], { segments: 8 });
                mesh.tube('brass', [x - 0.04, 0.96, 0.06], [x + 0.04, 0.96, 0.06], 0.008, 5);
                rivet(mesh, 'brass', [x + 0.045, 0.96, 0.06], 0.014);
                rivet(mesh, 'brass', [x, 0.93, 0.2], 0.014);
            }
            band(mesh, 'brass', [0, 0.8, 0.25], 0.04, 0.006 * 2);
            mesh.box('zelligeWall', [-0.3, 0, 0.5], [0.3, 0.12, 0.7], ['n']);
            for (const x of [-0.45, 0.45]) mesh.tube('marbleWhite', [x, 0.3, 0.02], [x, 0.3, 0.5], 0.03, 6);
        });
        context.addBoxCollider({ x0: -0.47, z0: -0.02, x1: 0.47, z1: 0.52 });
    });

/** A medallion of mosaic let into the floor: rings of tile in turn, flat to the ground, nothing to trip on. */
export const addMosaicMedallion = (context: ChunkContext, placement: PropPlacement, radius = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const palette = random.pick([
            ['poolTile', 'coping', 'poolLane'],
            ['zelligeWall', 'hexFloor', 'zelligePool'],
            ['columnTile', 'marbleWhite', 'nightTile'],
        ] as const);
        const rings = random.integer(3, 5);
        for (let ring = 0; ring < rings; ring++) {
            const [outer, inner] = [radius * (1 - ring / rings), radius * (1 - (ring + 1) / rings)];
            mesh.disc(palette[ring % palette.length], [0, 0], [inner, outer], 0.004 + ring * 0.0006);
        }
        context.withDetail(
            'medallionCentre',
            () => {
                // A hub at the middle, a fine dark line between the rings and a dotted border.
                mesh.disc(palette[1], [0, 0], [0, radius * 0.12], 0.0085);
                for (let ring = 1; ring < rings; ring++)
                    mesh.disc(
                        'darkPlaster',
                        [0, 0],
                        [radius * (1 - ring / rings) - 0.01, radius * (1 - ring / rings)],
                        0.0065 + ring * 0.0006,
                    );
                for (let dot = 0; dot < 24; dot++) {
                    const angle = (dot / 24) * Math.PI * 2;
                    mesh.cylinder(
                        palette[2],
                        [Math.cos(angle) * radius * 0.93, Math.sin(angle) * radius * 0.93],
                        0.025,
                        [0.0063, 0.0069],
                        { segments: 5 },
                    );
                }
            },
            true,
        );
        if (random.chance(0.5)) {
            const points = random.pick([6, 8, 12]);
            for (let point = 0; point < points; point++) {
                const angle = (point / points) * Math.PI * 2;
                mesh.orientedBox(
                    palette[2],
                    [Math.cos(angle) * radius * 0.5, 0.0085, Math.sin(angle) * radius * 0.5],
                    [0.08, 0.002, radius * 0.5],
                    [0, -angle + Math.PI / 2, 0],
                );
            }
        }
    });

/** A rack of rubber slippers in pairs, a plank on two trestles, one pair kicked off to the side. */
export const addSlipperRack = (context: ChunkContext, placement: PropPlacement, length = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        for (const x of [-half + 0.05, half - 0.05]) mesh.box('metalDark', [x - 0.02, 0, -0.2], [x + 0.02, 0.5, 0.2]);
        for (const y of [0.15, 0.3, 0.45]) mesh.box('woodPanel', [-half, y, -0.2], [half, y + 0.025, 0.2]);
        const colours = ['plasticWhite', 'fairTeal', 'plasticRed', 'fairBlue', 'plasticBeige'] as const;
        const pairs: Vec2[] = [];
        for (const y of [0.175, 0.325, 0.475])
            for (let pair = 0; pair < Math.floor(length / 0.3); pair++)
                if (random.chance(0.6)) {
                    mesh.roundedBox(
                        random.pick(colours),
                        [-half + 0.1 + pair * 0.3, y, -0.14],
                        [-half + 0.1 + pair * 0.3 + 0.22, y + 0.03, 0.12],
                        0.01,
                        1,
                    );
                    pairs.push([-half + 0.1 + pair * 0.3, y]);
                }
        context.withDetail('slipperRackFittings', () => {
            // A strap over each slipper's toe, a tread on each sole, a lip on every shelf and braces to the frame.
            for (const [x, y] of pairs) {
                mesh.box('rubber', [x + 0.1, y + 0.03, -0.12], [x + 0.2, y + 0.045, 0.1]);
                mesh.box('rubber', [x, y - 0.004, -0.14], [x + 0.22, y + 0.002, 0.12]);
            }
            for (const y of [0.15, 0.3, 0.45]) mesh.box('woodPanel', [-half, y + 0.025, 0.19], [half, y + 0.05, 0.2]);
            for (const x of [-half + 0.05, half - 0.05]) mesh.tube('metalDark', [x, 0.5, 0.2], [x, 0.1, 0.35], 0.01, 5);
            mesh.tube('metalDark', [-half + 0.05, 0.1, 0.35], [half - 0.05, 0.1, 0.35], 0.01, 5);
        });
        context.addBoxCollider({ x0: -half, z0: -0.22, x1: half, z1: 0.22 });
    });

/** A dolphin statue's dorsal fin, two flippers, eyes, the line of the mouth, ripples on the water and a bronze rim bead. */
const drawDolphinCarving = (context: ChunkContext, stone: MaterialKey, points: Vec3[]): void => {
    const { mesh } = context;
    mesh.taperedTube(
        stone,
        [0, points[4][1] + 0.12, points[4][2]],
        [0, points[4][1] + 0.34, points[4][2] + 0.16],
        [0.05, 0.005],
        6,
    );
    for (const x of [-1, 1]) {
        mesh.ellipsoid(
            stone,
            [x * 0.16, points[2][1] - 0.08, points[2][2] + 0.08],
            [0.015, 0.1, 0.05],
            [x * 0.7, 1, 0.2],
            0,
            5,
        );
        rivet(mesh, 'metalDark', [x * 0.065, points[0][1] + 0.06, points[0][2] - 0.04], 0.012);
    }
    mesh.tube(
        'metalDark',
        [-0.04, points[0][1] - 0.02, points[0][2] - 0.2],
        [0.04, points[0][1] - 0.02, points[0][2] - 0.2],
        0.004,
        4,
    );
    for (const reach of [0.28, 0.4, 0.52]) band(mesh, 'water', [0, 0.341, 0], reach, 0.004 * 2);
    band(mesh, 'metalRust', [0, 0.4, 0], 0.75, 0.014 * 2);
    mesh.cylinder('coping', [0, 0], 0.18, [0.4, 0.44], { segments: 12, topRadius: 0.14 });
};

/** A dolphin leaping in marble from a round basin, nose up, tail curled, its spout dry or running. */
export const addDolphinStatue = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone = random.pick(['marbleWhite', 'concrete', 'porcelain'] as const);
        mesh.cylinder('coping', [0, 0], 0.75, [0, 0.4], { segments: 18 });
        mesh.level('water', { x0: -0.6, z0: -0.6, x1: 0.6, z1: 0.6 }, 0.34);
        mesh.cylinder(stone, [0, 0], 0.14, [0.4, 0.9], { topRadius: 0.1, segments: 10 });
        const points: Vec3[] = Array.from({ length: 9 }, (_, step) => {
            const t = step / 8;
            return [0, 0.95 + Math.sin(t * Math.PI * 0.8) * 0.9 + t * 0.2, -0.55 + t * 1.1];
        });
        points.forEach((point, step) => {
            const t = step / 8;
            mesh.sphere(
                stone,
                point,
                0.17 * Math.sin(Math.min(1, t * 2.5 + 0.25) * Math.PI * 0.5) * (1.1 - t * 0.7) + 0.04,
                8,
            );
            if (step)
                mesh.taperedTube(
                    stone,
                    points[step - 1],
                    point,
                    [0.15 * (1.1 - ((step - 1) / 8) * 0.7), 0.15 * (1.1 - t * 0.7)],
                    8,
                );
        });
        mesh.ellipsoid(stone, [0, points[8][1] + 0.05, points[8][2] + 0.1], [0.18, 0.02, 0.07], [0, 1, 0], 0.3, 6);
        mesh.tube(stone, points[0], [0, points[0][1] + 0.1, points[0][2] - 0.3], 0.03, 6);
        context.withDetail('dolphinCarving', () => {
            drawDolphinCarving(context, stone, points);
        });
        context.addCircleCollider([0, 0], 0.8);
        context.withDetail('dolphin body', () => {
            // One smooth body drawn over the string of balls it is built from.
            const girth = (step: number) =>
                0.185 * Math.sin(Math.min(1, (step / 8) * 2.5 + 0.25) * Math.PI * 0.5) * (1.1 - (step / 8) * 0.7) +
                0.042;
            for (let step = 1; step < points.length; step++)
                mesh.taperedTube(stone, points[step - 1], points[step], [girth(step - 1), girth(step)], 14);
        });
        context.withDetail('wave', () => {
            // The wave it leaps from, rising off the pillar to its belly and breaking in curls either side.
            const belly = points[4][1] - 0.1;
            mesh.taperedTube(stone, [0, 0.85, 0], [0, belly * 0.62 + 0.3, -0.05], [0.11, 0.07], 10);
            mesh.taperedTube(stone, [0, belly * 0.62 + 0.3, -0.05], [0, belly, 0], [0.07, 0.05], 10);
            for (let curl = 0; curl < 6; curl++) {
                const angle = (curl / 6) * Math.PI * 2 + 0.3;
                const [out, z] = [Math.cos(angle), Math.sin(angle)];
                const crest = 1.1 + (curl % 2) * 0.16;
                mesh.taperedTube(stone, [out * 0.06, 0.84, z * 0.06], [out * 0.2, crest, z * 0.2], [0.07, 0.035], 7);
                mesh.taperedTube(
                    stone,
                    [out * 0.2, crest, z * 0.2],
                    [out * 0.29, crest - 0.03, z * 0.29],
                    [0.035, 0.012],
                    6,
                );
                mesh.sphere(stone, [out * 0.2, crest, z * 0.2], 0.036, 6);
            }
        });
    });

/** A boulder of dark wet rock, or a pile of three: for the edge of a rock pool. */
export const addRockPile = (context: ChunkContext, placement: PropPlacement, size = 1): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const rock = random.pick(['caveRockWet', 'caveRock', 'canyonRockPale'] as const);
        const count = random.integer(1, 3);
        for (let stone = 0; stone < count; stone++) {
            const [x, z] = stone ? [random.range(-0.5, 0.5) * size, random.range(-0.5, 0.5) * size] : [0, 0];
            const r = random.range(0.3, 0.5) * size;
            const squash = random.range(0.7, 1.1);
            const spin = random.range(0, 3);
            mesh.ellipsoid(rock, [x, r * 0.55, z], [r, r * 0.65, r * squash], [0, 1, 0], spin, 8);
            context.withDetail(`rockFace${stone}`, () => {
                // A shoulder and a second lobe on the rock, moss in its crevice and gravel round its foot.
                mesh.ellipsoid(
                    rock,
                    [x + r * 0.3, r * 0.9, z - r * 0.2],
                    [r * 0.5, r * 0.4, r * 0.5],
                    [0.3, 1, 0],
                    spin + 1,
                    6,
                );
                mesh.ellipsoid(
                    'leaf',
                    [x - r * 0.2, r * 1.05, z + r * 0.15],
                    [r * 0.35, r * 0.07, r * 0.3],
                    [0, 1, 0],
                    spin,
                    5,
                );
                for (let chip = 0; chip < 4; chip++) {
                    const turn = chip * 1.7 + spin;
                    mesh.ellipsoid(
                        rock,
                        [x + Math.cos(turn) * r * 1.05, r * 0.07, z + Math.sin(turn) * r * 1.05],
                        [r * 0.12, r * 0.08, r * 0.1],
                        [0, 1, 0],
                        turn,
                        5,
                    );
                }
            });
        }
        context.addCircleCollider([0, 0], 0.45 * size + (count > 1 ? 0.35 : 0));
    });

/** A stone lantern: a square plinth, a post, a lit box with a cap, all weathered; its candle never goes out. */
export const addStoneLantern = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('stonePath', [-0.2, 0, -0.2], [0.2, 0.08, 0.2]);
        mesh.cylinder('stonePath', [0, 0], 0.07, [0.08, 0.8], { segments: 8 });
        mesh.box('stonePath', [-0.2, 0.8, -0.2], [0.2, 0.86, 0.2]);
        mesh.box('lanternGlow', [-0.11, 0.86, -0.11], [0.11, 1.08, 0.11]);
        for (const [x, z] of [
            [-0.12, -0.12],
            [0.12, -0.12],
            [-0.12, 0.12],
            [0.12, 0.12],
        ])
            mesh.box('stonePath', [x - 0.015, 0.86, z - 0.015], [x + 0.015, 1.08, z + 0.015]);
        mesh.prism(
            'stonePath',
            [
                [-0.3, -0.3],
                [0.3, -0.3],
                [0.3, 0.3],
                [-0.3, 0.3],
            ],
            [1.08, 1.12],
        );
        mesh.ellipsoid('stonePath', [0, 1.16, 0], [0.22, 0.1, 0.22], [0, 1, 0], 0, 8);
        context.withDetail('lanternCarving', () => {
            // Stepped mouldings on the post, a jewel and spire on the cap, upturned eaves and moss in the corners.
            mesh.cylinder('stonePath', [0, 0], 0.11, [0.08, 0.14], { segments: 8, topRadius: 0.075 });
            band(mesh, 'stonePath', [0, 0.45, 0], 0.075, 0.018 * 2);
            mesh.cylinder('stonePath', [0, 0], 0.12, [0.74, 0.8], { segments: 8, topRadius: 0.09 });
            for (const [x, z] of [
                [-1, -1],
                [1, -1],
                [-1, 1],
                [1, 1],
            ])
                mesh.ellipsoid('stonePath', [x * 0.3, 1.13, z * 0.3], [0.04, 0.025, 0.04], [x, 1, z], 0, 5);
            mesh.sphere('stonePath', [0, 1.28, 0], 0.045, 7);
            mesh.cylinder('stonePath', [0, 0], 0.025, [1.29, 1.4], { segments: 6, topRadius: 0.005 });
            for (const sign of [-1, 1])
                mesh.ellipsoid('leaf', [sign * 0.14, 0.081, 0.19], [0.05, 0.012, 0.03], [0, 1, 0], sign, 5);
            mesh.box('stonePath', [-0.115, 1.075, -0.115], [0.115, 1.09, 0.115]);
        });
        if (random.chance(0.8))
            context.addLight([0, 0.95, 0.2], { color: 0xffc47a, candela: 2, behavior: { kind: 'flicker' } });
        context.addBoxCollider({ x0: -0.3, z0: -0.3, x1: 0.3, z1: 0.3 });
    });

/** A turnstile of three steel arms in a short barrier, the arms never quite at rest. */
export const addTurnstile = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.5, 0.5])
            mesh.roundedBox('metalPaint', [x - 0.08, 0, -0.25], [x + 0.08, 1.0, 0.25], 0.02, 1);
        mesh.cylinder('chrome', [0, 0], 0.06, [0, 1], { segments: 10 });
        const turn = random.range(0, 2);
        for (let arm = 0; arm < 3; arm++) {
            const angle = turn + (arm / 3) * Math.PI * 2;
            mesh.tube(
                'chrome',
                [0, 0.95, 0],
                [Math.cos(angle) * 0.45, 0.95 - Math.abs(Math.sin(angle)) * 0.0, Math.sin(angle) * 0.45],
                0.018,
                6,
            );
        }
        mesh.box('signalGreen', [-0.55, 1.0, -0.05], [-0.45, 1.02, 0.05]);
        context.withDetail('turnstileFittings', () => {
            // A ratchet housing and capped hub, balls on the arm tips, a card reader and counter on the post,
            // and a bolted base plate to each side.
            mesh.box('metalPaint', [-0.12, 0.88, -0.12], [0.12, 1.05, 0.12]);
            mesh.sphere('chrome', [0, 1.06, 0], 0.045, 8);
            mesh.cylinder('chrome', [0, 0], 0.09, [0.5, 0.54], { segments: 10 });
            for (let arm = 0; arm < 3; arm++) {
                const angle = turn + (arm / 3) * Math.PI * 2;
                rivet(mesh, 'chrome', [Math.cos(angle) * 0.45, 0.95, Math.sin(angle) * 0.45], 0.022);
            }
            mesh.box('metalDark', [0.38, 0.8, -0.1], [0.42, 0.95, 0.1]);
            mesh.box('signalGreen', [0.425, 0.9, -0.05], [0.43, 0.93, 0.05]);
            mesh.box('screenGlow', [0.425, 0.82, -0.06], [0.43, 0.87, 0.06]);
            for (const x of [-0.5, 0.5]) {
                mesh.box('metalDark', [x - 0.12, 0, -0.29], [x + 0.12, 0.02, 0.29]);
                mesh.box('rubber', [x - 0.075, 1.0, -0.245], [x + 0.075, 1.04, 0.245]);
                for (const z of [-0.25, 0.25]) rivet(mesh, 'chrome', [x, 0.022, z], 0.012);
            }
        });
        context.addBoxCollider({ x0: -0.6, z0: -0.27, x1: -0.4, z1: 0.27 });
        context.addBoxCollider({ x0: 0.4, z0: -0.27, x1: 0.6, z1: 0.27 });
    });

/** A reception desk of laminate and teak with rows of coloured wristbands on pegs and a bell, `length` along x. */
export const addTicketDesk = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box(
            random.pick(['laminate', 'teak', 'woodPanel'] as const),
            [-half, 0, -0.35],
            [half, 1.05, 0.25],
            ['bottom'],
        );
        mesh.box('teak', [-half - 0.03, 1.05, -0.4], [half + 0.03, 1.09, 0.32]);
        mesh.box('metalDark', [-half + 0.1, 0.0, 0.25], [half - 0.1, 0.1, 0.27]);
        for (let peg = 0; peg < Math.floor(length / 0.18); peg++) {
            const x = -half + 0.2 + peg * 0.18;
            mesh.cylinder(
                random.pick(['plasticRed', 'fairTeal', 'plasticYellow', 'fairBlue'] as const),
                [x, -0.2],
                0.03,
                [1.09, 1.14],
                { segments: 8 },
            );
        }
        mesh.sphere('brass', [half - 0.3, 1.12, 0.1], 0.05, 8);
        context.withDetail('ticketDeskFittings', () => {
            // A bank of drawers with pulls in the guests' face, a card reader and till on the top, a leaflet stack and a kick plate.
            const drawers = Math.max(2, Math.round(length / 0.8));
            for (let drawer = 0; drawer < drawers; drawer++) {
                const x = -half + ((drawer + 0.5) * length) / drawers;
                const wide = length / drawers / 2 - 0.06;
                mesh.box('teak', [x - wide, 0.2, 0.25], [x + wide, 0.95, 0.265]);
                mesh.box('brass', [x - 0.08, 0.72, 0.265], [x + 0.08, 0.745, 0.28]);
                mesh.box('metalDark', [x - 0.03, 0.55, 0.265], [x + 0.03, 0.57, 0.268]);
            }
            mesh.box('metalDark', [-half + 0.2, 1.09, 0.02], [-half + 0.45, 1.15, 0.2]);
            mesh.box('screenGlow', [-half + 0.23, 1.15, 0.12], [-half + 0.42, 1.152, 0.18]);
            mesh.box('plasticWhite', [-half + 0.55, 1.09, 0.08], [-half + 0.8, 1.13, 0.2]);
            mesh.box('metalDark', [-half + 0.1, 0.0, 0.265], [half - 0.1, 0.1, 0.28]);
            mesh.box('brass', [half - 0.65, 1.09, 0.1], [half - 0.5, 1.12, 0.2]);
        });
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.4, x1: half + 0.03, z1: 0.3 });
        context.addSurface({ x0: -half, z0: -0.35, x1: half, z1: 0.25 }, 1.09, 'table');
    });
