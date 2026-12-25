import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addPathGuard } from '../../construction/elements/organic';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';

/** The hanging block's measures: how far its well is from the walls, half its width, how high it stands over the rim, and what it leaves to walk under. */
const block = { inset: 3, half: 2.35, over: 2.6, clearance: 2.45, light: 1.7 } as const;

/** The one light in the well, let into the underside of the block, and what of it gets up past its sides. */
const lightUnder = (context: ChunkContext, center: Vec2, underside: number): void => {
    const [x, z] = center;
    context.mesh.level('backlitMilk', rectAround(center, block.light), underside - 0.01, 'down');
    context.addLight([x, underside - 0.7, z], { color: 0xffe2bd, candela: 34, behavior: steadyLight });
    const beside = block.half + 0.6;
    for (let y = underside + 3; y < 1; y += 4.5)
        for (const side of [-1, 1])
            context.addLight([x + side * beside, y, z + side * beside], {
                color: 0xffe2bd,
                candela: 7,
                behavior: steadyLight,
                fill: true,
            });
};

/** Four thousand tonnes of board-marked concrete, let down into the well on a cable at each corner. */
const hangBlock = (context: ChunkContext, center: Vec2, underside: number): void => {
    const { mesh, ceilingHeight } = context;
    const rect = rectAround(center, block.half);
    mesh.box('boardConcrete', [rect.x0, underside, rect.z0], [rect.x1, block.over, rect.z1]);
    context.addBoxCollider(rect, { bottom: underside, top: block.over });
    for (const dx of [-1, 1])
        for (const dz of [-1, 1]) {
            const [x, z] = [center[0] + dx * (block.half - 0.4), center[1] + dz * (block.half - 0.4)];
            mesh.cylinder('metalDark', [x, z], 0.17, [block.over, block.over + 0.12], { segments: 10 });
            mesh.tube('metalDark', [x, block.over, z], [x, ceilingHeight, z], 0.035, 6);
        }
    lightUnder(context, center, underside);
};

/**
 * A well in the concrete with a block of it as big as a house hung down the middle on four thin cables, not quite to the
 * floor. A stair winds down round it, close enough to touch. The only light is let into its underside, and to go on you
 * have to walk beneath it.
 */
export const abyss: Archetype = {
    zone: 'brutalist',
    label: 'Abyss',
    takesStairs: false,
    weight: 0,
    descender: { weight: 1.5, drops: [9, 18] },
    build: (context) => {
        const { size, random } = context;
        context.standAlone();
        context.raiseCeiling(random.pick([12, 15]));
        const { inset } = block;
        const pit = rectOf(inset, inset, size - inset, size - inset);
        const guard = { style: 'parapet', material: 'boardConcrete', height: 0.9 } as const;
        const stair = { width: 1.5, ...stairOf(stairLookFor(context)), guard } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([11.5, 15.5]),
            wall: 'boardConcrete',
            floor: 'concrete',
            stair,
        });
        addWellStair(context, pit, { ...stair, from: 0, to: -depth, firstWall });
        const rim: Vec2[] = [
            [pit.x0, pit.z0],
            [pit.x1, pit.z0],
            [pit.x1, pit.z1],
            [pit.x0, pit.z1],
        ];
        addPathGuard(context, rim, 0, { closed: true, ...guard, gaps: [wellStairEntry(pit, firstWall, stair.width)] });
        const middle: Vec2 = [size / 2, size / 2];
        hangBlock(context, middle, -depth + block.clearance);
        addCeilingBeams(context, rectOf(0, 0, size, size), [random.pick(['x', 'z'] as const)], {
            spacing: 4,
            width: 0.5,
            depth: 1.3,
            material: 'boardConcrete',
        });
        context.addSight(middle, block.half, 'dreadful');
    },
};
