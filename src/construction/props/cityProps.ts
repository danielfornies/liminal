import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { stud } from '../elements/fixings';
import { addGlow, behaviorOf, type FixtureState } from '../elements/lighting';
import { addLightCone } from '../elements/lightVolumes';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

export type StreetLampOptions = { height?: number; state?: FixtureState; material?: MaterialKey };

/** The pole's base door and bolts, a cable gland and a clamped collar under the head, whatever its head. */
const addLampPostFittings = (context: ChunkContext, pole: MaterialKey, height: number): void => {
    const { mesh } = context;
    mesh.box('metalDark', [-0.06, 0.18, 0.14], [0.06, 0.5, 0.165], ['s']);
    mesh.box(pole, [-0.045, 0.2, 0.165], [0.045, 0.48, 0.17], ['s']);
    mesh.box('chrome', [0.025, 0.32, 0.17], [0.04, 0.37, 0.178]);
    mesh.cylinder('metalDark', [0, 0], 0.115, [0.62, 0.68], { segments: 12 });
    mesh.cylinder('metalDark', [0, 0], 0.075, [1.0, 1.04], { segments: 10 });
    mesh.cylinder('metalDark', [0, 0], 0.062, [height - 0.5, height - 0.46], { segments: 10 });
    context.withDetail(
        'lampBolts',
        () => {
            for (const [x, z] of [
                [-0.15, -0.15],
                [0.15, -0.15],
                [-0.15, 0.15],
                [0.15, 0.15],
            ])
                mesh.cylinder('chrome', [x, z], 0.016, [0.06, 0.085], { segments: 5 });
        },
        true,
    );
};

/**
 * A steel pole on a moulded base: its lamp head reaching out over +z on a bent arm, or a globe sitting on
 * top, a cone of light beneath unless dead. Some wear a sign plate or a faded poster.
 */
export const addStreetLamp = (context: ChunkContext, placement: PropPlacement, options: StreetLampOptions = {}): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = options.height ?? 5.6;
        const state = options.state ?? 'lit';
        const reach = 1.2;
        const bend = 0.45;
        const globe = random.chance(0.25);
        const pole = random.pick(['metalDark', 'metalDark', 'metalPaint', 'metalRust'] as const);
        mesh.lathe(
            pole,
            [0, 0, 0],
            [
                [0, 0],
                [0.2, 0],
                [0.2, 0.06],
                [0.16, 0.1],
                [0.15, 0.55],
                [0.11, 0.62],
                [0.09, 0.7],
                [0, 0.7],
            ],
            14,
        );
        mesh.cylinder(pole, [0, 0], 0.085, [0.7, globe ? height : height - bend], { topRadius: 0.06, segments: 12 });
        addLampPostFittings(context, pole, height);
        const plate = random.weighted({ plain: 4, bus: 1.5, poster: 1.5, none: 2 });
        if (plate === 'plain') mesh.box('plasticWhite', [-0.05, 2.4, 0.062], [0.05, 2.6, 0.075], ['n']);
        else if (plate === 'bus') {
            mesh.box('plasticYellow', [-0.17, 2.2, 0.065], [0.17, 2.55, 0.075], ['n']);
            mesh.box('metalDark', [-0.14, 2.3, 0.075], [0.14, 2.32, 0.077]);
        } else if (plate === 'poster')
            mesh.orientedBox(
                random.pick(['cardboard', 'plasticWhite', 'paintYellow'] as const),
                [0, random.range(1.5, 1.9), 0.075],
                [0.17, 0.24, 0.006],
                [0, 0, random.range(-0.12, 0.12)],
            );
        if (globe) {
            mesh.cylinder(pole, [0, 0], 0.1, [height, height + 0.06], { segments: 10 });
            const bulb = (slot: SlotInput) => mesh.sphere(slot, [0, height + 0.24, 0], 0.22, 10);
            if (state === 'dead') bulb('screen');
            else {
                const behavior = behaviorOf(state);
                const material = options.material ?? 'sodium';
                addGlow(context, material, { behavior, lightPosition: [0, height + 0.1, 0], candela: 34 }, bulb);
                addLightCone(context, [0, height + 0.1, 0], 2.4, {
                    behavior,
                    material: material === 'sodium' ? 'lampCone' : 'coolCone',
                    candela: 26,
                });
            }
            mesh.cylinder(pole, [0, 0], 0.05, [height + 0.46, height + 0.5], { segments: 8 });
            mesh.cylinder('metalDark', [0, 0], 0.14, [height + 0.4, height + 0.46], { segments: 10 });
            mesh.cylinder(pole, [0, 0], 0.012, [height + 0.5, height + 0.62], { segments: 4 });
            mesh.sphere('chrome', [0, height + 0.64, 0], 0.02, 5);
            for (const angle of [0, 1, 2, 3, 4, 5].map((spoke) => (spoke * Math.PI) / 3))
                mesh.tube(
                    'metalDark',
                    [Math.cos(angle) * 0.1, height + 0.02, Math.sin(angle) * 0.1],
                    [Math.cos(angle) * 0.2, height + 0.2, Math.sin(angle) * 0.2],
                    0.008,
                    4,
                );
            context.addCircleCollider([0, 0], 0.22);
            return;
        }
        mesh.torus(pole, [0, height - bend, bend], bend, 0.045, { axis: 'x', arc: Math.PI / 2 });
        mesh.tube(pole, [0, height, bend], [0, height + 0.03, reach - 0.25], 0.045, 10);
        mesh.roundedBox(pole, [-0.2, height - 0.02, reach - 0.35], [0.2, height + 0.16, reach + 0.32], 0.06);
        mesh.cylinder('metalDark', [0, reach - 0.05], 0.05, [height + 0.16, height + 0.22], { segments: 8 });
        mesh.box('metalDark', [-0.2, height - 0.05, reach - 0.36], [0.2, height - 0.02, reach + 0.33]);
        mesh.box('metalDark', [-0.21, height + 0.05, reach - 0.12], [0.21, height + 0.07, reach + 0.1]);
        mesh.tube('metalDark', [0, height - bend + 0.12, 0.02], [0, height - 0.05, bend - 0.04], 0.012, 4);
        mesh.sphere('metalDark', [0, height + 0.04, 0], 0.07, 7);
        const lens = (slot: SlotInput) =>
            mesh.roundedBox(slot, [-0.15, height - 0.07, reach - 0.27], [0.15, height - 0.01, reach + 0.24], 0.025, 1);
        if (state === 'dead') {
            lens('screen');
        } else {
            const behavior = behaviorOf(state);
            const material = options.material ?? 'sodium';
            addGlow(context, material, { behavior, lightPosition: [0, height - 0.3, reach], candela: 34 }, lens);
            addLightCone(context, [0, height - 0.05, reach], 2.4, {
                behavior,
                material: material === 'sodium' ? 'lampCone' : 'coolCone',
                candela: 26,
            });
        }
        context.addCircleCollider([0, 0], 0.22);
    });

/** A short post with a domed or flat head and a reflective band, in yellow, grey, red or rusted steel; some lean. */
export const addBollard = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick([
            'paintYellow',
            'paintYellow',
            'concrete',
            'metalPaint',
            'plasticRed',
            'metalRust',
        ] as const);
        const height = random.range(0.7, 1.05);
        const flat = random.chance(0.3);
        const lean = random.chance(0.15) ? random.range(-0.08, 0.08) : 0;
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { pitch: lean } }, () => {
            mesh.lathe(
                paint,
                [0, 0, 0],
                [
                    [0, 0],
                    [0.12, 0],
                    [0.12, 0.04],
                    [0.1, 0.06],
                    [0.1, height - 0.1],
                    ...(flat
                        ? ([
                              [0.11, height - 0.1],
                              [0.11, height],
                              [0, height],
                          ] as Vec2[])
                        : ([
                              [0.085, height - 0.03],
                              [0.05, height - 0.01],
                              [0, height],
                          ] as Vec2[])),
                ],
                14,
            );
            mesh.cylinder('metalDark', [0, 0], 0.125, [0.04, 0.06], { segments: 14 });
            mesh.cylinder('metalDark', [0, 0], 0.104, [height - 0.12, height - 0.1], { segments: 14 });
            if (!flat) mesh.cylinder('metalDark', [0, 0], 0.088, [height - 0.04, height - 0.025], { segments: 14 });
            if (paint === 'paintYellow' || random.chance(0.4)) {
                const band = random.range(0.55, height - 0.2);
                mesh.cylinder('plasticWhite', [0, 0], 0.102, [band, band + 0.06], { segments: 14, capped: false });
                mesh.cylinder('metalDark', [0, 0], 0.105, [band - 0.04, band - 0.02], { segments: 14, capped: false });
                mesh.cylinder('metalDark', [0, 0], 0.105, [band + 0.06, band + 0.08], { segments: 14, capped: false });
                if (band + 0.17 < height - 0.12)
                    mesh.cylinder('plasticWhite', [0, 0], 0.103, [band + 0.11, band + 0.17], {
                        segments: 14,
                        capped: false,
                    });
            }
        });
        context.addCircleCollider([0, 0], 0.12);
    });

/**
 * A skip, long side along x: flared body, ribs, lifting pockets, casters and a lid shut, propped open or
 * thrown back, in rust, green, blue or grey, now and then stencilled, dented or heaped over its rim. A shut
 * lid is somewhere to leave things.
 */
export const addDumpster = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick([
            'metalRust',
            'metalRust',
            'metalPaint',
            'paintGreen',
            'darkPaint',
            'plasticRed',
        ] as const);
        const lean = random.range(0.04, 0.12);
        mesh.extrudeSide(
            paint,
            [
                [-0.5, 0.14],
                [0.5, 0.14],
                [0.62, 1.2],
                [-0.6, 1.2],
            ],
            [-1, 1],
            0.03,
        );
        for (const x of [-0.65, 0.65]) {
            mesh.orientedBox('metalDark', [x, 0.67, -0.585], [0.08, 1.04, 0.05], [lean, 0, 0]);
            mesh.orientedBox('metalDark', [x, 0.67, 0.595], [0.08, 1.04, 0.05], [-lean - 0.01, 0, 0]);
        }
        for (const x of [-1.03, 1.03]) mesh.box('metalDark', [x - 0.04, 0.55, -0.35], [x + 0.04, 0.7, 0.35]);
        mesh.roundedBox('metalDark', [-1.03, 1.18, -0.64], [1.03, 1.24, 0.66], 0.02, 1);
        // Some wear a stencilled number, a stripe of hazard paint, or a dent where something was dropped in.
        const mark = random.weighted({ none: 4, number: 2, stripe: 1.5, dent: 1.5 });
        const markX = random.range(-0.5, 0.5);
        if (mark === 'number') mesh.box('plasticWhite', [markX - 0.16, 0.5, 0.592], [markX + 0.16, 0.7, 0.6], ['n']);
        else if (mark === 'stripe') mesh.box('paintYellow', [-0.55, 0.9, 0.598], [0.55, 0.98, 0.605], ['n']);
        else if (mark === 'dent')
            mesh.orientedBox('metalDark', [markX, 0.6, -0.6], [0.4, 0.3, 0.03], [0.1, random.range(-0.4, 0.4), 0.1]);
        // The lid may be shut, propped a little or thrown right back, and the skip heaped over its rim.
        const lid = random.next();
        const shut = lid < 0.35;
        const lift = shut ? 0.02 : random.range(0.15, 0.55) + (lid > 0.88 ? 0.5 : 0);
        if (lid > 0.45 && random.chance(0.5)) {
            const heap = random.pick(['rubber', 'rubber', 'plasticWhite', 'cardboard'] as const);
            mesh.lathe(
                heap,
                [random.range(-0.5, 0.5), 1.15, random.range(-0.2, 0.2)],
                [
                    [0, 0],
                    [0.3, 0.01],
                    [0.32, 0.16],
                    [0.2, 0.34],
                    [0.04, 0.4],
                    [0, 0.38],
                ],
                9,
            );
        }
        mesh.withFrame({ position: [0, -0.62], turns: 0 }, () =>
            mesh.orientedBox(
                'metalDark',
                [0, 1.25 + Math.sin(lift) * 0.31, Math.cos(lift) * 0.31],
                [2.0, 0.04, 0.62],
                [-lift, 0, 0],
                0.015,
            ),
        );
        mesh.orientedBox('metalDark', [0, 1.26, 0.35], [2.0, 0.04, 0.6], [0, 0, 0], 0.015);
        if (shut) {
            mesh.box('rubber', [-0.9, 1.28, 0.1], [-0.84, 1.3, 0.6]);
            context.addSurface({ x0: -0.8, z0: 0.08, x1: 0.95, z1: 0.6 }, 1.28, 'table');
        }
        if (random.chance(0.35)) {
            const [x, z] = [random.range(-0.6, 0.6), random.range(0.85, 1.05)];
            const box = random.pick(['cardboard', 'cardboard', 'plasticWhite', 'teak'] as const);
            mesh.box(box, [x - 0.3, 0, z - 0.2], [x + 0.3, random.range(0.2, 0.4), z + 0.2], ['bottom']);
        }
        for (const y of [0.4, 0.8])
            for (const z of [-1, 1]) {
                const face = 0.5 + (y - 0.14) * 0.094;
                mesh.box(
                    'metalDark',
                    [-0.95, y - 0.015, Math.min(z * face, z * (face + 0.012))],
                    [0.95, y + 0.015, Math.max(z * face, z * (face + 0.012))],
                );
            }
        for (const x of [-1, 1]) {
            mesh.box('metalDark', [x * 0.5 - 0.06, 1.0, -0.64], [x * 0.5 + 0.06, 1.2, -0.6]);
            mesh.box('metalDark', [x * 0.8 - 0.1, 1.24, 0.6], [x * 0.8 + 0.1, 1.28, 0.66]);
        }
        for (const x of [-0.85, 0.85])
            for (const z of [-0.4, 0.4]) {
                mesh.box('metalDark', [x - 0.05, 0.1, z - 0.05], [x + 0.05, 0.14, z + 0.05]);
                mesh.tube('rubber', [x - 0.025, 0.055, z], [x + 0.025, 0.055, z], 0.055, 10, true);
            }
        context.addBoxCollider({ x0: -1.07, z0: -0.66, x1: 1.07, z1: 0.66 });
    });

/** A few rubbish bags, mostly black, slumped together, each tied off at the neck; now and then one has split. */
export const addTrashBags = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { random, mesh } = context;
        const count = random.integer(2, 6);
        const tint = random.pick(['rubber', 'rubber', 'rubber', 'plasticWhite', 'darkPaint', 'plasticYellow'] as const);
        for (let bag = 0; bag < count; bag++) {
            const size = random.range(0.65, 1.3);
            const bagMaterial = random.chance(0.75) ? tint : 'rubber';
            const squash = random.range(0.75, 1);
            const profile: Vec2[] = [
                [0, 0],
                [0.2, 0.01],
                [0.3, 0.1],
                [0.32, 0.22],
                [0.27, 0.38],
                [0.15, 0.5],
                [0.05, 0.56],
                [0.035, 0.6],
                [0.06, 0.66],
                [0.02, 0.68],
                [0, 0.68],
            ].map(([radius, height]): Vec2 => [radius * size, height * size * squash]);
            const at: Vec2 = [random.range(-0.35, 0.35), random.range(-0.35, 0.35)];
            // Now and then a bag has slumped onto its side, its litter spread on the ground.
            if (random.chance(0.25)) {
                mesh.withFrame(
                    { position: at, turns: 0, pose: { roll: random.range(0.3, 0.5), yaw: random.range(-3, 3) } },
                    () => mesh.lathe(bagMaterial, [0, 0, 0], profile, 8),
                    0.1,
                );
                for (let scrap = 0; scrap < 3; scrap++)
                    mesh.orientedBox(
                        random.pick(['cardboard', 'plasticWhite', 'rubber'] as const),
                        [at[0] + random.range(-0.7, 0.7), 0.01, at[1] + random.range(0.2, 0.7)],
                        [random.range(0.08, 0.2), 0.012, random.range(0.08, 0.2)],
                        [0, random.range(0, 3), 0],
                    );
            } else mesh.lathe(bagMaterial, [at[0], 0, at[1]], profile, 12);
        }
        context.addCircleCollider([0, 0], 0.45);
    });

/** The coils behind the glass, price tags, a lit header, a vent, a lock, a returns cup and feet of a vending machine. */
const addVendingFittings = (context: ChunkContext, body: MaterialKey, rows: number): void => {
    const { mesh } = context;
    for (let row = 0; row < rows; row++) {
        const y = 0.8 + row * (rows === 4 ? 0.23 : 0.3);
        mesh.tube('chrome', [-0.33, y + 0.02, 0.32], [0.19, y + 0.02, 0.32], 0.005, 4);
        mesh.box('plasticWhite', [-0.34, y - 0.045, 0.37], [0.2, y - 0.015, 0.378], ['n']);
        context.withDetail(
            `vendingPrice${row}`,
            () => {
                for (let tag = 0; tag < 5; tag++) {
                    const x = -0.3 + tag * 0.1;
                    mesh.box('darkPaint', [x, y - 0.04, 0.378], [x + 0.05, y - 0.02, 0.38]);
                }
            },
            true,
        );
    }
    mesh.box('plasticWhite', [-0.36, 1.73, 0.3], [0.22, 1.82, 0.318], ['n']);
    mesh.box('darkPaint', [-0.32, 1.755, 0.318], [0.0, 1.795, 0.32]);
    mesh.box('metalDark', [-0.4, 0.06, 0.298], [0.4, 0.17, 0.306], ['n']);
    for (let slat = 0; slat < 4; slat++)
        mesh.box('screen', [-0.36, 0.08 + slat * 0.025, 0.306], [0.36, 0.092 + slat * 0.025, 0.31]);
    mesh.box('metalDark', [-0.34, 0.17, 0.3], [0.2, 0.44, 0.312], ['n']);
    mesh.box('chrome', [-0.2, 0.28, 0.312], [0.06, 0.34, 0.318]);
    mesh.box('chrome', [0.27, 0.7, 0.3], [0.33, 0.74, 0.318]);
    mesh.cylinder('chrome', [0.38, 0.32], 0.015, [0.8, 0.84], { segments: 6 });
    mesh.box('metalDark', [0.26, 0.88, 0.37], [0.38, 0.9, 0.38]);
    mesh.box(body, [-0.45, 1.84, -0.4], [0.45, 1.86, 0.3]);
};

/** A drinks machine whose lit front faces +z: rows of cans behind glass, buttons, a coin slot and a flap. */
export const addVendingMachine = (
    context: ChunkContext,
    placement: PropPlacement,
    body: MaterialKey = 'plasticRed',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('vendingMachine', [0, 1, 0]);
        mesh.roundedBox(body, [-0.45, 0.04, -0.4], [0.45, 1.85, 0.3], 0.03);
        mesh.box('metalDark', [-0.42, 0, -0.37], [0.42, 0.04, 0.27], ['bottom']);
        if (random.chance(0.8)) {
            const behavior: LightBehavior = random.chance(0.2) ? { kind: 'flicker' } : { kind: 'buzz' };
            addGlow(context, 'neonWhite', { behavior, lightPosition: [0, 1.2, 0.8], candela: 3 }, (slot) =>
                mesh.box(slot, [-0.34, 0.75, 0.3], [0.2, 1.7, 0.305], ['n']),
            );
        } else mesh.box('screen', [-0.34, 0.75, 0.3], [0.2, 1.7, 0.305], ['n']);
        const cans = ['plasticRed', 'plasticYellow', 'plasticWhite', 'chrome', 'paintYellow'] as const;
        const stock = random.weighted({ cans: 4, bottles: 2, snacks: 2, bare: 1 });
        const rows = random.integer(3, 4);
        for (let row = 0; row < rows; row++) {
            const y = 0.8 + row * (rows === 4 ? 0.23 : 0.3);
            mesh.box('metalDark', [-0.34, y - 0.012, 0.305], [0.2, y, 0.37]);
            const flavor = cans[random.integer(0, cans.length - 1)];
            const stocked = stock === 'bare' ? 0 : random.chance(0.25) ? random.integer(1, 5) : 6;
            for (let item = 0; item < stocked; item++) {
                const x = -0.3 + item * 0.085;
                if (stock === 'snacks')
                    mesh.box(random.pick(cans), [x - 0.03, y + 0.02, 0.33], [x + 0.03, y + 0.15, 0.345]);
                else if (stock === 'bottles') mesh.cylinder('bottle', [x, 0.345], 0.026, [y, y + 0.2], { segments: 6 });
                else mesh.cylinder(flavor, [x, 0.345], 0.03, [y, y + 0.12], { segments: 6 });
            }
        }
        mesh.box('glass', [-0.34, 0.75, 0.38], [0.2, 1.7, 0.385]);
        addVendingFittings(context, body, rows);
        for (const y of [0.71, 1.7]) mesh.roundedBox(body, [-0.38, y, 0.3], [0.24, y + 0.04, 0.39], 0.01, 1);
        for (const x of [-0.38, 0.2]) mesh.roundedBox(body, [x, 0.75, 0.3], [x + 0.04, 1.7, 0.39], 0.01, 1);
        mesh.roundedBox('metalDark', [0.24, 0.85, 0.3], [0.4, 1.6, 0.37], 0.01, 1);
        for (let button = 0; button < 6; button++) {
            const y = 1.5 - button * 0.065;
            mesh.box('plasticWhite', [0.27, y, 0.365], [0.37, y + 0.045, 0.385], ['n']);
        }
        mesh.box('chrome', [0.3, 1.0, 0.37], [0.34, 1.07, 0.38]);
        mesh.roundedBox('screen', [0.28, 1.12, 0.365], [0.37, 1.17, 0.375], 0.005, 1);
        mesh.box('rubber', [-0.32, 0.18, 0.3], [0.18, 0.42, 0.31]);
        mesh.roundedBox('metalDark', [-0.32, 0.3, 0.31], [0.18, 0.42, 0.34], 0.015, 1);
        if (random.chance(0.3)) mesh.orientedBox('plasticYellow', [-0.1, 1.76, 0.36], [0.1, 0.07, 0.01], [0, 0, 0.1]);
        if (random.chance(0.25)) mesh.orientedBox('cardboard', [0.32, 0.6, 0.38], [0.1, 0.12, 0.01], [0, 0, -0.2]);
        // Now and then a hand-written note, a sticker, or a long crack across the glass.
        const wear = random.weighted({ none: 5, note: 1.5, sticker: 1.5, crack: 1 });
        if (wear === 'note') mesh.orientedBox('plasticWhite', [-0.1, 1.45, 0.39], [0.12, 0.09, 0.004], [0, 0, 0.05]);
        else if (wear === 'sticker')
            mesh.orientedBox(
                'signOrange',
                [random.range(-0.25, 0.1), random.range(0.9, 1.5), 0.39],
                [0.07, 0.07, 0.004],
                [0, 0, 0.6],
            );
        else if (wear === 'crack')
            mesh.orientedBox('plasticWhite', [-0.07, 1.2, 0.388], [0.5, 0.008, 0.002], [0, 0, 0.9]);
        context.addBoxCollider({ x0: -0.45, z0: -0.4, x1: 0.45, z1: 0.42 });
    });

/** Neon colours for signs and marquees. */
export const neonColors = [
    'neonPink',
    'neonCyan',
    'neonViolet',
    'neonAmber',
    'neonGreen',
    'neonRed',
] as const satisfies readonly MaterialKey[];

/** The side profile of an arcade cabinet, back to front, in `[z, y]`. */
const cabinetProfile: Vec2[] = [
    [-0.42, 0],
    [0.5, 0],
    [0.5, 0.92],
    [0.56, 0.97],
    [0.56, 1.0],
    [0.24, 1.05],
    [0.18, 1.52],
    [0.26, 1.56],
    [0.24, 1.78],
    [-0.42, 1.78],
];

/** The height of the arcade control panel's top at depth `z`. */
const panelTop = (z: number): number => 1.0 + (0.56 - z) * 0.156 + 0.012;

/** An upright arcade cabinet facing +z: moulded sides, a screen, a control panel and a marquee in `marquee` colour. */
export const addArcadeCabinet = (
    context: ChunkContext,
    placement: PropPlacement,
    marquee: MaterialKey,
    options: { isOn?: boolean; castsLight?: boolean } = {},
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const isOn = options.isOn ?? true;
        if (isOn) context.addEmitter('arcadeMachine', [0, 1.2, 0.2]);
        const shell = random.pick([
            'darkPaint',
            'darkPaint',
            'darkPaint',
            'metalPaint',
            'paintGreen',
            'plasticRed',
        ] as const);
        mesh.extrudeSide(shell, cabinetProfile, [-0.33, 0.33]);
        for (const x of [-0.36, 0.33]) mesh.extrudeSide('metalDark', cabinetProfile, [x, x + 0.03]);
        mesh.box('rubber', [-0.33, 0.1, 0.5], [0.33, 0.12, 0.51]);
        mesh.orientedBox('metalDark', [0, 1.29, 0.205], [0.62, 0.48, 0.02], [-0.13, 0, 0]);
        mesh.orientedBox(isOn ? 'screenGlow' : 'screen', [0, 1.29, 0.217], [0.52, 0.4, 0.015], [-0.13, 0, 0]);
        mesh.orientedBox('metalDark', [0, panelTop(0.4) - 0.006, 0.4], [0.65, 0.012, 0.33], [-0.155, 0, 0]);
        // A joystick and buttons, or a trackball and a few more buttons, or a lone wheel.
        const control = random.weighted({ stick: 5, ball: 1.5, wheel: 1 });
        const stickAt = control === 'stick' ? -0.17 : -0.2;
        if (control === 'ball') mesh.sphere('plasticRed', [stickAt, panelTop(0.4) + 0.01, 0.4], 0.045, 8);
        else if (control === 'wheel') {
            mesh.cylinder('metalDark', [0, 0.42], 0.015, [panelTop(0.42), panelTop(0.42) + 0.04], { segments: 6 });
            mesh.torus('rubber', [0, panelTop(0.42) + 0.05, 0.42], 0.1, 0.014, { axis: 'y' });
        } else {
            mesh.cylinder('metalDark', [stickAt, 0.4], 0.02, [panelTop(0.4), panelTop(0.4) + 0.02], { segments: 6 });
            mesh.cylinder('chrome', [stickAt, 0.4], 0.008, [panelTop(0.4), panelTop(0.4) + 0.08], {
                segments: 4,
                capped: false,
            });
            mesh.sphere(
                random.pick(['plasticRed', 'plasticRed', 'plasticYellow', 'plasticWhite'] as const),
                [stickAt, panelTop(0.4) + 0.09, 0.4],
                0.022,
                6,
            );
        }
        const buttons = ['plasticRed', 'plasticYellow', 'plasticWhite'] as const;
        const buttonCount = control === 'wheel' ? 0 : random.integer(3, 8);
        for (let button = 0; button < buttonCount; button++) {
            const x = (button % 3) * 0.07;
            const z = 0.36 + Math.floor(button / 3) * 0.07;
            const y = panelTop(z);
            mesh.cylinder(buttons[random.integer(0, 2)], [x, z], 0.017, [y - 0.01, y + 0.015], { segments: 6 });
        }
        mesh.box('metalDark', [-0.14, 0.3, 0.49], [0.14, 0.62, 0.515], ['n']);
        addGlow(context, 'neonRed', {}, (slot) => {
            for (const x of [-0.06, 0.06]) mesh.box(slot, [x - 0.02, 0.5, 0.515], [x + 0.02, 0.56, 0.52], ['n']);
        });
        const behavior: LightBehavior = isOn ? { kind: 'buzz' } : { kind: 'flicker' };
        // A marquee may have lost its far end, leaving a stub of dead plastic hanging off the box.
        const broken = random.chance(0.15);
        const marqueeWidth = broken ? random.range(0.3, 0.45) : 0.62;
        addGlow(
            context,
            marquee,
            options.castsLight ? { behavior, lightPosition: [0, 1.5, 0.9], candela: 2.5 } : { behavior },
            (slot) =>
                mesh.orientedBox(
                    slot,
                    [(marqueeWidth - 0.62) / 2, 1.67, 0.255],
                    [marqueeWidth, 0.19, 0.02],
                    [-0.09, 0, 0],
                ),
        );
        if (broken) mesh.orientedBox('metalDark', [0.2, 1.6, 0.28], [0.18, 0.12, 0.015], [-0.09, 0, 0.5]);
        if (random.chance(0.25)) mesh.box('plasticYellow', [0.1, 0.85, 0.51], [0.18, 0.91, 0.515], ['n']);
        // Now and then a hand-lettered card stuck over the screen, or a sticker on the cabinet's flank.
        if (random.chance(0.12))
            mesh.orientedBox('plasticWhite', [0, 1.3, 0.228], [0.34, 0.12, 0.004], [-0.13, 0, random.range(-0.1, 0.1)]);
        if (random.chance(0.2))
            mesh.orientedBox(
                random.pick(['signOrange', 'plasticYellow', 'neonCyan'] as const),
                [random.pick([-1, 1]) * 0.363, random.range(0.4, 1.2), random.range(-0.1, 0.3)],
                [0.003, 0.2, 0.2],
                [0, 0, random.range(-0.3, 0.3)],
            );
        if (random.chance(0.3)) {
            // A few coins left on the floor in front, and now and then a strip of tickets.
            for (let coin = 0; coin < random.integer(1, 3); coin++)
                mesh.cylinder('brass', [random.range(-0.3, 0.3), random.range(0.65, 0.95)], 0.02, [0, 0.004], {
                    segments: 5,
                });
            if (random.chance(0.4))
                mesh.orientedBox(
                    'paintYellow',
                    [random.range(-0.2, 0.2), 0.005, 0.85],
                    [0.05, 0.004, 0.3],
                    [0, random.range(-1, 1), 0],
                );
        }
        context.addBoxCollider({ x0: -0.36, z0: -0.42, x1: 0.36, z1: 0.56 });
    });

/** A signal head's three lamps under hooded visors, facing `facing` along z. */
const addSignalLamps = (context: ChunkContext, facing: number, blink: LightBehavior): void => {
    const { mesh } = context;
    for (const [index, material] of (['signalRed', 'signalAmber', 'signalGreen'] as const).entries()) {
        const y = 3.22 - index * 0.27;
        const front = facing * 0.135;
        const lamp = (slot: SlotInput) =>
            mesh.tube(slot, [0, y, front - facing * 0.015], [0, y, front + facing * 0.005], 0.09, 12, true);
        if (material === 'signalAmber')
            addGlow(context, material, { behavior: blink, lightPosition: [0, y, facing * 0.8], candela: 4 }, lamp);
        else lamp('screen');
        mesh.orientedBox('metalDark', [0, y + 0.11, front + facing * 0.065], [0.21, 0.01, 0.13], [facing * 0.15, 0, 0]);
        for (const x of [-0.105, 0.105])
            mesh.box(
                'metalDark',
                [x - 0.005, y - 0.1, front + facing * 0.005 - 0.07],
                [x + 0.005, y + 0.11, front + facing * 0.005 + 0.07],
            );
        mesh.tube('metalDark', [0, y, front - facing * 0.03], [0, y, front - facing * 0.005], 0.1, 12, true);
    }
};

/** A traffic signal on its pole, heads facing ±z, blinking amber at nobody. */
export const addTrafficSignal = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const pole = random.pick(['metalDark', 'metalDark', 'metalPaint', 'metalRust'] as const);
        mesh.lathe(
            pole,
            [0, 0, 0],
            [
                [0, 0],
                [0.14, 0],
                [0.14, 0.05],
                [0.09, 0.12],
                [0.075, 0.2],
                [0, 0.2],
            ],
            12,
        );
        mesh.cylinder(pole, [0, 0], 0.065, [0.2, 3.6], { segments: 12 });
        mesh.sphere(pole, [0, 3.6, 0], 0.07, 10);
        // A push button box for walkers, a street name blade up top, a bill stuck to the pole, or bare.
        if (random.chance(0.75)) {
            mesh.roundedBox('plasticYellow', [-0.1, 1.0, 0.06], [0.1, 1.25, 0.12], 0.02, 1);
            mesh.sphere('metalDark', [0, 1.17, 0.125], 0.025, 8);
        }
        const extra = random.weighted({ none: 3, blade: 2, bill: 2 });
        if (extra === 'blade') {
            mesh.roundedBox('plasticWhite', [-0.4, 3.45, -0.02], [0.4, 3.6, 0.02], 0.008, 1);
            mesh.box('paintGreen', [-0.37, 3.47, 0.02], [0.37, 3.58, 0.022], ['n']);
        } else if (extra === 'bill')
            mesh.orientedBox('cardboard', [0, 1.7, 0.067], [0.16, 0.22, 0.004], [0, 0, random.range(-0.15, 0.15)]);
        mesh.roundedBox('metalDark', [-0.16, 2.5, -0.12], [0.16, 3.4, 0.12], 0.04);
        mesh.box('metalDark', [-0.25, 2.42, -0.01], [0.25, 3.48, 0.01]);
        for (const y of [2.55, 3.35]) {
            mesh.box('metalDark', [-0.2, y - 0.02, -0.05], [0.2, y + 0.02, 0.05]);
            mesh.tube('metalDark', [0, y, -0.02], [0, y, 0.0], 0.075, 8, true);
        }
        mesh.cylinder('metalDark', [0, 0], 0.085, [1.5, 1.55], { segments: 12 });
        mesh.cylinder('metalDark', [0, 0], 0.085, [0.9, 0.95], { segments: 12 });
        mesh.box('metalDark', [-0.19, 0.8, -0.2], [-0.17, 1.0, -0.17]);
        const blink: LightBehavior = { kind: 'blink', periodSeconds: 1.4, duty: 0.5 };
        for (const facing of [-1, 1]) addSignalLamps(context, facing, blink);
        context.addCircleCollider([0, 0], 0.15);
    });

/** What a wheeled bin's body is moulded with: a rolled rim, ribs down its flanks, a handle behind and its maker's plate. */
const drawBinMoulding = (mesh: MeshBatcher, body: MaterialKey): void => {
    for (const side of [-1, 1]) {
        mesh.box(body, [side * 0.26, 0.86, -0.29], [side * 0.3, 0.9, 0.3]);
        for (const z of [-0.14, 0, 0.14])
            mesh.box(body, [side * 0.255, 0.14, z - 0.02], [side * 0.272, 0.84, z + 0.02]);
        mesh.box(body, [side * 0.21 - 0.02, 0.88, -0.38], [side * 0.21 + 0.02, 0.93, -0.29]);
    }
    mesh.tube(body, [-0.24, 0.915, -0.375], [0.24, 0.915, -0.375], 0.018, 6);
    mesh.box(body, [-0.27, 0.86, 0.28], [0.27, 0.9, 0.335]);
    mesh.box('plasticWhite', [-0.05, 0.75, 0.3], [0.05, 0.79, 0.314]);
    mesh.box('metalDark', [-0.2, 0.0, 0.2], [0.2, 0.06, 0.26]);
};

/**
 * A wheelie bin on two wheels, facing +z: lid shut or flung open, or lying on its side with its litter
 * about it. A bin put out `standing` is never found on its side.
 */
export const addWheelieBin = (context: ChunkContext, placement: PropPlacement, { standing = false } = {}): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = random.pick([
            'plasticRed',
            'darkPaint',
            'metalPaint',
            'plasticYellow',
            'paintGreen',
            'plasticBeige',
        ] as const);
        const lidPaint = random.chance(0.6) ? body : random.pick(['darkPaint', 'plasticYellow', 'paintGreen'] as const);
        const state = random.weighted({ shut: 4, open: 2, fallen: standing ? 0 : 1, ajar: 1.5 });
        const tag = random.weighted({ none: 4, number: 2, sticker: 1 });
        const draw = () => {
            mesh.extrudeSide(
                body,
                [
                    [-0.28, 0.06],
                    [0.28, 0.06],
                    [0.32, 0.95],
                    [-0.3, 0.95],
                ],
                [-0.26, 0.26],
                0.02,
            );
            mesh.box('rubber', [-0.2, 0.9, -0.31], [0.2, 0.94, -0.29]);
            if (tag === 'number') mesh.box('plasticWhite', [-0.1, 0.5, 0.294], [0.1, 0.66, 0.3], ['n']);
            else if (tag === 'sticker')
                mesh.orientedBox('plasticYellow', [0.1, 0.6, 0.296], [0.08, 0.1, 0.004], [0, 0, 0.3]);
            for (const x of [-0.29, 0.29]) {
                mesh.tube('rubber', [x - 0.02, 0.1, -0.28], [x + 0.02, 0.1, -0.28], 0.1, 8, true);
                mesh.tube('metalDark', [x - 0.03, 0.1, -0.28], [x + 0.03, 0.1, -0.28], 0.04, 6, true);
            }
            mesh.tube('metalDark', [-0.3, 0.1, -0.28], [0.3, 0.1, -0.28], 0.012, 5);
            mesh.box('metalDark', [-0.14, 0.83, 0.31], [0.14, 0.87, 0.335]);
            mesh.box(body, [-0.31, 0.915, -0.29], [0.33, 0.95, 0.3]);
            for (const x of [-0.12, 0.12]) mesh.box(body, [x - 0.015, 0.2, 0.28], [x + 0.015, 0.75, 0.32], ['n']);
            for (const x of [-0.26, 0.26]) mesh.box('metalDark', [x - 0.02, 0.9, -0.33], [x + 0.02, 0.94, -0.29]);
            context.withDetail('bin', () => drawBinMoulding(mesh, body));
        };
        if (state === 'fallen') {
            // Rolled onto its side, mouth to +x; its collider is drawn upright, over the footprint it lies in.
            const at: Vec2 = [random.range(-0.2, 0.2), random.range(-0.2, 0.2)];
            mesh.withFrame({ position: at, turns: 0, pose: { roll: Math.PI / 2 } }, draw, 0.32);
            for (let scrap = 0; scrap < 4; scrap++)
                mesh.orientedBox(
                    random.pick(['cardboard', 'plasticWhite', 'rubber'] as const),
                    // Each a hair above the last, so where two overlap neither flickers through the other.
                    [at[0] + random.range(-0.2, 0.9), 0.01 + scrap * 0.003, at[1] + random.range(-0.5, 0.5)],
                    [random.range(0.08, 0.22), 0.012, random.range(0.08, 0.22)],
                    [0, random.range(0, 3), 0],
                );
            context.addBoxCollider({ x0: at[0] - 1, z0: at[1] - 0.3, x1: at[0] + 0.1, z1: at[1] + 0.3 });
            return;
        }
        const tilt =
            state === 'open'
                ? random.range(1.0, 2.2)
                : state === 'ajar'
                  ? random.range(0.15, 0.45)
                  : random.range(0, 0.04);
        mesh.orientedBox(
            lidPaint,
            [0, 0.97 + Math.sin(tilt) * 0.28, -0.3 + Math.cos(tilt) * 0.3],
            [0.6, 0.04, 0.62],
            [-tilt, 0, 0],
            0.01,
        );
        draw();
        if (state === 'shut') context.addSurface({ x0: -0.24, z0: -0.2, x1: 0.24, z1: 0.24 }, 0.99, 'table');
        // Stuffed too full to shut: something sticks out under the lid.
        if (state === 'ajar' && random.chance(0.6))
            mesh.orientedBox(
                random.pick(['cardboard', 'plasticWhite', 'rubber'] as const),
                [0.05, 0.97, 0.22],
                [0.2, 0.05, 0.16],
                [0.2, 0.4, 0.1],
            );
        context.addBoxCollider({ x0: -0.34, z0: -0.34, x1: 0.34, z1: 0.34 });
    });

/** One crate or box of a stack: slatted wood, plastic, a tin or cardboard, with its marks. */
const drawCrate = (
    mesh: ChunkContext['mesh'],
    random: ChunkContext['random'],
    kind: 'boxes' | 'wood' | 'plastic' | 'tins',
    crate: MaterialKey,
    [w, d, h]: Vec3,
    bottom: readonly 'bottom'[],
): void => {
    if (kind === 'wood') {
        mesh.box('teak', [-w / 2, 0, -d / 2], [w / 2, h, d / 2], [...bottom]);
        for (const y of [h * 0.33, h * 0.66])
            mesh.box(
                'darkPaint',
                [-w / 2 - 0.004, y - 0.008, -d / 2 - 0.004],
                [w / 2 + 0.004, y + 0.008, d / 2 + 0.004],
            );
        for (const sx of [-1, 1])
            mesh.box(
                'teak',
                [sx * (w / 2 - 0.03) - 0.025, 0, -d / 2 - 0.01],
                [sx * (w / 2 - 0.03) + 0.025, h + 0.012, d / 2 + 0.01],
            );
    } else if (kind === 'plastic') {
        mesh.box(crate, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], [...bottom]);
        for (const sz of [-1, 1])
            mesh.box(
                'darkPaint',
                [-w * 0.2, h * 0.55, sz * (d / 2 + 0.002) - 0.003],
                [w * 0.2, h * 0.8, sz * (d / 2 + 0.002) + 0.003],
            );
        for (const sz of [-1, 1])
            for (const sx of [-1, 1])
                mesh.box(
                    'darkPaint',
                    [sx * (w / 2 - 0.05) - 0.02, 0.01, sz * (d / 2 + 0.002) - 0.003],
                    [sx * (w / 2 - 0.05) + 0.02, h - 0.01, sz * (d / 2 + 0.002) + 0.003],
                );
    } else if (kind === 'tins') {
        mesh.box('metalPaint', [-w / 2, 0, -d / 2], [w / 2, h, d / 2], [...bottom]);
        mesh.box('metalDark', [-w / 2 - 0.004, h - 0.04, -d / 2 - 0.004], [w / 2 + 0.004, h - 0.006, d / 2 + 0.004]);
        mesh.box('paintYellow', [-0.1, h * 0.4, d / 2], [0.1, h * 0.7, d / 2 + 0.004], ['n']);
        for (const sx of [-1, 1])
            mesh.tube('metalDark', [sx * (w / 2 - 0.1), h, -0.05], [sx * (w / 2 - 0.1), h + 0.025, 0.05], 0.012, 5);
    } else {
        mesh.box('cardboard', [-w / 2, 0, -d / 2], [w / 2, h, d / 2], [...bottom]);
        mesh.box('darkPaint', [-w / 2 - 0.005, h * 0.6, -0.04], [w / 2 + 0.005, h * 0.7, 0.04]);
        mesh.box('plasticWhite', [w * 0.1, h * 0.2, d / 2], [w * 0.4, h * 0.45, d / 2 + 0.003], ['n']);
        mesh.box('darkPaint', [w * 0.15, h * 0.3, d / 2 + 0.003], [w * 0.35, h * 0.33, d / 2 + 0.005]);
        if (random.chance(0.4)) mesh.box('plasticWhite', [-0.04, h - 0.002, -d / 2], [0.04, h + 0.002, d / 2]);
    }
};

/**
 * A stack of crates heaped unevenly, each layer a little turned and off-centre from the one under it:
 * cardboard boxes, slatted wooden crates, plastic milk crates or tins, now and then all of them at once. The
 * top of the stack is somewhere to leave things.
 */
export const addCrateStack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const layers = random.integer(1, 4);
        const make = random.weighted({ boxes: 3, wood: 2, plastic: 2, tins: 1, mixed: 1.5 });
        const crate = random.pick(['plasticRed', 'plasticYellow', 'plasticWhite', 'paintGreen'] as const);
        let [x, z, yaw, top] = [0, 0, 0, 0];
        for (let layer = 0; layer < layers; layer++) {
            const [w, d, h] = [random.range(0.45, 0.8), random.range(0.45, 0.7), random.range(0.22, 0.42)];
            const kind = make === 'mixed' ? random.pick(['boxes', 'wood', 'plastic', 'tins'] as const) : make;
            x += random.range(-0.06, 0.06);
            z += random.range(-0.06, 0.06);
            yaw += random.range(-0.18, 0.18);
            const last = layer === layers - 1;
            mesh.withFrame(
                { position: [x, z], turns: 0, pose: { yaw } },
                () => {
                    const bottom = layer ? [] : (['bottom'] as const);
                    drawCrate(mesh, random, kind, crate, [w, d, h], bottom);
                    // The lid of a crate left off, a flap of a box folded back: only the top layer shows it.
                    if (last)
                        context.addSurface(
                            { x0: -w / 2 + 0.06, z0: -d / 2 + 0.06, x1: w / 2 - 0.06, z1: d / 2 - 0.06 },
                            h,
                            'table',
                        );
                },
                top,
            );
            top += h;
        }
        context.addCircleCollider([0, 0], 0.5);
    });

/**
 * Traffic cones left about, tall or stubby, standing, now and then one knocked over; or a trestle barrier
 * with a striped board, or a folding wet-floor sign, where the road works were meant to be.
 */
export const addTrafficCones = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const kind = random.weighted({ cones: 6, trestle: 1.5, sign: 1.2 });
        if (kind === 'trestle') {
            const length = random.range(1.0, 1.6);
            const stripe = random.pick(['signOrange', 'plasticRed', 'paintYellow'] as const);
            mesh.orientedBox('plasticWhite', [0, 0.92, 0], [length, 0.2, 0.03], [0, 0, 0.0], 0.005);
            for (let band = 0; band < Math.floor(length / 0.2); band++)
                mesh.box(
                    stripe,
                    [-length / 2 + 0.05 + band * 0.2, 0.83, -0.017],
                    [-length / 2 + 0.14 + band * 0.2, 1.01, 0.017],
                    ['top', 'bottom'],
                );
            mesh.box('rubber', [-length / 2 + 0.2, 0.7, -0.017], [length / 2 - 0.2, 0.74, 0.017]);
            for (const sign of [-1, 1])
                mesh.box(
                    'plasticWhite',
                    [-length / 2 + 0.03, 0.84, sign * 0.017 - 0.003],
                    [-length / 2 + 0.05, 1.0, sign * 0.017 + 0.003],
                );
            for (const x of [-length / 2 + 0.12, length / 2 - 0.12]) {
                mesh.box('rubber', [x - 0.04, 0, 0.2], [x + 0.04, 0.03, 0.3]);
                mesh.box('rubber', [x - 0.04, 0, -0.3], [x + 0.04, 0.03, -0.2]);
                mesh.orientedBox('metalPaint', [x, 0.45, 0.14], [0.04, 0.95, 0.04], [-0.28, 0, 0]);
                mesh.orientedBox('metalPaint', [x, 0.45, -0.14], [0.04, 0.95, 0.04], [0.28, 0, 0]);
                mesh.box('metalPaint', [x - 0.02, 0.88, -0.04], [x + 0.02, 0.96, 0.04]);
            }
            context.addBoxCollider({ x0: -length / 2, z0: -0.3, x1: length / 2, z1: 0.3 });
            return;
        }
        if (kind === 'sign') {
            mesh.orientedBox('plasticYellow', [0, 0.3, 0.12], [0.3, 0.6, 0.01], [-0.3, 0, 0]);
            mesh.orientedBox('plasticYellow', [0, 0.3, -0.12], [0.3, 0.6, 0.01], [0.3, 0, 0]);
            mesh.box('plasticWhite', [-0.08, 0.34, 0.16], [0.08, 0.5, 0.165], ['n']);
            mesh.box('plasticRed', [-0.012, 0.4, 0.165], [0.012, 0.48, 0.168]);
            mesh.box('plasticRed', [-0.012, 0.35, 0.165], [0.012, 0.37, 0.168]);
            mesh.box('rubber', [-0.3, 0, 0.1], [0.3, 0.012, 0.16]);
            mesh.box('rubber', [-0.3, 0, -0.16], [0.3, 0.012, -0.1]);
            mesh.tube('plasticYellow', [0, 0.6, 0], [0, 0.62, 0], 0.03, 6);
            mesh.box('plasticYellow', [-0.15, 0.58, -0.02], [0.15, 0.62, 0.02]);
            context.addCircleCollider([0, 0], 0.25);
            return;
        }
        const count = random.integer(1, 5);
        const profile: Vec2[] = [
            [0, 0],
            [0.2, 0],
            [0.2, 0.03],
            [0.1, 0.05],
            [0.03, 0.62],
            [0, 0.63],
        ];
        const paint = random.pick(['signOrange', 'signOrange', 'signOrange', 'plasticYellow', 'plasticRed'] as const);
        for (let cone = 0; cone < count; cone++) {
            const at: Vec2 = [random.range(-0.85, 0.85), random.range(-0.85, 0.85)];
            const down = cone === 0 && random.chance(0.4);
            const pose = down
                ? { roll: random.pick([-1, 1]) * 1.45, yaw: random.range(-3, 3) }
                : { pitch: random.range(-0.03, 0.03) };
            const tall = random.chance(0.25) ? random.range(1.3, 1.6) : random.range(0.7, 1);
            mesh.withFrame(
                { position: at, turns: 0, pose },
                () => {
                    const shaped = profile.map(
                        ([radius, height]): Vec2 => [radius * (0.8 + tall * 0.2), height * tall],
                    );
                    mesh.lathe(paint, [0, 0, 0], shaped, 8);
                    const base = 0.19 * (0.8 + tall * 0.2);
                    mesh.box('rubber', [-base, 0, -base], [base, 0.028, base]);
                    mesh.box('metalDark', [-0.012, 0.62 * tall, -0.012], [0.012, 0.64 * tall, 0.012]);
                    mesh.cylinder('plasticWhite', [0, 0], 0.062 * (0.8 + tall * 0.2), [0.35 * tall, 0.37 * tall], {
                        segments: 8,
                        capped: false,
                    });
                    mesh.cylinder('plasticWhite', [0, 0], 0.075 * (0.8 + tall * 0.2), [0.25 * tall, 0.32 * tall], {
                        segments: 8,
                        capped: false,
                    });
                    if (tall > 1.2)
                        mesh.cylinder('plasticWhite', [0, 0], 0.052, [0.4 * tall, 0.46 * tall], {
                            segments: 8,
                            capped: false,
                        });
                },
                down ? 0.2 : 0,
            );
        }
        context.addCircleCollider([0, 0], 0.4);
    });

/**
 * A public bench facing +z, `length` along x: slats on iron ends with a slatted back, a concrete slab, wire
 * mesh on a tubular frame, or painted steel planks between armrests. Slats go missing; the seat is
 * somewhere to leave things.
 */
export const addStreetBench = (
    context: ChunkContext,
    placement: PropPlacement,
    length = context.random.range(1.4, 2.2),
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const style = random.weighted({ slats: 3, slab: 1.5, mesh: 1.5, steel: 2 });
        const plank = random.pick(['teak', 'teak', 'paintGreen', 'darkPaint', 'plasticRed'] as const);
        let seat = 0.43;
        let backed = false;
        if (style === 'slats') {
            for (const x of [-half + 0.15, half - 0.15]) {
                mesh.box('metalDark', [x - 0.03, 0, -0.2], [x + 0.03, 0.4, -0.16]);
                mesh.box('metalDark', [x - 0.03, 0, 0.16], [x + 0.03, 0.4, 0.2]);
                mesh.box('metalDark', [x - 0.04, 0.4, -0.24], [x + 0.04, 0.415, 0.22]);
                mesh.orientedBox('metalDark', [x, 0.66, -0.25], [0.06, 0.5, 0.03], [-0.15, 0, 0]);
                mesh.box('metalDark', [x - 0.025, 0.415, -0.2], [x + 0.025, 0.55, -0.18]);
                mesh.tube('metalDark', [x, 0.43, 0.18], [x, 0.62, 0.16], 0.014, 5);
                mesh.box('metalDark', [x - 0.04, 0, -0.26], [x + 0.04, 0.012, 0.26]);
                context.withDetail(
                    `benchBolts${x}`,
                    () => {
                        for (const z of [-0.18, 0.18])
                            mesh.cylinder('chrome', [x, z], 0.01, [0.415, 0.425], { segments: 5 });
                    },
                    true,
                );
            }
            const missing = random.chance(0.15) ? random.integer(0, 3) : -1;
            for (let slat = 0; slat < 4; slat++) {
                if (slat === missing) continue;
                const z = -0.21 + slat * 0.1;
                mesh.roundedBox(plank, [-half, 0.415, z], [half, 0.43, z + 0.09], 0.005, 1);
            }
            for (const y of [0.55, 0.72])
                if (random.chance(0.9))
                    mesh.orientedBox(
                        plank,
                        [0, y, -0.26 - (y - 0.5) * 0.15],
                        [length, 0.12, 0.02],
                        [-0.15, 0, 0],
                        0.005,
                    );
            backed = true;
        } else if (style === 'slab') {
            seat = random.range(0.4, 0.46);
            for (const x of [-half + 0.25, half - 0.25])
                mesh.box('concrete', [x - 0.2, 0, -0.2], [x + 0.2, seat - 0.1, 0.2]);
            mesh.roundedBox('concrete', [-half, seat - 0.1, -0.22], [half, seat, 0.22], 0.02, 1);
            mesh.box('grimeConcrete', [-half + 0.1, 0, -0.24], [-half + 0.4, 0.04, 0.24]);
            mesh.box('grimeConcrete', [half - 0.4, 0, -0.24], [half - 0.1, 0.04, 0.24]);
            if (random.chance(0.3))
                mesh.box('grimeConcrete', [-half + 0.2, seat, -0.22], [-half + 0.4, seat + 0.002, 0.22]);
        } else if (style === 'mesh') {
            for (const x of [-half + 0.12, half - 0.12]) {
                mesh.tube('metalDark', [x, 0, -0.18], [x, 0.4, -0.18], 0.015, 6);
                mesh.tube('metalDark', [x, 0, 0.18], [x, 0.4, 0.18], 0.015, 6);
                mesh.tube('metalDark', [x, 0.4, -0.2], [x, 0.4, 0.2], 0.015, 6);
                mesh.tube('metalDark', [x, 0.4, -0.2], [x, 0.78, -0.26], 0.015, 6);
            }
            seat = 0.42;
            mesh.box('grating', [-half + 0.05, 0.4, -0.2], [half - 0.05, 0.42, 0.2]);
            for (const z of [-0.2, 0.2])
                mesh.tube('metalDark', [-half + 0.05, 0.41, z], [half - 0.05, 0.41, z], 0.01, 4);
            for (const x of [-half + 0.12, half - 0.12])
                mesh.box('rubber', [x - 0.03, 0, -0.2], [x + 0.03, 0.012, 0.2]);
            mesh.orientedBox('grating', [0, 0.62, -0.23], [length - 0.1, 0.34, 0.02], [-0.14, 0, 0]);
            backed = true;
        } else {
            seat = 0.44;
            mesh.box('metalPaint', [-half, seat - 0.06, -0.19], [half, seat - 0.03, -0.15]);
            mesh.box('metalPaint', [-half, seat - 0.06, 0.13], [half, seat - 0.03, 0.17]);
            const posts = length > 1.9 ? [-half + 0.1, 0, half - 0.1] : [-half + 0.1, half - 0.1];
            for (const x of posts) {
                mesh.box('metalPaint', [x - 0.03, 0, -0.18], [x + 0.03, seat - 0.03, -0.12]);
                mesh.box('metalPaint', [x - 0.03, 0, 0.12], [x + 0.03, seat - 0.03, 0.18]);
                if (x !== 0) mesh.box('metalPaint', [x - 0.025, seat, -0.18], [x + 0.025, seat + 0.2, 0.18]);
            }
            for (let board = 0; board < 3; board++) {
                const z = -0.2 + board * 0.14;
                mesh.box(plank, [-half, seat - 0.03, z], [half, seat, z + 0.12], ['bottom']);
            }
            for (const x of [-half + 0.1, half - 0.1]) {
                mesh.box('metalPaint', [x - 0.03, seat + 0.18, -0.2], [x + 0.03, seat + 0.2, 0.2]);
                mesh.box('metalPaint', [x - 0.03, 0, -0.2], [x + 0.03, 0.012, 0.2]);
            }
        }
        const reach = style === 'steel' ? half - 0.2 : half - 0.12;
        context.addSurface({ x0: -reach, z0: -0.14, x1: reach, z1: 0.18 }, seat, 'seat');
        context.addBoxCollider({ x0: -half, z0: -0.28, x1: half, z1: 0.24 });
        context.addSeat([0, seat, 0], { span: Math.max(0, half - 0.3), backless: !backed });
    });

/** A cafe chair facing +z, hips at 0.46: moulded plastic, a bistro chair of bent steel, a folding slat chair or a spindle-backed one. */
export const addCafeChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ plastic: 3, bistro: 2, folding: 1.5, spindle: 1.5 });
        const legs: Vec2[] = [
            [-0.2, -0.19],
            [0.2, -0.19],
            [-0.2, 0.2],
            [0.2, 0.2],
        ];
        if (style === 'plastic') {
            const plastic = random.pick([
                'plasticWhite',
                'plasticWhite',
                'plasticRed',
                'plasticYellow',
                'plasticBeige',
            ] as const);
            mesh.roundedBox(plastic, [-0.23, 0.42, -0.22], [0.23, 0.46, 0.23], 0.02);
            mesh.orientedBox(plastic, [0, 0.68, -0.25], [0.44, 0.4, 0.03], [-0.14, 0, 0], 0.012);
            for (const x of [-0.18, -0.06, 0.06, 0.18])
                mesh.box('rubber', [x - 0.02, 0.58, -0.262], [x + 0.02, 0.8, -0.258]);
            for (const [lx, lz] of legs) mesh.tube(plastic, [lx * 1.15, 0, lz * 1.15], [lx, 0.43, lz], 0.018, 6);
        } else if (style === 'bistro') {
            const steel = random.pick(['metalDark', 'metalPaint', 'chrome'] as const);
            mesh.cylinder(steel, [0, 0.01], 0.22, [0.44, 0.46], { segments: 10 });
            mesh.box(steel, [-0.2, 0.74, -0.225], [0.2, 0.77, -0.215]);
            for (const [lx, lz] of legs)
                mesh.tube(steel, [lx * 1.1, 0, lz * 1.1], [lx * 0.8, 0.44, lz * 0.8], 0.012, 5);
            mesh.tube(steel, [-0.2, 0.44, -0.2], [-0.2, 0.82, -0.22], 0.012, 5);
            mesh.tube(steel, [0.2, 0.44, -0.2], [0.2, 0.82, -0.22], 0.012, 5);
        } else if (style === 'folding') {
            const wood = random.pick(['teak', 'teak', 'paintGreen'] as const);
            for (let slat = 0; slat < 4; slat++)
                mesh.box(wood, [-0.21, 0.435, -0.2 + slat * 0.11], [0.21, 0.46, -0.12 + slat * 0.11]);
            for (const slat of [0, 1])
                mesh.orientedBox(wood, [0, 0.62 + slat * 0.14, -0.22], [0.42, 0.09, 0.015], [-0.1, 0, 0]);
            for (const x of [-0.2, 0.2]) {
                mesh.tube('metalDark', [x, 0, -0.22], [x, 0.8, -0.24], 0.012, 5);
                mesh.tube('metalDark', [x, 0, 0.22], [x, 0.43, -0.18], 0.012, 5);
            }
        } else {
            const wood = random.pick(['teak', 'darkPaint', 'woodPanel'] as const);
            mesh.roundedBox(wood, [-0.21, 0.42, -0.2], [0.21, 0.46, 0.21], 0.01, 1);
            for (const [lx, lz] of legs) mesh.tube(wood, [lx, 0, lz], [lx, 0.43, lz], 0.02, 6);
            for (const x of [-0.2, 0.2]) mesh.tube(wood, [x, 0.44, -0.19], [x, 0.9, -0.21], 0.02, 6);
            for (let spindle = 0; spindle < 5; spindle++)
                mesh.tube(wood, [-0.15 + spindle * 0.075, 0.46, -0.2], [-0.15 + spindle * 0.075, 0.82, -0.21], 0.01, 5);
            mesh.box(wood, [-0.22, 0.82, -0.225], [0.22, 0.9, -0.195]);
        }
        for (const [lx, lz] of legs) mesh.cylinder('rubber', [lx * 1.1, lz * 1.1], 0.02, [0, 0.015], { segments: 6 });
        if (style !== 'folding')
            for (const x of [-0.2, 0.2]) mesh.tube('metalDark', [x, 0.2, -0.19], [x, 0.2, 0.19], 0.008, 4);
        if (style === 'bistro') mesh.box('metalDark', [-0.2, 0.44, -0.2], [0.2, 0.455, 0.2], ['top']);
        context.addSeat([0, 0.46, 0.02]);
        context.addSurface({ x0: -0.17, z0: -0.14, x1: 0.17, z1: 0.18 }, 0.46, 'seat');
    });

/** A closed-down parasol standing in a cafe table: its pole, ribs and canvas. */
const drawParasol = (mesh: ChunkContext['mesh'], random: ChunkContext['random']): void => {
    mesh.cylinder('metalDark', [0, 0], 0.02, [0.74, 2.05], { segments: 6 });
    mesh.cylinder('metalDark', [0, 0], 0.035, [0.74, 0.78], { segments: 8 });
    mesh.cylinder('chrome', [0, 0], 0.028, [1.3, 1.34], { segments: 8 });
    mesh.sphere('chrome', [0, 2.32, 0], 0.02, 5);
    for (let rib = 0; rib < 8; rib++) {
        const angle = (rib / 8) * Math.PI * 2;
        mesh.tube('metalDark', [0, 2.3, 0], [Math.cos(angle) * 1.02, 1.97, Math.sin(angle) * 1.02], 0.006, 3);
    }
    const canvas = random.pick(['plasticRed', 'plasticYellow', 'fabric', 'plasticWhite'] as const);
    mesh.lathe(
        canvas,
        [0, 0, 0],
        [
            [0, 2.3],
            [0.7, 2.08],
            [1.05, 1.98],
            [1.05, 1.95],
            [0, 2.0],
        ],
        8,
    );
};

/**
 * A cafe table on the pavement: a round plastic top on a pedestal, a square steel one, or a long folding
 * trestle, its top empty or under a closed-down parasol pole. Its top is somewhere to leave things.
 */
export const addCafeTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ round: 3, square: 2, trestle: 1 });
        const parasol = style !== 'trestle' && random.chance(0.18);
        if (style === 'round') {
            mesh.lathe(
                random.pick(['plasticWhite', 'plasticWhite', 'plasticBeige', 'metalPaint'] as const),
                [0, 0, 0],
                [
                    [0, 0],
                    [0.26, 0],
                    [0.26, 0.02],
                    [0.06, 0.08],
                    [0.035, 0.15],
                    [0.03, 0.66],
                    [0.08, 0.7],
                    [0.4, 0.7],
                    [0.42, 0.715],
                    [0.41, 0.74],
                    [0, 0.74],
                ],
                20,
            );
            mesh.cylinder('metalDark', [0, 0], 0.4, [0.69, 0.7], { segments: 20 });
            mesh.cylinder('metalDark', [0, 0], 0.045, [0.64, 0.7], { segments: 8 });
            mesh.cylinder('rubber', [0, 0], 0.255, [0, 0.008], { segments: 12 });
            context.addCircleCollider([0, 0], 0.42);
            if (!parasol) context.addSurface({ x0: -0.3, z0: -0.3, x1: 0.3, z1: 0.3 }, 0.74, 'table');
        } else if (style === 'square') {
            const top = random.pick(['laminate', 'metalPaint', 'teak', 'plasticWhite'] as const);
            mesh.roundedBox(top, [-0.35, 0.7, -0.35], [0.35, 0.74, 0.35], 0.01, 1);
            for (const [lx, lz] of [
                [-0.3, -0.3],
                [0.3, -0.3],
                [-0.3, 0.3],
                [0.3, 0.3],
            ])
                mesh.tube('metalDark', [lx * 1.1, 0, lz * 1.1], [lx, 0.7, lz], 0.016, 6);
            mesh.box('metalDark', [-0.33, 0.66, -0.33], [0.33, 0.7, -0.3]);
            mesh.box('metalDark', [-0.33, 0.66, 0.3], [0.33, 0.7, 0.33]);
            mesh.box('metalDark', [-0.33, 0.66, -0.3], [-0.3, 0.7, 0.3]);
            mesh.box('metalDark', [0.3, 0.66, -0.3], [0.33, 0.7, 0.3]);
            for (const [lx, lz] of [
                [-0.33, -0.33],
                [0.33, -0.33],
                [-0.33, 0.33],
                [0.33, 0.33],
            ])
                mesh.cylinder('rubber', [lx, lz], 0.02, [0, 0.015], { segments: 6 });
            context.addBoxCollider({ x0: -0.37, z0: -0.37, x1: 0.37, z1: 0.37 });
            if (!parasol) context.addSurface({ x0: -0.3, z0: -0.3, x1: 0.3, z1: 0.3 }, 0.74, 'table');
        } else {
            const [long, wide] = [random.range(1.3, 1.7), 0.7];
            mesh.box('laminate', [-long / 2, 0.71, -wide / 2], [long / 2, 0.74, wide / 2]);
            for (const x of [-long / 2 + 0.2, long / 2 - 0.2]) {
                mesh.orientedBox('metalDark', [x, 0.36, -0.2], [0.04, 0.78, 0.04], [0.25, 0, 0]);
                mesh.orientedBox('metalDark', [x, 0.36, 0.2], [0.04, 0.78, 0.04], [-0.25, 0, 0]);
            }
            for (const z of [-wide / 2, wide / 2 - 0.03])
                mesh.box('metalDark', [-long / 2, 0.68, z], [long / 2, 0.71, z + 0.03]);
            mesh.tube('metalDark', [-long / 2 + 0.2, 0.2, 0], [long / 2 - 0.2, 0.2, 0], 0.01, 5);
            context.addBoxCollider({ x0: -long / 2, z0: -wide / 2, x1: long / 2, z1: wide / 2 });
            context.addSurface({ x0: -long / 2 + 0.1, z0: -0.28, x1: long / 2 - 0.1, z1: 0.28 }, 0.74, 'table');
        }
        if (parasol) {
            drawParasol(mesh, random);
        }
    });

/** A hydrant on its own little plinth: red, yellow or a flaking green, with two caps and a chain. */
export const addHydrant = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['plasticRed', 'plasticRed', 'paintYellow', 'metalRust', 'paintGreen'] as const);
        mesh.lathe(
            paint,
            [0, 0, 0],
            [
                [0, 0],
                [0.16, 0],
                [0.16, 0.05],
                [0.11, 0.08],
                [0.1, 0.55],
                [0.13, 0.58],
                [0.13, 0.64],
                [0.08, 0.68],
                [0.04, 0.72],
                [0, 0.74],
            ],
            10,
        );
        for (const side of [-1, 1]) {
            mesh.cylinder('metalDark', [side * 0.14, 0], 0.05, [0.4, 0.46], { segments: 6 });
            mesh.tube(paint, [side * 0.08, 0.43, 0], [side * 0.17, 0.43, 0], 0.045, 7, true);
        }
        mesh.cylinder('brass', [0, 0.11], 0.045, [0.4, 0.46], { segments: 6 });
        mesh.cylinder('metalDark', [0, 0], 0.115, [0.1, 0.13], { segments: 10 });
        mesh.cylinder('metalDark', [0, 0], 0.12, [0.52, 0.55], { segments: 10 });
        mesh.cylinder('brass', [0, 0], 0.03, [0.74, 0.78], { segments: 6 });
        mesh.cylinder('metalDark', [0, 0], 0.07, [0.7, 0.72], { segments: 8 });
        for (const side of [-1, 1]) {
            mesh.cylinder('metalDark', [side * 0.14, 0], 0.056, [0.46, 0.48], { segments: 6 });
            mesh.cylinder('chrome', [side * 0.14, 0], 0.012, [0.48, 0.5], { segments: 4 });
            mesh.tube('metalDark', [side * 0.19, 0.43, 0], [side * 0.2, 0.43, 0], 0.052, 7, true);
        }
        mesh.tube('metalDark', [0.04, 0.47, 0.06], [0.14, 0.46, 0.045], 0.005, 3);
        mesh.box('metalDark', [-0.2, 0, -0.2], [0.2, 0.025, 0.2]);
        if (random.chance(0.3)) mesh.tube('chrome', [0.1, 0.48, 0], [0.17, 0.4, 0.04], 0.006, 4);
        context.addCircleCollider([0, 0], 0.17);
    });

/** A newspaper box facing +z: a coloured bin with a window and a coin slot, its top flat and its papers long gone. */
export const addNewspaperBox = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['plasticRed', 'metalPaint', 'plasticYellow', 'paintGreen', 'darkPaint'] as const);
        mesh.box(paint, [-0.23, 0.42, -0.2], [0.23, 1.0, 0.2], ['bottom']);
        mesh.box('metalDark', [-0.2, 0, -0.17], [0.2, 0.42, 0.17], ['bottom']);
        for (const [x, z] of [
            [-0.18, -0.15],
            [0.18, -0.15],
            [-0.18, 0.15],
            [0.18, 0.15],
        ])
            mesh.cylinder('metalDark', [x, z], 0.015, [0.38, 0.43], { segments: 5 });
        mesh.box(random.chance(0.35) ? 'screen' : 'glass', [-0.17, 0.62, 0.2], [0.17, 0.92, 0.204]);
        mesh.box('chrome', [0.12, 0.5, 0.2], [0.18, 0.56, 0.206]);
        mesh.box('metalDark', [0.13, 0.52, 0.206], [0.17, 0.54, 0.209]);
        mesh.box('chrome', [-0.18, 0.45, 0.2], [0.04, 0.5, 0.21]);
        mesh.box('metalDark', [-0.2, 0.9, 0.2], [0.2, 0.96, 0.215]);
        mesh.box(paint, [-0.19, 0.58, 0.2], [-0.17, 0.96, 0.208]);
        mesh.box(paint, [0.17, 0.58, 0.2], [0.19, 0.96, 0.208]);
        mesh.box('metalDark', [-0.04, 0.4, 0.2], [0.04, 0.44, 0.208]);
        if (random.chance(0.4))
            mesh.orientedBox('cardboard', [0, 0.77, 0.206], [0.18, 0.22, 0.004], [0, 0, random.range(-0.1, 0.1)]);
        context.addSurface({ x0: -0.18, z0: -0.15, x1: 0.18, z1: 0.15 }, 1.0, 'table');
        context.addBoxCollider({ x0: -0.24, z0: -0.21, x1: 0.24, z1: 0.21 });
    });

/** A round street bin on a post or a concrete drum, a flap in its side and a flat lid. */
export const addStreetBin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const drum = random.chance(0.45);
        const paint = random.pick(['metalDark', 'metalPaint', 'paintGreen', 'metalRust'] as const);
        if (drum) {
            mesh.cylinder('concrete', [0, 0], 0.28, [0, 0.8], { segments: 12 });
            mesh.cylinder(paint, [0, 0], 0.27, [0.8, 0.84], { segments: 12 });
            mesh.box('metalDark', [-0.1, 0.55, 0.275], [0.1, 0.7, 0.285], ['n']);
            mesh.cylinder('metalDark', [0, 0], 0.285, [0.04, 0.08], { segments: 12 });
            mesh.cylinder('metalDark', [0, 0], 0.274, [0.76, 0.8], { segments: 12 });
            mesh.box('chrome', [-0.03, 0.66, 0.285], [0.03, 0.69, 0.292]);
            mesh.cylinder('metalDark', [0, 0], 0.08, [0.84, 0.86], { segments: 8 });
        } else {
            mesh.cylinder('metalDark', [0, 0], 0.03, [0, 0.55], { segments: 6 });
            mesh.cylinder(paint, [0, 0], 0.25, [0.55, 0.95], { segments: 10, topRadius: 0.27 });
            mesh.cylinder('metalDark', [0, 0], 0.275, [0.95, 0.98], { segments: 10 });
            mesh.box('rubber', [-0.1, 0.7, 0.255], [0.1, 0.82, 0.265], ['n']);
            mesh.cylinder('metalDark', [0, 0], 0.1, [0, 0.025], { segments: 8 });
            mesh.cylinder('metalDark', [0, 0], 0.255, [0.52, 0.56], { segments: 10 });
            mesh.cylinder('metalDark', [0, 0], 0.255, [0.93, 0.95], { segments: 10 });
            for (const slot of [0.45, 0.55, 0.65])
                mesh.box('metalDark', [-0.04, 0.58 + slot * 0.2 - 0.09, 0.253], [0.04, 0.6 + slot * 0.2 - 0.09, 0.257]);
            mesh.cylinder('chrome', [0, 0], 0.07, [0.98, 1.0], { segments: 8 });
            mesh.cylinder('metalDark', [0, 0], 0.12, [0.98, 0.985], { segments: 8 });
        }
        const top = drum ? 0.84 : 0.98;
        context.addSurface({ x0: -0.17, z0: -0.17, x1: 0.17, z1: 0.17 }, top, 'table');
        context.addCircleCollider([0, 0], 0.3);
    });

/**
 * A stool left at an arcade cabinet: a vinyl round on a stem, one with a low back, or a tall bar stool
 * with a footring. Its seat is somewhere to leave things.
 */
export const addArcadeStool = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ round: 3, backed: 1.5, bar: 1.5 });
        const vinyl = random.pick([
            'plasticRed',
            'plasticRed',
            'plasticYellow',
            'fabricDark',
            'velvet',
            'plasticWhite',
        ] as const);
        const seat = style === 'bar' ? 0.72 : 0.62;
        mesh.cylinder('metalDark', [0, 0], 0.025, [0, seat - 0.04], { segments: 5 });
        mesh.cylinder('metalDark', [0, 0], 0.15, [0, 0.015], { segments: 8 });
        if (style === 'bar') mesh.torus('chrome', [0, 0.25, 0], 0.15, 0.01, { axis: 'y' });
        mesh.cylinder(vinyl, [0, 0], 0.17, [seat - 0.06, seat], { segments: 8 });
        if (style === 'backed') {
            mesh.tube('metalDark', [0, seat - 0.04, -0.15], [0, seat + 0.22, -0.18], 0.012, 5);
            mesh.orientedBox(vinyl, [0, seat + 0.24, -0.19], [0.26, 0.1, 0.03], [-0.1, 0, 0], 0.01);
        }
        mesh.cylinder('chrome', [0, 0], 0.175, [seat - 0.07, seat - 0.055], { segments: 8 });
        context.addSurface({ x0: -0.1, z0: -0.1, x1: 0.1, z1: 0.1 }, seat, 'seat');
        context.addCircleCollider([0, 0], 0.2);
        context.withDetail('stool', () => {
            // A round cushion over the plain one's corners, piped and buttoned, on a flared foot.
            mesh.cylinder(vinyl, [0, 0], 0.178, [seat - 0.05, seat - 0.008], { segments: 18, capped: false });
            mesh.cylinder(vinyl, [0, 0], 0.178, [seat - 0.008, seat + 0.012], { segments: 18, topRadius: 0.14 });
            mesh.cylinder('chrome', [0, 0], 0.181, [seat - 0.07, seat - 0.045], { segments: 18, capped: false });
            stud(mesh, 'chrome', [0, seat + 0.012, 0], 0.018);
            mesh.cylinder('metalDark', [0, 0], 0.16, [0, 0.03], { segments: 16, topRadius: 0.04 });
            mesh.cylinder('metalDark', [0, 0], 0.036, [seat * 0.45, seat * 0.52], { segments: 8 });
        });
    });
