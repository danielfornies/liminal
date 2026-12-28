import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** What is found out in open country: a combine, a house, a windpump. */

/** A wheel of radius `radius`, a fat tyre round a yellow hub, standing in the x/y plane at `at`. */
const addWheel = (context: ChunkContext, [x, z]: Vec2, radius: number, width: number): void => {
    const { mesh } = context;
    mesh.tube('darkPaint', [x, radius, z - width / 2], [x, radius, z + width / 2], radius, 14, true);
    mesh.tube(
        'sunYellow',
        [x, radius, z - width / 2 - 0.02],
        [x, radius, z + width / 2 + 0.02],
        radius * 0.45,
        10,
        true,
    );
};

/**
 * A combine harvester stopped mid-row, its reel still across the front of it, its cab lamps on and nobody
 * in the cab. It heads along +x.
 */
export const addCombine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const paint: MaterialKey = 'combineRed';
        mesh.box(paint, [-2.6, 1.0, -1.15], [0.9, 2.45, 1.15]);
        mesh.box(paint, [-2.2, 2.45, -0.95], [-0.3, 2.95, 0.95], ['bottom']);
        mesh.box('darkPaint', [-2.75, 1.25, -0.9], [-2.6, 2.2, 0.9]);
        mesh.box('darkWindow', [0.15, 2.45, -0.75], [1.45, 3.55, 0.75]);
        mesh.box(paint, [0.05, 3.55, -0.85], [1.55, 3.7, 0.85]);
        mesh.tube('metalRust', [-0.6, 2.9, -0.9], [-3.3, 3.55, -1.35], 0.16, 8, true);
        for (const z of [-0.55, 0.55]) mesh.box('litWindow', [1.56, 3.57, z - 0.12], [1.6, 3.68, z + 0.12]);
        // The header: a trough the width of two rows with its reel of slats over it.
        mesh.box(paint, [1.5, 0.25, -2.2], [2.3, 0.6, 2.2]);
        mesh.box('metalPaint', [0.9, 0.7, -0.5], [1.7, 1.2, 0.5]);
        for (let slat = 0; slat < 6; slat++) {
            const angle = (slat / 6) * Math.PI * 2;
            const [x, y] = [2.45 + Math.cos(angle) * 0.55, 1.05 + Math.sin(angle) * 0.55];
            mesh.box('sunYellow', [x - 0.04, y - 0.04, -2.15], [x + 0.04, y + 0.04, 2.15]);
        }
        for (const z of [-2.18, 0, 2.18])
            for (const angle of [0, Math.PI / 2])
                mesh.orientedBox('metalDark', [2.45, 1.05, z], [1.12, 0.05, 0.05], [0, 0, angle]);
        for (const z of [-1.35, 1.35]) addWheel(context, [0.35, z], 0.95, 0.5);
        for (const z of [-1.15, 1.15]) addWheel(context, [-2.0, z], 0.55, 0.35);
        context.addLight([2.1, 3.4, 0], { color: 0xffe2a8, candela: 8, behavior: { kind: 'steady' } });
        context.addBoxCollider({ x0: -2.8, z0: -1.65, x1: 1.5, z1: 1.65 });
        context.addBoxCollider({ x0: 1.5, z0: -2.25, x1: 3.05, z1: 2.25 });
    });

/**
 * A small white farmhouse with its porch: the lamp over the door is on, one window upstairs is lit, a chair
 * rocked back on the boards. Its front faces +z.
 */
export const addFarmHouse = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.box('paintCream', [-2.8, 0, -1.9], [2.8, 3.4, 0.6], ['bottom']);
        for (const side of [-1, 1]) {
            mesh.orientedBox('slate', [0, 4.15, -0.65 + side * 0.78], [6.1, 0.09, 1.9], [side * 0.82, 0, 0]);
            mesh.triangle(
                'paintCream',
                [
                    [-2.8, 3.4, -1.9],
                    [-2.8, 3.4, 0.6],
                    [-2.8, 4.75, -0.65],
                ],
                [-1, 0, 0],
            );
            mesh.triangle(
                'paintCream',
                [
                    [2.8, 3.4, 0.6],
                    [2.8, 3.4, -1.9],
                    [2.8, 4.75, -0.65],
                ],
                [1, 0, 0],
            );
        }
        mesh.box('fieldBrick', [1.5, 4, -1], [2, 5.4, -0.5]);
        // The porch on its posts, a step before it.
        mesh.box('plankOld', [-2.8, 0, 0.6], [2.8, 0.18, 2]);
        mesh.orientedBox('slate', [0, 2.6, 1.35], [6, 0.07, 1.65], [0.2, 0, 0]);
        for (const x of [-2.7, -1, 1, 2.7]) mesh.box('plasticWhite', [x - 0.06, 0.18, 1.85], [x + 0.06, 2.45, 1.97]);
        mesh.box('paintGreen', [-0.5, 0.18, 0.6], [0.5, 2.25, 0.64], ['n']);
        mesh.box('brass', [0.3, 1.15, 0.64], [0.38, 1.23, 0.7]);
        for (const x of [-1.85, 1.85]) {
            mesh.box(x > 0 ? 'litWindow' : 'darkWindow', [x - 0.55, 1, 0.6], [x + 0.55, 2.1, 0.63], ['n']);
            mesh.box('plasticWhite', [x - 0.03, 1, 0.63], [x + 0.03, 2.1, 0.66]);
            mesh.box('plasticWhite', [x - 0.6, 0.92, 0.6], [x + 0.6, 1, 0.72]);
        }
        mesh.box('litWindow', [-0.35, 3.0, 0.6], [0.35, 3.35, 0.63], ['n']);
        mesh.box('litWindow', [-0.12, 2.33, 0.6], [0.12, 2.5, 0.78]);
        context.addLight([0, 2.25, 1.2], { color: 0xffb860, candela: 16, behavior: { kind: 'steady' } });
        context.addBoxCollider({ x0: -2.85, z0: -1.95, x1: 2.85, z1: 0.65 });
        for (const x of [-2.7, -1, 1, 2.7]) context.addCircleCollider([x, 1.91], 0.1);
    });

/** The wheel of a windpump facing +z about `hub`, its steel blades pitched like a fan's, `turn` round from where it began. */
export const drawWindWheel = (
    { mesh }: ChunkContext,
    [x, y, z]: Vec3,
    { radius, blades }: { radius: number; blades: number },
    turn: number,
): void => {
    const [reach, long, wide] = [radius * 0.658, radius * 0.684, radius * 0.147];
    for (let blade = 0; blade < blades; blade++) {
        const angle = turn + (blade / blades) * Math.PI * 2;
        mesh.orientedBox(
            'corrugatedGrey',
            [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, z],
            [long, wide, 0.02],
            [0.3, 0, angle],
        );
    }
};

/** A steel windpump on four splayed legs, its wheel of blades standing still high over the corn. */
export const addWindPump = (context: ChunkContext, placement: PropPlacement, height = 11): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const spread = 1.5;
        const corners: Vec2[] = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ];
        for (const [index, [sx, sz]] of corners.entries()) {
            mesh.tube('metalRust', [sx * spread, -0.2, sz * spread], [sx * 0.25, height, sz * 0.25], 0.06, 5);
            const [nx, nz] = corners[(index + 1) % 4];
            for (let level = 0; level < 4; level++) {
                const [a, b] = [level / 4, (level + 1) / 4];
                const reach = (t: number) => spread - (spread - 0.25) * t;
                mesh.tube(
                    'metalRust',
                    [sx * reach(a), a * height, sz * reach(a)],
                    [nx * reach(b), b * height, nz * reach(b)],
                    0.025,
                    3,
                );
            }
            context.addCircleCollider([sx * spread, sz * spread], 0.15);
        }
        drawWindWheel(context, [0, height + 0.5, 0.55], { radius: 1.9, blades: 18 }, random.range(0, Math.PI));
        mesh.tube('metalDark', [0, height + 0.5, -1.9], [0, height + 0.5, 0.6], 0.07, 6, true);
        mesh.box('corrugatedRust', [-0.03, height + 0.1, -2.8], [0.03, height + 1.1, -1.8]);
        // Its tank, on the ground beside it.
        mesh.ring('corrugatedGrey', [spread + 1.3, 0], 1.1, [0, 1.1], 'outward');
        mesh.disc('bogWater', [spread + 1.3, 0], [0, 1.08], 0.95);
        context.addCircleCollider([spread + 1.3, 0], 1.15);
    });
