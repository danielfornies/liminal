import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { band, rivet } from '../elements/fixings';
import { addGlow } from '../elements/lighting';

/** A ring of steel bars around the stove top, heaped with three layers of stones. */
const addStoneBasket = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const bars = random.pick([8, 12, 16, 20]);
    const stone = random.pick(['stoveStone', 'stoveStone', 'stoveStone', 'metalRust', 'concrete'] as const);
    const heaped = random.range(0.6, 1);
    for (let bar = 0; bar < bars; bar++) {
        const angle = (bar / bars) * Math.PI * 2;
        const [x, z] = [Math.cos(angle) * 0.34, Math.sin(angle) * 0.34];
        mesh.box('metalDark', [x - 0.008, 0.68, z - 0.008], [x + 0.008, 0.95, z + 0.008]);
    }
    mesh.torus('metalDark', [0, 0.95, 0], 0.34, 0.01, { axis: 'y' });
    context.withDetail('stoneBasket', () => {
        band(mesh, 'metalDark', [0, 0.69, 0], 0.34, 0.008 * 2);
        band(mesh, 'metalDark', [0, 0.82, 0], 0.34, 0.006 * 2);
        mesh.disc('metalDark', [0, 0], [0.1, 0.34], 0.68);
    });
    for (let layer = 0; layer < (heaped > 0.8 ? 3 : 2); layer++) {
        const ringRadius = 0.26 - layer * 0.08;
        const count = Math.max(1, Math.round(ringRadius * 30)) + 1;
        for (let pebble = 0; pebble < count; pebble++) {
            const angle = (pebble / count) * Math.PI * 2 + random.range(-0.2, 0.2);
            const r = ringRadius * random.range(0.6, 1);
            const center: Vec3 = [
                Math.cos(angle) * r,
                0.75 + layer * 0.08 + random.range(0, 0.04),
                Math.sin(angle) * r,
            ];
            mesh.sphere(stone, center, random.range(0.065, 0.1), 5);
        }
    }
};

/** A wooden guard around the stove: corner posts and two rails a side, `guard` from its middle. */
const addStoveGuard = (context: ChunkContext, guard: number): void => {
    const { mesh, random } = context;
    const wood = random.pick(['saunaWood', 'saunaWood', 'saunaBench', 'teak'] as const);
    const rails = random.pick([[0.3, 0.58], [0.3, 0.58], [0.2, 0.4, 0.6], [0.45]]);
    const missing = random.chance(0.15) ? random.integer(0, 3) : -1;
    for (const height of rails) {
        for (const z of [-guard, guard])
            mesh.box(wood, [-guard - 0.025, height, z - 0.025], [guard + 0.025, height + 0.07, z + 0.025]);
        for (const x of [-guard, guard]) {
            if (missing >= 0 && height === rails[0] && (x < 0 ? 0 : 1) === missing) continue;
            mesh.box(wood, [x - 0.025, height, -guard - 0.025], [x + 0.025, height + 0.07, guard + 0.025]);
        }
    }
    for (const x of [-guard, guard])
        for (const z of [-guard, guard])
            mesh.box(wood, [x - 0.035, 0, z - 0.035], [x + 0.035, 0.68, z + 0.035], ['bottom']);
};

/**
 * A steel stove with a stone basket heaped with stones, embers glowing through its window at +z, a flue up
 * the wall at -z and a wooden guard around it.
 */
export const addSaunaStove = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('stove', [0, 0.6, 0]);
        const body = random.pick(['metalDark', 'metalDark', 'metalRust', 'metalPaint'] as const);
        mesh.roundedBox(body, [-0.36, 0.08, -0.36], [0.36, 0.68, 0.36], 0.04);
        for (const x of [-0.3, 0.3])
            for (const z of [-0.3, 0.3]) mesh.cylinder('metalDark', [x, z], 0.025, [0, 0.08], { segments: 6 });
        mesh.roundedBox('metalRust', [-0.25, 0.12, 0.355], [0.25, 0.42, 0.38], 0.015, 1);
        addGlow(context, 'ember', { behavior: { kind: 'fire' }, lightPosition: [0, 0.45, 0.75], candela: 7 }, (slot) =>
            mesh.box(slot, [-0.19, 0.16, 0.38], [0.19, 0.38, 0.385], ['n']),
        );
        for (let bar = 0; bar < 5; bar++) {
            const x = -0.16 + bar * 0.08;
            mesh.box('metalDark', [x - 0.006, 0.16, 0.385], [x + 0.006, 0.38, 0.392]);
        }
        mesh.cylinder('metalDark', [0.27, 0.39], 0.012, [0.25, 0.3], { segments: 6 });
        mesh.tube('rubber', [0.27, 0.32, 0.39], [0.27, 0.32, 0.45], 0.015, 6, true);
        addStoneBasket(context);
        const flue = random.range(0.055, 0.09);
        mesh.cylinder(body, [0, -0.3], flue, [0.68, context.ceilingHeight], { segments: 12 });
        mesh.cylinder(body, [0, -0.3], flue + 0.015, [1.6, 1.66], { segments: 12 });
        if (random.chance(0.35)) mesh.cylinder('metalDark', [0, -0.3], flue + 0.015, [2.3, 2.36], { segments: 12 });
        addStoveGuard(context, 0.6);
        context.withDetail('stoveFittings', () => {
            // The door's hinges, handle and latch, an ash drawer under it, vents, a flue damper and bolted plates.
            for (const y of [0.17, 0.37])
                mesh.cylinder('metalDark', [-0.26, 0.39], 0.011, [y - 0.025, y + 0.025], { segments: 6 });
            mesh.box('metalDark', [-0.28, 0.12, 0.35], [-0.24, 0.42, 0.36]);
            mesh.tube('metalDark', [0.2, 0.22, 0.4], [0.2, 0.34, 0.4], 0.01, 6, true);
            for (const y of [0.22, 0.34]) rivet(mesh, 'metalDark', [0.2, y, 0.4], 0.014);
            mesh.box('metalDark', [-0.2, 0.085, 0.355], [0.2, 0.115, 0.375]);
            mesh.box('metalDark', [-0.14, 0.095, 0.375], [0.14, 0.1, 0.378]);
            for (let slot = 0; slot < 5; slot++)
                mesh.box('metalDark', [-0.3, 0.5 + slot * 0.025, 0.361], [0.3, 0.512 + slot * 0.025, 0.364]);
            mesh.box('metalDark', [-0.38, 0.66, -0.38], [0.38, 0.7, 0.38]);
            mesh.cylinder('metalDark', [0, -0.3], 0.1, [0.7, 0.74], { segments: 12, topRadius: 0.075 });
            mesh.tube('metalDark', [-0.14, 1.1, -0.3], [-0.2, 1.1, -0.3], 0.007, 5);
            rivet(mesh, 'metalDark', [-0.21, 1.1, -0.3], 0.016);
            for (const x of [-0.34, 0.34]) for (const y of [0.14, 0.62]) rivet(mesh, 'metalDark', [x, y, 0.372], 0.01);
            for (const x of [-0.6, 0.6])
                for (const z of [-0.6, 0.6])
                    mesh.box('saunaWood', [x - 0.04, 0.68, z - 0.04], [x + 0.04, 0.72, z + 0.04]);
            mesh.box('metalDark', [-0.2, 1.0, -0.4], [0.2, 1.4, -0.39]);
        });
        // A tin ladle hung off the guard's front rail, or a bucket stood by.
        if (random.chance(0.3)) mesh.tube('metalDark', [0.3, 0.62, 0.62], [0.3, 0.5, 0.66], 0.008, 4);
        context.addBoxCollider({ x0: -0.64, z0: -0.64, x1: 0.64, z1: 0.64 });
    });

/** The woods a sauna bench's boards are cut from. */
type BenchWood = 'saunaBench' | 'saunaWood' | 'teak';

/** Slats `length` long along x between `z0` and `z1` at `top`, as on a sauna bench. */
const addSlats = (
    context: ChunkContext,
    half: number,
    [z0, z1]: Vec2,
    top: number,
    wood: BenchWood,
    gap: number,
): void => {
    const count = Math.max(2, Math.round((z1 - z0) / gap));
    const pitch = (z1 - z0) / count;
    for (let slat = 0; slat < count; slat++) {
        if (context.random.chance(0.03)) continue;
        const z = z0 + slat * pitch;
        context.mesh.box(wood, [-half, top - 0.045, z + 0.01], [half, top, z + pitch - 0.01]);
    }
};

/** Hooks on a bench's back wall, a towel or a bath hat on one, and sometimes a thermometer nearby. */
const hangBenchHooks = (context: ChunkContext, half: number): void => {
    const { mesh, random } = context;
    const hooks = random.integer(0, 3);
    for (let hook = 0; hook < hooks; hook++) {
        const x = random.range(-half + 0.3, half - 0.3);
        mesh.cylinder('brass', [x, -0.58], 0.012, [1.55, 1.58], { segments: 6 });
        if (random.chance(0.5))
            mesh.orientedBox(
                random.pick(['linen', 'fabric', 'plasticBeige'] as const),
                [x, 1.3, -0.54],
                [0.3, 0.55, 0.03],
                [0, 0, 0.03],
            );
    }
    if (random.chance(0.4)) {
        const x = random.range(-half + 0.3, half - 0.3);
        mesh.box('saunaWood', [x - 0.05, 1.6, -0.58], [x + 0.05, 1.82, -0.56], ['n']);
        mesh.box('glass', [x - 0.012, 1.65, -0.56], [x + 0.012, 1.78, -0.558], ['n']);
    }
};

/** Two tiers of slatted benches `length` long along x, the high one against the wall at -z, with a backrest. */
export const addTieredBenches = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const wood = random.pick(['saunaBench', 'saunaBench', 'saunaWood', 'teak'] as const);
        const gap = random.pick([0.1, 0.12, 0.15]);
        const supports = Math.max(2, Math.round(length / 0.9) + 1);
        for (let support = 0; support < supports; support++) {
            const x = -half + 0.05 + support * ((length - 0.1) / (supports - 1));
            mesh.box('saunaWood', [x - 0.025, 0, -0.58], [x + 0.025, 0.86, -0.02], ['bottom']);
            mesh.box('saunaWood', [x - 0.025, 0, 0.02], [x + 0.025, 0.4, 0.58], ['bottom']);
        }
        for (const z of [-0.56, 0.56])
            mesh.box('saunaWood', [-half, 0.38, z - 0.02], [half, 0.4, z + 0.02], ['bottom']);
        mesh.box('saunaWood', [-half, 0.82, -0.6], [half, 0.86, -0.56], ['bottom']);
        addSlats(context, half, [-0.6, 0], 0.92, wood, gap);
        addSlats(context, half, [0, 0.62], 0.46, wood, gap);
        const boards = Math.round(length / 0.1);
        for (let board = 0; board < boards; board++) {
            const x = -half + board * (length / boards);
            mesh.box('saunaWood', [x + 0.004, 0.46, -0.02], [x + length / boards - 0.004, 0.87, 0], ['bottom', 'top']);
            mesh.box('saunaWood', [x + 0.004, 0.02, 0.58], [x + length / boards - 0.004, 0.41, 0.6], ['bottom', 'top']);
        }
        const rests = random.pick([0, 2, 3, 3, 4]);
        for (let rest = 0; rest < rests; rest++) {
            const y = 1.15 + rest * 0.14;
            mesh.box(wood, [-half, y, -0.62], [half, y + 0.09, -0.58], ['n']);
        }
        hangBenchHooks(context, half);
        context.withDetail('benchJoinery', () => {
            // Pegs along each board, a bevelled nosing on the front of each tier, a head block and a cross brace.
            mesh.box(wood, [-half, 0.89, -0.012], [half, 0.935, 0.016]);
            mesh.box(wood, [-half, 0.43, 0.61], [half, 0.475, 0.64]);
            mesh.box(wood, [-0.28, 0.93, -0.5], [0.28, 1.0, -0.3]);
            for (const x of [-half + 0.05, half - 0.05]) {
                mesh.tube('saunaWood', [x, 0.4, -0.3], [x, 0.86, -0.3], 0.012, 5);
                mesh.tube('saunaWood', [x, 0.02, 0.3], [x, 0.4, 0.3], 0.012, 5);
            }
            mesh.box('saunaWood', [-half, 0.05, -0.04], [half, 0.08, 0.0], ['bottom']);
        });
        context.addBoxCollider({ x0: -half, z0: -0.6, x1: half, z1: 0.62 });
        const span = Math.max(0, half - 0.3);
        context.addSeat([0, 0.46, 0.3], { span });
        context.addSeat([0, 0.92, -0.32], { span });
        context.addSurface({ x0: -half + 0.1, z0: 0.05, x1: half - 0.1, z1: 0.58 }, 0.46, 'seat');
        context.addSurface({ x0: -half + 0.1, z0: -0.56, x1: half - 0.1, z1: -0.04 }, 0.92, 'seat');
    });

/**
 * A staved wooden bucket bound with brass hoops: full or dry, with a ladle in it, across its rim or none at all,
 * and now and then a stave gone grey.
 */
export const addBucket = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const make = random.pick(['wood', 'wood', 'wood', 'tin', 'plastic'] as const);
        const body =
            make === 'wood'
                ? 'saunaWood'
                : make === 'tin'
                  ? 'chrome'
                  : random.pick(['plasticRed', 'plasticWhite', 'fairBlue'] as const);
        mesh.cylinder(body, [0, 0], 0.15, [0, 0.03], { segments: 14 });
        const staves = make === 'wood' ? 14 : 10;
        const worn = random.chance(0.3) ? random.integer(0, staves - 1) : -1;
        for (let stave = 0; stave < staves; stave++) {
            const angle = (stave / staves) * Math.PI * 2;
            const radius = 0.165;
            const middle: Vec3 = [Math.cos(angle) * radius, 0.14, Math.sin(angle) * radius];
            const width = ((Math.PI * 2 * radius) / staves) * 0.95;
            const height = stave === worn ? 0.25 : 0.28;
            mesh.orientedBox(
                stave === worn ? 'saunaBench' : body,
                [middle[0], height / 2, middle[2]],
                [0.022, height, width],
                [0, -angle, 0],
            );
        }
        for (const [height, radius] of [
            [0.06, 0.168],
            [0.22, 0.172],
        ])
            mesh.torus(make === 'wood' ? 'brass' : body, [0, height, 0], radius + 0.012, 0.007, { axis: 'y' });
        context.withDetail('bucketFittings', () => {
            // Ears with a rope handle, a chime ring at the foot, an iron rivet on each hoop, a worn rim.
            for (const z of [-0.17, 0.17])
                mesh.box(
                    make === 'wood' ? 'saunaBench' : 'metalDark',
                    [-0.02, 0.24, z - 0.015],
                    [0.02, 0.31, z + 0.015],
                );
            if (make === 'wood') mesh.torus('rope', [0, 0.31, 0], 0.17, 0.005, { axis: 'x', arc: Math.PI });
            band(mesh, make === 'wood' ? 'saunaBench' : body, [0, 0.03, 0], 0.166, 0.01 * 2);
            band(mesh, body, [0, 0.28, 0], 0.158, 0.008 * 2);
            rivet(mesh, 'metalDark', [0.192, 0.22, 0], 0.01);
        });
        // A rope bail over the top, or a swing handle laid down against the rim.
        if (make !== 'wood' && random.chance(0.6)) mesh.tube('metalDark', [-0.17, 0.26, 0], [0, 0.4, 0], 0.006, 4);
        if (random.chance(0.6)) mesh.disc('darkWater', [0, 0], [0, 0.155], random.range(0.1, 0.21));
        const lidOn = random.chance(0.12);
        if (lidOn) mesh.cylinder(body, [0, 0], 0.18, [0.28, 0.295], { segments: 12 });
        const ladle = lidOn ? 'none' : random.pick(['inside', 'across', 'none'] as const);
        if (ladle === 'none') {
            context.addCircleCollider([0, 0], 0.2);
            return;
        }
        const yaw = random.range(0, Math.PI * 2);
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw } }, () => {
            if (ladle === 'across') {
                mesh.tube('saunaWood', [-0.1, 0.285, 0.04], [0.34, 0.285, 0.04], 0.012, 6);
                mesh.cylinder('saunaWood', [-0.1, 0.04], 0.045, [0.255, 0.285], { segments: 8 });
                rivet(mesh, 'saunaWood', [0.34, 0.285, 0.04], 0.016);
                return;
            }
            mesh.tube('saunaWood', [0.04, 0.2, 0], [0.32, 0.5, 0], 0.012, 6);
            rivet(mesh, 'saunaWood', [0.32, 0.5, 0], 0.017);
            mesh.torus('metalDark', [0.2, 0.36, 0], 0.016, 0.004, { axis: 'z' });
            mesh.lathe(
                'saunaWood',
                [0.04, 0.12, 0],
                [
                    [0, 0],
                    [0.04, 0.005],
                    [0.05, 0.04],
                    [0.045, 0.07],
                    [0.04, 0.07],
                    [0.044, 0.04],
                    [0.035, 0.01],
                    [0, 0.01],
                ],
                10,
            );
        });
        context.addCircleCollider([0, 0], 0.2);
    });

/** A warm bulb behind a slatted wooden shade, low on the wall at -z of its frame. */
export const addSaunaLamp = (context: ChunkContext, placement: PropPlacement, height = 1.9): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('metalDark', [-0.06, height - 0.06, 0], [0.06, height + 0.06, 0.04], ['n']);
        mesh.cylinder('metalDark', [0, 0.05], 0.025, [height - 0.04, height + 0.04], { segments: 8 });
        addGlow(context, 'bulbWarm', { behavior: steadyLight, lightPosition: [0, height, 0.35], candela: 4 }, (slot) =>
            mesh.sphere(slot, [0, height, 0.08], 0.05, 10),
        );
        context.withDetail(
            'lampFittings',
            () => {
                mesh.cylinder('metalDark', [0, 0.06], 0.03, [height - 0.03, height + 0.03], {
                    segments: 8,
                    topRadius: 0.027,
                });
                mesh.tube('rubber', [0, height + 0.06, 0.02], [0, height + 0.55, 0.02], 0.005, 4);
                for (const x of [-0.045, 0.045])
                    for (const y of [-0.045, 0.045]) rivet(mesh, 'metalDark', [x, height + y, 0.042], 0.008);
            },
            true,
        );
        const wood = random.pick(['saunaWood', 'saunaWood', 'saunaBench', 'teak'] as const);
        const shade = random.pick(['slats', 'slats', 'cage', 'bare'] as const);
        const slats = random.integer(4, 6);
        if (shade === 'slats') {
            for (let slat = 0; slat < slats; slat++) {
                const y = height - 0.2 + slat * ((0.4 - 0.055) / (slats - 1));
                mesh.box(wood, [-0.19, y, 0.15], [0.19, y + 0.055, 0.18]);
            }
            for (const x of [-0.19, 0.15])
                mesh.box(wood, [x, height - 0.23, 0], [x + 0.04, height + 0.25, 0.18], ['n']);
        } else if (shade === 'cage') {
            for (const x of [-0.12, 0, 0.12])
                mesh.box('metalDark', [x - 0.006, height - 0.12, 0.13], [x + 0.006, height + 0.12, 0.15]);
            for (const y of [-0.12, 0.12])
                mesh.box('metalDark', [-0.12, height + y - 0.006, 0.13], [0.12, height + y + 0.006, 0.15]);
        }
    });

/** A bundle of birch twigs, leaves still on, bound at the handle: hung from a hook on the wall at -z, or laid down. */
export const addVihta = (context: ChunkContext, placement: PropPlacement, hung = true): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const dry = random.chance(0.3);
        const y = hung ? 1.5 : 0.02;
        mesh.cylinder('brass', [0, -0.02], 0.01, [y + 0.2, y + 0.24], { segments: 6 });
        for (let twig = 0; twig < 9; twig++) {
            const spread = (twig / 9) * Math.PI * 2;
            const lean = random.range(0.03, 0.12);
            const end: Vec3 = [Math.cos(spread) * lean, y - 0.38, 0.03 + Math.sin(spread) * lean];
            mesh.tube('birchWood', [0, y + 0.18, 0.02], end, 0.006, 4);
            mesh.ellipsoid(
                dry ? 'cardboard' : 'leaf',
                [end[0], end[1] + 0.12, end[2]],
                [0.06, 0.16, 0.025],
                [0, 1, 0],
                spread,
                5,
            );
        }
        mesh.cylinder('rope', [0, 0.02], 0.022, [y + 0.12, y + 0.2], { segments: 6 });
        context.withDetail('vihtaLeaves', () => {
            // A second flush of leaves on every twig, a looped cord to hang it by and a trailing tie.
            for (let twig = 0; twig < 9; twig++) {
                const spread = (twig / 9) * Math.PI * 2 + 0.35;
                const lean = context.random.range(0.04, 0.13);
                mesh.ellipsoid(
                    dry ? 'cardboard' : 'leaf',
                    [Math.cos(spread) * lean, y - 0.1 - (twig % 3) * 0.08, 0.03 + Math.sin(spread) * lean],
                    [0.045, 0.1, 0.02],
                    [0, 1, 0],
                    spread,
                    5,
                );
            }
            mesh.torus('rope', [0, y + 0.25, -0.02], 0.025, 0.004, { axis: 'z' });
            mesh.cylinder('rope', [0, 0.02], 0.024, [y + 0.06, y + 0.08], { segments: 6 });
            mesh.tube('rope', [0.02, y + 0.12, 0.03], [0.06, y + 0.02, 0.05], 0.004, 4);
        });
    });

/** A wooden hot tub of staves and hoops, steps up to it and a ladle on the rim, water to a hand under the lip. */
export const addWoodenTub = (
    context: ChunkContext,
    placement: PropPlacement,
    radius = 0.8,
    water: 'stillBlackWater' | 'tealWater' = 'tealWater',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['pineWood', 'saunaWood', 'birchWood'] as const);
        const height = 0.85;
        const staves = 20;
        for (let stave = 0; stave < staves; stave++) {
            const angle = (stave / staves) * Math.PI * 2;
            const width = ((Math.PI * 2 * radius) / staves) * 0.97;
            mesh.orientedBox(
                wood,
                [Math.cos(angle) * radius, height / 2, Math.sin(angle) * radius],
                [0.04, height, width],
                [0, -angle, 0],
            );
        }
        for (const y of [0.15, 0.45, 0.78]) mesh.torus('metalDark', [0, y, 0], radius + 0.03, 0.012, { axis: 'y' });
        mesh.disc(wood, [0, 0], [0, radius], 0.04);
        mesh.disc(water, [0, 0], [0, radius - 0.02], height - 0.1);
        mesh.box(wood, [-0.3, 0, radius + 0.1], [0.3, 0.3, radius + 0.45]);
        mesh.box(wood, [-0.3, 0.3, radius + 0.1], [0.3, 0.34, radius + 0.45]);
        mesh.tube('saunaWood', [0.3, height + 0.01, radius - 0.1], [0.35, height + 0.01, radius + 0.25], 0.012, 5);
        context.withDetail('tubFittings', () => {
            // A rounded rim, a shelf seat inside, a rail beside the steps, an overflow spout and foot cleats.
            band(mesh, wood, [0, height, 0], radius + 0.01, 0.03 * 2);
            band(mesh, 'metalDark', [0, 0.02, 0], radius + 0.04, 0.01 * 2);
            mesh.disc(wood, [0, 0], [radius - 0.22, radius - 0.04], 0.45);
            for (const x of [-0.3, 0.3]) {
                mesh.tube('metalDark', [x, 0.34, radius + 0.4], [x, 0.9, radius + 0.35], 0.012, 5);
                mesh.tube('metalDark', [x, 0.9, radius + 0.35], [x, 0.9, radius - 0.02], 0.012, 5);
            }
            mesh.box('metalDark', [-0.3, 0.9, radius - 0.02], [0.3, 0.912, radius - 0.01]);
            mesh.tube('brass', [-radius - 0.04, 0.6, 0], [-radius - 0.16, 0.5, 0], 0.025, 6);
            mesh.cylinder('brass', [-radius - 0.165, 0], 0.03, [0.48, 0.52], { segments: 6 });
            for (let cleat = 0; cleat < 6; cleat++) {
                const turn = (cleat / 6) * Math.PI * 2;
                mesh.orientedBox(
                    wood,
                    [Math.cos(turn) * (radius - 0.1), 0.03, Math.sin(turn) * (radius - 0.1)],
                    [0.06, 0.06, 0.3],
                    [0, -turn, 0],
                );
            }
        });
        context.addCircleCollider([0, 0], radius + 0.05);
        context.addBoxCollider({ x0: -0.3, z0: radius + 0.1, x1: 0.3, z1: radius + 0.45 });
    });
