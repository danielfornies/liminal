import type { MaterialKey } from '../../materials/materialCatalog';
import type { Axis, PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';

/** A price tag on a stand at a room set's edge: a white card with the store's stripe across its top. */
export const addPriceTag = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('chrome', [0, 0], 0.12, [0, 0.015], { segments: 10 });
        mesh.tube('chrome', [0, 0.015, 0], [0, 1.05, 0], 0.01, 5);
        mesh.box('plasticWhite', [-0.16, 1.02, -0.01], [0.16, 1.34, 0.01]);
        mesh.box('signOrange', [-0.162, 1.28, -0.012], [0.162, 1.342, 0.012]);
        for (let line = 0; line < 3; line++) {
            const y = 1.2 - line * 0.05;
            mesh.box('darkPaint', [-0.12, y, 0.011], [0.12 - line * 0.05, y + 0.012, 0.013]);
        }
        context.addCircleCollider([0, 0], 0.12);
    });

/**
 * A department sign hanging on two wires from the ceiling over `[x, z]`, `width` long along `axis`, its
 * underside at `bottom`. It names nothing: the lettering has worn off, or was never there.
 */
export const addHangingSign = (
    context: ChunkContext,
    [x, z]: Vec2,
    axis: Axis,
    width: number,
    bottom: number,
): void => {
    const { mesh, ceilingHeight } = context;
    const half = width / 2;
    const [hx, hz] = axis === 'x' ? [half, 0.025] : [0.025, half];
    mesh.box('signOrange', [x - hx, bottom, z - hz], [x + hx, bottom + 0.5, z + hz]);
    const [bx, bz] = axis === 'x' ? [half * 0.7, 0.03] : [0.03, half * 0.7];
    mesh.box('plasticWhite', [x - bx, bottom + 0.2, z - bz], [x + bx, bottom + 0.3, z + bz]);
    const [sx, sz] = axis === 'x' ? [half * 0.7, 0] : [0, half * 0.7];
    for (const sign of [-1, 1])
        mesh.tube(
            'metalDark',
            [x + sign * sx, bottom + 0.5, z + sign * sz],
            [x + sign * sx, ceilingHeight, z + sign * sz],
            0.004,
            3,
        );
};

/** A chevron painted on the floor at `center`, pointing along `heading` (radians, 0 along +x). */
export const addFloorArrow = (context: ChunkContext, center: Vec2, heading: number, length = 0.9): void => {
    const [cx, cz] = center;
    const [dx, dz] = [Math.cos(heading), Math.sin(heading)];
    const point = (along: number, across: number): Vec2 => [
        cx + dx * along - dz * across,
        cz + dz * along + dx * across,
    ];
    const [half, shaft, head] = [length / 2, length * 0.12, length * 0.32];
    const outline: Vec2[] = [
        point(-half, -shaft),
        point(half - head, -shaft),
        point(half - head, -head),
        point(half, 0),
        point(half - head, head),
        point(half - head, shaft),
        point(-half, shaft),
    ];
    context.mesh.polygon('signOrange', outline, 0.004);
};

/**
 * A pendant lamp on a long cord, its shade hanging down to `bottom`, as they hang over the display
 * tables. Most are not switched on; a lit one glows, and now and then one casts light.
 */
export const addShowroomPendant = (
    context: ChunkContext,
    [x, z]: Vec2,
    bottom: number,
    options: { shade: MaterialKey; lit: boolean; castsLight?: boolean },
): void => {
    const { mesh, ceilingHeight, random } = context;
    const [radius, height] = [random.range(0.18, 0.32), random.range(0.18, 0.3)];
    mesh.tube('rubber', [x, bottom + height, z], [x, ceilingHeight, z], 0.005, 3);
    mesh.cylinder(options.shade, [x, z], radius, [bottom, bottom + height], {
        topRadius: radius * random.range(0.15, 0.5),
        segments: 12,
        capped: false,
    });
    if (!options.lit) {
        mesh.sphere('deadBulb', [x, bottom + 0.06, z], 0.045, 8);
        return;
    }
    addGlow(
        context,
        'bulbWarm',
        { lightPosition: options.castsLight ? [x, bottom - 0.2, z] : undefined, candela: options.castsLight ? 4 : 0 },
        (slot) => mesh.sphere(slot, [x, bottom + 0.06, z], 0.05, 8),
    );
};

/** A low coffee table in birch veneer. */
export const addCoffeeTable = (context: ChunkContext, placement: PropPlacement, size: Vec2 = [1.1, 0.6]): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [hx, hz] = [size[0] / 2, size[1] / 2];
        mesh.roundedBox('birch', [-hx, 0.38, -hz], [hx, 0.42, hz], 0.01, 1);
        for (const x of [-hx + 0.05, hx - 0.09])
            for (const z of [-hz + 0.05, hz - 0.09])
                mesh.box('birch', [x, 0, z], [x + 0.04, 0.38, z + 0.04], ['bottom']);
        mesh.box('birch', [-hx + 0.05, 0.12, -hz + 0.05], [hx - 0.05, 0.14, hz - 0.05]);
        context.addBoxCollider({ x0: -hx, z0: -hz, x1: hx, z1: hz });
    });

/** A rack bay's load on its beam at `level`, from `x0`: one or two pallets of flat packs, or nothing. */
const loadBay = (context: ChunkContext, x0: number, level: number, half: number): void => {
    const { mesh, random } = context;
    if (random.chance(0.2)) return;

    mesh.box('woodPanel', [x0, level, -half + 0.05], [x0 + 1.2, level + 0.14, half - 0.05]);
    if (random.chance(0.7))
        mesh.box('woodPanel', [x0 + 1.3, level, -half + 0.05], [x0 + 2.5, level + 0.14, half - 0.05]);
    for (let pack = random.integer(2, 7) - 1; pack >= 0; pack--) {
        const y = level + 0.14 + pack * 0.11;
        const width = random.range(1.6, 2.45);
        mesh.box('cardboard', [x0 + 0.02, y, -half + 0.08], [x0 + width, y + random.range(0.07, 0.1), half - 0.08]);
    }
};

/**
 * Pallet racking along x, `bays` of 2.7 m and 1.1 m deep, its beams at `levels` heights, each bay holding
 * flat-packed boxes on a pallet or nothing. Its footprint is `bays * 2.7` by 1.1.
 */
export const addPalletRack = (context: ChunkContext, placement: PropPlacement, bays: number, levels: number[]): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [bay, half] = [2.7, 0.55];
        const length = bays * bay;
        const top = levels[levels.length - 1] + 1.2;
        for (let post = 0; post <= bays; post++) {
            const x = -length / 2 + post * bay;
            for (const z of [-half, half])
                mesh.box('metalPaint', [x - 0.04, 0, z - 0.04], [x + 0.04, top, z + 0.04], ['bottom']);
            for (let brace = 0; brace * 1.2 < top - 0.6; brace++)
                mesh.tube('metalPaint', [x, brace * 1.2 + 0.2, -half], [x, brace * 1.2 + 0.8, half], 0.012, 4);
        }
        for (const level of levels) {
            for (const z of level > 0 ? [-half, half] : [])
                mesh.box('signOrange', [-length / 2, level - 0.12, z - 0.03], [length / 2, level, z + 0.03]);
            for (let index = 0; index < bays; index++) loadBay(context, -length / 2 + index * bay + 0.1, level, half);
        }
        context.addBoxCollider({ x0: -length / 2 - 0.05, z0: -half - 0.05, x1: length / 2 + 0.05, z1: half + 0.05 });
    });

/**
 * A checkout lane: a counter with a conveyor belt, a till with its screen dark, a pole with the lane's
 * light on top, and the bagging shelf at the end. Customers come from -z and leave towards +z; the
 * cashier's seat is on the -x side.
 */
export const addCheckout = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('plasticWhite', [-0.35, 0, -1.4], [0.25, 0.85, 0.9], ['bottom']);
        mesh.box('rubber', [-0.05, 0.85, -1.4], [0.25, 0.87, 0.2]);
        mesh.box('chrome', [-0.06, 0.85, 0.25], [0.25, 0.9, 0.9]);
        mesh.box('metalDark', [-0.33, 0.85, 0.3], [-0.12, 1.1, 0.5]);
        mesh.box(lit ? 'screenGlow' : 'screen', [-0.32, 0.9, 0.29], [-0.13, 1.06, 0.3]);
        mesh.box('metalDark', [-0.3, 0.87, -0.1], [-0.1, 0.92, 0.15]);
        mesh.box('darkPaint', [-1.05, 0, 0.15], [-0.45, 0.04, 0.75], ['bottom']);
        mesh.cylinder('metalDark', [-0.75, 0.45], 0.03, [0.04, 0.5], { segments: 6 });
        mesh.cylinder('fabricDark', [-0.75, 0.45], 0.2, [0.5, 0.58], { segments: 10 });
        mesh.tube('chrome', [0.2, 0.9, -1.35], [0.2, 2.1, -1.35], 0.02, 6);
        mesh.box('signOrange', [0.08, 2.1, -1.47], [0.32, 2.34, -1.23]);
        if (lit) addGlow(context, 'neonWhite', {}, (slot) => mesh.box(slot, [0.1, 2.34, -1.45], [0.3, 2.37, -1.25]));
        context.addBoxCollider({ x0: -0.35, z0: -1.45, x1: 0.33, z1: 0.9 });
        context.addCircleCollider([-0.75, 0.45], 0.22);
    });
