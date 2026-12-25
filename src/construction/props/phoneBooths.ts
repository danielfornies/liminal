import type { PropPlacement } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';

/** The wooden telephone booths of a grand hotel, side by side as they stand in its telephone room. */

/** How wide one booth is, how deep and how tall. */
export const boothSize = { wide: 0.95, deep: 0.95, tall: 2.35 };

/** The telephone on the back wall of a booth: a black box with a dial, its receiver on the hook, or `off` it and hanging. */
const drawBoothTelephone = (context: ChunkContext, x: number, back: number, off: boolean): void => {
    const { mesh } = context;
    mesh.box('rubber', [x - 0.12, 1.2, back], [x + 0.12, 1.55, back + 0.1], ['n']);
    mesh.torus('chrome', [x, 1.36, back + 0.1], 0.06, 0.012, { axis: 'z' });
    if (off) {
        mesh.tube('rubber', [x - 0.12, 1.25, back + 0.05], [x - 0.2, 0.72, back + 0.2], 0.007, 5);
        mesh.tube('rubber', [x - 0.2, 0.74, back + 0.2], [x - 0.2, 0.52, back + 0.2], 0.018, 6);
        for (const y of [0.52, 0.74]) mesh.sphere('rubber', [x - 0.2, y, back + 0.215], 0.034, 6);
        return;
    }
    mesh.tube('rubber', [x - 0.1, 1.6, back + 0.08], [x + 0.1, 1.6, back + 0.08], 0.018, 6);
    for (const side of [-0.1, 0.1]) mesh.sphere('rubber', [x + side, 1.59, back + 0.095], 0.034, 6);
};

/**
 * A row of `count` booths along x, their open fronts at +z: panelled sides, a seat that folds out of the wall, a shelf and
 * a telephone in each. In the one at `calling` the light is on, and its receiver has been left hanging.
 */
export const addPhoneBooths = (
    context: ChunkContext,
    placement: PropPlacement,
    { count, calling }: { count: number; calling?: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { wide, deep, tall } = boothSize;
        const half = (count * wide) / 2;
        const [back, front] = [-deep / 2, deep / 2];
        mesh.box('woodPanel', [-half, 0, back], [half, tall, back + 0.04]);
        mesh.box('woodPanel', [-half - 0.05, tall, back], [half + 0.05, tall + 0.32, front + 0.06]);
        mesh.box('brass', [-half - 0.06, tall + 0.32, back], [half + 0.06, tall + 0.35, front + 0.08]);
        for (let wall = 0; wall <= count; wall++) {
            const x = -half + wall * wide;
            mesh.box('woodPanel', [x - 0.03, 0, back + 0.04], [x + 0.03, tall, front]);
            mesh.box('brass', [x - 0.035, 0, front], [x + 0.035, tall, front + 0.012], ['n']);
        }
        for (let booth = 0; booth < count; booth++) {
            const x = -half + (booth + 0.5) * wide;
            const isCalling = booth === calling;
            drawBoothTelephone(context, x, back + 0.04, isCalling);
            mesh.box('woodPanel', [x - 0.42, 0.98, back + 0.04], [x + 0.42, 1.01, back + 0.26]);
            mesh.cylinder('brass', [x + 0.2, back + 0.5], 0.02, [0, 0.46], { segments: 6 });
            mesh.cylinder('velvet', [x + 0.2, back + 0.5], 0.16, [0.46, 0.51], { segments: 12 });
            const pane = { x0: x - 0.22, x1: x + 0.22, z0: back + 0.2, z1: front - 0.15 };
            // Its sign over the front: milk glass, and lit where somebody is still on the line.
            const sign = (slot: Parameters<typeof mesh.box>[0]) =>
                mesh.box(slot, [x - 0.3, tall + 0.07, front + 0.06], [x + 0.3, tall + 0.25, front + 0.072], ['n']);
            if (isCalling)
                addGlow(
                    context,
                    'backlitPanesWarm',
                    { behavior: steadyLight, lightPosition: [x, tall - 0.3, front - 0.3], candela: 13 },
                    (slot) => {
                        mesh.level(slot, pane, tall - 0.012, 'down');
                        sign(slot);
                    },
                );
            else sign('porcelain');
        }
        if (calling !== undefined) context.addEmitter('telephone', [-half + (calling + 0.5) * wide, 1.3, 0]);
        context.addBoxCollider({ x0: -half - 0.04, z0: back, x1: half + 0.04, z1: front + 0.02 });
    });
