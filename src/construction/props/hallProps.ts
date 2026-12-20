import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** The cast and sawn stuff a concrete hall's furniture is made of. */
const castings = ['concrete', 'boardConcrete', 'hallBush', 'hallRibbed'] as const;

/**
 * A row of `count` tip-up seats along x facing +z, fixed to a concrete bench: moulded seats of felt, plastic
 * or plywood, folded or down, and a flap of writing desk on the arm now and then.
 */
export const addLectureRow = (context: ChunkContext, placement: PropPlacement, count = 5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const width = 0.55;
        const half = (count * width) / 2;
        const shell = random.pick(['plasticRed', 'grandVelvetBlue', 'teak', 'fabricDark', 'plasticYellow'] as const);
        mesh.box('boardConcrete', [-half, 0, -0.1], [half, 0.3, 0.1]);
        for (let seat = 0; seat < count; seat++) {
            const x = -half + (seat + 0.5) * width;
            const folded = random.chance(0.25);
            if (folded) mesh.roundedBox(shell, [x - 0.2, 0.3, -0.1], [x + 0.2, 0.7, -0.05], 0.03, 1);
            else mesh.roundedBox(shell, [x - 0.2, 0.34, -0.05], [x + 0.2, 0.42, 0.4], 0.03, 1);
            mesh.roundedBox(shell, [x - 0.2, 0.42, -0.12], [x + 0.2, 0.9, -0.05], 0.04, 1);
            if (!folded) context.addSeat([x, 0.42, 0.18], { span: 0 });
            if (random.chance(0.3)) mesh.box('laminate', [x + 0.2, 0.62, 0.0], [x + 0.28, 0.65, 0.4]);
        }
        context.withDetail('lecture-row', () => {
            for (let post = 0; post <= count; post++) {
                const x = -half + post * width;
                mesh.box('metalDark', [x - 0.012, 0.3, -0.1], [x + 0.012, 0.52, 0.2]);
                mesh.tube('chrome', [x, 0.52, -0.08], [x, 0.52, 0.2], 0.012, 5);
            }
            for (let seat = 0; seat < count; seat++) {
                const x = -half + (seat + 0.5) * width;
                mesh.tube('chrome', [x - 0.15, 0.42, -0.1], [x + 0.15, 0.42, -0.1], 0.008, 4);
                mesh.box('brass', [x - 0.025, 0.8, -0.124], [x + 0.025, 0.84, -0.122]);
                mesh.box('darkPaint', [x - 0.012, 0.81, -0.126], [x + 0.012, 0.83, -0.1245]);
            }
            for (const x of [-half, half]) mesh.box('metalDark', [x - 0.03, 0, -0.1], [x + 0.03, 0.03, 0.1]);
            mesh.box('rubber', [-half, 0.3, 0.1], [half, 0.318, 0.12]);
        });
        context.addBoxCollider({ x0: -half, z0: -0.12, x1: half, z1: 0.05 });
    });

/** A horseshoe of long tables, open at +z, for a council: a raised front, name boards, a carafe at every place. */
export const addHorseshoeTable = (context: ChunkContext, placement: PropPlacement, width = 5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const top = random.pick(['teak', 'woodPanel', 'laminate', 'grandOak'] as const);
        const depth = half * 0.7;
        const leg = (x: number, z: number) =>
            mesh.box('metalDark', [x - 0.04, 0, z - 0.04], [x + 0.04, 0.72, z + 0.04]);
        const slab = (x0: number, z0: number, x1: number, z1: number) => {
            mesh.box(top, [x0, 0.72, z0], [x1, 0.78, z1]);
            for (const x of [x0 + 0.1, x1 - 0.1]) for (const z of [z0 + 0.1, z1 - 0.1]) leg(x, z);
            context.addBoxCollider({ x0, z0, x1, z1 });
        };
        slab(-half, -depth, half, -depth + 0.8);
        slab(-half, -depth + 0.8, -half + 0.8, depth);
        slab(half - 0.8, -depth + 0.8, half, depth);
        for (let place = 0; place < 7; place++) {
            const x = -half + 1.2 + (place * (width - 2.4)) / 6;
            mesh.cylinder('glass', [x, -depth + 0.3], 0.04, [0.78, 0.9], { segments: 6 });
            mesh.orientedBox('plasticWhite', [x, 0.8, -depth + 0.65], [0.3, 0.1, 0.01], [0.3, 0, 0]);
            context.withDetail(
                `place${place}`,
                () => {
                    mesh.cylinder('metalDark', [x + 0.3, -depth + 0.4], 0.05, [0.78, 0.795], { segments: 8 });
                    mesh.tube('chrome', [x + 0.3, 0.795, -depth + 0.4], [x + 0.3, 0.98, -depth + 0.42], 0.006, 4);
                    mesh.tube('chrome', [x + 0.3, 0.98, -depth + 0.42], [x + 0.3, 1.0, -depth + 0.5], 0.005, 4);
                    mesh.sphere('metalDark', [x + 0.3, 1.0, -depth + 0.52], 0.022, 6);
                    mesh.cylinder('glass', [x - 0.15, -depth + 0.35], 0.032, [0.78, 0.86], {
                        topRadius: 0.038,
                        segments: 8,
                    });
                    mesh.box('darkPaint', [x - 0.09, 0.8135, -depth + 0.652], [x + 0.09, 0.8215, -depth + 0.654]);
                    mesh.box('brass', [x - 0.15, 0.78, -depth + 0.62], [x + 0.15, 0.8, -depth + 0.64]);
                },
                true,
            );
        }
        context.withDetail('horseshoe', () => {
            mesh.box('metalDark', [-half + 0.1, 0.3, -depth + 0.74], [half - 0.1, 0.72, -depth + 0.76], ['top']);
            for (const x of [-half + 0.1, half - 0.1])
                mesh.box('rubber', [x - 0.04, 0, -depth + 0.06], [x + 0.04, 0.014, -depth + 0.74]);
            mesh.box('brass', [-half, 0.725, -depth + 0.8], [half, 0.775, -depth + 0.804], ['top', 'bottom']);
        });
    });

/** A council chair on a swivel base, facing +z: a high leather back, arms, five castors. */
export const addCouncilChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const cover = random.pick(['grandLeather', 'grandLeatherBlack', 'grandVelvetGreen', 'fabricDark'] as const);
        mesh.cylinder('chrome', [0, 0], 0.04, [0.05, 0.4], { segments: 6 });
        for (let leg = 0; leg < 5; leg++) {
            const angle = (leg / 5) * Math.PI * 2;
            mesh.tube('chrome', [0, 0.06, 0], [Math.sin(angle) * 0.27, 0.05, Math.cos(angle) * 0.27], 0.012, 5);
        }
        context.withDetail(
            'council-chair',
            () => {
                for (let leg = 0; leg < 5; leg++) {
                    const angle = (leg / 5) * Math.PI * 2;
                    const [x, z] = [Math.sin(angle) * 0.27, Math.cos(angle) * 0.27];
                    mesh.sphere('rubber', [x, 0.03, z], 0.03, 5);
                    mesh.box('metalDark', [x - 0.012, 0.04, z - 0.012], [x + 0.012, 0.08, z + 0.012]);
                }
                mesh.cylinder('rubber', [0, 0], 0.046, [0.16, 0.3], { segments: 8 });
                mesh.cylinder('chrome', [0, 0], 0.05, [0.1, 0.12], { segments: 8 });
                mesh.box('chrome', [-0.24, 1.15, -0.29], [0.24, 1.17, -0.2]);
                for (const x of [-0.12, 0.12])
                    for (const y of [0.75, 0.95]) mesh.sphere('brass', [x, y, -0.195], 0.012, 5);
                for (const y of [0.65, 0.85, 1.05])
                    mesh.box('darkPaint', [-0.22, y, -0.1995], [0.22, y + 0.004, -0.1985]);
                for (const x of [-0.27, 0.27]) mesh.box('chrome', [x - 0.04, 0.5, 0.18], [x + 0.04, 0.52, 0.2]);
            },
            true,
        );
        mesh.roundedBox(cover, [-0.25, 0.4, -0.25], [0.25, 0.5, 0.25], 0.04, 1);
        mesh.roundedBox(cover, [-0.24, 0.5, -0.28], [0.24, 1.15, -0.2], 0.05, 1);
        for (const x of [-0.27, 0.27]) mesh.box('chrome', [x - 0.015, 0.5, -0.2], [x + 0.015, 0.68, 0.2]);
        context.addBoxCollider({ x0: -0.28, z0: -0.3, x1: 0.28, z1: 0.28 });
        context.addSeat([0, 0.5, 0], { span: 0 });
    });

/**
 * A showcase on a plinth, facing +z: a glass case on a block of cast concrete or black stone, and in it
 * something small: a model of a building, a stone, a folded cloth, a skull, or nothing, the card still pinned.
 */
export const addShowcase = (context: ChunkContext, placement: PropPlacement, material?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const plinth = material ?? random.pick([...castings, 'marbleBlack', 'basalt'] as const);
        const high = random.range(0.7, 1.0);
        mesh.box(plinth, [-0.45, 0, -0.45], [0.45, high, 0.45]);
        mesh.box('glass', [-0.4, high, -0.4], [0.4, high + 0.7, 0.4], ['bottom']);
        mesh.box('chrome', [-0.41, high + 0.7, -0.41], [0.41, high + 0.72, 0.41]);
        const content = random.weighted({ model: 2, stone: 1.5, cloth: 1, skull: 0.7, empty: 1 });
        if (content === 'model') {
            for (let block = 0; block < 4; block++) {
                const [x, z] = [random.range(-0.25, 0.2), random.range(-0.25, 0.2)];
                mesh.box('plasticWhite', [x, high, z], [x + 0.12, high + random.range(0.1, 0.4), z + 0.12]);
            }
        } else if (content === 'stone') mesh.sphere('basalt', [0, high + 0.15, 0], 0.15, 8);
        else if (content === 'cloth')
            mesh.roundedBox('grandTapestry', [-0.25, high, -0.2], [0.25, high + 0.08, 0.2], 0.03, 1);
        else if (content === 'skull') mesh.sphere('grandIvory', [0, high + 0.12, 0], 0.11, 8);
        mesh.box('brass', [-0.1, high * 0.5, 0.45], [0.1, high * 0.5 + 0.06, 0.46]);
        context.withDetail('showcase', () => {
            mesh.box(plinth, [-0.47, 0, -0.47], [0.47, 0.06, 0.47]);
            mesh.box(plinth, [-0.47, high - 0.04, -0.47], [0.47, high, 0.47]);
            for (const x of [-0.4, 0.4])
                for (const z of [-0.4, 0.4])
                    mesh.box('chrome', [x - 0.012, high, z - 0.012], [x + 0.012, high + 0.7, z + 0.012]);
            mesh.box('metalDark', [-0.42, high + 0.72, -0.42], [0.42, high + 0.75, 0.42]);
            mesh.box('chrome', [-0.4, high + 0.002, 0.4], [0.4, high + 0.03, 0.412]);
            mesh.box('brass', [-0.05, high + 0.35, 0.4], [0.05, high + 0.4, 0.412]);
            mesh.box('darkPaint', [-0.005, high + 0.36, 0.412], [0.005, high + 0.385, 0.4125]);
            mesh.box('plasticWhite', [-0.09, high * 0.5 + 0.01, 0.46], [0.09, high * 0.5 + 0.05, 0.4605]);
            mesh.box('darkPaint', [-0.07, high * 0.5 + 0.03, 0.4605], [0.05, high * 0.5 + 0.036, 0.461]);
        });
        context.addBoxCollider({ x0: -0.45, z0: -0.45, x1: 0.45, z1: 0.45 });
    });

/** A concrete planter trough `length` along x: a long cast box with a lip, planted with grass, a hedge or a single bare tree. */
export const addTrough = (context: ChunkContext, placement: PropPlacement, length = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const cast = random.pick(castings);
        mesh.box(cast, [-half, 0, -0.4], [half, 0.6, 0.4]);
        mesh.box('plasterWall', [-half + 0.1, 0.6, -0.3], [half - 0.1, 0.62, 0.3]);
        const planting = random.weighted({ hedge: 2, grass: 2, tree: 1.2, bare: 1 });
        if (planting === 'hedge') mesh.roundedBox('leaf', [-half + 0.1, 0.6, -0.3], [half - 0.1, 1.2, 0.3], 0.15, 2);
        else if (planting === 'grass')
            for (let blade = 0; blade < length * 6; blade++)
                mesh.tube(
                    'leaf',
                    [random.range(-half + 0.2, half - 0.2), 0.6, random.range(-0.25, 0.25)],
                    [random.range(-half, half), 0.6 + random.range(0.3, 0.7), random.range(-0.3, 0.3)],
                    0.006,
                    3,
                );
        else if (planting === 'tree') {
            mesh.tube('teak', [0, 0.6, 0], [0.05, 2.2, 0], 0.05, 6);
            mesh.sphere('leaf', [0.05, 2.5, 0], 0.65, 8);
        }
        context.withDetail('trough', () => {
            const { random: own } = context;
            mesh.box(cast, [-half - 0.03, 0, -0.43], [half + 0.03, 0.08, 0.43]);
            mesh.box(cast, [-half - 0.02, 0.56, -0.42], [half + 0.02, 0.6, 0.42]);
            for (const x of [-half * 0.5, half * 0.5])
                mesh.box('darkPaint', [x - 0.04, 0.05, 0.4], [x + 0.04, 0.09, 0.402]);
            for (let seam = 1; seam < length; seam++)
                mesh.box('darkPaint', [-half + seam - 0.003, 0.08, 0.4], [-half + seam + 0.003, 0.56, 0.402]);
            for (let stone = 0; stone < length * 6; stone++)
                mesh.sphere(
                    'concrete',
                    [own.range(-half + 0.15, half - 0.15), 0.615, own.range(-0.25, 0.25)],
                    own.range(0.015, 0.035),
                    4,
                );
            if (planting === 'grass' || planting === 'bare')
                for (let blade = 0; blade < length * 4; blade++) {
                    const x = own.range(-half + 0.2, half - 0.2);
                    mesh.tube(
                        'leaf',
                        [x, 0.6, own.range(-0.25, 0.25)],
                        [x + own.range(-0.1, 0.1), 0.6 + own.range(0.1, 0.3), own.range(-0.28, 0.28)],
                        0.005,
                        3,
                    );
                }
        });
        context.addBoxCollider({ x0: -half, z0: -0.4, x1: half, z1: 0.4 });
        context.addSurface({ x0: -half, z0: -0.4, x1: half, z1: 0.4 }, 0.6, 'seat');
    });

/** A noticeboard on two posts, facing +z: cork under a frame, papers pinned in drifts, most of them curled or fallen. */
export const addNoticeBoard = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.7, 0.7]) mesh.box('metalDark', [x - 0.03, 0, -0.03], [x + 0.03, 2.1, 0.03]);
        mesh.box('metalDark', [-0.78, 0.9, -0.04], [0.78, 1.9, 0.04]);
        mesh.box('cardboard', [-0.72, 0.96, 0.04], [0.72, 1.84, 0.05]);
        for (let sheet = 0; sheet < random.integer(3, 12); sheet++)
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.6, 0.6), random.range(1.05, 1.75), 0.06],
                [0.14, 0.2, 0.004],
                [0, 0, random.range(-0.3, 0.3)],
            );
        context.withDetail(
            'noticeboard',
            () => {
                const { random: own } = context;
                for (const x of [-0.7, 0.7]) {
                    mesh.sphere('metalDark', [x, 2.12, 0], 0.04, 6);
                    mesh.box('metalDark', [x - 0.06, 0, -0.06], [x + 0.06, 0.02, 0.06]);
                }
                mesh.box('brass', [-0.3, 1.9, 0.04], [0.3, 1.97, 0.05]);
                mesh.box('darkPaint', [-0.25, 1.925, 0.05], [0.25, 1.94, 0.0505]);
                for (const [x, y] of [
                    [-0.74, 0.93],
                    [0.74, 0.93],
                    [-0.74, 1.87],
                    [0.74, 1.87],
                ] as const)
                    mesh.sphere('chrome', [x, y, 0.045], 0.01, 4);
                for (let sheet = 0; sheet < own.integer(3, 6); sheet++) {
                    const [x, y] = [own.range(-0.6, 0.6), own.range(1.05, 1.75)];
                    const tilt = own.range(-0.15, 0.15);
                    mesh.orientedBox(
                        own.pick(['plasticWhite', 'plasticYellow', 'plasticBeige'] as const),
                        [x, y, 0.056],
                        [0.18, 0.24, 0.004],
                        [0, 0, tilt],
                    );
                    for (let line = 0; line < 4; line++)
                        mesh.orientedBox(
                            'darkPaint',
                            [
                                x - Math.sin(tilt) * (0.08 - line * 0.045),
                                y + Math.cos(tilt) * (0.08 - line * 0.045),
                                0.0585,
                            ],
                            [0.13, 0.008, 0.002],
                            [0, 0, tilt],
                        );
                    mesh.sphere(own.pick(['plasticRed', 'toyBlue', 'brass'] as const), [x, y + 0.1, 0.062], 0.009, 4);
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -0.78, z0: -0.05, x1: 0.78, z1: 0.06 });
    });

/** A bronze or iron ash urn on a ring of stone, `height` tall, such as stands at a hall's door: a drum of dark metal with a rim of sand. */
export const addAshStand = (context: ChunkContext, placement: PropPlacement, height = 0.9): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const metal = random.pick(['metalDark', 'bronze', 'chrome'] as const);
        mesh.cylinder(metal, [0, 0], 0.035, [0, height - 0.2], { segments: 6 });
        mesh.cylinder('concrete', [0, 0], 0.2, [0, 0.04], { segments: 10 });
        mesh.cylinder(metal, [0, 0], 0.17, [height - 0.2, height], { segments: 12 });
        mesh.cylinder('sand', [0, 0], 0.14, [height, height + 0.005], { segments: 12 });
        context.withDetail(
            'ash-stand',
            () => {
                const { random: own } = context;
                mesh.cylinder(metal, [0, 0], 0.18, [height - 0.205, height - 0.19], { segments: 12 });
                mesh.cylinder(metal, [0, 0], 0.18, [height - 0.02, height + 0.01], { topRadius: 0.17, segments: 12 });
                mesh.cylinder(metal, [0, 0], 0.172, [height * 0.55 - 0.01, height * 0.55 + 0.01], { segments: 12 });
                mesh.cylinder('concrete', [0, 0], 0.17, [0.04, 0.08], { topRadius: 0.12, segments: 10 });
                mesh.cylinder('sand', [0, 0], 0.1, [height, height + 0.03], { topRadius: 0.05, segments: 10 });
                for (let butt = 0; butt < own.integer(2, 6); butt++) {
                    const angle = own.range(0, Math.PI * 2);
                    const reach = own.range(0.02, 0.1);
                    const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
                    mesh.tube(
                        'plasticBeige',
                        [x, height + 0.02, z],
                        [x + own.range(-0.03, 0.03), height + 0.03, z + own.range(-0.03, 0.03)],
                        0.004,
                        3,
                    );
                }
                for (const x of [-0.17, 0.17]) mesh.sphere('chrome', [x, height - 0.1, 0], 0.016, 5);
            },
            true,
        );
        context.addCircleCollider([0, 0], 0.2);
    });

/** A railing of steel tube on posts, `length` along x: a handrail at hip height and another low, for the edges of a ramp. */
export const addHandrail = (context: ChunkContext, from: Vec2, to: Vec2, height = 0.95): void => {
    const { mesh } = context;
    mesh.tube('metalDark', [from[0], height, from[1]], [to[0], height, to[1]], 0.025, 6);
    mesh.tube('metalDark', [from[0], height * 0.5, from[1]], [to[0], height * 0.5, to[1]], 0.018, 6);
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    context.withDetail('handrail-ends', () => {
        for (const [x, z] of [from, to]) {
            mesh.sphere('metalDark', [x, height, z], 0.028, 6);
            mesh.sphere('metalDark', [x, height * 0.5, z], 0.021, 5);
        }
    });
    const posts = Math.max(2, Math.ceil(length / 1.5) + 1);
    for (let post = 0; post < posts; post++) {
        const t = post / (posts - 1);
        mesh.tube(
            'metalDark',
            [from[0] + (to[0] - from[0]) * t, 0, from[1] + (to[1] - from[1]) * t],
            [from[0] + (to[0] - from[0]) * t, height, from[1] + (to[1] - from[1]) * t],
            0.02,
            5,
        );
        context.withDetail(
            'handrail-post',
            () => {
                const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
                mesh.cylinder('metalDark', [x, z], 0.06, [0, 0.01], { segments: 8 });
                mesh.cylinder('chrome', [x, z], 0.03, [height - 0.025, height + 0.025], { segments: 6 });
                mesh.cylinder('chrome', [x, z], 0.024, [height * 0.5 - 0.02, height * 0.5 + 0.02], { segments: 6 });
                for (const [dx, dz] of [
                    [0.04, 0],
                    [-0.04, 0],
                ] as const)
                    mesh.sphere('chrome', [x + dx, 0.015, z + dz], 0.008, 4);
            },
            true,
        );
    }
};
