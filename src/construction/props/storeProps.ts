import type { MaterialKey } from '../../materials/materialCatalog';
import { rectOf } from '../../shared/rect';
import type { Axis, PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';

/** A price tag on a stand at a room set's edge: a card with the store's stripe across its top, on a pole, a tripod or a clip. */
export const addPriceTag = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const high = random.range(0.85, 1.15);
        const foot = random.pick(['disc', 'disc', 'tripod', 'block'] as const);
        if (foot === 'disc') mesh.cylinder('chrome', [0, 0], 0.12, [0, 0.015], { segments: 10 });
        else if (foot === 'block') mesh.box('metalDark', [-0.08, 0, -0.08], [0.08, 0.03, 0.08]);
        else
            for (let leg = 0; leg < 3; leg++) {
                const angle = (leg / 3) * Math.PI * 2;
                mesh.tube('chrome', [0, 0.2, 0], [Math.cos(angle) * 0.12, 0.01, Math.sin(angle) * 0.12], 0.008, 4);
            }
        mesh.tube('chrome', [0, 0.015, 0], [0, high, 0], 0.01, 5);
        const card = random.pick(['plasticWhite', 'plasticWhite', 'fairCream', 'signOrange', 'plasticBeige'] as const);
        const wide = random.pick([0.16, 0.16, 0.2, 0.12]);
        const tall = random.pick([0.32, 0.32, 0.24, 0.4]);
        const cant = random.chance(0.3) ? random.range(-0.2, 0.2) : 0;
        const y = high + tall / 2 + 0.01;
        mesh.orientedBox(card, [0, y, 0], [wide * 2, tall, 0.02], [0, 0, cant]);
        mesh.orientedBox(
            random.pick(['signOrange', 'signOrange', 'roomSetNavy'] as const),
            [0, y + tall / 2 - 0.02, 0],
            [wide * 2 + 0.004, 0.062, 0.024],
            [0, 0, cant],
        );
        for (let line = random.integer(1, 3); line > 0; line--) {
            const row = y - line * 0.05 + 0.02;
            mesh.box('darkPaint', [-wide * 0.75, row, 0.011], [wide * 0.75 - line * 0.05, row + 0.012, 0.013]);
        }
        if (random.chance(0.2))
            mesh.box('signalRed', [wide - 0.06, y - tall / 2 + 0.03, 0.011], [wide, y - tall / 2 + 0.09, 0.014]);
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
    const { mesh, ceilingHeight, random } = context;
    const half = width / 2;
    const [hx, hz] = axis === 'x' ? [half, 0.025] : [0.025, half];
    const board = random.pick(['signOrange', 'signOrange', 'roomSetNavy', 'roomSetSage', 'showroomWall'] as const);
    const tall = random.pick([0.5, 0.5, 0.36, 0.7]);
    mesh.box(board, [x - hx, bottom, z - hz], [x + hx, bottom + tall, z + hz]);
    const [bx, bz] = axis === 'x' ? [half * 0.7, 0.03] : [0.03, half * 0.7];
    const strip = random.range(0.4, 0.6) * tall;
    mesh.box(
        'plasticWhite',
        [x - bx, bottom + tall / 2 - strip / 2, z - bz],
        [x + bx, bottom + tall / 2 + strip / 2, z + bz],
    );
    if (random.chance(0.35)) {
        // A small arrow board hung below it, pointing on.
        const [ax, az] = axis === 'x' ? [0.3, 0.02] : [0.02, 0.3];
        mesh.box('signOrange', [x - ax, bottom - 0.3, z - az], [x + ax, bottom - 0.05, z + az]);
    }
    const [sx, sz] = axis === 'x' ? [half * 0.7, 0] : [0, half * 0.7];
    for (const sign of [-1, 1])
        mesh.tube(
            'metalDark',
            [x + sign * sx, bottom + tall, z + sign * sz],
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
    mesh.tube(
        random.pick(['rubber', 'rubber', 'metalDark', 'chrome'] as const),
        [x, bottom + height, z],
        [x, ceilingHeight, z],
        0.005,
        3,
    );
    // A cone, a bell or a drum, now and then hung with its mate.
    const flare = random.pick([0.15, 0.3, 0.5, 1.0]);
    if (random.chance(0.12) && bottom + height + 0.4 < ceilingHeight)
        mesh.cylinder(options.shade, [x + radius * 1.6, z], radius * 0.6, [bottom + 0.3, bottom + 0.3 + height * 0.7], {
            topRadius: radius * 0.2,
            segments: 10,
            capped: false,
        });
    mesh.cylinder(options.shade, [x, z], radius, [bottom, bottom + height], {
        topRadius: radius * flare,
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

/** A low coffee table, round or oblong, in birch, teak or glass, a magazine or a bowl left at one end. */
export const addCoffeeTable = (context: ChunkContext, placement: PropPlacement, size: Vec2 = [1.1, 0.6]): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hx, hz] = [size[0] / 2, size[1] / 2];
        const wood = random.pick(['birch', 'birch', 'teak', 'woodPanel', 'plasticWhite'] as const);
        const high = random.range(0.36, 0.46);
        const kind = random.pick(['oblong', 'oblong', 'glass', 'round', 'nest'] as const);
        const end = random.chance(0.5) ? 1 : -1;
        if (kind === 'round') {
            const radius = Math.min(hx, hz) - 0.02;
            mesh.cylinder(wood, [0, 0], radius, [high - 0.04, high], { segments: 14 });
            for (let leg = 0; leg < 3; leg++) {
                const angle = (leg / 3) * Math.PI * 2 + 0.4;
                mesh.tube(
                    'chrome',
                    [Math.cos(angle) * radius * 0.7, high - 0.04, Math.sin(angle) * radius * 0.7],
                    [Math.cos(angle) * radius * 0.8, 0, Math.sin(angle) * radius * 0.8],
                    0.014,
                    5,
                );
            }
            context.addCircleCollider([0, 0], radius);
            context.addSurface(rectOf(-radius * 0.6, -radius * 0.6, radius * 0.6, radius * 0.6), high, 'table');
            return;
        }
        mesh.roundedBox(kind === 'glass' ? 'glass' : wood, [-hx, high - 0.04, -hz], [hx, high, hz], 0.01, 1);
        const [px, pz] = [end * (hx - 0.22), random.range(-hz + 0.15, hz - 0.15)];
        const left = random.next();
        if (left < 0.2)
            mesh.orientedBox('fabricDark', [px, high + 0.015, pz], [0.28, 0.025, 0.2], [0, random.range(-0.6, 0.6), 0]);
        else if (left < 0.32) mesh.cylinder('plasticWhite', [px, pz], 0.04, [high, high + 0.09], { segments: 6 });
        else if (left < 0.44)
            mesh.orientedBox('signOrange', [px, high + 0.015, pz], [0.2, 0.03, 0.14], [0, random.range(-0.8, 0.8), 0]);
        else if (left < 0.56) mesh.sphere('plasticWhite', [px, high + 0.05, pz], 0.05, 6);
        if (kind === 'nest') {
            mesh.roundedBox(wood, [-hx + 0.1, 0.26, -hz + 0.08], [hx - 0.1, 0.29, hz - 0.08], 0.008, 1);
            for (const x of [-hx + 0.12, hx - 0.14]) mesh.box(wood, [x, 0, -hz + 0.1], [x + 0.03, 0.26, hz - 0.1]);
        }
        for (const x of [-hx + 0.05, hx - 0.09])
            for (const z of [-hz + 0.05, hz - 0.09])
                mesh.box(kind === 'glass' ? 'chrome' : wood, [x, 0, z], [x + 0.04, high - 0.04, z + 0.04], ['bottom']);
        if (kind !== 'nest') mesh.box(wood, [-hx + 0.05, 0.12, -hz + 0.05], [hx - 0.05, 0.14, hz - 0.05]);
        context.addBoxCollider({ x0: -hx, z0: -hz, x1: hx, z1: hz });
        context.addSurface(
            end > 0
                ? rectOf(-hx + 0.06, -hz + 0.05, left < 0.56 ? hx - 0.5 : hx - 0.06, hz - 0.05)
                : rectOf(left < 0.56 ? -hx + 0.5 : -hx + 0.06, -hz + 0.05, hx - 0.06, hz - 0.05),
            high,
            'table',
        );
    });

/** A rack bay's load on its beam at `level`, from `x0`: flat packs on a pallet, cartons, rolls, or nothing. */
const loadBay = (context: ChunkContext, x0: number, level: number, half: number): void => {
    const { mesh, random } = context;
    if (random.chance(0.2)) return;

    mesh.box('woodPanel', [x0, level, -half + 0.05], [x0 + 1.2, level + 0.14, half - 0.05]);
    if (random.chance(0.7))
        mesh.box('woodPanel', [x0 + 1.3, level, -half + 0.05], [x0 + 2.5, level + 0.14, half - 0.05]);
    const kind = random.pick(['flat', 'flat', 'flat', 'cartons', 'rolls', 'wrapped'] as const);
    if (kind === 'cartons') {
        for (let carton = random.integer(3, 7); carton > 0; carton--) {
            const [wide, high, deep] = [random.range(0.3, 0.6), random.range(0.25, 0.5), random.range(0.3, 0.6)];
            const x = x0 + random.range(0, 2.2);
            const z = random.range(-half + 0.1 + deep / 2, half - 0.1 - deep / 2);
            mesh.orientedBox(
                random.pick(['cardboard', 'cardboard', 'woodPanel'] as const),
                [x + wide / 2, level + 0.14 + high / 2, z],
                [wide, high, deep],
                [0, random.range(-0.15, 0.15), 0],
                0.01,
            );
        }
        return;
    }
    if (kind === 'rolls') {
        for (let roll = random.integer(2, 5); roll > 0; roll--) {
            const x = x0 + random.range(0.2, 2.3);
            mesh.tube(
                random.pick(['bedroomRug', 'fabricDark', 'sofaOat', 'hotelCarpet'] as const),
                [x, level + 0.3, -half + 0.12],
                [x, level + 0.3, half - 0.12],
                0.14,
                8,
                true,
            );
        }
        return;
    }
    const slide = random.range(0, 0.25);
    const wrap = kind === 'wrapped';
    for (let pack = random.integer(2, 7) - 1; pack >= 0; pack--) {
        const y = level + 0.14 + pack * 0.11;
        const width = random.range(1.6, 2.45);
        const shift = pack > 0 ? random.range(-0.06, 0.06) + slide * (pack / 6) : 0;
        const thick = random.range(0.07, 0.1);
        mesh.box(
            wrap ? 'plasticWhite' : random.chance(0.12) ? 'woodPanel' : 'cardboard',
            [x0 + 0.02 + shift, y, -half + 0.08],
            [x0 + width + shift, y + thick, half - 0.08],
        );
    }
    if (random.chance(0.18)) {
        const lean = random.range(0.15, 0.4);
        mesh.orientedBox(
            'cardboard',
            [x0 + random.range(0.3, 2.2), level + 0.14 + 0.55, 0],
            [0.08, 1.1, 0.7],
            [0, 0, lean],
        );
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
        const { mesh, random } = context;
        const counter = random.pick(['plasticWhite', 'plasticWhite', 'birch', 'metalPaint', 'plasticBeige'] as const);
        mesh.box(counter, [-0.35, 0, -1.4], [0.25, 0.85, 0.9], ['bottom']);
        const stopped = random.chance(0.4);
        if (stopped) {
            const z = random.range(-1.2, 0);
            mesh.orientedBox('signOrange', [0.1, 0.97, z], [0.3, 0.16, 0.42], [0, random.range(-0.4, 0.4), 0]);
            if (random.chance(0.5)) mesh.orientedBox('cardboard', [0.1, 1.1, z], [0.2, 0.1, 0.25], [0, 0.3, 0]);
            if (random.chance(0.4))
                mesh.cylinder(
                    random.pick(['plasticRed', 'leaf', 'plasticWhite'] as const),
                    [0.12, z + 0.45],
                    0.05,
                    [0.87, 0.99],
                    { segments: 6 },
                );
        }
        if (random.chance(0.35)) mesh.box('metalDark', [-0.3, 0.8, 0.9], [-0.1, 0.84, 1.2]);
        mesh.box('rubber', [-0.05, 0.85, -1.4], [0.25, 0.87, 0.2]);
        // A divider bar lying across the belt, and a stack of baskets at its start.
        if (random.chance(0.5)) mesh.box('plasticWhite', [-0.05, 0.87, random.range(-0.9, -0.3)], [0.25, 0.9, -0.2]);
        mesh.box('chrome', [-0.06, 0.85, 0.25], [0.25, 0.9, 0.9]);
        mesh.box('metalDark', [-0.33, 0.85, 0.3], [-0.12, 1.1, 0.5]);
        mesh.box(lit ? 'screenGlow' : 'screen', [-0.32, 0.9, 0.29], [-0.13, 1.06, 0.3]);
        mesh.box('metalDark', [-0.3, 0.87, -0.1], [-0.1, 0.92, 0.15]);
        if (random.chance(0.25)) {
            // A till receipt run out and left curling off the edge.
            mesh.tube('plasticWhite', [-0.22, 1.1, 0.4], [-0.22, 0.95, 0.52], 0.006, 4);
            mesh.tube('plasticWhite', [-0.22, 0.95, 0.52], [-0.4, 0.5, 0.56], 0.004, 3);
        }
        mesh.box('darkPaint', [-1.05, 0, 0.15], [-0.45, 0.04, 0.75], ['bottom']);
        const stool = random.chance(0.7);
        const [seatX, seatZ] = [-0.75 + random.range(-0.05, 0.05), 0.45 + random.range(-0.1, 0.1)];
        mesh.cylinder('metalDark', [seatX, seatZ], 0.03, [0.04, 0.5], { segments: 6 });
        mesh.cylinder(
            random.pick(['fabricDark', 'fabricDark', 'plasticRed', 'velvet'] as const),
            [seatX, seatZ],
            0.2,
            [0.5, 0.58],
            { segments: 10 },
        );
        if (!stool) mesh.orientedBox('fabricDark', [seatX, 0.82, seatZ - 0.17], [0.34, 0.3, 0.05], [-0.1, 0, 0], 0.02);
        if (random.chance(0.85)) {
            mesh.tube('chrome', [0.2, 0.9, -1.35], [0.2, 2.1, -1.35], 0.02, 6);
            mesh.box('signOrange', [0.08, 2.1, -1.47], [0.32, 2.34, -1.23]);
            if (lit)
                addGlow(context, 'neonWhite', {}, (slot) => mesh.box(slot, [0.1, 2.34, -1.45], [0.3, 2.37, -1.25]));
        }
        context.addBoxCollider({ x0: -0.35, z0: -1.45, x1: 0.33, z1: 0.9 });
        context.addCircleCollider([seatX, seatZ], 0.22);
        context.addSurface(rectOf(-0.33, -1.35, -0.12, -0.2), 0.85, 'counter');
        if (!stopped) context.addSurface(rectOf(-0.02, -1.3, 0.23, -0.4), 0.87, 'counter');
        context.addSurface(rectOf(seatX - 0.14, seatZ - 0.14, seatX + 0.14, seatZ + 0.14), 0.58, 'seat');
    });
