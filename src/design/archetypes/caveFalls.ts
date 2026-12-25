import type { ChunkContext } from '../../construction/ChunkContext';
import type { CaveSpace } from '../../construction/elements/caveHollow';
import { addFoam, addRiverFall } from '../../construction/elements/fallingWater';
import { polar } from '../../construction/elements/organic';
import { addRockPool, ragged, rectKeepout } from '../../construction/elements/rock';
import { boundsOf } from '../../shared/geometry';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { chamberWithPassages, clearings, hollow, mossyMouths, scree, wetOf } from './cave';
import { layRound } from './openCabins';

/** The cave a river falls into. */

/** The shaft the river comes down, in metres: how wide it is, how far off its middle the water falls, and how far out it has spread by the foot. */
const shaft = { half: 1.5, aside: 0.75, water: 1.05 } as const;

/** A shaft straight up through the rock over `center` to the open sky, the day standing in it. */
const openShaft = (context: ChunkContext, center: Vec2, roof: number): CaveSpace => {
    const [x, z] = center;
    context.ceilingHoles.push(rectAround(center, shaft.half));
    context.addLight([x, roof - 0.4, z], { color: 0xcfe2ff, candela: 95, behavior: steadyLight });
    context.addLight([x, 1.4, z], { color: 0xbfd8f4, candela: 7, behavior: steadyLight, fill: true });
    return {
        kind: 'chimney',
        from: [x, roof - 2, z],
        to: [x, context.ceilingHeight + 2, z],
        radius: shaft.half,
    };
};

/**
 * A river falling into a cave: it comes down a shaft from the open sky in one rope of white water, straight into a black lake, and
 * goes no one knows where. The day that falls with it is the only light. The ways keep to the shore.
 */
const riverFall: Archetype = {
    zone: 'cave',
    label: 'River fall',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        const roof = random.range(9, 11);
        context.raiseCeiling(roof + 3);
        const center: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        const outline = ragged(context, center, [random.range(3, 3.5), random.range(2.7, 3.1)], {
            corners: 24,
            rough: 0.07,
        });
        const water = boundsOf(outline);
        placement.reserve(expandRect(water, 0.3));
        const trails = layRound(context, [center[0], water.z1 + 1.1], expandRect(water, 0.8));
        addRockPool(context, outline, { depth: 0.4, rim: wetOf(context), water: 'caveWater', bed: 'caveSand' });
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub: center, trails, roof, inset: 1.8 }),
            ...clearings([rectKeepout(water, 1.4)], 4),
            openShaft(context, center, roof),
        ]);
        const foot = polar(center, random.range(0, Math.PI * 2), shaft.aside);
        addRiverFall(context, foot, shaft.water, [-0.1, context.ceilingHeight + 1.6], 'riverFall');
        addFoam(context, foot, [1.7, 1.7], worldConfig.waterLevel + 0.02, 'riverFall');
        context.addEmitter('fountain', [foot[0], 0.4, foot[1]]);
        context.addSight(center, 3, 'wondrous');
        mossyMouths(context, cave, trails);
        scree(context, cave, random.integer(3, 6));
    },
};

export const caveFallArchetypes = { riverFall } satisfies Record<string, Archetype>;
