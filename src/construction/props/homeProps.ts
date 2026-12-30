import { furnitureOf } from '../../design/furnitureLooks';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { drawCushion } from '../elements/soft';
import { addPlainChair } from '../elements/surreal';
import { drawHangingCoat, dreamerCloth } from './dreamer/hangingCoat';
import { drawFigure } from './figures';
import { corners } from './homeFurniture';

/**
 * The furniture of houses: sofas, clocks, pianos, wardrobes and the rest of what fills a home, and what
 * is left of one when its people have gone. Each faces +z in its frame.
 */

/** Raised panels set into a door's face: `x` wide, from `y0` to `y1`, the face at `z`, split by a rail at knob height. */
const drawDoorPanels = (
    mesh: ChunkContext['mesh'],
    grain: MaterialKey,
    [x0, x1]: Vec2,
    [y0, y1]: Vec2,
    z: number,
): void => {
    if (x1 - x0 < 0.2) return;

    for (const [bottom, top] of [
        [y0 + 0.1, 0.95],
        [1.22, y1 - 0.1],
    ] as const) {
        if (top - bottom < 0.15) continue;

        mesh.roundedBox(grain, [x0 + 0.05, bottom, z], [x1 - 0.05, top, z + 0.008], 0.003, 1);
        mesh.roundedBox(grain, [x0 + 0.09, bottom + 0.04, z + 0.008], [x1 - 0.09, top - 0.04, z + 0.014], 0.003, 1);
    }
};

/** Whether this is the start bedroom, whose furniture is the same wherever and whenever it is built. */
const isFixed = (context: ChunkContext): boolean => context.info.sameInEveryWorld === true;

/** A three-seat sofa `length` long along x: plump cushions, a back, arms, legs; of many makes and states. */
export const addSofa = (
    context: ChunkContext,
    placement: PropPlacement,
    cover: MaterialKey = 'fabric',
    length = 2,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const foot = random.pick(['teak', 'metalDark', 'brass', 'woodPanel'] as const);
        const base = random.integer(0, 3);
        const arms = random.pick(['rolled', 'rolled', 'square', 'slim'] as const);
        const top = random.range(0.8, 0.96);
        const accent = random.pick(['fabricDark', 'velvet', 'damask', 'sofaOat'] as const);
        if (base === 2) mesh.box(foot, [-half + 0.05, 0, -0.4], [half - 0.05, 0.12, 0.4], ['bottom']);
        else
            for (const [x, z] of corners(half - 0.08, 0.36)) {
                if (base === 0) mesh.cylinder(foot, [x, z], 0.025, [0, 0.12], { segments: 6, topRadius: 0.035 });
                else if (base === 1) mesh.box(foot, [x - 0.02, 0, z - 0.02], [x + 0.02, 0.12, z + 0.02], ['bottom']);
                else mesh.sphere(foot, [x, 0.055, z], 0.055, 6);
            }
        mesh.roundedBox(cover, [-half, 0.12, -0.45], [half, 0.4, 0.45], 0.05, 1);
        const seats = Math.max(2, Math.round((length - 0.4) / 0.6));
        const seat = (length - 0.44) / seats;
        const cushion = random.chance(0.25) ? accent : cover;
        for (let index = 0; index < seats; index++) {
            const x0 = -half + 0.22 + index * seat;
            mesh.roundedBox(cushion, [x0 + 0.01, 0.4, -0.2], [x0 + seat - 0.01, 0.52, 0.44], 0.05, 2);
            drawCushion(mesh, cover, [x0 + seat / 2, 0.68, -0.3], [seat - 0.03, 0.42, 0.16], [-0.15, 0, 0]);
        }
        mesh.roundedBox(cover, [-half, 0.4, -0.45], [half, top, -0.25], 0.06, 1);
        for (const side of [-1, 1]) {
            const x = side * (half - 0.11);
            if (arms === 'slim') mesh.roundedBox(cover, [x - 0.08, 0.4, -0.42], [x + 0.08, 0.58, 0.45], 0.03, 1);
            else if (arms === 'square') mesh.roundedBox(cover, [x - 0.11, 0.4, -0.42], [x + 0.11, 0.66, 0.45], 0.03, 1);
            else {
                mesh.roundedBox(cover, [x - 0.11, 0.4, -0.42], [x + 0.11, 0.62, 0.45], 0.05, 1);
                mesh.ellipsoid(cover, [x, 0.63, 0.06], [0.12, 0.05, 0.39], [0, 1, 0], 0, 8);
            }
        }
        // Scatter cushions leaned in a corner, in another cloth.
        const bunched: number[] = [];
        for (let pillow = random.integer(0, 2); pillow > 0; pillow--) {
            const side = random.pick([-1, 1] as const);
            if (bunched.includes(side)) continue;
            bunched.push(side);
            drawCushion(
                mesh,
                random.pick([cover, accent] as const),
                [side * (half - 0.42), 0.69, -0.12],
                [0.36, 0.34, 0.12],
                [-0.3, random.range(-0.4, 0.4), random.range(-0.25, 0.25)],
            );
        }
        const left = random.next();
        // A cushion askew on the seat, slid to the floor, or a blanket thrown over the arm.
        if (left < 0.2)
            drawCushion(
                mesh,
                cover,
                [random.range(-half + 0.5, half - 0.5), 0.6, 0.1],
                [0.4, 0.14, 0.4],
                [-0.3, random.range(-0.6, 0.6), 0.1],
            );
        else if (left < 0.34)
            mesh.orientedBox(
                cover,
                [random.range(-0.4, 0.4), 0.07, 0.72],
                [0.42, 0.13, 0.4],
                [0, random.range(-1.2, 1.2), 0],
                0.05,
            );
        else if (left < 0.46)
            mesh.orientedBox('fabricDark', [half - 0.11, 0.66, 0.05], [0.28, 0.05, 0.7], [0.1, 0.05, 0.1], 0.03);
        else if (left < 0.54)
            mesh.orientedBox(
                accent,
                [random.range(-0.3, 0.3), 0.535, 0.12],
                [0.7, 0.03, 0.5],
                [0, random.range(-0.5, 0.5), 0],
                0.01,
            );
        context.withDetail('sofaPiping', () => {
            for (let index = 0; index < seats; index++) {
                const x0 = -half + 0.22 + index * seat;
                mesh.tube(cover, [x0 + 0.03, 0.52, 0.435], [x0 + seat - 0.03, 0.52, 0.435], 0.008, 5);
                mesh.tube(cover, [x0 + 0.03, 0.405, 0.45], [x0 + seat - 0.03, 0.405, 0.45], 0.007, 5);
            }
            mesh.tube(cover, [-half + 0.06, top, -0.35], [half - 0.06, top, -0.35], 0.03, 7);
            mesh.tube(cover, [-half + 0.05, 0.4, 0.45], [half - 0.05, 0.4, 0.45], 0.008, 5);
            for (const side of [-1, 1]) {
                const x = side * (half - 0.11);
                mesh.tube(cover, [x - 0.1, 0.42, 0.45], [x + 0.1, 0.42, 0.45], 0.008, 5);
                mesh.tube(cover, [x - 0.1, 0.42, 0.45], [x - 0.1, arms === 'slim' ? 0.56 : 0.6, 0.45], 0.007, 4);
                mesh.tube(cover, [x + 0.1, 0.42, 0.45], [x + 0.1, arms === 'slim' ? 0.56 : 0.6, 0.45], 0.007, 4);
            }
            if (base !== 2)
                for (const [x, z] of corners(half - 0.08, 0.36))
                    mesh.cylinder('brass', [x, z], 0.03, [0, 0.012], { segments: 6 });
        });
        context.withDetail(
            'sofaButtons',
            () => {
                for (let index = 0; index < seats; index++) {
                    const x = -half + 0.22 + index * seat + seat / 2;
                    for (const dx of [-seat * 0.28, 0, seat * 0.28])
                        mesh.sphere('fabricDark', [x + dx, 0.63, -0.205], 0.012, 5);
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -half, z0: -0.46, x1: half, z1: 0.46 });
        context.addSeat([0, 0.5, 0.08], { span: Math.max(0, half - 0.5) });
        const room = bunched.length ? 0.4 : 0;
        context.addSurface(
            rectOf(
                -half + 0.24 + (bunched.includes(-1) ? room : 0),
                -0.18,
                half - 0.24 - (bunched.includes(1) ? room : 0),
                0.42,
            ),
            0.52,
            'seat',
        );
    });

/** A standing lamp: a weighted foot, a pole and a shade glowing over it, if `lit`; no two quite alike. */
export const addFloorLamp = (context: ChunkContext, placement: PropPlacement, lit = true): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const pole = random.pick(['brass', 'brass', 'chrome', 'metalDark', 'teak'] as const);
        const high = random.range(1.25, 1.62);
        const foot = random.integer(0, 2);
        if (foot === 0)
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
        else if (foot === 1)
            for (let leg = 0; leg < 3; leg++) {
                const angle = (leg / 3) * Math.PI * 2 + 0.5;
                mesh.tube(pole, [0, 0.35, 0], [Math.cos(angle) * 0.2, 0.01, Math.sin(angle) * 0.2], 0.012, 5);
            }
        else mesh.roundedBox(pole, [-0.12, 0, -0.12], [0.12, 0.04, 0.12], 0.01, 1);
        mesh.tube(pole, [0, 0.06, 0], [0, high + 0.05, 0], 0.012, 6);
        const wide = random.range(0.18, 0.28);
        const cloth = random.pick(['linen', 'linen', 'fabric', 'plasticBeige', 'velvet', 'damask'] as const);
        const drum = random.chance(0.4);
        const shade: Vec2[] = drum
            ? [
                  [wide, 0],
                  [wide + 0.005, 0.01],
                  [wide * 0.92, 0.3],
                  [wide * 0.9, 0.31],
              ]
            : [
                  [wide, 0],
                  [wide + 0.005, 0.01],
                  [wide * 0.62, 0.32],
                  [wide * 0.6, 0.33],
              ];
        const rim = high - 0.07;
        mesh.lathe(cloth, [0, rim, 0], shade, 14);
        mesh.lathe(
            cloth,
            [0, rim, 0],
            shade
                .slice()
                .reverse()
                .map(([r, y]): Vec2 => [r - 0.004, y]),
            14,
        );
        const glow = rim + 0.12;
        if (lit)
            addGlow(context, 'bulbWarm', { behavior: steadyLight, lightPosition: [0, glow, 0], candela: 4 }, (slot) =>
                mesh.sphere(slot, [0, glow, 0], 0.05, 8),
            );
        else if (random.chance(0.5)) mesh.sphere('deadBulb', [0, glow, 0], 0.045, 6);
        context.withDetail('floorLampFittings', () => {
            const shadeHeight = drum ? 0.31 : 0.33;
            const topRadius = drum ? wide * 0.9 : wide * 0.6;
            mesh.torus(pole, [0, rim, 0], wide, 0.003, { axis: 'y' });
            mesh.torus(pole, [0, rim + shadeHeight, 0], topRadius, 0.003, { axis: 'y' });
            for (let spoke = 0; spoke < 3; spoke++) {
                const angle = (spoke / 3) * Math.PI * 2 + 0.4;
                mesh.tube(pole, [0, rim + 0.05, 0], [Math.cos(angle) * wide, rim, Math.sin(angle) * wide], 0.0025, 3);
            }
            mesh.cylinder('brass', [0, 0], 0.02, [glow - 0.07, glow - 0.03], { segments: 8 });
            mesh.tube(pole, [0, high + 0.05, 0], [0, rim + shadeHeight + 0.01, 0], 0.004, 4);
            mesh.sphere('brass', [0, rim + shadeHeight + 0.025, 0], 0.016, 6);
            const switchHeight = high * 0.55;
            mesh.roundedBox('plasticBeige', [-0.02, switchHeight, -0.02], [0.02, switchHeight + 0.05, 0.02], 0.005, 1);
            mesh.tube('metalDark', [0, switchHeight + 0.025, 0.02], [0, switchHeight + 0.035, 0.04], 0.004, 4);
            const cord: Vec3[] = [
                [0.014, 0.07, 0.014],
                [0.1, 0.006, 0.12],
                [0.3, 0.004, 0.3],
                [0.5, 0.004, 0.34],
            ];
            for (let leg = 1; leg < cord.length; leg++) mesh.tube('rubber', cord[leg - 1], cord[leg], 0.004, 4);
            mesh.roundedBox('plasticBeige', [0.49, 0, 0.32], [0.54, 0.014, 0.36], 0.003, 1);
        });
        context.addCircleCollider([0, 0], 0.22);
    });

/** A longcase clock: a tall case, a hood with the dial, a glass door over a pendulum, stopped or still swinging. */
export const addGrandfatherClock = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const grain = wood ?? random.pick(['woodPanel', 'woodPanel', 'teak', 'birch'] as const);
        const rise = random.range(-0.12, 0.2);
        const hood = 1.55 + rise;
        const face = random.pick(['plasticWhite', 'plasticWhite', 'fairCream', 'brass'] as const);
        mesh.roundedBox(grain, [-0.27, 0, -0.2], [0.27, 0.35, 0.18], 0.015, 1);
        mesh.box(grain, [-0.21, 0.35, -0.16], [0.21, hood, 0.14], ['bottom']);
        const ajar = random.chance(0.15);
        if (ajar) mesh.orientedBox('glass', [0.2, 1.0, 0.2], [0.26, 0.9, 0.005], [0, -0.9, 0]);
        else mesh.box('glass', [-0.13, 0.55, 0.14], [0.13, 1.45, 0.145], ['n']);
        mesh.box('metalDark', [-0.13, 0.55, 0.0], [0.13, 1.45, 0.005], ['s']);
        const swing = random.chance(0.4) ? 0 : random.range(-0.2, 0.2);
        if (swing !== 0) context.addEmitter('clock', [0, 1.2, 0.1]);
        const bob = random.pick(['brass', 'brass', 'chrome'] as const);
        mesh.tube('brass', [0, 1.4, 0.06], [Math.sin(swing) * 0.55, 1.4 - Math.cos(swing) * 0.55, 0.06], 0.006, 4);
        mesh.sphere(bob, [Math.sin(swing) * 0.6, 1.4 - Math.cos(swing) * 0.6, 0.06], 0.06, 10);
        if (random.chance(0.5))
            for (const x of [-0.07, 0.07]) {
                mesh.tube('chrome', [x, 1.2, 0.04], [x, 0.9 - random.range(0, 0.2), 0.04], 0.004, 4);
                mesh.cylinder('brass', [x, 0.04], 0.025, [0.7, 0.9], { segments: 6 });
            }
        mesh.roundedBox(grain, [-0.26, hood, -0.19], [0.26, hood + 0.6, 0.17], 0.015, 1);
        const crown = random.integer(0, 2);
        const roof = hood + 0.6;
        if (crown === 0)
            mesh.extrudeSide(
                grain,
                [
                    [-0.19, roof],
                    [0.17, roof],
                    [-0.01, roof + 0.17],
                ],
                [-0.28, 0.28],
                0.01,
            );
        else if (crown === 1) mesh.roundedBox(grain, [-0.29, roof, -0.22], [0.29, roof + 0.05, 0.2], 0.01, 1);
        else mesh.ellipsoid(grain, [0, roof, -0.01], [0.27, 0.14, 0.2], [0, 1, 0], 0, 8);
        mesh.withFrame(
            { position: [0, 0.17], turns: 0, pose: { pitch: Math.PI / 2 } },
            () => {
                mesh.cylinder(face, [0, 0], 0.17, [0, 0.008], { segments: 18 });
                mesh.torus('brass', [0, 0.008, 0], 0.17, 0.012, { axis: 'y' });
                if (random.chance(0.12)) return;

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
            hood + 0.3,
        );
        context.withDetail('clockMouldings', () => {
            mesh.roundedBox(grain, [-0.3, 0, -0.22], [0.3, 0.07, 0.2], 0.01, 1);
            mesh.roundedBox(grain, [-0.23, 0.35, -0.18], [0.23, 0.39, 0.16], 0.008, 1);
            mesh.roundedBox(grain, [-0.23, hood - 0.04, -0.18], [0.23, hood, 0.16], 0.008, 1);
            mesh.box(grain, [-0.165, 0.52, 0.14], [-0.13, 1.48, 0.155]);
            mesh.box(grain, [0.13, 0.52, 0.14], [0.165, 1.48, 0.155]);
            mesh.box(grain, [-0.13, 1.45, 0.14], [0.13, 1.48, 0.155]);
            mesh.box(grain, [-0.13, 0.52, 0.14], [0.13, 0.55, 0.155]);
            mesh.sphere('brass', [0.147, 1.0, 0.16], 0.01, 6);
            for (const side of [-1, 1]) {
                const x = side * 0.2;
                mesh.tube('brass', [x, hood + 0.06, 0.16], [x, hood + 0.54, 0.16], 0.014, 6);
                mesh.cylinder('brass', [x, 0.16], 0.022, [hood + 0.54, hood + 0.56], { segments: 6 });
                mesh.cylinder('brass', [x, 0.16], 0.022, [hood + 0.04, hood + 0.06], { segments: 6 });
            }
            const apex = crown === 0 ? roof + 0.17 : crown === 1 ? roof + 0.05 : roof + 0.14;
            mesh.tube(
                'brass',
                [crown === 0 ? -0.01 : 0, apex - 0.01, 0],
                [crown === 0 ? -0.01 : 0, apex + 0.03, 0],
                0.005,
                4,
            );
            mesh.sphere('brass', [crown === 0 ? -0.01 : 0, apex + 0.045, 0], 0.02, 6);
        });
        context.withDetail(
            'clockDial',
            () =>
                mesh.withFrame(
                    { position: [0, 0.17], turns: 0, pose: { pitch: Math.PI / 2 } },
                    () => {
                        for (let tick = 0; tick < 12; tick++) {
                            const angle = (tick / 12) * Math.PI * 2;
                            mesh.orientedBox(
                                'metalDark',
                                [Math.sin(angle) * 0.14, 0.01, -Math.cos(angle) * 0.14],
                                [tick % 3 === 0 ? 0.014 : 0.008, 0.003, tick % 3 === 0 ? 0.03 : 0.02],
                                [0, -angle, 0],
                            );
                        }
                        mesh.cylinder('brass', [0, 0], 0.012, [0.008, 0.016], { segments: 6 });
                    },
                    hood + 0.3,
                ),
            true,
        );
        context.addBoxCollider({ x0: -0.28, z0: -0.21, x1: 0.28, z1: 0.19 });
    });

/**
 * An upright piano, its lid raised or shut over the keys, a stool in front of it: round or a bench, the
 * two of them 1.25 deep about the origin. A shut one has a top to stand things on.
 */
export const addUprightPiano = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () =>
        context.withFrame({ position: [0, -0.27], turns: 0 }, () => {
            const { mesh, random } = context;
            const body = wood ?? random.pick(['rubber', 'rubber', 'woodPanel', 'teak'] as const);
            const high = random.range(1.12, 1.32);
            const closed = random.chance(0.35);
            const keysShut = random.chance(0.3);
            mesh.box(body, [-0.75, 0, -0.32], [0.75, high, 0.0], ['bottom']);
            mesh.roundedBox(body, [-0.77, high - 0.02, -0.34], [0.77, high + 0.02, 0.02], 0.01, 1);
            mesh.box(body, [-0.75, 0.0, 0.0], [0.75, 0.62, 0.08], ['bottom']);
            if (keysShut) mesh.box(body, [-0.7, 0.7, 0.0], [0.7, 0.76, 0.22]);
            else {
                mesh.box('plasticWhite', [-0.68, 0.7, 0.0], [0.68, 0.74, 0.22]);
                const missing = random.integer(0, 35);
                for (let key = 0; key < 36; key++) {
                    if ([1, 5].includes(key % 7)) continue;
                    const x = -0.66 + key * 0.0375;
                    mesh.box('rubber', [x - 0.008, 0.74, 0.08], [x + 0.008, key === missing ? 0.745 : 0.76, 0.2]);
                }
            }
            for (const side of [-1, 1]) {
                mesh.box(body, [side * 0.75 - 0.04, 0.62, -0.02], [side * 0.75 + 0.04, 0.8, 0.26]);
                mesh.box(body, [side * 0.7 - 0.03, 0, 0.2], [side * 0.7 + 0.03, 0.62, 0.26]);
            }
            mesh.box(body, [-0.75, 0.62, 0.0], [0.75, 0.7, 0.06]);
            if (closed) mesh.box(body, [-0.75, 0.8, -0.02], [0.75, high - 0.02, 0.02]);
            else {
                mesh.orientedBox(body, [0, 0.98, 0.02], [1.46, 0.5, 0.03], [-0.1, 0, 0]);
                if (random.chance(0.6))
                    mesh.orientedBox('plasticWhite', [0.1, 0.95, 0.06], [0.32, 0.24, 0.006], [-0.12, 0, 0]);
            }
            const bench = random.chance(0.4);
            const [stoolX, stoolZ] = [random.range(-0.1, 0.1), random.range(-0.02, 0.02)];
            const cushion = random.pick(['velvet', 'fabricDark', 'fabric', 'damask'] as const);
            if (bench) {
                mesh.roundedBox(
                    cushion,
                    [stoolX - 0.4, 0.44, 0.55 + stoolZ],
                    [stoolX + 0.4, 0.5, 0.85 + stoolZ],
                    0.02,
                    1,
                );
                for (const [x, z] of corners(0.36, 0.12))
                    mesh.box(
                        body,
                        [stoolX + x - 0.02, 0, 0.7 + stoolZ + z - 0.02],
                        [stoolX + x + 0.02, 0.44, 0.7 + stoolZ + z + 0.02],
                    );
                context.addBoxCollider({ x0: stoolX - 0.42, z0: 0.53 + stoolZ, x1: stoolX + 0.42, z1: 0.87 + stoolZ });
                context.addSurface(rectOf(stoolX - 0.38, 0.57 + stoolZ, stoolX + 0.38, 0.83 + stoolZ), 0.5, 'seat');
            } else {
                mesh.cylinder(cushion, [stoolX, 0.7 + stoolZ], 0.17, [0.44, 0.5], { segments: 10 });
                for (const [x, z] of corners(0.1, 0.1))
                    mesh.tube(
                        body,
                        [stoolX + x * 0.6, 0.44, 0.7 + stoolZ + z * 0.6],
                        [stoolX + x * 1.5, 0, 0.7 + stoolZ + z * 1.5],
                        0.016,
                        4,
                    );
                context.addBoxCollider({ x0: stoolX - 0.3, z0: 0.53 + stoolZ, x1: stoolX + 0.3, z1: 0.87 + stoolZ });
                context.addSurface(rectOf(stoolX - 0.13, 0.57 + stoolZ, stoolX + 0.13, 0.83 + stoolZ), 0.5, 'seat');
            }
            context.withDetail('pianoFittings', () => {
                mesh.roundedBox(body, [-0.6, 0.1, 0.08], [0.6, 0.55, 0.09], 0.004, 1);
                mesh.roundedBox(body, [-0.55, 0.14, 0.09], [0.55, 0.51, 0.097], 0.004, 1);
                mesh.roundedBox(body, [-0.77, 0, -0.34], [0.77, 0.06, 0.1], 0.008, 1);
                for (const x of [-0.07, 0.07]) {
                    mesh.box('brass', [x - 0.025, 0.02, 0.1], [x + 0.025, 0.028, 0.22]);
                    mesh.tube('brass', [x, 0.028, 0.1], [x, 0.46, 0.1], 0.005, 4);
                }
                mesh.tube('brass', [-0.7, 0.745, 0.0], [0.7, 0.745, 0.0], 0.005, 4);
                if (bench)
                    for (const z of [-0.12, 0.12])
                        mesh.tube(
                            body,
                            [stoolX - 0.36, 0.16, 0.7 + stoolZ + z],
                            [stoolX + 0.36, 0.16, 0.7 + stoolZ + z],
                            0.01,
                            5,
                        );
                else {
                    mesh.torus(cushion, [stoolX, 0.5, 0.7 + stoolZ], 0.17, 0.008, { axis: 'y' });
                    mesh.torus(body, [stoolX, 0.2, 0.7 + stoolZ], 0.11, 0.007, { axis: 'y' });
                }
            });
            if (!keysShut)
                context.withDetail(
                    'pianoKeyGaps',
                    () => {
                        for (let key = 1; key < 36; key++)
                            mesh.box(
                                'rubber',
                                [-0.66 + key * 0.0375 - 0.0195, 0.74, 0.0],
                                [-0.66 + key * 0.0375 - 0.0185, 0.742, 0.22],
                            );
                    },
                    true,
                );
            if (closed) context.addSurface(rectOf(-0.68, -0.3, 0.68, -0.04), high + 0.02, 'shelf');
            context.addBoxCollider({ x0: -0.78, z0: -0.34, x1: 0.78, z1: 0.26 });
        }),
    );

/** A tall wardrobe: double doors, one narrow door, sliding doors or a mirrored one; a door ajar on darkness and empty hangers. */
export const addWardrobe = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const fixed = isFixed(context);
        const kinds = ['double', 'double', 'single', 'mirrored', 'sliding'] as const;
        const [drawn, grained] = [
            random.pick(kinds),
            random.pick(['woodPanel', 'woodPanel', 'teak', 'birch'] as const),
        ];
        const kind = fixed ? 'double' : drawn;
        const grain = wood ?? (fixed ? 'woodPanel' : grained);
        const hx = kind === 'single' ? 0.4 : 0.55;
        const height = fixed ? 2.0 : random.range(1.85, 2.15);
        const plinth = fixed || random.chance(0.6);
        mesh.box(grain, [-hx, 0.08, -0.3], [hx, height, 0.28], ['bottom', 's']);
        mesh.roundedBox(grain, [-hx - 0.03, height, -0.32], [hx + 0.03, height + 0.1, 0.31], 0.015, 1);
        if (plinth) mesh.roundedBox(grain, [-hx - 0.01, 0, -0.3], [hx + 0.01, 0.1, 0.3], 0.01, 1);
        else
            for (const [x, z] of corners(hx - 0.04, 0.26))
                mesh.box(grain, [x - 0.03, 0, z - 0.03], [x + 0.03, 0.09, z + 0.03]);
        if (!fixed && random.chance(0.4))
            mesh.roundedBox(grain, [-hx - 0.05, height + 0.1, -0.34], [hx + 0.05, height + 0.14, 0.33], 0.01, 1);
        mesh.box('rubber', [-hx + 0.02, 0.1, 0.25], [hx - 0.02, height - 0.02, 0.27], ['n']);
        context.withDetail('wardrobeMouldings', () => {
            mesh.tube(grain, [-hx - 0.02, height + 0.065, 0.315], [hx + 0.02, height + 0.065, 0.315], 0.012, 6);
            mesh.tube(grain, [-hx - 0.02, height - 0.012, 0.3], [hx + 0.02, height - 0.012, 0.3], 0.01, 5);
            if (plinth) mesh.tube(grain, [-hx - 0.01, 0.105, 0.305], [hx + 0.01, 0.105, 0.305], 0.009, 5);
            else mesh.box(grain, [-hx + 0.01, 0.04, 0.24], [hx - 0.01, 0.1, 0.27]);
            for (const side of [-1, 1]) {
                const x = side * hx;
                mesh.roundedBox(grain, [x, 0.25, -0.22], [x + side * 0.008, height - 0.15, 0.22], 0.003, 1);
                mesh.roundedBox(grain, [x, 0.33, -0.17], [x + side * 0.014, height - 0.23, 0.17], 0.003, 1);
            }
        });
        context.withDetail(
            'wardrobeDentils',
            () => {
                for (let x = -hx + 0.02; x < hx - 0.01; x += 0.09)
                    mesh.box(grain, [x, height - 0.04, 0.3], [x + 0.022, height - 0.006, 0.322]);
            },
            true,
        );
        const open = random.chance(0.7);
        const knob = random.pick(['brass', 'brass', 'chrome', 'metalDark'] as const);
        if (kind === 'sliding') {
            mesh.box(grain, [-hx + 0.01, 0.1, 0.27], [0.03, height - 0.02, 0.29]);
            mesh.box(grain, [-0.03, 0.1, 0.29], [hx - 0.01, height - 0.02, 0.31]);
            mesh.box(knob, [-0.1, 1.0, 0.29], [-0.08, 1.2, 0.3]);
            mesh.box(knob, [0.08, 1.0, 0.31], [0.1, 1.2, 0.32]);
            context.withDetail('wardrobeTracks', () => {
                for (const y of [0.08, height - 0.02])
                    mesh.box('metalDark', [-hx + 0.01, y, 0.26], [hx - 0.01, y + 0.02, 0.32]);
            });
        } else {
            const doors: [number, number][] =
                kind === 'single'
                    ? [[-hx + 0.005, hx - 0.01]]
                    : [
                          [-hx + 0.005, -0.005],
                          [0.005, hx - 0.005],
                      ];
            doors.forEach(([x0, x1], index) => {
                const hung = index === 0 && open;
                if (hung) {
                    const rail = kind === 'single' ? hx - 0.02 : 0;
                    mesh.tube('chrome', [x0, height - 0.2, 0.0], [rail, height - 0.2, 0.0], 0.01, 5);
                    for (let hanger = random.integer(0, 3); hanger > 0; hanger--) {
                        const x = random.range(x0 + 0.1, kind === 'single' ? hx - 0.1 : -0.08);
                        mesh.torus('chrome', [x, height - 0.21, 0], 0.02, 0.004, { axis: 'x', arc: Math.PI });
                        if (random.chance(0.4))
                            mesh.orientedBox(
                                random.pick(['fabricDark', 'velvet', 'fabric', 'damask'] as const),
                                [x, height - 0.65, 0],
                                [0.04, 0.8, 0.4],
                                [0.1, 0, 0],
                            );
                        else mesh.orientedBox('chrome', [x, height - 0.3, 0], [0.006, 0.006, 0.38], [0.25, 0, 0]);
                    }
                    const swing = random.range(-1.6, -0.5);
                    mesh.withFrame({ position: [x0, 0.3], turns: 0, pose: { yaw: swing } }, () => {
                        mesh.box(grain, [0, 0.1, -0.015], [x1 - x0, height - 0.02, 0.015]);
                        if (kind === 'mirrored')
                            mesh.box('chrome', [0.04, 0.3, 0.015], [x1 - x0 - 0.04, height - 0.3, 0.02]);
                        else drawDoorPanels(mesh, grain, [0, x1 - x0], [0.1, height - 0.02], 0.015);
                        context.withDetail(
                            'wardrobeHingeSwung',
                            () => {
                                for (const y of [0.25, 1.05, height - 0.25])
                                    mesh.box(knob, [-0.006, y, -0.02], [0.006, y + 0.07, 0.02]);
                            },
                            true,
                        );
                    });
                } else {
                    mesh.box(grain, [x0, 0.1, 0.27], [x1, height - 0.02, 0.3]);
                    if (kind === 'mirrored') {
                        mesh.box('chrome', [x0 + 0.04, 0.3, 0.3], [x1 - 0.04, height - 0.3, 0.304]);
                        mesh.box(grain, [x0 + 0.02, 0.28, 0.3], [x0 + 0.04, height - 0.28, 0.31]);
                        mesh.box(grain, [x1 - 0.04, 0.28, 0.3], [x1 - 0.02, height - 0.28, 0.31]);
                        mesh.box(grain, [x0 + 0.02, 0.28, 0.3], [x1 - 0.02, 0.3, 0.31]);
                        mesh.box(grain, [x0 + 0.02, height - 0.3, 0.3], [x1 - 0.02, height - 0.28, 0.31]);
                    } else drawDoorPanels(mesh, grain, [x0, x1], [0.1, height - 0.02], 0.3);
                    const side = doors.length === 1 ? hx - 0.1 : index === 0 ? -0.06 : 0.06;
                    mesh.box(knob, [side - 0.01, 1.0, 0.3], [side + 0.01, 1.15, 0.32]);
                    context.withDetail('wardrobeFittings', () => {
                        mesh.roundedBox(knob, [side - 0.022, 0.97, 0.3], [side + 0.022, 1.18, 0.304], 0.004, 1);
                        const hinge = index === 0 ? x0 + 0.004 : x1 - 0.004;
                        for (const y of [0.25, 1.05, height - 0.25])
                            mesh.box(knob, [hinge - 0.006, y, 0.3], [hinge + 0.006, y + 0.07, 0.307]);
                        if (index === doors.length - 1) {
                            mesh.box(knob, [side - 0.012, 0.88, 0.3], [side + 0.012, 0.94, 0.3035]);
                            mesh.box('metalDark', [side - 0.003, 0.89, 0.3035], [side + 0.003, 0.93, 0.305]);
                        }
                    });
                }
            });
        }
        context.addBoxCollider({ x0: -hx - 0.03, z0: -0.32, x1: hx + 0.03, z1: 0.31 });
    });

/** The two posts a standing mirror swings between, or the easel it leans on. */
const drawMirrorSupports = (
    context: ChunkContext,
    frame: MaterialKey,
    high: number,
    wide: number,
    posts: boolean,
): void => {
    const { mesh } = context;
    if (posts)
        for (const side of [-1, 1]) {
            const x = side * (wide / 2 + 0.06);
            mesh.tube(frame, [x, 0.02, 0], [x, high + 0.4, 0], 0.025, 6);
            mesh.box(frame, [x - 0.03, 0, -0.25], [x + 0.03, 0.04, 0.25]);
            context.withDetail('mirrorPost', () => {
                mesh.sphere(frame, [x, high + 0.43, 0], 0.035, 8);
                mesh.torus(frame, [x, high + 0.36, 0], 0.03, 0.007, { axis: 'y' });
                for (const z of [-0.25, 0.25]) mesh.sphere(frame, [x, 0.02, z], 0.03, 6);
            });
        }
    else {
        for (const side of [-1, 1])
            mesh.orientedBox(
                frame,
                [side * (wide / 2 - 0.02), high / 2 + 0.2, -0.2],
                [0.04, high + 0.5, 0.04],
                [0.3, 0, 0],
                0.01,
            );
        mesh.tube(frame, [-wide / 2, 0.9, -0.4], [wide / 2, 0.9, -0.4], 0.015, 5);
    }
};

/** The raised edge, crest and ledge of a standing mirror's frame. */
const drawMirrorMouldings = (mesh: ChunkContext['mesh'], frame: MaterialKey, half: number, high: number): void => {
    mesh.box(frame, [-half, 0, 0.01], [-half + 0.02, high, 0.024]);
    mesh.box(frame, [half - 0.02, 0, 0.01], [half, high, 0.024]);
    mesh.box(frame, [-half, high - 0.02, 0.01], [half, high, 0.024]);
    mesh.box(frame, [-half, 0, 0.01], [half, 0.02, 0.024]);
    mesh.roundedBox(frame, [-0.14, high + 0.03, -0.02], [0.14, high + 0.07, 0.02], 0.01, 1);
    mesh.sphere(frame, [0, high + 0.09, 0], 0.025, 6);
    mesh.box(frame, [-half - 0.03, -0.05, -0.01], [half + 0.03, -0.03, 0.07]);
};

/** A full-length mirror swung between two posts on splayed feet, or leaned on its own easel; sometimes cracked or draped. */
export const addStandingMirror = (context: ChunkContext, placement: PropPlacement, tilt?: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lean = tilt ?? random.range(0.04, 0.2);
        const frame = random.pick(['woodPanel', 'woodPanel', 'teak', 'brass', 'chrome', 'birch'] as const);
        const [high, wide] = [random.range(1.05, 1.4), random.range(0.5, 0.64)];
        const posts = random.chance(0.65);
        drawMirrorSupports(context, frame, high, wide, posts);
        const half = wide / 2;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: -lean } },
            () => {
                mesh.box('chrome', [-half, 0, -0.01], [half, high, 0.01]);
                mesh.box(frame, [-half - 0.03, -0.03, -0.02], [-half, high + 0.03, 0.02]);
                mesh.box(frame, [half, -0.03, -0.02], [half + 0.03, high + 0.03, 0.02]);
                mesh.box(frame, [-half, high, -0.02], [half, high + 0.03, 0.02]);
                mesh.box(frame, [-half, -0.03, -0.02], [half, 0, 0.02]);
                context.withDetail('mirrorMouldings', () => {
                    drawMirrorMouldings(mesh, frame, half, high);
                });
                if (random.chance(0.18)) {
                    const [x, y] = [random.range(-half * 0.6, half * 0.6), random.range(0.3, high - 0.3)];
                    mesh.orientedBox(
                        'metalDark',
                        [x, y, 0.012],
                        [0.004, random.range(0.3, 0.6), 0.002],
                        [0, 0, random.range(-0.6, 0.6)],
                    );
                    mesh.orientedBox(
                        'metalDark',
                        [x, y, 0.012],
                        [0.004, random.range(0.15, 0.3), 0.002],
                        [0, 0, random.range(0.6, 1.2)],
                    );
                } else if (random.chance(0.15))
                    mesh.orientedBox(
                        random.pick(['linen', 'fabric', 'fabricDark'] as const),
                        [0, high - 0.15, 0.02],
                        [half * 2 + 0.04, 0.6, 0.03],
                        [0.04, 0, 0],
                    );
            },
            0.35,
        );
        context.addBoxCollider({ x0: -0.4, z0: -0.26, x1: 0.4, z1: 0.26 });
    });

/** The bezel, dial slots, vents, knobs and feet of a television. */
const drawTelevisionFittings = (mesh: ChunkContext['mesh'], lift: number, top: number, isConsole: boolean): void => {
    mesh.box('metalDark', [-0.285, lift + 0.055, 0.2], [0.155, lift + 0.07, 0.212]);
    mesh.box('metalDark', [-0.285, top - 0.07, 0.2], [0.155, top - 0.055, 0.212]);
    mesh.box('metalDark', [-0.285, lift + 0.055, 0.2], [-0.27, top - 0.055, 0.212]);
    mesh.box('metalDark', [0.14, lift + 0.055, 0.2], [0.155, top - 0.055, 0.212]);
    for (let slot = 0; slot < 6; slot++)
        mesh.box('darkPaint', [0.18, lift + 0.06 + slot * 0.017, 0.205], [0.29, lift + 0.066 + slot * 0.017, 0.209]);
    mesh.box('brass', [-0.04, lift + 0.01, 0.2], [0.04, lift + 0.028, 0.206]);
    for (let slot = 0; slot < 7; slot++)
        mesh.box('darkPaint', [-0.25 + slot * 0.04, top, -0.2], [-0.23 + slot * 0.04, top + 0.003, -0.04]);
    mesh.sphere('signalRed', [0.235, top - 0.05, 0.208], 0.006, 4);
    if (isConsole) {
        for (const x of [-0.04, 0.04]) mesh.sphere('brass', [x, 0.27, 0.215], 0.014, 6);
        mesh.box('woodPanel', [-0.01, 0.1, 0.2], [0.01, 0.44, 0.208]);
    } else {
        for (const [x, z] of corners(0.26, 0.17)) mesh.sphere('rubber', [x, 0.014, z], 0.018, 5);
        mesh.tube('metalDark', [-0.2, 0.2, -0.12], [0.2, 0.2, -0.12], 0.008, 4);
        mesh.tube('metalDark', [-0.2, 0.2, 0.12], [0.2, 0.2, 0.12], 0.008, 4);
    }
};

/**
 * A television in a wooden or plastic case, on splayed legs or a cabinet, showing a blue screen or nothing at
 * all. One left on may be playing (`design/samples.ts`).
 */
export const addTelevision = (context: ChunkContext, placement: PropPlacement, isOn: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const case_ = random.pick(['woodPanel', 'woodPanel', 'teak', 'plasticBeige', 'plasticWhite'] as const);
        const console = random.chance(0.35);
        const aerial = random.chance(0.5);
        if (console) {
            mesh.roundedBox('woodPanel', [-0.34, 0.04, -0.24], [0.34, 0.5, 0.2], 0.02, 1);
            mesh.box('darkPaint', [-0.3, 0.1, 0.2], [-0.02, 0.44, 0.205]);
            mesh.box('darkPaint', [0.02, 0.1, 0.2], [0.3, 0.44, 0.205]);
            for (const [x, z] of corners(0.28, 0.16))
                mesh.box('woodPanel', [x - 0.02, 0, z - 0.02], [x + 0.02, 0.04, z + 0.02]);
        } else
            for (const [x, z] of corners(0.26, 0.17))
                mesh.tube('metalDark', [x, 0, z], [x * 0.8, 0.42, z * 0.7], 0.012, 5);
        const top = 0.9 + (console ? 0.08 : 0);
        const lift = console ? 0.5 : 0.42;
        mesh.roundedBox(case_, [-0.34, lift, -0.24], [0.34, top, 0.2], 0.04, 2);
        mesh.roundedBox('plasticBeige', [-0.3, lift + 0.04, 0.15], [0.17, top - 0.04, 0.205], 0.03, 1);
        if (isOn) {
            addGlow(
                context,
                'screenGlow',
                { behavior: steadyLight, lightPosition: [0, (lift + top) / 2, 0.6], candela: 1.5 },
                (slot) => mesh.roundedBox(slot, [-0.27, lift + 0.07, 0.19], [0.14, top - 0.07, 0.215], 0.04, 1),
            );
            context.addEmitter('television', [0, (lift + top) / 2, 0.2]);
        } else mesh.roundedBox('screen', [-0.27, lift + 0.07, 0.19], [0.14, top - 0.07, 0.215], 0.04, 1);
        for (const y of [top - 0.16, top - 0.28])
            mesh.cylinder('metalDark', [0.24, 0.2], 0.025, [y, y + 0.02], { segments: 8 });
        if (aerial) {
            mesh.tube('chrome', [-0.05, top, -0.05], [random.range(-0.35, -0.15), top + 0.35, -0.1], 0.004, 4);
            mesh.tube('chrome', [0.05, top, -0.05], [random.range(0.15, 0.35), top + 0.35, -0.1], 0.004, 4);
        } else context.addSurface(rectOf(-0.3, -0.2, 0.3, 0.14), top, 'shelf');
        context.withDetail('televisionFittings', () => {
            drawTelevisionFittings(mesh, lift, top, console);
        });
        context.addBoxCollider({ x0: -0.36, z0: -0.25, x1: 0.36, z1: 0.22 });
    });

/**
 * A little table with a telephone on it, its receiver off the hook and hanging on its cord, or put back. A red one
 * is lit from within, unless it is a `plain` one, in cream.
 */
export const addTelephoneTable = (
    context: ChunkContext,
    placement: PropPlacement,
    { plain = false }: { plain?: boolean } = {},
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('telephone', [0, 0.8, 0]);
        const wood = random.pick(['teak', 'teak', 'woodPanel', 'birch', 'metalDark'] as const);
        const side = random.pick([-1, 1] as const);
        const picked = random.pick(['rubber', 'plasticWhite', 'plasticBeige', 'signalRed'] as const);
        const phone = plain && picked === 'signalRed' ? 'plasticBeige' : picked;
        const pedestal = random.chance(0.35);
        if (pedestal) {
            mesh.cylinder(wood, [0, 0], 0.03, [0, 0.68], { segments: 6 });
            mesh.cylinder(wood, [0, 0], 0.16, [0, 0.03], { segments: 10 });
        } else
            for (const [x, z] of corners(0.18, 0.13))
                mesh.box(wood, [x - 0.018, 0, z - 0.018], [x + 0.018, 0.68, z + 0.018]);
        mesh.roundedBox(wood, [-0.22, 0.68, -0.17], [0.22, 0.71, 0.17], 0.01, 1);
        mesh.roundedBox(wood, [-0.2, 0.2, -0.15], [0.2, 0.22, 0.15], 0.005, 1);
        const x = side * 0.07;
        mesh.roundedBox(phone, [x - 0.09, 0.71, -0.09], [x + 0.09, 0.78, 0.09], 0.025, 2);
        mesh.cylinder('plasticWhite', [x, 0.04], 0.05, [0.78, 0.785], { segments: 12 });
        if (random.chance(0.7)) {
            // The receiver off the hook, hanging by its cord.
            mesh.tube('rubber', [side * 0.16, 0.72, 0.0], [side * 0.25, 0.5, 0.1], 0.005, 4);
            mesh.tube('rubber', [side * 0.25, 0.5, 0.1], [side * 0.24, 0.32, 0.12], 0.005, 4);
            mesh.orientedBox(phone, [side * 0.24, 0.24, 0.12], [0.04, 0.2, 0.05], [0, 0, 0.15 * side], 0.015);
        } else mesh.roundedBox(phone, [x - 0.08, 0.78, -0.03], [x + 0.08, 0.81, 0.03], 0.012, 1);
        context.withDetail('telephoneTableFittings', () => {
            if (pedestal) {
                mesh.torus(wood, [0, 0.4, 0], 0.036, 0.009, { axis: 'y' });
                mesh.torus(wood, [0, 0.04, 0], 0.15, 0.008, { axis: 'y' });
            } else {
                for (const z of [-0.13, 0.13]) mesh.box(wood, [-0.162, 0.6, z - 0.012], [0.162, 0.67, z + 0.012]);
                for (const legX of [-0.18, 0.18])
                    mesh.box(wood, [legX - 0.012, 0.6, -0.13], [legX + 0.012, 0.67, 0.13]);
                mesh.roundedBox(wood, [-0.12, 0.61, 0.13], [0.12, 0.665, 0.14], 0.004, 1);
                mesh.sphere('brass', [0, 0.637, 0.15], 0.01, 5);
                for (const z of [-0.13, 0.13]) mesh.tube(wood, [-0.18, 0.12, z], [0.18, 0.12, z], 0.008, 4);
            }
            for (const prong of [-0.06, 0.06])
                mesh.box('metalDark', [x + prong - 0.006, 0.78, -0.01], [x + prong + 0.006, 0.8, 0.01]);
        });
        context.withDetail(
            'telephoneDial',
            () => {
                for (let hole = 0; hole < 10; hole++) {
                    const angle = 0.5 + (hole / 10) * Math.PI * 1.6;
                    mesh.cylinder(
                        'darkPaint',
                        [x + Math.cos(angle) * 0.035, 0.04 + Math.sin(angle) * 0.035],
                        0.006,
                        [0.785, 0.787],
                        { segments: 5 },
                    );
                }
                mesh.cylinder('chrome', [x, 0.04], 0.012, [0.785, 0.789], { segments: 6 });
            },
            true,
        );
        context.addBoxCollider({ x0: -0.23, z0: -0.18, x1: 0.23, z1: 0.18 });
        context.addSurface(side > 0 ? rectOf(-0.2, -0.14, -0.04, 0.14) : rectOf(0.04, -0.14, 0.2, 0.14), 0.71, 'table');
        context.addSurface(rectOf(-0.18, -0.13, 0.18, 0.13), 0.22, 'shelf');
    });

/** The bars, rings, floor and perch of a birdcage. */
const drawBirdcageBars = (
    mesh: ChunkContext['mesh'],
    metal: MaterialKey,
    cx: number,
    top: number,
    bars: number,
    square: boolean,
    radius: number,
): void => {
    for (let bar = 0; bar < bars; bar++) {
        const angle = (bar / bars) * Math.PI * 2;
        const [dx, dz] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
        mesh.tube(metal, [cx + dx, top - 0.55, dz], [cx + dx, top - 0.22, dz], 0.003, 3);
        mesh.tube(
            metal,
            [cx + dx, top - 0.22, dz],
            [cx + dx * (square ? 1 : 0.3), top - (square ? 0.2 : 0.09), dz * (square ? 1 : 0.3)],
            0.003,
            3,
        );
    }
    for (const y of [top - 0.55, top - 0.4, top - 0.22]) mesh.torus(metal, [cx, y, 0], radius, 0.005, { axis: 'y' });
    mesh.cylinder(metal, [cx, 0], radius + 0.01, [top - 0.58, top - 0.55], { segments: 14 });
    mesh.tube(metal, [cx - 0.12, top - 0.42, 0], [cx + 0.12, top - 0.42, 0], 0.004, 4);
};

/** The door, feeder, finial and stand rings of a birdcage. */
const drawBirdcageFittings = (
    mesh: ChunkContext['mesh'],
    metal: MaterialKey,
    cx: number,
    top: number,
    radius: number,
    stand: number,
): void => {
    mesh.torus(metal, [cx, top - 0.02, 0], 0.028, 0.005, { axis: 'x' });
    for (const [from, to] of [
        [-0.05, 0.05],
        [0.05, 0.05],
    ] as const)
        mesh.tube(metal, [cx + from, top - 0.5, radius], [cx + to, top - 0.28, radius], 0.004, 4);
    mesh.tube(metal, [cx - 0.05, top - 0.28, radius], [cx + 0.05, top - 0.28, radius], 0.004, 4);
    mesh.tube(metal, [cx - 0.05, top - 0.5, radius], [cx + 0.05, top - 0.5, radius], 0.004, 4);
    mesh.sphere(metal, [cx + 0.05, top - 0.4, radius + 0.006], 0.008, 5);
    mesh.torus(metal, [cx, top - 0.58, 0], radius + 0.012, 0.006, { axis: 'y' });
    mesh.cylinder('plasticWhite', [cx + 0.08, 0.06], 0.03, [top - 0.54, top - 0.49], { segments: 8 });
    mesh.sphere(metal, [0, stand + 0.02, 0], 0.02, 6);
    for (const y of [0.55, 1.05]) mesh.torus(metal, [0, y, 0], 0.02, 0.007, { axis: 'y' });
    for (const angle of [0.8, 2.4, 3.9, 5.5])
        mesh.sphere(metal, [cx + Math.cos(angle) * radius * 0.8, top - 0.6, Math.sin(angle) * radius * 0.8], 0.012, 5);
};

/** A birdcage hanging from a stand, domed or square, its door open, nothing in it, or a cloth thrown over it. */
export const addBirdcage = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () =>
        context.withFrame({ position: [-0.25, 0], turns: 0 }, () => {
            const { mesh, random } = context;
            const metal = random.pick(['brass', 'brass', 'chrome', 'metalDark', 'metalPaint'] as const);
            mesh.lathe(
                metal,
                [0, 0, 0],
                [
                    [0, 0],
                    [0.2, 0],
                    [0.04, 0.05],
                    [0, 0.05],
                ],
                12,
            );
            const stand = random.range(1.6, 1.95);
            mesh.tube(metal, [0, 0.05, 0], [0, stand, 0], 0.012, 6);
            mesh.torus(metal, [0.25, stand, 0], 0.25, 0.01, { axis: 'z', arc: Math.PI / 2, turn: Math.PI / 2 });
            const [cx, top] = [0.5, stand - 0.07];
            mesh.tube(metal, [cx, top, 0], [cx, top - 0.08, 0], 0.005, 4);
            const bars = random.integer(9, 16);
            const square = random.chance(0.35);
            const radius = random.range(0.14, 0.19);
            const covered = random.chance(0.15);
            drawBirdcageBars(mesh, metal, cx, top, bars, square, radius);
            if (covered)
                mesh.cylinder(
                    random.pick(['fabricDark', 'linen', 'velvet'] as const),
                    [cx, 0],
                    radius + 0.03,
                    [top - 0.58, top - 0.08],
                    {
                        topRadius: 0.05,
                        segments: 10,
                    },
                );
            context.withDetail('birdcageFittings', () => {
                drawBirdcageFittings(mesh, metal, cx, top, radius, stand);
            });
            context.addCircleCollider([0, 0], 0.2);
        }),
    );

/** A rocking chair, spindle- or slat-backed or cushioned, set rocking a little by nobody. */
export const addRockingChair = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const grain = wood ?? random.pick(['teak', 'teak', 'woodPanel', 'birch', 'plasticWhite'] as const);
        const back = random.pick(['spindle', 'spindle', 'slat', 'padded'] as const);
        const arms = random.chance(0.5);
        const cushion = random.chance(0.4)
            ? random.pick(['fabric', 'velvet', 'fabricDark', 'damask'] as const)
            : undefined;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: random.range(-0.08, 0.08) } },
            () => {
                for (const x of [-0.24, 0.24])
                    mesh.torus(grain, [x, 1.4, 0], 1.38, 0.018, { axis: 'x', arc: 0.6, turn: -Math.PI / 2 - 0.3 });
                for (const [x, z] of corners(0.22, 0.2))
                    mesh.box(grain, [x - 0.02, 0.03, z - 0.02], [x + 0.02, 0.44, z + 0.02]);
                mesh.roundedBox(grain, [-0.25, 0.42, -0.24], [0.25, 0.47, 0.24], 0.015, 1);
                if (cushion) drawCushion(mesh, cushion, [0, 0.488, 0], [0.44, 0.045, 0.4]);
                for (const x of [-0.22, 0.22])
                    mesh.orientedBox(grain, [x, 0.8, -0.27], [0.04, 0.75, 0.04], [-0.15, 0, 0]);
                mesh.orientedBox(grain, [0, 1.15, -0.32], [0.5, 0.08, 0.04], [-0.15, 0, 0], 0.01);
                if (back === 'spindle')
                    for (let spindle = -2; spindle <= 2; spindle++)
                        mesh.orientedBox(grain, [spindle * 0.07, 0.82, -0.275], [0.02, 0.66, 0.02], [-0.15, 0, 0]);
                else if (back === 'slat')
                    for (const y of [0.65, 0.83, 1.0])
                        mesh.orientedBox(grain, [0, y, -0.27 - (y - 0.8) * 0.15], [0.42, 0.1, 0.02], [-0.15, 0, 0]);
                else mesh.orientedBox(cushion ?? 'fabric', [0, 0.85, -0.265], [0.4, 0.55, 0.06], [-0.15, 0, 0], 0.025);
                if (arms) for (const x of [-0.25, 0.25]) mesh.tube(grain, [x, 0.66, -0.24], [x, 0.66, 0.2], 0.018, 5);
                if (arms) for (const x of [-0.25, 0.25]) mesh.tube(grain, [x, 0.46, 0.2], [x, 0.66, 0.2], 0.014, 4);
                context.withDetail('rockingChairFittings', () => {
                    for (const z of [-0.2, 0.2]) mesh.tube(grain, [-0.22, 0.2, z], [0.22, 0.2, z], 0.011, 5);
                    for (const x of [-0.22, 0.22]) mesh.tube(grain, [x, 0.22, -0.2], [x, 0.22, 0.2], 0.011, 5);
                    mesh.box(grain, [-0.23, 0.37, -0.22], [0.23, 0.42, 0.22]);
                    mesh.tube(grain, [-0.25, 0.472, 0.24], [0.25, 0.472, 0.24], 0.012, 5);
                    for (const x of [-0.22, 0.22]) mesh.sphere(grain, [x, 1.17, -0.326], 0.025, 6);
                    if (arms) for (const x of [-0.25, 0.25]) mesh.sphere(grain, [x, 0.66, 0.205], 0.022, 6);
                });
            },
            0,
        );
        context.addCircleCollider([0, 0], 0.4);
        context.addSeat([0, 0.47, 0.02]);
        context.addSurface(rectOf(-0.2, -0.18, 0.2, 0.2), cushion ? 0.5 : 0.47, 'seat');
    });

/** The padded torso of a dress form and the knob that caps its neck. */
const drawDressFormTorso = (mesh: ChunkContext['mesh'], cloth: MaterialKey, wood: MaterialKey, rise: number): void => {
    mesh.shapedLathe(
        cloth,
        [0, 0.8 + rise, 0],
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
        wood,
        [0, 1.54 + rise, 0],
        [
            [0, 0],
            [0.04, 0.01],
            [0.03, 0.06],
            [0, 0.07],
        ],
        8,
    );
};

/** Pins stuck in the cloth of a dress form. */
const drawDressFormPins = (context: ChunkContext, rise: number): void => {
    const { mesh } = context;
    const profile: Vec2[] = [
        [0.15, 0.02],
        [0.17, 0.12],
        [0.13, 0.32],
        [0.17, 0.5],
        [0.18, 0.6],
        [0.12, 0.68],
    ];
    const pins = context.random.integer(6, 10);
    for (let pin = 0; pin < pins; pin++) {
        const along = context.random.range(0.2, 0.66);
        const at = profile.findIndex(([, height]) => height >= along);
        const [r0, y0] = profile[Math.max(0, at - 1)];
        const [r1, y1] = profile[Math.max(1, at)];
        const radius = r0 + ((r1 - r0) * (along - y0)) / (y1 - y0 || 1);
        const angle = context.random.range(-1.1, 1.1);
        mesh.sphere(
            context.random.chance(0.5) ? 'chrome' : 'signalRed',
            [Math.sin(angle) * radius, 0.8 + rise + along, Math.cos(angle) * radius * 0.72 + 0.004],
            0.006,
            4,
        );
    }
};

/** A dressmaker's form: a headless padded torso on a turned pole and three feet, pinned, taped or half dressed. */
export const addDressForm = (context: ChunkContext, placement: PropPlacement, cover?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const cloth = cover ?? random.pick(['linen', 'linen', 'fabric', 'plasticBeige', 'velvet'] as const);
        const wood = random.pick(['teak', 'teak', 'woodPanel', 'metalDark', 'chrome'] as const);
        const rise = random.range(-0.15, 0.1);
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2 + random.range(0, 0.1);
            mesh.tube(wood, [0, 0.25, 0], [Math.cos(angle) * 0.28, 0.01, Math.sin(angle) * 0.28], 0.015, 5);
        }
        mesh.tube(wood, [0, 0.2, 0], [0, 0.85 + rise, 0], 0.016, 6);
        drawDressFormTorso(mesh, cloth, wood, rise);
        const finish = random.next();
        // A tape measure round the waist, a half-sewn pattern pinned on, or a skirt wire at the hips.
        if (finish < 0.25) mesh.torus('signOrange', [0, 1.12 + rise, 0], 0.15, 0.006, { axis: 'y' });
        else if (finish < 0.5)
            mesh.orientedBox(
                random.pick(['damask', 'fabric', 'fairCream'] as const),
                [0.02, 1.2 + rise, 0.12],
                [0.26, 0.4, 0.02],
                [0.1, 0.1, 0.05],
                0.01,
            );
        else if (finish < 0.65) mesh.torus('chrome', [0, 0.75 + rise, 0], 0.3, 0.005, { axis: 'y' });
        context.withDetail('dressFormFittings', () => {
            mesh.cylinder(wood, [0, 0], 0.04, [0.22, 0.3], { segments: 8 });
            mesh.torus(wood, [0, 0.8 + rise, 0], 0.15, 0.008, { axis: 'y' });
            mesh.torus(wood, [0, 0.55, 0], 0.022, 0.008, { axis: 'y' });
            mesh.roundedBox('brass', [0.016, 0.45, -0.02], [0.05, 0.5, 0.02], 0.006, 1);
            mesh.cylinder(wood, [0, 0], 0.03, [0.84 + rise, 0.88 + rise], { segments: 6 });
        });
        context.withDetail(
            'dressFormPins',
            () => {
                drawDressFormPins(context, rise);
            },
            true,
        );
        context.addCircleCollider([0, 0], 0.26);
    });

/** The feet, pole and hooks of a coat stand. */
const drawCoatStandFrame = (mesh: ChunkContext['mesh'], wood: MaterialKey, high: number, hooks: number): void => {
    for (let leg = 0; leg < 4; leg++) {
        const angle = (leg / 4) * Math.PI * 2 + Math.PI / 4;
        mesh.tube(wood, [0, 0.3, 0], [Math.cos(angle) * 0.3, 0.01, Math.sin(angle) * 0.3], 0.017, 5);
    }
    mesh.tube(wood, [0, 0, 0], [0, high, 0], 0.022, 6);
    mesh.sphere(wood, [0, high + 0.02, 0], 0.035, 8);
    for (let hook = 0; hook < hooks; hook++) {
        const angle = (hook / hooks) * Math.PI * 2;
        mesh.tube(wood, [0, high - 0.15, 0], [Math.cos(angle) * 0.16, high - 0.07, Math.sin(angle) * 0.16], 0.012, 5);
    }
};

/** The knobbed hook ends and turned collars of a coat stand. */
const drawCoatStandFittings = (mesh: ChunkContext['mesh'], wood: MaterialKey, high: number, hooks: number): void => {
    for (let hook = 0; hook < hooks; hook++) {
        const angle = (hook / hooks) * Math.PI * 2;
        mesh.sphere(wood, [Math.cos(angle) * 0.16, high - 0.07, Math.sin(angle) * 0.16], 0.018, 4);
    }
    mesh.cylinder(wood, [0, 0], 0.036, [high - 0.2, high - 0.13], { segments: 8 });
    mesh.cylinder(wood, [0, 0], 0.045, [0.24, 0.34], { segments: 8 });
    mesh.cylinder(wood, [0, 0], 0.034, [high - 0.03, high - 0.01], { segments: 6 });
    mesh.cylinder(wood, [0, 0], 0.03, [0.79, 0.81], { segments: 6 });
};

/** What somebody left on a coat stand: a coat and a hat of such a cloth or none, and perhaps an umbrella. */
const drawLeftOnCoatStand = (
    mesh: ChunkContext['mesh'],
    high: number,
    { coat, hat, umbrella }: { coat: MaterialKey | false; hat: MaterialKey | false; umbrella: boolean },
): void => {
    if (coat)
        mesh.shapedLathe(
            coat,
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
    if (hat) mesh.cylinder(hat, [-0.12, 0.09], 0.09, [high - 0.06, high + 0.03], { segments: 8, topRadius: 0.065 });
    if (!umbrella) return;

    // Hooked by its handle.
    mesh.tube('fabricDark', [-0.1, high - 0.1, -0.12], [-0.12, high - 0.9, -0.14], 0.012, 4);
    mesh.cylinder('fabricDark', [-0.12, -0.14], 0.05, [high - 1.0, high - 0.5], { segments: 6, topRadius: 0.02 });
};

/** The statue's coat on a coat stand, empty, caught by its loop on the first hook, its front turned away from the pole. */
const hangDreamerCoat = (mesh: ChunkContext['mesh'], high: number): void => {
    const [knob, collar]: Vec3[] = [
        [0.16, high - 0.07, 0],
        [0.165, high - 0.085, 0],
    ];
    mesh.withFrame({ position: [0, 0], turns: 1 }, () => {
        for (const side of [-1, 1])
            mesh.tube(
                dreamerCloth,
                [side * 0.02, collar[1] - 0.02, collar[0] + 0.004],
                [0, knob[1] + 0.016, knob[0]],
                0.004,
                4,
            );
        drawHangingCoat(mesh, [0, collar[1], collar[0]]);
    });
};

/**
 * A stand of coat hooks, bentwood or brass. What still hangs from it is `left`: whatever coat, hat or umbrella
 * somebody happened to leave, the coat the statue of the dreamer wears and nothing else, or nothing at all.
 */
export const addCoatStand = (
    context: ChunkContext,
    placement: PropPlacement,
    { left = 'anything' }: { left?: 'anything' | 'dreamerCoat' | 'nothing' } = {},
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['woodPanel', 'woodPanel', 'teak', 'brass', 'metalDark'] as const);
        const hooks = random.integer(3, 6);
        const high = random.range(1.7, 1.95);
        drawCoatStandFrame(mesh, wood, high, hooks);
        // Every stand draws the same numbers, whatever hangs from it, so the rest of its room stays the same.
        const coat = random.chance(0.7) && random.pick(['fabricDark', 'velvet', 'fabric', 'damask'] as const);
        const hat = random.chance(0.35) && random.pick(['fabricDark', 'woodPanel', 'rubber'] as const);
        const umbrella = random.chance(0.25);
        if (left === 'dreamerCoat') mesh.withoutHolding(() => hangDreamerCoat(mesh, high));
        else if (left === 'anything') drawLeftOnCoatStand(mesh, high, { coat, hat, umbrella });
        context.withDetail('coatStandFittings', () => {
            drawCoatStandFittings(mesh, wood, high, hooks);
        });
        context.addCircleCollider([0, 0], 0.3);
    });

/** One place at a table, `[x, side]` along it and to which side: a plate or none, a glass standing or knocked over. */
const layPlace = (
    context: ChunkContext,
    [x, side]: Vec2,
    china: MaterialKey,
    glass: MaterialKey,
    base: number,
): void => {
    const { mesh, random } = context;
    const setting = random.next();
    if (setting > 0.1) mesh.cylinder(china, [x, side * 0.3], 0.11, [base, base + 0.015], { segments: 14 });
    if (setting > 0.85)
        mesh.cylinder(china, [x + 0.02, side * 0.3], 0.07, [base + 0.015, base + 0.03], { segments: 10 });
    if (setting < 0.08)
        // A glass knocked over, rolled a little way.
        mesh.tube(glass, [x + 0.1, base + 0.025, side * 0.15], [x + 0.2, base + 0.025, side * 0.1], 0.03, 7);
    else if (setting < 0.9)
        mesh.cylinder(glass, [x + 0.15, side * 0.2], 0.03, [base, base + 0.12], { segments: 8, capped: false });
    // Cutlery set beside the plate, or a napkin folded on it.
    if (setting > 0.3 && setting < 0.6)
        mesh.box('chrome', [x - 0.16, base, side * 0.2], [x - 0.15, base + 0.004, side * 0.38]);
    else if (setting > 0.6 && setting < 0.75)
        mesh.box('linen', [x - 0.07, base + 0.015, side * 0.24], [x + 0.07, base + 0.025, side * 0.36]);
    context.withDetail(
        'placeSetting',
        () => {
            if (setting > 0.1) mesh.torus(china, [x, base + 0.016, side * 0.3], 0.105, 0.004, { axis: 'y' });
            if (setting > 0.3 && setting < 0.6) {
                mesh.ellipsoid('chrome', [x - 0.155, base + 0.004, side * 0.2], [0.014, 0.004, 0.026], [0, 1, 0], 0, 6);
                mesh.box('chrome', [x - 0.19, base, side * 0.2], [x - 0.18, base + 0.004, side * 0.38]);
            } else if (setting > 0.6 && setting < 0.75)
                mesh.torus('brass', [x, base + 0.02, side * 0.3], 0.024, 0.004, { axis: 'z' });
            if (setting >= 0.08 && setting < 0.9) {
                mesh.cylinder(glass, [x + 0.15, side * 0.2], 0.026, [base, base + 0.004], { segments: 8 });
                mesh.torus(glass, [x + 0.15, base + 0.12, side * 0.2], 0.03, 0.002, { axis: 'y' });
            }
        },
        true,
    );
};

/** The legs of a dining table `half` long each way along x, under its top at 0.76 m. */
const tableLegs = {
    square: (context, material, half) => {
        for (const [x, z] of corners(half - 0.06, 0.4))
            context.mesh.box(material, [x - 0.03, 0, z - 0.03], [x + 0.03, 0.72, z + 0.03]);
    },
    turned: (context, material, half) => {
        for (const [x, z] of corners(half - 0.06, 0.4))
            context.mesh.cylinder(material, [x, z], 0.025, [0, 0.72], { segments: 6, topRadius: 0.04 });
    },
    trestle: (context, material, half) => {
        for (const x of [-half + 0.2, half - 0.2]) {
            context.mesh.box(material, [x - 0.03, 0, -0.34], [x + 0.03, 0.04, 0.34]);
            context.mesh.box(material, [x - 0.025, 0.04, -0.03], [x + 0.025, 0.72, 0.03]);
        }
    },
    panel: (context, material, half) => {
        for (const x of [-half + 0.12, half - 0.12])
            context.mesh.box(material, [x - 0.02, 0, -0.4], [x + 0.02, 0.72, 0.4]);
    },
    /** Steel tube legs, a rail between each pair. */
    tube: (context, _material, half) => {
        const { mesh } = context;
        for (const [x, z] of corners(half - 0.06, 0.4)) mesh.tube('chrome', [x, 0, z], [x, 0.72, z], 0.018, 6);
        for (const z of [-0.34, 0.34]) mesh.tube('chrome', [-half + 0.06, 0.66, z], [half - 0.06, 0.66, z], 0.012, 6);
    },
    /** A cast plinth down the middle, the top floating on a seam of cold light. */
    plinth: (context, _material, half) => {
        const { mesh } = context;
        mesh.box('megaConcrete', [-half + 0.3, 0, -0.24], [half - 0.3, 0.7, 0.24]);
        mesh.box('lightSeam', [-half + 0.32, 0.7, -0.22], [half - 0.32, 0.712, 0.22]);
    },
} satisfies Record<string, (context: ChunkContext, material: MaterialKey, half: number) => void>;

/** How a table stands: which a zone uses is in `design/furnitureLooks.ts`. */
export type TableLegs = keyof typeof tableLegs;

/** The aprons, stretchers, hanging cloth and centrepiece of a dining table. */
const drawDiningTableFittings = (
    context: ChunkContext,
    material: MaterialKey,
    legs: TableLegs,
    half: number,
    thick: number,
    cloth: MaterialKey | undefined,
    centre: 'candle' | 'bowl' | 'none',
    middle: number,
    base: number,
): void => {
    const { mesh } = context;
    const under = 0.76 - thick;
    if (legs === 'square' || legs === 'turned') {
        for (const z of [-0.34, 0.34])
            mesh.box(material, [-half + 0.1, under - 0.09, z - 0.012], [half - 0.1, under, z + 0.012]);
        for (const x of [-half + 0.06, half - 0.06])
            mesh.box(material, [x - 0.012, under - 0.09, -0.34], [x + 0.012, under, 0.34]);
    }
    if (legs === 'square')
        for (const z of [-0.4, 0.4]) mesh.tube(material, [-half + 0.06, 0.2, z], [half - 0.06, 0.2, z], 0.012, 5);
    if (legs === 'turned')
        for (const [x, z] of corners(half - 0.06, 0.4)) mesh.torus(material, [x, 0.36, z], 0.034, 0.008, { axis: 'y' });
    if (cloth) {
        const skirt = 0.766;
        mesh.box(cloth, [-half - 0.03, skirt - 0.17, 0.486], [half + 0.03, skirt, 0.49]);
        mesh.box(cloth, [-half - 0.03, skirt - 0.17, -0.49], [half + 0.03, skirt, -0.486]);
        mesh.box(cloth, [half + 0.026, skirt - 0.17, -0.49], [half + 0.03, skirt, 0.49]);
        mesh.box(cloth, [-half - 0.03, skirt - 0.17, -0.49], [-half - 0.026, skirt, 0.49]);
    } else mesh.tube(material, [-half + 0.01, 0.76, 0.455], [half - 0.01, 0.76, 0.455], 0.008, 5);
    if (centre === 'candle') {
        const holder = material === 'plasterCast' ? material : 'brass';
        mesh.cylinder(holder, [middle, 0], 0.012, [base + 0.3, base + 0.4], { segments: 6 });
        mesh.cylinder(holder, [middle, 0], 0.03, [base + 0.3, base + 0.31], { segments: 8 });
    } else if (centre === 'bowl')
        for (let fruit = 0; fruit < 5; fruit++) {
            const angle = context.random.range(0, Math.PI * 2);
            mesh.sphere(
                context.random.pick(['signOrange', 'leaf', 'signalRed'] as const),
                [middle + Math.cos(angle) * 0.05, base + 0.08 + (fruit > 2 ? 0.03 : 0), Math.sin(angle) * 0.05],
                0.032,
                6,
            );
        }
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
        const legs = random.weighted(furnitureOf(context.info.record.zone).table);
        const thick = random.range(0.03, 0.06);
        const cloth = random.chance(0.3) ? random.pick(['linen', 'damask', 'fabric', 'fairCream'] as const) : undefined;
        tableLegs[legs](context, material, half);
        mesh.roundedBox(material, [-half, 0.76 - thick, -0.46], [half, 0.76, 0.46], 0.012, 1);
        if (cloth) mesh.box(cloth, [-half - 0.03, 0.76, -0.49], [half + 0.03, 0.766, 0.49]);
        const base = cloth ? 0.766 : 0.76;
        const china: MaterialKey = material === 'plasterCast' ? material : 'plasticWhite';
        const glass: MaterialKey = material === 'plasterCast' ? material : 'glass';
        const filled = random.pick([0.6, 0.85, 0.85, 1]);
        const empty = random.chance(0.15);
        for (let seat = 0; seat < perSide * 2; seat++) {
            const side = seat < perSide ? -1 : 1;
            const x = -half + 0.32 + (seat % perSide) * 0.64;
            if (!empty || seat % 2 === 0) layPlace(context, [x, side], china, glass, base);
            if (options.chairs !== false && random.chance(filled))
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
        const centre = random.pick(['candle', 'candle', 'bowl', 'none'] as const);
        const middle = random.range(-0.15, 0.1);
        if (centre === 'candle')
            mesh.lathe(
                material === 'plasterCast' ? material : 'brass',
                [middle, base, 0],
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
        else if (centre === 'bowl')
            mesh.lathe(
                material === 'plasterCast' ? material : random.pick(['glass', 'plasticWhite', 'brass'] as const),
                [middle, base, 0],
                [
                    [0, 0],
                    [0.07, 0],
                    [0.14, 0.08],
                    [0.13, 0.085],
                    [0, 0.03],
                ],
                10,
            );
        context.withDetail('diningTableFittings', () => {
            drawDiningTableFittings(context, material, legs, half, thick, cloth, centre, middle, base);
        });
        if (centre === 'none') context.addSurface(rectOf(-half + 0.2, -0.12, half - 0.2, 0.12), base, 'table');
        else context.addSurface(rectOf(middle + 0.16, -0.12, half - 0.1, 0.12), base, 'table');
        context.addBoxCollider({ x0: -half, z0: -0.46, x1: half, z1: 0.46 });
    });

/**
 * A gramophone on a little cabinet, its horn flaring towards +z, a record on the turntable or a lid shut over
 * it. It may be playing (`design/samples.ts`).
 */
export const addGramophone = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('gramophone', [0, 0.9, 0.15]);
        const case_ = random.pick(['woodPanel', 'woodPanel', 'teak', 'birch'] as const);
        const horn: Vec2[] = [
            [0.02, 0],
            [0.04, 0.2],
            [0.09, 0.36],
            [0.2, 0.46],
            [0.27, 0.48],
        ];
        const metal = random.pick(['brass', 'brass', 'chrome', 'plasticRed'] as const);
        const high = random.range(0.62, 0.78);
        mesh.roundedBox(case_, [-0.22, 0, -0.22], [0.22, high, 0.22], 0.015, 1);
        const grille = random.chance(0.5);
        if (grille) {
            mesh.box('darkPaint', [-0.17, 0.08, 0.215], [0.17, high - 0.3, 0.222]);
            mesh.box(metal, [0.12, high - 0.4, 0.222], [0.14, high - 0.34, 0.228]);
        }
        mesh.cylinder('rubber', [0, 0], 0.15, [high, high + 0.015], { segments: 16 });
        if (random.chance(0.6))
            mesh.cylinder('signOrange', [0, 0], 0.04, [high + 0.015, high + 0.018], { segments: 8 });
        mesh.tube(metal, [0.15, high + 0.03, -0.15], [0.02, high + 0.1, -0.05], 0.012, 5);
        if (random.chance(0.4)) mesh.tube('chrome', [0.2, high + 0.03, 0.12], [0.3, high + 0.12, 0.14], 0.006, 4);
        for (const profile of [horn, horn.map(([r, y]): Vec2 => [r - 0.006, y]).reverse()])
            mesh.shapedLathe(metal, [0.02, high + 0.12, 0], profile, { rotation: [1.0, 0, 0], segments: 16 });
        context.withDetail('gramophoneFittings', () => {
            mesh.roundedBox(case_, [-0.235, 0, -0.235], [0.235, 0.04, 0.235], 0.008, 1);
            mesh.roundedBox(case_, [-0.235, high - 0.03, -0.235], [0.235, high, 0.235], 0.008, 1);
            mesh.torus(metal, [0, high + 0.016, 0], 0.15, 0.004, { axis: 'y' });
            for (const radius of [0.07, 0.1, 0.125])
                mesh.torus('metalDark', [0, high + 0.0155, 0], radius, 0.0015, { axis: 'y' });
            mesh.cylinder(metal, [0, 0], 0.006, [high + 0.015, high + 0.05], { segments: 5 });
            mesh.sphere(metal, [0.02, high + 0.1, -0.05], 0.014, 6);
            mesh.tube(metal, [0.22, 0.45, 0], [0.29, 0.45, 0], 0.006, 5);
            mesh.tube(metal, [0.29, 0.45, 0], [0.29, 0.38, 0], 0.006, 5);
            mesh.sphere('rubber', [0.29, 0.37, 0], 0.014, 6);
            mesh.cylinder('chrome', [0, 0], 0.014, [high + 0.1, high + 0.12], { segments: 6 });
            if (!grille) {
                mesh.roundedBox(case_, [-0.17, 0.08, 0.22], [0.17, high - 0.1, 0.227], 0.004, 1);
                mesh.roundedBox(case_, [-0.13, 0.12, 0.227], [0.13, high - 0.14, 0.233], 0.004, 1);
                mesh.sphere(metal, [0, high - 0.12, 0.236], 0.012, 6);
            }
            for (const [x, z] of corners(0.19, 0.19)) mesh.sphere('brass', [x, 0.012, z], 0.018, 5);
        });
        context.addBoxCollider({ x0: -0.23, z0: -0.23, x1: 0.23, z1: 0.23 });
    });

/** The finials, casters, slats and mattress piping of an iron bed. */
const drawIronBedFittings = (
    mesh: ChunkContext['mesh'],
    iron: MaterialKey,
    raised: boolean,
    state: number,
    ticking: MaterialKey,
): void => {
    const cloth = state < 0.2 ? 'fabricDark' : ticking;
    for (const z of [-1, 1]) {
        const top = z < 0 ? 1.05 : 0.75;
        for (const x of [-0.45, 0.45]) {
            if (!raised) mesh.sphere(iron, [x, top + 0.025, z], 0.024, 6);
            mesh.cylinder(iron, [x, z], 0.03, [top - 0.15, top - 0.13], { segments: 6 });
            mesh.cylinder('rubber', [x, z], 0.026, [0, 0.03], { segments: 6 });
        }
        mesh.tube(iron, [-0.45, 0.62, z], [0.45, 0.62, z], 0.011, 5);
    }
    for (let wire = 0; wire < 5; wire++)
        mesh.tube('metalDark', [-0.43, 0.405, -0.9 + wire * 0.45], [0.43, 0.405, -0.9 + wire * 0.45], 0.004, 3);
    for (const x of [-0.43, 0.43]) mesh.tube(cloth, [x, 0.525, -0.97], [x, 0.525, 0.97], 0.008, 5);
    for (const z of [-0.97, 0.97]) mesh.tube(cloth, [-0.42, 0.525, z], [0.42, 0.525, z], 0.008, 5);
    if (state > 0.15)
        for (const z of [-0.95, -0.62]) mesh.tube('plasticWhite', [-0.29, 0.605, z], [0.29, 0.605, z], 0.007, 4);
};

/**
 * A bed made up as every other in its row is: hoops of iron at its head and foot, the blanket turned down off the
 * pillow. Its legs go on into the ground, for a row over a slope.
 */
const drawBedOfRow = (context: ChunkContext, iron: MaterialKey, cloth: MaterialKey): void => {
    const { mesh } = context;
    for (const z of [-1, 1]) {
        const top = z < 0 ? 1.05 : 0.75;
        for (const x of [-0.45, 0.45]) mesh.tube(iron, [x, -0.55, z], [x, top, z], 0.024, 5, true);
        for (const y of [top, 0.45]) mesh.tube(iron, [-0.45, y, z], [0.45, y, z], 0.017, 5);
        for (const x of [-0.27, -0.09, 0.09, 0.27]) mesh.tube(iron, [x, 0.45, z], [x, top, z], 0.009, 3);
    }
    for (const x of [-0.45, 0.45]) mesh.tube(iron, [x, 0.4, -1], [x, 0.4, 1], 0.018, 4);
    mesh.roundedBox(cloth, [-0.43, 0.41, -0.98], [0.43, 0.53, 0.98], 0.05, 1);
    mesh.roundedBox(cloth, [-0.3, 0.53, -0.95], [0.3, 0.63, -0.62], 0.05, 1);
    mesh.roundedBox(cloth, [-0.46, 0.3, -0.42], [0.46, 0.57, 0.99], 0.05, 1);
    mesh.roundedBox(cloth, [-0.47, 0.5, -0.56], [0.47, 0.6, -0.34], 0.045, 1);
    context.addBoxCollider({ x0: -0.47, z0: -1.02, x1: 0.47, z1: 1.02 });
};

/**
 * An iron bedstead with a thin mattress and one pillow, as in a ward or a dormitory; stripped, made or slept in. One of a
 * row is made up like all the others, in the cloth `alike` names.
 */
export const addIronBed = (
    context: ChunkContext,
    placement: PropPlacement,
    frame?: MaterialKey,
    alike?: MaterialKey,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        if (alike) {
            drawBedOfRow(context, frame ?? 'metalPaint', alike);
            return;
        }
        const iron = frame ?? random.pick(['metalPaint', 'metalPaint', 'metalDark', 'brass', 'plasticWhite'] as const);
        const rails = random.integer(4, 8);
        const raised = random.chance(0.5);
        for (const z of [-1, 1]) {
            const top = z < 0 ? 1.05 : 0.75;
            for (const x of [-0.45, 0.45]) {
                mesh.tube(iron, [x, 0, z], [x, top, z], 0.022, 6, true);
                if (raised) mesh.sphere('brass', [x, top + 0.03, z], 0.03, 6);
            }
            mesh.tube(iron, [-0.45, top - 0.05, z], [0.45, top - 0.05, z], 0.016, 6);
            mesh.tube(iron, [-0.45, 0.45, z], [0.45, 0.45, z], 0.016, 6);
            for (let bar = 1; bar < rails; bar++)
                mesh.tube(
                    iron,
                    [-0.45 + (bar * 0.9) / rails, 0.45, z],
                    [-0.45 + (bar * 0.9) / rails, top - 0.05, z],
                    0.008,
                    4,
                );
        }
        for (const x of [-0.45, 0.45]) mesh.tube(iron, [x, 0.4, -1], [x, 0.4, 1], 0.016, 6);
        const state = random.next();
        const ticking = random.pick(['linen', 'fabricDark', 'plasticBeige', 'quilt'] as const);
        mesh.roundedBox(state < 0.2 ? 'fabricDark' : ticking, [-0.43, 0.41, -0.98], [0.43, 0.53, 0.98], 0.05, 1);
        if (state > 0.15) mesh.roundedBox('plasticWhite', [-0.3, 0.53, -0.95], [0.3, 0.62, -0.62], 0.05, 1);
        if (state > 0.55 && state < 0.8)
            mesh.orientedBox('fabric', [0, 0.56, 0.1], [0.84, 0.06, 1.1], [0, random.range(-0.05, 0.05), 0.02], 0.03);
        else if (state >= 0.8) mesh.orientedBox('linen', [0.1, 0.57, 0.75], [0.7, 0.08, 0.4], [0.05, 0.2, 0.05], 0.03);
        context.withDetail('ironBedFittings', () => {
            drawIronBedFittings(mesh, iron, raised, state, ticking);
        });
        context.addBoxCollider({ x0: -0.47, z0: -1.02, x1: 0.47, z1: 1.02 });
        if (state <= 0.55) context.addSurface(rectOf(-0.4, -0.5, 0.4, 0.9), 0.53, 'bed');
        else if (state >= 0.8) context.addSurface(rectOf(-0.4, -0.5, 0.4, 0.5), 0.53, 'bed');
        context.addSeat([0, 0.53, 0], { posture: 'lying', span: 0.43 });
    });

/** A bookcase `length` wide and 0.32 deep, its shelves partly filled with books of every colour, some fallen over. */
export const addBookcase = (context: ChunkContext, placement: PropPlacement, length = 1.2, wood?: MaterialKey): void =>
    context.withFrame(placement, () =>
        context.withFrame({ position: [0, 0.16], turns: 0 }, () => {
            const { mesh, random } = context;
            const fixed = isFixed(context);
            const half = length / 2;
            const shelves = fixed ? 5 : random.pick([3, 4, 5, 5]);
            const height = shelves * 0.42;
            const grain =
                wood ??
                (fixed
                    ? 'woodPanel'
                    : random.pick(['woodPanel', 'woodPanel', 'teak', 'birch', 'plasticWhite'] as const));
            const cupboard = !fixed && random.chance(0.3);
            mesh.box(grain, [-half, 0, -0.32], [half, height, -0.3]);
            for (const x of [-half, half - 0.03]) mesh.box(grain, [x, 0, -0.32], [x + 0.03, height, 0.0]);
            const covers: MaterialKey[] = [
                'velvet',
                'fabricDark',
                'plasticBeige',
                'cardboard',
                'leaf',
                'plasticRed',
                'damask',
                'woodPanel',
                'brass',
            ];
            let offered = 0;
            for (let shelf = 0; shelf < shelves; shelf++) {
                const y = shelf * 0.42;
                mesh.box(grain, [-half, y, -0.3], [half, y + 0.03, 0.0]);
                if (shelf === shelves - 1) continue;
                if (shelf === 0 && cupboard) {
                    mesh.box(grain, [-half + 0.03, 0.03, -0.03], [half - 0.03, 0.4, 0.0]);
                    mesh.box('brass', [-0.06, 0.2, 0.0], [-0.04, 0.26, 0.015]);
                    mesh.box('brass', [0.04, 0.2, 0.0], [0.06, 0.26, 0.015]);
                    continue;
                }
                const fill = fixed ? 1 : random.pick([1, 1, 0.8, 0.55, 0.3, 0]);
                const end = -half + 0.05 + (length - 0.15) * fill;
                let x = -half + 0.05;
                while (x < end) {
                    if (random.chance(0.12)) {
                        x += random.range(0.1, 0.3);
                        continue;
                    }
                    const [thick, tall] = [random.range(0.025, 0.06), random.range(0.22, 0.34)];
                    // Now and then one lies on its side, where it fits, and the next stands clear of it.
                    const lying = random.chance(0.06) && x + tall < half - 0.03;
                    const [wide, high] = lying ? [tall, thick] : [thick, tall];
                    const lean = random.chance(0.08) ? random.range(0.1, 0.3) : 0;
                    if (lean)
                        mesh.orientedBox(
                            random.pick(covers),
                            [x + wide / 2, y + 0.03 + high / 2, -0.16],
                            [wide, high, 0.2],
                            [0, 0, lean],
                        );
                    else mesh.box(random.pick(covers), [x, y + 0.03, -0.26], [x + wide, y + 0.03 + high, -0.06]);
                    x += wide + (lean ? high * 0.3 : 0) + 0.004;
                }
                if (!fixed && fill < 1 && y < 1.5 && offered < 2 && half - 0.05 - (x + 0.04) > 0.22) {
                    context.addSurface(rectOf(x + 0.04, -0.28, half - 0.05, -0.04), y + 0.03, 'shelf');
                    offered++;
                }
            }
            mesh.box(grain, [-half, height - 0.03, -0.32], [half, height, 0.0]);
            context.withDetail('bookcaseMouldings', () => {
                for (let shelf = 0; shelf < shelves; shelf++)
                    mesh.box(grain, [-half + 0.03, shelf * 0.42, 0.0], [half - 0.03, shelf * 0.42 + 0.03, 0.012]);
                mesh.box(grain, [-half - 0.01, 0, 0.0], [half + 0.01, 0.05, 0.016]);
                mesh.tube(grain, [-half - 0.01, 0.055, 0.016], [half + 0.01, 0.055, 0.016], 0.007, 5);
                mesh.roundedBox(
                    grain,
                    [-half - 0.01, height - 0.075, -0.01],
                    [half + 0.01, height - 0.03, 0.02],
                    0.006,
                    1,
                );
                mesh.tube(grain, [-half, height - 0.082, 0.02], [half, height - 0.082, 0.02], 0.006, 5);
                if (cupboard) {
                    const door = [-half + 0.03, half - 0.03];
                    mesh.roundedBox(grain, [door[0] + 0.04, 0.07, 0.0], [-0.01, 0.36, 0.008], 0.003, 1);
                    mesh.roundedBox(grain, [0.01, 0.07, 0.0], [door[1] - 0.04, 0.36, 0.008], 0.003, 1);
                }
            });
            context.withDetail(
                'bookcasePins',
                () => {
                    for (let shelf = 1; shelf < shelves; shelf++)
                        for (const x of [-half + 0.035, half - 0.035])
                            mesh.cylinder('brass', [x, -0.01], 0.006, [shelf * 0.42 - 0.012, shelf * 0.42], {
                                segments: 5,
                            });
                },
                true,
            );
            if (height < 1.8) context.addSurface(rectOf(-half + 0.05, -0.28, half - 0.05, -0.04), height, 'shelf');
            context.addBoxCollider({ x0: -half, z0: -0.32, x1: half, z1: 0.0 });
        }),
    );

/** A folded-down wheelchair left facing nowhere in particular. */
export const addWheelchair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const seatCloth = random.pick(['fabricDark', 'fabricDark', 'velvet', 'plasticRed', 'fabric'] as const);
        const frame = random.pick(['chrome', 'chrome', 'metalDark', 'metalPaint'] as const);
        for (const side of [-1, 1]) {
            const x = side * 0.3;
            mesh.torus('rubber', [x, 0.3, -0.1], 0.3, 0.02, { axis: 'x' });
            mesh.torus('chrome', [x + side * 0.02, 0.3, -0.1], 0.27, 0.008, { axis: 'x' });
            mesh.torus('rubber', [side * 0.22, 0.07, 0.35], 0.07, 0.015, { axis: 'x' });
            mesh.tube(frame, [side * 0.24, 0.55, -0.25], [side * 0.24, 0.95, -0.3], 0.012, 5);
            mesh.tube(frame, [side * 0.24, 0.5, -0.25], [side * 0.22, 0.12, 0.35], 0.012, 5);
            mesh.tube(frame, [side * 0.24, 0.68, -0.28], [side * 0.24, 0.68, 0.15], 0.012, 5);
            mesh.tube(frame, [side * 0.2, 0.45, 0.2], [side * 0.15, 0.12, 0.4], 0.01, 5);
            if (random.chance(0.6))
                mesh.box('metalDark', [side * 0.15 - 0.05, 0.1, 0.38], [side * 0.15 + 0.05, 0.12, 0.46]);
        }
        context.withDetail('wheelchairFittings', () => {
            for (const side of [-1, 1]) {
                const x = side * 0.3;
                mesh.tube('chrome', [x - side * 0.03, 0.3, -0.1], [x + side * 0.05, 0.3, -0.1], 0.025, 6, true);
                for (let spoke = 0; spoke < 12; spoke++) {
                    const angle = (spoke / 12) * Math.PI * 2;
                    mesh.tube(
                        'chrome',
                        [x, 0.3, -0.1],
                        [x, 0.3 + Math.cos(angle) * 0.27, -0.1 + Math.sin(angle) * 0.27],
                        0.002,
                        3,
                    );
                }
                mesh.tube('rubber', [side * 0.24, 0.95, -0.3], [side * 0.24, 0.95, -0.4], 0.016, 6, true);
                mesh.roundedBox(
                    'rubber',
                    [side * 0.24 - 0.025, 0.68, -0.2],
                    [side * 0.24 + 0.025, 0.7, 0.12],
                    0.008,
                    1,
                );
                mesh.tube('chrome', [side * 0.24, 0.6, -0.1], [side * 0.27, 0.6, 0.0], 0.006, 4);
                mesh.tube('metalDark', [side * 0.22, 0.14, 0.35], [side * 0.22, 0.4, 0.35], 0.014, 5);
                mesh.cylinder('chrome', [side * 0.22, 0.35], 0.02, [0.12, 0.16], { segments: 6 });
            }
            mesh.tube(frame, [-0.24, 0.48, -0.1], [0.24, 0.48, -0.1], 0.01, 5);
            mesh.tube(frame, [-0.24, 0.48, 0.1], [0.24, 0.48, 0.1], 0.01, 5);
        });
        mesh.roundedBox(seatCloth, [-0.22, 0.46, -0.24], [0.22, 0.5, 0.18], 0.01, 1);
        mesh.orientedBox(seatCloth, [0, 0.75, -0.28], [0.44, 0.38, 0.01], [-0.1, 0, 0]);
        if (random.chance(0.2))
            mesh.orientedBox('fabric', [0, 0.52, 0.0], [0.44, 0.04, 0.5], [0.02, random.range(-0.2, 0.2), 0], 0.02);
        context.addBoxCollider({ x0: -0.34, z0: -0.42, x1: 0.34, z1: 0.45 });
        context.addSurface(rectOf(-0.18, -0.2, 0.18, 0.15), 0.5, 'seat');
    });

/** A shop mannequin on a rod and a round foot, smooth and white and without a face, in one of several poses. */
export const addMannequin = (context: ChunkContext, placement: PropPlacement, material?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const skin =
            material ??
            random.pick(['plasticWhite', 'plasticWhite', 'plasterCast', 'plasticBeige', 'woodPanel'] as const);
        const pose = random.pick(['standing', 'standing', 'reaching', 'mourning', 'coveringEyes'] as const);
        mesh.cylinder('chrome', [0, -0.25], 0.2, [0, 0.02], { segments: 16 });
        mesh.tube('chrome', [0, 0.02, -0.25], [0, 0.6, -0.05], 0.01, 5);
        drawFigure(mesh, pose, skin);
        // Dressed in a scarf, a hung sash, or only a price tag.
        const dressed = random.next();
        if (dressed < 0.25)
            mesh.torus(random.pick(['signalRed', 'fabricDark', 'velvet'] as const), [0, 1.47, 0], 0.09, 0.025, {
                axis: 'y',
            });
        else if (dressed < 0.4) mesh.orientedBox('fabric', [0, 1.2, 0.1], [0.34, 0.5, 0.02], [0.05, 0, 0]);
        context.withDetail('mannequinFittings', () => {
            mesh.torus('chrome', [0, 0.02, -0.25], 0.2, 0.008, { axis: 'y' });
            mesh.cylinder('chrome', [0, -0.25], 0.03, [0.02, 0.05], { segments: 8 });
            mesh.torus('chrome', [0, 0.35, -0.16], 0.014, 0.005, { axis: 'y' });
            if (dressed >= 0.4) {
                mesh.tube('fabric', [0.1, 1.28, 0.1], [0.14, 1.12, 0.12], 0.002, 3);
                mesh.orientedBox('fairCream', [0.14, 1.09, 0.12], [0.05, 0.035, 0.003], [0, 0.1, 0.2]);
            }
        });
        context.addCircleCollider([0, -0.1], 0.3);
    });

/** A round hatbox with a brass band, set where the lowest case would be. */
const drawHatbox = (context: ChunkContext, leather: MaterialKey): void => {
    const { mesh } = context;
    mesh.cylinder(leather, [0, 0], 0.22, [0, 0.26], { segments: 10 });
    mesh.cylinder('brass', [0, 0], 0.225, [0.12, 0.135], { segments: 10 });
    context.withDetail('hatboxFittings', () => {
        mesh.torus('brass', [0, 0.2, 0], 0.222, 0.006, { axis: 'y' });
        mesh.torus(leather, [0, 0.26, 0], 0.2, 0.008, { axis: 'y' });
        mesh.tube('fabricDark', [-0.04, 0.265, 0], [0.04, 0.265, 0], 0.005, 4);
        mesh.sphere('brass', [0.0, 0.272, 0], 0.012, 5);
    });
};

/** One leather suitcase with its clasp, spine and, sometimes, a label. */
const drawSuitcase = (
    mesh: ChunkContext['mesh'],
    random: ChunkContext['random'],
    leather: MaterialKey,
    center: Vec3,
    [width, height, depth]: Vec3,
    yaw: number,
): void => {
    mesh.orientedBox(leather, center, [width, height, depth], [0, yaw, 0], 0.03);
    mesh.orientedBox('brass', [center[0], center[1] + height / 2, center[2]], [0.12, 0.02, 0.03], [0, yaw, 0]);
    mesh.orientedBox('plasticBeige', center, [width * 0.15, height * 1.01, depth * 1.01], [0, yaw, 0]);
    if (random.chance(0.4))
        mesh.orientedBox(
            'fairCream',
            [center[0] + width * 0.25, center[1] + height / 2, center[2]],
            [0.1, 0.004, 0.07],
            [0, yaw + 0.3, 0],
        );
};

/** The corners, straps, hinges and handle of a suitcase, in its own frame. */
const drawSuitcaseFittings = (mesh: ChunkContext['mesh'], width: number, height: number, depth: number): void => {
    const [halfWidth, halfHeight, halfDepth] = [width / 2, height / 2, depth / 2];
    for (const sx of [-1, 1])
        for (const sy of [1])
            mesh.box(
                'brass',
                [
                    sx * halfWidth - 0.03 + (sx > 0 ? 0.03 : 0.03) * 0 - (sx > 0 ? 0 : 0),
                    sy * halfHeight - 0.015,
                    halfDepth - 0.04,
                ],
                [sx * halfWidth + 0.015 * sx, sy * halfHeight + 0.015, halfDepth + 0.006],
            );
    for (const x of [-width * 0.25, width * 0.25]) {
        mesh.roundedBox(
            'brass',
            [x - 0.025, 0.0, halfDepth],
            [x + 0.025, halfHeight * 0.7, halfDepth + 0.008],
            0.003,
            1,
        );
        mesh.box(
            'fabricDark',
            [x - 0.02, -halfHeight - 0.002, -halfDepth - 0.002],
            [x + 0.02, halfHeight + 0.002, halfDepth + 0.002],
        );
    }
    mesh.tube(
        'plasticBeige',
        [-halfWidth + 0.03, 0, halfDepth + 0.002],
        [halfWidth - 0.03, 0, halfDepth + 0.002],
        0.003,
        3,
    );
    mesh.tube('woodPanel', [-0.06, halfHeight, 0], [-0.06, halfHeight + 0.03, 0], 0.006, 4);
    mesh.tube('woodPanel', [0.06, halfHeight, 0], [0.06, halfHeight + 0.03, 0], 0.006, 4);
    mesh.tube('woodPanel', [-0.06, halfHeight + 0.03, 0], [0.06, halfHeight + 0.03, 0], 0.008, 5);
};

/** A couple of old suitcases set down one on another, strapped and labelled; a hatbox, a standing one or one left open. */
export const addSuitcases = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        let y = 0;
        const count = random.integer(1, 3);
        let reach = 0.3;
        for (let suitcase = 0; suitcase < count; suitcase++) {
            const [width, height, depth] = [
                random.range(0.55, 0.8),
                random.range(0.16, 0.24),
                random.range(0.35, 0.45),
            ];
            const leather = random.pick([
                'woodPanel',
                'velvet',
                'cardboard',
                'fabricDark',
                'plasticRed',
                'leaf',
            ] as const);
            const yaw = random.range(-0.2, 0.2);
            const center: Vec3 = [random.range(-0.05, 0.05), y + height / 2, random.range(-0.05, 0.05)];
            if (suitcase === 0 && random.chance(0.15)) {
                // A hatbox in place of the lowest case.
                drawHatbox(context, leather);
                y = 0.26;
                reach = 0.22;
                continue;
            }
            drawSuitcase(mesh, random, leather, center, [width, height, depth], yaw);
            context.withDetail(`suitcaseFittings${suitcase}`, () =>
                mesh.withFrame(
                    { position: [center[0], center[2]], turns: 0, pose: { yaw } },
                    () => {
                        drawSuitcaseFittings(mesh, width, height, depth);
                    },
                    center[1],
                ),
            );
            y += height;
            reach = Math.min(reach, depth / 2 - 0.02);
        }
        context.addBoxCollider({ x0: -0.42, z0: -0.27, x1: 0.42, z1: 0.27 });
        if (y < 0.9) context.addSurface(rectOf(-0.2, -reach, 0.2, reach), y, 'shelf');
    });

/** A chest of drawers against a wall, a drawer left a little open, a mirror or a doily on top. */
export const addDresser = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const grain = wood ?? random.pick(['woodPanel', 'teak', 'birch', 'plasticWhite'] as const);
        const wide = random.range(0.5, 0.55);
        const high = random.range(0.78, 0.95);
        const rows = random.integer(2, 4);
        const knob = random.pick(['brass', 'chrome', 'metalDark'] as const);
        for (const [x, z] of corners(wide - 0.06, 0.2))
            mesh.box(grain, [x - 0.025, 0, z - 0.025], [x + 0.025, 0.1, z + 0.025]);
        mesh.roundedBox(grain, [-wide, 0.1, -0.24], [wide, high, 0.24], 0.01, 1);
        mesh.roundedBox(grain, [-wide - 0.02, high, -0.26], [wide + 0.02, high + 0.03, 0.26], 0.008, 1);
        const gap = (high - 0.14) / rows;
        const ajar = random.integer(0, rows * 2);
        const pulls: number[] = [];
        for (let row = 0; row < rows; row++) {
            const y = 0.12 + row * gap;
            const pull = row === ajar ? random.range(0.03, 0.06) : 0;
            pulls.push(pull);
            mesh.box('darkPaint', [-wide + 0.03, y + 0.01, 0.24 + pull], [wide - 0.03, y + gap - 0.02, 0.255 + pull]);
            for (const x of [-0.14, 0.14]) mesh.sphere(knob, [x, y + gap / 2, 0.265 + pull], 0.018, 6);
            if (pull)
                mesh.box(
                    'fabric',
                    [-wide + 0.08, y + gap * 0.4, 0.2 + pull * 0.5],
                    [-wide + 0.35, y + gap * 0.55, 0.255 + pull],
                );
        }
        context.withDetail('dresserFittings', () => {
            mesh.roundedBox(grain, [-wide + 0.04, 0.06, 0.2], [wide - 0.04, 0.1, 0.235], 0.005, 1);
            mesh.tube(grain, [-wide - 0.02, high + 0.012, 0.262], [wide + 0.02, high + 0.012, 0.262], 0.009, 5);
            mesh.tube(grain, [-wide, 0.11, 0.244], [wide, 0.11, 0.244], 0.007, 5);
            for (const side of [-1, 1]) {
                const x = side * wide;
                mesh.roundedBox(grain, [x, 0.2, -0.17], [x + side * 0.008, high - 0.1, 0.17], 0.003, 1);
            }
            for (let row = 0; row < rows; row++) {
                const y = 0.12 + row * gap + gap / 2;
                const pull = pulls[row];
                for (const x of [-0.14, 0.14])
                    mesh.box(knob, [x - 0.02, y - 0.003, 0.262 + pull], [x + 0.02, y + 0.003, 0.262 + pull + 0.006]);
                mesh.box(
                    grain,
                    [-wide + 0.025, 0.12 + row * gap + gap - 0.02, 0.255 + pull],
                    [wide - 0.025, 0.12 + row * gap + gap - 0.008, 0.262 + pull],
                );
            }
            mesh.box(
                'metalDark',
                [-0.004, 0.12 + gap * (rows - 0.55), 0.255 + pulls[rows - 1]],
                [0.004, 0.12 + gap * (rows - 0.55) + 0.016, 0.258 + pulls[rows - 1]],
            );
        });
        context.addBoxCollider({ x0: -wide - 0.02, z0: -0.26, x1: wide + 0.02, z1: 0.31 });
        context.addSurface(rectOf(-wide, -0.22, wide, 0.2), high + 0.03, 'table');
    });

/** A little side table, round or square, one leg or four, set down beside a chair. */
export const addSideTable = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const grain = wood ?? random.pick(['woodPanel', 'teak', 'birch', 'brass', 'metalDark'] as const);
        const high = random.range(0.45, 0.62);
        const radius = random.range(0.2, 0.3);
        const round = random.chance(0.5);
        if (round) {
            mesh.cylinder(grain, [0, 0], radius, [high - 0.03, high], { segments: 12 });
            if (random.chance(0.5)) mesh.cylinder(grain, [0, 0], 0.03, [0.03, high - 0.03], { segments: 6 });
            else
                for (let leg = 0; leg < 3; leg++) {
                    const angle = (leg / 3) * Math.PI * 2;
                    mesh.tube(
                        grain,
                        [Math.cos(angle) * radius * 0.7, high - 0.03, Math.sin(angle) * radius * 0.7],
                        [Math.cos(angle) * radius, 0, Math.sin(angle) * radius],
                        0.012,
                        4,
                    );
                }
            mesh.cylinder(grain, [0, 0], 0.12, [0, 0.02], { segments: 8 });
            context.addCircleCollider([0, 0], radius);
            context.addSurface(rectOf(-radius * 0.7, -radius * 0.7, radius * 0.7, radius * 0.7), high, 'table');
        } else {
            mesh.roundedBox(grain, [-radius, high - 0.03, -radius], [radius, high, radius], 0.008, 1);
            for (const [x, z] of corners(radius - 0.03, radius - 0.03))
                mesh.box(grain, [x - 0.015, 0, z - 0.015], [x + 0.015, high - 0.03, z + 0.015]);
            if (random.chance(0.5))
                mesh.box(grain, [-radius + 0.03, 0.15, -radius + 0.03], [radius - 0.03, 0.17, radius - 0.03]);
            context.addBoxCollider({ x0: -radius, z0: -radius, x1: radius, z1: radius });
            context.addSurface(rectOf(-radius + 0.03, -radius + 0.03, radius - 0.03, radius - 0.03), high, 'table');
        }
        context.withDetail('sideTableFittings', () => {
            if (round) {
                mesh.cylinder('brass', [0, 0], radius * 0.78, [high, high + 0.002], { segments: 12 });
            } else {
                for (const z of [-radius + 0.03, radius - 0.03])
                    mesh.box(grain, [-radius + 0.03, high - 0.1, z - 0.008], [radius - 0.03, high - 0.03, z + 0.008]);
                for (const x of [-radius + 0.03, radius - 0.03])
                    mesh.box(grain, [x - 0.008, high - 0.1, -radius + 0.03], [x + 0.008, high - 0.03, radius - 0.03]);
                mesh.box('brass', [-radius + 0.05, high, -radius + 0.05], [radius - 0.05, high + 0.002, radius - 0.05]);
            }
        });
    });

/** The leather handles, hasp and studs of a steamer trunk. */
const drawTrunkFittings = (mesh: ChunkContext['mesh'], wide: number, high: number, deep: number): void => {
    for (const side of [-1, 1]) {
        mesh.tube(
            'fabricDark',
            [side * (wide + 0.002), high * 0.7, -0.07],
            [side * (wide + 0.035), high * 0.7 - 0.02, -0.07],
            0.007,
            4,
        );
        mesh.tube(
            'fabricDark',
            [side * (wide + 0.002), high * 0.7, 0.07],
            [side * (wide + 0.035), high * 0.7 - 0.02, 0.07],
            0.007,
            4,
        );
        mesh.tube(
            'fabricDark',
            [side * (wide + 0.035), high * 0.7 - 0.02, -0.07],
            [side * (wide + 0.035), high * 0.7 - 0.02, 0.07],
            0.008,
            4,
        );
    }
    mesh.roundedBox('brass', [-0.025, high - 0.1, deep], [0.025, high - 0.02, deep + 0.008], 0.003, 1);
    mesh.tube('brass', [-wide + 0.02, high + 0.03, deep + 0.012], [wide - 0.02, high + 0.03, deep + 0.012], 0.006, 4);
    for (const x of [-wide + 0.08, wide - 0.08])
        for (let stud = 0; stud < 5; stud++)
            mesh.sphere('brass', [x + 0.03, 0.1 + stud * ((high - 0.14) / 4), deep + 0.006], 0.006, 4);
};

/** A steamer trunk with its straps and corners, shut, or its lid thrown back on a few old clothes. */
export const addTrunk = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const hide = random.pick(['woodPanel', 'fabricDark', 'cardboard', 'velvet', 'leaf'] as const);
        const [wide, deep, high] = [random.range(0.4, 0.5), random.range(0.25, 0.3), random.range(0.38, 0.5)];
        const open = random.chance(0.25);
        mesh.roundedBox(hide, [-wide, 0.04, -deep], [wide, high, deep], 0.02, 1);
        for (const x of [-wide + 0.08, wide - 0.08])
            mesh.box('brass', [x - 0.02, 0.04, -deep - 0.005], [x + 0.02, high + 0.003, deep + 0.005]);
        for (const [x, z] of corners(wide, deep))
            mesh.box('brass', [x - 0.03, 0, z - 0.03], [x + 0.03, 0.06, z + 0.03]);
        if (open) {
            mesh.orientedBox(hide, [0, high + 0.2, -deep - 0.08], [wide * 2, 0.05, 0.5], [-1.3, 0, 0], 0.01);
            mesh.orientedBox(
                random.pick(['fabric', 'damask', 'linen'] as const),
                [0, high + 0.01, 0],
                [wide * 1.7, 0.05, deep * 1.7],
                [0, random.range(-0.2, 0.2), 0],
                0.02,
            );
        } else {
            mesh.roundedBox(hide, [-wide - 0.01, high, -deep - 0.01], [wide + 0.01, high + 0.1, deep + 0.01], 0.04, 1);
            mesh.box('brass', [-0.03, high + 0.04, deep], [0.03, high + 0.08, deep + 0.015]);
            context.addSurface(rectOf(-wide + 0.08, -deep + 0.05, wide - 0.08, deep - 0.05), high + 0.1, 'table');
        }
        context.withDetail(
            'trunkFittings',
            () => {
                drawTrunkFittings(mesh, wide, high, deep);
            },
            true,
        );
        context.addBoxCollider({ x0: -wide - 0.02, z0: -deep - 0.02, x1: wide + 0.02, z1: deep + 0.02 });
    });

/** A round footstool, or a square one, stuffed and tufted, short on its legs. */
export const addFootstool = (context: ChunkContext, placement: PropPlacement, cover?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const cloth = cover ?? random.pick(['velvet', 'fabric', 'damask', 'fabricDark', 'sofaOat'] as const);
        const high = random.range(0.28, 0.4);
        const radius = random.range(0.22, 0.3);
        const wood = random.pick(['teak', 'woodPanel', 'brass'] as const);
        const round = random.chance(0.5);
        if (round) {
            mesh.cylinder(cloth, [0, 0], radius, [high - 0.14, high], { segments: 12 });
            context.addCircleCollider([0, 0], radius);
            context.addSurface(rectOf(-radius * 0.6, -radius * 0.6, radius * 0.6, radius * 0.6), high, 'seat');
        } else {
            mesh.roundedBox(cloth, [-radius, high - 0.14, -radius], [radius, high, radius], 0.05, 1);
            context.addBoxCollider({ x0: -radius, z0: -radius, x1: radius, z1: radius });
            context.addSurface(rectOf(-radius + 0.04, -radius + 0.04, radius - 0.04, radius - 0.04), high, 'seat');
        }
        for (const [x, z] of corners(radius * 0.7, radius * 0.7))
            mesh.cylinder(wood, [x, z], 0.02, [0, high - 0.14], { segments: 6, topRadius: 0.03 });
        context.withDetail('footstoolFittings', () => {
            if (round) {
                mesh.torus(cloth, [0, high, 0], radius, 0.01, { axis: 'y' });
                mesh.torus(cloth, [0, high - 0.14, 0], radius, 0.008, { axis: 'y' });
            } else {
                for (const [x, z] of corners(radius - 0.05, radius - 0.05)) {
                    mesh.tube(cloth, [x, high - 0.005, z], [-x, high - 0.005, z], 0.008, 4);
                    mesh.tube(cloth, [x, high - 0.005, z], [x, high - 0.005, -z], 0.008, 4);
                }
            }
            for (const [x, z] of corners(radius * 0.35, radius * 0.35))
                mesh.sphere('fabricDark', [x, high + 0.003, z], 0.014, 5);
            for (const [x, z] of corners(radius * 0.7, radius * 0.7))
                mesh.cylinder('brass', [x, z], 0.022, [0, 0.012], { segments: 6 });
        });
    });
