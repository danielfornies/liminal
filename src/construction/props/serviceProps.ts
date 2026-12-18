import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { axisQuad } from '../quads';

/**
 * The locker `width` wide from `x0` with its door swung open: its dark inside, two shelves, a rail. Its
 * walls stand a hair inside the carcass, whose end panels would otherwise show through them.
 */
const addOpenLocker = (mesh: MeshBatcher, x0: number, width: number, height: number): void => {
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
            [-Math.cos(1.1) * width * 0.5, 1, Math.sin(1.1) * width * 0.5],
            [width - 0.01, height - 0.1, 0.012],
            [0, 1.1, 0],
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
        const open = doors > 2 && random.chance(0.35) ? random.integer(0, doors - 1) : -1;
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
            if (door === open) {
                addOpenLocker(mesh, x0, doorWidth, height);
                continue;
            }
            mesh.quad('locker', face, [0, 0, 1], uvs);
            const handleX = x0 + doorWidth * 0.85;
            mesh.roundedBox('chrome', [handleX - 0.012, 0.97, 0], [handleX + 0.012, 1.11, 0.03], 0.008, 1);
            mesh.box('chrome', [handleX - 0.02, 1.0, 0.03], [handleX + 0.02, 1.08, 0.035], ['n']);
            const middle = x0 + doorWidth / 2;
            mesh.box('brass', [middle - 0.035, 1.7, 0], [middle + 0.035, 1.735, 0.004], ['n']);
        }
        // A hair short of the carcass's ends, so its own ends never lie in their plane.
        mesh.box('metalDark', [-half + 0.002, 0, -0.04], [half - 0.002, 0.1, 0.0], ['bottom']);
        context.addBoxCollider({ x0: -half, z0: -0.5, x1: half, z1: 0 });
    });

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
    });
