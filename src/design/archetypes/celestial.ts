import type { ChunkContext } from '../../construction/ChunkContext';
import { addClusteredPier } from '../../construction/elements/sacred';
import {
    addBlossomTree,
    addGildedScreen,
    addGoldenAltar,
    addGoldenTree,
    addLightColumn,
    addReliquary,
} from '../../construction/props/sacredProps';
import { rectAround } from '../../shared/rect';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { buildSpiralHall } from './levels';
import { axisFrame, claimFreeSpot, preferredAxis } from './recipes';

/** Soft gold light from a bright ceiling, `count` lamps spread over the chunk at `height`. */
const goldenGlow = (context: ChunkContext, count: number, height: number): void => {
    const { random, size } = context;
    for (let lamp = 0; lamp < count; lamp++)
        context.addLight([random.range(3, size - 3), height, random.range(3, size - 3)], {
            color: 0xffe2a0,
            candela: 9,
            fill: true,
            behavior: steadyLight,
        });
};

/** Rings of gold inlaid in the marble floor round `center`, one for each pair of radii. */
const inlayRings = (context: ChunkContext, center: [number, number], radii: [number, number][]): void => {
    for (const [inner, outer] of radii) context.mesh.disc('spireGold', center, [inner, outer], 0.012);
};

/**
 * A hall of golden trees: white-trunked, gilt-limbed trees standing in a marble floor inlaid with gold, their
 * crowns of gold leaf filling a high, glowing vault.
 */
const goldenGrove: Archetype = {
    zone: 'celestial',
    label: 'Hall of golden trees',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 10, 11]));
        const middle = size / 2;
        inlayRings(
            context,
            [middle, middle],
            [
                [2.2, 2.4],
                [5.2, 5.4],
            ],
        );
        const trees = random.integer(5, 8);
        for (let tree = 0; tree < trees; tree++) {
            const spot = claimFreeSpot(context, random, [0.9, 0.9], { clearance: 1.3, margin: 1.6 });
            if (spot) addGoldenTree(context, spot, context.ceilingHeight - random.range(1.2, 2));
        }
        goldenGlow(context, 3, context.ceilingHeight - 0.5);
    },
};

/**
 * A stair that winds up round a shaft of gold light, a pillar of glow from floor to ceiling in its middle where
 * the floor allows. A room built to climb.
 */
const spireStair: Archetype = {
    zone: 'celestial',
    label: 'Spire stair',
    weight: 1.6,
    connector: 1,
    build: (context) => {
        buildSpiralHall(context);
        const { size, placement } = context;
        const core = rectAround([size / 2, size / 2], 0.9);
        if (placement.claim(core)) addLightColumn(context, [size / 2, size / 2], 0.7, context.ceilingHeight - 0.4);
        goldenGlow(context, 2, context.ceilingHeight - 0.5);
    },
};

/**
 * A sanctuary: a ring of slender white piers round a golden altar, one beam of light falling on it from the
 * vault and gold rings inlaid in the floor about it.
 */
const sanctuary: Archetype = {
    zone: 'celestial',
    label: 'Sanctuary',
    weight: 1.3,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.pick([10, 12]));
        const middle = size / 2;
        inlayRings(
            context,
            [middle, middle],
            [
                [1.6, 1.75],
                [3.4, 3.55],
                [4.9, 5],
            ],
        );
        const frame = axisFrame(preferredAxis(context));
        const altar = frame.rect([middle - 1.4, middle + 1.4], [middle - 0.8, middle + 0.8]);
        if (placement.claim(altar))
            addGoldenAltar(context, { position: [middle, middle], turns: frame.facingAcross(1) }, 2.2);
        context.addBeam(rectAround([middle, middle], 0.9), context.ceilingHeight, 'spireShaft');
        context.addLight([middle, context.ceilingHeight - 0.6, middle], {
            color: 0xfff0c0,
            candela: 14,
            fill: true,
            behavior: steadyLight,
        });
        for (let pier = 0; pier < 8; pier++) {
            const angle = (pier / 8) * Math.PI * 2;
            addClusteredPier(context, [middle + Math.cos(angle) * 4.2, middle + Math.sin(angle) * 4.2], {
                height: context.ceilingHeight - 0.4,
                radius: 0.3,
                material: 'spireMarble',
                capital: 'spireGold',
            });
        }
    },
};

/**
 * A garden under glass: white blossom trees on a marble floor, gilt screens between them and a lawn of soft
 * gold light.
 */
const terraceGarden: Archetype = {
    zone: 'celestial',
    label: 'Blossom garden',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([7, 8]));
        const middle = size / 2;
        for (const radius of [3.2, 6])
            context.mesh.disc('spireGoldDeep', [middle, middle], [radius, radius + 0.12], 0.012);
        const trees = random.integer(5, 8);
        for (let tree = 0; tree < trees; tree++) {
            const spot = claimFreeSpot(context, random, [0.8, 0.8], { clearance: 1.2, margin: 1.5 });
            if (spot) addBlossomTree(context, spot, random.range(3.4, 4.6));
        }
        goldenGlow(context, 3, context.ceilingHeight - 0.4);
    },
};

/**
 * A small chamber of gold: a reliquary on its plinth under a pool of light, gilt screens either side, lamps
 * low and warm.
 */
const reliquary: Archetype = {
    zone: 'celestial',
    label: 'Reliquary',
    weight: 1,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.pick([6, 7]));
        const middle = size / 2;
        const frame = axisFrame(preferredAxis(context));
        if (placement.claim(rectAround([middle, middle], 1.2))) {
            addReliquary(context, { position: [middle, middle], turns: frame.facingAcross(1) });
            context.addBeam(rectAround([middle, middle], 0.8), context.ceilingHeight, 'spireShaft');
        }
        for (const side of [-1, 1]) {
            const [x, z] = frame.point(middle, middle + side * 3.2);
            if (placement.claim(rectAround([x, z], 1.4)))
                addGildedScreen(context, { position: [x, z], turns: frame.facingAcross(side === 1 ? -1 : 1) }, 2.6);
        }
        goldenGlow(context, 2, context.ceilingHeight - 0.4);
    },
};

export const celestialArchetypes = { goldenGrove, spireStair, sanctuary, terraceGarden, reliquary } satisfies Record<
    string,
    Archetype
>;
