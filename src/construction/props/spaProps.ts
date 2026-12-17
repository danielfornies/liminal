import { BoxGeometry, Matrix4 } from 'three';
import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** A teak-slatted bench on two concrete blocks, its length along x. */
export const addBench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const half = length / 2;
        const { mesh } = context;
        for (const x of [-half + 0.25, half - 0.25])
            mesh.box('concrete', [x - 0.12, 0, -0.2], [x + 0.12, 0.4, 0.2], ['bottom']);
        for (let slat = 0; slat < 4; slat++) {
            const z = -0.21 + slat * 0.11;
            mesh.box('teak', [-half, 0.4, z], [half, 0.45, z + 0.09]);
        }
        context.addBoxCollider({ x0: -half, z0: -0.24, x1: half, z1: 0.24 });
    });

/** A white plastic sun lounger, head end at +z with the backrest raised. */
export const addLounger = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('plasticWhite', [-0.32, 0.22, -0.95], [0.32, 0.3, 0.45]);
        for (const [x, z] of [
            [-0.27, -0.88],
            [0.27, -0.88],
            [-0.27, 0.38],
            [0.27, 0.38],
        ]) {
            mesh.box('plasticWhite', [x - 0.03, 0, z - 0.03], [x + 0.03, 0.22, z + 0.03], ['bottom']);
        }
        const tilt = -0.95;
        const backrest = new Matrix4().makeTranslation(0, 0.3 + 0.36 * Math.sin(-tilt), 0.45 + 0.36 * Math.cos(tilt));
        backrest.multiply(new Matrix4().makeRotationX(tilt));
        mesh.geometry('plasticWhite', new BoxGeometry(0.64, 0.06, 0.72), backrest);
        context.addBoxCollider({ x0: -0.35, z0: -1, x1: 0.35, z1: 0.95 });
    });

/** A potted palm-like plant. */
export const addPlant = (context: ChunkContext, placement: PropPlacement, height = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('terracotta', [0, 0], 0.22, [0, 0.45], { topRadius: 0.27, segments: 16 });
        mesh.disc('cardboard', [0, 0], [0, 0.25], 0.42);
        const random = context.random;
        for (let leaf = 0; leaf < 7; leaf++) {
            const angle = (leaf / 7) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = random.range(0.1, 0.35);
            const y = random.range(0.7, height);
            mesh.sphere('leaf', [Math.cos(angle) * reach, y, Math.sin(angle) * reach], random.range(0.18, 0.3), 10);
        }
        context.addCircleCollider([0, 0], 0.3);
    });
