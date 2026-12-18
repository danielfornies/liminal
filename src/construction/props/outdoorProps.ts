import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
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
        mesh.cylinder('concrete', [0, 0], 0.17, [0, height], { topRadius: 0.1, segments: 12 });
        mesh.lathe('concrete', [0, height, 0], poleCap, 12);
        const arm = height - 0.55;
        mesh.roundedBox('metalDark', [-1, arm - 0.06, -0.05], [1, arm + 0.06, 0.07], 0.01, 1);
        for (const side of [-1, 1]) mesh.tube('metalDark', [side * 0.6, arm - 0.04, 0], [0, arm - 0.6, 0], 0.018, 6);
        mesh.box('metalDark', [-0.13, arm - 0.1, -0.13], [0.13, arm + 0.1, -0.1]);
        mesh.box('metalDark', [-0.04, height - 0.1, -0.02], [0.04, height + 0.05, 0.12]);
        for (const [x, y, z] of [
            [-0.85, arm + 0.06, 0],
            [0, height + 0.05, 0.05],
            [0.85, arm + 0.06, 0],
        ] as Vec3[]) {
            addInsulator(mesh, [x, y, z]);
            anchors.push(mesh.toChunk([x, y + 0.14, z]));
        }
        addPoleSteps(mesh, height, arm);
        mesh.box('plasticYellow', [-0.06, 2.6, 0.14], [0.06, 2.85, 0.16], ['n']);
        if (random.chance(0.35)) addTransformer(mesh, arm - 1.5);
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

/** Precast panels lying where they were dropped, one on another on timber bearers, rebar showing. */
export const addSlabPile = (context: ChunkContext, placement: PropPlacement, material: MaterialKey = 'panelConcrete') =>
    context.withFrame(placement, () => {
        const { random, mesh } = context;
        const count = random.integer(1, 3);
        const [width, depth] = [random.range(2.4, 3.2), random.range(1, 1.4)];
        let y = -0.1;
        for (let level = 0; level < count; level++) {
            const [dx, dz] = [random.range(-0.25, 0.25), random.range(-0.15, 0.15)];
            const thickness = level ? 0.18 : 0.28;
            mesh.roundedBox(
                material,
                [dx - width / 2, y, dz - depth / 2],
                [dx + width / 2, y + thickness, dz + depth / 2],
                0.025,
                1,
            );
            for (let bar = 0; bar < 4; bar++) {
                const z = dz - depth / 2 + 0.15 + bar * ((depth - 0.3) / 3);
                const end = dx + (bar % 2 ? width / 2 : -width / 2);
                const out = bar % 2 ? 1 : -1;
                const bend = random.range(-0.08, 0.08);
                mesh.tube(
                    'metalRust',
                    [end, y + thickness / 2, z],
                    [end + out * random.range(0.08, 0.25), y + thickness / 2 + bend, z],
                    0.008,
                    4,
                );
            }
            y += thickness;
            if (level < count - 1) {
                for (const x of [-width * 0.3, width * 0.3])
                    mesh.box(
                        'teak',
                        [dx + x - 0.05, y, dz - depth / 2 + 0.05],
                        [dx + x + 0.05, y + 0.08, dz + depth / 2 - 0.05],
                    );
                y += 0.08;
            }
        }
        context.addBoxCollider({
            x0: -width / 2 - 0.25,
            z0: -depth / 2 - 0.15,
            x1: width / 2 + 0.25,
            z1: depth / 2 + 0.15,
        });
    });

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
        mesh.roundedBox(material, [-radius - 0.15, -0.4, -radius - 0.15], [radius + 0.15, 0.2, radius + 0.15], 0.03, 1);
        mesh.torus(material, [0, 0.27, 0], radius + 0.02, 0.07, { axis: 'y' });
        const top = options.height;
        const drums = Math.max(1, Math.round((top - 0.3) / 0.9));
        for (let drum = 0; drum < drums; drum++) {
            const [y0, y1] = [0.3 + ((top - 0.3) * drum) / drums, 0.3 + ((top - 0.3) * (drum + 1)) / drums];
            mesh.cylinder(material, [0, 0], radius, [y0 + 0.005, y1 - 0.005], {
                segments: 24,
                capped: drum === drums - 1,
            });
            addFlutes(mesh, material, radius - 0.005, [y0 + 0.02, y1 - 0.02], 16);
        }
        for (let chip = 0; chip < 3; chip++) {
            const angle = random.range(0, Math.PI * 2);
            const r = random.range(0, radius * 0.6);
            mesh.orientedBox(
                material,
                [Math.cos(angle) * r, top + random.range(0.02, 0.1), Math.sin(angle) * r],
                [random.range(0.2, 0.4), random.range(0.08, 0.2), random.range(0.2, 0.35)],
                [random.range(-0.3, 0.3), random.range(0, Math.PI), random.range(-0.3, 0.3)],
            );
        }
        if (random.chance(0.5)) {
            const angle = random.range(0, Math.PI * 2);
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
        context.addCircleCollider([0, 0], radius + 0.15);
    });

/** A rusted swing set along x: two A-frames, a top bar, hanging chains and seats, one swing wrapped round. */
export const addSwingSet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = 1.6;
        const top = 2.3;
        for (const x of [-half, half]) {
            for (const z of [-0.8, 0.8]) {
                mesh.tube('metalRust', [x, 0, z], [x, top, 0], 0.035, 8);
                mesh.cylinder('concrete', [x, z], 0.08, [-0.05, 0.04], { segments: 8 });
            }
            mesh.tube('metalRust', [x, 0.9, -0.48], [x, 0.9, 0.48], 0.022, 6);
            mesh.sphere('metalRust', [x, top, 0], 0.06, 8);
            context.addCircleCollider([x, -0.8], 0.1);
            context.addCircleCollider([x, 0.8], 0.1);
        }
        mesh.tube('metalRust', [-half, top, 0], [half, top, 0], 0.045, 10);
        for (const x of [-0.7, 0.7]) {
            const swing = random.range(-0.15, 0.15);
            const seat = random.chance(0.2) ? 1.6 : 0.5;
            for (const dx of [-0.2, 0.2]) {
                mesh.torus('metalDark', [x + dx, top - 0.06, 0], 0.035, 0.008, { axis: 'z' });
                const links = Math.round((top - seat) / 0.06);
                for (let link = 0; link < links; link += 2) {
                    const t = link / links;
                    const point: Vec3 = [x + dx, top - 0.08 - t * (top - 0.08 - seat), swing * t];
                    mesh.tube('metalDark', point, [x + dx, point[1] - 0.06, swing * (t + 1 / links)], 0.006, 4);
                }
            }
            mesh.extrudeSide(
                'rubber',
                [
                    [swing - 0.1, seat - 0.02],
                    [swing + 0.1, seat - 0.02],
                    [swing + 0.11, seat + 0.03],
                    [swing, seat + 0.0],
                    [swing - 0.11, seat + 0.03],
                ],
                [x - 0.24, x + 0.24],
                0.01,
            );
        }
    });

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
        const top = options.height * random.range(0.35, 1);
        const [a, b] = [point(cursor, -0.4, -half), point(next, top, half)];
        mesh.roundedBox(material, a, b, 0.03, 1);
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
const addArchitraves = (mesh: MeshBatcher, half: number, height: number): void => {
    for (const [z0, z1] of [
        [0.08, 0.1],
        [-0.1, -0.08],
    ]) {
        mesh.roundedBox('doorFrame', [-half - 0.15, -0.05, z0], [-half, height + 0.15, z1], 0.008, 1);
        mesh.roundedBox('doorFrame', [half, -0.05, z0], [half + 0.15, height + 0.15, z1], 0.008, 1);
        mesh.roundedBox('doorFrame', [-half - 0.15, height, z0], [half + 0.15, height + 0.15, z1], 0.008, 1);
        const cornice: [Vec3, Vec3] = [
            [-half - 0.2, height + 0.15, z0 - 0.01],
            [half + 0.2, height + 0.2, z1 + 0.01],
        ];
        mesh.roundedBox('doorFrame', ...cornice, 0.01, 1);
    }
};

/** A door hanging open by `swing` radians from its hinge at the frame's -x jamb, with colliders along it. */
const addHangingDoor = (context: ChunkContext, half: number, height: number): void => {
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
    mesh.orientedBox('doorFrame', center, [width, height - 0.2, 0.04], [lean, -swing, 0], 0.01);
    for (const y of [0.3, height - 0.4]) mesh.box('metalDark', [-half - 0.01, y, 0], [-half + 0.02, y + 0.1, 0.06]);
    for (const t of [0.35, 0.65, 0.95]) {
        const reach = t * width;
        context.addCircleCollider([hinge[0] + Math.cos(swing) * reach, hinge[1] + Math.sin(swing) * reach], 0.06);
    }
};

/**
 * A door frame standing on its own, leading from nowhere to nowhere: moulded architrave, a threshold and,
 * sometimes, its door still hanging off one hinge. You can walk through it.
 */
export const addLoneDoorframe = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, height] = [0.5, 2.15];
        for (const x of [-half - 0.1, half])
            mesh.roundedBox('doorFrame', [x, -0.3, -0.08], [x + 0.1, height, 0.08], 0.01, 1);
        mesh.roundedBox('doorFrame', [-half - 0.1, height, -0.08], [half + 0.1, height + 0.12, 0.08], 0.01, 1);
        addArchitraves(mesh, half, height);
        mesh.roundedBox('doorFrame', [-half, -0.02, -0.1], [half, 0.02, 0.1], 0.01, 1);
        if (random.chance(0.4)) addHangingDoor(context, half, height);
        context.addBoxCollider({ x0: -half - 0.1, z0: -0.08, x1: -half, z1: 0.08 });
        context.addBoxCollider({ x0: half, z0: -0.08, x1: half + 0.1, z1: 0.08 });
    });
