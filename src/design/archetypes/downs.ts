import type { ChunkContext } from '../../construction/ChunkContext';
import { addTree } from '../../construction/props/forestProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { downlandSoil } from '../downland';
import type { Archetype } from './archetype';
import { askew } from './recipes';

/**
 * The downs: long green waves of hills under a sky bluer than any was, grass running before the wind, and nothing on
 * them. What there is to come upon is the land itself (`design/downland.ts`): a chalk path over a crest, a brook along
 * the floor of a valley. **Nothing is set down here**, and its rooms hold no oddities.
 */

const rollingDowns: Archetype = {
    zone: 'downs',
    label: 'Rolling downs',
    weight: 6,
    holdsOddities: false,
    // The hills, the paths and the brooks run on through every chunk of the downs alike, so there is nothing to add.
    build: () => {},
};

/** The highest dry ground of the chunk, well in from its sides. */
const highestSpot = (context: ChunkContext): Vec2 | undefined => {
    const { size, origin, info } = context;
    const inset = 4;
    const spots = Array.from(
        { length: 25 },
        (_, index): Vec2 => [
            inset + ((index % 5) * (size - inset * 2)) / 4,
            inset + (Math.floor(index / 5) * (size - inset * 2)) / 4,
        ],
    ).filter(([x, z]) => !downlandSoil(info.worldSeed, [x + origin[0], z + origin[1]]));
    const [highest] = spots.sort((a, b) => context.groundHeight(b) - context.groundHeight(a));
    return highest;
};

/** One great tree by itself on a hill, the only thing standing for a long way round. */
const loneTree: Archetype = {
    zone: 'downs',
    label: 'The one tree',
    weight: 0.15,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const spot = highestSpot(context);
        if (!spot || !context.placement.claim(rectAround(spot, 1.4), { borderMargin: 0.3 })) return;

        addTree(
            context,
            { position: spot, turns: 0, pose: askew(random, Math.PI) },
            { kind: 'ancient', girth: random.range(0.7, 0.85), height: random.range(10, 12), bare: false },
        );
        context.addSight(spot, 3, 'tender');
    },
};

export const downsArchetypes = { rollingDowns, loneTree } satisfies Record<string, Archetype>;
