import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addPlainChair } from '../elements/surreal';

/** What a cell of the megastructure is lived in with: cast where it stands, of the structure's own concrete, and lit along its seams. */

/** A bunk's length, along x, and how far it stands out from the wall behind it. */
export const bunkSize = { length: 2.1, depth: 0.95 } as const;

/** A bunk cast into the wall at -z: a slab on a plinth with a seam of light under it, a thin pad and a folded blanket, and a shelf overhead. */
export const addCastBunk = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [half, deep] = [bunkSize.length / 2, bunkSize.depth / 2];
        mesh.box('megaPaleConcrete', [-half, 0, -deep], [half, 0.16, deep - 0.16]);
        mesh.box('lightSeam', [-half + 0.1, 0.12, deep - 0.16], [half - 0.1, 0.145, deep - 0.145]);
        mesh.box('megaPaleConcrete', [-half, 0.16, -deep], [half, 0.4, deep]);
        mesh.roundedBox('rubber', [-half + 0.14, 0.4, -deep + 0.05], [half - 0.04, 0.48, deep - 0.05], 0.03, 1);
        mesh.roundedBox('fabricDark', [half - 0.52, 0.48, -deep + 0.12], [half - 0.12, 0.58, deep - 0.14], 0.03, 1);
        mesh.box('megaPaleConcrete', [-half, 0.4, -deep], [-half + 0.12, 1.5, deep]);
        mesh.box('megaPaleConcrete', [-half, 1.5, -deep], [half, 1.6, -deep + 0.4]);
        context.withDetail('castBunk', () => {
            for (const x of [-half + 0.5, 0.05, half - 0.4])
                mesh.box('metalDark', [x, 0.26, deep], [x + 0.03, 0.29, deep + 0.002]);
            mesh.box('metalPaint', [-half + 0.3, 1.6, -deep + 0.08], [-half + 0.62, 1.78, -deep + 0.32]);
        });
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
        context.addSeat([0.1, 0.48, deep - 0.25], { span: half - 0.6, backless: true });
    });

/** A counter cast along the wall at -z, `length` metres of it: a steel basin let into its top under a bent pipe, and a locker overhead with a light under it. */
export const addCastCounter = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [half, deep] = [length / 2, 0.32];
        mesh.box('megaPaleConcrete', [-half, 0.1, -deep], [half, 0.9, deep]);
        mesh.box('megaPaleConcrete', [-half + 0.06, 0, -deep], [half - 0.06, 0.1, deep - 0.08]);
        const basin = half * 0.45;
        mesh.box('metalPaint', [basin - 0.28, 0.9, -0.2], [basin + 0.28, 0.915, 0.22]);
        mesh.level('metalDark', { x0: basin - 0.24, z0: -0.16, x1: basin + 0.24, z1: 0.18 }, 0.918);
        mesh.tube('metalDark', [basin, 0.9, -0.25], [basin, 1.2, -0.25], 0.018, 6);
        mesh.tube('metalDark', [basin, 1.2, -0.25], [basin, 1.17, -0.04], 0.018, 6);
        mesh.box('megaPanel', [-half, 1.55, -deep], [half, 2.1, 0]);
        mesh.box('lightSeam', [-half + 0.08, 1.53, -0.06], [half - 0.08, 1.55, -0.03]);
        context.withDetail('castCounter', () => {
            const doors = Math.max(2, Math.round(length / 0.6));
            for (let door = 1; door < doors; door++) {
                const x = -half + (length * door) / doors;
                mesh.box('metalDark', [x - 0.006, 0.16, deep], [x + 0.006, 0.84, deep + 0.002]);
                mesh.box('metalDark', [x - 0.006, 1.57, 0], [x + 0.006, 2.08, 0.002]);
            }
            mesh.box('metalDark', [-half, 0.84, deep], [half, 0.85, deep + 0.002]);
        });
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
        context.addSurface({ x0: -half + 0.1, z0: -0.2, x1: basin - 0.35, z1: 0.24 }, 0.9, 'table');
    });

/** A table cast on a plinth with a seam of light at its foot, a steel tray and a cup at each side of it, and a block to sit on before each. */
export const addCastTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('megaPaleConcrete', [-0.3, 0.04, -0.2], [0.3, 0.64, 0.2]);
        mesh.box('lightSeam', [-0.28, 0.01, -0.18], [0.28, 0.04, 0.18]);
        mesh.box('megaPaleConcrete', [-0.62, 0.64, -0.42], [0.62, 0.74, 0.42]);
        for (const side of [-1, 1] as const) {
            mesh.box('metalPaint', [-0.2, 0.74, side * 0.23 - 0.13], [0.2, 0.752, side * 0.23 + 0.13]);
            mesh.cylinder('metalDark', [0.3, side * 0.2], 0.035, [0.74, 0.83], { segments: 10 });
            addPlainChair(context, { position: [0, side * 0.78], turns: side < 0 ? 0 : 2 });
        }
        context.addBoxCollider({ x0: -0.62, z0: -0.42, x1: 0.62, z1: 0.42 });
    });
