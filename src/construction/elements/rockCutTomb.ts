import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { extrudeOutline } from './facadeSite';

/** The size of the block a tomb is cut from: across its front, back into the cliff and up. */
export const tombSize = { width: 6.6, depth: 3.4, height: 9 } as const;

/** The chamber behind the door. */
const chamber = { half: 1.5, back: -2.9, front: -0.75, height: 2.9 } as const;
const door = { half: 0.62, height: 2.5 } as const;

/** A half-sunk column with a horned capital, from `foot` to `top`. */
const addTombColumn = (
    context: ChunkContext,
    stone: MaterialKey,
    x: number,
    [foot, top]: Vec2,
    radius: number,
    worn: boolean,
): void => {
    const { mesh } = context;
    mesh.box(stone, [x - radius * 1.35, foot, 0], [x + radius * 1.35, foot + 0.2, radius * 1.7]);
    mesh.box(stone, [x - radius * 1.5, top - 0.12, 0], [x + radius * 1.5, top, radius * 1.85]);
    const shaftTop = worn ? lerp(foot, top, context.random.range(0.35, 0.7)) : top - 0.12;
    mesh.lathe(
        stone,
        [x, foot + 0.2, radius * 0.35],
        worn
            ? [
                  [radius, 0],
                  [radius * 0.95, shaftTop - foot - 0.5],
                  [radius * 0.5, shaftTop - foot - 0.2],
                  [0, shaftTop - foot - 0.2],
              ]
            : [
                  [radius * 1.2, 0],
                  [radius, 0.12],
                  [radius * 0.86, shaftTop - foot - 0.65],
                  [radius * 1.02, shaftTop - foot - 0.6],
                  [radius * 0.9, shaftTop - foot - 0.5],
                  [radius * 1.45, shaftTop - foot - 0.2],
              ],
        14,
    );
};

/** A moulded band across the front, its courses stepping out one over the other. */
const addEntablature = (context: ChunkContext, stone: MaterialKey, half: number, foot: number, reach: number): void => {
    const { mesh } = context;
    for (const [low, high, out] of [
        [0, 0.26, 0],
        [0.26, 0.52, -0.06],
        [0.52, 0.62, 0.08],
        [0.62, 0.74, 0.2],
    ])
        mesh.box(stone, [-half - out, foot + low, 0], [half + out, foot + high, reach + out], ['n']);
    for (let x = -half + 0.12; x < half - 0.1; x += 0.3)
        mesh.box(stone, [x, foot + 0.42, reach - 0.06], [x + 0.14, foot + 0.52, reach + 0.05], ['n']);
};

/**
 * A tomb cut into a cliff as the Nabataeans cut theirs at Petra: columns and an entablature over a dark door,
 * and above them a pediment broken apart round a little round temple with an urn on its roof. The front
 * faces +z from z 0, and through the door lies a bare square chamber with a bench of rock and a niche.
 */
export const addRockCutTomb = (
    context: ChunkContext,
    placement: PropPlacement,
    { stone, floor }: { stone: MaterialKey; floor: MaterialKey },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = tombSize.width / 2;
        const { depth, height } = tombSize;

        for (const side of [-1, 1]) {
            const [a, b] = side < 0 ? [-half, -chamber.half] : [chamber.half, half];
            mesh.box(stone, [a, -0.6, -depth], [b, height, 0], ['bottom']);
            context.addBoxCollider({ x0: a, z0: -depth, x1: b, z1: 0 });
            const [c, d] = side < 0 ? [-chamber.half, -door.half] : [door.half, chamber.half];
            mesh.box(stone, [c, -0.6, chamber.front], [d, chamber.height, 0], ['bottom']);
            context.addBoxCollider({ x0: c, z0: chamber.front, x1: d, z1: 0 });
        }
        mesh.box(stone, [-chamber.half, -0.6, -depth], [chamber.half, chamber.height, chamber.back], ['bottom']);
        context.addBoxCollider({ x0: -chamber.half, z0: -depth, x1: chamber.half, z1: chamber.back });
        mesh.box(stone, [-chamber.half, chamber.height, -depth], [chamber.half, height, 0]);
        mesh.box(stone, [-door.half, door.height, chamber.front], [door.half, chamber.height, 0]);
        mesh.level(floor, { x0: -chamber.half, z0: chamber.back, x1: chamber.half, z1: 0.6 }, 0.02);
        // The bench where the dead lay, and the niche for a lamp over it.
        mesh.box(stone, [-chamber.half, 0, chamber.back], [chamber.half, 0.5, chamber.back + 0.7]);
        context.addBoxCollider({ x0: -chamber.half, z0: chamber.back, x1: chamber.half, z1: chamber.back + 0.7 });
        mesh.box('darkPaint', [-0.28, 1.25, chamber.back], [0.28, 1.95, chamber.back + 0.01], ['n']);

        const lower = 4.3;
        // Around the door: a frame in two steps under a small pediment.
        for (const side of [-1, 1])
            mesh.box(stone, [side * door.half, 0, 0], [side * (door.half + 0.24), door.height + 0.22, 0.14], ['n']);
        mesh.box(stone, [-door.half - 0.24, door.height, 0], [door.half + 0.24, door.height + 0.22, 0.14], ['n']);
        extrudeOutline(
            mesh,
            stone,
            [
                [-door.half - 0.4, door.height + 0.3],
                [door.half + 0.4, door.height + 0.3],
                [0, door.height + 0.85],
            ],
            [0, 0.2],
        );
        const columns = [-half + 0.45, -1.5, 1.5, half - 0.45];
        const worn = random.chance(0.4) ? random.integer(0, 3) : -1;
        columns.forEach((x, index) => addTombColumn(context, stone, x, [0, lower], 0.3, index === worn));
        addEntablature(context, stone, half, lower, 0.55);

        const upper = lower + 0.74;
        const crown = 7.4;
        for (const x of [columns[0], columns[3], -1.75, 1.75])
            addTombColumn(context, stone, x, [upper, crown], 0.2, false);
        for (const side of [-1, 1]) {
            const [a, b] = side < 0 ? [-half, -1.45] : [1.45, half];
            mesh.box(stone, [a, crown, 0], [b, crown + 0.3, 0.45], ['n']);
            extrudeOutline(
                mesh,
                stone,
                [
                    [side * half, crown + 0.3],
                    [side * 1.45, crown + 0.3],
                    [side * 1.45, crown + 1.15],
                ],
                [0, 0.42],
            );
            mesh.box('streakedDark', [side * 2.1, upper + 0.5, 0], [side * 2.65, crown - 0.6, 0.012], ['n']);
        }
        // The round temple in the middle, standing free of the cliff behind it.
        mesh.cylinder(stone, [0, 0.1], 0.72, [upper, crown], { segments: 18 });
        for (let column = 0; column < 5; column++) {
            const angle = (column / 4) * Math.PI;
            mesh.cylinder(stone, [Math.cos(angle) * 0.86, 0.1 + Math.sin(angle) * 0.86], 0.1, [upper, crown], {
                segments: 8,
            });
        }
        mesh.lathe(
            stone,
            [0, crown, 0.1],
            [
                [1.05, 0],
                [1.1, 0.3],
                [0.95, 0.36],
                [0.2, 1.15],
                [0.14, 1.25],
                [0.32, 1.5],
                [0.36, 1.72],
                [0.16, 1.95],
                [0.2, 2.05],
                [0, 2.15],
            ],
            18,
        );
        context.addSight([0, 0.4], 3.2);
    });
