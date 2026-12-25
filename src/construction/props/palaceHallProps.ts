import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** What the halls of the palace are each made of: books, copper, portraits, one thing to a hall. */

/** How deep a stack of books is, from the spines on one side to the spines on the other. */
export const bookStackDepth = 0.9;

/**
 * A stack of shelves along x, books on both its faces from the floor up to `height`: a plinth under it, a cornice over
 * it, a post at every bay. The books are painted, as drawn ones by the thousand would cost the frame.
 */
export const addBookStack = (context: ChunkContext, placement: PropPlacement, [length, height]: Vec2): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, deep] = [length / 2, bookStackDepth / 2];
        mesh.box('woodPanel', [-half - 0.04, 0, -deep - 0.04], [half + 0.04, 0.16, deep + 0.04], ['bottom']);
        mesh.box('bookWall', [-half, 0.16, -deep + 0.05], [half, height, deep - 0.05], ['top', 'bottom', 'e', 'w']);
        for (const side of [-1, 1]) {
            const [x0, x1] = side < 0 ? [-half, -half + 0.05] : [half - 0.05, half];
            mesh.box('woodPanel', [x0, 0.16, -deep], [x1, height, deep], ['top', 'bottom']);
        }
        const bays = Math.max(1, Math.round(length / 1.9));
        for (let bay = 1; bay < bays; bay++) {
            const x = -half + (bay / bays) * length;
            for (const face of [-1, 1])
                mesh.box(
                    'woodPanel',
                    [x - 0.03, 0.16, face < 0 ? -deep : deep - 0.06],
                    [x + 0.03, height, face < 0 ? -deep + 0.06 : deep],
                    ['top', 'bottom'],
                );
        }
        mesh.box('woodPanel', [-half - 0.07, height, -deep - 0.07], [half + 0.07, height + 0.18, deep + 0.07]);
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
    });

/** A scrubbed table `length` long along x on heavy square legs, a rail between them a hand above the floor. */
export const addLongKitchenTable = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, deep] = [length / 2, 0.55];
        mesh.roundedBox('grandOak', [-half, 0.8, -deep], [half, 0.9, deep], 0.02, 1);
        mesh.box('grandOak', [-half + 0.12, 0.64, -deep + 0.08], [half - 0.12, 0.8, deep - 0.08], ['top']);
        mesh.box('grandOak', [-half + 0.2, 0.16, -0.05], [half - 0.2, 0.24, 0.05]);
        const pairs = Math.round(length / 2.4);
        for (let pair = 0; pair <= pairs; pair++) {
            const x = -half + 0.2 + (pair / pairs) * (length - 0.4);
            for (const z of [-deep + 0.14, deep - 0.14])
                mesh.box('grandOak', [x - 0.06, 0, z - 0.06], [x + 0.06, 0.8, z + 0.06], ['top', 'bottom']);
        }
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep }, { top: 0.9 });
        context.addSurface({ x0: -half, z0: -deep, x1: half, z1: deep }, 0.9, 'counter');
    });

/** One copper pan hung by its handle from `y`, `radius` across half its mouth, its shining bottom towards +z. */
const drawPan = ({ mesh }: ChunkContext, x: number, y: number, radius: number): void => {
    const handle = 0.16 + radius * 0.9;
    mesh.box('metalDark', [x - 0.012, y - handle, -0.012], [x + 0.012, y, 0.012]);
    mesh.withFrame(
        { position: [x, 0], turns: 0, pose: { pitch: Math.PI / 2 } },
        () => {
            const deep = 0.05 + radius * 0.5;
            mesh.cylinder('grandCopper', [0, 0], radius * 0.93, [-deep / 2, deep / 2], {
                topRadius: radius * 0.86,
                segments: 22,
            });
            mesh.torus('grandCopper', [0, -deep / 2, 0], radius * 0.94, 0.01, { axis: 'y' });
        },
        y - handle - radius,
    );
};

/**
 * Copper pans in a line along x, hung from an iron rail at `rail`: at one end one you could sit in, at the other one that
 * would boil an egg, and every size between.
 */
export const addPanRail = (context: ChunkContext, placement: PropPlacement, length: number, rail: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, ceilingHeight } = context;
        const half = length / 2;
        mesh.box('metalDark', [-half, rail, -0.02], [half, rail + 0.05, 0.02]);
        for (const x of [-half + 0.2, 0, half - 0.2])
            mesh.tube('metalDark', [x, rail, 0], [x, ceilingHeight, 0], 0.012, 5);
        let x = -half + 0.05;
        for (let radius = 0.52; x + radius * 2 < half; radius = Math.max(0.05, radius * 0.915)) {
            drawPan(context, x + radius, rail, radius);
            x += radius * 2 + 0.07;
        }
    });

/** The gilt casing of a doorway through a wall `thick` across x, `wide` along z about the frame's middle, `high`. */
export const addGiltCasing = (
    context: ChunkContext,
    placement: PropPlacement,
    [wide, high, thick]: Vec3,
    face: MaterialKey = 'gold',
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, deep, band] = [wide / 2, thick / 2 + 0.03, 0.05 + wide * 0.035];
        for (const side of [-1, 1]) {
            const [z0, z1] = side < 0 ? [-half - band, -half + 0.02] : [half - 0.02, half + band];
            mesh.box(face, [-deep, 0, z0], [deep, high, z1], ['top', 'bottom']);
        }
        mesh.box(face, [-deep, high - 0.02, -half - band], [deep, high + band, half + band]);
    });
