import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { stud, thinRing } from '../elements/fixings';
import type { MeshBatcher } from '../MeshBatcher';

/** Where a pole's wires hang from, in chunk space, so the next pole can string them on. */
export type WireAnchors = Vec3[];

/** A ribbed porcelain insulator standing on `base`. */
const addInsulator = (mesh: MeshBatcher, base: Vec3): void =>
    mesh.lathe(
        'plasticWhite',
        base,
        [
            [0, 0],
            [0.02, 0],
            [0.02, 0.02],
            [0.06, 0.035],
            [0.03, 0.05],
            [0.055, 0.07],
            [0.028, 0.085],
            [0.045, 0.1],
            [0.025, 0.115],
            [0.03, 0.14],
            [0, 0.15],
        ],
        10,
    );

/** A pole's crossarm bolts, bands, steel straps, earth wire, number plate and stay for a pole `height` tall with its arm at `arm`. */
const detailUtilityPole = (context: ChunkContext, height: number, arm: number, reach: number): void => {
    const { mesh } = context;
    for (const x of [-0.13, 0.13])
        mesh.cylinder('chrome', [x, -0.11], 0.012, [arm - 0.06, arm + 0.06], { segments: 5 });
    for (const y of [arm - 0.3, arm - 0.9, 1.0, 3.5]) {
        const radius = 0.17 - (0.07 * y) / height;
        thinRing(mesh, 'metalDark', [0, y, 0], radius + 0.008, 'y');
    }
    mesh.tube('metalRust', [0.15, 0.2, 0.12], [0.1, height - 0.2, 0.1], 0.006, 3);
    mesh.box('plasticWhite', [-0.05, 1.6, 0.155], [0.05, 1.7, 0.163]);
    mesh.box('darkPaint', [-0.03, 1.63, 0.163], [0.03, 1.67, 0.165]);
    mesh.cylinder('metalDark', [0, 0], 0.19, [-0.05, 0.1], { topRadius: 0.17, segments: 12 });
    for (const side of [-1, 1]) {
        mesh.cylinder('metalDark', [side * reach, 0], 0.014, [arm - 0.08, arm + 0.07], { segments: 5 });
        stud(mesh, 'metalDark', [side * (reach * 0.6), arm - 0.04, 0], 0.04);
        stud(mesh, 'metalDark', [side * (reach - 0.04), arm + 0.0, 0.07], 0.0192);
    }
};

/** Steel climbing steps up a pole tapering from 0.17 to 0.1 m over `height`, stopping short of `arm`. */
const addPoleSteps = (mesh: MeshBatcher, height: number, arm: number): void => {
    for (let y = 2.2, step = 0; y < arm - 0.4; y += 0.42, step++) {
        const radius = 0.17 - (0.07 * y) / height;
        const angle = step % 2 ? Math.PI * 0.25 : Math.PI * 0.75;
        const [cx, cz] = [Math.cos(angle), Math.sin(angle)];
        mesh.tube('metalDark', [cx * radius, y, cz * radius], [cx * (radius + 0.2), y, cz * (radius + 0.2)], 0.012, 5);
    }
};

/** A finned transformer drum strapped to the pole's +z side, its top at `y`. */
const addTransformer = (mesh: MeshBatcher, y: number): void => {
    mesh.box('metalDark', [-0.08, y - 0.15, 0.1], [0.08, y + 0.6, 0.16]);
    mesh.cylinder('metalPaint', [0, 0.38], 0.24, [y - 0.4, y + 0.35], { segments: 16 });
    mesh.lathe('metalPaint', [0, y + 0.35, 0.38], transformerLid, 16);
    for (let fin = 0; fin < 6; fin++) {
        const angle = Math.PI * 0.2 + (fin / 5) * Math.PI * 0.6;
        const center: Vec3 = [Math.cos(angle) * 0.27, y - 0.05, 0.38 + Math.sin(angle) * 0.27];
        mesh.orientedBox('metalPaint', center, [0.08, 0.6, 0.012], [0, -angle + Math.PI / 2, 0]);
    }
    for (const x of [-0.12, 0.12]) addInsulator(mesh, [x, y + 0.42, 0.38]);
    for (const band of [y - 0.3, y + 0.2]) thinRing(mesh, 'metalDark', [0, band, 0.38], 0.245, 'y');
    mesh.box('plasticWhite', [-0.06, y - 0.25, 0.62], [0.06, y - 0.15, 0.625]);
    mesh.cylinder('metalDark', [0, 0.38], 0.03, [y - 0.45, y - 0.4], { segments: 6 });
    mesh.tube('rubber', [0.12, y + 0.55, 0.38], [0.2, y + 0.9, 0.2], 0.01, 3);
    mesh.tube('rubber', [-0.12, y + 0.55, 0.38], [-0.2, y + 0.9, 0.2], 0.01, 3);
};

const poleCap: Vec2[] = [
    [0.1, 0],
    [0.11, 0.02],
    [0.06, 0.08],
    [0, 0.09],
];

const transformerLid: Vec2[] = [
    [0.25, 0],
    [0.25, 0.03],
    [0.18, 0.08],
    [0, 0.09],
];

/**
 * A tapered concrete utility pole with a braced crossarm along x, insulators, climbing steps and,
 * now and then, a transformer. Returns the tips of its insulators.
 */
export const addUtilityPole = (context: ChunkContext, placement: PropPlacement, height = 8): WireAnchors => {
    const anchors: WireAnchors = [];
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        // Concrete, old timber or a steel mast; a long arm or a short one.
        const material: MaterialKey = random.pick(['concrete', 'concrete', 'deadwood', 'metalDark'] as const);
        const reach = random.range(0.9, 1.25);
        mesh.cylinder(material, [0, 0], 0.17, [0, height], { topRadius: 0.1, segments: 12 });
        mesh.lathe(material, [0, height, 0], poleCap, 12);
        const arm = height - random.range(0.45, 0.7);
        mesh.roundedBox('metalDark', [-reach, arm - 0.06, -0.05], [reach, arm + 0.06, 0.07], 0.01, 1);
        for (const side of [-1, 1])
            mesh.tube('metalDark', [side * reach * 0.6, arm - 0.04, 0], [0, arm - 0.6, 0], 0.018, 6);
        mesh.box('metalDark', [-0.13, arm - 0.1, -0.13], [0.13, arm + 0.1, -0.1]);
        mesh.box('metalDark', [-0.04, height - 0.1, -0.02], [0.04, height + 0.05, 0.12]);
        for (const [x, y, z] of [
            [-(reach - 0.15), arm + 0.06, 0],
            [0, height + 0.05, 0.05],
            [reach - 0.15, arm + 0.06, 0],
        ] as Vec3[]) {
            addInsulator(mesh, [x, y, z]);
            anchors.push(mesh.toChunk([x, y + 0.14, z]));
        }
        if (random.chance(0.7)) addPoleSteps(mesh, height, arm);
        if (random.chance(0.35)) {
            const low = arm - 1.1;
            mesh.roundedBox('metalDark', [-0.6, low - 0.05, -0.04], [0.6, low + 0.05, 0.06], 0.01, 1);
            for (const x of [-0.45, 0.45]) addInsulator(mesh, [x, low + 0.05, 0]);
        }
        if (random.chance(0.3)) {
            // A cut wire left hanging from the crossarm's end.
            const [x, drop] = [random.pick([-1, 1]) * (reach - 0.15), random.range(0.8, 2.2)];
            mesh.tube('rubber', [x, arm + 0.1, 0], [x + random.range(-0.1, 0.1), arm + 0.1 - drop, 0.05], 0.012, 4);
        }
        if (random.chance(0.25)) {
            // A grey junction box bolted low on the -z side, its door ajar.
            const y = random.range(1.2, 1.8);
            mesh.box('metalPaint', [-0.18, y, -0.3], [0.18, y + 0.45, -0.14]);
            if (random.chance(0.5))
                mesh.orientedBox(
                    'metalPaint',
                    [0.28, y + 0.22, -0.42],
                    [0.02, 0.42, 0.3],
                    [0, random.range(0.7, 1.4), 0],
                );
        }
        const notice = random.range(2.3, 3.1);
        mesh.box(
            random.pick(['plasticYellow', 'plasticWhite', 'plasticRed', 'signOrange'] as const),
            [-0.06, notice, 0.14],
            [0.06, notice + 0.25, 0.16],
            ['n'],
        );
        if (random.chance(0.35)) addTransformer(mesh, arm - 1.5);
        detailUtilityPole(context, height, arm, reach);
        context.addCircleCollider([0, 0], 0.2);
    });
    return anchors;
};

/** Wires between two poles' anchors, sagging by `sag` metres in the middle. */
export const addWires = (context: ChunkContext, from: WireAnchors, to: WireAnchors, sag = 0.7): void => {
    const pieces = context.mesh.segments(14, 6);
    for (let wire = 0; wire < Math.min(from.length, to.length); wire++) {
        const [a, b] = [from[wire], to[wire]];
        const at = (t: number): Vec3 => [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
            a[2] + (b[2] - a[2]) * t,
        ];
        for (let piece = 0; piece < pieces; piece++)
            context.mesh.tube('rubber', at(piece / pieces), at((piece + 1) / pieces), 0.012, 4);
    }
};

/** Panels stood on edge in a steel rack, leaning together the way they were left to cure. */
const drawPanelRack = (context: ChunkContext, material: MaterialKey, length: number): void => {
    const { mesh, random } = context;
    const panels = random.integer(3, 6);
    const lean = random.range(0.06, 0.14);
    const gap = 0.2;
    const span = panels * gap;
    for (let panel = 0; panel < panels; panel++) {
        const x = -span / 2 + panel * gap + gap / 2;
        mesh.orientedBox(material, [x + lean * 0.4, 0.75, 0], [0.12, 1.5, length], [0, 0, -lean], 0.015);
    }
    for (const z of [-length * 0.4, length * 0.4]) {
        mesh.box('metalRust', [-span / 2 - 0.12, 0, z - 0.03], [span / 2 + 0.12, 0.05, z + 0.03]);
        for (const x of [-span / 2 - 0.1, span / 2 + 0.1])
            mesh.box('metalRust', [x - 0.03, 0, z - 0.03], [x + 0.03, 1.2, z + 0.03]);
    }
    context.addBoxCollider({ x0: -span / 2 - 0.25, z0: -length / 2 - 0.1, x1: span / 2 + 0.25, z1: length / 2 + 0.1 });
};

/**
 * Precast panels lying where they were dropped, one on another on bearers, rebar showing, or, now and then,
 * stood on edge in a rack. The top panel of a pile is a flat top to leave things on.
 */
export const addSlabPile = (context: ChunkContext, placement: PropPlacement, material?: MaterialKey) =>
    context.withFrame(placement, () => {
        const { random, mesh } = context;
        const stone: MaterialKey =
            material ?? random.pick(['panelConcrete', 'panelConcrete', 'concrete', 'sandstone'] as const);
        if (!material && random.chance(0.12)) {
            drawPanelRack(context, stone, random.range(1.4, 2.2));
            return;
        }
        const bearer: MaterialKey = random.pick(['teak', 'deadwood', 'deadwood', 'metalRust'] as const);
        const count = random.integer(1, 4);
        const [width, depth] = [random.range(1.8, 3.4), random.range(0.8, 1.5)];
        let y = -0.1;
        let top = { dx: 0, dz: 0, w: width };
        for (let level = 0; level < count; level++) {
            const [dx, dz] = [random.range(-0.25, 0.25), random.range(-0.15, 0.15)];
            const thickness = level ? random.range(0.12, 0.22) : random.range(0.22, 0.32);
            // Each panel sits a little turned on the one below, and now and then a corner has snapped off.
            mesh.withFrame({ position: [dx, dz], turns: 0, pose: { yaw: level ? random.range(-0.2, 0.2) : 0 } }, () => {
                const w = width * (level ? random.range(0.7, 1) : 1);
                top = { dx, dz, w };
                mesh.roundedBox(stone, [-w / 2, y, -depth / 2], [w / 2, y + thickness, depth / 2], 0.025, 1);
                if (random.chance(0.35)) {
                    const [sx, sz] = [random.pick([-1, 1]), random.pick([-1, 1])];
                    mesh.orientedBox(
                        stone,
                        [sx * (w / 2 + 0.12), 0.02, sz * (depth / 2 - 0.1)],
                        [0.3, 0.12, 0.22],
                        [random.range(-0.3, 0.3), random.range(0, Math.PI), random.range(-0.3, 0.3)],
                        0.02,
                    );
                }
                // Lifting loops cast into the edge, and the rebar sticking out of the ends.
                if (random.chance(0.3)) {
                    const sx = random.pick([-1, 1]);
                    mesh.torus('metalRust', [sx * (w / 2 - 0.02), y + thickness * 0.5, 0], 0.06, 0.01, { axis: 'x' });
                }
                for (let bar = 0; bar < 4; bar++) {
                    if (random.chance(0.15)) continue;

                    const z = -depth / 2 + 0.15 + bar * ((depth - 0.3) / 3);
                    const end = bar % 2 ? w / 2 : -w / 2;
                    const out = bar % 2 ? 1 : -1;
                    const bend = random.range(-0.12, 0.12);
                    mesh.tube(
                        'metalRust',
                        [end, y + thickness / 2, z],
                        [end + out * random.range(0.05, 0.3), y + thickness / 2 + bend, z + random.range(-0.06, 0.06)],
                        0.008,
                        4,
                    );
                }
            });
            y += thickness;
            if (level < count - 1) {
                const bearers = random.chance(0.3) ? 3 : 2;
                for (let index = 0; index < bearers; index++) {
                    const x = (index / (bearers - 1) - 0.5) * width * 0.6;
                    mesh.box(
                        bearer,
                        [dx + x - 0.05, y, dz - depth / 2 + 0.05],
                        [dx + x + 0.05, y + 0.08, dz + depth / 2 - 0.05],
                    );
                }
                y += 0.08;
            }
        }
        // The top panel, less its snapped corners and the yaw it settled with.
        context.addSurface(
            {
                x0: top.dx - top.w * 0.36,
                z0: top.dz - depth * 0.3,
                x1: top.dx + top.w * 0.36,
                z1: top.dz + depth * 0.3,
            },
            y,
            'table',
        );
        if (random.chance(0.3)) {
            // A panel dropped against the pile's long side, leaning on its edge.
            const lean = random.range(0.2, 0.4);
            mesh.orientedBox(
                stone,
                [0, 0.5, depth / 2 + 0.3],
                [width * 0.6, 0.9, 0.14],
                [-lean, random.range(-0.1, 0.1), 0],
                0.02,
            );
        }
        detailSlabPile(context, width, depth, y);
        context.addBoxCollider({
            x0: -width / 2 - 0.4,
            z0: -depth / 2 - 0.3,
            x1: width / 2 + 0.4,
            z1: depth / 2 + 0.3,
        });
    });

/** A slab pile's chain left on the ground, a tag board, chalk marks and the rubble at its foot. */
const detailSlabPile = (context: ChunkContext, width: number, depth: number, top: number): void => {
    context.withDetail('slabpile', () => {
        const { mesh, random } = context;
        thinRing(mesh, 'metalRust', [width / 2 + 0.2, 0.012, depth / 2 + 0.1], 0.04, 'y');
        thinRing(mesh, 'metalRust', [width / 2 + 0.25, 0.012, depth / 2 + 0.16], 0.04, 'x');
        mesh.box('plasticYellow', [-width * 0.3, top - 0.003, -0.1], [-width * 0.3 + 0.2, top + 0.002, 0.1]);
        for (let chip = random.integer(2, 5); chip > 0; chip--)
            mesh.orientedBox(
                'concrete',
                [
                    random.range(-width / 2, width / 2),
                    0.02,
                    random.pick([-1, 1]) * (depth / 2 + random.range(0.05, 0.25)),
                ],
                [random.range(0.04, 0.1), random.range(0.03, 0.07), random.range(0.04, 0.09)],
                [random.range(-0.3, 0.3), random.range(0, Math.PI), random.range(-0.3, 0.3)],
            );
    });
};

/** Flutes cut into a column shaft: dark grooves running up it. */
const addFlutes = (mesh: MeshBatcher, material: MaterialKey, radius: number, heights: Vec2, flutes: number): void => {
    for (let flute = 0; flute < flutes; flute++) {
        const angle = (flute / flutes) * Math.PI * 2;
        mesh.orientedBox(
            material,
            [Math.cos(angle) * radius, (heights[0] + heights[1]) / 2, Math.sin(angle) * radius],
            [0.03, heights[1] - heights[0], 0.05],
            [0, -angle, 0],
        );
    }
};

/** A broken fluted column: a moulded base, a drum or two of shaft, and maybe its fallen capital nearby. */
export const addColumnStump = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; radius?: number; material?: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const radius = options.radius ?? 0.4;
        const material = options.material ?? 'sandstone';
        // A square plinth or a round one, a moulded ring or none, flutes deep, shallow or worn away.
        const flutes = random.pick([0, 8, 12, 16, 16] as const);
        if (random.chance(0.7))
            mesh.roundedBox(
                material,
                [-radius - 0.15, -0.4, -radius - 0.15],
                [radius + 0.15, 0.2, radius + 0.15],
                0.03,
                1,
            );
        else mesh.cylinder(material, [0, 0], radius + 0.2, [-0.4, 0.2], { segments: 12 });
        if (random.chance(0.8)) mesh.torus(material, [0, 0.27, 0], radius + 0.02, 0.07, { axis: 'y' });
        const top = options.height;
        const drums = Math.max(1, Math.round((top - 0.3) / 0.9));
        for (let drum = 0; drum < drums; drum++) {
            const [y0, y1] = [0.3 + ((top - 0.3) * drum) / drums, 0.3 + ((top - 0.3) * (drum + 1)) / drums];
            mesh.cylinder(material, [0, 0], radius, [y0 + 0.005, y1 - 0.005], {
                segments: 24,
                capped: drum === drums - 1,
            });
            if (flutes) addFlutes(mesh, material, radius - 0.005, [y0 + 0.02, y1 - 0.02], flutes);
        }
        for (let chip = random.integer(1, 5); chip > 0; chip--) {
            const angle = random.range(0, Math.PI * 2);
            const r = random.range(0, radius * 0.6);
            mesh.orientedBox(
                material,
                [Math.cos(angle) * r, top + random.range(0.02, 0.1), Math.sin(angle) * r],
                [random.range(0.2, 0.4), random.range(0.08, 0.2), random.range(0.2, 0.35)],
                [random.range(-0.3, 0.3), random.range(0, Math.PI), random.range(-0.3, 0.3)],
            );
        }
        // The capital, if it fell, lies where it stays inside the chunk, never across its border.
        const start = random.range(0, Math.PI * 2);
        const angle = [0, 1, 2, 3]
            .map((quarter) => start + (quarter * Math.PI) / 2)
            .find((each) => {
                const [x, , z] = mesh.toChunk([Math.cos(each) * 1.4, 0, Math.sin(each) * 1.4]);
                return Math.min(x, z, context.size - x, context.size - z) > 0.7;
            });
        if (random.chance(0.5) && angle !== undefined) {
            const [x, z] = [Math.cos(angle) * 1.4, Math.sin(angle) * 1.4];
            const tip = random.range(-0.25, 0.25);
            mesh.orientedBox(material, [x, 0.1, z], [0.95, 0.2, 0.95], [tip, angle, 0], 0.02);
            mesh.lathe(
                material,
                [x, -0.15, z],
                [
                    [0, 0],
                    [0.42, 0],
                    [0.42, 0.06],
                    [0.36, 0.14],
                    [0.3, 0.18],
                    [0, 0.18],
                ],
                20,
            );
        }
        thinRing(mesh, material, [0, 0.34, 0], radius + 0.01, 'y');
        mesh.cylinder(material, [0, 0], radius + 0.04, [0.2, 0.27], { segments: 20 });
        for (let drum = 1; drum < drums; drum++)
            thinRing(mesh, material, [0, 0.3 + ((top - 0.3) * drum) / drums, 0], radius + 0.003, 'y');
        context.withDetail(
            'columnstump',
            () => {
                const { random: detail } = context;
                for (let crack = detail.integer(2, 4); crack > 0; crack--) {
                    const [angle, y] = [detail.range(0, Math.PI * 2), detail.range(0.4, Math.max(0.5, top - 0.2))];
                    mesh.orientedBox(
                        'darkPaint',
                        [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
                        [0.012, detail.range(0.15, 0.4), 0.01],
                        [0, -angle, detail.range(-0.4, 0.4)],
                    );
                }
            },
            true,
        );
        context.addCircleCollider([0, 0], radius + 0.15);
    });

/** A rusted swing set along x: two A-frames, a top bar, hanging chains and seats, one swing wrapped round. */
export const addSwingSet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = random.range(1.35, 1.8);
        const top = random.range(2.1, 2.5);
        const frame: MaterialKey = random.pick(['metalRust', 'metalRust', 'metalPaint', 'metalDark'] as const);
        for (const x of [-half, half]) {
            for (const z of [-0.8, 0.8]) {
                mesh.tube(frame, [x, 0, z], [x, top, 0], 0.035, 8);
                mesh.cylinder('concrete', [x, z], 0.08, [-0.05, 0.04], { segments: 8 });
            }
            mesh.tube(frame, [x, 0.9, -0.48], [x, 0.9, 0.48], 0.022, 6);
            mesh.sphere(frame, [x, top, 0], 0.06, 8);
            context.addCircleCollider([x, -0.8], 0.1);
            context.addCircleCollider([x, 0.8], 0.1);
        }
        mesh.tube(frame, [-half, top, 0], [half, top, 0], 0.045, 10);
        const stations = random.pick([[-0.7, 0.7], [-0.7, 0.7], [-1, 0, 1], [-0.9, 0.3], [0], [-0.5, 0.5, 1.1]]);
        for (const x of stations) {
            const swing = random.range(-0.2, 0.2);
            const seat = random.chance(0.2) ? 1.6 : random.range(0.4, 0.6);
            if (random.chance(0.15)) {
                // The seat is gone: one chain left, hanging bare.
                mesh.tube('metalDark', [x, top - 0.06, 0], [x + swing * 0.3, top - 1.1, swing], 0.006, 4);
                continue;
            }
            const kind = random.weighted({ sling: 3, plank: 1.5, tyre: 1, cradle: 0.7 });
            const apart = kind === 'tyre' ? 0.04 : 0.2;
            for (const dx of kind === 'tyre' ? [0] : [-apart, apart]) {
                mesh.torus('metalDark', [x + dx, top - 0.06, 0], 0.035, 0.008, { axis: 'z' });
                const links = Math.round((top - seat) / 0.06);
                for (let link = 0; link < links; link += 2) {
                    const t = link / links;
                    const point: Vec3 = [x + dx, top - 0.08 - t * (top - 0.08 - seat), swing * t];
                    mesh.tube('metalDark', point, [x + dx, point[1] - 0.06, swing * (t + 1 / links)], 0.006, 4);
                }
            }
            if (kind === 'tyre') {
                mesh.torus('rubber', [x, seat + 0.1, swing], 0.24, 0.07, { axis: 'z' });
                continue;
            }
            if (kind === 'plank') {
                mesh.orientedBox('teak', [x, seat, swing], [0.5, 0.035, 0.2], [0, 0, 0], 0.008);
                continue;
            }
            const shape: Vec2[] =
                kind === 'cradle'
                    ? [
                          [swing - 0.12, seat + 0.12],
                          [swing - 0.1, seat - 0.02],
                          [swing + 0.1, seat - 0.02],
                          [swing + 0.12, seat + 0.12],
                          [swing + 0.1, seat + 0.14],
                          [swing - 0.1, seat + 0.14],
                      ]
                    : [
                          [swing - 0.1, seat - 0.02],
                          [swing + 0.1, seat - 0.02],
                          [swing + 0.11, seat + 0.03],
                          [swing, seat + 0.0],
                          [swing - 0.11, seat + 0.03],
                      ];
            mesh.extrudeSide('rubber', shape, [x - 0.24, x + 0.24], 0.01);
        }
        detailSwingSet(context, half, top, frame);
    });

/** A swing set's apex brackets, cross-braces, footplates and the hanger eyes the chains hang from. */
const detailSwingSet = (context: ChunkContext, half: number, top: number, frame: MaterialKey): void => {
    const { mesh } = context;
    for (const x of [-half, half]) {
        mesh.cylinder('metalDark', [x, 0], 0.07, [top - 0.1, top + 0.01], { topRadius: 0.06, segments: 8 });
        for (const z of [-0.8, 0.8]) mesh.cylinder(frame, [x, z], 0.045, [0, 0.1], { topRadius: 0.037, segments: 6 });
        mesh.tube(frame, [x, 0.3, -0.62], [x, 1.2, 0.2], 0.01, 3);
        mesh.tube(frame, [x, 0.3, 0.62], [x, 1.2, -0.2], 0.01, 3);
    }
    context.withDetail(
        'swingset',
        () => {
            for (const x of [-half, half])
                for (const z of [-0.8, 0.8])
                    for (const dx of [-0.07, 0.07])
                        mesh.cylinder('metalDark', [x + dx, z], 0.012, [0.0, 0.05], { segments: 5 });
        },
        true,
    );
};

/**
 * A ruined wall between two points (axis-aligned) in blocks of uneven height, as if it had crumbled,
 * with loose stones on its broken top and at its foot. Collides along its length.
 */
export const addWallFragment = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    options: { height: number; thickness?: number; material?: MaterialKey },
): void => {
    const { random, mesh } = context;
    const material = options.material ?? 'sandstone';
    const half = (options.thickness ?? 0.5) / 2;
    const alongX = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]);
    const [start, end] = alongX
        ? [Math.min(from[0], to[0]), Math.max(from[0], to[0])]
        : [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
    const across = alongX ? from[1] : from[0];
    const point = (along: number, y: number, side: number): Vec3 =>
        alongX ? [along, y, across + side] : [across + side, y, along];
    let cursor = start;
    while (cursor < end - 0.05) {
        const next = Math.min(end, cursor + random.range(0.6, 1.4));
        const top = options.height * random.range(0.2, 1);
        const [a, b] = [point(cursor, -0.4, -half), point(next, top, half)];
        if (random.chance(0.2)) {
            // A leaning slab of the wall, settled off true.
            const [along, tilt] = [(cursor + next) / 2, random.range(-0.14, 0.14)];
            mesh.orientedBox(
                material,
                point(along, top / 2 - 0.2, 0),
                alongX ? [next - cursor, top + 0.4, half * 2] : [half * 2, top + 0.4, next - cursor],
                alongX ? [tilt, 0, 0] : [0, 0, tilt],
                0.03,
            );
        } else mesh.roundedBox(material, a, b, 0.03, 1);
        const blocks = random.integer(0, 3);
        for (let block = 0; block < blocks; block++) {
            const along = random.range(cursor + 0.1, next - 0.1);
            const size = random.range(0.15, 0.3);
            mesh.orientedBox(
                material,
                point(along, top + size * 0.35, random.range(-half * 0.6, half * 0.6)),
                [size * 1.4, size, size],
                [random.range(-0.2, 0.2), random.range(0, Math.PI), random.range(-0.25, 0.25)],
                0.02,
            );
        }
        if (random.chance(0.4)) {
            const size = random.range(0.15, 0.3);
            const side = (random.chance(0.5) ? 1 : -1) * (half + size * 0.8);
            mesh.orientedBox(
                material,
                point(random.range(cursor, next), size * 0.3, side),
                [size * 1.3, size, size],
                [random.range(-0.3, 0.3), random.range(0, Math.PI), random.range(-0.3, 0.3)],
                0.02,
            );
        }
        cursor = next;
    }
    context.addBoxCollider(
        alongX
            ? { x0: start, z0: across - half, x1: end, z1: across + half }
            : { x0: across - half, z0: start, x1: across + half, z1: end },
    );
};

/** A moulded architrave on both faces of a free-standing door frame `half` wide and `height` tall. */
const addArchitraves = (mesh: MeshBatcher, material: MaterialKey, half: number, height: number): void => {
    for (const [z0, z1] of [
        [0.08, 0.1],
        [-0.1, -0.08],
    ]) {
        mesh.roundedBox(material, [-half - 0.15, -0.05, z0], [-half, height + 0.15, z1], 0.008, 1);
        mesh.roundedBox(material, [half, -0.05, z0], [half + 0.15, height + 0.15, z1], 0.008, 1);
        mesh.roundedBox(material, [-half - 0.15, height, z0], [half + 0.15, height + 0.15, z1], 0.008, 1);
        const cornice: [Vec3, Vec3] = [
            [-half - 0.2, height + 0.15, z0 - 0.01],
            [half + 0.2, height + 0.2, z1 + 0.01],
        ];
        mesh.roundedBox(material, ...cornice, 0.01, 1);
    }
};

/** A door hanging open by `swing` radians from its hinge at the frame's -x jamb, with colliders along it. */
const addHangingDoor = (context: ChunkContext, material: MaterialKey, half: number, height: number): void => {
    const { mesh, random } = context;
    const swing = random.range(0.6, 1.8);
    const lean = random.range(-0.06, 0.06);
    const hinge: Vec2 = [-half, 0.04];
    const width = half * 2 - 0.04;
    const center: Vec3 = [
        hinge[0] + Math.cos(swing) * (width / 2),
        height / 2 - 0.08,
        hinge[1] + Math.sin(swing) * (width / 2),
    ];
    mesh.orientedBox(material, center, [width, height - 0.2, 0.04], [lean, -swing, 0], 0.01);
    // Panels pressed into a wooden door, or a glazed light in a painted one.
    if (material === 'teak' || random.chance(0.4)) {
        const inset: Vec3 = [
            hinge[0] + Math.cos(swing) * (width / 2) - Math.sin(swing) * 0.025,
            height * 0.68,
            hinge[1] + Math.sin(swing) * (width / 2) + Math.cos(swing) * 0.025,
        ];
        mesh.orientedBox('glass', inset, [width * 0.55, height * 0.28, 0.01], [lean, -swing, 0]);
    }
    for (const y of [0.3, height - 0.4]) mesh.box('metalDark', [-half - 0.01, y, 0], [-half + 0.02, y + 0.1, 0.06]);
    for (const t of [0.35, 0.65, 0.95]) {
        const reach = t * width;
        context.addCircleCollider([hinge[0] + Math.cos(swing) * reach, hinge[1] + Math.sin(swing) * reach], 0.06);
    }
};

/** A door frame's hinge knuckles on one jamb, a strike plate and latch on the other, and screws through the head. */
const detailLoneDoorframe = (context: ChunkContext, half: number, height: number): void => {
    const { mesh } = context;
    for (const y of [0.3, height * 0.5, height - 0.4])
        mesh.cylinder('metalDark', [-half - 0.005, 0.0], 0.012, [y, y + 0.1], { segments: 5 });
    mesh.box('brass', [half - 0.012, 0.95, -0.02], [half, 1.1, 0.02]);
    mesh.box('metalDark', [half - 0.02, 0.98, -0.01], [half, 1.0, 0.01]);
    mesh.box('chrome', [half - 0.006, 0.0, -0.08], [half, 0.03, 0.08]);
    mesh.box('doorFrame', [-half, -0.02, -0.07], [half, 0.0, 0.07]);
    context.withDetail(
        'doorframe',
        () => {
            for (const x of [-half * 0.5, half * 0.5]) stud(mesh, 'chrome', [x, height + 0.06, 0.082], 0.0128);
        },
        true,
    );
};

/**
 * A door frame standing on its own, leading from nowhere to nowhere: moulded architrave, a threshold and,
 * sometimes, its door still hanging off one hinge. You can walk through it.
 */
export const addLoneDoorframe = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, height] = [random.range(0.44, 0.56), random.range(2.0, 2.3)];
        const wood: MaterialKey = random.pick([
            'doorFrame',
            'doorFrame',
            'teak',
            'metalPaint',
            'plasticWhite',
        ] as const);
        for (const x of [-half - 0.1, half]) mesh.roundedBox(wood, [x, -0.3, -0.08], [x + 0.1, height, 0.08], 0.01, 1);
        mesh.roundedBox(wood, [-half - 0.1, height, -0.08], [half + 0.1, height + 0.12, 0.08], 0.01, 1);
        if (random.chance(0.8)) addArchitraves(mesh, wood, half, height);
        const sill: MaterialKey = random.pick(['doorFrame', 'concrete', 'metalDark'] as const);
        mesh.roundedBox(sill, [-half, -0.02, -0.1], [half, 0.02, 0.1], 0.01, 1);
        // A fanlight over the head, a number plate, a pair of hinges with nothing hung on them.
        if (random.chance(0.25)) mesh.box('glass', [-half, height + 0.02, -0.01], [half, height + 0.1, 0.01]);
        if (random.chance(0.3)) mesh.box('brass', [half + 0.12, 1.45, 0.1], [half + 0.2, 1.52, 0.105]);
        if (random.chance(0.4)) addHangingDoor(context, wood === 'plasticWhite' ? 'doorFrame' : wood, half, height);
        detailLoneDoorframe(context, half, height);
        context.addBoxCollider({ x0: -half - 0.1, z0: -0.08, x1: -half, z1: 0.08 });
        context.addBoxCollider({ x0: half, z0: -0.08, x1: half + 0.1, z1: 0.08 });
    });

/**
 * A tyre in section, `[radius, height]` round the middle of its section `radius` out and `half` either side:
 * flat sidewalls rolling over its shoulders into a flat tread, and the bead turned in round its hole.
 */
const tyreProfile = (radius: number, half: number): Vec2[] => [
    [radius - 0.06, -half * 0.7],
    [radius + 0.04, -half],
    [radius + 0.085, -half * 0.75],
    [radius + 0.095, -half * 0.4],
    [radius + 0.095, half * 0.4],
    [radius + 0.085, half * 0.75],
    [radius + 0.04, half],
    [radius - 0.06, half * 0.7],
    [radius - 0.075, 0],
    [radius - 0.06, -half * 0.7],
];

/** A tyre, or a short stack of them, lying flat, stood on its edge, filled with earth, or hung from a rope. */
export const addTyres = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        if (random.chance(0.3)) {
            const radius = random.range(0.28, 0.36);
            const hub = random.chance(0.4);
            context.withDetail('standing tyre', () =>
                // Stood on its edge: the lathe's upright turned to run along z, and a rusted wheel left in it.
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { pitch: Math.PI / 2 } },
                    () => {
                        mesh.lathe('rubber', [0, 0, 0], tyreProfile(radius, 0.1), 20);
                        if (hub) mesh.cylinder('metalRust', [0, 0], radius * 0.75, [-0.06, 0.06], { segments: 16 });
                    },
                    radius + 0.02,
                ),
            );
            context.addCircleCollider([0, 0], radius + 0.1);
            return;
        }
        const count = random.integer(1, 5);
        for (let tyre = 0; tyre < count; tyre++) {
            const [dx, dz] = tyre ? [random.range(-0.06, 0.06), random.range(-0.06, 0.06)] : [0, 0];
            const radius = random.range(0.26, 0.35);
            const y = 0.09 + tyre * 0.17;
            context.withDetail(`tyre ${tyre}`, () => mesh.lathe('rubber', [dx, y, dz], tyreProfile(radius, 0.09), 20));
        }
        const filled = random.chance(0.3);
        if (filled) {
            // A planter: earth in the hole and something green that took.
            const top = 0.09 + (count - 1) * 0.17;
            mesh.cylinder('forestFloor', [0, 0], 0.17, [top - 0.04, top + 0.05], { segments: 8 });
            if (random.chance(0.6)) mesh.ellipsoid('fern', [0, top + 0.14, 0], [0.12, 0.1, 0.12], [0, 1, 0], 0, 6);
        }
        context.addCircleCollider([0, 0], 0.42);
    });

/** What was in a trolley when it was let go, if anything. */
const fillTrolley = (context: ChunkContext): void => {
    const { mesh, random } = context;
    switch (random.weighted({ none: 3, box: 1.2, bag: 1.2, coat: 0.6 })) {
        case 'box':
            mesh.orientedBox('cardboard', [0, 0.45, -0.05], [0.4, 0.2, 0.34], [0, random.range(-0.3, 0.3), 0], 0.01);
            break;
        case 'bag':
            mesh.ellipsoid(
                random.pick(['plasticWhite', 'plasticRed', 'fabricDark'] as const),
                [0.02, 0.5, -0.08],
                [0.17, 0.2, 0.15],
                [0, 1, 0],
                0,
                6,
            );
            break;
        case 'coat':
            mesh.orientedBox(
                'fabricDark',
                [0, 0.5, -0.05],
                [0.5, 0.12, 0.4],
                [0.1, random.range(-0.4, 0.4), 0.15],
                0.04,
            );
            break;
        default:
            break;
    }
};

/** A trolley's base chassis rails, castor forks and hubs, coin lock on the handle, basket rim and a trolley-park tag. */
const detailTrolley = (context: ChunkContext, frame: MaterialKey, handle: MaterialKey): void => {
    const { mesh } = context;
    for (const x of [-0.28, 0.28]) {
        mesh.tube(frame, [x, 0.3, -0.45], [x, 0.3, 0.35], 0.011, 4);
        mesh.tube(frame, [x, 0.8, -0.45], [x, 0.8, 0.35], 0.011, 4);
        mesh.tube(frame, [x, 0.3, -0.45], [x * 0.9, 0.12, -0.4], 0.01, 4);
        mesh.tube(frame, [x, 0.3, 0.35], [x * 0.9, 0.12, 0.3], 0.01, 4);
    }
    for (const x of [-0.25, 0.25]) {
        mesh.tube(frame, [x, 0.3, -0.4], [x, 0.1, -0.4], 0.006, 3);
        mesh.tube(frame, [x, 0.3, 0.3], [x, 0.1, 0.3], 0.006, 3);
    }
    mesh.tube(frame, [-0.28, 0.8, 0.35], [0.28, 0.8, 0.35], 0.011, 4);
    mesh.box('plasticYellow', [-0.05, 0.88, -0.65], [0.05, 0.93, -0.58]);
    mesh.cylinder(handle, [-0.2, -0.62], 0.018, [0.88, 0.92], { segments: 6 });
    context.withDetail(
        'trolley',
        () => {
            for (const z of [-0.45, -0.15, 0.35]) mesh.tube(frame, [-0.28, 0.55, z], [0.28, 0.55, z], 0.004, 3);
            for (const [x, z] of [
                [-0.25, -0.4],
                [0.25, -0.4],
                [-0.25, 0.3],
                [0.25, 0.3],
            ] as Vec2[])
                mesh.cylinder('metalDark', [x, z], 0.012, [0.03, 0.07], { segments: 5 });
        },
        true,
    );
};

/** A supermarket trolley lying on its side in the grass, or standing where it was abandoned. */
export const addTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const onSide = random.chance(0.45);
        const frame: MaterialKey = random.pick(['chrome', 'chrome', 'metalRust', 'metalPaint'] as const);
        const handle: MaterialKey = random.pick(['metalDark', 'plasticRed', 'plasticYellow'] as const);
        const wires = random.integer(2, 4);
        const draw = (): void => {
            for (let rail = 0; rail < wires; rail++) {
                const y = 0.35 + rail * (0.4 / (wires - 1));
                mesh.tube(frame, [-0.28, y, -0.45], [-0.28, y, 0.35], 0.008, 4);
                mesh.tube(frame, [0.28, y, -0.45], [0.28, y, 0.35], 0.008, 4);
            }
            for (const z of [-0.45, -0.15, 0.35]) {
                mesh.tube(frame, [-0.28, 0.3, z], [-0.28, 0.78, z], 0.008, 4);
                mesh.tube(frame, [0.28, 0.3, z], [0.28, 0.78, z], 0.008, 4);
            }
            mesh.box(frame, [-0.28, 0.28, -0.45], [0.28, 0.3, 0.35], ['n']);
            mesh.tube(frame, [-0.28, 0.78, -0.45], [-0.28, 0.9, -0.62], 0.012, 4);
            mesh.tube(frame, [0.28, 0.78, -0.45], [0.28, 0.9, -0.62], 0.012, 4);
            mesh.tube(handle, [-0.28, 0.9, -0.62], [0.28, 0.9, -0.62], 0.014, 4);
            // The flap of a child seat folded up behind the handle, or a bent wheel.
            if (random.chance(0.3)) mesh.tube(frame, [-0.2, 0.55, -0.45], [0.2, 0.55, -0.45], 0.008, 4);
            for (const [x, z] of [
                [-0.25, -0.4],
                [0.25, -0.4],
                [-0.25, 0.3],
                [0.25, 0.3],
            ])
                mesh.cylinder('rubber', [x, z], 0.04, [0.02, 0.1], { segments: 6 });
            fillTrolley(context);
            detailTrolley(context, frame, handle);
        };
        if (onSide) {
            mesh.withFrame(
                { position: [0, 0.3], turns: 0, pose: { roll: Math.PI / 2, yaw: random.range(-0.2, 0.2) } },
                draw,
            );
            context.addBoxCollider({ x0: -1, z0: -0.7, x1: 0.1, z1: 0.45 });
        } else {
            draw();
            context.addBoxCollider({ x0: -0.3, z0: -0.65, x1: 0.3, z1: 0.4 });
        }
    });

/** The ways a chair left out can be made, each with the paints it came in. */
const lotChairStyles = {
    shell: { seat: ['plasticWhite', 'plasticRed', 'plasticYellow', 'plasticBeige'], legs: 'metalDark' },
    slat: { seat: ['teak', 'deadwood', 'plasticWhite'], legs: 'metalPaint' },
    tube: { seat: ['fairBlue', 'fabricDark', 'plasticRed', 'fairTeal'], legs: 'chrome' },
    folding: { seat: ['metalPaint', 'metalRust', 'fairBlue'], legs: 'metalDark' },
} as const satisfies Record<string, { seat: readonly MaterialKey[]; legs: MaterialKey }>;

/** One lot chair, nothing to sit on it: the seat's top is at 0.46, the back rising from its rear edge. */
const drawLotChair = (context: ChunkContext, style: keyof typeof lotChairStyles): void => {
    const { mesh, random } = context;
    const { seat: seats, legs } = lotChairStyles[style];
    const material: MaterialKey = random.pick(seats);
    const [width, depth] = [random.range(0.38, 0.46), random.range(0.38, 0.46)];
    const [hx, hz] = [width / 2, depth / 2];
    const back = random.range(0.42, 0.55);
    if (style === 'slat') {
        for (let slat = 0; slat < 4; slat++) {
            const z = -hz + slat * (depth / 4);
            mesh.box(material, [-hx, 0.43, z], [hx, 0.46, z + depth / 4 - 0.015]);
        }
        for (const y of [0.64, 0.78, 0.9]) mesh.box(material, [-hx, y, hz - 0.03], [hx, y + 0.07, hz]);
    } else if (style === 'shell') {
        mesh.roundedBox(material, [-hx, 0.43, -hz], [hx, 0.46, hz], 0.012, 1);
        mesh.roundedBox(material, [-hx, 0.46, hz - 0.03], [hx, 0.46 + back, hz], 0.02, 1);
    } else if (style === 'tube') {
        mesh.box(material, [-hx, 0.43, -hz], [hx, 0.46, hz]);
        mesh.tube(legs, [-hx + 0.02, 0.46, hz], [-hx + 0.02, 0.46 + back, hz], 0.012, 4);
        mesh.tube(legs, [hx - 0.02, 0.46, hz], [hx - 0.02, 0.46 + back, hz], 0.012, 4);
        mesh.tube(legs, [-hx + 0.02, 0.46 + back, hz], [hx - 0.02, 0.46 + back, hz], 0.012, 4);
        mesh.box(material, [-hx, 0.46 + back * 0.4, hz - 0.015], [hx, 0.46 + back * 0.85, hz]);
    } else {
        mesh.box(material, [-hx, 0.43, -hz], [hx, 0.455, hz]);
        mesh.box(material, [-hx, 0.455, hz - 0.02], [hx, 0.455 + back * 0.8, hz]);
    }
    const legPoints: Vec2[] = [
        [-hx + 0.02, -hz + 0.02],
        [hx - 0.02, -hz + 0.02],
        [-hx + 0.02, hz - 0.02],
        [hx - 0.02, hz - 0.02],
    ];
    for (const [x, z] of legPoints) mesh.tube(legs, [x, 0, z], [x, 0.43, z], 0.012, 4);
    if (random.chance(0.4)) mesh.tube(legs, [-hx + 0.02, 0.2, 0], [hx - 0.02, 0.2, 0], 0.008, 4);
    for (const [x, z] of legPoints) mesh.cylinder('rubber', [x, z], 0.014, [0, 0.015], { segments: 5 });
    for (const x of [-hx + 0.02, hx - 0.02]) mesh.tube(legs, [x, 0.12, -hz + 0.02], [x, 0.12, hz - 0.02], 0.006, 3);
    for (const [x, z] of [
        [-hx + 0.05, -hz + 0.05],
        [hx - 0.05, -hz + 0.05],
        [-hx + 0.05, hz - 0.05],
        [hx - 0.05, hz - 0.05],
    ] as Vec2[])
        mesh.box('metalDark', [x - 0.02, 0.4, z - 0.02], [x + 0.02, 0.43, z + 0.02]);
    context.addSurface(
        { x0: -hx + 0.03, z0: -hz + 0.03, x1: hx - 0.03, z1: hz - 0.1 },
        style === 'folding' ? 0.455 : 0.46,
        'seat',
    );
};

/** A plastic, steel or wooden chair left out in the lot, upright, tipped on its back or turned to nothing. No seat to take. */
export const addLotChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.pick(Object.keys(lotChairStyles) as (keyof typeof lotChairStyles)[]);
        const fallen = random.chance(0.3);
        if (fallen) {
            context.withoutSeats(() =>
                mesh.withFrame(
                    {
                        position: [0, 0.23],
                        turns: 0,
                        pose: random.chance(0.6) ? { pitch: -Math.PI / 2 } : { roll: Math.PI / 2 },
                    },
                    () => drawLotChair(context, style),
                ),
            );
        } else {
            drawLotChair(context, style);
            // Now and then a second, stacked on it, a little off.
            if (random.chance(0.2))
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw: random.range(-0.3, 0.3) } }, () =>
                    mesh.box('plasticWhite', [-0.2, 0.47, -0.2], [0.2, 0.5, 0.15]),
                );
        }
        context.addCircleCollider([0, 0], fallen ? 0.45 : 0.3);
    });

/** An oil drum: upright with its lid on or off, a burnt-out fire in it, rolled on its side, or a short barrel. */
export const addDrum = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const material: MaterialKey = random.pick([
            'metalRust',
            'metalPaint',
            'metalDark',
            'fairBlue',
            'plasticRed',
            'signOrange',
        ] as const);
        const height = random.chance(0.25) ? random.range(0.55, 0.7) : random.range(0.85, 0.95);
        if (random.chance(0.3)) {
            mesh.withFrame({ position: [0, 0.29], turns: 0, pose: { roll: Math.PI / 2 } }, () =>
                mesh.cylinder(material, [0, 0], 0.29, [-height / 2, height / 2], { segments: 12 }),
            );
            context.withDetail('fallen drum', () =>
                mesh.withFrame({ position: [0, 0.29], turns: 0, pose: { roll: Math.PI / 2 } }, () => {
                    for (const y of [-0.22, 0.2, 0.48, -0.5])
                        mesh.cylinder(material, [0, 0], 0.299, [y * height - 0.012, y * height + 0.012], {
                            segments: 18,
                        });
                    mesh.cylinder('metalDark', [0, 0], 0.27, [height / 2, height / 2 + 0.003], { segments: 18 });
                    mesh.cylinder('chrome', [0.17, 0.05], 0.028, [height / 2, height / 2 + 0.015], { segments: 8 });
                    mesh.box('plasticWhite', [-0.1, -0.12, 0.27], [0.1, 0.08, 0.296]);
                }),
            );
            context.addBoxCollider({ x0: -height / 2 - 0.05, z0: -0.3, x1: height / 2 + 0.05, z1: 0.3 });
            return;
        }
        mesh.cylinder(material, [0, 0], 0.29, [0, height], { segments: 12 });
        for (const y of [0.25 * height, 0.7 * height]) mesh.torus('metalDark', [0, y, 0], 0.295, 0.012, { axis: 'y' });
        const state = random.weighted({ open: 2, lid: 1.4, ash: 1 });
        if (state === 'lid') {
            // The lid is on: a flat top to leave things on, its bung off-centre.
            mesh.cylinder('metalDark', [0, 0], 0.285, [height, height + 0.012], { segments: 12 });
            mesh.cylinder('metalPaint', [0.18, 0], 0.025, [height + 0.01, height + 0.03], { segments: 6 });
            context.addSurface({ x0: -0.19, z0: -0.19, x1: 0.1, z1: 0.19 }, height + 0.012, 'table');
        } else if (state === 'ash') {
            mesh.cylinder('darkPaint', [0, 0], 0.27, [height - 0.12, height - 0.1], { segments: 12 });
            for (let stick = random.integer(1, 3); stick > 0; stick--)
                mesh.tube(
                    'deadwood',
                    [random.range(-0.15, 0.15), height - 0.1, 0],
                    [random.range(-0.15, 0.15), height - 0.05, random.range(-0.15, 0.15)],
                    0.015,
                    4,
                );
        } else if (random.chance(0.4))
            mesh.orientedBox('metalDark', [0.2, height + 0.02, 0.1], [0.3, 0.012, 0.3], [0.3, random.range(0, 3), 0.3]);
        detailDrum(context, material, height);
        context.addCircleCollider([0, 0], 0.3);
    });

/** An oil drum's rolled top rim, ribs, bung and a stencilled band. */
const detailDrum = (context: ChunkContext, material: MaterialKey, height: number): void => {
    const { mesh } = context;
    thinRing(mesh, 'metalDark', [0, height, 0], 0.286, 'y');
    thinRing(mesh, 'metalDark', [0, 0.01, 0], 0.29, 'y');
    thinRing(mesh, material, [0, 0.5 * height, 0], 0.292, 'y');
    mesh.cylinder('metalDark', [0.2, 0.15], 0.03, [height - 0.02, height + 0.01], { segments: 6, topRadius: 0.028 });
    mesh.cylinder('chrome', [0.2, 0.15], 0.012, [height + 0.01, height + 0.015], { segments: 6 });
    context.withDetail(
        'drum',
        () => {
            const { random } = context;
            const angle = random.range(0, Math.PI * 2);
            mesh.orientedBox(
                random.pick(['plasticWhite', 'plasticYellow', 'signalRed'] as const),
                [Math.cos(angle) * 0.292, height * 0.5 - 0.05, Math.sin(angle) * 0.292],
                [0.12, 0.1, 0.006],
                [0, -angle + Math.PI / 2, 0],
            );
        },
        true,
    );
};

/**
 * A run of fence along x, `length` long: post-and-rail, pickets or wire, the posts leaning this way and that, a
 * rail gone from one bay, another hanging off a post. A wire-thin barrier more than a wall.
 */
export const addFenceRun = (context: ChunkContext, placement: PropPlacement, length = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ rails: 3, pickets: 2, wire: 2 });
        const bays = Math.max(2, Math.round(length / 1.6));
        const step = length / bays;
        const post: MaterialKey = style === 'wire' ? random.pick(['metalDark', 'metalRust'] as const) : 'deadwood';
        const leans: number[] = [];
        for (let index = 0; index <= bays; index++) {
            const [x, lean, height] = [
                -length / 2 + index * step,
                random.range(-0.12, 0.12),
                random.range(1, style === 'wire' ? 1.5 : 1.2),
            ];
            leans.push(lean);
            mesh.taperedTube(post, [x, -0.3, 0], [x + lean * height, height, 0], [0.06, 0.05], 5);
        }
        for (let bay = 0; bay < bays; bay++) {
            const x = -length / 2 + bay * step;
            if (style === 'rails') {
                for (const y of [0.45, 0.85]) {
                    if (random.chance(0.18)) continue;

                    const hang = random.chance(0.15) ? random.range(0.2, 0.45) : 0;
                    mesh.tube('deadwood', [x, y, 0.06], [x + step, y - hang, 0.06], 0.025, 4);
                }
            } else if (style === 'pickets') {
                mesh.tube('deadwood', [x, 0.3, 0.05], [x + step, 0.3, 0.05], 0.018, 4);
                mesh.tube('deadwood', [x, 0.75, 0.05], [x + step, 0.75, 0.05], 0.018, 4);
                for (let picket = 0; picket < 6; picket++) {
                    if (random.chance(0.22)) continue;

                    const px = x + 0.12 + picket * ((step - 0.24) / 5);
                    const tall = random.range(0.8, 1);
                    mesh.box('plasticWhite', [px - 0.03, 0.05, 0.065], [px + 0.03, tall, 0.085]);
                }
            } else if (random.chance(0.85)) {
                // Wire strung tight, or sagging where a post has gone over.
                for (const y of [0.35, 0.7, 1.05]) {
                    const sag = random.chance(0.15) ? random.range(0.1, 0.4) : 0.02;
                    const pieces = 3;
                    for (let piece = 0; piece < pieces; piece++) {
                        const [t0, t1] = [piece / pieces, (piece + 1) / pieces];
                        const drop = (t: number): number => sag * 4 * t * (1 - t);
                        mesh.tube(
                            'metalDark',
                            [x + step * t0, y - drop(t0), 0.05],
                            [x + step * t1, y - drop(t1), 0.05],
                            0.005,
                            3,
                        );
                    }
                }
            }
        }
        detailFenceRun(context, length, bays, step, style, leans);
        context.addSegmentCollider([-length / 2, 0], [length / 2, 0], 0.1);
    });

/** A fence's caps on its posts, nails through its rails and staples holding its wire. */
const detailFenceRun = (
    context: ChunkContext,
    length: number,
    bays: number,
    step: number,
    style: 'rails' | 'pickets' | 'wire',
    leans: readonly number[],
): void => {
    const { mesh } = context;
    context.withDetail(
        'fence',
        () => {
            for (let index = 0; index <= bays; index++) {
                const x = -length / 2 + index * step;
                const lean = leans[index];
                if (style === 'wire')
                    for (const y of [0.35, 0.7, 1.05])
                        mesh.cylinder('chrome', [x + lean * y, 0.05], 0.006, [y - 0.02, y + 0.02], { segments: 4 });
                else
                    for (const y of style === 'rails' ? [0.45, 0.85] : [0.3, 0.75])
                        mesh.cylinder('metalRust', [x + lean * y, 0.065], 0.007, [y - 0.012, y + 0.012], {
                            segments: 4,
                        });
            }
        },
        true,
    );
};

/** A road sign on a post, bent over, rusted, its face to nobody: square, round, a diamond, or an arrow board. */
export const addBentSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const face: MaterialKey = random.pick([
            'plasticYellow',
            'plasticRed',
            'metalRust',
            'plasticWhite',
            'fairBlue',
            'signOrange',
        ] as const);
        const post: MaterialKey = random.pick(['metalRust', 'metalRust', 'metalDark', 'deadwood'] as const);
        const height = random.range(1.7, 2.5);
        const bend = random.range(0.1, 0.5);
        mesh.tube(post, [0, -0.2, 0], [0, height * 0.6, 0], 0.025, 5);
        mesh.tube(post, [0, height * 0.6, 0], [0, height, bend], 0.025, 5);
        const center: Vec3 = [0, height - 0.1, bend + 0.04];
        const shape = random.weighted({ square: 2, round: 1.5, diamond: 1, arrow: 1 });
        if (shape === 'round') {
            mesh.ellipsoid(face, center, [0.3, 0.3, 0.01], [0, bend * 0.4, 1], 0, 10);
        } else if (shape === 'arrow') {
            mesh.orientedBox(face, center, [0.8, 0.28, 0.015], [-bend, 0, random.range(-0.3, 0.3)], 0.01);
        } else {
            const roll = shape === 'diamond' ? Math.PI / 4 + random.range(-0.2, 0.2) : random.range(-0.3, 0.3);
            mesh.orientedBox(face, center, [0.55, 0.55, 0.015], [-bend, 0, roll], 0.01);
        }
        // A second small plate under the first, and a bullet hole's worth of rust.
        if (random.chance(0.3))
            mesh.orientedBox('plasticWhite', [0, height - 0.5, bend + 0.04], [0.4, 0.14, 0.012], [-bend, 0, 0]);
        detailBentSign(context, post, height, bend);
        context.addCircleCollider([0, 0], 0.08);
    });

/** A road sign's post cap, mounting brackets and bolts, a rolled rim of its face and a footing plate. */
const detailBentSign = (context: ChunkContext, post: MaterialKey, height: number, bend: number): void => {
    const { mesh } = context;
    mesh.cylinder(post, [0, 0], 0.045, [-0.02, 0.04], { segments: 8 });
    stud(mesh, post, [0, height * 0.6, 0], 0.048);
    mesh.tube('metalDark', [0, height - 0.25, bend * 0.8], [0, height + 0.05, bend + 0.01], 0.012, 4);
    mesh.tube('metalDark', [0, height - 0.55, bend * 0.55], [0, height - 0.2, bend + 0.01], 0.012, 4);
    context.withDetail(
        'bentsign',
        () => {
            for (const y of [height - 0.02, height - 0.2]) stud(mesh, 'chrome', [0, y, bend + 0.05], 0.0224);
        },
        true,
    );
};

/** A park bench of planks on iron or concrete ends, one cast in a single slab, or one of wire mesh. */
export type ParkBenchStyle = 'planks' | 'slab' | 'mesh';

/**
 * A bench `length` along x, facing +z, backed or backless: planks, a concrete slab, or a wire mesh seat.
 * Seats two or three, and offers its seat to leave things on.
 */
export const addParkBench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const style = random.weighted<ParkBenchStyle>({ planks: 4, slab: 1.5, mesh: 1.5 });
        const backed = style !== 'slab' && random.chance(0.6);
        const seat = random.range(0.42, 0.47);
        const wood: MaterialKey = random.pick(['teak', 'teak', 'deadwood', 'plasticWhite', 'fairBlue'] as const);
        const iron: MaterialKey = random.pick(['metalDark', 'metalPaint', 'metalRust'] as const);
        if (style === 'slab') {
            mesh.roundedBox('concrete', [-half, seat - 0.09, -0.2], [half, seat, 0.2], 0.02, 1);
            for (const x of [-half + 0.25, half - 0.25])
                mesh.roundedBox('concrete', [x - 0.1, 0, -0.17], [x + 0.1, seat - 0.09, 0.17], 0.02, 1);
        } else {
            for (const x of [-half + 0.2, half - 0.2]) {
                mesh.box(iron, [x - 0.025, 0, -0.2], [x + 0.025, seat, -0.15]);
                mesh.box(iron, [x - 0.025, 0, 0.15], [x + 0.025, seat, 0.2]);
                mesh.box(iron, [x - 0.025, seat - 0.04, -0.2], [x + 0.025, seat, 0.2]);
                if (backed) mesh.tube(iron, [x, seat, -0.2], [x, seat + 0.45, -0.27], 0.014, 4);
            }
            const missing = random.chance(0.15) ? random.integer(0, 3) : -1;
            for (let board = 0; board < 4; board++) {
                if (board === missing) continue;

                const z = -0.2 + board * 0.1;
                if (style === 'planks')
                    mesh.roundedBox(wood, [-half, seat, z], [half, seat + 0.04, z + 0.085], 0.01, 1);
                else mesh.box('metalPaint', [-half, seat, z], [half, seat + 0.012, z + 0.03]);
            }
            if (backed)
                for (const y of [0.18, 0.3, 0.42]) {
                    if (style === 'mesh' && y === 0.3) continue;
                    mesh.box(
                        style === 'planks' ? wood : 'metalPaint',
                        [-half, seat + y, -0.27],
                        [half, seat + y + 0.07, -0.25],
                    );
                }
        }
        const top = seat + (style === 'planks' ? 0.04 : style === 'slab' ? 0 : 0.012);
        context.addSurface({ x0: -half + 0.15, z0: -0.1, x1: half - 0.15, z1: 0.17 }, top, 'seat');
        context.addBoxCollider({ x0: -half, z0: -0.27, x1: half, z1: 0.22 });
        context.addSeat([0, top, 0], { span: Math.max(0, half - 0.3), backless: !backed });
        detailParkBench(context, { half, seat, style, backed, iron });
    });

/** A park bench's armrests, foot plates, bolts through its boards, a donor's plaque and the ground anchors under its ends. */
const detailParkBench = (
    context: ChunkContext,
    {
        half,
        seat,
        style,
        backed,
        iron,
    }: { half: number; seat: number; style: ParkBenchStyle; backed: boolean; iron: MaterialKey },
): void => {
    const { mesh } = context;
    if (style === 'slab') {
        for (const x of [-half + 0.25, half - 0.25])
            mesh.box('concrete', [x - 0.13, -0.02, -0.2], [x + 0.13, 0.03, 0.2]);
        mesh.box('metalDark', [-0.08, seat - 0.001, 0.19], [0.08, seat + 0.0, 0.2]);
        return;
    }
    for (const x of [-half + 0.2, half - 0.2]) {
        mesh.box(iron, [x - 0.04, -0.01, -0.22], [x + 0.04, 0.02, 0.22]);
        mesh.tube(iron, [x, seat + 0.02, -0.17], [x, seat + 0.2, -0.1], 0.012, 4);
        mesh.tube(iron, [x, seat + 0.2, -0.1], [x, seat + 0.2, 0.15], 0.014, 4);
        mesh.tube(iron, [x, seat + 0.2, 0.15], [x, seat + 0.02, 0.17], 0.012, 4);
        mesh.box(iron, [x - 0.02, 0.15, -0.2], [x + 0.02, 0.19, 0.2]);
    }
    if (backed) {
        for (const x of [-half + 0.05, half - 0.05])
            mesh.tube(iron, [x, seat, -0.2], [x, seat + 0.45, -0.27], 0.012, 4);
        mesh.box('brass', [-0.1, seat + 0.28, -0.272], [0.1, seat + 0.34, -0.268]);
    }
    context.withDetail(
        'parkbench',
        () => {
            for (const x of [-half + 0.2, half - 0.2])
                for (let board = 0; board < 4; board++)
                    stud(mesh, 'chrome', [x, seat + (style === 'planks' ? 0.04 : 0.012), -0.157 + board * 0.1], 0.018);
        },
        true,
    );
};

/** A picnic table: a trestle with benches bolted to it, a round table with stools, or a square one with chairs. */
export const addPicnicTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ trestle: 4, round: 1.5, square: 1.5 });
        const wood: MaterialKey = random.pick(['teak', 'deadwood', 'plasticWhite', 'fairBlue', 'plasticRed'] as const);
        if (style === 'trestle') {
            const [half, depth] = [random.range(0.85, 1.1), random.range(0.38, 0.45)];
            const bench = depth + 0.3;
            // Two A-frame trestles under a top and a bench either side.
            for (const x of [-half + 0.25, half - 0.25]) {
                for (const side of [-1, 1])
                    mesh.tube('deadwood', [x, 0, side * (bench + 0.2)], [x, 0.74, side * 0.1], 0.03, 5);
                mesh.box('deadwood', [x - 0.03, 0.4, -bench - 0.2], [x + 0.03, 0.46, bench + 0.2]);
            }
            const missing = random.chance(0.2) ? random.pick([-1, 1]) : 0;
            mesh.roundedBox(wood, [-half, 0.74, -depth], [half, 0.78, depth], 0.01, 1);
            for (const side of [-1, 1]) {
                if (side === missing) continue;

                const [z0, z1] = side < 0 ? [-bench - 0.2, -bench + 0.1] : [bench - 0.1, bench + 0.2];
                mesh.roundedBox(wood, [-half, 0.43, z0], [half, 0.46, z1], 0.01, 1);
                context.withFrame({ position: [0, 0], turns: side < 0 ? 0 : 2 }, () =>
                    context.addSeat([0, 0.46, -bench + 0.03], { span: Math.max(0, half - 0.35), backless: true }),
                );
                context.addSurface({ x0: -half + 0.15, z0, x1: half - 0.15, z1 }, 0.46, 'seat');
            }
            context.addSurface({ x0: -half + 0.1, z0: -depth + 0.05, x1: half - 0.1, z1: depth - 0.05 }, 0.78, 'table');
            context.withDetail('picnic table', () => {
                for (let gap = 1; gap < 5; gap++) {
                    const z = -depth + (gap * depth * 2) / 5;
                    mesh.box('darkPaint', [-half, 0.7802, z - 0.005], [half, 0.7815, z + 0.005], ['bottom']);
                }
                for (const x of [-half + 0.25, half - 0.25]) {
                    mesh.box('deadwood', [x - 0.03, 0.67, -depth + 0.04], [x + 0.03, 0.74, depth - 0.04]);
                    for (const side of [-1, 1]) {
                        stud(mesh, 'metalDark', [x, 0.43, side * (bench * 0.82)], 0.075);
                        stud(mesh, 'metalDark', [x, 0.784, side * (depth - 0.08)], 0.022);
                        mesh.tube('deadwood', [x, 0.42, 0], [x - Math.sign(x) * 0.42, 0.74, 0], 0.025, 5);
                        if (side !== missing)
                            mesh.box(
                                'darkPaint',
                                [-half, 0.4602, side * (bench + 0.05) - 0.005],
                                [half, 0.4615, side * (bench + 0.05) + 0.005],
                                ['bottom'],
                            );
                    }
                }
            });
            context.addBoxCollider({ x0: -half, z0: -bench - 0.2, x1: half, z1: bench + 0.2 });
            return;
        }
        const top = style === 'round' ? random.range(0.4, 0.55) : random.range(0.38, 0.48);
        const [radius, topY] = [top, 0.74];
        if (style === 'round') {
            mesh.cylinder('metalPaint', [0, 0], 0.04, [0, topY], { segments: 6 });
            mesh.cylinder('metalPaint', [0, 0], 0.22, [0, 0.02], { segments: 8 });
            mesh.cylinder(wood, [0, 0], radius, [topY, topY + 0.03], { segments: 16 });
            context.addSurface(
                { x0: -radius * 0.65, z0: -radius * 0.65, x1: radius * 0.65, z1: radius * 0.65 },
                topY + 0.03,
                'table',
            );
        } else {
            for (const [x, z] of [
                [-1, -1],
                [1, -1],
                [-1, 1],
                [1, 1],
            ] as Vec2[])
                mesh.tube(
                    'metalPaint',
                    [x * (radius - 0.05), 0, z * (radius - 0.05)],
                    [x * (radius - 0.05), topY, z * (radius - 0.05)],
                    0.02,
                    5,
                );
            mesh.roundedBox(wood, [-radius, topY, -radius], [radius, topY + 0.03, radius], 0.008, 1);
            context.addSurface(
                { x0: -radius + 0.08, z0: -radius + 0.08, x1: radius - 0.08, z1: radius - 0.08 },
                topY + 0.03,
                'table',
            );
        }
        const seats = style === 'round' ? random.integer(2, 4) : random.integer(2, 4);
        const start = random.range(0, Math.PI * 2);
        for (let index = 0; index < seats; index++) {
            if (random.chance(0.2)) continue;

            const angle = start + (index / seats) * Math.PI * 2 + random.range(-0.25, 0.25);
            const reach = radius + 0.35 + random.range(0, 0.25);
            const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
            context.withFrame({ position: [x, z], turns: 0, pose: { yaw: Math.PI / 2 - angle + Math.PI } }, () => {
                if (style === 'round') {
                    mesh.cylinder('metalPaint', [0, 0], 0.03, [0, 0.42], { segments: 6 });
                    mesh.cylinder(wood, [0, 0], 0.17, [0.42, 0.45], { segments: 8 });
                    context.addSurface({ x0: -0.1, z0: -0.1, x1: 0.1, z1: 0.1 }, 0.45, 'seat');
                    context.addSeat([0, 0.45, 0], { backless: true });
                } else {
                    for (const [lx, lz] of [
                        [-1, -1],
                        [1, -1],
                        [-1, 1],
                        [1, 1],
                    ] as Vec2[])
                        mesh.tube('metalDark', [lx * 0.18, 0, lz * 0.18], [lx * 0.18, 0.44, lz * 0.18], 0.012, 4);
                    mesh.box(wood, [-0.2, 0.44, -0.2], [0.2, 0.47, 0.2]);
                    mesh.box(wood, [-0.2, 0.47, -0.2], [0.2, 0.9, -0.17]);
                    context.addSurface({ x0: -0.15, z0: -0.12, x1: 0.15, z1: 0.17 }, 0.47, 'seat');
                    context.addSeat([0, 0.47, 0]);
                }
            });
        }
        detailPicnicTable(context, style, radius);
        context.addCircleCollider([0, 0], radius + 0.35);
    });

/** A round or square picnic table's edge band, pedestal brace and umbrella socket, with feet to the legs. */
const detailPicnicTable = (context: ChunkContext, style: 'round' | 'square', radius: number): void => {
    const { mesh } = context;
    if (style === 'round') {
        thinRing(mesh, 'metalPaint', [0, 0.745, 0], radius, 'y');
        mesh.cylinder('metalDark', [0, 0], 0.07, [0.1, 0.74], { segments: 8, topRadius: 0.05 });
        thinRing(mesh, 'metalPaint', [0, 0.1, 0], 0.15, 'y');
        mesh.cylinder('metalDark', [0, 0], 0.03, [0.74, 0.775], { segments: 6 });
        return;
    }
    for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ] as Vec2[])
        mesh.cylinder('rubber', [x * (radius - 0.05), z * (radius - 0.05)], 0.025, [0, 0.02], { segments: 5 });
    for (const x of [-radius + 0.05, radius - 0.05])
        mesh.tube('metalPaint', [x, 0.3, -radius + 0.05], [x, 0.3, radius - 0.05], 0.01, 4);
    mesh.box('metalPaint', [-radius, 0.7, -radius], [radius, 0.74, -radius + 0.04]);
    mesh.box('metalPaint', [-radius, 0.7, radius - 0.04], [radius, 0.74, radius]);
};

/** How a pitch's posts stand: a football goal with what is left of its net, a rugby H, or a netball ring on a pole. */
export type GoalKind = 'football' | 'rugby' | 'netball';

/** What stands at the end of a school pitch, its mouth facing +z: white paint flaking off steel, a post never quite plumb. */
export const addGoal = (context: ChunkContext, placement: PropPlacement, kind: GoalKind): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const post = (x: number, top: number, radius = 0.05): void => {
            mesh.tube('plasticWhite', [x, -0.3, 0], [x + random.range(-0.04, 0.04), top, 0], radius, 8, true);
            context.addCircleCollider([x, 0], radius + 0.03);
        };
        if (kind === 'netball') {
            post(0, 3.05);
            mesh.tube('plasticWhite', [0, 3.02, 0], [0, 3.02, 0.18], 0.02, 6);
            mesh.torus('fairRed', [0, 3.02, 0.38], 0.2, 0.012, { axis: 'y' });
            return;
        }
        const half = kind === 'rugby' ? 1.6 : random.pick([1.5, 1.9]);
        const bar = kind === 'rugby' ? 2.6 : 2.05;
        for (const x of [-half, half]) post(x, kind === 'rugby' ? random.range(5.2, 6.4) : bar);
        mesh.tube('plasticWhite', [-half, bar, 0], [half, bar, 0], 0.045, 8);
        if (kind === 'rugby') {
            for (const x of [-half, half]) mesh.cylinder('fairBlue', [x, 0], 0.16, [0, 1.6], { segments: 10 });
            return;
        }
        // The net hangs from the bar to a rail behind on the ground, more of it gone each year.
        for (const x of [-half, half]) mesh.tube('plasticWhite', [x, bar, 0], [x, 0.03, -0.9], 0.025, 6);
        mesh.tube('plasticWhite', [-half, 0.03, -0.9], [half, 0.03, -0.9], 0.025, 6);
        const strands = Math.round(half * 10);
        const kept = random.range(0.45, 0.95);
        for (let strand = 1; strand < strands; strand++) {
            if (!random.chance(kept)) continue;

            const x = -half + (strand / strands) * half * 2;
            mesh.tube('rope', [x, bar, 0], [x + random.range(-0.08, 0.08), 0.04, -0.9], 0.006, 3);
        }
        for (let row = 1; row < 7; row++) {
            if (!random.chance(kept)) continue;

            const t = row / 7;
            mesh.tube('rope', [-half, bar * (1 - t), -0.9 * t], [half, bar * (1 - t), -0.9 * t], 0.006, 3);
        }
        context.addBoxCollider({ x0: -half, z0: -0.95, x1: half, z1: -0.55 }, { top: 0.8 });
    });

/** A hurdle on a running track, its bar along x, standing or knocked flat. */
export const addHurdle = (context: ChunkContext, placement: PropPlacement, fallen = false): void =>
    context.withFrame(
        fallen ? { ...placement, pose: { ...placement.pose, pitch: Math.PI / 2 - 0.05 } } : placement,
        () => {
            const { mesh } = context;
            for (const x of [-0.45, 0.45]) {
                mesh.box('metalPaint', [x - 0.02, 0, -0.02], [x + 0.02, 0.76, 0.02]);
                mesh.box('metalPaint', [x - 0.02, 0, 0], [x + 0.02, 0.04, 0.45]);
            }
            mesh.box('plasticWhite', [-0.52, 0.7, -0.03], [0.52, 0.78, -0.015]);
            for (const x of [-0.35, 0, 0.35]) mesh.box('fairRed', [x - 0.08, 0.7, -0.032], [x + 0.08, 0.78, -0.03]);
            if (!fallen) context.addBoxCollider({ x0: -0.5, z0: -0.05, x1: 0.5, z1: 0.05 }, { top: 0.8 });
        },
    );

/** A school's wooden scoreboard on two posts, facing +z: hooks for the numbers of two sides, a few plates still hung on them. */
export const addScoreboard = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.9, 0.9]) {
            mesh.box('deadwood', [x - 0.05, -0.3, -0.05], [x + 0.05, 2.5, 0.05]);
            context.addCircleCollider([x, 0], 0.08);
        }
        mesh.box('darkPaint', [-1.1, 1.2, 0.05], [1.1, 2.45, 0.09]);
        mesh.box('plasticWhite', [-0.012, 1.25, 0.09], [0.012, 2.4, 0.094]);
        for (const x of [-0.75, -0.35, 0.35, 0.75]) {
            if (random.chance(0.35)) continue;

            mesh.orientedBox('plasticWhite', [x, 1.75, 0.1], [0.28, 0.42, 0.012], [0, 0, random.range(-0.12, 0.12)]);
        }
    });

/** A ball nobody came back for, gone a little soft. */
export const addLostBall = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const radius = random.range(0.1, 0.13);
        const cover = random.pick(['plasticWhite', 'fairRed', 'fairYellow', 'terracotta'] as const);
        mesh.ellipsoid(cover, [0, radius * 0.9, 0], [radius, radius * 0.92, radius]);
    });
