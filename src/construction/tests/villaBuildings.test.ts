import { describe } from 'vitest';
import { homeStreetsAt, journeyPlan } from '../../design/journey';
import { villaBuildingAt } from '../../design/villaBuildings';
import { worldConfig } from '../../design/worldConfig';
import { swellAt } from '../../shared/swell';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { build, checkRooms } from './archetypeChecks';

const { chunkSize } = worldConfig;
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

    test.each(seeds)(
        'have every door on the ground before it, wherever on the hill they stand, in world %i',
        (seed) => {
            const layout = new WorldLayout(seed, emptySave());
            void layout.exit;
            const plots = [...journeyPlan(seed).places.keys()]
                .map(chunkOfKey)
                .filter((plot) => villaBuildingAt(seed, plot) && homeStreetsAt(seed, plot) === 'leaving');
            let doors = 0;
            for (const plot of plots)
                for (const side of sides) {
                    const info = layout.plannedInfo(plot);
                    const { key, shape, level } = info.edges[side];
                    const beyond = layout.plannedInfo(neighborOf(plot, side));
                    if (shape.kind !== 'door' || beyond.record.zone !== 'backyards') continue;

                    const along = (shape.start + shape.end) / 2;
                    const far = side === 'n' || side === 'w' ? chunkSize : 0;
                    const ground =
                        beyond.elevation +
                        swellAt(beyond.swell, side === 'n' || side === 's' ? [along, far] : [far, along]);
                    const where = `${plot.x},${plot.z} ${side}`;
                    expect(Math.abs(info.elevation + level - ground), where).toBeLessThan(0.5);
                    for (const room of [info, beyond])
                        for (const door of build(room)
                            .contents()
                            .doors.filter((each) => each.key.startsWith(key))) {
                            doors++;
                            expect(Math.abs(door.bottom - ground), where).toBeLessThan(0.5);
                        }
                }
            expect(doors).toBeGreaterThan(0);
        },
    );
});
