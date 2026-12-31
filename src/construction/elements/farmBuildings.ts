import { lerp } from '../../shared/math';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addHayBales, addHaystack } from '../props/farmProps';
import { addHangingLantern } from '../props/forestProps';

/**
 * Timber buildings of open country, framed as carpenters frame them: posts on stone pads, tie beams from
 * post to post, braces in the corners and rafters over it all.
 */

/** How a gabled roof sits: half the length and depth it covers, its eaves' and its ridge's height. */
type Gable = { half: number; deep: number; eaves: number; ridge: number };

/** The rafters of a gabled roof along x and its covering in strips, a strip gone here and there where `holes` lets it. */
export const addGabledRoof = (
    context: ChunkContext,
    { half, deep, eaves, ridge }: Gable,
    covering: 'corrugatedRust' | 'slate' | 'plankOld',
    holes: number,
): void => {
    const { mesh, random } = context;
    const over = 0.45;
    const pitch = Math.atan2(ridge - eaves, deep);
    const slope = (deep + over) / Math.cos(pitch);
    // The middle of a slope, `lift` metres out of its plane.
    const middle = (side: number, lift: number): Vec2 => {
        const across = (deep + over) / 2;
        return [ridge - Math.tan(pitch) * across + lift * Math.cos(pitch), side * (across + lift * Math.sin(pitch))];
    };
    const rafters = Math.max(3, Math.round(half * 1.6));
    const strips = Math.max(2, Math.round(half * 0.9));
    for (const side of [-1, 1]) {
        const [rafterY, rafterZ] = middle(side, -0.06);
        for (let rafter = 0; rafter <= rafters; rafter++) {
            const x = -half + 0.06 + ((half * 2 - 0.12) * rafter) / rafters;
            mesh.orientedBox('deadwood', [x, rafterY, rafterZ], [0.09, 0.12, slope], [side * pitch, 0, 0]);
        }
        const [y, z] = middle(side, 0.03);
        const width = (half * 2 + 0.6) / strips;
        for (let strip = 0; strip < strips; strip++) {
            if (random.chance(holes)) continue;

            const x = -half - 0.3 + (strip + 0.5) * width;
            mesh.orientedBox(
                covering,
                [x, y + (strip % 2) * 0.012, z],
                [width + 0.03, 0.04, slope],
                [side * pitch, 0, 0],
            );
        }
    }
    mesh.box('deadwood', [-half - 0.2, ridge - 0.2, -0.05], [half + 0.2, ridge - 0.02, 0.05]);
    mesh.tube('metalRust', [-half - 0.32, ridge + 0.05, 0], [half + 0.32, ridge + 0.05, 0], 0.07, 6);
};

/** A post from its pad up to `top`, solid to whoever walks into it. */
const addPost = (context: ChunkContext, [x, z]: Vec2, top: number, half = 0.11): void => {
    context.mesh.box('mossStone', [x - half - 0.08, -0.3, z - half - 0.08], [x + half + 0.08, 0.14, z + half + 0.08]);
    context.mesh.box('deadwood', [x - half, 0.14, z - half], [x + half, top, z + half], ['bottom']);
    context.addBoxCollider({ x0: x - half, z0: z - half, x1: x + half, z1: z + half });
};

/** The size of a tithe barn on the ground, along its ridge and across. */
export const barnSize: Vec2 = [9.6, 6.6];

/** Half the width of a barn's doorways. */
const barnDoor = 1.45;

/** A barn's boarded walls on their stone footing, its doorways with what leaves they have left, and its gables. */
const addBarnWalls = (
    context: ChunkContext,
    { half, deep, eaves, ridge }: Gable,
    boards: 'weatherboard' | 'plankOld',
): void => {
    const { mesh, random } = context;
    const door = barnDoor;
    const thickness = 0.1;
    for (const side of [-1, 1]) {
        const [near, far] = [side * (deep - thickness), side * deep];
        for (const [a, b] of [
            [-half, -door],
            [door, half],
        ]) {
            mesh.box('mossStone', [a, -0.5, near - side * 0.05], [b, 0.4, far + side * 0.05]);
            mesh.box(boards, [a, 0.4, near], [b, eaves, far], ['bottom']);
            const [z0, z1] = [Math.min(near, far), Math.max(near, far)];
            context.addBoxCollider({ x0: a, z0, x1: b, z1 });
        }
        for (const x of [-door - 0.1, door])
            mesh.box('deadwood', [x, 0, near - side * 0.04], [x + 0.1, eaves, far + side * 0.04]);
        // One leaf folded back against the boards outside, the other often gone.
        for (const leaf of [-1, 1]) {
            if (random.chance(0.35)) continue;

            const [a, b] = [leaf * (door + 0.12), leaf * (door * 2 + 0.05)];
            mesh.box(boards, [a, 0.12, far + side * 0.05], [b, eaves - 0.15, far + side * 0.1]);
            for (const y of [0.5, eaves - 0.6])
                mesh.box('deadwood', [a, y, far + side * 0.1], [b, y + 0.14, far + side * 0.13]);
        }
        const x = side * half;
        const outline: Vec2[] = [
            [-deep, 0.4],
            [deep, 0.4],
            [deep, eaves],
            [0, ridge],
            [-deep, eaves],
        ];
        mesh.extrudeSide(boards, outline, side < 0 ? [x, x + thickness] : [x - thickness, x]);
        mesh.box('mossStone', [x - 0.12, -0.5, -deep], [x + 0.12, 0.4, deep]);
        context.addBoxCollider({ x0: x - 0.1, z0: -deep, x1: x + 0.1, z1: deep });
        // The owl hole high in the gable.
        mesh.box('darkWindow', [x - 0.11, ridge - 1.3, -0.18], [x + 0.11, ridge - 0.9, 0.18]);
    }
};

/** The posts, ties and plates that carry a barn's roof; returns how high the plates lie. */
const addBarnFrame = (context: ChunkContext, { half, deep, eaves, ridge }: Gable): number => {
    const { mesh } = context;
    const door = barnDoor;
    const aisle = deep - 1.15;
    const plate = lerp(eaves, ridge, 1.15 / deep) - 0.16;
    for (const x of [-door - 0.25, door + 0.25]) {
        for (const side of [-1, 1]) {
            addPost(context, [x, side * aisle], plate);
            mesh.tube('deadwood', [x, plate - 1, side * aisle], [x, plate + 0.05, side * (aisle - 1)], 0.06, 4);
            mesh.box('deadwood', [x - 0.07, eaves - 0.3, side * aisle], [x + 0.07, eaves - 0.14, side * deep]);
        }
        mesh.box('deadwood', [x - 0.1, plate, -aisle - 0.2], [x + 0.1, plate + 0.22, aisle + 0.2]);
        mesh.box('deadwood', [x - 0.08, plate + 0.22, -0.08], [x + 0.08, ridge - 0.2, 0.08]);
    }
    for (const side of [-1, 1])
        mesh.box('deadwood', [-half, plate - 0.04, side * aisle - 0.08], [half, plate + 0.12, side * aisle + 0.08]);
    return plate;
};

/**
 * A tithe barn, its ridge along x: weatherboarded round an aisled frame of oak, tall doorways facing each
 * other across the threshing floor in the middle, hay in the bays at either end and a lantern on the beam.
 */
export const addTitheBarn = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const gable: Gable = { half: barnSize[0] / 2, deep: barnSize[1] / 2, eaves: 2.9, ridge: 5.7 };
        const { half, deep } = gable;
        const boards = random.pick(['weatherboard', 'plankOld', 'plankOld'] as const);
        mesh.level('plankOld', { x0: -half, z0: -deep, x1: half, z1: deep }, 0.03);
        addBarnWalls(context, gable, boards);
        const plate = addBarnFrame(context, gable);
        addGabledRoof(context, gable, random.pick(['slate', 'corrugatedRust', 'plankOld'] as const), 0.12);

        const bay = half - 1.45;
        addHaystack(context, { position: [-bay, random.range(-0.8, 0.8)], turns: 0 }, 1.15);
        addHayBales(context, { position: [bay, random.range(-0.8, 0.8)], turns: 1 });
        context.addSight([0, 0], 3);
        mesh.box('deadwood', [-barnDoor - 0.25, plate + 0.04, -0.06], [barnDoor + 0.25, plate + 0.18, 0.06]);
        addHangingLantern(context, [0, plate + 0.04, 0], lit);
    });

/** A shelter over a picnic place, open on every side: four posts, braces, and a shingled roof with its gable along x. */
export const addPicnicShelter = (context: ChunkContext, placement: PropPlacement, [length, width]: Vec2): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, deep] = [length / 2, width / 2];
        const eaves = 2.35;
        mesh.level('gravel', { x0: -half, z0: -deep, x1: half, z1: deep }, 0.015);
        for (const x of [-half + 0.2, half - 0.2]) {
            for (const side of [-1, 1]) {
                const z = side * (deep - 0.2);
                addPost(context, [x, z], eaves, 0.08);
                const toward = x < 0 ? 1 : -1;
                mesh.tube('deadwood', [x, eaves - 0.65, z], [x + toward * 0.65, eaves, z], 0.04, 4);
                mesh.tube('deadwood', [x, eaves - 0.65, z], [x, eaves, z - side * 0.65], 0.04, 4);
            }
            mesh.box('deadwood', [x - 0.06, eaves, -deep], [x + 0.06, eaves + 0.16, deep]);
            mesh.box('deadwood', [x - 0.05, eaves + 0.16, -0.05], [x + 0.05, eaves + 1.2, 0.05]);
        }
        for (const side of [-1, 1])
            mesh.box(
                'deadwood',
                [-half, eaves, side * (deep - 0.2) - 0.06],
                [half, eaves + 0.14, side * (deep - 0.2) + 0.06],
            );
        addGabledRoof(context, { half, deep, eaves: eaves + 0.12, ridge: eaves + 1.5 }, 'slate', 0.05);
    });
