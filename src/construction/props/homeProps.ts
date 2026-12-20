import { furnitureOf } from '../../design/furnitureLooks';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { drawCushion } from '../elements/soft';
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
        const open = random.chance(0.7);
        const knob = random.pick(['brass', 'brass', 'chrome', 'metalDark'] as const);
        if (kind === 'sliding') {
            mesh.box(grain, [-hx + 0.01, 0.1, 0.27], [0.03, height - 0.02, 0.29]);
            mesh.box(grain, [-0.03, 0.1, 0.29], [hx - 0.01, height - 0.02, 0.31]);
            mesh.box(knob, [-0.1, 1.0, 0.29], [-0.08, 1.2, 0.3]);
            mesh.box(knob, [0.08, 1.0, 0.31], [0.1, 1.2, 0.32]);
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
                    mesh.withFrame({ position: [x0, 0.3], turns: 0, pose: { yaw: random.range(-1.6, -0.5) } }, () => {
                        mesh.box(grain, [0, 0.1, -0.015], [x1 - x0, height - 0.02, 0.015]);
                        if (kind === 'mirrored')
                            mesh.box('chrome', [0.04, 0.3, 0.015], [x1 - x0 - 0.04, height - 0.3, 0.02]);
                    });
                } else {
                    mesh.box(grain, [x0, 0.1, 0.27], [x1, height - 0.02, 0.3]);
                    if (kind === 'mirrored')
                        mesh.box('chrome', [x0 + 0.04, 0.3, 0.3], [x1 - 0.04, height - 0.3, 0.304]);
                    const side = doors.length === 1 ? hx - 0.1 : index === 0 ? -0.06 : 0.06;
                    mesh.box(knob, [side - 0.01, 1.0, 0.3], [side + 0.01, 1.15, 0.32]);
                }
            });
        }
        context.addBoxCollider({ x0: -hx - 0.03, z0: -0.32, x1: hx + 0.03, z1: 0.31 });
    });

/** A full-length mirror swung between two posts on splayed feet, or leaned on its own easel; sometimes cracked or draped. */
export const addStandingMirror = (context: ChunkContext, placement: PropPlacement, tilt?: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lean = tilt ?? random.range(0.04, 0.2);
        const frame = random.pick(['woodPanel', 'woodPanel', 'teak', 'brass', 'chrome', 'birch'] as const);
        const [high, wide] = [random.range(1.05, 1.4), random.range(0.5, 0.64)];
        if (random.chance(0.65))
            for (const side of [-1, 1]) {
                const x = side * (wide / 2 + 0.06);
                mesh.tube(frame, [x, 0.02, 0], [x, high + 0.4, 0], 0.025, 6);
                mesh.box(frame, [x - 0.03, 0, -0.25], [x + 0.03, 0.04, 0.25]);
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
        const half = wide / 2;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: -lean } },
            () => {
                mesh.box('chrome', [-half, 0, -0.01], [half, high, 0.01]);
                mesh.box(frame, [-half - 0.03, -0.03, -0.02], [-half, high + 0.03, 0.02]);
                mesh.box(frame, [half, -0.03, -0.02], [half + 0.03, high + 0.03, 0.02]);
                mesh.box(frame, [-half, high, -0.02], [half, high + 0.03, 0.02]);
                mesh.box(frame, [-half, -0.03, -0.02], [half, 0, 0.02]);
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
        context.addBoxCollider({ x0: -0.36, z0: -0.25, x1: 0.36, z1: 0.22 });
    });

/** A little table with a telephone on it, its receiver off the hook and hanging on its cord, or put back. */
export const addTelephoneTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('telephone', [0, 0.8, 0]);
        const wood = random.pick(['teak', 'teak', 'woodPanel', 'birch', 'metalDark'] as const);
        const side = random.pick([-1, 1] as const);
        const phone = random.pick(['rubber', 'plasticWhite', 'plasticBeige', 'signalRed'] as const);
        if (random.chance(0.35)) {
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
        context.addBoxCollider({ x0: -0.23, z0: -0.18, x1: 0.23, z1: 0.18 });
        context.addSurface(side > 0 ? rectOf(-0.2, -0.14, -0.04, 0.14) : rectOf(0.04, -0.14, 0.2, 0.14), 0.71, 'table');
        context.addSurface(rectOf(-0.18, -0.13, 0.18, 0.13), 0.22, 'shelf');
    });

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
            for (const y of [top - 0.55, top - 0.4, top - 0.22])
                mesh.torus(metal, [cx, y, 0], radius, 0.005, { axis: 'y' });
            mesh.cylinder(metal, [cx, 0], radius + 0.01, [top - 0.58, top - 0.55], { segments: 14 });
            mesh.tube(metal, [cx - 0.12, top - 0.42, 0], [cx + 0.12, top - 0.42, 0], 0.004, 4);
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
            },
            0,
        );
        context.addCircleCollider([0, 0], 0.4);
        context.addSeat([0, 0.47, 0.02]);
        context.addSurface(rectOf(-0.2, -0.18, 0.2, 0.2), cushion ? 0.5 : 0.47, 'seat');
    });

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
        context.addCircleCollider([0, 0], 0.26);
    });

/** A stand of coat hooks, bentwood or brass, a coat, a hat or an umbrella still hanging from it. */
export const addCoatStand = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['woodPanel', 'woodPanel', 'teak', 'brass', 'metalDark'] as const);
        const hooks = random.integer(3, 6);
        const high = random.range(1.7, 1.95);
        for (let leg = 0; leg < 4; leg++) {
            const angle = (leg / 4) * Math.PI * 2 + Math.PI / 4;
            mesh.tube(wood, [0, 0.3, 0], [Math.cos(angle) * 0.3, 0.01, Math.sin(angle) * 0.3], 0.017, 5);
        }
        mesh.tube(wood, [0, 0, 0], [0, high, 0], 0.022, 6);
        mesh.sphere(wood, [0, high + 0.02, 0], 0.035, 8);
        for (let hook = 0; hook < hooks; hook++) {
            const angle = (hook / hooks) * Math.PI * 2;
            mesh.tube(
                wood,
                [0, high - 0.15, 0],
                [Math.cos(angle) * 0.16, high - 0.07, Math.sin(angle) * 0.16],
                0.012,
                5,
            );
        }
        if (random.chance(0.7)) {
            mesh.shapedLathe(
                random.pick(['fabricDark', 'velvet', 'fabric', 'damask'] as const),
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
        if (random.chance(0.35))
            mesh.cylinder(
                random.pick(['fabricDark', 'woodPanel', 'rubber'] as const),
                [-0.12, 0.09],
                0.09,
                [high - 0.06, high + 0.03],
                { segments: 8, topRadius: 0.065 },
            );
        if (random.chance(0.25)) {
            // An umbrella hooked by its handle.
            mesh.tube('fabricDark', [-0.1, high - 0.1, -0.12], [-0.12, high - 0.9, -0.14], 0.012, 4);
            mesh.cylinder('fabricDark', [-0.12, -0.14], 0.05, [high - 1.0, high - 0.5], {
                segments: 6,
                topRadius: 0.02,
            });
        }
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
        if (random.chance(0.5)) {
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
        context.addBoxCollider({ x0: -0.23, z0: -0.23, x1: 0.23, z1: 0.23 });
    });

/** An iron bedstead with a thin mattress and one pillow, as in a ward or a dormitory; stripped, made or slept in. */
export const addIronBed = (context: ChunkContext, placement: PropPlacement, frame?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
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
        context.addBoxCollider({ x0: -0.47, z0: -1.02, x1: 0.47, z1: 1.02 });
        if (state <= 0.55) context.addSurface(rectOf(-0.4, -0.5, 0.4, 0.9), 0.53, 'bed');
        else if (state >= 0.8) context.addSurface(rectOf(-0.4, -0.5, 0.4, 0.5), 0.53, 'bed');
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
        context.addCircleCollider([0, -0.1], 0.3);
    });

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
                mesh.cylinder(leather, [0, 0], 0.22, [0, 0.26], { segments: 10 });
                mesh.cylinder('brass', [0, 0], 0.225, [0.12, 0.135], { segments: 10 });
                y = 0.26;
                reach = 0.22;
                continue;
            }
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
        for (let row = 0; row < rows; row++) {
            const y = 0.12 + row * gap;
            const pull = row === ajar ? random.range(0.03, 0.06) : 0;
            mesh.box('darkPaint', [-wide + 0.03, y + 0.01, 0.24 + pull], [wide - 0.03, y + gap - 0.02, 0.255 + pull]);
            for (const x of [-0.14, 0.14]) mesh.sphere(knob, [x, y + gap / 2, 0.265 + pull], 0.018, 6);
            if (pull)
                mesh.box(
                    'fabric',
                    [-wide + 0.08, y + gap * 0.4, 0.2 + pull * 0.5],
                    [-wide + 0.35, y + gap * 0.55, 0.255 + pull],
                );
        }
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
        if (random.chance(0.5)) {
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
    });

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
        if (random.chance(0.5)) {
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
    });
