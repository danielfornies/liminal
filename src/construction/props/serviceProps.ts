import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { axisQuad } from '../quads';

/** A row of steel lockers `length` long along x, doors facing +z. */
export const addLockerBank = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const half = length / 2;
        const height = 1.9;
        context.mesh.box('metalPaint', [-half, 0, -0.5], [half, height, 0], ['bottom', 's']);
        const front = axisQuad('z', 0, [-half, 0.1, 0], [half, height, 0]);
        const doors = Math.max(1, Math.round(length / 0.4));
        context.mesh.quad(
            'locker',
            front,
            [0, 0, 1],
            [
                [0, 0],
                [doors / 4, 0],
                [doors / 4, 1],
                [0, 1],
            ],
        );
        context.mesh.box('metalDark', [-half, 0, 0], [half, 0.1, -0.02], ['bottom']);
        context.addBoxCollider({ x0: -half, z0: -0.5, x1: half, z1: 0 });
    });

/** A shower stall: tiled side partitions, a riser pipe and a rose. Open towards +z. */
export const addShowerStall = (context: ChunkContext, placement: PropPlacement, width = 1.2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        for (const x of [-half, half]) {
            mesh.box('serviceWall', [x - 0.05, 0, -0.1], [x + 0.05, 2, 1.3], ['bottom']);
            context.addBoxCollider({ x0: x - 0.05, z0: -0.1, x1: x + 0.05, z1: 1.3 });
        }
        mesh.tube('chrome', [0, 0.9, 0.04], [0, 2.15, 0.04], 0.02, 8);
        mesh.tube('chrome', [0, 2.15, 0.04], [0, 2.15, 0.3], 0.02, 8);
        mesh.cylinder('chrome', [0, 0.3], 0.09, [2.05, 2.12], { topRadius: 0.03, segments: 16 });
        mesh.box('chrome', [-0.05, 1.1, 0.02], [0.05, 1.2, 0.08]);
        mesh.disc('metalDark', [0, 0.6], [0, 0.07], 0.003);
    });
