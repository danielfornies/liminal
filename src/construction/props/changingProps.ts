import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addFall } from '../elements/fallingWater';
import { drawHungCoat } from './hotelHallProps';

/** What a changing hall and a shower hall are made of: clothes hoisted on chains, the benches under them, a grid of showers. */

/** How far a set of clothes hangs under its hook, down to the soles of the boots. */
export const clothesDrop = 2.05;

/** One man's things on a hook at `height` over `at`: a coat, and his boots tied under it by their laces. */
export const addHoistedClothes = (context: ChunkContext, at: Vec2, height: number, cloth: MaterialKey): void => {
    const { mesh, random } = context;
    mesh.withFrame({ position: at, turns: 0, pose: { yaw: random.range(0, Math.PI) } }, () => {
        // They hang by the hundred under the ceiling, and are seen as a whole.
        mesh.withoutRefinement(() => drawHungCoat(context, 0, height, cloth));
        const sole = height - clothesDrop;
        for (const side of [-0.07, 0.07]) {
            const lean = random.range(-0.03, 0.03);
            mesh.box('rubber', [side - 0.045, sole, -0.1 + lean], [side + 0.045, sole + 0.08, 0.17 + lean]);
            mesh.box(
                'rubber',
                [side - 0.045, sole + 0.08, -0.1 + lean],
                [side + 0.045, sole + 0.27, 0.02 + lean],
                ['bottom'],
            );
            mesh.tube('linen', [side, sole + 0.27, -0.04 + lean], [0, height - 1.3, 0], 0.004, 3);
        }
    });
};

/**
 * A changing bench `length` along x, a seat either side of a steel rail at `rail` high where the chains come down and are locked,
 * each `pitch` from the next. Each chain goes straight up to the ceiling.
 */
export const addChainBench = (
    context: ChunkContext,
    placement: PropPlacement,
    { length, pitch, rail = 1.35 }: { length: number; pitch: number; rail?: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, ceilingHeight } = context;
        const half = length / 2;
        for (const side of [-1, 1])
            mesh.box(
                'teak',
                [-half, 0.4, Math.min(side * 0.08, side * 0.42)],
                [half, 0.45, Math.max(side * 0.08, side * 0.42)],
            );
        const posts = Math.max(2, Math.round(length / 1.8) + 1);
        for (let post = 0; post < posts; post++) {
            const x = -half + 0.1 + (post * (length - 0.2)) / (posts - 1);
            mesh.box('metalDark', [x - 0.025, 0, -0.025], [x + 0.025, rail, 0.025], ['bottom']);
            mesh.box('metalDark', [x - 0.02, 0.34, -0.38], [x + 0.02, 0.4, 0.38]);
            for (const z of [-0.36, 0.36])
                mesh.box('metalDark', [x - 0.02, 0, z - 0.02], [x + 0.02, 0.34, z + 0.02], ['bottom']);
        }
        mesh.box('metalDark', [-half, rail - 0.03, -0.03], [half, rail + 0.03, 0.03]);
        for (let x = -half + pitch / 2; x < half; x += pitch) {
            mesh.box('brass', [x - 0.022, rail - 0.11, 0.03], [x + 0.022, rail - 0.05, 0.05], ['n']);
            mesh.tube('chrome', [x, rail, 0], [x, ceilingHeight, 0], 0.006, 3);
        }
        context.addBoxCollider({ x0: -half, z0: -0.42, x1: half, z1: 0.42 }, { bottom: 0, top: 0.45 });
        context.addBoxCollider({ x0: -half, z0: -0.05, x1: half, z1: 0.05 }, { bottom: 0, top: rail });
        for (const turns of [0, 2] as const)
            context.withFrame({ position: [0, 0], turns }, () =>
                context.addSeat([0, 0.45, 0.25], { span: length - 0.6, backless: true }),
            );
    });

/** The height of a shower's rose in a shower hall, and of the pipes it drops from. */
const rose = { height: 2.3, pipe: 2.95 } as const;

/** One shower of a hall of them, on the pipe over `at`: its drop, its rose, its pull chain and the drain under it. Water falls from one that `runs`. */
export const addCeilingShower = (context: ChunkContext, at: Vec2, runs: boolean): void => {
    const { mesh } = context;
    const [x, z] = at;
    mesh.tube('chrome', [x, rose.height + 0.05, z], [x, rose.pipe, z], 0.016, 6);
    mesh.cylinder('chrome', at, 0.11, [rose.height, rose.height + 0.05], { segments: 14, topRadius: 0.03 });
    mesh.tube('chrome', [x + 0.16, rose.height - 0.55, z], [x + 0.16, rose.pipe, z], 0.004, 3);
    mesh.torus('chrome', [x + 0.16, rose.height - 0.6, z], 0.045, 0.007, { axis: 'z' });
    mesh.disc('chrome', at, [0.1, 0.13], 0.005);
    mesh.disc('inkBlack', at, [0, 0.1], 0.004);
    if (!runs) return;

    addFall(context, [x, rose.height, z], 0.12, 0, 'tapFall');
    context.addEmitter('spout', [x, 0.4, z]);
};

/** The pipe a row of showers hangs from, wall to wall. */
export const addShowerMain = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    context.mesh.tube('chrome', [from[0], rose.pipe, from[1]], [to[0], rose.pipe, to[1]], 0.03, 8);
};
