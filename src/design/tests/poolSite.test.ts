import { ChunkContext } from '../../construction/ChunkContext';
import { climbingSamples } from '../../construction/tests/archetypeChecks';
import { rectContains } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { regionContains } from '../../world/WorldPhysics';
import { type ArchetypeId, archetypes } from '../archetypes';

/** The rooms whose long pool goes where the stairs leave it room. */
const sitedPools = [
    'grandPool',
    'spaColonnade',
    'swimHall',
    'lionCourt',
    'rockPool',
    'mosaicBath',
    'nightLagoon',
    'vaultedBaths',
    'drownedStair',
    'lanternBath',
    'nightLanes',
] as const satisfies readonly ArchetypeId[];

/** Spots a hand apart all over the chunk. */
const spots = (size: number): Vec2[] => {
    const steps = Array.from({ length: Math.floor(size / 0.2) }, (_, index) => (index + 0.5) * 0.2);
    return steps.flatMap((x) => steps.map((z): Vec2 => [x, z]));
};

test.each(sitedPools)('%s keeps its water clear of every stair and the floor at its foot', (id) => {
    for (const info of climbingSamples(id)) {
        const context = new ChunkContext(info);
        archetypes[id].build(context);
        expect(context.waterFloors.length).toBeGreaterThan(0);
        const wet = spots(context.size).filter(
            (spot) =>
                context.stairwells.some((stair) => rectContains(stair, spot)) &&
                context.waterFloors.some((pool) => regionContains(pool, spot)),
        );
        const { x, z } = info.coordinates;
        expect(wet, `${id} seed ${info.worldSeed} at ${x},${z}`).toEqual([]);
    }
});
