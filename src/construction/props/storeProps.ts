import type { MaterialKey } from '../../materials/materialCatalog';
import { rectOf } from '../../shared/rect';
import type { Axis, PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { wayAlong } from '../elements/wayOn';

/** The finer parts of a price tag, drawn only where detail allows. */
const drawPriceTagDetails = (context: ChunkContext, high: number, wide: number, tall: number, y: number): void => {
    const { mesh } = context;
    mesh.cylinder('chrome', [0, 0], 0.016, [high - 0.03, high - 0.005], { segments: 6 });
    mesh.box('chrome', [-0.012, y - tall / 2 - 0.008, -0.012], [0.012, y - tall / 2 + 0.05, 0.012]);
    mesh.box('darkPaint', [-wide * 0.5, y - tall / 2 + 0.02, 0.0105], [wide * 0.5, y - tall / 2 + 0.04, 0.0112]);
    for (let bar = 0; bar < 7; bar++)
        mesh.box(
            'darkPaint',
            [-wide * 0.45 + bar * wide * 0.13, y - tall / 2 + 0.045, 0.0105],
            [-wide * 0.45 + bar * wide * 0.13 + 0.004 + (bar % 3) * 0.003, y - tall / 2 + 0.075, 0.0108],
        );
    mesh.box('darkPaint', [-wide * 0.6, y + tall * 0.1, 0.0105], [wide * 0.2, y + tall * 0.28, 0.0112]);
};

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
        context.withDetail('price-tag', () => drawPriceTagDetails(context, high, wide, tall, y), true);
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
        // A small board hung below it.
        const [ax, az] = axis === 'x' ? [0.3, 0.02] : [0.02, 0.3];
        mesh.box('signOrange', [x - ax, bottom - 0.3, z - az], [x + ax, bottom - 0.05, z + az]);
    }
    context.withDetail('hanging-sign', () => {
        const [ex, ez] = axis === 'x' ? [half, 0.032] : [0.032, half];
        mesh.box('metalDark', [x - ex, bottom - 0.01, z - ez], [x + ex, bottom + 0.012, z + ez]);
        mesh.box('metalDark', [x - ex, bottom + tall - 0.012, z - ez], [x + ex, bottom + tall + 0.01, z + ez]);
        const [px, pz] = axis === 'x' ? [half * 0.7, 0] : [0, half * 0.7];
        for (const sign of [-1, 1]) {
            mesh.sphere('chrome', [x + sign * px, bottom + tall + 0.012, z + sign * pz], 0.012, 5);
            mesh.cylinder('metalDark', [x + sign * px, z + sign * pz], 0.025, [ceilingHeight - 0.006, ceilingHeight], {
                segments: 6,
            });
        }
    });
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

/** An arrow painted on the floor at `center`, along `axis` the way on; none where the way on lies off to the side. */
export const addFloorArrow = (context: ChunkContext, center: Vec2, axis: Axis, length = 0.9): void => {
    const [cx, cz] = center;
    const way = wayAlong(context, [cx, 0, cz], axis === 'x' ? [1, 0, 0] : [0, 0, 1]);
    if (!way) return;

    const [dx, dz] = axis === 'x' ? [way, 0] : [0, way];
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
    context.withDetail('floor-arrow', () => {
        const grow = 1.14;
        context.mesh.polygon(
            'plasticWhite',
            outline.map(([x, z]): Vec2 => [cx + (x - cx) * grow, cz + (z - cz) * grow]),
            0.002,
        );
    });
};

/** Arrows down the middle of an aisle along `axis` at `across`, from `start`: the way on, as the store wants you to walk. */
export const addAisleArrows = (context: ChunkContext, axis: Axis, across: number, start = 1.6): void => {
    for (let along = start; along < context.size - 1; along += 2.8)
        addFloorArrow(context, axis === 'x' ? [along, across] : [across, along], axis);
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
    context.withDetail('pendant', () => {
        mesh.cylinder('metalDark', [x, z], 0.05, [ceilingHeight - 0.03, ceilingHeight], { segments: 8 });
        mesh.cylinder('chrome', [x, z], 0.02, [bottom + height - 0.02, bottom + height + 0.03], { segments: 6 });
        mesh.cylinder('brass', [x, z], radius * 1.015, [bottom, bottom + 0.012], { segments: 12, capped: false });
        mesh.cylinder('plasticWhite', [x, z], radius * 0.96, [bottom + 0.004, bottom + height - 0.004], {
            topRadius: radius * flare * 0.96,
            segments: 12,
            capped: false,
        });
        mesh.cylinder('chrome', [x, z], 0.012, [bottom + 0.03, bottom + 0.07], { segments: 5 });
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

/** The finer parts of a coffee table, drawn only where detail allows. */
const drawCoffeeTableDetails = (context: ChunkContext, high: number, radius: number): void => {
    const { mesh } = context;
    mesh.cylinder('chrome', [0, 0], radius * 0.78, [high - 0.055, high - 0.04], { segments: 14 });
    for (let leg = 0; leg < 3; leg++) {
        const angle = (leg / 3) * Math.PI * 2 + 0.4;
        mesh.cylinder('rubber', [Math.cos(angle) * radius * 0.8, Math.sin(angle) * radius * 0.8], 0.016, [0, 0.012], {
            segments: 6,
        });
    }
    mesh.cylinder('rubber', [0, 0], radius + 0.002, [high - 0.03, high - 0.01], {
        segments: 16,
        capped: false,
    });
};

/** The four legs of an oblong coffee table, its low shelf and, in the finer drawing, the rails and feet that hold them. */
const drawCoffeeTableLegs = (
    context: ChunkContext,
    kind: 'glass' | 'nest' | 'oblong',
    wood: MaterialKey,
    hx: number,
    hz: number,
    high: number,
): void => {
    const { mesh } = context;
    for (const x of [-hx + 0.05, hx - 0.09])
        for (const z of [-hz + 0.05, hz - 0.09])
            mesh.box(kind === 'glass' ? 'chrome' : wood, [x, 0, z], [x + 0.04, high - 0.04, z + 0.04], ['bottom']);
    if (kind !== 'nest') mesh.box(wood, [-hx + 0.05, 0.12, -hz + 0.05], [hx - 0.05, 0.14, hz - 0.05]);
    context.withDetail('coffee-table', () => {
        const rail = kind === 'glass' ? 'chrome' : wood;
        mesh.box(rail, [-hx + 0.08, high - 0.075, -hz + 0.07], [hx - 0.08, high - 0.04, -hz + 0.09]);
        mesh.box(rail, [-hx + 0.08, high - 0.075, hz - 0.09], [hx - 0.08, high - 0.04, hz - 0.07]);
        for (const x of [-hx + 0.07, hx - 0.07])
            for (const z of [-hz + 0.07, hz - 0.07])
                mesh.cylinder(kind === 'glass' ? 'rubber' : 'brass', [x, z], 0.022, [0, 0.014], { segments: 6 });
        if (kind === 'glass')
            for (const x of [-hx + 0.05, hx - 0.09])
                mesh.box('chrome', [x - 0.005, high - 0.045, -hz + 0.04], [x + 0.045, high - 0.04, hz - 0.04]);
    });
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
            context.withDetail('coffee-table', () => drawCoffeeTableDetails(context, high, radius));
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
        drawCoffeeTableLegs(context, kind, wood, hx, hz, high);
        context.addBoxCollider({ x0: -hx, z0: -hz, x1: hx, z1: hz });
        context.addSurface(
            end > 0
                ? rectOf(-hx + 0.06, -hz + 0.05, left < 0.56 ? hx - 0.5 : hx - 0.06, hz - 0.05)
                : rectOf(left < 0.56 ? -hx + 0.5 : -hx + 0.06, -hz + 0.05, hx - 0.06, hz - 0.05),
            high,
            'table',
        );
    });

/** The finer parts of a load bay, drawn only where detail allows. */
const drawLoadBayDetails = (
    context: ChunkContext,
    level: number,
    z: number,
    wide: number,
    high: number,
    deep: number,
    x: number,
    stuff: 'cardboard' | 'woodPanel',
    turn: number,
): void => {
    const { mesh } = context;
    if (stuff === 'cardboard')
        mesh.orientedBox(
            'plasticBeige',
            [x + wide / 2, level + 0.14 + high + 0.002, z],
            [0.05, 0.003, deep],
            [0, turn, 0],
        );
    mesh.orientedBox(
        'plasticWhite',
        [
            x + wide / 2 + Math.sin(turn) * (deep / 2),
            level + 0.14 + high * 0.6,
            z + Math.cos(turn) * (deep / 2 + 0.002),
        ],
        [wide * 0.4, high * 0.25, 0.003],
        [0, turn, 0],
    );
};

/** Cartons of every size dropped on a rack bay, each turned a little off square. */
const drawBayCartons = (context: ChunkContext, x0: number, level: number, half: number): void => {
    const { mesh, random } = context;
    for (let carton = random.integer(3, 7); carton > 0; carton--) {
        const [wide, high, deep] = [random.range(0.3, 0.6), random.range(0.25, 0.5), random.range(0.3, 0.6)];
        const x = x0 + random.range(0, 2.2);
        const z = random.range(-half + 0.1 + deep / 2, half - 0.1 - deep / 2);
        const stuff = random.pick(['cardboard', 'cardboard', 'woodPanel'] as const);
        const turn = random.range(-0.15, 0.15);
        mesh.orientedBox(stuff, [x + wide / 2, level + 0.14 + high / 2, z], [wide, high, deep], [0, turn, 0], 0.01);
        context.withDetail(
            `carton${carton}`,
            () => drawLoadBayDetails(context, level, z, wide, high, deep, x, stuff, turn),
            true,
        );
    }
};

/** Rolls of carpet and cloth laid along a rack bay. */
const drawBayRolls = (context: ChunkContext, x0: number, half: number, level: number): void => {
    const { mesh, random } = context;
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
};

/** A rack bay's load on its beam at `level`, from `x0`: flat packs on a pallet, cartons, rolls, or nothing. */
const loadBay = (context: ChunkContext, x0: number, level: number, half: number): void => {
    const { mesh, random } = context;
    if (random.chance(0.2)) return;

    mesh.box('woodPanel', [x0, level, -half + 0.05], [x0 + 1.2, level + 0.14, half - 0.05]);
    const second = random.chance(0.7);
    if (second) mesh.box('woodPanel', [x0 + 1.3, level, -half + 0.05], [x0 + 2.5, level + 0.14, half - 0.05]);
    context.withDetail(
        'pallets',
        () => {
            for (const start of second ? [x0, x0 + 1.3] : [x0])
                for (const side of [-1, 1]) {
                    const z = side * (half - 0.05);
                    for (const opening of [0, 1])
                        mesh.box(
                            'darkPaint',
                            [start + 0.17 + opening * 0.52, level + 0.02, z],
                            [start + 0.51 + opening * 0.52, level + 0.09, z + side * 0.002],
                        );
                    mesh.box('darkPaint', [start, level + 0.098, z], [start + 1.2, level + 0.104, z + side * 0.002]);
                }
        },
        true,
    );
    const kind = random.pick(['flat', 'flat', 'flat', 'cartons', 'rolls', 'wrapped'] as const);
    if (kind === 'cartons') {
        drawBayCartons(context, x0, level, half);
        return;
    }
    if (kind === 'rolls') {
        drawBayRolls(context, x0, half, level);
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

/** The finer parts of a pallet rack, drawn only where detail allows. */
const drawPalletRackDetails = (
    context: ChunkContext,
    bays: number,
    bay: number,
    half: number,
    length: number,
    levels: number[],
): void => {
    const { mesh } = context;
    // A bin's location card on each beam's face: white, three dark bars where its numbers run.
    for (const level of levels)
        for (let index = 0; index < bays && level > 0; index++)
            for (const side of [-1, 1]) {
                const [x, z] = [-length / 2 + index * bay + 0.35, side * (half + 0.032)];
                mesh.box('plasticWhite', [x, level - 0.1, z - 0.002], [x + 0.3, level - 0.03, z + 0.002]);
                for (let bar = 0; bar < 3; bar++)
                    mesh.box(
                        'darkPaint',
                        [x + 0.03 + bar * 0.09, level - 0.085, z + side * 0.002],
                        [x + 0.05 + bar * 0.09, level - 0.045, z + side * 0.0035],
                    );
            }
    for (let post = 0; post <= bays; post++) {
        const x = -length / 2 + post * bay;
        for (const z of [-half, half]) {
            mesh.box('metalDark', [x - 0.09, 0, z - 0.09], [x + 0.09, 0.012, z + 0.09]);
            mesh.box(
                'plasticWhite',
                [x - 0.05, 1.3, z + Math.sign(z) * 0.04],
                [x + 0.05, 1.45, z + Math.sign(z) * 0.0415],
            );
            mesh.box('signOrange', [x - 0.045, 0, z - 0.045], [x + 0.045, 0.3, z + 0.045]);
            for (const y of [0.4, 0.7]) mesh.sphere('chrome', [x, y, z + Math.sign(z) * 0.042], 0.008, 4);
        }
    }
};

/**
 * Pallet racking along x, `bays` of 2.7 m and 1.1 m deep, its beams at `levels` heights, each bay holding
 * flat-packed boxes on a pallet or nothing and, in the finer drawing, a location card on its beam. Its
 * footprint is `bays * 2.7` by 1.1.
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
        context.withDetail(
            'rack-uprights',
            () => drawPalletRackDetails(context, bays, bay, half, length, levels),
            true,
        );
        for (const level of levels) {
            for (const z of level > 0 ? [-half, half] : [])
                mesh.box('signOrange', [-length / 2, level - 0.12, z - 0.03], [length / 2, level, z + 0.03]);
            for (let index = 0; index < bays; index++) loadBay(context, -length / 2 + index * bay + 0.1, level, half);
        }
        context.addBoxCollider({ x0: -length / 2 - 0.05, z0: -half - 0.05, x1: length / 2 + 0.05, z1: half + 0.05 });
    });

/** The finer parts of a checkout, drawn only where detail allows. */
const drawCheckoutDetails = (context: ChunkContext, numbered: boolean): void => {
    const { mesh } = context;
    for (const x of [-0.07, 0.27]) mesh.box('chrome', [x - 0.01, 0.85, -1.4], [x + 0.01, 0.9, 0.2]);
    mesh.tube('chrome', [-0.05, 0.86, -1.39], [0.25, 0.86, -1.39], 0.015, 5);
    for (let seam = 0; seam < 8; seam++)
        mesh.box('darkPaint', [-0.05, 0.87, -1.3 + seam * 0.18], [0.25, 0.8705, -1.288 + seam * 0.18]);
    mesh.box('screen', [0.0, 0.9, 0.35], [0.2, 0.902, 0.75]);
    mesh.box('darkPaint', [0.02, 0.902, 0.52], [0.18, 0.9025, 0.56]);
    mesh.tube('metalDark', [0.15, 0.9, 0.82], [0.15, 0.95, 0.82], 0.01, 5);
    mesh.orientedBox('metalDark', [0.15, 0.97, 0.82], [0.1, 0.03, 0.12], [0.5, 0, 0], 0.005);
    for (let key = 0; key < 9; key++)
        mesh.orientedBox(
            'plasticWhite',
            [0.115 + (key % 3) * 0.03, 0.985 + Math.floor(key / 3) * 0.01, 0.8 + Math.floor(key / 3) * 0.032],
            [0.022, 0.006, 0.02],
            [0.5, 0, 0],
        );
    mesh.box('metalPaint', [-0.37, 0.7, 0.3], [-0.35, 0.82, 0.8]);
    mesh.box('chrome', [-0.38, 0.77, 0.45], [-0.37, 0.79, 0.65]);
    mesh.box('plasticWhite', [-0.33, 0.9, 0.55], [-0.2, 0.96, 0.63]);
    mesh.tube('chrome', [0.2, 0.9, 0.85], [0.2, 1.2, 0.85], 0.008, 4);
    mesh.tube('chrome', [0.2, 1.2, 0.85], [0.1, 1.2, 0.85], 0.008, 4);
    mesh.ellipsoid('plasticWhite', [0.15, 1.1, 0.85], [0.03, 0.09, 0.04], [0, 1, 0], 0, 6);
    mesh.box('darkPaint', [-0.352, 0.0, -1.4], [-0.35, 0.06, 0.9]);
    if (numbered) {
        mesh.box('darkPaint', [0.15, 2.15, -1.4705], [0.17, 2.29, -1.47]);
        mesh.box('darkPaint', [0.17, 2.27, -1.4705], [0.25, 2.29, -1.47]);
        mesh.box('darkPaint', [0.17, 2.15, -1.4705], [0.25, 2.17, -1.47]);
    }
};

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
        const numbered = random.chance(0.85);
        if (numbered) {
            mesh.tube('chrome', [0.2, 0.9, -1.35], [0.2, 2.1, -1.35], 0.02, 6);
            mesh.box('signOrange', [0.08, 2.1, -1.47], [0.32, 2.34, -1.23]);
            if (lit)
                addGlow(context, 'neonWhite', {}, (slot) => mesh.box(slot, [0.1, 2.34, -1.45], [0.3, 2.37, -1.25]));
        }
        context.withDetail('checkout', () => drawCheckoutDetails(context, numbered));
        context.addBoxCollider({ x0: -0.35, z0: -1.45, x1: 0.33, z1: 0.9 });
        context.addCircleCollider([seatX, seatZ], 0.22);
        context.addSurface(rectOf(-0.33, -1.35, -0.12, -0.2), 0.85, 'counter');
        if (!stopped) context.addSurface(rectOf(-0.02, -1.3, 0.23, -0.4), 0.87, 'counter');
        context.addSurface(rectOf(seatX - 0.14, seatZ - 0.14, seatX + 0.14, seatZ + 0.14), 0.58, 'seat');
    });

/** What a standing lamp's shade is: a drum, a cone, a ball, or a bell, in linen, red or black. */
type ShadeKind = 'drum' | 'cone' | 'ball' | 'bell' | 'cylinder';

/** The finer parts of a lamp stand, drawn only where detail allows. */
const drawLampStandDetails = (
    context: ChunkContext,
    high: number,
    kind: ShadeKind,
    stem: 'birch' | 'brass' | 'chrome' | 'metalDark',
    radius: number,
    bottom: number,
    top: number,
): void => {
    const { mesh } = context;
    mesh.cylinder(stem, [0, 0], 0.15, [0.025, 0.035], { segments: 12 });
    mesh.cylinder(stem, [0, 0], 0.03, [0.035, 0.08], { topRadius: 0.014, segments: 8 });
    mesh.cylinder(stem, [0, 0], 0.02, [high - 0.04, high - 0.02], { segments: 6 });
    for (let spoke = 0; spoke < 3; spoke++) {
        const angle = (spoke / 3) * Math.PI * 2;
        mesh.tube(
            stem,
            [0, high - 0.03, 0],
            [Math.cos(angle) * radius * 0.9, bottom, Math.sin(angle) * radius * 0.9],
            0.003,
            3,
        );
    }
    mesh.sphere(stem, [0, kind === 'ball' ? high + 0.12 + radius * 0.85 : top, 0], 0.016, 5);
    mesh.tube('rubber', [0.012, 0.004, 0.0], [0.4, 0.004, 0.18], 0.004, 3);
};

/**
 * A standing lamp for the lighting department: a foot, a stem of its own make and a shade of one of five
 * shapes. A lit one glows; most stand dark, and only one in a few casts any light.
 */
export const addLampStand = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { lit: boolean; castsLight?: boolean } = { lit: false },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const high = random.range(1.2, 1.85);
        const shade = random.pick([
            'lampShadeLinen',
            'lampShadeLinen',
            'lampShadeRed',
            'lampShadeBlack',
            'plasticWhite',
        ] as const);
        const kind = random.weighted<ShadeKind>({ drum: 3, cone: 2.5, ball: 1.5, bell: 1.2, cylinder: 1 });
        const stem = random.pick(['brass', 'chrome', 'metalDark', 'birch'] as const);
        mesh.cylinder(stem, [0, 0], 0.17, [0, 0.025], { segments: 12 });
        mesh.tube(stem, [0, 0.02, 0], [0, high, 0], random.range(0.01, 0.016), 5);
        if (random.chance(0.25)) mesh.sphere(stem, [0, random.range(0.4, 0.8), 0], 0.05, 6);
        const radius = random.range(0.16, 0.26);
        const [bottom, top] = [high - 0.02, high + random.range(0.2, 0.3)];
        if (kind === 'ball') mesh.sphere(shade, [0, high + 0.12, 0], radius * 0.85, 10);
        else if (kind === 'cylinder')
            mesh.cylinder(shade, [0, 0], radius * 0.7, [bottom, top], { segments: 12, capped: false });
        else if (kind === 'bell')
            mesh.cylinder(shade, [0, 0], radius * 1.2, [bottom, top], {
                topRadius: radius * 0.3,
                segments: 12,
                capped: false,
            });
        else if (kind === 'cone')
            mesh.cylinder(shade, [0, 0], radius * 1.1, [bottom, top], {
                topRadius: radius * 0.5,
                segments: 12,
                capped: false,
            });
        else mesh.cylinder(shade, [0, 0], radius, [bottom, top], { segments: 12, capped: false });
        if (options.lit)
            addGlow(
                context,
                'bulbWarm',
                {
                    lightPosition: options.castsLight ? [0, high + 0.1, 0] : undefined,
                    candela: options.castsLight ? 3 : 0,
                },
                (slot) => mesh.sphere(slot, [0, high + 0.06, 0], 0.045, 6),
            );
        else mesh.sphere('deadBulb', [0, high + 0.06, 0], 0.04, 6);
        if (random.chance(0.3)) mesh.box('plasticWhite', [0.16, 0.3, 0.0], [0.17, 0.4, 0.07]);
        context.withDetail('lamp', () => drawLampStandDetails(context, high, kind, stem, radius, bottom, top), true);
        context.addCircleCollider([0, 0], 0.2);
    });

/** The finer parts of a display kitchen, drawn only where detail allows. */
const drawDisplayKitchenDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    doors: number,
    hobAt: number,
    sinkAt: number,
): void => {
    const { mesh } = context;
    for (let knob = 0; knob < 4; knob++) {
        const x = hobAt - 0.15 + knob * 0.1;
        mesh.tube('chrome', [x, 0.8, 0.3], [x, 0.8, 0.325], 0.014, 6, true);
        mesh.box('darkPaint', [x - 0.003, 0.8, 0.325], [x + 0.003, 0.82, 0.3265]);
    }
    mesh.box('darkPaint', [hobAt - 0.25, 0.3, 0.3], [hobAt + 0.25, 0.7, 0.3015]);
    mesh.box('glass', [hobAt - 0.22, 0.34, 0.3015], [hobAt + 0.22, 0.62, 0.303]);
    mesh.tube('chrome', [hobAt - 0.24, 0.66, 0.34], [hobAt + 0.24, 0.66, 0.34], 0.012, 5);
    for (const x of [hobAt - 0.2, hobAt + 0.2]) mesh.tube('chrome', [x, 0.66, 0.3], [x, 0.66, 0.34], 0.01, 4);
    mesh.box('darkPaint', [sinkAt - 0.3, 0.9, -0.18], [sinkAt + 0.2, 0.912, 0.14]);
    mesh.tube('chrome', [sinkAt, 1.2, -0.12], [sinkAt, 1.14, -0.12], 0.012, 4);
    mesh.box('chrome', [sinkAt + 0.1, 0.9, -0.3], [sinkAt + 0.14, 0.95, -0.27]);
    for (let unit = 0; unit < doors; unit++) {
        const x = -half + (unit * length) / doors;
        if (Math.abs(x + length / doors / 2 - hobAt) < 0.5) continue;
        mesh.box('chrome', [x + length / doors - 0.1, 1.52, -0.05], [x + length / doors - 0.08, 1.7, -0.03]);
    }
    mesh.cylinder('metalDark', [hobAt, -0.2], 0.25, [1.66, 1.67], { segments: 10 });
    if (context.ceilingHeight > 2.4)
        mesh.cylinder('chrome', [hobAt, -0.2], 0.1, [2.3, context.ceilingHeight], { segments: 8 });
};

/** An island off the front of a display kitchen: a block with a worktop and two stools drawn up. */
const drawKitchenIsland = (context: ChunkContext, front: MaterialKey, top: MaterialKey, half: number): void => {
    const { mesh, random } = context;
    const [ihalf, iz] = [Math.min(half, 1.2), 1.6];
    mesh.box(front, [-ihalf, 0, iz - 0.45], [ihalf, 0.9, iz + 0.45]);
    mesh.box(top, [-ihalf - 0.03, 0.9, iz - 0.5], [ihalf + 0.03, 0.94, iz + 0.5]);
    for (const x of [-ihalf + 0.4, ihalf - 0.4]) {
        mesh.cylinder('metalDark', [x, iz + 0.75], 0.025, [0.04, 0.68], { segments: 6 });
        context.withDetail(
            `stool${x}`,
            () => {
                mesh.cylinder('chrome', [x, iz + 0.75], 0.14, [0.24, 0.252], { segments: 8, capped: false });
                mesh.cylinder('metalDark', [x, iz + 0.75], 0.11, [0.0, 0.012], { segments: 8 });
                mesh.cylinder('chrome', [x, iz + 0.75], 0.034, [0.64, 0.68], { segments: 6 });
            },
            true,
        );
        mesh.cylinder(random.pick(['fabricDark', 'plasticRed', 'birch'] as const), [x, iz + 0.75], 0.17, [0.68, 0.74], {
            segments: 10,
        });
    }
    context.addSurface({ x0: -ihalf, z0: iz - 0.4, x1: ihalf, z1: iz + 0.4 }, 0.94, 'counter');
    context.addBoxCollider({ x0: -ihalf - 0.04, z0: iz - 0.52, x1: ihalf + 0.04, z1: iz + 0.52 });
};

/**
 * A display kitchen run along +x, its doors to +z: base cabinets with a worktop, a hob or a sink, wall
 * units over in the colour of the fronts, tile between. An island, if `island`, stands off its front.
 */
export const addDisplayKitchen = (
    context: ChunkContext,
    placement: PropPlacement,
    length = 3.6,
    island = false,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const front = random.pick([
            'kitchenWhite',
            'kitchenGreen',
            'kitchenBlack',
            'kitchenRed',
            'birch',
            'storePine',
        ] as const);
        const top = random.pick(['laminate', 'metalPaint', 'plasticWhite', 'woodPanel', 'marbleWhite'] as const);
        mesh.box('darkPaint', [-half, 0, -0.28], [half, 0.1, 0.28]);
        mesh.box(front, [-half, 0.1, -0.3], [half, 0.86, 0.3]);
        mesh.box(top, [-half - 0.01, 0.86, -0.32], [half + 0.01, 0.9, 0.32]);
        const doors = Math.max(2, Math.round(length / 0.6));
        for (let door = 1; door < doors; door++) {
            const x = -half + (door * length) / doors;
            mesh.box('darkPaint', [x - 0.004, 0.12, 0.3], [x + 0.004, 0.84, 0.303]);
            mesh.box('chrome', [x - 0.12, 0.7, 0.3], [x - 0.1, 0.82, 0.325]);
        }
        const hobAt = random.range(-half + 0.8, half - 0.8);
        mesh.box('metalDark', [hobAt - 0.3, 0.9, -0.2], [hobAt + 0.3, 0.915, 0.2]);
        for (const [x, z] of [
            [-0.14, -0.08],
            [0.14, -0.08],
            [-0.14, 0.1],
            [0.14, 0.1],
        ] as const)
            mesh.cylinder('chrome', [hobAt + x, z], 0.06, [0.915, 0.92], { segments: 8 });
        const sinkAt = hobAt > 0 ? -half + 0.7 : half - 0.7;
        mesh.box('chrome', [sinkAt - 0.35, 0.895, -0.22], [sinkAt + 0.35, 0.905, 0.2]);
        mesh.tube('chrome', [sinkAt, 0.9, -0.28], [sinkAt, 1.2, -0.28], 0.015, 5);
        mesh.tube('chrome', [sinkAt, 1.2, -0.28], [sinkAt, 1.2, -0.12], 0.015, 5);
        // The wall side: tile up to the wall units, units over most of the run, a hood over the hob.
        mesh.box(
            front === 'kitchenWhite' ? 'storeSageTile' : 'storeMustardTile',
            [-half, 0.9, -0.34],
            [half, 1.5, -0.32],
        );
        for (let unit = 0; unit < doors; unit++) {
            if (random.chance(0.2)) continue;
            const x = -half + (unit * length) / doors;
            if (Math.abs(x + length / doors / 2 - hobAt) < 0.5) continue;
            mesh.box(front, [x + 0.01, 1.5, -0.34], [x + length / doors - 0.01, 2.2, -0.05]);
        }
        mesh.cylinder('chrome', [hobAt, -0.2], 0.28, [1.65, 2.3], { topRadius: 0.1, segments: 8, capped: false });
        if (random.chance(0.4)) {
            mesh.cylinder('plasticWhite', [-half + 0.4, 0.05], 0.06, [0.9, 1.0], { segments: 6 });
            mesh.cylinder('plasticWhite', [-half + 0.55, 0.0], 0.05, [0.9, 0.98], { segments: 6 });
        }
        context.withDetail('display-kitchen', () =>
            drawDisplayKitchenDetails(context, length, half, doors, hobAt, sinkAt),
        );
        context.addSurface({ x0: -half + 0.1, z0: -0.2, x1: half - 0.1, z1: 0.25 }, 0.9, 'counter');
        context.addBoxCollider({ x0: -half - 0.02, z0: -0.35, x1: half + 0.02, z1: 0.35 });
        if (island) {
            drawKitchenIsland(context, front, top, half);
        }
    });

/** The finer parts of a rug rack, drawn only where detail allows. */
const drawRugRackDetails = (context: ChunkContext, half: number, high: number, frontSwing: number): void => {
    const { mesh } = context;
    for (const x of [-half - 0.04, half + 0.04]) {
        mesh.box('metalDark', [x - 0.04, 0, -0.32], [x + 0.04, 0.012, 0.32]);
        mesh.sphere('chrome', [x, high + 0.05, -0.28], 0.016, 5);
        mesh.sphere('chrome', [x, high + 0.05, 0.28], 0.016, 5);
        mesh.box('metalPaint', [x - 0.025, 0.9, -0.24], [x + 0.025, 0.93, 0.24]);
    }
    for (let hook = 0; hook < 4; hook++)
        mesh.sphere('chrome', [-half + 0.15 + (hook * (half * 2 - 0.3)) / 3, high - 0.05, 0], 0.014, 5);
    if (frontSwing === 0) {
        const [width, tall, centre] = [half * 2 - 0.04, high - 0.3, high * 0.5 - 0.1];
        for (const y of [centre - tall / 2 + 0.06, centre + tall / 2 - 0.06])
            mesh.box('darkPaint', [-width / 2 + 0.05, y - 0.02, 0.211], [width / 2 - 0.05, y + 0.02, 0.2135]);
        for (const x of [-width / 2 + 0.07, width / 2 - 0.07])
            mesh.box(
                'darkPaint',
                [x - 0.02, centre - tall / 2 + 0.06, 0.211],
                [x + 0.02, centre + tall / 2 - 0.06, 0.2135],
            );
        mesh.box(
            'plasticWhite',
            [width / 2 - 0.3, centre + tall / 2 - 0.3, 0.211],
            [width / 2 - 0.16, centre + tall / 2 - 0.2, 0.2125],
        );
        mesh.box('plasticWhite', [-width / 2, centre - tall / 2 - 0.05, 0.19], [width / 2, centre - tall / 2, 0.21]);
    }
};

/** A rack of rugs hung on a flip-through frame: a row of woven rugs one behind the other, the front one half turned. */
export const addRugRack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, high] = [random.range(0.7, 1.0), random.range(1.9, 2.4)];
        for (const x of [-half - 0.04, half + 0.04]) {
            mesh.box('metalPaint', [x - 0.03, 0, -0.3], [x + 0.03, high, -0.24]);
            mesh.box('metalPaint', [x - 0.03, 0, 0.24], [x + 0.03, high, 0.3]);
            mesh.box('metalPaint', [x - 0.03, 0, -0.3], [x + 0.03, 0.04, 0.3]);
        }
        mesh.box('metalPaint', [-half - 0.07, high, -0.3], [half + 0.07, high + 0.04, 0.3]);
        mesh.tube('chrome', [-half, high - 0.03, 0], [half, high - 0.03, 0], 0.015, 5);
        const count = random.integer(4, 7);
        let frontSwing = 0;
        for (let rug = 0; rug < count; rug++) {
            const z = -0.2 + (rug / (count - 1)) * 0.4;
            const swing = rug === count - 1 && random.chance(0.4) ? random.range(0.3, 0.8) : 0;
            frontSwing = swing;
            mesh.orientedBox(
                random.pick(['rugRed', 'rugBlue', 'rugOchre', 'bedroomRug', 'hotelCarpet'] as const),
                [0, high * 0.5 - 0.1, z],
                [half * 2 - 0.04, high - 0.3, 0.02],
                [swing, 0, 0],
            );
        }
        context.withDetail('rug-rack', () => drawRugRackDetails(context, half, high, frontSwing), true);
        context.addBoxCollider({ x0: -half - 0.08, z0: -0.31, x1: half + 0.08, z1: 0.31 });
    });

/** The finer parts of a goods bin, drawn only where detail allows. */
const drawGoodsBinDetails = (
    context: ChunkContext,
    hw: number,
    hd: number,
    high: number,
    bin: 'binPlastic' | 'metalPaint' | 'plasticRed' | 'storeCorrugated' | 'storePine',
): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) {
        mesh.box('darkPaint', [-0.09, high - 0.13, side * hd], [0.09, high - 0.09, side * hd + side * 0.002]);
        for (const x of [-hw + 0.02, hw - 0.02])
            mesh.box(
                bin,
                [x - 0.02, high - 0.22, side * hd - side * 0.004],
                [x + 0.02, high, side * hd + side * 0.012],
            );
    }
    for (const z of [-hd + 0.02, hd - 0.02])
        mesh.tube('metalDark', [-hw + 0.02, 0.08, z], [hw - 0.02, 0.08, z], 0.008, 4);
    for (const x of [-hw + 0.02, hw - 0.02])
        for (const z of [-hd + 0.02, hd - 0.02]) mesh.cylinder('rubber', [x, z], 0.022, [0, 0.014], { segments: 6 });
    for (const line of [0, 1])
        mesh.box(
            'darkPaint',
            [-0.08, high - 0.115 - line * 0.03, hd + 0.01],
            [0.04 + line * 0.02, high - 0.105 - line * 0.03, hd + 0.0108],
        );
    mesh.box('chrome', [-0.012, high - 0.07, hd], [0.012, high - 0.05, hd + 0.014]);
};

/** The loose goods heaped in a market bin, eighteen of them scattered over its floor. */
const drawBinGoods = (
    context: ChunkContext,
    goods: 'balls' | 'bowls' | 'candles' | 'cushions' | 'cutlery' | 'mugs',
    hw: number,
    hd: number,
    high: number,
): void => {
    const { mesh, random } = context;
    for (let item = 0; item < 18; item++) {
        const x = random.range(-hw + 0.08, hw - 0.08);
        const z = random.range(-hd + 0.08, hd - 0.08);
        const y = high - 0.2 + random.range(0, 0.07);
        if (goods === 'cutlery')
            mesh.orientedBox(
                'cutlery',
                [x, y + 0.02, z],
                [0.18, 0.012, 0.025],
                [0, random.range(0, 3), random.range(-0.3, 0.3)],
            );
        else if (goods === 'mugs')
            mesh.cylinder(
                random.pick(['plasticWhite', 'signOrange', 'roomSetNavy', 'roomSetSage'] as const),
                [x, z],
                0.045,
                [y, y + 0.09],
                { segments: 8 },
            );
        else if (goods === 'balls')
            mesh.sphere(
                random.pick(['plasticRed', 'toyBlue', 'toyYellow', 'plasticWhite'] as const),
                [x, y + 0.06, z],
                0.06,
                8,
            );
        else if (goods === 'candles')
            mesh.cylinder(
                random.pick(['plasticWhite', 'plasticBeige', 'signalRed'] as const),
                [x, z],
                0.035,
                [y, y + 0.14],
                { segments: 6 },
            );
        else if (goods === 'bowls')
            mesh.cylinder(
                random.pick(['plasticWhite', 'roomSetClay', 'roomSetSage'] as const),
                [x, z],
                0.08,
                [y, y + 0.05],
                { topRadius: 0.1, segments: 8 },
            );
        else
            mesh.orientedBox(
                random.pick(['quilt', 'sofaGrey', 'sofaOat', 'roomSetMustard'] as const),
                [x, y + 0.04, z],
                [0.3, 0.1, 0.3],
                [random.range(-0.2, 0.2), random.range(0, 3), 0],
                0.03,
            );
    }
};

/** A market bin of loose goods: cutlery, mugs, balls, candles or cushions heaped in a crate on legs. */
export const addGoodsBin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd, high] = [random.range(0.45, 0.7), random.range(0.3, 0.4), random.range(0.5, 0.65)];
        const bin = random.pick(['binPlastic', 'metalPaint', 'storePine', 'plasticRed', 'storeCorrugated'] as const);
        mesh.box('metalDark', [-hw, 0, -hd], [-hw + 0.04, high - 0.2, hd], ['top']);
        mesh.box('metalDark', [hw - 0.04, 0, -hd], [hw, high - 0.2, hd], ['top']);
        mesh.box(bin, [-hw, high - 0.22, -hd], [hw, high, -hd + 0.03]);
        mesh.box(bin, [-hw, high - 0.22, hd - 0.03], [hw, high, hd]);
        mesh.box(bin, [-hw, high - 0.22, -hd], [-hw + 0.03, high, hd]);
        mesh.box(bin, [hw - 0.03, high - 0.22, -hd], [hw, high, hd]);
        mesh.box(bin, [-hw, high - 0.24, -hd], [hw, high - 0.22, hd]);
        const goods = random.weighted({ cutlery: 3, mugs: 2.5, balls: 1.6, candles: 1.4, cushions: 1.4, bowls: 1.6 });
        drawBinGoods(context, goods, hw, hd, high);
        // The price on a card taped to the front.
        mesh.box('signOrange', [-0.1, high - 0.17, hd], [0.1, high - 0.07, hd + 0.01]);
        context.withDetail('goods-bin', () => drawGoodsBinDetails(context, hw, hd, high, bin), true);
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
        context.addSurface({ x0: -hw, z0: -hd, x1: hw, z1: hd }, high, 'table');
    });

/** A tower of mattresses, each its own ticking, stacked up to near the ceiling on a pallet, a ladder against it. */
export const addMattressTower = (context: ChunkContext, placement: PropPlacement, count = 14): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('woodPanel', [-0.55, 0, -1.0], [0.55, 0.14, 1.0]);
        let y = 0.14;
        let slip = 0;
        for (let level = 0; level < count; level++) {
            const thick = random.range(0.16, 0.3);
            slip = Math.max(-0.12, Math.min(0.12, slip + random.range(-0.04, 0.04)));
            mesh.roundedBox(
                random.pick(['mattressTicking', 'mattressTicking', 'mattressStripe', 'linen'] as const),
                [-0.45 + slip, y, -0.95],
                [0.45 + slip, y + thick, 0.95],
                0.05,
                1,
            );
            const [bottom, middle] = [y, y + thick / 2];
            context.withDetail(
                `mattress${level}`,
                () => {
                    const [x0, x1] = [-0.45 + slip, 0.45 + slip];
                    mesh.box('darkPaint', [x0, middle - 0.004, 0.945], [x1, middle + 0.004, 0.953]);
                    mesh.box('darkPaint', [x0, middle - 0.004, -0.953], [x1, middle + 0.004, -0.945]);
                    mesh.box('darkPaint', [x1 - 0.003, middle - 0.004, -0.94], [x1 + 0.005, middle + 0.004, 0.94]);
                    mesh.box('darkPaint', [x0 - 0.005, middle - 0.004, -0.94], [x0 + 0.003, middle + 0.004, 0.94]);
                    for (const side of [-1, 1])
                        mesh.box(
                            'plasticWhite',
                            [side * 0.2 + slip - 0.02, bottom + thick * 0.2, 0.949],
                            [side * 0.2 + slip + 0.02, bottom + thick * 0.2 + 0.03, 0.9505],
                        );
                },
                true,
            );
            y += thick;
        }
        context.withDetail('mattress-tower', () => {
            for (const side of [-1, 1]) {
                for (const opening of [-0.25, 0.25])
                    mesh.box('darkPaint', [opening - 0.14, 0.02, side], [opening + 0.14, 0.1, side + side * 0.002]);
                mesh.box('darkPaint', [-0.55, 0.098, side], [0.55, 0.104, side + side * 0.002]);
            }
        });
        if (random.chance(0.6)) {
            mesh.tube('metalPaint', [0.6, 0, 0.5], [0.5, Math.min(y, 3.2), 0.5], 0.02, 4);
            mesh.tube('metalPaint', [0.6, 0, 0.8], [0.5, Math.min(y, 3.2), 0.8], 0.02, 4);
            for (let rung = 0.3; rung < Math.min(y, 3.2); rung += 0.3)
                mesh.tube('metalPaint', [0.58, rung, 0.5], [0.58, rung, 0.8], 0.012, 3);
        }
        context.addBoxCollider({ x0: -0.58, z0: -1.02, x1: 0.7, z1: 1.02 });
    });

/** What fills the cubbies of a toy shelf: a crate, a ball or a brick in each. */
const drawToyShelfContents = (context: ChunkContext, columns: number, half: number): void => {
    const { mesh, random } = context;
    for (let column = 0; column < columns; column++)
        for (const y of [0.03, 0.42]) {
            const x = -half + column * 0.4 + 0.2;
            const tone = random.pick(['toyRed', 'toyYellow', 'toyBlue', 'toyTeal', 'toyWhite'] as const);
            if (random.chance(0.6)) {
                mesh.roundedBox(tone, [x - 0.17, y, -0.13], [x + 0.17, y + 0.25, 0.15], 0.02, 1);
                context.withDetail(
                    `crate${column}.${y}`,
                    () => {
                        mesh.box('darkPaint', [x - 0.06, y + 0.15, 0.1495], [x + 0.06, y + 0.2, 0.1515]);
                        mesh.box('plasticWhite', [x - 0.05, y + 0.06, 0.15], [x + 0.05, y + 0.1, 0.1515]);
                        mesh.box('darkPaint', [x - 0.04, y + 0.075, 0.1515], [x + 0.03, y + 0.082, 0.152]);
                    },
                    true,
                );
            } else if (random.chance(0.6)) {
                mesh.sphere(tone, [x, y + 0.14, 0], 0.13, 8);
                context.withDetail(
                    `ball${column}.${y}`,
                    () =>
                        mesh.cylinder('plasticWhite', [x, 0], 0.131, [y + 0.115, y + 0.145], {
                            segments: 10,
                            capped: false,
                        }),
                    true,
                );
            } else {
                const turn = random.range(0, 1.5);
                mesh.orientedBox('toyBrick', [x, y + 0.05, 0], [0.12, 0.1, 0.12], [0, turn, 0]);
                context.withDetail(
                    `brick${column}.${y}`,
                    () => {
                        for (const dx of [-0.03, 0.03])
                            for (const dz of [-0.03, 0.03])
                                mesh.cylinder(
                                    'toyBrick',
                                    [
                                        x + dx * Math.cos(turn) + dz * Math.sin(turn),
                                        -dx * Math.sin(turn) + dz * Math.cos(turn),
                                    ],
                                    0.018,
                                    [y + 0.1, y + 0.112],
                                    { segments: 6 },
                                );
                    },
                    true,
                );
            }
        }
};

/** A low cubby shelf of the children's department: crates in primary colours, soft toys, a block or two. */
export const addToyShelf = (context: ChunkContext, placement: PropPlacement, columns = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = (columns * 0.4) / 2;
        const frame = random.pick(['storePine', 'birch', 'plasticWhite'] as const);
        mesh.box(frame, [-half, 0, -0.17], [half, 0.03, 0.17]);
        for (let column = 0; column <= columns; column++)
            mesh.box(frame, [-half + column * 0.4 - 0.012, 0, -0.17], [-half + column * 0.4 + 0.012, 0.8, 0.17]);
        for (const y of [0.4, 0.8]) mesh.box(frame, [-half, y - 0.012, -0.17], [half, y + 0.012, 0.17]);
        mesh.box(frame, [-half, 0, -0.18], [half, 0.8, -0.165]);
        drawToyShelfContents(context, columns, half);
        mesh.box(random.pick(['toyRed', 'toyBlue', 'toyYellow'] as const), [-0.1, 0.82, -0.05], [0.1, 0.92, 0.1]);
        context.withDetail('toy-shelf', () => {
            mesh.box('darkPaint', [-half, 0, 0.17], [half, 0.03, 0.172]);
            for (const x of [-half, half]) mesh.box(frame, [x - 0.012, 0.8, -0.18], [x + 0.012, 0.83, 0.18]);
            mesh.box(frame, [-half, 0.8, -0.18], [half, 0.83, -0.165]);
            for (const x of [-0.04, 0.04]) mesh.sphere('darkPaint', [x, 0.88, 0.1], 0.008, 4);
            for (const column of [0, columns - 1])
                mesh.box(
                    'plasticYellow',
                    [-half + column * 0.4 + 0.1, 0.7, 0.17],
                    [-half + column * 0.4 + 0.3, 0.76, 0.1715],
                );
        });
        context.addBoxCollider({ x0: -half, z0: -0.18, x1: half, z1: 0.18 });
    });

/** The finer parts of a cafe counter, drawn only where detail allows. */
const drawCafeCounterDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    case0: number,
    machine: number,
    bistro: boolean,
): void => {
    const { mesh } = context;
    if (!bistro) {
        mesh.box('glass', [case0 + 0.02, 1.105, -0.28], [case0 + 0.98, 1.108, 0.28]);
        for (let pastry = 0; pastry < 6; pastry++) {
            const level = pastry < 3 ? 0.98 : 1.108;
            mesh.cylinder('plasticWhite', [case0 + 0.12 + (pastry % 3) * 0.3, 0], 0.08, [level, level + 0.008], {
                segments: 10,
            });
        }
        for (const x of [case0 + 0.2, case0 + 0.5, case0 + 0.8])
            mesh.box('plasticWhite', [x - 0.03, 0.98, 0.26], [x + 0.03, 1.02, 0.262]);
    }
    for (const x of [case0 + 0.01, case0 + 0.99])
        for (const z of [-0.29, 0.29]) mesh.box('chrome', [x - 0.01, 0.98, z - 0.01], [x + 0.01, 1.35, z + 0.01]);
    for (const x of [machine - 0.15, machine + 0.15]) {
        mesh.tube('metalDark', [x, 1.1, 0.2], [x, 1.1, 0.34], 0.012, 5);
        mesh.tube('rubber', [x, 1.1, 0.3], [x, 1.1, 0.4], 0.015, 5);
        mesh.cylinder('plasticWhite', [x, 0.27], 0.04, [0.995, 1.07], { topRadius: 0.05, segments: 8 });
    }
    mesh.box('metalDark', [machine - 0.28, 0.98, 0.1], [machine + 0.28, 0.995, 0.34]);
    for (let slat = 0; slat < 5; slat++)
        mesh.box('darkPaint', [machine - 0.25 + slat * 0.1, 0.995, 0.15], [machine - 0.2 + slat * 0.1, 0.9965, 0.33]);
    mesh.tube('chrome', [machine + 0.25, 1.3, 0.0], [machine + 0.28, 1.05, 0.2], 0.008, 4);
    mesh.tube('chrome', [machine, 1.3, 0.1], [machine, 1.3, 0.118], 0.03, 8, true);
    mesh.tube('chrome', [machine - 0.28, 1.43, -0.25], [machine + 0.28, 1.43, -0.25], 0.012, 5);
    mesh.box('metalDark', [half - 0.2, 0.98, -0.15], [half - 0.05, 1.2, 0.05]);
    mesh.cylinder('glass', [half - 0.125, -0.05], 0.065, [1.2, 1.45], { topRadius: 0.035, segments: 8 });
    mesh.cylinder('metalDark', [half - 0.125, -0.05], 0.03, [1.45, 1.48], { segments: 8 });
    for (let key = 0; key < 8; key++)
        mesh.box(
            'plasticWhite',
            [0.0 + (key % 4) * 0.08, 1.1, -0.06 + Math.floor(key / 4) * 0.08],
            [0.05 + (key % 4) * 0.08, 1.112, -0.02 + Math.floor(key / 4) * 0.08],
        );
    for (let cup = 0; cup < 4; cup++)
        mesh.cylinder('plasticWhite', [-half + 1.45, 0.2], 0.035, [0.98 + cup * 0.04, 1.06 + cup * 0.04], {
            topRadius: 0.04,
            segments: 8,
        });
    for (const y of [1.9, 2.5])
        mesh.box('metalDark', [-half + 0.38, y - 0.015, -0.372], [half - 0.38, y + 0.015, -0.35]);
    for (const x of [-half + 0.4, half - 0.4]) mesh.box('metalDark', [x - 0.015, 1.9, -0.372], [x + 0.015, 2.5, -0.35]);
    for (let line = 0; line < 4; line++)
        mesh.box('plasticWhite', [half - 0.9, 2.35 - line * 0.14, -0.3495], [half - 0.6, 2.37 - line * 0.14, -0.3475]);
    for (let panel = 1; panel < Math.round(length / 0.5); panel++)
        mesh.box(
            'darkPaint',
            [-half + (panel * length) / Math.round(length / 0.5) - 0.003, 0.1, 0.35],
            [-half + (panel * length) / Math.round(length / 0.5) + 0.003, 0.9, 0.352],
        );
    mesh.tube('chrome', [-half + 0.1, 0.15, 0.4], [half - 0.1, 0.15, 0.4], 0.018, 6);
    for (const x of [-half + 0.1, 0, half - 0.1]) mesh.tube('chrome', [x, 0.15, 0.35], [x, 0.15, 0.4], 0.012, 4);
};

/** The roller grill of a hot-dog bistro under its glass case: sausages turning on six rollers, a bun warmer beside them. */
const drawRollerGrill = (context: ChunkContext, case0: number): void => {
    const { mesh, random } = context;
    mesh.box('metalDark', [case0 + 0.02, 1.0, -0.26], [case0 + 0.98, 1.05, 0.26]);
    for (let roller = 0; roller < 6; roller++) {
        const x = case0 + 0.12 + roller * 0.15;
        mesh.tube('chrome', [x, 1.075, -0.24], [x, 1.075, 0.24], 0.022, 6);
        if (random.chance(0.7)) mesh.tube('roomSetClay', [x + 0.075, 1.1, -0.2], [x + 0.075, 1.1, 0.2], 0.025, 6, true);
    }
    mesh.box('signOrange', [case0 + 0.04, 1.3, -0.26], [case0 + 0.96, 1.315, 0.26]);
};

/**
 * A café counter along x, its back at -z: a glass case of pastries under plastic, a coffee machine, a till, a
 * menu board nobody wrote. A `bistro` has a roller grill of sausages in the case instead, as at a store's exit.
 */
export const addCafeCounter = (context: ChunkContext, placement: PropPlacement, length = 3, bistro = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box(
            random.pick(['storePine', 'birch', 'roomSetSage', 'kitchenWhite'] as const),
            [-half, 0, -0.35],
            [half, 0.95, 0.35],
            ['bottom'],
        );
        mesh.box(
            random.pick(['marbleWhite', 'metalPaint', 'laminate'] as const),
            [-half - 0.02, 0.95, -0.4],
            [half + 0.02, 0.98, 0.4],
        );
        const case0 = -half + 0.2;
        mesh.box('glass', [case0, 0.98, -0.3], [case0 + 1.0, 1.35, 0.3]);
        mesh.box('chrome', [case0, 0.98, -0.3], [case0 + 1.0, 1.0, 0.3]);
        mesh.box('chrome', [case0, 1.35, -0.3], [case0 + 1.0, 1.37, 0.3]);
        if (bistro) drawRollerGrill(context, case0);
        else
            for (let pastry = 0; pastry < 6; pastry++)
                if (random.chance(0.65))
                    mesh.sphere(
                        random.pick(['roomSetClay', 'plasticBeige', 'plasticWhite'] as const),
                        [
                            case0 + 0.12 + (pastry % 3) * 0.3,
                            1.04 + Math.floor(pastry / 3) * 0.14,
                            random.range(-0.15, 0.15),
                        ],
                        0.06,
                        6,
                    );
        const machine = half - 0.5;
        mesh.roundedBox('chrome', [machine - 0.3, 0.98, -0.3], [machine + 0.3, 1.4, 0.1], 0.03, 1);
        mesh.box('metalDark', [machine - 0.2, 1.0, 0.1], [machine - 0.1, 1.2, 0.2]);
        mesh.box('metalDark', [machine + 0.1, 1.0, 0.1], [machine + 0.2, 1.2, 0.2]);
        mesh.box('metalDark', [-0.05, 0.98, -0.1], [0.4, 1.1, 0.15]);
        mesh.box('screen', [-0.04, 1.1, -0.1], [0.3, 1.2, -0.095]);
        mesh.box('roomSetNavy', [-half + 0.4, 1.9, -0.37], [half - 0.4, 2.5, -0.35]);
        for (let line = 0; line < 4; line++)
            mesh.box(
                'plasticWhite',
                [-half + 0.6, 2.35 - line * 0.14, -0.349],
                [-half + 0.6 + random.range(0.4, 1.2), 2.37 - line * 0.14, -0.347],
            );
        context.withDetail(
            'cafe-counter',
            () => drawCafeCounterDetails(context, length, half, case0, machine, bistro),
            true,
        );
        mesh.tube('metalDark', [-half + 0.5, 2.5, -0.36], [-half + 0.5, context.ceilingHeight, -0.36], 0.008, 3);
        mesh.tube('metalDark', [half - 0.5, 2.5, -0.36], [half - 0.5, context.ceilingHeight, -0.36], 0.008, 3);
        context.addSurface({ x0: -0.5, z0: -0.3, x1: -0.1, z1: 0.3 }, 0.98, 'counter');
        context.addBoxCollider({ x0: -half, z0: -0.4, x1: half, z1: 0.4 });
    });

/** The part of a returns desk, drawn only where detail allows. */
const drawReturnsDeskPartDetails = (
    context: ChunkContext,
    shelfZ: number,
    y: number,
    x: number,
    w: number,
    h: number,
    turn: number,
): void => {
    const { mesh } = context;
    const face = 0.202;
    const at = (local: number, up: number): Vec3 => [
        x + local * Math.cos(turn) + face * Math.sin(turn),
        y + h * up,
        shelfZ - local * Math.sin(turn) + face * Math.cos(turn),
    ];
    mesh.orientedBox('plasticWhite', at(w * 0.15, 0.6), [w * 0.4, h * 0.3, 0.003], [0, turn, 0]);
    mesh.orientedBox('darkPaint', at(w * 0.15, 0.6), [w * 0.3, h * 0.04, 0.0045], [0, turn, 0]);
    mesh.orientedBox('plasticBeige', at(-w * 0.2, 0.5), [0.05, h * 0.9, 0.003], [0, turn, 0]);
};

/** The returns desk of a returns desk, drawn only where detail allows. */
const drawReturnsDeskReturnsDeskDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    shelfZ: number,
): void => {
    const { mesh } = context;
    mesh.box('brass', [-half - 0.031, 1.05, 0.38], [half + 0.031, 1.09, 0.382]);
    mesh.box('metalDark', [-half, 0, 0.3], [half, 0.07, 0.31]);
    for (let panel = 1; panel < Math.round(length / 0.8); panel++) {
        const x = -half + (panel * length) / Math.round(length / 0.8);
        mesh.box('darkPaint', [x - 0.004, 0.1, 0.3], [x + 0.004, 0.88, 0.302]);
    }
    for (const x of [-half + 0.35, -half + 0.6]) mesh.box('plasticWhite', [x, 1.09, -0.1], [x + 0.18, 1.1, 0.1]);
    mesh.box('metalDark', [-half + 1.0, 1.09, 0.1], [-half + 1.2, 1.2, 0.2]);
    mesh.box('screen', [-half + 1.02, 1.15, 0.2], [-half + 1.18, 1.19, 0.202]);
    mesh.tube('chrome', [half - 0.9, 1.09, 0.25], [half - 0.9, 1.25, 0.25], 0.008, 4);
    mesh.sphere('chrome', [half - 0.9, 1.26, 0.25], 0.015, 5);
    for (const x of [-half, 0, half]) {
        mesh.box('metalDark', [x - 0.04, 0, shelfZ - 0.28], [x + 0.04, 0.012, shelfZ + 0.28]);
    }
    for (const y of [0.1, 0.9, 1.7])
        mesh.box('signOrange', [-half, y, shelfZ + 0.25], [half, y + 0.05, shelfZ + 0.262]);
};

/** A returns desk: a high counter with a sign over it, a brass bell, and a heap of returned boxes behind. */
export const addReturnsDesk = (context: ChunkContext, placement: PropPlacement, length = 3.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('showroomWall', [-half, 0, -0.3], [half, 1.05, 0.3], ['bottom']);
        mesh.box('signOrange', [-half, 0.9, 0.3], [half, 1.0, 0.31]);
        mesh.box('laminate', [-half - 0.03, 1.05, -0.38], [half + 0.03, 1.09, 0.38]);
        mesh.cylinder('brass', [random.range(-half + 0.3, half - 0.3), 0.1], 0.05, [1.09, 1.14], {
            topRadius: 0.03,
            segments: 8,
        });
        mesh.box('metalDark', [half - 0.5, 1.09, -0.15], [half - 0.1, 1.2, 0.1]);
        // The shelf behind and what waits on it.
        const shelfZ = -1.1;
        for (const y of [0.1, 0.9, 1.7])
            mesh.box('metalPaint', [-half, y, shelfZ - 0.25], [half, y + 0.03, shelfZ + 0.25]);
        for (const x of [-half, 0, half])
            mesh.box('metalPaint', [x - 0.025, 0, shelfZ - 0.25], [x + 0.025, 2.0, shelfZ + 0.25]);
        for (const y of [0.13, 0.93, 1.73])
            for (let box = 0; box < 5; box++)
                if (random.chance(0.8)) {
                    const [w, h] = [random.range(0.35, 0.6), random.range(0.25, 0.5)];
                    const turn = random.range(-0.15, 0.15);
                    const x = -half + 0.4 + box * (length / 5.2);
                    mesh.orientedBox('cardboard', [x, y + h / 2, shelfZ], [w, h, 0.4], [0, turn, 0], 0.01);
                    context.withDetail(
                        `parcel${y}.${box}`,
                        () => drawReturnsDeskPartDetails(context, shelfZ, y, x, w, h, turn),
                        true,
                    );
                }
        mesh.box('signOrange', [-half + 0.3, 2.35, 0.0], [-half + 0.34, 2.9, 0.04]);
        mesh.box('signOrange', [-half + 0.3, 2.35, 0.0], [half - 0.3, 2.9, 0.02]);
        mesh.box('plasticWhite', [-half + 0.6, 2.5, 0.021], [half - 0.6, 2.75, 0.023]);
        context.withDetail(
            'returns-desk',
            () => drawReturnsDeskReturnsDeskDetails(context, length, half, shelfZ),
            true,
        );
        context.addSurface({ x0: -half + 0.2, z0: -0.3, x1: half - 0.7, z1: 0.35 }, 1.09, 'counter');
        context.addBoxCollider({ x0: -half, z0: -0.4, x1: half, z1: 0.4 });
        context.addBoxCollider({ x0: -half, z0: shelfZ - 0.26, x1: half, z1: shelfZ + 0.26 });
    });

/** A rack of fabric bolts, lying in a frame like barrels in a cellar, each a different print. */
export const addTextileBolts = (context: ChunkContext, placement: PropPlacement, columns = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = (columns * 0.7) / 2;
        mesh.box('metalPaint', [-half, 0, -0.3], [-half + 0.04, 1.8, 0.3]);
        mesh.box('metalPaint', [half - 0.04, 0, -0.3], [half, 1.8, 0.3]);
        for (let tier = 0; tier < 5; tier++) {
            const y = 0.2 + tier * 0.38;
            mesh.box('metalPaint', [-half, y - 0.04, -0.3], [half, y, -0.28]);
            for (let column = 0; column < columns; column++) {
                if (random.chance(0.1)) continue;
                const x = -half + 0.35 + column * 0.7;
                mesh.tube(
                    random.pick([
                        'damask',
                        'quilt',
                        'linen',
                        'velvet',
                        'bedroomRug',
                        'fabric',
                        'sofaOat',
                        'roomSetMustard',
                    ] as const),
                    [x, y + 0.14, -0.2],
                    [x, y + 0.14, 0.28],
                    0.14,
                    8,
                    true,
                );
                context.withDetail(
                    `bolt${tier}.${column}`,
                    () => {
                        mesh.tube('cardboard', [x, y + 0.14, 0.26], [x, y + 0.14, 0.29], 0.05, 8, true);
                        mesh.tube('darkPaint', [x, y + 0.14, 0.285], [x, y + 0.14, 0.292], 0.026, 6, true);
                        mesh.box('plasticWhite', [x - 0.05, y + 0.06, 0.2], [x + 0.05, y + 0.1, 0.206]);
                        mesh.box('darkPaint', [x - 0.04, y + 0.075, 0.2055], [x + 0.03, y + 0.082, 0.2065]);
                        mesh.tube('chrome', [x - 0.14, y + 0.0, -0.3], [x + 0.14, y + 0.0, -0.3], 0.01, 4);
                    },
                    true,
                );
            }
        }
        context.withDetail('textile-rack', () => {
            for (const x of [-half, half - 0.04]) mesh.box('metalDark', [x - 0.02, 0, -0.32], [x + 0.06, 0.02, 0.32]);
            for (let tier = 0; tier < 5; tier++)
                mesh.box('metalPaint', [-half, 0.2 + tier * 0.38 - 0.04, 0.26], [half, 0.2 + tier * 0.38, 0.28]);
            mesh.box('metalPaint', [-half, 1.8, -0.3], [half, 1.84, 0.3]);
        });
        context.addBoxCollider({ x0: -half, z0: -0.31, x1: half, z1: 0.31 });
    });

/** The finer parts of a glassware unit, drawn only where detail allows. */
const drawGlasswareUnitDetails = (context: ChunkContext, half: number): void => {
    const { mesh } = context;
    const { random: own } = context;
    mesh.box('metalDark', [-half, 0, 0.19], [half, 0.07, 0.21]);
    mesh.box('darkPaint', [-0.003, 0.1, 0.2], [0.003, 0.88, 0.202]);
    for (const x of [-0.2, 0.2]) mesh.sphere('brass', [x, 0.5, 0.21], 0.014, 5);
    mesh.box('storePine', [-half - 0.02, 2.0, -0.22], [half + 0.02, 2.04, 0.22]);
    for (const y of [1.2, 1.5, 1.8]) {
        mesh.box('chrome', [-half + 0.04, y + 0.012, 0.19], [half - 0.04, y + 0.03, 0.2]);
        for (const x of [-half + 0.04, half - 0.08]) mesh.box('brass', [x, y - 0.012, -0.1], [x + 0.04, y, 0.1]);
        for (let piece = 0; piece < 3; piece++) {
            const x = own.range(-half + 0.2, half - 0.2);
            mesh.cylinder('glass', [x, -0.1], 0.03, [y + 0.012, y + 0.09], { topRadius: 0.04, segments: 8 });
            mesh.cylinder('glass', [x + 0.1, -0.1], 0.006, [y + 0.012, y + 0.07], { segments: 5 });
            mesh.cylinder('glass', [x + 0.1, -0.1], 0.04, [y + 0.07, y + 0.12], {
                topRadius: 0.05,
                segments: 8,
            });
        }
    }
};

/** A glass-shelved display of tumblers, jugs and bowls under a strip light that is not lit. */
export const addGlasswareUnit = (context: ChunkContext, placement: PropPlacement, length = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('storePine', [-half, 0, -0.2], [half, 0.9, 0.2]);
        for (const x of [-half, half - 0.04]) mesh.box('storePine', [x, 0.9, -0.2], [x + 0.04, 2.0, 0.2]);
        mesh.box('storePine', [-half, 0.9, -0.2], [half, 2.0, -0.18]);
        for (const y of [1.2, 1.5, 1.8]) {
            mesh.box('glass', [-half + 0.04, y, -0.18], [half - 0.04, y + 0.012, 0.2]);
            for (let piece = 0; piece < 7; piece++) {
                if (random.chance(0.25)) continue;
                const x = -half + 0.14 + piece * ((length - 0.28) / 6);
                const kind = random.pick(['tumbler', 'jug', 'bowl'] as const);
                if (kind === 'tumbler')
                    mesh.cylinder('glass', [x, 0], 0.04, [y + 0.012, y + 0.12], { topRadius: 0.05, segments: 8 });
                else if (kind === 'jug')
                    mesh.cylinder('bottle', [x, 0], 0.06, [y + 0.012, y + 0.24], { topRadius: 0.035, segments: 8 });
                else mesh.cylinder('glass', [x, 0], 0.07, [y + 0.012, y + 0.07], { topRadius: 0.11, segments: 8 });
            }
        }
        context.withDetail('glassware-unit', () => drawGlasswareUnitDetails(context, half));
        context.addBoxCollider({ x0: -half, z0: -0.2, x1: half, z1: 0.22 });
    });

/** Which bars of a seven-segment numeral burn for each digit, as top, upper right, lower right, bottom, lower left, upper left, middle. */
const numeralBars = [
    '1111110',
    '0110000',
    '1101101',
    '1111001',
    '0110011',
    '1011011',
    '1011111',
    '1110000',
    '1111111',
    '1111011',
] as const;

/**
 * A number in dark bars on a plate whose face lies in the plane `z`, read from +z with its left edge at `x`,
 * its digits `height` tall and their lowest bar at `bottom`.
 */
const drawNumber = (
    context: ChunkContext,
    value: number,
    z: number,
    x: number,
    bottom: number,
    height: number,
): void => {
    const { mesh } = context;
    const [width, bar] = [height * 0.55, height * 0.1];
    String(value)
        .split('')
        .forEach((digit, place) => {
            const left = x + place * (width + bar * 2);
            const bars = numeralBars[Number(digit)];
            const span = (from: number, to: number, y0: number, y1: number) =>
                mesh.box('darkPaint', [left + from, bottom + y0, z], [left + to, bottom + y1, z + 0.004]);
            if (bars[0] === '1') span(0, width, height - bar, height);
            if (bars[3] === '1') span(0, width, 0, bar);
            if (bars[6] === '1') span(0, width, height / 2 - bar / 2, height / 2 + bar / 2);
            if (bars[5] === '1') span(0, bar, height / 2, height);
            if (bars[1] === '1') span(width - bar, width, height / 2, height);
            if (bars[4] === '1') span(0, bar, 0, height / 2);
            if (bars[2] === '1') span(width - bar, width, 0, height / 2);
        });
};

/** How wide `value` reads at digits `height` tall. */
const numberWidth = (value: number, height: number): number => {
    const digits = String(value).length;
    return digits * height * 0.55 + (digits - 1) * height * 0.2;
};

/**
 * The head of a rack aisle, its racking `width` across x and facing +z out into the cross aisle: a yellow and
 * black guard post at each corner of the racking, and an aisle number on a board hung over it.
 */
export const addAisleEnd = (context: ChunkContext, placement: PropPlacement, aisle: number, width: number): void =>
    context.withFrame(placement, () => {
        const { mesh, ceilingHeight } = context;
        const half = width / 2;
        for (const x of [-half, half]) {
            mesh.cylinder('paintYellow', [x, 0], 0.07, [0, 1.0], { segments: 8 });
            for (const y of [0.25, 0.55]) mesh.cylinder('darkPaint', [x, 0], 0.073, [y, y + 0.12], { segments: 8 });
            context.addCircleCollider([x, 0], 0.08);
        }
        const [bottom, top] = [3.1, 3.8];
        mesh.box('plasticWhite', [-half, bottom, -0.02], [half, top, 0.02]);
        mesh.box('metalDark', [-half, top - 0.03, -0.025], [half, top, 0.025]);
        for (const x of [-half + 0.1, half - 0.1]) mesh.tube('metalDark', [x, top, 0], [x, ceilingHeight, 0], 0.006, 3);
        const height = 0.46;
        drawNumber(context, aisle, 0.02, -numberWidth(aisle, height) / 2, bottom + 0.12, height);
    });

/**
 * A restaurant's serving line along x, the kitchen behind it at -z and the queue at +z: a tray slide on
 * brackets, hot dishes in steel pans under a glass guard and a heat lamp, a stack of trays at its start, cutlery
 * and a till at its end.
 */
export const addTrayLine = (context: ChunkContext, placement: PropPlacement, length = 5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('metalPaint', [-half, 0, -0.45], [half, 0.86, 0.3], ['bottom']);
        mesh.box('chrome', [-half - 0.02, 0.86, -0.5], [half + 0.02, 0.89, 0.34]);
        mesh.box('chrome', [-half, 0.8, 0.3], [half, 0.83, 0.74]);
        for (const x of [-half + 0.1, 0, half - 0.1]) mesh.box('chrome', [x - 0.015, 0.7, 0.3], [x + 0.015, 0.8, 0.74]);
        const sections = Math.max(2, Math.floor((length - 1.6) / 0.9));
        const pans = (length - 1.6) / sections;
        for (let section = 0; section < sections; section++) {
            const x = -half + 0.7 + section * pans;
            mesh.box('metalDark', [x + 0.04, 0.89, -0.3], [x + pans - 0.04, 0.925, 0.2]);
            if (random.chance(0.75))
                mesh.box(
                    random.pick([
                        'roomSetClay',
                        'plasticBeige',
                        'roomSetSage',
                        'plasticWhite',
                        'roomSetMustard',
                    ] as const),
                    [x + 0.08, 0.925, -0.26],
                    [x + pans - 0.08, 0.95, 0.16],
                );
            mesh.orientedBox('glass', [x + pans / 2, 1.3, 0.2], [pans - 0.06, 0.34, 0.01], [-0.45, 0, 0]);
        }
        for (const x of [-half + 0.7, half - 0.9]) mesh.tube('chrome', [x, 0.89, 0.22], [x, 1.46, 0.22], 0.012, 5);
        mesh.box('metalDark', [-half + 0.7, 1.62, -0.35], [half - 0.9, 1.7, 0.25]);
        mesh.box('signOrange', [-half + 0.8, 1.6, -0.2], [half - 1.0, 1.62, 0.15]);
        for (const x of [-half + 0.75, half - 0.95])
            mesh.tube('metalDark', [x, 1.7, -0.3], [x, context.ceilingHeight, -0.3], 0.008, 3);
        const trays = random.integer(4, 12);
        for (let tray = 0; tray < trays; tray++)
            mesh.box(
                'plasticBeige',
                [-half + 0.12, 0.83 + tray * 0.026, 0.38],
                [-half + 0.52, 0.855 + tray * 0.026, 0.7],
            );
        mesh.box('chrome', [half - 0.7, 0.89, 0.0], [half - 0.2, 0.97, 0.25]);
        mesh.box('metalDark', [half - 0.55, 0.89, -0.25], [half - 0.15, 1.05, -0.05]);
        mesh.box('screen', [half - 0.52, 1.0, -0.06], [half - 0.18, 1.04, -0.055]);
        mesh.box('roomSetNavy', [-half + 0.4, 2.0, -0.47], [half - 0.4, 2.55, -0.45]);
        for (let line = 0; line < 4; line++)
            mesh.box(
                'plasticWhite',
                [-half + 0.6, 2.4 - line * 0.12, -0.449],
                [-half + 0.6 + random.range(0.5, 1.6), 2.42 - line * 0.12, -0.447],
            );
        context.addSurface({ x0: -half + 0.1, z0: 0.3, x1: half - 0.1, z1: 0.74 }, 0.83, 'counter');
        context.addBoxCollider({ x0: -half, z0: -0.5, x1: half, z1: 0.76 });
    });

/** A shopping trolley left where it was let go: a wire basket on a frame and four little wheels, its handle at -z. */
export const addTrolley = (context: ChunkContext, placement: PropPlacement, loaded = true): void =>
    context.withFrame(placement, () => {
        drawTrolley(context, 0, 0, loaded);
        context.addBoxCollider({ x0: -0.3, z0: -0.5, x1: 0.3, z1: 0.38 });
    });

/** One trolley, nested `shift` metres along z and `lift` up, with its handle only where `handle` is set. */
const drawTrolley = (context: ChunkContext, shift: number, lift: number, loaded: boolean, handle = true): void => {
    const { mesh, random } = context;
    mesh.box('chrome', [-0.28, 0.14 + lift, -0.4 + shift], [0.28, 0.17 + lift, 0.35 + shift]);
    for (const x of [-0.24, 0.24])
        for (const z of [-0.34, 0.3])
            mesh.cylinder('rubber', [x, z + shift], 0.04, [0.02 + lift, 0.12 + lift], { segments: 6 });
    mesh.orientedBox('chrome', [0, 0.6 + lift, shift], [0.56, 0.4, 0.74], [0, 0, 0], 0.01);
    context.withDetail(`basket ${shift.toFixed(2)} ${lift.toFixed(2)}`, () => {
        for (const x of [-0.25, 0.25])
            for (const z of [-0.33, 0.3])
                mesh.tube('chrome', [x, 0.16 + lift, z + shift], [x, 0.42 + lift, z + shift], 0.012, 5);
        for (const y of [0.48, 0.56, 0.64, 0.72])
            mesh.box('metalDark', [-0.284, y + lift, -0.374 + shift], [0.284, y + 0.008 + lift, 0.374 + shift]);
        for (const y of [0.4, 0.785])
            mesh.box('chrome', [-0.29, y + lift, -0.38 + shift], [0.29, y + 0.02 + lift, 0.38 + shift]);
        mesh.box('darkPaint', [-0.26, 0.801 + lift, -0.35 + shift], [0.26, 0.8065 + lift, 0.35 + shift]);
    });
    if (!handle) return;

    mesh.box('signOrange', [-0.3, 0.8 + lift, -0.42 + shift], [0.3, 0.84 + lift, -0.38 + shift]);
    mesh.tube('chrome', [-0.28, 0.8 + lift, -0.4 + shift], [-0.28, 1.0 + lift, -0.5 + shift], 0.012, 4);
    mesh.tube('chrome', [0.28, 0.8 + lift, -0.4 + shift], [0.28, 1.0 + lift, -0.5 + shift], 0.012, 4);
    mesh.tube('chrome', [-0.28, 1.0 + lift, -0.5 + shift], [0.28, 1.0 + lift, -0.5 + shift], 0.012, 4);
    if (loaded && random.chance(0.3))
        mesh.orientedBox('cardboard', [0, 0.5 + lift, 0.05 + shift], [0.4, 0.2, 0.5], [0, random.range(-0.4, 0.4), 0]);
};

/**
 * A bay of shopping trolleys, nested in one long file, `count` of them: the one at the front shows its
 * handle and the rest only their baskets, each a hand's breadth further up the slope of the line. The bay
 * lies along z, open at -z, its footprint 0.9 wide and `0.6 + count * 0.2` long.
 */
export const addTrolleyBay = (context: ChunkContext, placement: PropPlacement, count: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const length = 0.6 + count * 0.2;
        for (const x of [-0.42, 0.42]) {
            mesh.tube('chrome', [x, 0.95, -0.2], [x, 0.95, length - 0.2], 0.013, 4);
            mesh.tube('chrome', [x, 0.5, -0.2], [x, 0.5, length - 0.2], 0.013, 4);
            for (const z of [-0.2, length - 0.2])
                mesh.box('chrome', [x - 0.015, 0, z - 0.015], [x + 0.015, 0.95, z + 0.015]);
        }
        mesh.box('chrome', [-0.42, 0.93, length - 0.22], [0.42, 0.97, length - 0.18]);
        for (let trolley = count - 1; trolley >= 0; trolley--)
            drawTrolley(context, 0.15 + trolley * 0.2, trolley * 0.012, false, trolley === 0);
        context.addBoxCollider({ x0: -0.45, z0: -0.25, x1: 0.45, z1: length - 0.15 });
    });
