import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow, behaviorOf, type FixtureState } from '../elements/lighting';
import { addLightCone } from '../elements/lightVolumes';
import type { SlotInput } from '../MeshBatcher';

export type StreetLampOptions = { height?: number; state?: FixtureState; material?: MaterialKey };

/** A steel pole on a moulded base, its lamp head reaching out over +z, and a cone of light beneath unless dead. */
export const addStreetLamp = (context: ChunkContext, placement: PropPlacement, options: StreetLampOptions = {}): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const height = options.height ?? 5.6;
        const state = options.state ?? 'lit';
        const reach = 1.2;
        const bend = 0.45;
        mesh.lathe(
            'metalDark',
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
        mesh.cylinder('metalDark', [0, 0], 0.085, [0.7, height - bend], { topRadius: 0.06, segments: 12 });
        mesh.box('plasticWhite', [-0.05, 2.4, 0.062], [0.05, 2.6, 0.075], ['n']);
        mesh.torus('metalDark', [0, height - bend, bend], bend, 0.045, { axis: 'x', arc: Math.PI / 2 });
        mesh.tube('metalDark', [0, height, bend], [0, height + 0.03, reach - 0.25], 0.045, 10);
        mesh.roundedBox('metalDark', [-0.2, height - 0.02, reach - 0.35], [0.2, height + 0.16, reach + 0.32], 0.06);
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

/** A short yellow post with a domed head and a reflective band. */
export const addBollard = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.lathe(
            'paintYellow',
            [0, 0, 0],
            [
                [0, 0],
                [0.12, 0],
                [0.12, 0.04],
                [0.1, 0.06],
                [0.1, 0.8],
                [0.085, 0.87],
                [0.05, 0.9],
                [0, 0.91],
            ],
            14,
        );
        mesh.cylinder('plasticWhite', [0, 0], 0.102, [0.66, 0.72], { segments: 14, capped: false });
        mesh.cylinder('metalDark', [0, 0], 0.105, [0.62, 0.64], { segments: 14, capped: false });
        context.addCircleCollider([0, 0], 0.12);
    });

/** A rusty skip, long side along x: flared body, ribs, lifting pockets, casters and a lid propped open. */
export const addDumpster = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['metalRust', 'metalRust', 'metalPaint'] as const);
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
            mesh.orientedBox('metalDark', [x, 0.67, -0.585], [0.08, 1.04, 0.05], [0.1, 0, 0]);
            mesh.orientedBox('metalDark', [x, 0.67, 0.595], [0.08, 1.04, 0.05], [-0.11, 0, 0]);
        }
        for (const x of [-1.03, 1.03]) mesh.box('metalDark', [x - 0.04, 0.55, -0.35], [x + 0.04, 0.7, 0.35]);
        mesh.roundedBox('metalDark', [-1.03, 1.18, -0.64], [1.03, 1.24, 0.66], 0.02, 1);
        // The lid may be shut, propped a little or thrown right back, and the skip heaped over its rim.
        const lid = random.next();
        const lift = lid < 0.25 ? 0.02 : random.range(0.15, 0.55) + (lid > 0.85 ? 0.5 : 0);
        if (lid > 0.4 && random.chance(0.5)) {
            mesh.lathe(
                'rubber',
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
        if (random.chance(0.35)) {
            const [x, z] = [random.range(-0.6, 0.6), random.range(0.85, 1.05)];
            mesh.box('cardboard', [x - 0.3, 0, z - 0.2], [x + 0.3, 0.35, z + 0.2], ['bottom']);
        }
        for (const x of [-0.85, 0.85])
            for (const z of [-0.4, 0.4]) {
                mesh.box('metalDark', [x - 0.05, 0.1, z - 0.05], [x + 0.05, 0.14, z + 0.05]);
                mesh.tube('rubber', [x - 0.025, 0.055, z], [x + 0.025, 0.055, z], 0.055, 10, true);
            }
        context.addBoxCollider({ x0: -1.07, z0: -0.66, x1: 1.07, z1: 0.66 });
    });

/** A few black rubbish bags slumped together, each tied off at the neck. */
export const addTrashBags = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { random, mesh } = context;
        const count = random.integer(2, 4);
        for (let bag = 0; bag < count; bag++) {
            const size = random.range(0.75, 1.15);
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
            const at: Vec2 = [random.range(-0.3, 0.3), random.range(-0.3, 0.3)];
            // Now and then a bag has slumped onto its side, its litter spread on the ground.
            if (random.chance(0.25)) {
                mesh.withFrame(
                    { position: at, turns: 0, pose: { roll: random.range(0.3, 0.5), yaw: random.range(-3, 3) } },
                    () => mesh.lathe('rubber', [0, 0, 0], profile, 8),
                    0.1,
                );
                for (let scrap = 0; scrap < 3; scrap++)
                    mesh.orientedBox(
                        random.pick(['cardboard', 'plasticWhite', 'rubber'] as const),
                        // Each scrap lies a little above the last, so none shares a plane with another.
                        [at[0] + random.range(-0.7, 0.7), 0.01 + scrap * 0.003, at[1] + random.range(0.2, 0.7)],
                        [random.range(0.08, 0.2), 0.012, random.range(0.08, 0.2)],
                        [0, random.range(0, 3), 0],
                    );
            } else mesh.lathe('rubber', [at[0], 0, at[1]], profile, 12);
        }
        context.addCircleCollider([0, 0], 0.45);
    });

/** A drinks machine whose lit front faces +z: rows of cans behind glass, buttons, a coin slot and a flap. */
export const addVendingMachine = (
    context: ChunkContext,
    placement: PropPlacement,
    body: MaterialKey = 'plasticRed',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox(body, [-0.45, 0.04, -0.4], [0.45, 1.85, 0.3], 0.03);
        mesh.box('metalDark', [-0.42, 0, -0.37], [0.42, 0.04, 0.27], ['bottom']);
        if (random.chance(0.8)) {
            const behavior: LightBehavior = random.chance(0.2) ? { kind: 'flicker' } : { kind: 'buzz' };
            addGlow(context, 'neonWhite', { behavior, lightPosition: [0, 1.2, 0.8], candela: 3 }, (slot) =>
                mesh.box(slot, [-0.34, 0.75, 0.3], [0.2, 1.7, 0.305], ['n']),
            );
        } else mesh.box('screen', [-0.34, 0.75, 0.3], [0.2, 1.7, 0.305], ['n']);
        const cans = ['plasticRed', 'plasticYellow', 'plasticWhite', 'chrome', 'paintYellow'] as const;
        for (let row = 0; row < 4; row++) {
            const y = 0.8 + row * 0.23;
            mesh.box('metalDark', [-0.34, y - 0.012, 0.305], [0.2, y, 0.37]);
            const flavor = cans[random.integer(0, cans.length - 1)];
            const stocked = random.chance(0.2) ? random.integer(1, 5) : 6;
            for (let can = 0; can < stocked; can++)
                mesh.cylinder(flavor, [-0.3 + can * 0.085, 0.345], 0.03, [y, y + 0.12], { segments: 6 });
        }
        mesh.box('glass', [-0.34, 0.75, 0.38], [0.2, 1.7, 0.385]);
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
        mesh.extrudeSide('darkPaint', cabinetProfile, [-0.33, 0.33]);
        for (const x of [-0.36, 0.33]) mesh.extrudeSide('metalDark', cabinetProfile, [x, x + 0.03]);
        mesh.box('rubber', [-0.33, 0.1, 0.5], [0.33, 0.12, 0.51]);
        mesh.orientedBox('metalDark', [0, 1.29, 0.205], [0.62, 0.48, 0.02], [-0.13, 0, 0]);
        mesh.orientedBox(isOn ? 'screenGlow' : 'screen', [0, 1.29, 0.217], [0.52, 0.4, 0.015], [-0.13, 0, 0]);
        mesh.orientedBox('metalDark', [0, panelTop(0.4) - 0.006, 0.4], [0.65, 0.012, 0.33], [-0.155, 0, 0]);
        mesh.cylinder('metalDark', [-0.17, 0.4], 0.02, [panelTop(0.4), panelTop(0.4) + 0.02], { segments: 6 });
        mesh.cylinder('chrome', [-0.17, 0.4], 0.008, [panelTop(0.4), panelTop(0.4) + 0.08], {
            segments: 4,
            capped: false,
        });
        mesh.sphere('plasticRed', [-0.17, panelTop(0.4) + 0.09, 0.4], 0.022, 6);
        const buttons = ['plasticRed', 'plasticYellow', 'plasticWhite'] as const;
        for (let button = 0; button < 6; button++) {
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
    }
};

/** A traffic signal on its pole, heads facing ±z, blinking amber at nobody. */
export const addTrafficSignal = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.lathe(
            'metalDark',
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
        mesh.cylinder('metalDark', [0, 0], 0.065, [0.2, 3.6], { segments: 12 });
        mesh.sphere('metalDark', [0, 3.6, 0], 0.07, 10);
        mesh.roundedBox('plasticYellow', [-0.1, 1.0, 0.06], [0.1, 1.25, 0.12], 0.02, 1);
        mesh.sphere('metalDark', [0, 1.17, 0.125], 0.025, 8);
        mesh.roundedBox('metalDark', [-0.16, 2.5, -0.12], [0.16, 3.4, 0.12], 0.04);
        mesh.box('metalDark', [-0.25, 2.42, -0.01], [0.25, 3.48, 0.01]);
        const blink: LightBehavior = { kind: 'blink', periodSeconds: 1.4, duty: 0.5 };
        for (const facing of [-1, 1]) addSignalLamps(context, facing, blink);
        context.addCircleCollider([0, 0], 0.15);
    });

/**
 * A wheelie bin on two wheels, facing +z: lid shut or flung open, or lying on its side with its litter
 * about it.
 */
export const addWheelieBin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = random.pick(['plasticRed', 'darkPaint', 'metalPaint', 'plasticYellow'] as const);
        const state = random.weighted({ shut: 3, open: 2, fallen: 1 });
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
            for (const x of [-0.29, 0.29])
                mesh.tube('rubber', [x - 0.02, 0.1, -0.28], [x + 0.02, 0.1, -0.28], 0.1, 8, true);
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
        const tilt = state === 'open' ? random.range(1.0, 2.2) : random.range(0, 0.04);
        mesh.orientedBox(
            body,
            [0, 0.97 + Math.sin(tilt) * 0.28, -0.3 + Math.cos(tilt) * 0.3],
            [0.6, 0.04, 0.62],
            [-tilt, 0, 0],
            0.01,
        );
        draw();
        context.addBoxCollider({ x0: -0.34, z0: -0.34, x1: 0.34, z1: 0.34 });
    });

/** A stack of crates heaped unevenly: each layer a little turned and off-centre from the one under it. */
export const addCrateStack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const layers = random.integer(1, 4);
        let [x, z, yaw, top] = [0, 0, 0, 0];
        for (let layer = 0; layer < layers; layer++) {
            const [w, d, h] = [random.range(0.5, 0.75), random.range(0.5, 0.7), random.range(0.25, 0.4)];
            const material = random.pick(['cardboard', 'cardboard', 'teak', 'metalPaint'] as const);
            x += random.range(-0.06, 0.06);
            z += random.range(-0.06, 0.06);
            yaw += random.range(-0.18, 0.18);
            mesh.withFrame(
                { position: [x, z], turns: 0, pose: { yaw } },
                () => {
                    mesh.box(material, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], layer ? [] : ['bottom']);
                    mesh.box('darkPaint', [-w / 2 - 0.005, h * 0.6, -0.04], [w / 2 + 0.005, h * 0.7, 0.04]);
                },
                top,
            );
            top += h;
        }
        context.addCircleCollider([0, 0], 0.5);
    });

/** Traffic cones left about: standing, and now and then one knocked over onto its side. */
export const addTrafficCones = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const count = random.integer(1, 4);
        const profile: Vec2[] = [
            [0, 0],
            [0.2, 0],
            [0.2, 0.03],
            [0.1, 0.05],
            [0.03, 0.62],
            [0, 0.63],
        ];
        for (let cone = 0; cone < count; cone++) {
            const at: Vec2 = [random.range(-0.8, 0.8), random.range(-0.8, 0.8)];
            const down = cone === 0 && random.chance(0.4);
            const pose = down
                ? { roll: random.pick([-1, 1]) * 1.45, yaw: random.range(-3, 3) }
                : { pitch: random.range(-0.03, 0.03) };
            mesh.withFrame(
                { position: at, turns: 0, pose },
                () => {
                    mesh.lathe('signOrange', [0, 0, 0], profile, 8);
                    mesh.cylinder('plasticWhite', [0, 0], 0.075, [0.25, 0.32], { segments: 8, capped: false });
                },
                down ? 0.2 : 0,
            );
        }
        context.addCircleCollider([0, 0], 0.4);
    });
