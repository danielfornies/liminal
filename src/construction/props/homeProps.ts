import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addPlainChair } from '../elements/surreal';
import { drawFigure } from './figures';

/**
 * The furniture of houses: sofas, clocks, pianos, wardrobes and the rest of what fills a home, and what
 * is left of one when its people have gone. Each faces +z in its frame.
 */

const corners = (x: number, z: number): Vec2[] => [
    [-x, -z],
    [x, -z],
    [-x, z],
    [x, z],
];

/** A three-seat sofa `length` long along x: plump cushions, a buttoned back, rolled arms, short legs. */
export const addSofa = (
    context: ChunkContext,
    placement: PropPlacement,
    cover: MaterialKey = 'fabric',
    length = 2,
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        for (const [x, z] of corners(half - 0.08, 0.36))
            mesh.cylinder('teak', [x, z], 0.025, [0, 0.12], { segments: 6, topRadius: 0.035 });
        mesh.roundedBox(cover, [-half, 0.12, -0.45], [half, 0.4, 0.45], 0.05, 1);
        const seats = Math.max(2, Math.round((length - 0.4) / 0.6));
        const seat = (length - 0.44) / seats;
        for (let index = 0; index < seats; index++) {
            const x0 = -half + 0.22 + index * seat;
            mesh.roundedBox(cover, [x0 + 0.01, 0.4, -0.2], [x0 + seat - 0.01, 0.52, 0.44], 0.05, 2);
            mesh.orientedBox(cover, [x0 + seat / 2, 0.68, -0.3], [seat - 0.03, 0.42, 0.16], [-0.15, 0, 0], 0.06);
        }
        mesh.roundedBox(cover, [-half, 0.4, -0.45], [half, 0.92, -0.25], 0.06, 1);
        for (const side of [-1, 1]) {
            const x = side * (half - 0.11);
            mesh.roundedBox(cover, [x - 0.11, 0.4, -0.42], [x + 0.11, 0.62, 0.45], 0.05, 1);
            mesh.ellipsoid(cover, [x, 0.63, 0.06], [0.12, 0.05, 0.39], [0, 1, 0], 0, 8);
        }
        const { random } = context;
        const left = random.next();
        // A cushion askew on the seat, slid to the floor, or a blanket thrown over the arm.
        if (left < 0.25)
            mesh.orientedBox(
                cover,
                [random.range(-half + 0.4, half - 0.4), 0.6, 0.1],
                [0.4, 0.14, 0.14],
                [-0.3, random.range(-0.6, 0.6), 0.1],
                0.05,
            );
        else if (left < 0.4)
            mesh.orientedBox(
                cover,
                [random.range(-0.4, 0.4), 0.07, 0.72],
                [0.42, 0.13, 0.4],
                [0, random.range(-1.2, 1.2), 0],
                0.05,
            );
        else if (left < 0.5)
            mesh.orientedBox('fabricDark', [half - 0.11, 0.66, 0.05], [0.28, 0.05, 0.7], [0.1, 0.05, 0.1], 0.03);
        context.addBoxCollider({ x0: -half, z0: -0.46, x1: half, z1: 0.46 });
        context.addSeat([0, 0.5, 0.08], { span: Math.max(0, half - 0.5) });
    });

/** A standing lamp: a weighted foot, a brass pole and a pleated shade glowing over it, if `lit`. */
export const addFloorLamp = (context: ChunkContext, placement: PropPlacement, lit = true): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.lathe(
            'brass',
            [0, 0, 0],
            [
                [0, 0],
                [0.17, 0],
                [0.17, 0.02],
                [0.06, 0.06],
                [0.02, 0.08],
                [0, 0.08],
            ],
            14,
        );
        mesh.tube('brass', [0, 0.08, 0], [0, 1.45, 0], 0.012, 6);
        const shade: Vec2[] = [
            [0.25, 0],
            [0.255, 0.01],
            [0.16, 0.32],
            [0.155, 0.33],
        ];
        mesh.lathe('linen', [0, 1.38, 0], shade, 14);
        mesh.lathe(
            'linen',
            [0, 1.38, 0],
            shade
                .slice()
                .reverse()
                .map(([r, y]): Vec2 => [r - 0.004, y]),
            14,
        );
        if (lit)
            addGlow(context, 'bulbWarm', { behavior: steadyLight, lightPosition: [0, 1.5, 0], candela: 4 }, (slot) =>
                mesh.sphere(slot, [0, 1.5, 0], 0.05, 8),
            );
        context.addCircleCollider([0, 0], 0.22);
    });

/** A longcase clock: a tall case, a hood with the dial, a glass door over a still pendulum. */
export const addGrandfatherClock = (
    context: ChunkContext,
    placement: PropPlacement,
    wood: MaterialKey = 'woodPanel',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox(wood, [-0.27, 0, -0.2], [0.27, 0.35, 0.18], 0.015, 1);
        mesh.box(wood, [-0.21, 0.35, -0.16], [0.21, 1.55, 0.14], ['bottom']);
        mesh.box('glass', [-0.13, 0.55, 0.14], [0.13, 1.45, 0.145], ['n']);
        mesh.box('metalDark', [-0.13, 0.55, 0.0], [0.13, 1.45, 0.005], ['s']);
        const swing = random.range(-0.2, 0.2);
        mesh.tube('brass', [0, 1.4, 0.06], [Math.sin(swing) * 0.55, 1.4 - Math.cos(swing) * 0.55, 0.06], 0.006, 4);
        mesh.sphere('brass', [Math.sin(swing) * 0.6, 1.4 - Math.cos(swing) * 0.6, 0.06], 0.06, 10);
        mesh.roundedBox(wood, [-0.26, 1.55, -0.19], [0.26, 2.15, 0.17], 0.015, 1);
        mesh.extrudeSide(
            wood,
            [
                [-0.19, 2.15],
                [0.17, 2.15],
                [-0.01, 2.32],
            ],
            [-0.28, 0.28],
            0.01,
        );
        mesh.withFrame(
            { position: [0, 0.17], turns: 0, pose: { pitch: Math.PI / 2 } },
            () => {
                mesh.cylinder('plasticWhite', [0, 0], 0.17, [0, 0.008], { segments: 18 });
                mesh.torus('brass', [0, 0.008, 0], 0.17, 0.012, { axis: 'y' });
                const [hour, minute] = [random.range(0, Math.PI * 2), random.range(0, Math.PI * 2)];
                mesh.orientedBox(
                    'metalDark',
                    [Math.sin(hour) * 0.05, 0.012, -Math.cos(hour) * 0.05],
                    [0.012, 0.004, 0.1],
                    [0, -hour, 0],
                );
                mesh.orientedBox(
                    'metalDark',
                    [Math.sin(minute) * 0.07, 0.014, -Math.cos(minute) * 0.07],
                    [0.008, 0.004, 0.14],
                    [0, -minute, 0],
                );
            },
            1.85,
        );
        context.addBoxCollider({ x0: -0.28, z0: -0.21, x1: 0.28, z1: 0.19 });
    });

/** An upright piano with its lid up over the keys, a stool pushed in front of it; the two of them 1.25 deep about the origin. */
export const addUprightPiano = (context: ChunkContext, placement: PropPlacement, wood: MaterialKey = 'rubber'): void =>
    context.withFrame(placement, () =>
        context.withFrame({ position: [0, -0.27], turns: 0 }, () => {
            const { mesh, random } = context;
            mesh.box(wood, [-0.75, 0, -0.32], [0.75, 1.28, 0.0], ['bottom']);
            mesh.roundedBox(wood, [-0.77, 1.26, -0.34], [0.77, 1.3, 0.02], 0.01, 1);
            mesh.box(wood, [-0.75, 0.0, 0.0], [0.75, 0.62, 0.08], ['bottom']);
            mesh.box('plasticWhite', [-0.68, 0.7, 0.0], [0.68, 0.74, 0.22]);
            for (let key = 0; key < 36; key++) {
                if ([1, 5].includes(key % 7)) continue;
                const x = -0.66 + key * 0.0375;
                mesh.box('rubber', [x - 0.008, 0.74, 0.08], [x + 0.008, 0.76, 0.2]);
            }
            for (const side of [-1, 1]) {
                mesh.box(wood, [side * 0.75 - 0.04, 0.62, -0.02], [side * 0.75 + 0.04, 0.8, 0.26]);
                mesh.box(wood, [side * 0.7 - 0.03, 0, 0.2], [side * 0.7 + 0.03, 0.62, 0.26]);
            }
            mesh.box(wood, [-0.75, 0.62, 0.0], [0.75, 0.7, 0.06]);
            mesh.orientedBox(wood, [0, 0.98, 0.02], [1.46, 0.5, 0.03], [-0.1, 0, 0]);
            if (random.chance(0.6))
                mesh.orientedBox('plasticWhite', [0.1, 0.95, 0.06], [0.32, 0.24, 0.006], [-0.12, 0, 0]);
            mesh.roundedBox(wood, [-0.28, 0.44, 0.55], [0.28, 0.5, 0.85], 0.02, 1);
            for (const [x, z] of corners(0.24, 0.12))
                mesh.box(wood, [x - 0.02, 0, 0.7 + z - 0.02], [x + 0.02, 0.44, 0.7 + z + 0.02]);
            context.addBoxCollider({ x0: -0.78, z0: -0.34, x1: 0.78, z1: 0.26 });
            context.addBoxCollider({ x0: -0.3, z0: 0.53, x1: 0.3, z1: 0.87 });
        }),
    );

/** A tall double wardrobe, one door hanging open on darkness and empty hangers. */
export const addWardrobe = (context: ChunkContext, placement: PropPlacement, wood: MaterialKey = 'woodPanel'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box(wood, [-0.55, 0.08, -0.3], [0.55, 2.0, 0.28], ['bottom', 's']);
        mesh.roundedBox(wood, [-0.58, 2.0, -0.32], [0.58, 2.1, 0.31], 0.015, 1);
        mesh.roundedBox(wood, [-0.56, 0, -0.3], [0.56, 0.1, 0.3], 0.01, 1);
        mesh.box('rubber', [-0.53, 0.1, 0.25], [0.53, 1.98, 0.27], ['n']);
        const open = random.chance(0.7);
        mesh.box(wood, [0.005, 0.1, 0.27], [0.545, 1.98, 0.3]);
        mesh.box('brass', [0.04, 1.0, 0.3], [0.06, 1.15, 0.32]);
        if (open) {
            mesh.tube('chrome', [-0.53, 1.8, 0.0], [0, 1.8, 0.0], 0.01, 5);
            for (let hanger = 0; hanger < random.integer(1, 3); hanger++) {
                const x = random.range(-0.45, -0.08);
                mesh.torus('chrome', [x, 1.79, 0], 0.02, 0.004, { axis: 'x', arc: Math.PI });
                mesh.orientedBox('chrome', [x, 1.7, 0], [0.006, 0.006, 0.38], [0.25, 0, 0]);
            }
            mesh.withFrame({ position: [-0.545, 0.3], turns: 0, pose: { yaw: random.range(-1.6, -0.5) } }, () =>
                mesh.box(wood, [0, 0.1, -0.015], [0.54, 1.98, 0.015]),
            );
        } else mesh.box(wood, [-0.545, 0.1, 0.27], [-0.005, 1.98, 0.3]);
        mesh.box('brass', [-0.06, 1.0, 0.3], [-0.04, 1.15, 0.32]);
        context.addBoxCollider({ x0: -0.58, z0: -0.32, x1: 0.58, z1: 0.31 });
    });

/** A full-length mirror swung between two posts on splayed feet. */
export const addStandingMirror = (context: ChunkContext, placement: PropPlacement, tilt = 0.08): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const side of [-1, 1]) {
            const x = side * 0.36;
            mesh.tube('woodPanel', [x, 0.02, 0], [x, 1.7, 0], 0.025, 6);
            mesh.box('woodPanel', [x - 0.03, 0, -0.25], [x + 0.03, 0.04, 0.25]);
        }
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: -tilt } },
            () => {
                mesh.box('chrome', [-0.3, 0, -0.01], [0.3, 1.25, 0.01]);
                mesh.box('woodPanel', [-0.33, -0.03, -0.02], [-0.3, 1.28, 0.02]);
                mesh.box('woodPanel', [0.3, -0.03, -0.02], [0.33, 1.28, 0.02]);
                mesh.box('woodPanel', [-0.3, 1.25, -0.02], [0.3, 1.28, 0.02]);
                mesh.box('woodPanel', [-0.3, -0.03, -0.02], [0.3, 0, 0.02]);
            },
            0.35,
        );
        context.addBoxCollider({ x0: -0.4, z0: -0.26, x1: 0.4, z1: 0.26 });
    });

/** A wooden-cased television on splayed legs, showing a blue screen or nothing at all. */
export const addTelevision = (context: ChunkContext, placement: PropPlacement, isOn: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const [x, z] of corners(0.26, 0.17)) mesh.tube('metalDark', [x, 0, z], [x * 0.8, 0.42, z * 0.7], 0.012, 5);
        mesh.roundedBox('woodPanel', [-0.34, 0.42, -0.24], [0.34, 0.9, 0.2], 0.04, 2);
        mesh.roundedBox('plasticBeige', [-0.3, 0.46, 0.15], [0.17, 0.86, 0.205], 0.03, 1);
        if (isOn)
            addGlow(
                context,
                'screenGlow',
                { behavior: steadyLight, lightPosition: [0, 0.66, 0.6], candela: 1.5 },
                (slot) => mesh.roundedBox(slot, [-0.27, 0.49, 0.19], [0.14, 0.83, 0.215], 0.04, 1),
            );
        else mesh.roundedBox('screen', [-0.27, 0.49, 0.19], [0.14, 0.83, 0.215], 0.04, 1);
        for (const y of [0.74, 0.62]) mesh.cylinder('metalDark', [0.24, 0.2], 0.025, [y, y + 0.02], { segments: 8 });
        mesh.tube('chrome', [-0.05, 0.9, -0.05], [-0.25, 1.25, -0.1], 0.004, 4);
        mesh.tube('chrome', [0.05, 0.9, -0.05], [0.25, 1.25, -0.1], 0.004, 4);
        context.addBoxCollider({ x0: -0.36, z0: -0.25, x1: 0.36, z1: 0.22 });
    });

/** A little table with a telephone on it, its receiver off the hook and hanging on its cord. */
export const addTelephoneTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const [x, z] of corners(0.18, 0.13))
            mesh.box('teak', [x - 0.018, 0, z - 0.018], [x + 0.018, 0.68, z + 0.018]);
        mesh.roundedBox('teak', [-0.22, 0.68, -0.17], [0.22, 0.71, 0.17], 0.01, 1);
        mesh.roundedBox('teak', [-0.2, 0.2, -0.15], [0.2, 0.22, 0.15], 0.005, 1);
        mesh.roundedBox('rubber', [-0.1, 0.71, -0.09], [0.1, 0.78, 0.09], 0.025, 2);
        mesh.cylinder('plasticWhite', [0, 0.04], 0.05, [0.78, 0.785], { segments: 12 });
        mesh.tube('rubber', [0.1, 0.72, 0.0], [0.25, 0.5, 0.1], 0.005, 4);
        mesh.tube('rubber', [0.25, 0.5, 0.1], [0.24, 0.32, 0.12], 0.005, 4);
        mesh.orientedBox('rubber', [0.24, 0.24, 0.12], [0.04, 0.2, 0.05], [0, 0, 0.15], 0.015);
        context.addBoxCollider({ x0: -0.23, z0: -0.18, x1: 0.23, z1: 0.18 });
    });

/** A domed birdcage hanging from a stand, its door open, nothing in it; stand and cage either side of the origin. */
export const addBirdcage = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () =>
        context.withFrame({ position: [-0.25, 0], turns: 0 }, () => {
            const { mesh } = context;
            mesh.lathe(
                'brass',
                [0, 0, 0],
                [
                    [0, 0],
                    [0.2, 0],
                    [0.04, 0.05],
                    [0, 0.05],
                ],
                12,
            );
            mesh.tube('brass', [0, 0.05, 0], [0, 1.85, 0], 0.012, 6);
            mesh.torus('brass', [0.25, 1.85, 0], 0.25, 0.01, { axis: 'z', arc: Math.PI / 2, turn: Math.PI / 2 });
            const [cx, top] = [0.5, 1.78];
            mesh.tube('brass', [cx, top, 0], [cx, top - 0.08, 0], 0.005, 4);
            const bars = 14;
            for (let bar = 0; bar < bars; bar++) {
                const angle = (bar / bars) * Math.PI * 2;
                const [dx, dz] = [Math.cos(angle) * 0.17, Math.sin(angle) * 0.17];
                mesh.tube('brass', [cx + dx, top - 0.55, dz], [cx + dx, top - 0.22, dz], 0.003, 3);
                mesh.tube('brass', [cx + dx, top - 0.22, dz], [cx + dx * 0.3, top - 0.09, dz * 0.3], 0.003, 3);
            }
            for (const y of [top - 0.55, top - 0.4, top - 0.22])
                mesh.torus('brass', [cx, y, 0], 0.17, 0.005, { axis: 'y' });
            mesh.cylinder('brass', [cx, 0], 0.18, [top - 0.58, top - 0.55], { segments: 14 });
            mesh.tube('brass', [cx - 0.12, top - 0.42, 0], [cx + 0.12, top - 0.42, 0], 0.004, 4);
            context.addCircleCollider([0, 0], 0.2);
        }),
    );

/** A spindle-backed rocking chair, set rocking a little by nobody. */
export const addRockingChair = (context: ChunkContext, placement: PropPlacement, wood: MaterialKey = 'teak'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: random.range(-0.08, 0.08) } },
            () => {
                for (const x of [-0.24, 0.24])
                    mesh.torus(wood, [x, 1.4, 0], 1.38, 0.018, { axis: 'x', arc: 0.6, turn: -Math.PI / 2 - 0.3 });
                for (const [x, z] of corners(0.22, 0.2))
                    mesh.box(wood, [x - 0.02, 0.03, z - 0.02], [x + 0.02, 0.44, z + 0.02]);
                mesh.roundedBox(wood, [-0.25, 0.42, -0.24], [0.25, 0.47, 0.24], 0.015, 1);
                for (const x of [-0.22, 0.22])
                    mesh.orientedBox(wood, [x, 0.8, -0.27], [0.04, 0.75, 0.04], [-0.15, 0, 0]);
                mesh.orientedBox(wood, [0, 1.15, -0.32], [0.5, 0.08, 0.04], [-0.15, 0, 0], 0.01);
                for (let spindle = -2; spindle <= 2; spindle++)
                    mesh.orientedBox(wood, [spindle * 0.07, 0.82, -0.275], [0.02, 0.66, 0.02], [-0.15, 0, 0]);
                for (const x of [-0.25, 0.25]) mesh.tube(wood, [x, 0.66, -0.24], [x, 0.66, 0.2], 0.018, 5);
            },
            0,
        );
        context.addCircleCollider([0, 0], 0.4);
        context.addSeat([0, 0.47, 0.02]);
    });

/** A dressmaker's form: a headless padded torso on a turned pole and three feet. */
export const addDressForm = (context: ChunkContext, placement: PropPlacement, cover: MaterialKey = 'linen'): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2;
            mesh.tube('teak', [0, 0.25, 0], [Math.cos(angle) * 0.28, 0.01, Math.sin(angle) * 0.28], 0.015, 5);
        }
        mesh.tube('teak', [0, 0.2, 0], [0, 0.85, 0], 0.016, 6);
        mesh.shapedLathe(
            cover,
            [0, 0.8, 0],
            [
                [0, 0],
                [0.15, 0.02],
                [0.17, 0.12],
                [0.13, 0.32],
                [0.17, 0.5],
                [0.18, 0.6],
                [0.12, 0.68],
                [0.05, 0.72],
                [0, 0.74],
            ],
            { scale: [1, 1, 0.72], segments: 14 },
        );
        mesh.lathe(
            'teak',
            [0, 1.54, 0],
            [
                [0, 0],
                [0.04, 0.01],
                [0.03, 0.06],
                [0, 0.07],
            ],
            8,
        );
        context.addCircleCollider([0, 0], 0.26);
    });

/** A bentwood stand of coat hooks, a coat still hanging from one. */
export const addCoatStand = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let leg = 0; leg < 4; leg++) {
            const angle = (leg / 4) * Math.PI * 2 + Math.PI / 4;
            mesh.tube('woodPanel', [0, 0.3, 0], [Math.cos(angle) * 0.3, 0.01, Math.sin(angle) * 0.3], 0.017, 5);
        }
        mesh.tube('woodPanel', [0, 0, 0], [0, 1.85, 0], 0.022, 6);
        mesh.sphere('woodPanel', [0, 1.87, 0], 0.035, 8);
        for (let hook = 0; hook < 4; hook++) {
            const angle = (hook / 4) * Math.PI * 2;
            mesh.tube('woodPanel', [0, 1.7, 0], [Math.cos(angle) * 0.16, 1.78, Math.sin(angle) * 0.16], 0.012, 5);
        }
        if (random.chance(0.7)) {
            mesh.shapedLathe(
                random.pick(['fabricDark', 'velvet', 'fabric'] as const),
                [0.14, 0.55, 0],
                [
                    [0, 0],
                    [0.2, 0],
                    [0.16, 0.6],
                    [0.12, 1.05],
                    [0.04, 1.2],
                    [0, 1.21],
                ],
                { scale: [0.8, 1, 0.5], segments: 10 },
            );
        }
        context.addCircleCollider([0, 0], 0.3);
    });

/** One place at a table, `[x, side]` along it and to which side: a plate or none, a glass standing or knocked over. */
const layPlace = (context: ChunkContext, [x, side]: Vec2, china: MaterialKey, glass: MaterialKey): void => {
    const { mesh, random } = context;
    const setting = random.next();
    if (setting > 0.1) mesh.cylinder(china, [x, side * 0.3], 0.11, [0.76, 0.775], { segments: 14 });
    if (setting > 0.85) mesh.cylinder(china, [x + 0.02, side * 0.3], 0.07, [0.775, 0.79], { segments: 10 });
    if (setting < 0.08)
        // A glass knocked over, rolled a little way.
        mesh.tube(glass, [x + 0.1, 0.785, side * 0.15], [x + 0.2, 0.785, side * 0.1], 0.03, 7);
    else if (setting < 0.9)
        mesh.cylinder(glass, [x + 0.15, side * 0.2], 0.03, [0.76, 0.88], { segments: 8, capped: false });
};

/** A table laid for `seats`, plates and glasses set out and the chairs drawn up; its length along x. */
export const addDiningTable = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { seats: number; material?: MaterialKey; chairs?: boolean } = { seats: 4 },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const material = options.material ?? 'teak';
        const perSide = Math.max(1, Math.ceil(options.seats / 2));
        const half = Math.max(0.5, perSide * 0.32);
        for (const [x, z] of corners(half - 0.06, 0.4))
            mesh.box(material, [x - 0.03, 0, z - 0.03], [x + 0.03, 0.72, z + 0.03]);
        mesh.roundedBox(material, [-half, 0.72, -0.46], [half, 0.76, 0.46], 0.012, 1);
        const china: MaterialKey = material === 'plasterCast' ? material : 'plasticWhite';
        const glass: MaterialKey = material === 'plasterCast' ? material : 'glass';
        for (let seat = 0; seat < perSide * 2; seat++) {
            const side = seat < perSide ? -1 : 1;
            const x = -half + 0.32 + (seat % perSide) * 0.64;
            layPlace(context, [x, side], china, glass);
            if (options.chairs !== false && random.chance(0.85))
                addPlainChair(
                    context,
                    {
                        position: [x + random.range(-0.08, 0.08), side * random.range(0.62, 0.95)],
                        turns: side < 0 ? 0 : 2,
                        pose: { yaw: random.range(-0.3, 0.3) },
                    },
                    material,
                );
        }
        if (random.chance(0.6))
            mesh.lathe(
                material === 'plasterCast' ? material : 'brass',
                [0, 0.76, 0],
                [
                    [0, 0],
                    [0.06, 0],
                    [0.02, 0.05],
                    [0.015, 0.28],
                    [0.03, 0.3],
                    [0, 0.3],
                ],
                10,
            );
        context.addBoxCollider({ x0: -half, z0: -0.46, x1: half, z1: 0.46 });
    });

/** A gramophone on a little cabinet, its horn flaring towards +z. */
export const addGramophone = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('woodPanel', [-0.22, 0, -0.22], [0.22, 0.7, 0.22], 0.015, 1);
        mesh.cylinder('rubber', [0, 0], 0.15, [0.7, 0.715], { segments: 16 });
        mesh.tube('brass', [0.15, 0.73, -0.15], [0.02, 0.8, -0.05], 0.012, 5);
        const horn: Vec2[] = [
            [0.02, 0],
            [0.04, 0.2],
            [0.09, 0.36],
            [0.2, 0.46],
            [0.27, 0.48],
        ];
        for (const profile of [horn, horn.map(([r, y]): Vec2 => [r - 0.006, y]).reverse()])
            mesh.shapedLathe('brass', [0.02, 0.82, 0], profile, { rotation: [1.0, 0, 0], segments: 16 });
        context.addBoxCollider({ x0: -0.23, z0: -0.23, x1: 0.23, z1: 0.23 });
    });

/** An iron bedstead with a thin mattress and one pillow, as in a ward or a dormitory. */
export const addIronBed = (context: ChunkContext, placement: PropPlacement, frame: MaterialKey = 'metalPaint'): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const z of [-1, 1]) {
            const top = z < 0 ? 1.05 : 0.75;
            for (const x of [-0.45, 0.45]) mesh.tube(frame, [x, 0, z], [x, top, z], 0.022, 6, true);
            mesh.tube(frame, [-0.45, top - 0.05, z], [0.45, top - 0.05, z], 0.016, 6);
            mesh.tube(frame, [-0.45, 0.45, z], [0.45, 0.45, z], 0.016, 6);
            for (let bar = 1; bar < 6; bar++)
                mesh.tube(frame, [-0.45 + bar * 0.15, 0.45, z], [-0.45 + bar * 0.15, top - 0.05, z], 0.008, 4);
        }
        for (const x of [-0.45, 0.45]) mesh.tube(frame, [x, 0.4, -1], [x, 0.4, 1], 0.016, 6);
        mesh.roundedBox('linen', [-0.43, 0.41, -0.98], [0.43, 0.53, 0.98], 0.05, 1);
        mesh.roundedBox('plasticWhite', [-0.3, 0.53, -0.95], [0.3, 0.62, -0.62], 0.05, 1);
        context.addBoxCollider({ x0: -0.47, z0: -1.02, x1: 0.47, z1: 1.02 });
    });

/** A bookcase `length` wide and 0.32 deep, its shelves half filled with books of every colour, some fallen over. */
export const addBookcase = (
    context: ChunkContext,
    placement: PropPlacement,
    length = 1.2,
    wood: MaterialKey = 'woodPanel',
): void =>
    context.withFrame(placement, () =>
        context.withFrame({ position: [0, 0.16], turns: 0 }, () => {
            const { mesh, random } = context;
            const half = length / 2;
            const height = 2.1;
            mesh.box(wood, [-half, 0, -0.32], [half, height, -0.3]);
            for (const x of [-half, half - 0.03]) mesh.box(wood, [x, 0, -0.32], [x + 0.03, height, 0.0]);
            const covers: MaterialKey[] = [
                'velvet',
                'fabricDark',
                'plasticBeige',
                'cardboard',
                'leaf',
                'plasticRed',
                'damask',
            ];
            for (let shelf = 0; shelf < 5; shelf++) {
                const y = shelf * 0.42;
                mesh.box(wood, [-half, y, -0.3], [half, y + 0.03, 0.0]);
                if (shelf === 4) continue;
                let x = -half + 0.05;
                while (x < half - 0.1) {
                    if (random.chance(0.12)) {
                        x += random.range(0.1, 0.3);
                        continue;
                    }
                    const [thick, tall] = [random.range(0.025, 0.06), random.range(0.22, 0.34)];
                    // Now and then one lies on its side, where it fits, and the next stands clear of it.
                    const lying = random.chance(0.06) && x + tall < half - 0.03;
                    const [wide, high] = lying ? [tall, thick] : [thick, tall];
                    mesh.box(random.pick(covers), [x, y + 0.03, -0.26], [x + wide, y + 0.03 + high, -0.06]);
                    x += wide + 0.004;
                }
            }
            mesh.box(wood, [-half, height - 0.03, -0.32], [half, height, 0.0]);
            context.addBoxCollider({ x0: -half, z0: -0.32, x1: half, z1: 0.0 });
        }),
    );

/** A folded-down wheelchair left facing nowhere in particular. */
export const addWheelchair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const side of [-1, 1]) {
            const x = side * 0.3;
            mesh.torus('rubber', [x, 0.3, -0.1], 0.3, 0.02, { axis: 'x' });
            mesh.torus('chrome', [x + side * 0.02, 0.3, -0.1], 0.27, 0.008, { axis: 'x' });
            mesh.torus('rubber', [side * 0.22, 0.07, 0.35], 0.07, 0.015, { axis: 'x' });
            mesh.tube('chrome', [side * 0.24, 0.55, -0.25], [side * 0.24, 0.95, -0.3], 0.012, 5);
            mesh.tube('chrome', [side * 0.24, 0.5, -0.25], [side * 0.22, 0.12, 0.35], 0.012, 5);
            mesh.tube('chrome', [side * 0.24, 0.68, -0.28], [side * 0.24, 0.68, 0.15], 0.012, 5);
            mesh.tube('chrome', [side * 0.2, 0.45, 0.2], [side * 0.15, 0.12, 0.4], 0.01, 5);
        }
        mesh.roundedBox('fabricDark', [-0.22, 0.46, -0.24], [0.22, 0.5, 0.18], 0.01, 1);
        mesh.orientedBox('fabricDark', [0, 0.75, -0.28], [0.44, 0.38, 0.01], [-0.1, 0, 0]);
        context.addBoxCollider({ x0: -0.34, z0: -0.42, x1: 0.34, z1: 0.45 });
    });

/** A shop mannequin on a rod and a round foot, smooth and white and without a face. */
export const addMannequin = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'plasticWhite',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('chrome', [0, -0.25], 0.2, [0, 0.02], { segments: 16 });
        mesh.tube('chrome', [0, 0.02, -0.25], [0, 0.6, -0.05], 0.01, 5);
        drawFigure(mesh, 'standing', material);
        context.addCircleCollider([0, -0.1], 0.3);
    });

/** A couple of old suitcases set down one on another, strapped and labelled. */
export const addSuitcases = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        let y = 0;
        for (let suitcase = 0; suitcase < random.integer(1, 3); suitcase++) {
            const [width, height, depth] = [
                random.range(0.55, 0.8),
                random.range(0.16, 0.24),
                random.range(0.35, 0.45),
            ];
            const leather = random.pick(['woodPanel', 'velvet', 'cardboard', 'fabricDark'] as const);
            const yaw = random.range(-0.2, 0.2);
            const center: Vec3 = [random.range(-0.05, 0.05), y + height / 2, random.range(-0.05, 0.05)];
            mesh.orientedBox(leather, center, [width, height, depth], [0, yaw, 0], 0.03);
            mesh.orientedBox('brass', [center[0], center[1] + height / 2, center[2]], [0.12, 0.02, 0.03], [0, yaw, 0]);
            mesh.orientedBox('plasticBeige', center, [width * 0.15, height * 1.01, depth * 1.01], [0, yaw, 0]);
            y += height;
        }
        context.addBoxCollider({ x0: -0.42, z0: -0.27, x1: 0.42, z1: 0.27 });
    });
