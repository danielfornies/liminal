import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * What the megastructure stands on and is worked by, at the height of whoever walks through it: raking piers,
 * anchor blocks for its cables, portal gantries over its belts and manifolds on its pipes.
 */

/** The ground a raking pier takes: its width across, and its depth along the way it leans. */
export const pierSize: Vec2 = [1.1, 3];

/**
 * A raking pier of board-marked concrete, thick at the foot and drawn in as it climbs to `top` on a
 * plinth. It leans back along -z. All of it is one material, so a rank of them adds a single draw.
 */
export const addRakingPier = (
    context: ChunkContext,
    placement: PropPlacement,
    top: number,
    stone: MaterialKey = 'megaConcrete',
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, deep] = [pierSize[0] / 2, pierSize[1] / 2];
        const outline: Vec2[] = [
            [-deep, 0],
            [deep, 0],
            [deep - 0.25, 1.1],
            [-deep + 1.3, Math.min(top, 7)],
            [-deep + 1.1, top],
            [-deep, top],
        ];
        mesh.extrudeSide(stone, outline, [-half, half]);
        mesh.box(stone, [-half - 0.12, 0, -deep - 0.02], [half + 0.12, 0.45, deep + 0.12]);
        context.addBoxCollider({ x0: -half - 0.12, z0: -deep, x1: half + 0.12, z1: deep + 0.1 });
    });

/** A block of concrete in the floor that a sheaf of cables runs down to from `top`, each through its own socket. */
export const addCableAnchor = (context: ChunkContext, placement: PropPlacement, top: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const outline: Vec2[] = [
            [-1, 0],
            [1, 0],
            [1, 0.55],
            [-0.2, 1.35],
            [-1, 1.35],
        ];
        mesh.extrudeSide('megaConcrete', outline, [-0.9, 0.9]);
        mesh.box('megaRivetedPlate', [-0.72, 1.35, -0.92], [0.72, 1.42, -0.28]);
        for (let cable = 0; cable < 5; cable++) {
            const x = -0.54 + cable * 0.27;
            const lean = random.range(-0.5, 0.5);
            mesh.cylinder('metalDark', [x, -0.6], 0.09, [1.42, 1.72], { segments: 8 });
            mesh.tube('cable', [x, 1.7, -0.6], [x + lean, top, -0.6 - random.range(0, 1.2)], 0.045, 5);
        }
        context.addBoxCollider({ x0: -0.9, z0: -1, x1: 0.9, z1: 1 });
        context.addSurface({ x0: -0.8, z0: 0.5, x1: 0.8, z1: 0.95 }, 0.6, 'shelf');
    });

/** A steel portal over a belt, `span` between its legs along x: laced legs on bolted feet and a hoist on its beam. */
export const addPortalGantry = (context: ChunkContext, placement: PropPlacement, span: number, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = span / 2;
        for (const x of [-half, half]) {
            mesh.box('metalRust', [x - 0.3, 0, -0.3], [x + 0.3, 0.25, 0.3]);
            for (const z of [-0.17, 0.17])
                mesh.box('metalRust', [x - 0.09, 0.25, z - 0.04], [x + 0.09, height, z + 0.04]);
            for (let y = 0.4; y + 0.55 < height; y += 0.55)
                mesh.tube('metalRust', [x, y, -0.15], [x, y + 0.55, 0.15], 0.02, 4);
            mesh.box('megaHazard', [x - 0.1, 0.9, -0.22], [x + 0.1, 1.5, 0.22]);
            context.addBoxCollider({ x0: x - 0.3, z0: -0.3, x1: x + 0.3, z1: 0.3 });
        }
        for (const y of [height - 0.55, height])
            mesh.box('metalRust', [-half - 0.4, y, -0.14], [half + 0.4, y + 0.1, 0.14]);
        const panels = Math.max(2, Math.round(span / 0.7));
        for (let panel = 0; panel < panels; panel++) {
            const [a, b] = [-half + (panel * span) / panels, -half + ((panel + 1) * span) / panels];
            const [low, high] = [height - 0.45, height];
            mesh.tube('metalRust', [a, panel % 2 ? low : high, 0], [b, panel % 2 ? high : low, 0], 0.025, 4);
        }
        const hoist = random.range(-half * 0.4, half * 0.4);
        mesh.box('metalRust', [hoist - 0.22, height - 0.95, -0.2], [hoist + 0.22, height - 0.55, 0.2]);
        mesh.tube('metalDark', [hoist, height - 0.95, 0], [hoist, 2.75, 0], 0.012, 4);
        mesh.torus('metalDark', [hoist, 2.62, 0], 0.1, 0.022, { axis: 'z', arc: Math.PI * 1.5 });
    });

/** The ground a manifold takes along the wall behind it, and out from it. */
export const manifoldSize: Vec2 = [3, 1.1];

/** A manifold: a fat header on saddles with risers climbing off it to `top`, each with its wheel, its gauge and its flange. */
export const addManifold = (context: ChunkContext, placement: PropPlacement, top: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = manifoldSize[0] / 2;
        for (const x of [-half + 0.4, half - 0.4])
            mesh.box('megaConcrete', [x - 0.15, 0, -0.4], [x + 0.15, 0.42, 0.4], ['bottom']);
        mesh.tube('metalRust', [-half, 0.7, 0], [half, 0.7, 0], 0.3, 14, true);
        for (const x of [-half, half]) mesh.tube('metalDark', [x - 0.05, 0.7, 0], [x + 0.05, 0.7, 0], 0.4, 14, true);
        for (const x of [-1, -0.33, 0.33, 1]) {
            const wheel = random.range(1.35, 1.6);
            mesh.tube(x % 1 ? 'metalPaint' : 'metalRust', [x, 0.9, 0], [x, top, -0.1], 0.11, 9);
            for (const y of [1.1, wheel + 0.3])
                mesh.cylinder('metalDark', [x, 0], 0.18, [y, y + 0.06], { segments: 10 });
            mesh.tube('metalDark', [x, wheel, 0.08], [x, wheel, 0.34], 0.022, 5);
            mesh.torus(random.pick(['plasticRed', 'metalRust'] as const), [x, wheel, 0.34], 0.17, 0.018, { axis: 'z' });
            mesh.box('metalDark', [x - 0.16, wheel - 0.012, 0.33], [x + 0.16, wheel + 0.012, 0.35]);
        }
        mesh.tube('plasticWhite', [0, 1.85, 0.05], [0, 1.85, 0.12], 0.1, 12, true);
        context.addBoxCollider({ x0: -half, z0: -0.5, x1: half, z1: 0.45 });
    });
