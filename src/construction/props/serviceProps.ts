import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { axisQuad } from '../quads';

/**
 * The locker `width` wide from `x0` with its door swung open: its dark inside, two shelves, a rail. Its
 * walls stand a hair inside the carcass, whose end panels would otherwise show through them.
 */
const addOpenLocker = (mesh: MeshBatcher, x0: number, width: number, height: number, swing = 1.1): void => {
    const [left, right] = [x0 + 0.002, x0 + width - 0.002];
    mesh.quad('metalDark', axisQuad('z', -0.46, [x0, 0.1, 0], [x0 + width, height, 0]), [0, 0, 1]);
    mesh.quad('metalDark', axisQuad('x', left, [left, 0.1, -0.46], [left, height, 0]), [1, 0, 0]);
    mesh.quad('metalDark', axisQuad('x', right, [right, 0.1, -0.46], [right, height, 0]), [-1, 0, 0]);
    mesh.quad('metalDark', axisQuad('y', height - 0.02, [x0, 0, -0.46], [x0 + width, 0, 0]), [0, -1, 0]);
    for (const y of [0.1, 1.55]) mesh.box('metalPaint', [x0 + 0.01, y, -0.46], [x0 + width - 0.01, y + 0.015, -0.02]);
    mesh.tube('chrome', [x0 + 0.03, 1.5, -0.25], [x0 + width - 0.03, 1.5, -0.25], 0.008, 6);
    mesh.withFrame({ position: [x0 + width, 0], turns: 0 }, () => {
        mesh.orientedBox(
            'locker',
            [-Math.cos(swing) * width * 0.5, 1, Math.sin(swing) * width * 0.5],
            [width - 0.01, height - 0.1, 0.012],
            [0, swing, 0],
        );
    });
};

/**
 * A row of steel lockers `length` long along x, doors facing +z: painted doors with handles and number
 * plates on a dark plinth, under a sloping top. Now and then a door hangs open.
 */
export const addLockerBank = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const height = 1.9;
        const doors = Math.max(1, Math.round(length / 0.4));
        const doorWidth = length / doors;
        const open = new Map<number, number>();
        if (doors > 2 && random.chance(0.5))
            for (let n = random.integer(1, 2); n > 0; n--)
                open.set(random.integer(0, doors - 1), random.range(0.5, 1.5));
        mesh.box('metalPaint', [-half, 0, -0.5], [half, height, -0.02], ['bottom', 's']);
        mesh.box('metalPaint', [-half - 0.01, 0.1, -0.5], [half + 0.01, height, -0.48], ['bottom', 'top']);
        for (const x of [-half - 0.01, half])
            mesh.box('metalPaint', [x, 0.1, -0.5], [x + 0.01, height, 0.005], ['bottom', 'top']);
        mesh.orientedBox('metalPaint', [0, height + 0.06, -0.24], [length + 0.02, 0.025, 0.54], [0.22, 0, 0]);

        for (let door = 0; door < doors; door++) {
            const x0 = -half + door * doorWidth;
            const u = (door % 4) / 4;
            const face = axisQuad('z', 0, [x0, 0.1, 0], [x0 + doorWidth, height, 0]);
            const uvs: [[number, number], [number, number], [number, number], [number, number]] = [
                [u, 0],
                [u + 0.25, 0],
                [u + 0.25, 1],
                [u, 1],
            ];
            const swing = open.get(door);
            if (swing !== undefined) {
                addOpenLocker(mesh, x0, doorWidth, height, swing);
                continue;
            }
            mesh.quad('locker', face, [0, 0, 1], uvs);
            const handleX = x0 + doorWidth * 0.85;
            mesh.roundedBox('chrome', [handleX - 0.012, 0.97, 0], [handleX + 0.012, 1.11, 0.03], 0.008, 1);
            mesh.box('chrome', [handleX - 0.02, 1.0, 0.03], [handleX + 0.02, 1.08, 0.035], ['n']);
            const middle = x0 + doorWidth / 2;
            mesh.box('brass', [middle - 0.035, 1.7, 0], [middle + 0.035, 1.735, 0.004], ['n']);
            if (random.chance(0.06)) {
                const hang = random.pick(['linen', 'fabric', 'plasticRed'] as const);
                mesh.box(hang, [middle - 0.08, 0.5, 0.004], [middle + 0.06, 0.62, 0.012]);
                mesh.box(hang, [middle - 0.08, 0.5, -0.004], [middle + 0.06, 0.62, 0.004], ['n']);
            }
        }
        for (let n = 0; n < 2; n++) {
            if (random.chance(0.12)) {
                const x = random.range(-half + 0.2, half - 0.2);
                mesh.orientedBox('rubber', [x, 0.012, 0.25], [0.1, 0.024, 0.26], [0, random.range(-1, 1), 0]);
            }
        }
        // A hair short of the carcass's ends, so its own ends never lie in their plane.
        mesh.box('metalDark', [-half + 0.002, 0, -0.04], [half - 0.002, 0.1, 0.0], ['bottom']);
        context.addBoxCollider({ x0: -half, z0: -0.5, x1: half, z1: 0 });
    });

/** What a bather left in the stall: a soap, a dropped towel, a bottle, or nothing. */
const addShowerLitter = (context: ChunkContext, half: number): void => {
    const { mesh, random } = context;
    const litter = random.pick(['soap', 'towel', 'bottle', 'none', 'none'] as const);
    if (litter === 'soap')
        mesh.orientedBox(
            'plasticBeige',
            [random.range(-0.3, 0.3), 0.02, random.range(0.5, 1)],
            [0.09, 0.035, 0.06],
            [0, random.range(0, 3), 0],
            0.012,
        );
    else if (litter === 'towel')
        mesh.orientedBox(
            'linen',
            [random.range(-0.2, 0.2), 0.015, random.range(0.6, 1)],
            [0.6, 0.03, 0.4],
            [0, random.range(-0.6, 0.6), 0],
            0.012,
        );
    else if (litter === 'bottle')
        mesh.cylinder('plasticYellow', [half * random.pick([-1, 1]) * 0.7, random.range(0.2, 0.5)], 0.04, [0, 0.2], {
            segments: 8,
        });
};

/** A shower stall: tiled side partitions with rounded fronts, a mixer, a riser and a rose. Open towards +z. */
export const addShowerStall = (context: ChunkContext, placement: PropPlacement, width = 1.2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        for (const x of [-half, half]) {
            mesh.box('serviceWall', [x - 0.05, 0, -0.1], [x + 0.05, 2, 1.25], ['bottom', 'top']);
            mesh.cylinder('coping', [x, 1.25], 0.05, [0, 2], { segments: 12 });
            mesh.roundedBox('coping', [x - 0.06, 2, -0.1], [x + 0.06, 2.04, 1.31], 0.015, 1);
            context.addBoxCollider({ x0: x - 0.05, z0: -0.1, x1: x + 0.05, z1: 1.3 });
        }
        mesh.tube('chrome', [0, 1.15, 0.05], [0, 2.1, 0.05], 0.016, 10);
        mesh.torus('chrome', [0, 2.1, 0.09], 0.04, 0.016, { axis: 'x', arc: Math.PI / 2 });
        mesh.tube('chrome', [0, 2.14, 0.09], [0, 2.14, 0.3], 0.016, 10);
        mesh.lathe(
            'chrome',
            [0, 2.02, 0.32],
            [
                [0, 0],
                [0.085, 0],
                [0.09, 0.02],
                [0.06, 0.06],
                [0.025, 0.1],
                [0.02, 0.12],
                [0, 0.12],
            ],
            16,
        );
        mesh.disc('metalDark', [0, 0.32], [0, 0.08], 2.019, 'down');
        mesh.cylinder('chrome', [0, 0.045], 0.05, [1.08, 1.22], { segments: 14 });
        mesh.box('chrome', [-0.014, 1.14, 0.045], [0.014, 1.16, 0.15]);
        mesh.sphere('chrome', [0, 1.15, 0.15], 0.018, 8);
        mesh.roundedBox('chrome', [0.25, 1.25, 0], [0.4, 1.27, 0.1], 0.008, 1);
        mesh.disc('chrome', [0, 0.6], [0.05, 0.08], 0.004);
        mesh.disc('metalDark', [0, 0.6], [0, 0.05], 0.003);
        addShowerLitter(context, half);
    });

/** A mop standing in its yellow wringer bucket, the strands gone grey, left where the last shift ended. */
export const addMopBucket = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.cylinder('plasticYellow', [0, 0], 0.17, [0.02, 0.36], { topRadius: 0.21, segments: 12 });
        mesh.disc('darkWater', [0, 0], [0, 0.2], random.range(0.2, 0.3));
        mesh.box('metalPaint', [-0.2, 0.36, -0.12], [0.2, 0.4, 0.12]);
        const lean = random.range(0.1, 0.25);
        mesh.tube('woodPanel', [0, 0.3, 0], [lean, 1.5, 0.05], 0.014, 6);
        mesh.cylinder('linen', [0, 0], 0.07, [0.38, 0.5], { topRadius: 0.1, segments: 8 });
        context.addCircleCollider([0, 0], 0.24);
    });

/** A cleaner's trolley: a grey frame on casters, a bin bag on one side, shelves of rags, bottles and rolls. */
export const addCleaningTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.4, 0.4])
            for (const z of [-0.2, 0.2]) {
                mesh.cylinder('rubber', [x, z], 0.04, [0, 0.08], { segments: 6 });
                mesh.tube('chrome', [x, 0.08, z], [x, 0.95, z], 0.014, 6);
            }
        for (const y of [0.3, 0.62]) mesh.box('metalPaint', [-0.44, y, -0.24], [0.44, y + 0.03, 0.24]);
        mesh.box('metalPaint', [-0.44, 0.95, -0.24], [0.44, 0.97, -0.2]);
        mesh.cylinder('plasticBeige', [-0.2, 0], 0.18, [0.1, 0.62], { segments: 8 });
        const items = random.integer(2, 4);
        for (let n = 0; n < items; n++) {
            const x = random.range(0, 0.38);
            const shelf = random.pick([0.33, 0.65] as const);
            const kind = random.pick(['bottle', 'plasticRed', 'linen'] as const);
            mesh.cylinder(kind, [x, random.range(-0.14, 0.14)], 0.045, [shelf, shelf + 0.2], { segments: 6 });
        }
        mesh.orientedBox('linen', [0.15, 0.68, 0], [0.3, 0.06, 0.3], [0, random.range(-0.5, 0.5), 0], 0.02);
        context.addBoxCollider({ x0: -0.46, z0: -0.26, x1: 0.46, z1: 0.26 });
    });

/**
 * A changing cabin `width` wide and `depth` deep, its back to the wall: the placement is the middle of its
 * back, facing out. Laminate partitions either side on short chrome legs, a slatted bench across the back,
 * a hook, and a curtain on a rail across the front, drawn most of the way aside.
 */
export const addChangingCabin = (context: ChunkContext, placement: PropPlacement, width = 1.1, depth = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        for (const x of [-half + 0.02, half - 0.02]) {
            mesh.box('laminate', [x - 0.015, 0.15, 0], [x + 0.015, 2, depth]);
            mesh.cylinder('chrome', [x, depth - 0.04], 0.018, [0, 0.15], { segments: 6 });
            context.addBoxCollider({ x0: x - 0.02, z0: 0, x1: x + 0.02, z1: depth });
        }
        mesh.tube('chrome', [-half + 0.02, 1.96, depth - 0.04], [half - 0.02, 1.96, depth - 0.04], 0.01, 6);
        const drawn = random.range(0.18, 0.4) * width;
        const from = random.chance(0.5) ? -half + 0.04 : half - 0.04 - drawn;
        mesh.box('fabric', [from, 0.4, depth - 0.07], [from + drawn, 1.93, depth - 0.03]);
        mesh.box('teak', [-half + 0.05, 0.42, 0.02], [half - 0.05, 0.46, 0.42]);
        for (const x of [-half + 0.08, half - 0.12]) mesh.box('metalDark', [x, 0, 0.06], [x + 0.04, 0.42, 0.38]);
        mesh.tube('chrome', [0, 1.65, 0], [0, 1.68, 0.09], 0.008, 6);
        context.addBoxCollider({ x0: -half + 0.05, z0: 0, x1: half - 0.05, z1: 0.42 });
        context.addSeat([0, 0.46, 0.22], { span: Math.max(0, half - 0.4), backless: true });
    });

/**
 * A tiled washstand `length` long, its back to the wall: the placement is the middle of its back, facing
 * out. A stone top with a white basin and a chrome tap about every 0.9 m.
 */
export const addWashstand = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        mesh.box('serviceWall', [-half, 0, 0], [half, 0.82, 0.55], ['bottom']);
        mesh.box('coping', [-half - 0.02, 0.82, 0], [half + 0.02, 0.86, 0.58], ['bottom']);
        const basins = Math.max(1, Math.floor(length / 0.9));
        for (let k = 0; k < basins; k++) {
            const x = -half + ((k + 0.5) * length) / basins;
            mesh.disc('plasticWhite', [x, 0.32], [0, 0.19], 0.862);
            mesh.ring('plasticWhite', [x, 0.32], 0.19, [0.86, 0.885], 'outward');
            mesh.disc('plasticWhite', [x, 0.32], [0.16, 0.19], 0.885);
            mesh.disc('metalDark', [x, 0.32], [0, 0.025], 0.864);
            mesh.tube('chrome', [x, 0.86, 0.06], [x, 1.04, 0.06], 0.014, 8);
            mesh.tube('chrome', [x, 1.04, 0.06], [x, 1.02, 0.17], 0.012, 8);
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.58 });
    });
