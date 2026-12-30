import type { ChunkContext } from '../construction/ChunkContext';
import { growAlgae, mouldWalls } from '../construction/elements/mould';
import { wallFacesOf } from '../construction/elements/wallFace';
import { hash, SeededRandom } from '../shared/random';

/**
 * What has grown on the walls of a room the sea has come into (`drowned.ts`): algae along the water, a paler strip of it where
 * the water stood before, and mould over both, up to where the damp climbs.
 *
 * - `before` is the odds of the older strip, and how far over the water it lies, in metres.
 * - `mould` is in how many places it has settled, how large, and how far over the water its foot may be.
 */
const seaGrowthConfig = {
    before: { odds: 0.75, over: [0.32, 0.7] },
    mould: { count: [2, 4], radius: [0.35, 0.95], over: [0.15, 1.1] },
} as const;

/** Lets it grow in a finished room with the sea in it, before anything is worked on the walls, from a stream of its own. */
export const growInTheSea = (context: ChunkContext): void => {
    const { worldSeed, coordinates, record } = context.info;
    const { drowned } = record;
    if (!drowned) return;

    const { before, mould } = seaGrowthConfig;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'sea growth'));
    const walls = wallFacesOf(context, random);
    context.mesh.withoutHolding(() =>
        context.withRandom(random, () => {
            growAlgae(context, walls, drowned, 'waterlineAlgae');
            if (random.chance(before.odds))
                growAlgae(context, walls, drowned + random.range(...before.over), 'driedAlgae');
            mouldWalls(context, walls, {
                count: random.integer(...mould.count),
                radius: [...mould.radius],
                bottom: [drowned + mould.over[0], drowned + mould.over[1]],
            });
        }),
    );
};
