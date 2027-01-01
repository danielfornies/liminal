import { describe } from 'vitest';
import { estatePlaceAt } from '../../design/hillEstate';
import { homeRailway } from '../../design/homeRailway';
import { homeStreetsAt, journeyPlan } from '../../design/journey';
import type { ChunkCoordinates } from '../../types/world';
import { chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { build, checkRooms } from './archetypeChecks';

/** Rooms of a few Drifts, built where they stand. */
const roomsOf = (chosen: (seed: number) => ChunkCoordinates[]) => () =>
    [2, 5, 17].flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave());
        void layout.exit;
        return chosen(seed).map((chunk) => {
            const info = layout.plannedInfo(chunk);
            return { info, context: build(info) };
        });
    });

describe('the railway of the streets of home', () => {
    checkRooms(
        'its line and its crossings',
        roomsOf((seed) =>
            [...journeyPlan(seed).places.keys()]
                .map(chunkOfKey)
                .filter(
                    (chunk) =>
                        homeStreetsAt(seed, chunk) === 'leaving' &&
                        ['railway', 'levelCrossing'].includes(estatePlaceAt(seed, chunk)),
                ),
        ),
    );
    checkRooms(
        'its tunnel, its station and what lies behind the doors there',
        roomsOf((seed) => [...(homeRailway(seed)?.tunnel?.rooms.keys() ?? [])].map(chunkOfKey)),
    );
});
