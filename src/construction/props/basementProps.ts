import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * A run of steel archive shelving `length` long along x, 0.5 deep, shelves of boxes and binders up to
 * `height`; some shelves stand empty.
 */
export const addShelving = (context: ChunkContext, placement: PropPlacement, length: number, height = 2.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const bays = Math.max(1, Math.round(length / 1));
        for (let post = 0; post <= bays; post++) {
            const x = -half + (length * post) / bays;
            for (const z of [-0.24, 0.24])
                mesh.box('metalPaint', [x - 0.02, 0, z - 0.02], [x + 0.02, height, z + 0.02], ['bottom']);
        }
        const shelves = Math.max(3, Math.round(height / 0.42));
        for (let shelf = 0; shelf < shelves; shelf++) {
            const y = 0.12 + (shelf * (height - 0.2)) / (shelves - 1);
            mesh.box('metalPaint', [-half, y, -0.25], [half, y + 0.025, 0.25]);
            if (shelf === shelves - 1) continue;
            for (let bay = 0; bay < bays; bay++) {
                if (random.chance(0.22)) continue;
                const x0 = -half + (length * bay) / bays + 0.04;
                const width = length / bays - 0.08;
                const base = y + 0.025;
                const material = (): MaterialKey =>
                    random.chance(0.7)
                        ? 'cardboard'
                        : random.pick(['fabricDark', 'plasticBeige', 'plasticRed'] as const);
                if (random.chance(0.35)) {
                    // Binders and boxes of all sizes with gaps between, one leaning on its neighbour.
                    let x = x0 + random.range(0, 0.1);
                    while (x < x0 + width - 0.1) {
                        const wide = random.range(0.08, 0.26);
                        if (x + wide > x0 + width) break;

                        const high = random.range(0.15, 0.32);
                        if (random.chance(0.12)) {
                            mesh.orientedBox(
                                material(),
                                [x + wide / 2, base + high / 2, 0],
                                [wide, high, 0.32],
                                [0, 0, 0.3],
                            );
                        } else {
                            mesh.box(
                                material(),
                                [x, base, -0.18],
                                [x + wide, base + high, 0.18 + random.range(-0.06, 0.02)],
                                ['bottom'],
                            );
                        }
                        x += wide + (random.chance(0.3) ? random.range(0.05, 0.25) : 0.01);
                    }
                    continue;
                }
                const fill = random.range(0.4, 1) * width;
                const left = random.chance(0.5) ? x0 : x0 + width - fill;
                mesh.box(material(), [left, base, -0.2], [left + fill, y + random.range(0.2, 0.3), 0.2], ['bottom']);
            }
        }
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.27, x1: half + 0.03, z1: 0.27 });
    });

/** A riveted tank standing on its legs, with a domed head and a pipe rising to the ceiling. */
export const addTank = (context: ChunkContext, [x, z]: Vec2, radius: number, height: number): void => {
    const { mesh } = context;
    for (let leg = 0; leg < 4; leg++) {
        const angle = (leg / 4) * Math.PI * 2 + Math.PI / 4;
        const [lx, lz] = [x + Math.cos(angle) * radius * 0.7, z + Math.sin(angle) * radius * 0.7];
        mesh.box('metalDark', [lx - 0.05, 0, lz - 0.05], [lx + 0.05, 0.35, lz + 0.05], ['bottom']);
    }
    mesh.cylinder('metalRust', [x, z], radius, [0.35, height - radius * 0.4], { segments: 20 });
    for (const y of [0.6, height * 0.5, height - radius * 0.5])
        mesh.torus('metalDark', [x, y, z], radius + 0.005, 0.02, { axis: 'y' });
    mesh.lathe(
        'metalRust',
        [x, height - radius * 0.4, z],
        Array.from({ length: 6 }, (_, index): Vec2 => {
            const angle = (index / 5) * (Math.PI / 2);
            return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.4];
        }),
        20,
    );
    mesh.tube('metalDark', [x, height, z], [x, context.ceilingHeight, z], 0.07, 8);
    context.addCircleCollider([x, z], radius + 0.05);
};

/** A pipe along the ceiling from `from` to `to`, `drop` below it, with hangers every couple of metres. */
export const addCeilingPipe = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    { drop, radius, material }: { drop: number; radius: number; material: MaterialKey },
): void => {
    const top = context.ceilingHeight;
    const y = top - drop;
    const start: Vec3 = [from[0], y, from[1]];
    const end: Vec3 = [to[0], y, to[1]];
    context.mesh.tube(material, start, end, radius, 8, true);
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const hangers = Math.max(1, Math.floor(length / 2));
    for (let hanger = 1; hanger <= hangers; hanger++) {
        const t = hanger / (hangers + 1);
        const [hx, hz] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        context.mesh.tube('metalDark', [hx, y + radius, hz], [hx, top, hz], 0.008, 4);
    }
};
