import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addFloatingRock } from '../elements/surreal';

/** What grows in the woods: a broad old tree, a dark spruce, or a dead trunk still standing. */
export type TreeKind = 'broadleaf' | 'conifer' | 'dead';

export type TreeOptions = { kind: TreeKind; height: number; girth: number };

/** A point `distance` out from the trunk at `angle`, at `y`. */
const around = (angle: number, distance: number, y: number): Vec3 => [
    Math.cos(angle) * distance,
    y,
    Math.sin(angle) * distance,
];

/** Roots flaring out of the ground round a trunk of `girth`, dipping back into the earth. */
const addRoots = (context: ChunkContext, girth: number, material: MaterialKey): void => {
    const { mesh, random } = context;
    const count = random.integer(3, 4);
    const start = random.range(0, Math.PI * 2);
    for (let root = 0; root < count; root++) {
        const angle = start + (root / count) * Math.PI * 2 + random.range(-0.3, 0.3);
        mesh.taperedTube(
            material,
            around(angle, girth * 0.3, girth * 0.9),
            around(angle, girth * 2.6, -0.12),
            [girth * 0.55, girth * 0.12],
            5,
        );
    }
};

/**
 * A broad tree: a leaning trunk forking into a few limbs, each ending in a dark mass of leaves, the
 * crowns meeting overhead to shut the sky out.
 */
const drawBroadleaf = (context: ChunkContext, { height, girth }: TreeOptions): void => {
    const { mesh, random } = context;
    const lean: Vec2 = [random.range(-0.25, 0.25), random.range(-0.25, 0.25)];
    const forkY = height * random.range(0.45, 0.6);
    const fork: Vec3 = [lean[0], forkY, lean[1]];
    mesh.taperedTube('bark', [0, -0.3, 0], fork, [girth, girth * 0.62], 7);
    addRoots(context, girth, 'bark');
    const leaves: MaterialKey = random.chance(0.6) ? 'foliageDark' : 'foliageOlive';
    const limbs = random.integer(3, 4);
    const start = random.range(0, Math.PI * 2);
    for (let limb = 0; limb < limbs; limb++) {
        const angle = start + (limb / limbs) * Math.PI * 2 + random.range(-0.4, 0.4);
        const reach = height * random.range(0.18, 0.3);
        const tip: Vec3 = [
            fork[0] + Math.cos(angle) * reach,
            height * random.range(0.72, 0.9),
            fork[2] + Math.sin(angle) * reach,
        ];
        mesh.taperedTube('bark', fork, tip, [girth * 0.5, girth * 0.16], 5);
        const size = height * random.range(0.17, 0.24);
        mesh.ellipsoid(leaves, tip, [size, size * 0.62, size * 0.9], [0, 1, 0], angle, 7);
    }
    const crown = height * random.range(0.2, 0.26);
    mesh.ellipsoid(leaves, [fork[0], height - crown * 0.5, fork[2]], [crown, crown * 0.6, crown], [0, 1, 0], 0, 7);
};

/** A spruce: a straight dark trunk under tiers of drooping boughs, narrowing to a spike. */
const drawConifer = (context: ChunkContext, { height, girth }: TreeOptions): void => {
    const { mesh, random } = context;
    mesh.taperedTube('bark', [0, -0.3, 0], [0, height, 0], [girth, 0.03], 6);
    addRoots(context, girth * 0.8, 'bark');
    const tiers = random.integer(4, 6);
    const base = height * random.range(0.2, 0.35);
    const step = (height - base) / tiers;
    const spread = height * random.range(0.16, 0.22);
    for (let tier = 0; tier < tiers; tier++) {
        const y = base + tier * step;
        const radius = spread * (1 - tier / (tiers + 0.6));
        mesh.cylinder('foliageDark', [0, 0], radius, [y, y + step * 1.5], {
            topRadius: radius * 0.12,
            segments: 8,
        });
    }
};

/** A dead trunk, bark grey and peeling, snapped off at the top, a couple of bare limbs still reaching out. */
const drawDead = (context: ChunkContext, { height, girth }: TreeOptions): void => {
    const { mesh, random } = context;
    const top = height * random.range(0.45, 0.8);
    const lean: Vec2 = [random.range(-0.4, 0.4), random.range(-0.4, 0.4)];
    mesh.taperedTube('deadwood', [0, -0.3, 0], [lean[0], top, lean[1]], [girth, girth * 0.5], 6);
    addRoots(context, girth, 'deadwood');
    for (let limb = random.integer(1, 3); limb > 0; limb--) {
        const y = top * random.range(0.5, 0.92);
        const t = y / top;
        const from: Vec3 = [lean[0] * t, y, lean[1] * t];
        const angle = random.range(0, Math.PI * 2);
        const reach = random.range(0.9, 2.2);
        const to: Vec3 = [
            from[0] + Math.cos(angle) * reach,
            y + reach * random.range(0.2, 0.8),
            from[2] + Math.sin(angle) * reach,
        ];
        mesh.taperedTube('deadwood', from, to, [girth * 0.35, 0.02], 4);
    }
};

const treeDrawers = { broadleaf: drawBroadleaf, conifer: drawConifer, dead: drawDead } as const;

/** A tree standing on the ground, its trunk the only thing in the way. */
export const addTree = (context: ChunkContext, placement: PropPlacement, options: TreeOptions): void =>
    context.withFrame(placement, () => {
        treeDrawers[options.kind](context, options);
        context.addCircleCollider([0, 0], options.girth + 0.05);
    });

/** A fallen trunk lying along x, `length` long, mossed over, its broken end splintered. */
export const addFallenLog = (context: ChunkContext, placement: PropPlacement, length: number, girth = 0.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const material: MaterialKey = random.chance(0.5) ? 'bark' : 'deadwood';
        mesh.taperedTube(material, [-half, girth * 0.8, 0], [half, girth * 0.55, 0], [girth, girth * 0.7], 7);
        for (let splinter = 0; splinter < 3; splinter++) {
            const z = random.range(-girth, girth) * 0.6;
            mesh.taperedTube(
                material,
                [half - 0.05, girth * 0.55 + z * 0.3, z],
                [half + random.range(0.15, 0.4), girth * 0.6 + z * 0.5, z * 1.2],
                [girth * 0.25, 0.01],
                4,
            );
        }
        mesh.ellipsoid(
            'fern',
            [random.range(-half, half) * 0.5, girth * 1.5, 0],
            [half * 0.4, 0.05, girth * 0.8],
            [0, 1, 0],
            0,
            6,
        );
        context.addSegmentCollider([-half, 0], [half, 0], girth);
    });

/** A sawn stump, its rings gone grey. */
export const addStump = (context: ChunkContext, placement: PropPlacement, girth = 0.32): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(0.25, 0.6);
        mesh.cylinder('bark', [0, 0], girth, [-0.2, height], { topRadius: girth * 0.92, segments: 8 });
        mesh.disc('deadwood', [0, 0], [girth * 0.9, girth * 0.9], height + 0.005);
        addRoots(context, girth, 'bark');
        context.addCircleCollider([0, 0], girth);
    });

/** A clump of ferns, fronds arching out from the middle. Nothing to stop anyone walking through. */
export const addFern = (context: ChunkContext, placement: PropPlacement, size = 0.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const fronds = random.integer(4, 6);
        const start = random.range(0, Math.PI * 2);
        for (let frond = 0; frond < fronds; frond++) {
            const angle = start + (frond / fronds) * Math.PI * 2;
            const length = size * random.range(0.7, 1.1);
            const up: Vec3 = [Math.cos(angle) * 0.85, 0.55, Math.sin(angle) * 0.85];
            mesh.ellipsoid(
                'fern',
                [up[0] * length * 0.5, up[1] * length * 0.5, up[2] * length * 0.5],
                [length * 0.16, length * 0.5, 0.01],
                up,
                Math.PI / 2,
                5,
            );
        }
    });

/** A few pale toadstools in the leaf litter. */
export const addToadstools = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let stool = random.integer(2, 5); stool > 0; stool--) {
            const [x, z] = [random.range(-0.25, 0.25), random.range(-0.25, 0.25)];
            const height = random.range(0.05, 0.14);
            mesh.cylinder('plasticWhite', [x, z], 0.012, [-0.02, height], { segments: 5 });
            const cap = random.range(0.03, 0.06);
            mesh.ellipsoid('toadstool', [x, height, z], [cap, cap * 0.5, cap], [0, 1, 0], 0, 6);
        }
    });

/** A boulder half sunk into the ground and green with moss. */
export const addBoulder = (context: ChunkContext, position: Vec2, radius: number): void => {
    const ground = context.groundHeight(position);
    addFloatingRock(context, [position[0], ground + radius * 0.25, position[1]], radius, 'mossStone');
    context.addCircleCollider(position, radius * 0.9);
};

/** A waymarker post with a painted band near its top, the way a path is marked through the woods. */
export const addWaymarker = (context: ChunkContext, placement: PropPlacement, band: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(1, 1.3);
        mesh.box('deadwood', [-0.06, -0.2, -0.06], [0.06, height, 0.06]);
        mesh.box(band, [-0.065, height - 0.24, -0.065], [0.065, height - 0.12, 0.065]);
        context.addCircleCollider([0, 0], 0.09);
    });

/**
 * A storm lantern hanging from a hook at `hook`, lit by someone who did not stay. Its light is small and
 * warm; it shows the trunks around it and nothing beyond.
 */
export const addHangingLantern = (context: ChunkContext, hook: Vec3, lit: boolean): void => {
    const { mesh } = context;
    const [x, y, z] = hook;
    const body = y - 0.42;
    mesh.tube('metalDark', [x, y, z], [x, body + 0.2, z], 0.004, 4);
    mesh.cylinder('metalRust', [x, z], 0.09, [body - 0.14, body - 0.11], { segments: 8 });
    mesh.cylinder('metalRust', [x, z], 0.07, [body + 0.11, body + 0.17], { segments: 8, topRadius: 0.02 });
    for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
        mesh.tube(
            'metalRust',
            [x + dx * 0.075, body - 0.11, z + dz * 0.075],
            [x + dx * 0.07, body + 0.11, z + dz * 0.07],
            0.005,
            3,
        );
    }
    if (!lit) {
        mesh.cylinder('glass', [x, z], 0.06, [body - 0.11, body + 0.11], { segments: 8 });
        return;
    }
    addGlow(
        context,
        'bulbWarm',
        { behavior: { kind: 'flicker' }, lightPosition: [x, body - 0.1, z], candela: 3 },
        (slot) => mesh.cylinder(slot, [x, z], 0.045, [body - 0.08, body + 0.06], { segments: 8 }),
    );
};

/**
 * A hunter's high seat: a timber box on four tall legs with a ladder up to it, looking out over a ride
 * no one hunts any more. Faces +z.
 */
export const addHighSeat = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [floor, half] = [random.range(2.6, 3.4), 0.6];
        for (const [x, z] of [
            [-half, -half],
            [half, -half],
            [-half, half],
            [half, half],
        ] as Vec2[]) {
            const splay = 1.18;
            mesh.taperedTube('deadwood', [x * splay, -0.2, z * splay], [x, floor + 1.1, z], [0.06, 0.05], 5);
        }
        mesh.box('fairFence', [-half - 0.05, floor, -half - 0.05], [half + 0.05, floor + 0.06, half + 0.05]);
        for (const z of [-half, half])
            mesh.box('fairFence', [-half - 0.05, floor + 0.06, z - 0.02], [half + 0.05, floor + 0.9, z + 0.02]);
        mesh.box('fairFence', [-half - 0.05, floor + 0.06, -half], [-half - 0.01, floor + 0.9, half]);
        mesh.box('fairFence', [half + 0.01, floor + 0.06, -half], [half + 0.05, floor + 0.9, half]);
        mesh.prism(
            'fairFence',
            [
                [-half - 0.25, -half - 0.25],
                [half + 0.25, -half - 0.25],
                [half + 0.25, half + 0.35],
                [-half - 0.25, half + 0.35],
            ],
            [floor + 1.6, floor + 1.66],
        );
        const foot = half + 1.2;
        for (const x of [-0.25, 0.25]) mesh.tube('deadwood', [x, 0, foot], [x, floor, half + 0.05], 0.035, 5);
        for (let rung = 1; rung * 0.35 < floor; rung++) {
            const t = (rung * 0.35) / floor;
            const z = foot + (half + 0.05 - foot) * t;
            mesh.tube('deadwood', [-0.25, rung * 0.35, z], [0.25, rung * 0.35, z], 0.022, 4);
        }
        for (const [x, z] of [
            [-half * 1.18, -half * 1.18],
            [half * 1.18, -half * 1.18],
            [-half * 1.18, half * 1.18],
            [half * 1.18, half * 1.18],
        ] as Vec2[])
            context.addCircleCollider([x, z], 0.08);
    });
