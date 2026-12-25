import type { ChunkContext } from '../../construction/ChunkContext';
import { addFallRing } from '../../construction/elements/fallingWater';
import { addRoundPool, bathPoolFinishes } from '../../construction/elements/pool';
import { circlePoints } from '../../construction/elements/rotunda';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';

/** The baths built round falling water. */

/** The water curtain's measures: how wide the pool is and how deep, how far out the water falls, and the stone inside it: how wide each of its steps is, and how high. */
const curtain = {
    pool: 4.9,
    depth: 0.6,
    fall: 2.7,
    ceiling: 7.4,
    stone: [
        [1.8, -0.38],
        [1.45, -0.16],
        [1.1, 0.06],
    ],
} as const;

/** The round eye in the ceiling the water falls from the rim of, bright as the day, and the light that comes down inside. */
const openEye = (context: ChunkContext, middle: Vec2): void => {
    const { mesh, ceilingHeight } = context;
    const [x, z] = middle;
    const rim = ceilingHeight - 0.5;
    mesh.disc('sky', middle, [0, curtain.fall - 0.12], ceilingHeight - 0.02, 'down');
    mesh.ring('coping', middle, curtain.fall - 0.12, [rim, ceilingHeight], 'inward');
    mesh.ring('coping', middle, curtain.fall + 0.2, [rim, ceilingHeight], 'outward');
    mesh.disc('coping', middle, [curtain.fall - 0.12, curtain.fall + 0.2], rim, 'down');
    context.addLight([x, 5.4, z], { color: 0xeaf6ff, candela: 24, behavior: steadyLight });
    context.addLight([x, 1.6, z], { color: 0xd6f2ff, candela: 4, behavior: steadyLight, fill: true });
};

/**
 * A round pool with a wall of water standing in it, falling in a ring from an eye of daylight in the ceiling. Inside the ring
 * there is a round stone, dry and brightly lit, with room on it for one. The way to it is through the water.
 */
const waterCurtain: Archetype = {
    zone: 'spa',
    label: 'Water curtain',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.raiseCeiling(curtain.ceiling);
        const { mesh, random, size } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const finish = random.pick([bathPoolFinishes.hammam, bathPoolFinishes.roman, {}]);
        addRoundPool(context, middle, curtain.pool, { depth: curtain.depth, steps: 2, finish });
        openEye(context, middle);
        addFallRing(context, middle, curtain.fall, [-0.1, context.ceilingHeight - 0.5], 'bathFall');
        for (const [radius, top] of curtain.stone) {
            mesh.cylinder('coping', middle, radius, [-curtain.depth, top], { segments: 32 });
            context.addFloorPolygon(
                circlePoints(middle, radius, 20).map(([x, z]): Vec3 => [x, top, z]),
                top < 0,
            );
        }
        context.addEmitter('fountain', [middle[0], 0.4, middle[1]]);
        context.addSight(middle, curtain.fall, 'wondrous');
    },
};

export const spaFallArchetypes = { waterCurtain } satisfies Record<string, Archetype>;
