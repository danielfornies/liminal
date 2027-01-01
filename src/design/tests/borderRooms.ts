import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import type { WorldLayout } from '../../world/WorldLayout';
import { journeyPlan } from '../journey';

/** Every room of a world with a way into another place. */
export const borderRooms = (layout: WorldLayout, seed: number): ChunkCoordinates[] =>
    [...journeyPlan(seed).places.keys()].map(chunkOfKey).filter((coordinates) => {
        const { zone } = layout.chunk(coordinates);
        return sides.some(
            (side) =>
                layout.chunk(neighborOf(coordinates, side)).zone !== zone &&
                layout.edge(edgeKey(coordinates, side)).kind !== 'wall',
        );
    });
