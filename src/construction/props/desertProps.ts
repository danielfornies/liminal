import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBacklitPanel, type BacklitGlass } from '../elements/backlit';
import { addLimb, wanderingPath } from '../elements/nature';

/**
 * What lies in the desert: palms at a spring, a water tower rusting on its legs, a motel with its sign,
 * pillars of eroded rock, cacti, the ribs of something large, and salt.
 */

/** A palm: a curved ringed trunk and a crown of arching fronds, its dead ones hanging down. */
export const addPalm = (context: ChunkContext, placement: PropPlacement, height = 5.5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lean: Vec2 = [random.range(-0.9, 0.9), random.range(-0.9, 0.9)];
        const top: Vec3 = [lean[0], height, lean[1]];
        const trunk = wanderingPath(context, [0, -0.2, 0], top, { steps: 3, wander: 0.04 });
        addLimb(context, 'bark', trunk, { radii: [0.22, 0.13], flare: 0.5, gnarl: 0.05, sides: 8, rings: 8 });
        const fronds = random.integer(8, 12);
        for (let frond = 0; frond < fronds; frond++) {
            const angle = (frond / fronds) * Math.PI * 2 + random.range(-0.2, 0.2);
            const dead = random.chance(0.15);
            const droop = dead ? random.range(1.1, 1.5) : random.range(-0.2, 0.9);
            const length = random.range(2.3, 3.4);
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const mid: Vec3 = [
                top[0] + c * length * 0.5,
                top[1] + length * (0.25 - droop * 0.05),
                top[2] + s * length * 0.5,
            ];
            const tip: Vec3 = [top[0] + c * length, top[1] - droop * length * 0.35, top[2] + s * length];
            const leaf: MaterialKey = dead ? 'deadwood' : 'palmFrond';
            mesh.taperedTube('deadwood', top, mid, [0.02, 0.012], 4);
            mesh.taperedTube('deadwood', mid, tip, [0.012, 0.005], 4);
            for (const [a, b] of [
                [top, mid],
                [mid, tip],
            ] as const)
                mesh.orientedBox(
                    leaf,
                    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.02, (a[2] + b[2]) / 2],
                    [0.5, 0.01, Math.hypot(b[0] - a[0], b[2] - a[2]) + 0.1],
                    [0, -angle - Math.PI / 2 + Math.PI, 0],
                );
        }
        for (let date = random.integer(0, 5); date > 0; date--)
            mesh.sphere(
                'pumpkin',
                [top[0] + random.range(-0.2, 0.2), top[1] - 0.2, top[2] + random.range(-0.2, 0.2)],
                0.05,
                5,
            );
        context.addCircleCollider([0, 0], 0.25);
    });

/** A saguaro or a prickly pear: ribbed green arms rising off a trunk, or a stack of flat pads. */
export const addCactus = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        if (random.chance(0.35)) {
            for (let pad = 0, pads = random.integer(3, 7), at: Vec3 = [0, 0.2, 0]; pad < pads; pad++) {
                mesh.ellipsoid(
                    'cropGreen',
                    [at[0], at[1], at[2]],
                    [0.22, 0.28, 0.04],
                    [0, 1, 0],
                    random.range(0, 3),
                    7,
                );
                at = [
                    at[0] + random.range(-0.25, 0.25),
                    at[1] + random.range(0.2, 0.35),
                    at[2] + random.range(-0.05, 0.05),
                ];
            }
            context.addCircleCollider([0, 0], 0.3);
            return;
        }
        const height = random.range(2.2, 4.2);
        mesh.cylinder('cropGreen', [0, 0], 0.22, [0, height], { topRadius: 0.17, segments: 10 });
        mesh.sphere('cropGreen', [0, height, 0], 0.17, 8);
        for (let arm = random.integer(0, 3); arm > 0; arm--) {
            const [side, y] = [random.pick([-1, 1]), random.range(0.9, height * 0.65)];
            mesh.tube('cropGreen', [0, y, 0], [side * 0.55, y + 0.1, 0], 0.11, 8);
            mesh.tube('cropGreen', [side * 0.55, y + 0.1, 0], [side * 0.55, y + random.range(0.7, 1.4), 0], 0.11, 8);
        }
        context.addCircleCollider([0, 0], 0.35);
    });

/** A water tower on four rusted legs, braced across, a ladder up one of them, its tank patched and streaked. */
export const addWaterTower = (context: ChunkContext, placement: PropPlacement, height = 9): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const leg = 1.5;
        const steel: MaterialKey = random.pick(['metalRust', 'metalRust', 'metalPaint'] as const);
        for (const [sx, sz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            mesh.tube(steel, [sx * leg, 0, sz * leg], [sx * leg * 0.8, height, sz * leg * 0.8], 0.07, 6);
            mesh.cylinder('concrete', [sx * leg, sz * leg], 0.25, [-0.1, 0.3], { segments: 8 });
            context.addCircleCollider([sx * leg, sz * leg], 0.15);
        }
        for (const y of [height * 0.3, height * 0.62]) {
            const half = leg * (1 - 0.2 * (y / height));
            for (const [x0, z0, x1, z1] of [
                [-1, -1, 1, -1],
                [1, -1, 1, 1],
                [1, 1, -1, 1],
                [-1, 1, -1, -1],
            ]) {
                mesh.tube(steel, [x0 * half, y, z0 * half], [x1 * half, y, z1 * half], 0.03, 4);
                if (random.chance(0.85))
                    mesh.tube(steel, [x0 * half, y - height * 0.3, z0 * half], [x1 * half, y, z1 * half], 0.012, 3);
            }
        }
        const radius = 1.9;
        mesh.cylinder('rustedTank', [0, 0], radius, [height, height + 2.2], { segments: 18 });
        mesh.lathe(
            'rustedTank',
            [0, height + 2.2, 0],
            [
                [radius, 0],
                [radius * 0.7, 0.35],
                [0.25, 0.65],
                [0, 0.65],
            ],
            18,
        );
        mesh.lathe(
            'rustedTank',
            [0, height, 0],
            [
                [radius, 0],
                [radius * 0.6, -0.4],
                [0.2, -0.6],
                [0, -0.6],
            ],
            18,
        );
        mesh.tube('metalDark', [0, height - 0.5, 0], [0, 0.4, 0], 0.12, 8);
        for (const y of [height + 0.5, height + 1.3, height + 1.9])
            mesh.torus('metalDark', [0, y, 0], radius + 0.02, 0.025, { axis: 'y' });
        // A ladder up the +z legs to the catwalk, its lowest rungs gone so no one can reach it.
        const rungs = Math.round(height / 0.35);
        for (const x of [-0.25, 0.25])
            mesh.tube('metalDark', [x, 2, leg * 0.98], [x, height + 1.6, radius * 0.98], 0.015, 4);
        for (let rung = 6; rung < rungs; rung++) {
            const t = rung / rungs;
            mesh.tube(
                'metalDark',
                [-0.25, 2 + t * (height - 0.4), leg * 0.98 + t * 0.4],
                [0.25, 2 + t * (height - 0.4), leg * 0.98 + t * 0.4],
                0.01,
                4,
            );
        }
        if (random.chance(0.5))
            mesh.tube('rustedTank', [radius * 0.8, height - 0.1, 0.4], [radius * 0.8, 0.1, 0.4], 0.05, 5);
        context.addCircleCollider([0, 0], 0.4);
    });

/**
 * A motel sign: a tall post with a board that spells nothing, rings and bars of dead tube glass in its
 * frame, and a smaller board hung under it, VACANCY in no language.
 */
export const addMotelSign = (context: ChunkContext, placement: PropPlacement, lit = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(5, 7.5);
        const board: MaterialKey = random.pick(['fairRed', 'signEnamel', 'fairCream', 'fairTeal'] as const);
        mesh.cylinder('metalDark', [0, 0], 0.09, [0, height], { topRadius: 0.07, segments: 8 });
        mesh.roundedBox('metalDark', [-1.05, height - 1.45, -0.1], [1.05, height + 0.05, 0.1], 0.03, 1);
        mesh.box(board, [-0.98, height - 1.38, 0.1], [0.98, height - 0.02, 0.12]);
        const glyph: MaterialKey = lit ? random.pick(['neonAmber', 'neonRed', 'neonCyan'] as const) : 'deadBulb';
        const mark = random.weighted({ rings: 2, bars: 2, zigzag: 1.2, arrow: 1 });
        const [cx, cy] = [0, height - 0.7];
        if (mark === 'rings') {
            for (const x of [-0.5, 0, 0.5]) mesh.torus(glyph, [x, cy, 0.14], 0.2, 0.025, { axis: 'z' });
        } else if (mark === 'bars') {
            for (let bar = -3; bar <= 3; bar++)
                mesh.box(
                    glyph,
                    [bar * 0.2 - 0.04, cy - 0.45, 0.12],
                    [bar * 0.2 + 0.04, cy + 0.45 - Math.abs(bar) * 0.08, 0.16],
                );
        } else if (mark === 'zigzag') {
            for (let step = 0; step < 6; step++) {
                const [a, b] = [-0.75 + step * 0.3, -0.75 + (step + 1) * 0.3];
                mesh.tube(
                    glyph,
                    [a, cy + (step % 2 ? 0.3 : -0.3), 0.15],
                    [b, cy + (step % 2 ? -0.3 : 0.3), 0.15],
                    0.025,
                    5,
                );
            }
        } else {
            mesh.tube(glyph, [-0.8, cy, 0.15], [0.7, cy, 0.15], 0.03, 5);
            mesh.tube(glyph, [0.7, cy, 0.15], [0.4, cy + 0.35, 0.15], 0.03, 5);
            mesh.tube(glyph, [0.7, cy, 0.15], [0.4, cy - 0.35, 0.15], 0.03, 5);
        }
        mesh.box('metalDark', [cx - 0.55, height - 2.1, 0.02], [cx + 0.55, height - 1.55, 0.06]);
        mesh.box(
            random.pick(['fairRed', 'neonGreen', 'fairCream'] as const),
            [cx - 0.5, height - 2.05, 0.06],
            [cx + 0.5, height - 1.6, 0.08],
        );
        context.addCircleCollider([0, 0], 0.15);
    });

/**
 * A single-storey motel block of `rooms` doors under a flat roof and a veranda, each door numbered with a
 * glyph, curtains drawn. Now and then one window glows with the sun behind its frosted glass.
 */
export const addMotelBlock = (
    context: ChunkContext,
    placement: PropPlacement,
    rooms: number,
    glass?: BacklitGlass,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const width = 3.3;
        const half = (rooms * width) / 2;
        const wall: MaterialKey = random.pick(['adobeWhite', 'whitewash', 'fairCream', 'adobe'] as const);
        mesh.box(wall, [-half, 0, -3], [half, 2.7, -0.2], ['bottom']);
        mesh.box('concrete', [-half - 0.1, 2.7, -3.1], [half + 0.1, 2.85, 1.2]);
        for (let post = 0; post <= rooms; post++) {
            const x = -half + post * width;
            mesh.box('metalPaint', [x - 0.05, 0, 1.05], [x + 0.05, 2.7, 1.15]);
            context.addCircleCollider([x, 1.1], 0.07);
        }
        for (let room = 0; room < rooms; room++) {
            const x = -half + (room + 0.5) * width;
            const paint: MaterialKey = random.pick([
                'fairRed',
                'fairTeal',
                'fairBlue',
                'darkPaint',
                'fairYellow',
            ] as const);
            mesh.box(paint, [x - 0.5, 0, -0.22], [x + 0.5, 2.1, -0.18]);
            mesh.box('brass', [x + 0.35, 1, -0.17], [x + 0.42, 1.05, -0.15]);
            mesh.box('plasticWhite', [x - 0.12, 2.25, -0.2], [x + 0.12, 2.45, -0.18]);
            mesh.box('darkPaint', [x - 0.04, 2.3, -0.18], [x + 0.04, 2.4, -0.17]);
            if (glass && random.chance(0.5))
                addBacklitPanel(context, [x + 1.4, -0.22], [x + 0.65, -0.22], [0.9, 1.9], {
                    glass,
                    frame: 'metalPaint',
                    strength: 0.7,
                });
            else {
                mesh.box('glass', [x + 0.65, 0.9, -0.2], [x + 1.4, 1.9, -0.19]);
                mesh.box(
                    random.pick(['fairRed', 'chintz', 'ticking', 'fabricDark'] as const),
                    [x + 0.65, 1.2, -0.19],
                    [x + 1.4, 1.9, -0.185],
                );
            }
        }
        context.addBoxCollider({ x0: -half, z0: -3, x1: half, z1: -0.15 });
    });

/** A great ribcage half sunk in the sand: curved bones standing up from a spine that runs along x. */
export const addRibcage = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const ribs = random.integer(5, 9);
        const [size, spacing] = [random.range(0.9, 1.7), random.range(0.4, 0.6)];
        mesh.tube('bleachedWood', [-ribs * spacing * 0.5 - 0.3, 0.1, 0], [ribs * spacing * 0.5 + 0.3, 0.1, 0], 0.07, 6);
        for (let rib = 0; rib < ribs; rib++) {
            if (random.chance(0.12)) continue;

            const x = (rib - (ribs - 1) / 2) * spacing;
            const reach = size * (1 - Math.abs(rib - ribs / 2) / ribs);
            for (const side of [-1, 1]) {
                const points: Vec3[] = [0, 0.3, 0.6, 0.85, 1].map((t) => [
                    x,
                    0.1 + Math.sin(t * Math.PI * 0.55) * reach * 1.1,
                    side * (Math.sin(t * Math.PI * 0.5) * reach * 0.7),
                ]);
                for (let index = 0; index + 1 < points.length; index++)
                    mesh.taperedTube(
                        'bleachedWood',
                        points[index],
                        points[index + 1],
                        [0.04 - index * 0.007, 0.035 - index * 0.007],
                        5,
                    );
            }
        }
        mesh.ellipsoid('bleachedWood', [ribs * spacing * 0.5 + 0.6, 0.25, 0], [0.45, 0.25, 0.22], [0, 1, 0], 0, 8);
        context.addCircleCollider([0, 0], 0.5);
    });

/** Shards of salt: a heap of white crystal plates, edge-up, pink at the foot, or a single crusted block. */
export const addSaltHeap = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let shard = random.integer(6, 14); shard > 0; shard--) {
            const reach = random.range(0, 0.7);
            const angle = random.range(0, Math.PI * 2);
            const size = random.range(0.18, 0.5);
            mesh.orientedBox(
                'saltCrust',
                [Math.cos(angle) * reach, size * 0.45, Math.sin(angle) * reach],
                [size, size * random.range(0.8, 1.6), 0.05],
                [random.range(-0.5, 0.5), random.range(0, 3.1), random.range(-0.6, 0.6)],
                0.01,
            );
        }
        context.addCircleCollider([0, 0], 0.55);
    });

/** An old petrol pump with a glass dial and its hose hanging to the ground, the sand banked against its foot. */
export const addPetrolPump = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint: MaterialKey = random.pick(['fairRed', 'plasticYellow', 'carTeal', 'carCream'] as const);
        mesh.roundedBox(paint, [-0.25, 0, -0.2], [0.25, 1.5, 0.2], 0.03, 1);
        mesh.roundedBox('chrome', [-0.28, 1.5, -0.23], [0.28, 1.6, 0.23], 0.02, 1);
        mesh.ellipsoid(random.chance(0.5) ? 'glass' : 'plasticWhite', [0, 1.9, 0], [0.25, 0.25, 0.2], [0, 1, 0], 0, 10);
        mesh.box('metalDark', [-0.2, 1.1, 0.2], [0.2, 1.4, 0.22]);
        mesh.tube('rubber', [0.25, 1, 0.1], [0.5, 0.6, 0.15], 0.02, 5);
        mesh.tube('rubber', [0.5, 0.6, 0.15], [0.55, 0.03, random.range(0.2, 0.5)], 0.02, 5);
        context.addBoxCollider({ x0: -0.3, z0: -0.25, x1: 0.3, z1: 0.25 });
    });

/** A stone obelisk, leaning, its sides carved with columns of marks that spell nothing, the tip broken off. */
export const addObelisk = (context: ChunkContext, placement: PropPlacement, height = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone: MaterialKey = random.pick(['sandstone', 'concrete', 'marbleWhite'] as const);
        mesh.box('concrete', [-0.6, 0, -0.6], [0.6, 0.35, 0.6]);
        mesh.cylinder(stone, [0, 0], 0.4, [0.35, height], { topRadius: 0.24, segments: 4 });
        if (random.chance(0.7))
            mesh.cylinder(stone, [0, 0], 0.24, [height, height + 0.5], {
                topRadius: random.chance(0.5) ? 0.02 : 0.2,
                segments: 4,
            });
        for (let column = 0; column < 3; column++)
            for (let mark = 0; mark < Math.floor(height * 2); mark++)
                if (random.chance(0.6))
                    mesh.box(
                        'darkPaint',
                        [-0.12 + column * 0.12, 0.6 + mark * 0.4, 0.37 - mark * 0.02],
                        [-0.07 + column * 0.12, 0.7 + mark * 0.4, 0.38 - mark * 0.02],
                    );
        context.addCircleCollider([0, 0], 0.55);
    });
