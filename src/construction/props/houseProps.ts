import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** A kitchen sink of white stoneware on two brick piers, its back to -z: a wooden drainer beside it, two brass taps on the wall over it. */
export const addStoneSink = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const drainer = random.chance(0.5) ? 1 : -1;
        for (const x of [-0.4, 0.4]) mesh.box('fieldBrick', [x - 0.06, 0, -0.26], [x + 0.06, 0.62, 0.2], ['bottom']);
        // The basin: a floor and four thick sides.
        mesh.box('porcelain', [-0.48, 0.62, -0.28], [0.48, 0.67, 0.28]);
        for (const z of [-0.28, 0.23]) mesh.box('porcelain', [-0.48, 0.67, z], [0.48, 0.86, z + 0.05], ['bottom']);
        for (const x of [-0.48, 0.43]) mesh.box('porcelain', [x, 0.67, -0.23], [x + 0.05, 0.86, 0.23], ['bottom']);
        mesh.box('metalRust', [-0.03, 0.67, -0.03], [0.03, 0.674, 0.03], ['bottom']);
        const [near, far] = [drainer * 0.48, drainer * 1.02];
        mesh.box('plankOld', [Math.min(near, far), 0.8, -0.28], [Math.max(near, far), 0.84, 0.26]);
        const leg = far - drainer * 0.07;
        mesh.box('plankOld', [leg - 0.03, 0, 0.16], [leg + 0.03, 0.8, 0.22], ['bottom']);
        for (const x of [-0.14, 0.14]) {
            mesh.tube('brass', [x, 1.02, -0.3], [x, 1.02, -0.14], 0.014, 6);
            mesh.tube('brass', [x, 1.02, -0.14], [x, 0.95, -0.13], 0.014, 6);
            mesh.box('brass', [x - 0.03, 1.035, -0.21], [x + 0.03, 1.05, -0.19]);
        }
        context.addSurface(
            { x0: Math.min(near, far) + 0.05, z0: -0.22, x1: Math.max(near, far) - 0.05, z1: 0.2 },
            0.84,
            'counter',
        );
        context.addBoxCollider({ x0: Math.min(-0.48, far), z0: -0.28, x1: Math.max(0.48, far), z1: 0.28 });
    });
