import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { drawCarouselHorse } from './carouselHorse';
import { addPalm } from './desertProps';
import { addPlant } from './spaProps';

/** What stands about on the floor of a shopping mall, and what is left in its shops once they have been emptied. */

/** How a planter in the concourse has fared: watered by somebody, dried up where it stood, or cleared. */
export type PlanterState = 'green' | 'dry' | 'bare';

/** How deep a planter's seat is, all round it, and how high. */
const planterSeat = { deep: 0.42, high: 0.45, rim: 0.56 } as const;

/** How much floor a planter takes, its seats among it, whose bed is `long` by `wide`. */
export const planterSize = ([long, wide]: Vec2): Vec2 => [long + planterSeat.deep * 2, wide + planterSeat.deep * 2];

/**
 * A planter with a seat of slats all round it, its bed `long` along x and `wide` along z, clad in `cladding`: a palm or two in it, and smaller
 * things that nobody chose. Dry, its palms have gone to straw.
 */
export const addPlanter = (
    context: ChunkContext,
    placement: PropPlacement,
    { bed: [long, wide], cladding, state }: { bed: Vec2; cladding: MaterialKey; state: PlanterState },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { deep, high, rim } = planterSeat;
        const [x, z] = [long / 2, wide / 2];
        mesh.box(cladding, [-x, 0, -z], [x, rim, z], ['bottom', 'top']);
        for (const [a, b] of [
            [
                [-x - 0.03, rim - 0.03, -z - 0.03],
                [x + 0.03, rim + 0.03, -z + 0.09],
            ],
            [
                [-x - 0.03, rim - 0.03, z - 0.09],
                [x + 0.03, rim + 0.03, z + 0.03],
            ],
            [
                [-x - 0.03, rim - 0.03, -z + 0.09],
                [-x + 0.09, rim + 0.03, z - 0.09],
            ],
            [
                [x - 0.09, rim - 0.03, -z + 0.09],
                [x + 0.03, rim + 0.03, z - 0.09],
            ],
        ] as const)
            mesh.box('mallTeak', [...a], [...b]);
        mesh.level(state === 'green' ? 'plotSoil' : 'gravel', { x0: -x, z0: -z, x1: x, z1: z }, rim - 0.08);
        // Slats on brackets, along the two long sides and across the ends.
        const slats = 4;
        for (const way of [-1, 1]) {
            for (let slat = 0; slat < slats; slat++) {
                const out = z + 0.05 + (slat / slats) * deep;
                const [near, far] = [way * out, way * (out + deep / slats - 0.02)];
                mesh.box('mallTeak', [-x, high - 0.035, Math.min(near, far)], [x, high, Math.max(near, far)]);
            }
            for (const along of [-x + 0.2, 0, x - 0.2])
                mesh.box(
                    'metalDark',
                    [along - 0.02, 0, Math.min(way * (z + deep - 0.12), way * (z + deep - 0.06))],
                    [along + 0.02, high - 0.035, Math.max(way * (z + deep - 0.12), way * (z + deep - 0.06))],
                );
            mesh.withFrame({ position: [0, way * (z + deep * 0.5)], turns: way > 0 ? 0 : 2 }, () =>
                context.addSeat([0, high, 0], { span: Math.max(0.3, x - 0.4) }),
            );
        }
        context.addBoxCollider({ x0: -x, z0: -z - deep, x1: x, z1: z + deep }, { bottom: 0, top: high });
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z }, { bottom: 0, top: rim });
        if (state === 'bare') return;

        const palms = long > 2.6 ? 2 : 1;
        for (let palm = 0; palm < palms; palm++) {
            const along = palms > 1 ? lerp(-x + 0.7, x - 0.7, palm) : 0;
            context.withFrame({ position: [along, 0], turns: 0, elevation: rim - 0.1 }, () =>
                addPalm(
                    context,
                    { position: [0, 0], turns: 0 },
                    random.range(2.5, 3.3),
                    state === 'green' ? 'lush' : 'dry',
                ),
            );
        }
        if (state !== 'green') return;

        for (let index = 0; index < 2; index++)
            addPlant(
                context,
                {
                    position: [random.range(-x + 0.3, x - 0.3), random.range(-z + 0.3, z - 0.3)],
                    turns: 0,
                    elevation: rim - 0.2,
                },
                0.8,
            );
    });

/** How far out the rim of the fountain is from the middle of it. */
export const mallFountainRadius = 2.7;

/**
 * The fountain in the middle of a court: a round basin in tile with a rim to sit on, three round steps of tile up the middle of it and a ring
 * of nozzles. The water was turned off. The coins are still there, and everything that was wished.
 */
export const addMallFountain = (
    context: ChunkContext,
    placement: PropPlacement,
    { cladding, coins, random }: { cladding: MaterialKey; coins: number; random: SeededRandom },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const radius = mallFountainRadius;
        const inner = radius - 0.42;
        mesh.lathe(
            cladding,
            [0, 0, 0],
            [
                [radius, 0],
                [radius, 0.4],
            ],
            48,
        );
        mesh.lathe(
            'mallBasin',
            [0, 0, 0],
            [
                [inner, 0.44],
                [inner, 0.06],
                [0, 0.05],
            ].map(([out, up]): Vec2 => [out, up]),
            48,
        );
        mesh.lathe(
            'mallTeak',
            [0, 0, 0],
            [
                [radius + 0.03, 0.4],
                [radius + 0.03, 0.46],
                [inner - 0.02, 0.46],
                [inner - 0.02, 0.42],
            ],
            48,
        );
        for (const [step, [out, up]] of (
            [
                [1.35, 0.42],
                [0.92, 0.74],
                [0.5, 1.08],
            ] as const
        ).entries()) {
            const low = [0.05, 0.42, 0.74][step];
            mesh.cylinder(cladding, [0, 0], out, [low, up], { segments: 36 });
            mesh.cylinder('brass', [0, 0], out + 0.012, [up - 0.03, up], { segments: 36 });
        }
        mesh.tube('brass', [0, 1.08, 0], [0, 1.24, 0], 0.03, 8, true);
        for (let nozzle = 0; nozzle < 14; nozzle++) {
            const angle = (nozzle / 14) * Math.PI * 2;
            const [x, z] = [Math.cos(angle) * 1.78, Math.sin(angle) * 1.78];
            mesh.tube('brass', [x, 0.05, z], [x * 0.95, 0.2, z * 0.95], 0.014, 5, true);
        }
        for (let coin = 0; coin < coins; coin++) {
            const [out, angle] = [lerp(1.42, inner - 0.08, Math.sqrt(random.next())), random.range(0, Math.PI * 2)];
            mesh.cylinder(
                'mallCoin',
                [Math.cos(angle) * out, Math.sin(angle) * out],
                random.range(0.009, 0.013),
                [0.058, 0.062],
                { segments: 7 },
            );
        }
        for (let seat = 0; seat < 4; seat++) {
            const angle = (seat / 4) * Math.PI * 2 + 0.4;
            const at: Vec2 = [Math.cos(angle) * (radius - 0.2), Math.sin(angle) * (radius - 0.2)];
            mesh.withFrame({ position: at, turns: 0, pose: { yaw: Math.PI / 2 - angle } }, () =>
                context.addSeat([0, 0.46, 0], { span: 0.3 }),
            );
        }
        context.addCircleCollider([0, 0], radius, { bottom: 0, top: 0.5 });
    });

/** A horse to be ridden for a coin, on a steel box with a slot in it. It went up and down, and played something. */
export const addCoinHorse = (context: ChunkContext, placement: PropPlacement, random: SeededRandom): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const paint = random.pick(['fairRed', 'fairBlue', 'fairTeal', 'fairYellow'] as const);
        mesh.roundedBox(paint, [-0.62, 0, -0.3], [0.62, 0.34, 0.3], 0.04, 1);
        mesh.box('metalDark', [-0.56, 0.34, -0.24], [0.56, 0.355, 0.24]);
        mesh.tube('chrome', [0, 0.35, 0], [0, 0.86, 0], 0.035, 10);
        drawCarouselHorse(context, 1.02, {
            coat: random.pick(['fairCream', 'darkPaint', 'plasticWhite'] as const),
            saddle: paint === 'fairRed' ? 'fairBlue' : 'fairRed',
        });
        mesh.roundedBox('metalPaint', [0.66, 0, -0.16], [0.9, 1.12, 0.12], 0.02, 1);
        mesh.box('metalDark', [0.72, 0.86, 0.12], [0.84, 0.98, 0.128]);
        mesh.box('chrome', [0.765, 0.89, 0.128], [0.795, 0.95, 0.132]);
        mesh.sphere('deadBulb', [0.78, 1.16, -0.02], 0.045, 10);
        context.addBoxCollider({ x0: -0.72, z0: -0.32, x1: 0.92, z1: 0.32 }, { bottom: 0, top: 1.5 });
    });

/** How much floor a booth for photographs takes. */
export const photoBoothSize: Vec2 = [1.9, 0.86];

/**
 * A booth for having one's picture taken in, its curtain to +z and half drawn, a stool behind it, and a strip of four frames beside that with
 * nobody in them. Where it is `awake` the light inside is still on.
 */
export const addPhotoBooth = (context: ChunkContext, placement: PropPlacement, isAwake: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [photoBoothSize[0] / 2, photoBoothSize[1] / 2];
        mesh.box('mallMustard', [-x, 0, -z], [x, 2, -z + 0.04]);
        mesh.box('mallMustard', [-x, 0, -z], [-x + 0.72, 2, z]);
        mesh.box('mallMustard', [x - 0.04, 0, -z], [x, 2, z]);
        mesh.box('plasticWhite', [-x, 2, -z], [x, 2.14, z]);
        mesh.box('metalDark', [-x, 0, -z], [x, 0.05, z]);
        mesh.box('screen', [-x + 0.1, 0.5, z], [-x + 0.3, 1.5, z + 0.006]);
        for (let frame = 0; frame < 4; frame++)
            mesh.box(
                'paintCream',
                [-x + 0.118, 0.54 + frame * 0.24, z + 0.006],
                [-x + 0.282, 0.74 + frame * 0.24, z + 0.009],
            );
        mesh.box('metalDark', [-x + 0.42, 0.78, z], [-x + 0.58, 1, z + 0.01]);
        mesh.tube('chrome', [-x + 0.72, 1.86, z - 0.06], [x - 0.04, 1.86, z - 0.06], 0.012, 6);
        const folds = 9;
        const [from, to] = [x - 0.66, x - 0.05];
        const cloth = (y: number): Vec3[] =>
            Array.from({ length: folds * 2 + 1 }, (_, fold) => [
                lerp(from, to, fold / (folds * 2)),
                y,
                z - 0.06 + (fold % 2 ? 0.03 : -0.03),
            ]);
        for (const way of [-1, 1]) mesh.strip('cabinCurtain', cloth(0.62), cloth(1.84), [0, 0, way]);
        mesh.cylinder('chrome', [0.2, -0.05], 0.035, [0.05, 0.5], { segments: 8 });
        mesh.cylinder('rubber', [0.2, -0.05], 0.17, [0.5, 0.55], { segments: 16 });
        mesh.box(isAwake ? 'hoardingLight' : 'paintCream', [-x + 0.72, 0.95, -0.3], [-x + 0.735, 1.75, 0.3]);
        if (isAwake) context.addLight([0.15, 1.35, 0], { color: 0xf1f5ff, candela: 3.2, behavior: steadyLight });
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z }, { bottom: 0, top: 2.1 });
    });

/** How much floor a stall takes. */
export const stallSize: Vec2 = [2.3, 1.2];

/**
 * A stall on wheels that somebody rented by the week: a counter under a roof on four posts, with a sheet over whatever it sold, or the hooks and
 * shelves with nothing left on them.
 */
export const addStall = (context: ChunkContext, placement: PropPlacement, random: SeededRandom): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [stallSize[0] / 2, stallSize[1] / 2];
        const paint = random.pick(['mallTeak', 'mallSeaGreen', 'mallPeach', 'paintCream'] as const);
        mesh.box(paint, [-x, 0.16, -z], [x, 0.9, z]);
        mesh.box('mallTeak', [-x - 0.03, 0.9, -z - 0.03], [x + 0.03, 0.94, z + 0.03]);
        for (const px of [-x + 0.05, x - 0.05])
            for (const pz of [-z + 0.05, z - 0.05])
                mesh.box('mallTeak', [px - 0.03, 0.94, pz - 0.03], [px + 0.03, 2.2, pz + 0.03]);
        mesh.box(paint, [-x - 0.1, 2.2, -z - 0.1], [x + 0.1, 2.42, z + 0.1]);
        for (const wheel of [-x + 0.35, x - 0.35])
            for (const pz of [-z - 0.04, z + 0.04]) {
                mesh.torus('metalDark', [wheel, 0.28, pz], 0.25, 0.022, { axis: 'z' });
                for (let spoke = 0; spoke < 5; spoke++) {
                    const angle = (spoke / 5) * Math.PI;
                    const [c, s] = [Math.cos(angle) * 0.24, Math.sin(angle) * 0.24];
                    mesh.tube('metalDark', [wheel - c, 0.28 - s, pz], [wheel + c, 0.28 + s, pz], 0.008, 4);
                }
            }
        if (random.chance(0.55)) {
            // A sheet drawn down over it and tucked under, standing up where the stock is.
            const columns = 14;
            const edge = (way: number, y: (index: number) => number, out: number): Vec3[] =>
                Array.from({ length: columns + 1 }, (_, index) => [
                    lerp(-x - 0.02, x + 0.02, index / columns),
                    y(index),
                    way * (out + (index % 2 ? 0.012 : -0.012)),
                ]);
            const heap = Array.from({ length: columns + 1 }, () => random.range(1.15, 1.5));
            const ridge = (index: number): number => (index === 0 || index === columns ? 1 : heap[index]);
            for (const way of [-1, 1]) {
                mesh.strip(
                    'shroudLinen',
                    edge(way, () => 0.5, z + 0.05),
                    edge(way, () => 0.96, z + 0.05),
                    [0, 0, way],
                );
                mesh.strip(
                    'shroudLinen',
                    edge(way, () => 0.96, z + 0.05),
                    edge(way, ridge, 0.18),
                    [0, 1, way],
                );
            }
            mesh.strip('shroudLinen', edge(1, ridge, 0.18), edge(-1, ridge, 0.18), [0, 1, 0]);
        } else
            for (const y of [1.25, 1.6, 1.95]) {
                mesh.box('metalPaint', [-x + 0.05, y, -0.02], [x - 0.05, y + 0.015, 0.02]);
                for (let hook = 0; hook < 12; hook++) {
                    const along = lerp(-x + 0.2, x - 0.2, hook / 11);
                    for (const way of [-1, 1])
                        if (!random.chance(0.3))
                            mesh.tube('chrome', [along, y, 0], [along, y + 0.02, way * 0.16], 0.004, 3);
                }
            }
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z }, { bottom: 0, top: 2.3 });
    });

/** How far round a rack for clothes reaches. */
export const clothesRackRadius = 0.62;

/** A round rack for clothes, its hangers pushed together at one side, and a few things on it that nobody took even for nothing. */
export const addClothesRack = (context: ChunkContext, placement: PropPlacement, random: SeededRandom): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const high = 1.32;
        const radius = 0.5;
        for (const turn of [0, Math.PI / 2]) {
            const [c, s] = [Math.cos(turn) * radius, Math.sin(turn) * radius];
            mesh.tube('chrome', [-c, 0.05, -s], [c, 0.05, s], 0.012, 6, true);
            mesh.tube('chrome', [-c, high, -s], [c, high, s], 0.01, 6);
        }
        mesh.tube('chrome', [0, 0.05, 0], [0, high, 0], 0.018, 8);
        mesh.torus('chrome', [0, high, 0], radius, 0.013, { axis: 'y' });
        const first = random.range(0, Math.PI * 2);
        const hangers = random.integer(4, 15);
        for (let hanger = 0; hanger < hangers; hanger++) {
            const angle = first + hanger * random.range(0.1, 0.2);
            mesh.withFrame(
                { position: [Math.cos(angle) * radius, Math.sin(angle) * radius], turns: 0, pose: { yaw: -angle } },
                () => {
                    mesh.tube('chrome', [0, high, 0], [0, high - 0.08, 0], 0.003, 3);
                    for (const way of [-1, 1])
                        mesh.tube('plasticWhite', [0, high - 0.08, 0], [way * 0.19, high - 0.17, 0], 0.006, 4);
                    if (!random.chance(0.28)) return;

                    const cloth = random.pick(['fabric', 'fabricDark', 'linen', 'velvet', 'sofaOat'] as const);
                    const long = random.range(0.5, 0.85);
                    mesh.orientedBox(cloth, [0, high - 0.14 - long / 2, 0], [0.4, long, 0.05], [0, 0, 0], 0.02);
                },
            );
        }
        context.addCircleCollider([0, 0], radius + 0.06, { bottom: 0, top: high });
    });

/** How much floor the desk of a shop takes. */
export const tillSize: Vec2 = [2.2, 0.8];

/** The desk things were paid for at, its front to +z: a till with its drawer out, to show that there is nothing in it, and a roll of bags. */
export const addTill = (context: ChunkContext, placement: PropPlacement, paint: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [tillSize[0] / 2, tillSize[1] / 2];
        mesh.box(paint, [-x, 0.08, -z + 0.06], [x, 1.02, z]);
        mesh.box('metalDark', [-x + 0.04, 0, -z + 0.1], [x - 0.04, 0.08, z - 0.05]);
        mesh.box('laminate', [-x - 0.03, 1.02, -z], [x + 0.03, 1.06, z + 0.03]);
        mesh.roundedBox('plasticBeige', [0.32, 1.06, -0.24], [0.78, 1.17, 0.2], 0.01, 1);
        mesh.orientedBox('plasticBeige', [0.55, 1.28, 0.04], [0.4, 0.2, 0.2], [-0.5, 0, 0], 0.01);
        mesh.orientedBox('screen', [0.55, 1.34, 0.0], [0.24, 0.05, 0.1], [-0.5, 0, 0], 0.004);
        mesh.box('metalDark', [0.34, 1.07, -0.52], [0.76, 1.13, -0.24]);
        for (let slot = 1; slot < 5; slot++)
            mesh.box('metalPaint', [0.34 + slot * 0.084, 1.13, -0.51], [0.344 + slot * 0.084, 1.135, -0.25]);
        mesh.tube('paintCream', [-0.72, 1.14, -0.05], [-0.34, 1.14, -0.05], 0.07, 12, true);
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z }, { bottom: 0, top: 1.06 });
        context.addSurface({ x0: -x + 0.1, z0: -0.1, x1: -0.1, z1: 0.3 }, 1.06, 'desk');
    });

/** A wall of slots that hooks went in, `wide` along x and standing out to +z, some of the hooks and a shelf or two still in it. */
export const addSlatWall = (
    context: ChunkContext,
    placement: PropPlacement,
    { wide, random }: { wide: number; random: SeededRandom },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = wide / 2;
        mesh.box('laminate', [-half, 0.3, 0], [half, 2.5, 0.02], ['n']);
        for (let slot = 0; slot < 14; slot++)
            mesh.box('metalDark', [-half, 0.42 + slot * 0.15, 0.02], [half, 0.432 + slot * 0.15, 0.022], ['n']);
        for (let hook = 0; hook < wide * 5; hook++) {
            const [x, y] = [random.range(-half + 0.1, half - 0.1), 0.72 + random.integer(0, 11) * 0.15];
            mesh.tube('chrome', [x, y, 0.02], [x, y + 0.03, 0.2], 0.004, 3);
        }
        for (let shelf = random.integer(0, 2); shelf > 0; shelf--) {
            const x = random.range(-half + 0.5, half - 0.5);
            const y = 0.9 + random.integer(0, 5) * 0.3;
            mesh.box('glass', [x - 0.45, y, 0.02], [x + 0.45, y + 0.01, 0.3]);
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.18 }, { bottom: 0, top: 2.5 });
    });

/** How much floor a counter of a department store takes. */
export const glassCounterSize: Vec2 = [2.4, 0.62];

/** A counter of brass and glass that scent was sold over, its front to +z, lit inside where somebody has left it `lit`. */
export const addGlassCounter = (
    context: ChunkContext,
    placement: PropPlacement,
    isLit: boolean,
    random: SeededRandom,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [glassCounterSize[0] / 2, glassCounterSize[1] / 2];
        mesh.box('mallTeak', [-x, 0, -z], [x, 0.42, z]);
        mesh.box('brass', [-x - 0.005, 0.42, -z - 0.005], [x + 0.005, 0.45, z + 0.005]);
        for (const pz of [-z + 0.006, z - 0.006]) mesh.box('glass', [-x, 0.45, pz - 0.004], [x, 1.02, pz + 0.004]);
        for (const px of [-x + 0.006, x - 0.006]) mesh.box('glass', [px - 0.004, 0.45, -z], [px + 0.004, 1.02, z]);
        mesh.box('glass', [-x + 0.02, 0.72, -z + 0.03], [x - 0.02, 0.728, z - 0.03]);
        mesh.box('glass', [-x, 1.02, -z], [x, 1.032, z]);
        for (const px of [-x, x])
            for (const pz of [-z, z]) mesh.box('brass', [px - 0.012, 0.45, pz - 0.012], [px + 0.012, 1.03, pz + 0.012]);
        for (let bottle = random.integer(0, 5); bottle > 0; bottle--) {
            const at: Vec2 = [random.range(-x + 0.15, x - 0.15), random.range(-z + 0.12, z - 0.12)];
            const y = random.pick([0.455, 0.73]);
            mesh.box('mallMustard', [at[0] - 0.03, y, at[1] - 0.018], [at[0] + 0.03, y + 0.09, at[1] + 0.018]);
            mesh.cylinder('gold', at, 0.012, [y + 0.09, y + 0.12], { segments: 8 });
        }
        mesh.box(isLit ? 'cabinStrip' : 'metalPaint', [-x + 0.05, 1, z - 0.05], [x - 0.05, 1.015, z - 0.03]);
        if (isLit) context.addLight([0, 0.85, z + 0.3], { color: 0xffe9cf, candela: 2.6, behavior: steadyLight });
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z }, { bottom: 0, top: 1.04 });
    });
