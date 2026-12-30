import { CircleGeometry, Matrix4 } from 'three';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addLeafClump, addLimb, type Foliage } from '../elements/nature';
import { drawCushion } from '../elements/soft';

/** What is set out on the terraces of the convent on the cliff, and what grows there. */

/** A column of the convent's colonnades: fat, white and roughly plastered, thinner towards its head. */
export const addWhiteColumn = (context: ChunkContext, [x, z]: Vec2, height: number, radius = 0.29): void => {
    const foot = context.standingHeight([x, z]);
    context.mesh.lathe(
        'conventWhite',
        [x, foot - 0.3, z],
        [
            [radius * 1.04, 0],
            [radius, height * 0.3],
            [radius * 0.97, height * 0.65],
            [radius * 0.9, height + 0.3],
            [0, height + 0.3],
        ],
        18,
    );
    context.addCircleCollider([x, z], radius);
};

/** A tree out of its own seed-bed in a square pot of moulded clay, white pebbles round its foot: an olive clipped to a ball. */
export const addPottedOlive = (context: ChunkContext, placement: PropPlacement, height = 2.5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, tall] = [0.31, 0.62];
        mesh.roundedBox('terracotta', [-half, 0, -half], [half, tall - 0.08, half], 0.02);
        mesh.roundedBox('terracotta', [-half - 0.04, tall - 0.1, -half - 0.04], [half + 0.04, tall, half + 0.04], 0.03);
        for (const [x, z] of [
            [0, half],
            [0, -half],
            [half, 0],
            [-half, 0],
        ])
            mesh.ellipsoid('terracotta', [x, 0.28, z], [x ? 0.02 : 0.12, 0.12, z ? 0.02 : 0.12], [0, 1, 0], 0, 10);
        for (let pebble = 0; pebble < 16; pebble++)
            mesh.ellipsoid(
                'marbleWhite',
                [random.range(-0.25, 0.25), tall + 0.01, random.range(-0.25, 0.25)],
                [random.range(0.03, 0.05), 0.025, random.range(0.03, 0.05)],
                [0, 1, 0],
                random.range(0, 3),
                6,
            );
        const heart: Vec3 = [0, height - 0.45, 0];
        addLimb(
            context,
            'bark',
            [
                [0, tall - 0.05, 0],
                [0.03, height * 0.5, 0.02],
                [0, height - 0.6, 0],
            ],
            { radii: [0.035, 0.025], sides: 6 },
        );
        for (let clump = 0; clump < 5; clump++) {
            const angle = (clump / 4) * Math.PI * 2;
            const out = clump < 4 ? 0.26 : 0;
            addLeafClump(
                context,
                'foliageOlive',
                [Math.cos(angle) * out, heart[1] + (clump < 4 ? -0.05 : 0.22), Math.sin(angle) * out],
                { radii: [0.36, 0.34, 0.36], cover: 0.9 },
                heart,
            );
        }
        context.addBoxCollider(rectAround([0, 0], half + 0.04), { top: 1.6 });
    });

/** A round pot of clay with something in flower or in leaf in it. */
export const addClayPot = (
    context: ChunkContext,
    placement: PropPlacement,
    { size = 0.26, leaves = 'leaf', tall = 0.45 }: { size?: number; leaves?: Foliage; tall?: number } = {},
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.lathe(
            'terracotta',
            [0, 0, 0],
            [
                [size * 0.62, 0],
                [size * 0.92, size * 1.35],
                [size * 1.08, size * 1.38],
                [size * 1.08, size * 1.62],
                [size * 0.92, size * 1.62],
                [size * 0.9, size * 1.45],
                [0, size * 1.45],
            ],
            14,
        );
        const rim = size * 1.5;
        addLeafClump(context, leaves, [0, rim + tall * 0.42, 0], {
            radii: [size * 1.15, tall * 0.55, size * 1.15],
            cover: 1.2,
        });
        context.addCircleCollider([0, 0], size, { top: rim + tall * 0.6 });
    });

/** A long slatted bench of dark wood with curved arms, its back to the frame's rear. */
export const addTerraceBench = (context: ChunkContext, placement: PropPlacement, length = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        const wood = 'walnut';
        for (const x of [-half + 0.04, half - 0.04]) {
            mesh.tube(wood, [x, 0, 0.27], [x, 0.62, 0.25], 0.03, 4);
            mesh.tube(wood, [x, 0, -0.24], [x, 0.44, -0.22], 0.03, 4);
            mesh.tube(wood, [x, 0.42, -0.22], [x, 0.94, -0.36], 0.03, 4);
            mesh.tube(wood, [x, 0.62, 0.28], [x, 0.68, -0.28], 0.032, 4);
            mesh.tube(wood, [x, 0.12, 0.26], [x, 0.12, -0.23], 0.02, 4);
        }
        mesh.box(wood, [-half, 0.36, 0.2], [half, 0.42, 0.26]);
        mesh.box(wood, [-half, 0.36, -0.26], [half, 0.42, -0.2]);
        mesh.tube(wood, [-half, 0.94, -0.36], [half, 0.94, -0.36], 0.036, 5);
        mesh.tube(wood, [-half, 0.5, -0.24], [half, 0.5, -0.24], 0.022, 4);
        const slats = Math.round(length / 0.085);
        for (let slat = 0; slat <= slats; slat++) {
            const x = -half + 0.05 + ((length - 0.1) * slat) / slats;
            mesh.box(wood, [x - 0.02, 0.42, -0.24], [x + 0.02, 0.445, 0.27], ['bottom']);
            mesh.tube(wood, [x, 0.5, -0.24], [x, 0.93, -0.36], 0.013, 3);
        }
        context.addSeat([0, 0.45, 0], { span: half - 0.3 });
        context.addSurface({ x0: -half + 0.1, z0: -0.18, x1: half - 0.1, z1: 0.22 }, 0.445, 'seat');
        context.addBoxCollider({ x0: -half, z0: -0.36, x1: half, z1: 0.28 }, { top: 0.95 });
    });

/** A tub chair of plaited rope on four white legs, its open side to the front. */
export const addRopeChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const seat = 0.43;
        for (const [x, z] of [
            [-0.24, 0.24],
            [0.24, 0.24],
            [-0.22, -0.22],
            [0.22, -0.22],
        ])
            mesh.taperedTube('paintCream', [x * 1.16, 0, z * 1.16], [x, seat, z], [0.013, 0.018], 6);
        const around = 26;
        const rim = (step: number): Vec3 => {
            // From one arm round the back to the other.
            const angle = -0.35 + (step / around) * (Math.PI + 0.7);
            const back = Math.max(0, Math.sin(angle));
            return [Math.cos(angle) * 0.34, 0.66 + back * 0.14, -Math.sin(angle) * 0.34 + 0.02];
        };
        const foot = (step: number): Vec3 => {
            const angle = -0.35 + (step / around) * (Math.PI + 0.7);
            return [Math.cos(angle) * 0.265, seat, -Math.sin(angle) * 0.265 + 0.02];
        };
        for (let step = 0; step < around; step++) mesh.tube('chairRope', rim(step), rim(step + 1), 0.018, 5);
        for (let step = 0; step + 2 <= around; step++)
            for (const [start, end] of [
                [rim(step), foot(step + 2)],
                [rim(step + 2), foot(step)],
            ])
                mesh.tube('chairRope', start, end, 0.007, 3);
        mesh.cylinder('chairRope', [0, 0.02], 0.27, [seat - 0.04, seat], { segments: 18, capped: true });
        mesh.cylinder('terraceLinen', [0, 0.02], 0.24, [seat, seat + 0.045], { segments: 18, capped: true });
        context.addSeat([0, seat + 0.045, 0.02]);
        context.addSurface(rectAround([0, 0.03], 0.15), seat + 0.045, 'seat');
        context.addCircleCollider([0, 0], 0.32, { top: 0.8 });
    });

/** A round table on three bent legs of iron, its top of painted stone: lemons on blue. */
export const addLemonTable = (context: ChunkContext, placement: PropPlacement, radius = 0.52): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const top = 0.74;
        mesh.cylinder('conventStone', [0, 0], radius, [top - 0.035, top - 0.002], { segments: 32 });
        mesh.geometry(
            'lemonTable',
            new CircleGeometry(radius, 36),
            new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, top, 0),
        );
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2 + 0.4;
            const at = (out: number, up: number): Vec3 => [Math.cos(angle) * out, up, Math.sin(angle) * out];
            for (const [[a, b], [c, d]] of [
                [
                    [0.34, top - 0.04],
                    [0.16, 0.52],
                ],
                [
                    [0.16, 0.52],
                    [0.12, 0.34],
                ],
                [
                    [0.12, 0.34],
                    [0.34, 0],
                ],
            ] as [Vec2, Vec2][])
                mesh.tube('metalDark', at(a, b), at(c, d), 0.012, 5);
        }
        mesh.torus('metalDark', [0, 0.42, 0], 0.13, 0.009);
        context.addSurface(rectAround([0, 0], radius * 0.62), top, 'table');
        context.addCircleCollider([0, 0], radius - 0.06, { top });
    });

/** A low sofa, or an armchair where it is `seats` one, of square teak with loose linen cushions. */
export const addTeakSofa = (context: ChunkContext, placement: PropPlacement, seats: 1 | 2 | 3 = 1): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wide = 0.68;
        const half = (seats * wide) / 2 + 0.06;
        const wood = 'teak';
        for (const x of [-half, half]) {
            for (const z of [-0.38, 0.38]) mesh.box(wood, [x - 0.03, 0, z - 0.03], [x + 0.03, 0.62, z + 0.03]);
            mesh.box(wood, [x - 0.035, 0.6, -0.42], [x + 0.035, 0.645, 0.42]);
            mesh.box(wood, [x - 0.02, 0.2, -0.36], [x + 0.02, 0.26, 0.36]);
        }
        for (const z of [-0.38, 0.38]) mesh.box(wood, [-half, 0.22, z - 0.022], [half, 0.29, z + 0.022]);
        mesh.box(wood, [-half, 0.5, -0.405], [half, 0.56, -0.37]);
        mesh.box('terraceLinen', [-half + 0.03, 0.25, -0.36], [half - 0.03, 0.28, 0.36]);
        for (let seat = 0; seat < seats; seat++) {
            const x = (seat - (seats - 1) / 2) * wide;
            drawCushion(mesh, 'terraceLinen', [x, 0.36, 0.03], [wide - 0.02, 0.17, 0.74]);
            drawCushion(
                mesh,
                'terraceLinen',
                [x + random.range(-0.03, 0.03), 0.6, -0.27],
                [wide - 0.1, 0.44, 0.17],
                [-0.2, random.range(-0.08, 0.08), random.range(-0.06, 0.06)],
            );
        }
        context.addSeat([0, 0.44, 0.03], { span: Math.max(0, half - 0.4), posture: 'upright' });
        context.addSurface({ x0: -half + 0.15, z0: -0.1, x1: half - 0.15, z1: 0.3 }, 0.44, 'seat');
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.42, x1: half + 0.03, z1: 0.42 }, { top: 0.7 });
    });

/** The low square table the sofas stand round: four broad planks on turned feet. */
export const addTeakTable = (context: ChunkContext, placement: PropPlacement, half = 0.55): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const plank = (half * 2) / 4;
        for (let index = 0; index < 4; index++)
            mesh.box(
                'teak',
                [-half + index * plank + 0.004, 0.31, -half],
                [-half + (index + 1) * plank - 0.004, 0.345, half],
            );
        for (const x of [-1, 1])
            for (const z of [-1, 1])
                mesh.taperedTube(
                    'teak',
                    [x * (half - 0.08), 0, z * (half - 0.08)],
                    [x * (half - 0.08), 0.31, z * (half - 0.08)],
                    [0.028, 0.04],
                    8,
                );
        context.addSurface(rectAround([0, 0], half - 0.08), 0.345, 'table');
        context.addBoxCollider(rectAround([0, 0], half), { top: 0.35 });
    });

/** A rocking chair as wide as an armchair, bars of teak between black irons, cushioned in linen. */
export const addRockingLounger = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const x of [-0.36, 0.36]) {
            const arc = Array.from({ length: 9 }, (_, step): Vec3 => {
                const t = step / 8 - 0.5;
                return [x, 0.03 + t * t * 0.42, t * 1.3];
            });
            for (let step = 0; step < 8; step++) mesh.tube('metalDark', arc[step], arc[step + 1], 0.013, 4);
            mesh.tube('metalDark', arc[2], [x, 0.56, -0.3], 0.013, 4);
            mesh.tube('metalDark', arc[6], [x, 0.56, 0.34], 0.013, 4);
            mesh.box('teak', [x - 0.03, 0.55, -0.4], [x + 0.03, 0.585, 0.4]);
        }
        for (const [z, y] of [
            [-0.32, 0.42],
            [-0.37, 0.55],
            [-0.42, 0.68],
            [-0.47, 0.81],
        ])
            mesh.box('teak', [-0.36, y, z - 0.012], [0.36, y + 0.085, z + 0.012]);
        for (const z of [-0.22, -0.02, 0.18, 0.36]) mesh.box('teak', [-0.36, 0.3, z - 0.04], [0.36, 0.32, z + 0.04]);
        drawCushion(mesh, 'terraceLinen', [0, 0.38, 0.06], [0.66, 0.13, 0.66]);
        drawCushion(mesh, 'terraceLinen', [0, 0.72, -0.33], [0.64, 0.56, 0.13], [-0.36, 0, 0]);
        context.addSeat([0, 0.45, 0.04], { posture: 'reclined' });
        context.addSurface(rectAround([0, 0.1], 0.2), 0.45, 'seat');
        context.addBoxCollider({ x0: -0.38, z0: -0.52, x1: 0.38, z1: 0.46 }, { top: 0.85 });
    });

/** A basket of rusted iron pierced like the cloister's arches, wood stacked under it, and embers in it still. */
export const addFireBasket = (context: ChunkContext, placement: PropPlacement, radius = 0.55): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let log = 0; log < 12; log++) {
            const angle = (log / 12) * Math.PI * 2 + random.range(-0.1, 0.1);
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const y = 0.05 + (log % 2) * 0.1;
            mesh.tube('bark', [c * 0.1, y, s * 0.1], [c * (radius + 0.06), y, s * (radius + 0.06)], 0.05, 6, true);
        }
        mesh.cylinder('metalRust', [0, 0], radius + 0.12, [0.24, 0.28], { segments: 28, capped: true });
        const staves = 22;
        for (let stave = 0; stave < staves; stave++) {
            const at = (turn: number, up: number): Vec3 => {
                const angle = ((stave + turn) / staves) * Math.PI * 2;
                return [Math.cos(angle) * radius, up, Math.sin(angle) * radius];
            };
            mesh.tube('metalRust', at(0, 0.28), at(0, 0.42), 0.014, 4);
            mesh.tube('metalRust', at(0, 0.42), at(1, 0.6), 0.012, 4);
            mesh.tube('metalRust', at(0, 0.42), at(-1, 0.6), 0.012, 4);
            mesh.tube('metalRust', at(0, 0.6), at(0, 0.68), 0.014, 4);
        }
        for (const y of [0.42, 0.6, 0.68]) mesh.torus('metalRust', [0, y, 0], radius, 0.016);
        for (let coal = 0; coal < 12; coal++) {
            const [x, z] = [random.range(-0.3, 0.3), random.range(-0.3, 0.3)];
            mesh.ellipsoid('charredWood', [x, 0.34, z], [0.09, 0.05, 0.07], [0, 1, 0], coal, 6);
        }
        addGlow(context, 'ember', { behavior: steadyLight, lightPosition: [0, 0.7, 0], candela: 6 }, (slot) => {
            for (let coal = 0; coal < 7; coal++)
                mesh.ellipsoid(
                    slot,
                    [random.range(-0.24, 0.24), 0.37, random.range(-0.24, 0.24)],
                    [0.05, 0.03, 0.05],
                    [0, 1, 0],
                    0,
                    5,
                );
        });
        context.addCircleCollider([0, 0], radius + 0.12, { top: 0.7 });
    });

/** A fir from the shop in a clay pot, hung with small lights, cyclamen red and white set round its foot. */
export const addPottedFir = (context: ChunkContext, placement: PropPlacement, height = 3): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.lathe(
            'terracotta',
            [0, 0, 0],
            [
                [0.24, 0],
                [0.36, 0.42],
                [0.41, 0.43],
                [0.41, 0.52],
                [0, 0.52],
            ],
            16,
        );
        mesh.tube('bark', [0, 0.45, 0], [0, height - 0.1, 0], 0.035, 6);
        const tiers = Math.round(height * 3.4);
        for (let tier = 0; tier < tiers; tier++) {
            const t = tier / (tiers - 1);
            const reach = 0.12 + (1 - t) * height * 0.26;
            const y = 0.72 + (height - 0.75) * t;
            const boughs = Math.max(3, Math.round(3 + (1 - t) * 4));
            for (let bough = 0; bough < boughs; bough++) {
                const angle = tier * 1.1 + (bough / boughs) * Math.PI * 2;
                addLeafClump(
                    context,
                    'foliageDark',
                    [Math.cos(angle) * reach * 0.6, y - reach * 0.12, Math.sin(angle) * reach * 0.6],
                    { radii: [reach * 0.5, 0.13, reach * 0.5], cover: 0.6 },
                    [0, y - 0.5, 0],
                );
            }
        }
        for (let bulb = 0; bulb < 46; bulb++) {
            const t = random.next();
            const reach = 0.1 + (1 - t) * height * 0.26;
            const angle = bulb * 2.4;
            mesh.sphere(
                { material: 'bulbWarm', animation: steadyLight },
                [Math.cos(angle) * reach, 0.7 + (height - 0.8) * t, Math.sin(angle) * reach],
                0.014,
                4,
            );
        }
        for (let plant = 0; plant < 7; plant++) {
            const angle = (plant / 7) * Math.PI * 2;
            const at: Vec3 = [Math.cos(angle) * 0.68, 0.16, Math.sin(angle) * 0.68];
            addLeafClump(context, 'leaf', [at[0], 0.08, at[2]], { radii: [0.17, 0.1, 0.17], cover: 0.5 });
            for (let flower = 0; flower < 5; flower++)
                mesh.ellipsoid(
                    plant % 3 ? 'plasticRed' : 'petalPale',
                    [at[0] + random.range(-0.12, 0.12), random.range(0.18, 0.27), at[2] + random.range(-0.12, 0.12)],
                    [0.03, 0.035, 0.022],
                    [0, 1, 0],
                    flower,
                    5,
                );
        }
        context.addCircleCollider([0, 0], 0.72, { top: height });
    });

/** Red poinsettias as thick as a bush in a tall dark urn. */
export const addPoinsettiaUrn = (context: ChunkContext, placement: PropPlacement, height = 0.95): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.lathe(
            'metalDark',
            [0, 0, 0],
            [
                [0.16, 0],
                [0.27, height],
                [0.25, height],
                [0.24, height - 0.06],
                [0, height - 0.06],
            ],
            18,
        );
        addLeafClump(context, 'foliageDark', [0, height + 0.1, 0], { radii: [0.32, 0.18, 0.32], cover: 0.8 });
        for (let flower = 0; flower < 9; flower++) {
            const angle = flower * 2.4;
            const out = 0.3 * Math.sqrt((flower + 0.4) / 9);
            const heart: Vec3 = [Math.cos(angle) * out, height + 0.3 - out * 0.35, Math.sin(angle) * out];
            for (let petal = 0; petal < 7; petal++) {
                const turn = (petal / 7) * Math.PI * 2 + random.range(-0.15, 0.15);
                const [c, s] = [Math.cos(turn), Math.sin(turn)];
                const reach = petal % 2 ? 0.085 : 0.12;
                const tip: Vec3 = [heart[0] + c * reach, heart[1] - 0.02, heart[2] + s * reach];
                const side: Vec3 = [-s * 0.026, 0, c * 0.026];
                const middle: Vec3 = [heart[0] + c * reach * 0.5, heart[1] + 0.012, heart[2] + s * reach * 0.5];
                for (const [a, b] of [
                    [
                        [middle[0] + side[0], middle[1], middle[2] + side[2]],
                        [middle[0] - side[0], middle[1], middle[2] - side[2]],
                    ],
                ] as [Vec3, Vec3][])
                    for (const up of [1, -1]) {
                        mesh.triangle('plasticRed', [heart, a, b], [0, up, 0]);
                        mesh.triangle('plasticRed', [a, tip, b], [0, up, 0]);
                    }
            }
        }
        context.addCircleCollider([0, 0], 0.27, { top: height + 0.4 });
    });

/** An oil jar as high as a table, that nobody has kept oil in for years. */
export const addOilJar = (context: ChunkContext, placement: PropPlacement, height = 0.95): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.lathe(
            'terracotta',
            [0, 0, 0],
            [
                [0.15, 0],
                [0.3, 0.32],
                [0.35, 0.58],
                [0.28, 0.82],
                [0.17, 0.92],
                [0.2, 1],
                [0.16, 1],
                [0.14, 0.9],
                [0, 0.6],
            ].map(([out, up]): Vec2 => [out * height, up * height]),
            18,
        );
        for (const side of [-1, 1])
            mesh.torus('terracotta', [side * 0.27 * height, 0.82 * height, 0], 0.07 * height, 0.018 * height);
        context.addCircleCollider([0, 0], 0.35 * height, { top: height });
    });

/**
 * A dragon tree: one pale trunk that parts all at once into a sheaf of bare limbs, and a flat round head of spikes over
 * them like an umbrella blown inside out.
 */
export const addDragonTree = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const fork = height * 0.42;
        addLimb(
            context,
            'planeBark',
            [
                [0, -0.2, 0],
                [0.05, fork * 0.5, 0.03],
                [0, fork, 0],
            ],
            { radii: [0.36, 0.26], flare: 0.3, gnarl: 0.1, sides: 11 },
        );
        const limbs = 15;
        const crown = height * 0.34;
        for (let limb = 0; limb < limbs; limb++) {
            const angle = limb * 2.39996;
            const out = crown * Math.sqrt((limb + 0.4) / limbs);
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const head: Vec3 = [c * out, height * (0.9 - 0.12 * (out / crown) ** 2), s * out];
            addLimb(
                context,
                'planeBark',
                [
                    [c * 0.12, fork - 0.15, s * 0.12],
                    [c * out * 0.42, fork + (head[1] - fork) * 0.5, s * out * 0.42],
                    head,
                ],
                { radii: [0.1, 0.055], sides: 6, rings: 6 },
            );
            const blades = 26;
            for (let blade = 0; blade < blades; blade++) {
                const heading = blade * 2.4 + limb;
                const rise = 1.4 - (blade / blades) * 1.7;
                const long = height * random.range(0.085, 0.115);
                const along: Vec3 = [
                    Math.cos(heading) * Math.cos(rise),
                    Math.sin(rise),
                    Math.sin(heading) * Math.cos(rise),
                ];
                const [sx, sz] = [-Math.sin(heading) * 0.03, Math.cos(heading) * 0.03];
                const tip: Vec3 = [head[0] + along[0] * long, head[1] + along[1] * long, head[2] + along[2] * long];
                const up: Vec3 = [
                    -Math.cos(heading) * Math.sin(rise),
                    Math.cos(rise),
                    -Math.sin(heading) * Math.sin(rise),
                ];
                for (const face of [1, -1])
                    mesh.triangle(
                        'foliageDark',
                        [[head[0] + sx, head[1], head[2] + sz], [head[0] - sx, head[1], head[2] - sz], tip],
                        [up[0] * face, up[1] * face, up[2] * face],
                    );
            }
        }
        context.addCircleCollider([0, 0], 0.4);
    });

/** A lamp of the paths: an enamel dish on a bent iron arm out of the wall behind the frame, a bulb in a jar under it. */
export const addDishLamp = (context: ChunkContext, placement: PropPlacement, height = 2.2, isLit = false): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('metalDark', [0, 0.01], 0.05, [height - 0.06, height + 0.06], { segments: 10 });
        const bend: Vec3[] = [
            [0, height, 0.02],
            [0, height + 0.02, 0.1],
            [0, height + 0.14, 0.18],
            [0, height + 0.14, 0.28],
            [0, height + 0.04, 0.33],
        ];
        for (let part = 0; part + 1 < bend.length; part++) mesh.tube('metalDark', bend[part], bend[part + 1], 0.013, 5);
        mesh.lathe(
            'metalDark',
            [0, height - 0.06, 0.33],
            [
                [0.2, 0],
                [0.05, 0.08],
                [0.03, 0.12],
                [0, 0.12],
            ],
            18,
        );
        const bulb: Vec3 = [0, height - 0.1, 0.33];
        if (!isLit) mesh.ellipsoid('glass', bulb, [0.045, 0.075, 0.045], [0, 1, 0], 0, 8);
        else
            addGlow(context, 'bulbWarm', { lightPosition: [0, height - 0.2, 0.33], candela: 6 }, (slot) =>
                mesh.ellipsoid(slot, bulb, [0.045, 0.075, 0.045], [0, 1, 0], 0, 8),
            );
    });

/** Four lanterns of black iron and glass hung at different heights from one plate, three candles standing in each. */
export const addLanternCluster = (context: ChunkContext, [x, z]: Vec2, bottom: number): void => {
    const { mesh, ceilingHeight: top } = context;
    context.mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw: 0.5 } }, () => {
        mesh.box('metalDark', [-0.5, top - 0.05, -0.5], [0.5, top, 0.5]);
        for (const [index, [lx, lz, up, size]] of (
            [
                [-0.36, 0.3, 0.75, 0.24],
                [0.34, 0.34, 0, 0.27],
                [0.02, -0.02, 1.3, 0.19],
                [0.26, -0.34, 0.55, 0.22],
            ] as const
        ).entries()) {
            const [low, high] = [bottom + up, bottom + up + size * 2.7];
            for (const wx of [-1, 1])
                for (const wz of [-1, 1])
                    mesh.box(
                        'metalDark',
                        [lx + wx * size - 0.012, low, lz + wz * size - 0.012],
                        [lx + wx * size + 0.012, high, lz + wz * size + 0.012],
                    );
            for (const y of [low, high])
                for (const [a, b] of [
                    [-1, -1],
                    [-1, 1],
                    [1, -1],
                    [1, 1],
                ]) {
                    mesh.tube(
                        'metalDark',
                        [lx + a * size, y, lz + b * size],
                        [lx - a * size, y, lz + b * size],
                        0.012,
                        4,
                    );
                    mesh.tube(
                        'metalDark',
                        [lx + a * size, y, lz + b * size],
                        [lx + a * size, y, lz - b * size],
                        0.012,
                        4,
                    );
                }
            mesh.box('metalDark', [lx - size, low - 0.02, lz - size], [lx + size, low, lz + size]);
            mesh.tube('metalDark', [lx, high, lz], [lx, top - 0.04, lz], 0.007, 4);
            mesh.box('clearPane', [lx - size, low, lz - size], [lx + size, high, lz + size], ['top', 'bottom']);
            addGlow(
                context,
                'candleFlame',
                { lightPosition: [lx, low + size, lz], candela: index % 2 ? 9 : 7 },
                (slot) => {
                    for (const [cx, cz, tall] of [
                        [-0.35, 0.2, 0.9],
                        [0.3, 0.3, 1.25],
                        [0.1, -0.35, 0.65],
                    ]) {
                        const at: Vec2 = [lx + cx * size, lz + cz * size];
                        mesh.cylinder('candleWax', at, size * 0.2, [low, low + tall * size], {
                            segments: 10,
                            capped: true,
                        });
                        mesh.ellipsoid(
                            slot,
                            [at[0], low + tall * size + 0.03, at[1]],
                            [0.012, 0.03, 0.012],
                            [0, 1, 0],
                            0,
                            6,
                        );
                    }
                },
            );
        }
    });
};

/** A border of painted tile laid just over the floor round the inside of `rect`, mitred at its corners. */
export const layKeyBorder = ({ mesh }: ChunkContext, { x0, z0, x1, z1 }: Rect, up = 0.006): void => {
    const wide = 0.44;
    const corners: Vec2[] = [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
    ];
    const inner: Vec2[] = [
        [x0 + wide, z0 + wide],
        [x1 - wide, z0 + wide],
        [x1 - wide, z1 - wide],
        [x0 + wide, z1 - wide],
    ];
    corners.forEach((from, index) => {
        const next = (index + 1) % 4;
        const [to, inTo, inFrom] = [corners[next], inner[next], inner[index]];
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.96;
        const cut = wide / 0.96;
        mesh.quad(
            'keyBorder',
            [from, to, inTo, inFrom].map(([x, z]): Vec3 => [x, up, z]) as [Vec3, Vec3, Vec3, Vec3],
            [0, 1, 0],
            [
                [0, 0],
                [long, 0],
                [long - cut, 1],
                [cut, 1],
            ],
        );
    });
};

/** A bed of vegetables edged with wattle: stakes, withies woven between them, and cabbages in rows. */
export const addWattleBed = (context: ChunkContext, placement: PropPlacement, [wide, deep]: Vec2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [x, z] = [wide / 2, deep / 2];
        mesh.box('cornEarth', [-x + 0.03, 0, -z + 0.03], [x - 0.03, 0.22, z - 0.03], ['bottom']);
        const side = (from: Vec2, to: Vec2) => {
            const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
            const stakes = Math.round(long / 0.34);
            const at = (t: number, up: number, out: number): Vec3 => [
                from[0] + (to[0] - from[0]) * t + ((to[1] - from[1]) / long) * out,
                up,
                from[1] + (to[1] - from[1]) * t - ((to[0] - from[0]) / long) * out,
            ];
            for (let stake = 0; stake <= stakes; stake++)
                mesh.tube('bark', at(stake / stakes, 0, 0), at(stake / stakes, 0.36, 0), 0.016, 4);
            for (let withy = 0; withy < 5; withy++)
                for (let span = 0; span < stakes; span++) {
                    const out = (span + withy) % 2 ? 0.024 : -0.024;
                    const y = 0.05 + withy * 0.055;
                    mesh.tube('chestnutPole', at(span / stakes, y, -out), at((span + 1) / stakes, y, out), 0.017, 4);
                }
        };
        side([-x, -z], [x, -z]);
        side([x, -z], [x, z]);
        side([x, z], [-x, z]);
        side([-x, z], [-x, -z]);
        for (let px = -x + 0.3; px < x - 0.15; px += 0.42)
            for (let pz = -z + 0.28; pz < z - 0.12; pz += 0.42)
                if (random.chance(0.86))
                    addLeafClump(
                        context,
                        random.chance(0.3) ? 'cropGreen' : 'leaf',
                        [px + random.range(-0.05, 0.05), 0.31, pz + random.range(-0.05, 0.05)],
                        { radii: [0.17, 0.11, 0.17], cover: 0.6 },
                    );
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z }, { top: 0.4 });
    });

/** A rail of round poles along `points`, waist high, on posts driven into the ground: two rails, and nobody goes past it. */
export const addPoleRail = (context: ChunkContext, points: readonly Vec2[]): void => {
    const { mesh } = context;
    const over = ([x, z]: Vec2, up: number): Vec3 => [x, context.groundHeight([x, z]) + up, z];
    points.forEach((point, index) => {
        mesh.taperedTube('chestnutPole', over(point, -0.25), over(point, 1.04), [0.055, 0.045], 6);
        const next = points[index + 1];
        if (!next) return;

        for (const [up, radius] of [
            [0.98, 0.046],
            [0.52, 0.036],
        ])
            mesh.taperedTube('chestnutPole', over(point, up), over(next, up + 0.02), [radius, radius * 0.85], 6);
        context.addSegmentCollider(point, next, 0.05);
    });
};

/**
 * The high altar of the friars' church: steps and a table of coloured marble under a cloth edged with lace, and behind it
 * a wall of panels with candles along the top. What is over it hangs on a wall `back` metres behind, up to `top`.
 */
export const addMarbleAltar = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        for (const [reach, deep, y] of [
            [1.9, 1.45, 0],
            [1.6, 1.15, 0.16],
        ])
            mesh.box('marbleWhite', [-reach, y, -0.55], [reach, y + 0.16, deep], ['bottom']);
        mesh.box('marbleWhite', [-1.35, 0.32, -0.1], [1.35, 1.24, 0.5], ['bottom']);
        for (const x of [-0.95, 0.95]) mesh.box('grandRoseMarble', [x - 0.3, 0.45, 0.5], [x + 0.3, 1.1, 0.512]);
        mesh.box('grandGreenMarble', [-0.5, 0.45, 0.5], [0.5, 1.1, 0.512]);
        mesh.ellipsoid('marbleWhite', [0, 0.78, 0.51], [0.24, 0.24, 0.02], [0, 1, 0], 0, 20);
        mesh.box('foldedLinen', [-1.42, 1.24, -0.12], [1.42, 1.255, 0.56]);
        mesh.box('foldedLinen', [-1.42, 1.08, 0.556], [1.42, 1.255, 0.562]);
        const points = 46;
        for (let point = 0; point < points; point++) {
            const x = -1.42 + (point / points) * 2.84;
            mesh.triangle(
                'foldedLinen',
                [
                    [x, 1.08, 0.56],
                    [x + 2.84 / points, 1.08, 0.56],
                    [x + 1.42 / points, 1.03, 0.56],
                ],
                [0, 0, 1],
            );
        }
        mesh.box('marbleWhite', [-2.1, 0.32, -0.55], [2.1, 1.75, -0.12], ['bottom']);
        for (const side of [-1, 1])
            for (const [at, stone] of [
                [0.72, 'grandGreenMarble'],
                [1.18, 'grandRoseMarble'],
                [1.7, 'amberStone'],
            ] as const)
                mesh.box(stone, [side * at - 0.2, 1.33, -0.12], [side * at + 0.2, 1.66, -0.108]);
        mesh.box('grandRoseMarble', [-0.34, 1.24, -0.4], [0.34, 2.05, -0.02]);
        mesh.box('marbleWhite', [-0.42, 2.05, -0.46], [0.42, 2.16, 0.04]);
        mesh.ellipsoid('brass', [0, 1.62, -0.02], [0.15, 0.24, 0.02], [0, 1, 0], 0, 14);
        mesh.tube('brass', [0, 2.16, -0.2], [0, 2.75, -0.2], 0.016, 6);
        mesh.tube('brass', [-0.17, 2.55, -0.2], [0.17, 2.55, -0.2], 0.016, 6);
        for (const x of [-1.85, -1.4, -0.95, 0.95, 1.4, 1.85]) {
            mesh.lathe(
                'brass',
                [x, 1.75, -0.34],
                [
                    [0.075, 0],
                    [0.02, 0.05],
                    [0.028, 0.16],
                    [0.016, 0.28],
                    [0.045, 0.32],
                    [0, 0.33],
                ],
                10,
            );
            mesh.cylinder('candleWax', [x, -0.34], 0.018, [2.07, 2.5], { segments: 8 });
        }
        addGlow(context, 'candleFlame', { lightPosition: [0, 1.95, 0.4], candela: 7 }, (slot) => {
            for (const x of [-1.1, 1.1]) {
                mesh.cylinder('candleWax', [x, 0.3], 0.022, [1.255, 1.62], { segments: 8 });
                mesh.ellipsoid(slot, [x, 1.65, 0.3], [0.012, 0.03, 0.012], [0, 1, 0], 0, 6);
            }
        });
        context.addBoxCollider({ x0: -2.1, z0: -0.55, x1: 2.1, z1: 1.45 }, { top: 2 });
    });

/** The size of the wayside chapel outside its walls, in metres: across its front, front to back, and up to its eaves. */
export const chapelSize = { wide: 4.6, deep: 5.6, eaves: 2.7, wall: 0.34 } as const;

/**
 * A chapel by the path, no bigger than a room: white walls, a round back to its vault like a loaf, a bell in a little arch
 * over the front, and the door open on two candles, a blue niche and a pair of kneelers. Its door is at the frame's front.
 */
export const addWaysideChapel = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { wide, deep, eaves, wall } = chapelSize;
        const white = 'conventWhite';
        const [x, z] = [wide / 2, deep / 2];
        const rise = x * 0.82;
        const [ix, iz] = [x - wall, z - wall];
        mesh.box('conventCotto', [-ix, -0.3, -iz], [ix, 0.03, z], ['bottom']);
        for (const side of [-1, 1]) {
            const [a, b] = [side * x, side * ix];
            mesh.box(white, [Math.min(a, b), -0.6, -z], [Math.max(a, b), eaves, z], ['bottom', 'top']);
            context.addWallCollider({ x0: Math.min(a, b), z0: -z, x1: Math.max(a, b), z1: z });
        }
        mesh.box(white, [-ix, -0.6, -z], [ix, eaves + rise * 0.98, -iz], ['bottom']);
        context.addWallCollider({ x0: -x, z0: -z, x1: x, z1: -iz });
        // The loaf of its vault, inside and out.
        const steps = 18;
        const at = (step: number, reach: number, up: number, along: number): Vec3 => {
            const angle = (step / steps) * Math.PI;
            return [-Math.cos(angle) * reach, eaves + Math.sin(angle) * up, along];
        };
        for (let step = 0; step < steps; step++) {
            const middle = ((step + 0.5) / steps) * Math.PI;
            const normal: Vec3 = [-Math.cos(middle), Math.sin(middle), 0];
            mesh.quad(
                white,
                [at(step, x, rise, -z), at(step + 1, x, rise, -z), at(step + 1, x, rise, z), at(step, x, rise, z)],
                normal,
            );
            mesh.quad(
                white,
                [
                    at(step, ix, rise - wall, -iz),
                    at(step + 1, ix, rise - wall, -iz),
                    at(step + 1, ix, rise - wall, iz),
                    at(step, ix, rise - wall, iz),
                ],
                [-normal[0], -normal[1], 0],
            );
        }
        // Front and back, up into a low gable with a bell in it. `extrudeSide` runs across x, so the walls are drawn turned.
        const doorway = { half: 0.68, spring: 1.75 };
        const arch = Array.from({ length: 11 }, (_, step): Vec2 => {
            const angle = Math.PI - (step / 10) * Math.PI;
            return [Math.cos(angle) * doorway.half, doorway.spring + Math.sin(angle) * doorway.half];
        });
        const crest = (reach: number, up: number): Vec2[] =>
            Array.from({ length: 15 }, (_, step): Vec2 => {
                const angle = (step / 14) * Math.PI;
                return [Math.cos(angle) * reach, eaves + Math.sin(angle) * up];
            });
        const front: Vec2[] = [
            [doorway.half, 0],
            [x, 0],
            ...crest(x, rise + 0.22),
            [-x, 0],
            [-doorway.half, 0],
            ...arch,
        ];
        const back: Vec2[] = [[x, 0], ...crest(x, rise + 0.1), [-x, 0]];
        mesh.withFrame({ position: [0, 0], turns: 3 }, () => {
            mesh.extrudeSide(white, front, [iz, z]);
            mesh.extrudeSide(white, back, [-z, -iz]);
        });
        for (const side of [-1, 1])
            context.addWallCollider({
                x0: side < 0 ? -x : doorway.half,
                z0: iz,
                x1: side < 0 ? -doorway.half : x,
                z1: z,
            });
        mesh.box(
            'limestone',
            [-doorway.half - 0.1, -0.25, iz - 0.02],
            [doorway.half + 0.1, 0.035, z + 0.35],
            ['bottom'],
        );
        context.addFloorRegion({ x0: -ix, z0: -iz, x1: ix, z1: z + 0.3 }, 0.03);
        const crown = eaves + rise + 0.1;
        for (const side of [-1, 1])
            mesh.box(white, [side * 0.42 - 0.13, crown, iz], [side * 0.42 + 0.13, crown + 0.85, z]);
        const bow = Array.from({ length: 11 }, (_, step): Vec2 => {
            const angle = (step / 10) * Math.PI;
            return [Math.cos(angle) * 0.55, crown + 0.83 + Math.sin(angle) * 0.5];
        });
        const under = Array.from({ length: 11 }, (_, step): Vec2 => {
            const angle = Math.PI - (step / 10) * Math.PI;
            return [Math.cos(angle) * 0.29, crown + 0.83 + Math.sin(angle) * 0.26];
        });
        mesh.withFrame({ position: [0, 0], turns: 3 }, () => mesh.extrudeSide(white, [...bow, ...under], [iz, z]));
        mesh.lathe(
            'verdigris',
            [0, crown + 0.46, (iz + z) / 2],
            [
                [0.17, 0],
                [0.13, 0.08],
                [0.1, 0.24],
                [0.04, 0.32],
                [0, 0.33],
            ],
            14,
        );
        mesh.tube('metalDark', [0, crown + 0.78, (iz + z) / 2], [0, crown + 1.1, (iz + z) / 2], 0.012, 5);
        // Inside: a niche painted blue over a plain altar, its candles lit.
        mesh.box('conventPlaster', [-1.05, 0.03, -iz], [1.05, 0.98, -iz + 0.62], ['bottom']);
        mesh.box('limestone', [-1.15, 0.98, -iz], [1.15, 1.05, -iz + 0.7]);
        mesh.box('foldedLinen', [-0.8, 1.05, -iz + 0.04], [0.8, 1.058, -iz + 0.71]);
        const niche = Array.from({ length: 13 }, (_, step): Vec2 => {
            const angle = (step / 12) * Math.PI;
            return [Math.cos(angle) * 0.62, 2.05 + Math.sin(angle) * 0.62];
        });
        mesh.withFrame({ position: [0, 0], turns: 3 }, () => {
            mesh.extrudeSide('houseTeal', [[0.62, 1.2], ...niche, [-0.62, 1.2]], [-iz, -iz + 0.012]);
        });
        mesh.tube('gold', [0, 1.35, -iz + 0.06], [0, 2.25, -iz + 0.06], 0.022, 6);
        mesh.tube('gold', [-0.26, 1.95, -iz + 0.06], [0.26, 1.95, -iz + 0.06], 0.022, 6);
        addGlow(context, 'candleFlame', { lightPosition: [0, 1.7, -iz + 0.75], candela: 9 }, (slot) => {
            for (const [cx, tall] of [
                [-0.62, 0.34],
                [-0.44, 0.22],
                [0.5, 0.3],
                [0.68, 0.18],
            ]) {
                mesh.cylinder('candleWax', [cx, -iz + 0.36], 0.026, [1.05, 1.05 + tall], { segments: 8 });
                mesh.ellipsoid(slot, [cx, 1.08 + tall, -iz + 0.36], [0.013, 0.032, 0.013], [0, 1, 0], 0, 6);
            }
        });
        for (const kx of [-0.62, 0.62]) {
            mesh.box('walnut', [kx - 0.3, 0.03, 0.1], [kx + 0.3, 0.16, 0.62]);
            for (const side of [-0.27, 0.27])
                mesh.box('walnut', [kx + side - 0.02, 0.16, 0.1], [kx + side + 0.02, 0.84, 0.15]);
            mesh.box('walnut', [kx - 0.32, 0.84, 0.03], [kx + 0.32, 0.875, 0.26]);
            context.addBoxCollider({ x0: kx - 0.32, z0: 0.03, x1: kx + 0.32, z1: 0.62 }, { top: 0.88 });
        }
        context.addBoxCollider({ x0: -1.15, z0: -iz, x1: 1.15, z1: -iz + 0.7 }, { top: 1.05 });
    });

/**
 * A bench of the friars', black with old paint: a tall back pierced with pointed slits between two knobs, arms cut in a curve
 * with a round hole through each, and cushions of corduroy that came three hundred years later.
 */
export const addFriarsBench = (
    context: ChunkContext,
    placement: PropPlacement,
    cushions: 'corduroyRed' | 'corduroyGreen',
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = 0.78;
        const wood = 'benchBlack';
        for (const side of [-1, 1]) {
            const x = side * half;
            const cut: Vec2[] = [
                [-0.25, 0],
                [-0.25, 0.46],
                [-0.25, 0.92],
                [-0.18, 0.9],
                [-0.06, 0.7],
                [0.1, 0.62],
                [0.18, 0.62],
                [0.2, 0.67],
                [0.25, 0.67],
                [0.25, 0],
                [0.17, 0],
                [0.13, 0.24],
                [0, 0.36],
                [-0.13, 0.24],
                [-0.17, 0],
            ];
            mesh.extrudeSide(wood, cut, [x - 0.022, x + 0.022]);
            mesh.sphere(wood, [x, 1.13, -0.25], 0.045, 8);
            mesh.box(wood, [x - 0.035, 0, -0.29], [x + 0.035, 1.09, -0.22]);
        }
        mesh.box(wood, [-half, 0.42, -0.25], [half, 0.465, 0.25]);
        mesh.box(wood, [-half, 0.32, 0.2], [half, 0.42, 0.225]);
        mesh.box(wood, [-half, 0.96, -0.29], [half, 1.03, -0.22]);
        mesh.box(wood, [-half - 0.02, 1.03, -0.3], [half + 0.02, 1.055, -0.2]);
        mesh.box(wood, [-half, 0.46, -0.27], [half, 0.56, -0.235]);
        const slits = 9;
        for (let slat = 0; slat <= slits; slat++) {
            const x = -half + (slat / slits) * half * 2;
            mesh.box(wood, [x - 0.045, 0.56, -0.265], [x + 0.045, 0.96, -0.24]);
            if (slat === slits) continue;

            // The point each slit comes to, cut in the rail over it.
            const [from, to] = [x + 0.045, x + (half * 2) / slits - 0.045];
            for (const [corner, tip] of [
                [from, to],
                [to, from],
            ])
                for (const [z, way] of [
                    [-0.24, 1],
                    [-0.265, -1],
                ])
                    mesh.triangle(
                        wood,
                        [
                            [corner, 0.86, z],
                            [corner, 0.96, z],
                            [(corner + tip) / 2, 0.96, z],
                        ],
                        [0, 0, way],
                    );
        }
        for (const [x, lean] of [
            [-half + 0.27, 0.12],
            [half - 0.3, -0.16],
        ])
            drawCushion(
                mesh,
                cushions,
                [x, 0.69, -0.1],
                [0.46, 0.44, 0.15],
                [-0.3, lean + random.range(-0.1, 0.1), lean * 0.7],
            );
        if (random.chance(0.6))
            drawCushion(mesh, 'terraceLinen', [-half + 0.62, 0.61, 0.02], [0.32, 0.3, 0.12], [-0.4, 0.3, 0.1]);
        context.addSeat([0.05, 0.465, 0], { span: half - 0.4 });
        context.addSurface({ x0: -0.3, z0: -0.15, x1: 0.3, z1: 0.2 }, 0.465, 'seat');
        context.addBoxCollider({ x0: -half, z0: -0.29, x1: half, z1: 0.25 }, { top: 1.05 });
    });

/** A lamp on a wall behind the frame: a half round of milk glass, brightest at its foot, on a thin white plate. */
export const addMilkSconce = (context: ChunkContext, placement: PropPlacement, height: number, isLit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('plasticWhite', [-0.06, height - 0.13, 0], [0.06, height + 0.13, 0.03]);
        const glass = (slot: Parameters<typeof mesh.cylinder>[0]) =>
            mesh.cylinder(slot, [0, 0.085], 0.062, [height - 0.12, height + 0.12], { segments: 14, capped: true });
        if (!isLit) glass('backlitMilk');
        else addGlow(context, 'globe', { lightPosition: [0, height, 0.6], candela: 3.2 }, glass);
    });
