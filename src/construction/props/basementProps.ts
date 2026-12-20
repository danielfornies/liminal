import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** The ways a bay of a shelf may be filled: some leave the board bare, some leave a gap for something more. */
const bayContents = {
    boxes: 4,
    binders: 3,
    bottles: 1,
    rolls: 1,
    crate: 1,
    tipped: 0.7,
    bare: 1.8,
} as const;

/** The shelving parcel of a shelving, drawn only where detail allows. */
const drawShelvingShelvingParcelDetails = (
    context: ChunkContext,
    base: number,
    fill: number,
    left: number,
    parcelTop: number,
): void => {
    const { mesh } = context;
    mesh.box(
        'plasticBeige',
        [left + fill / 2 - 0.025, parcelTop, -0.2],
        [left + fill / 2 + 0.025, parcelTop + 0.002, 0.2],
    );
    mesh.box('plasticBeige', [left + fill / 2 - 0.025, base, 0.2], [left + fill / 2 + 0.025, parcelTop, 0.202]);
    mesh.box('plasticWhite', [left + 0.03, parcelTop - 0.1, 0.2], [left + 0.13, parcelTop - 0.04, 0.202]);
};

/** The shelving fittings of a shelving, drawn only where detail allows. */
const drawShelvingShelvingFittingsDetails = (
    context: ChunkContext,
    length: number,
    height: number,
    half: number,
    bays: number,
    frame: 'metalDark' | 'metalPaint' | 'woodPanel',
    board: 'metalDark' | 'metalPaint' | 'woodPanel',
    shelves: number,
    missing: Set<number>,
): void => {
    const { mesh } = context;
    for (let shelf = 0; shelf < shelves; shelf++) {
        if (missing.has(shelf)) continue;

        const y = 0.12 + (shelf * (height - 0.2)) / (shelves - 1);
        mesh.box(board, [-half, y - 0.03, 0.25], [half, y + 0.025, 0.256]);
        mesh.box(board, [-half, y - 0.03, -0.256], [half, y + 0.025, -0.25]);
    }
    for (let post = 0; post <= bays; post++) {
        const x = -half + (length * post) / bays;
        for (const z of [-0.24, 0.24]) mesh.box('metalDark', [x - 0.04, 0, z - 0.04], [x + 0.04, 0.012, z + 0.04]);
        mesh.box(frame, [x - 0.015, height - 0.02, -0.24], [x + 0.015, height, 0.24]);
    }
    mesh.tube('metalDark', [-half, 0.15, 0.25], [-half + length / bays, height - 0.15, 0.25], 0.006, 4);
};

/** The shelving brackets of a shelving, drawn only where detail allows. */
const drawShelvingShelvingBracketsDetails = (
    context: ChunkContext,
    length: number,
    height: number,
    half: number,
    bays: number,
    shelves: number,
    missing: Set<number>,
): void => {
    const { mesh } = context;
    for (let shelf = 0; shelf < shelves; shelf++) {
        if (missing.has(shelf)) continue;

        const y = 0.12 + (shelf * (height - 0.2)) / (shelves - 1);
        for (let post = 0; post <= bays; post++) {
            const x = -half + (length * post) / bays;
            for (const z of [-0.24, 0.24])
                mesh.box('metalDark', [x - 0.025, y - 0.06, z - 0.025], [x + 0.025, y - 0.02, z + 0.025]);
        }
        for (let bay = 0; bay < bays; bay++)
            mesh.box(
                'plasticWhite',
                [-half + (length * (bay + 0.5)) / bays - 0.05, y - 0.02, 0.256],
                [-half + (length * (bay + 0.5)) / bays + 0.05, y + 0.015, 0.258],
            );
    }
};

/**
 * A run of shelving `length` long along x, 0.5 deep, shelves of boxes, binders, jars and rolls up to
 * `height`: steel or timber, some boards missing, some bays empty. Each board a hand can reach offers its
 * bare part to leave things on.
 */
export const addShelving = (context: ChunkContext, placement: PropPlacement, length: number, height = 2.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const bays = Math.max(1, Math.round(length / random.pick([0.8, 1, 1, 1.2])));
        const frame = random.pick(['metalPaint', 'metalPaint', 'metalDark', 'woodPanel'] as const);
        const board = frame === 'woodPanel' || random.chance(0.15) ? 'woodPanel' : frame;
        const stuff = random.chance(0.5)
            ? (['cardboard', 'cardboard', 'cardboard', 'fabricDark', 'plasticBeige', 'plasticRed'] as const)
            : (['cardboard', 'plasticBeige', 'linen', 'plasticYellow', 'metalDark', 'woodPanel'] as const);
        const material = (): MaterialKey => random.pick(stuff);
        for (let post = 0; post <= bays; post++) {
            const x = -half + (length * post) / bays;
            for (const z of [-0.24, 0.24])
                mesh.box(frame, [x - 0.02, 0, z - 0.02], [x + 0.02, height, z + 0.02], ['bottom']);
        }
        if (random.chance(0.3)) mesh.box('metalPaint', [-half, 0.1, -0.265], [half, height, -0.255]);
        else if (random.chance(0.3))
            for (const bay of [0, bays - 1]) {
                const [x0, x1] = [-half + (length * bay) / bays, -half + (length * (bay + 1)) / bays];
                mesh.tube('metalDark', [x0, 0.15, -0.25], [x1, height - 0.1, -0.25], 0.008, 4);
            }
        const shelves = Math.max(3, Math.round(height / random.range(0.36, 0.5)));
        const missing = new Set<number>();
        for (let shelf = 0; shelf < shelves; shelf++) {
            const y = 0.12 + (shelf * (height - 0.2)) / (shelves - 1);
            if (shelf > 0 && shelf < shelves - 1 && random.chance(0.06)) {
                missing.add(shelf);
                continue;
            }

            mesh.box(board, [-half, y, -0.25], [half, y + 0.025, 0.25]);
            if (shelf === shelves - 1) continue;
            const base = y + 0.025;
            for (let bay = 0; bay < bays; bay++) {
                const x0 = -half + (length * bay) / bays + 0.04;
                const width = length / bays - 0.08;
                // What stands on the board takes a stretch of it; the rest, if wide enough, is offered.
                let free: [number, number] = [x0, x0 + width];
                const kind = random.weighted<keyof typeof bayContents>(bayContents);
                if (kind === 'bare') {
                    // nothing
                } else if (kind === 'binders') {
                    // Binders and boxes of all sizes with gaps between, one leaning on its neighbour.
                    let x = x0 + random.range(0, 0.1);
                    const stop = x0 + width * random.range(0.5, 1);
                    while (x < stop - 0.1) {
                        const wide = random.range(0.08, 0.26);
                        if (x + wide > stop) break;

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
                    free = [Math.min(x + 0.02, x0 + width), x0 + width];
                } else if (kind === 'boxes') {
                    const fill = random.range(0.4, 1) * width;
                    const left = random.chance(0.5) ? x0 : x0 + width - fill;
                    const parcel = material();
                    const parcelTop = y + random.range(0.2, 0.3);
                    mesh.box(parcel, [left, base, -0.2], [left + fill, parcelTop, 0.2], ['bottom']);
                    context.withDetail(
                        'shelvingParcel',
                        () => drawShelvingShelvingParcelDetails(context, base, fill, left, parcelTop),
                        true,
                    );
                    free = left === x0 ? [left + fill, x0 + width] : [x0, left];
                } else if (kind === 'bottles') {
                    const count = Math.min(6, Math.floor(width / 0.1));
                    const pale = random.pick(['bottle', 'plasticWhite', 'plasticYellow', 'terracotta'] as const);
                    for (let n = 0; n < count; n++)
                        mesh.cylinder(
                            pale,
                            [x0 + 0.05 + n * 0.1, random.range(-0.1, 0.1)],
                            0.04,
                            [base, base + random.range(0.18, 0.28)],
                            {
                                segments: 6,
                            },
                        );
                    free = [x0 + count * 0.1 + 0.02, x0 + width];
                } else if (kind === 'rolls') {
                    // Rolls of paper or cable lying end on to the front.
                    const count = Math.min(3, Math.floor(width / 0.2));
                    for (let n = 0; n < count; n++)
                        mesh.tube(
                            random.pick(['cardboard', 'linen', 'cable'] as const),
                            [x0 + 0.1 + n * 0.2, base + 0.07, -0.18],
                            [x0 + 0.1 + n * 0.2, base + 0.07, 0.18],
                            0.07,
                            7,
                            true,
                        );
                    free = [x0 + count * 0.2 + 0.02, x0 + width];
                } else if (kind === 'crate') {
                    const wide = Math.min(width, random.range(0.4, 0.6));
                    mesh.box('woodPanel', [x0, base, -0.2], [x0 + wide, base + 0.22, 0.2], ['bottom']);
                    mesh.box(
                        'metalDark',
                        [x0 + 0.04, base + 0.22, -0.16],
                        [x0 + wide - 0.04, base + 0.225, 0.16],
                        ['bottom'],
                    );
                    free = [x0 + wide, x0 + width];
                } else {
                    // A box slid half off its board, and another fallen across it.
                    const wide = Math.min(width, 0.3);
                    mesh.orientedBox(
                        material(),
                        [x0 + wide / 2, base + 0.12, 0.12],
                        [wide, 0.22, 0.34],
                        [0.05, 0.1, 0.08],
                    );
                    free = [x0 + wide + 0.04, x0 + width];
                }
                if (base < 1.8 && free[1] - free[0] >= 0.2)
                    context.addSurface({ x0: free[0], z0: -0.2, x1: free[1], z1: 0.2 }, base, 'shelf');
            }
        }
        context.withDetail('shelvingFittings', () =>
            drawShelvingShelvingFittingsDetails(context, length, height, half, bays, frame, board, shelves, missing),
        );
        context.withDetail(
            'shelvingBrackets',
            () => drawShelvingShelvingBracketsDetails(context, length, height, half, bays, shelves, missing),
            true,
        );
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.27, x1: half + 0.03, z1: 0.27 });
    });

/** The colours a tank comes in: rust, dark iron or old paint, a few gone to yellow. */
const tankMetals = ['metalRust', 'metalRust', 'metalDark', 'metalPaint', 'paintYellow'] as const;

/** The lying tank fittings of a tank, drawn only where detail allows. */
const drawTankLyingTankFittingsDetails = (
    context: ChunkContext,
    x: number,
    z: number,
    radius: number,
    half: number,
    axle: number,
): void => {
    const { mesh } = context;
    mesh.cylinder('metalDark', [x, z], 0.14, [axle + radius, axle + radius + 0.03], { segments: 10 });
    for (let bolt = 0; bolt < 8; bolt++) {
        const angle = (bolt / 8) * Math.PI * 2;
        mesh.cylinder(
            'chrome',
            [x + Math.cos(angle) * 0.115, z + Math.sin(angle) * 0.115],
            0.01,
            [axle + radius + 0.03, axle + radius + 0.045],
            { segments: 5 },
        );
    }
    mesh.torus('metalDark', [x - half * 0.3, context.ceilingHeight - 0.2, z], 0.085, 0.015, { axis: 'y' });
    mesh.torus('metalDark', [x + half * 0.3, axle + radius + 0.12, z], 0.05, 0.008, { axis: 'y' });
    mesh.tube('metalDark', [x + half, axle - radius * 0.7, z], [x + half + 0.12, axle - radius * 0.7, z], 0.02, 6);
    mesh.torus('paintYellow', [x + half + 0.12, axle - radius * 0.7, z], 0.05, 0.008, { axis: 'x' });
};

/** The lying tank rivets of a tank, drawn only where detail allows. */
const drawTankLyingTankRivetsDetails = (
    context: ChunkContext,
    x: number,
    z: number,
    radius: number,
    half: number,
    axle: number,
): void => {
    const { mesh } = context;
    for (const offset of [-half * 0.55, 0, half * 0.55])
        for (let rivet = 0; rivet < 14; rivet++) {
            const angle = (rivet / 14) * Math.PI * 2;
            mesh.sphere(
                'metalDark',
                [x + offset + 0.03, axle + Math.cos(angle) * (radius + 0.012), z + Math.sin(angle) * (radius + 0.012)],
                0.012,
                4,
            );
        }
};

/** The tank fittings of a tank, drawn only where detail allows. */
const drawTankTankFittingsDetails = (
    context: ChunkContext,
    x: number,
    z: number,
    radius: number,
    height: number,
    pipeTop: number,
    facing: number,
    fx: number,
    fz: number,
    upright: number,
): void => {
    const { mesh } = context;
    const [gx, gz] = [x + fx * (radius + 0.03), z + fz * (radius + 0.03)];
    mesh.withFrame(
        { position: [gx, gz], turns: 0, pose: { yaw: Math.PI / 2 - facing } },
        () => {
            mesh.torus('chrome', [0, upright * 0.75, 0], 0.07, 0.008, { axis: 'z' });
            mesh.box('plasticWhite', [-0.065, upright * 0.75 - 0.065, -0.012], [0.065, upright * 0.75 + 0.065, -0.002]);
            mesh.orientedBox('signalRed', [0.015, upright * 0.75 + 0.02, 0.0], [0.004, 0.05, 0.002], [0, 0, -0.6]);
            mesh.tube('chrome', [0, upright * 0.75 - 0.07, -0.01], [0, upright * 0.75 - 0.12, -0.03], 0.008, 4);
            mesh.torus('metalDark', [0, height * 0.35, 0.0], 0.13, 0.015, { axis: 'z' });
            for (let bolt = 0; bolt < 8; bolt++) {
                const angle = (bolt / 8) * Math.PI * 2;
                mesh.sphere(
                    'chrome',
                    [Math.cos(angle) * 0.13, height * 0.35 + Math.sin(angle) * 0.13, 0.014],
                    0.011,
                    4,
                );
            }
            mesh.box('metalDark', [-0.15, 0.4, -0.01], [-0.05, 0.43, 0.0]);
        },
        0,
    );
    mesh.torus('metalDark', [x, Math.min(pipeTop, height + 0.25), z], 0.1, 0.015, { axis: 'y' });
    for (const angle of [0.6, 2.2, 3.8, 5.4])
        mesh.cylinder(
            'metalDark',
            [x + Math.cos(angle) * radius * 0.72, z + Math.sin(angle) * radius * 0.72],
            0.012,
            [height - radius * 0.4, height - radius * 0.4 + 0.03],
            { segments: 5 },
        );
};

/**
 * A riveted tank on its legs, with a domed head, a ladder or a gauge, a wheel valve low down, and a pipe
 * rising to the ceiling or cut off; or one lying on its side on two cradles, the way a boiler is laid.
 */
export const addTank = (context: ChunkContext, [x, z]: Vec2, radius: number, height: number): void => {
    const { mesh, random } = context;
    const metal = random.pick(tankMetals);
    if (random.chance(0.25)) {
        const half = radius * 1.4;
        const axle = 0.35 + radius;
        mesh.tube(metal, [x - half, axle, z], [x + half, axle, z], radius, 16, true);
        for (const offset of [-half * 0.55, 0, half * 0.55])
            mesh.tube(
                'metalDark',
                [x + offset - 0.01, axle, z],
                [x + offset + 0.01, axle, z],
                radius + 0.015,
                16,
                true,
            );
        for (const side of [-1, 1])
            mesh.box(
                'metalDark',
                [x + side * half * 0.6 - 0.07, 0, z - radius * 0.6],
                [x + side * half * 0.6 + 0.07, axle - radius * 0.6, z + radius * 0.6],
                ['bottom'],
            );
        mesh.tube('metalDark', [x - half * 0.3, axle + radius, z], [x - half * 0.3, context.ceilingHeight, z], 0.06, 8);
        mesh.cylinder('chrome', [x + half * 0.3, z], 0.04, [axle + radius, axle + radius + 0.12], { segments: 6 });
        context.withDetail('lyingTankFittings', () =>
            drawTankLyingTankFittingsDetails(context, x, z, radius, half, axle),
        );
        context.withDetail(
            'lyingTankRivets',
            () => drawTankLyingTankRivetsDetails(context, x, z, radius, half, axle),
            true,
        );
        context.addBoxCollider({
            x0: x - half - 0.05,
            z0: z - radius - 0.05,
            x1: x + half + 0.05,
            z1: z + radius + 0.05,
        });
        return;
    }
    for (let leg = 0; leg < 4; leg++) {
        const angle = (leg / 4) * Math.PI * 2 + Math.PI / 4;
        const [lx, lz] = [x + Math.cos(angle) * radius * 0.7, z + Math.sin(angle) * radius * 0.7];
        mesh.box('metalDark', [lx - 0.05, 0, lz - 0.05], [lx + 0.05, 0.35, lz + 0.05], ['bottom']);
    }
    mesh.cylinder(metal, [x, z], radius, [0.35, height - radius * 0.4], { segments: 20 });
    for (const y of [0.6, height * 0.5, height - radius * 0.5])
        mesh.torus('metalDark', [x, y, z], radius + 0.005, 0.02, { axis: 'y' });
    mesh.lathe(
        metal,
        [x, height - radius * 0.4, z],
        Array.from({ length: 6 }, (_, index): Vec2 => {
            const angle = (index / 5) * (Math.PI / 2);
            return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.4];
        }),
        20,
    );
    const pipeTop = random.chance(0.25) ? height + random.range(0.3, 0.8) : context.ceilingHeight;
    mesh.tube('metalDark', [x, height, z], [x, pipeTop, z], 0.07, 8);
    if (pipeTop < context.ceilingHeight)
        mesh.cylinder('metalDark', [x, z], 0.1, [pipeTop, pipeTop + 0.04], { segments: 8 });
    const facing = random.range(0, Math.PI * 2);
    const [fx, fz] = [Math.cos(facing), Math.sin(facing)];
    const upright = height - radius * 0.4;
    if (random.chance(0.4)) {
        // A ladder of rungs up the side, to the top of the barrel.
        for (const off of [-0.14, 0.14]) {
            const [ax, az] = [x + fx * (radius + 0.06) - fz * off, z + fz * (radius + 0.06) + fx * off];
            mesh.tube('metalDark', [ax, 0.35, az], [ax, upright, az], 0.01, 4);
        }
        for (let y = 0.5; y < upright; y += 0.3)
            mesh.tube(
                'metalDark',
                [x + fx * (radius + 0.06) + fz * 0.14, y, z + fz * (radius + 0.06) - fx * 0.14],
                [x + fx * (radius + 0.06) - fz * 0.14, y, z + fz * (radius + 0.06) + fx * 0.14],
                0.008,
                4,
            );
    } else if (random.chance(0.6)) {
        mesh.cylinder(
            'chrome',
            [x + fx * (radius + 0.03), z + fz * (radius + 0.03)],
            0.06,
            [upright * 0.6, upright * 0.6 + 0.02],
            { segments: 8 },
        );
    }
    if (random.chance(0.5)) {
        const [vx, vz] = [x - fx * (radius + 0.08), z - fz * (radius + 0.08)];
        mesh.tube('metalDark', [x - fx * radius, 0.5, z - fz * radius], [vx, 0.5, vz], 0.025, 6);
        mesh.torus('paintYellow', [vx, 0.5, vz], 0.07, 0.01, { axis: 'y' });
    }
    if (random.chance(0.3))
        mesh.level(
            'darkWater',
            { x0: x - radius - 0.2, z0: z - radius - 0.2, x1: x + radius + 0.2, z1: z + radius + 0.2 },
            0.004,
        );
    context.withDetail('tankFittings', () =>
        drawTankTankFittingsDetails(context, x, z, radius, height, pipeTop, facing, fx, fz, upright),
    );
    context.withDetail(
        'tankRivets',
        () => {
            for (const y of [0.6, height * 0.5, height - radius * 0.5])
                for (let rivet = 0; rivet < 20; rivet++) {
                    const angle = (rivet / 20) * Math.PI * 2;
                    mesh.sphere(
                        'metalDark',
                        [x + Math.cos(angle) * (radius + 0.012), y + 0.03, z + Math.sin(angle) * (radius + 0.012)],
                        0.011,
                        4,
                    );
                }
        },
        true,
    );
    context.addCircleCollider([x, z], radius + 0.05);
};

/** The finer parts of a ceiling pipe, drawn only where detail allows. */
const drawCeilingPipeDetails = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    radius: number,
    top: number,
    y: number,
    length: number,
    hangers: number,
): void => {
    const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    for (const [px, pz, sign] of [
        [from[0], from[1], 1],
        [to[0], to[1], -1],
    ] as const)
        context.mesh.tube(
            'metalDark',
            [px, y, pz],
            [px + ux * 0.05 * sign, y, pz + uz * 0.05 * sign],
            radius * 1.3,
            8,
            true,
        );
    for (let hanger = 1; hanger <= hangers; hanger++) {
        const t = hanger / (hangers + 1);
        const [hx, hz] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        context.mesh.tube(
            'metalDark',
            [hx - ux * 0.02, y, hz - uz * 0.02],
            [hx + ux * 0.02, y, hz + uz * 0.02],
            radius * 1.18,
            8,
            true,
        );
        context.mesh.box('metalDark', [hx - 0.04, top - 0.012, hz - 0.04], [hx + 0.04, top, hz + 0.04]);
    }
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
    const { random } = context;
    for (let hanger = 1; hanger <= hangers; hanger++) {
        const t = hanger / (hangers + 1);
        const [hx, hz] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        context.mesh.tube('metalDark', [hx, y + radius, hz], [hx, top, hz], 0.008, 4);
        const turn = random.next();
        if (turn < 0.25 && length > 0) {
            // A flanged joint, bolted ring either side of a seam.
            const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
            context.mesh.tube(
                'metalDark',
                [hx - ux * 0.03, y, hz - uz * 0.03],
                [hx + ux * 0.03, y, hz + uz * 0.03],
                radius * 1.25,
                8,
                true,
            );
        } else if (turn < 0.32) {
            // A valve wheel on a stem standing up beside the pipe.
            context.mesh.tube('metalDark', [hx, y - radius, hz], [hx, y - radius - 0.18, hz], 0.012, 4);
            context.mesh.torus('paintYellow', [hx, y - radius - 0.18, hz], 0.07, 0.01, { axis: 'y' });
            context.withDetail('ceilingPipeValve', () => {
                context.mesh.cylinder('metalDark', [hx, hz], radius * 0.7, [y - radius - 0.04, y - radius], {
                    segments: 8,
                });
                context.mesh.sphere('brass', [hx, y - radius - 0.19, hz], 0.016, 5);
            });
        }
    }
    if (length === 0) return;

    context.withDetail('ceilingPipeFittings', () =>
        drawCeilingPipeDetails(context, from, to, radius, top, y, length, hangers),
    );
};

/** A card catalogue: a wall of small wooden drawers with brass pulls and name cards, a few left pulled out. */
export const addCardCatalogue = (context: ChunkContext, placement: PropPlacement, columns = 6, rows = 8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [cw, ch] = [0.16, 0.12];
        const half = (columns * cw) / 2;
        const tall = rows * ch + 0.15;
        const wood = random.pick(['teak', 'woodPanel', 'birch'] as const);
        mesh.box(wood, [-half - 0.03, 0, -0.2], [half + 0.03, tall, 0.2], ['bottom']);
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const out = random.chance(0.06) ? random.range(0.08, 0.2) : 0;
                const [x, y] = [-half + column * cw + cw / 2, 0.1 + row * ch + ch / 2];
                mesh.box(
                    wood,
                    [x - cw / 2 + 0.008, y - ch / 2 + 0.008, 0.2],
                    [x + cw / 2 - 0.008, y + ch / 2 - 0.008, 0.215 + out],
                );
                mesh.box('brass', [x - 0.02, y - 0.012, 0.215 + out], [x + 0.02, y + 0.012, 0.225 + out]);
                mesh.box('plasticWhite', [x - 0.03, y + 0.02, 0.215 + out], [x + 0.03, y + 0.04, 0.217 + out]);
            }
        context.withDetail('catalogueFittings', () => {
            mesh.roundedBox(wood, [-half - 0.05, 0, -0.2], [half + 0.05, 0.08, 0.22], 0.006, 1);
            mesh.roundedBox(wood, [-half - 0.05, tall - 0.05, -0.22], [half + 0.05, tall, 0.24], 0.006, 1);
            mesh.tube(wood, [-half - 0.04, tall - 0.06, 0.24], [half + 0.04, tall - 0.06, 0.24], 0.008, 5);
            for (const side of [-1, 1])
                mesh.roundedBox(
                    wood,
                    [side * (half + 0.03), 0.1, -0.15],
                    [side * (half + 0.038), tall - 0.1, 0.15],
                    0.002,
                    1,
                );
        });
        context.withDetail(
            'catalogueLabels',
            () => {
                for (let row = 0; row < rows; row++)
                    for (let column = 0; column < columns; column++) {
                        const [x, y] = [-half + column * cw + cw / 2, 0.1 + row * ch + ch / 2];
                        mesh.box('brass', [x - 0.034, y + 0.016, 0.2], [x + 0.034, y + 0.018, 0.21]);
                        mesh.box('brass', [x - 0.034, y + 0.042, 0.2], [x + 0.034, y + 0.044, 0.21]);
                    }
            },
            true,
        );
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.2, x1: half + 0.03, z1: 0.24 });
    });

/** The finer parts of a storage cage, drawn only where detail allows. */
const drawStorageCageDetails = (context: ChunkContext, hw: number, hd: number, high: number): void => {
    const { mesh } = context;
    for (let x = -hw + 0.3; x < hw; x += 0.3) mesh.tube('metalPaint', [x, 0.3, hd], [x, high, hd], 0.004, 3);
    for (let z = -hd + 0.3; z < hd; z += 0.3) {
        mesh.tube('metalPaint', [-hw, 0.3, z], [-hw, high, z], 0.004, 3);
        mesh.tube('metalPaint', [hw, 0.3, z], [hw, high, z], 0.004, 3);
    }
    mesh.roundedBox('brass', [-0.05, 0.78, hd + 0.03], [0.05, 0.9, hd + 0.06], 0.01, 1);
    mesh.torus('chrome', [0, 0.9, hd + 0.045], 0.03, 0.005, { axis: 'z', arc: Math.PI });
    for (const y of [0.4, 1.6]) mesh.cylinder('metalDark', [hw * 0.0 - 0.4, hd], 0.012, [y, y + 0.1], { segments: 5 });
    for (const [x, z] of [
        [-hw, -hd],
        [hw, -hd],
        [-hw, hd],
        [hw, hd],
    ] as const)
        mesh.box('metalDark', [x - 0.05, 0, z - 0.05], [x + 0.05, 0.01, z + 0.05]);
    mesh.box('fairCream', [-0.06, 1.35, hd - 0.003], [0.06, 1.45, hd + 0.001]);
};

/** A wire storage cage, mesh sides and a padlocked gate, full of boxes and one chair that was never taken out. */
export const addStorageCage = (context: ChunkContext, placement: PropPlacement, size: Vec2 = [2, 1.6]): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd] = [size[0] / 2, size[1] / 2];
        const high = 2.1;
        for (const [x, z] of [
            [-hw, -hd],
            [hw, -hd],
            [-hw, hd],
            [hw, hd],
        ] as const)
            mesh.box('metalPaint', [x - 0.02, 0, z - 0.02], [x + 0.02, high, z + 0.02]);
        for (const y of [0.3, 1.0, 1.7, high]) {
            mesh.tube('metalPaint', [-hw, y, -hd], [hw, y, -hd], 0.008, 3);
            mesh.tube('metalPaint', [-hw, y, hd], [hw, y, hd], 0.008, 3);
            mesh.tube('metalPaint', [-hw, y, -hd], [-hw, y, hd], 0.008, 3);
            mesh.tube('metalPaint', [hw, y, -hd], [hw, y, hd], 0.008, 3);
        }
        for (let x = -hw + 0.2; x < hw; x += 0.2) mesh.tube('metalPaint', [x, 0.3, -hd], [x, high, -hd], 0.004, 3);
        mesh.box('metalDark', [-0.1, 0.9, hd - 0.03], [0.1, 1.0, hd + 0.03]);
        for (let box = random.integer(3, 9); box > 0; box--) {
            const [w, h, d] = [random.range(0.3, 0.55), random.range(0.25, 0.45), random.range(0.3, 0.5)];
            const x = random.range(-hw + 0.5, hw - 0.5);
            const z = random.range(-hd + 0.4, -hd + 0.9);
            const lift = random.chance(0.3) ? 0.4 : 0;
            const turn = random.range(-0.4, 0.4);
            mesh.orientedBox('cardboard', [x, h / 2 + lift, z], [w, h, d], [0, turn, 0], 0.008);
            context.withDetail(
                'cageBox',
                () =>
                    mesh.withFrame(
                        { position: [x, z], turns: 0, pose: { yaw: turn } },
                        () => {
                            mesh.box('plasticBeige', [-0.025, h, -d / 2], [0.025, h + 0.002, d / 2]);
                            mesh.box('plasticBeige', [-0.025, 0, d / 2], [0.025, h, d / 2 + 0.002]);
                            mesh.box('plasticWhite', [w * 0.15, h * 0.4, d / 2], [w * 0.4, h * 0.75, d / 2 + 0.002]);
                        },
                        lift,
                    ),
                true,
            );
        }
        context.withDetail('cageFittings', () => drawStorageCageDetails(context, hw, hd, high));
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });
