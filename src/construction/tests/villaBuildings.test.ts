import { describe } from 'vitest';
import { homeStreetsAt, journeyPlan } from '../../design/journey';
import { villaBuildingAt } from '../../design/villaBuildings';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { build, checkRooms } from './archetypeChecks';

const seeds = [1, 2, 41];

/** The rooms of the buildings on the way out of a few Drifts, and the streets and the gardens beside them, built where they stand. */
const roomsOf = (isBuilding: boolean) => () =>
    seeds.flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave());
        void layout.exit;
        const plots = [...journeyPlan(seed).places.keys()]
            .map(chunkOfKey)
            .filter((plot) => villaBuildingAt(seed, plot) && homeStreetsAt(seed, plot) === 'leaving');
        const beside = new Map<string, ChunkCoordinates>();
        for (const plot of plots)
            for (const side of sides) {
                const chunk = neighborOf(plot, side);
                if (!villaBuildingAt(seed, chunk) && layout.zoneOf(chunk) === 'backyards')
                    beside.set(chunkKey(chunk), chunk);
            }
        return (isBuilding ? plots : [...beside.values()]).map((chunk) => {
            const info = layout.plannedInfo(chunk);
            return { info, context: build(info) };
        });
    });

describe('the buildings among the villas', () => {
    checkRooms('their rooms', roomsOf(true));
    checkRooms('the streets and the gardens beside them', roomsOf(false));
});
