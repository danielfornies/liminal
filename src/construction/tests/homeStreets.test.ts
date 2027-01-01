import { describe } from 'vitest';
import { estatePlaceAt, isStreetRoom, streetArmsAt } from '../../design/hillEstate';
import { homeStreetsAt, journeyPlan } from '../../design/journey';
import { bedroomConfig } from '../../design/worldConfig';
import type { ChunkCoordinates } from '../../types/world';
import { chunkOfKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { build, checkRooms } from './archetypeChecks';

const seeds = [3, 41, 977];

/** The rooms of a few Drifts that `chosen` picks out of them, built where they stand. */
const roomsOf = (chosen: (seed: number, layout: WorldLayout) => ChunkCoordinates[]) => () =>
    seeds.flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave());
        return chosen(seed, layout).map((chunk) => {
            const info = layout.plannedInfo(chunk);
            return { info, context: build(info) };
        });
    });

/** Every stretch of the streets of home and every place they meet, on the way out and on the way back. */
const streetsOf = (seed: number, layout: WorldLayout): ChunkCoordinates[] =>
    [...journeyPlan(seed).places.keys()]
        .map(chunkOfKey)
        .filter((chunk) => homeStreetsAt(seed, chunk) && isStreetRoom(layout.chunk(chunk).archetype));

describe('the streets of home', () => {
    checkRooms(
        'the corners they turn and the places they meet',
        roomsOf((seed, layout) =>
            streetsOf(seed, layout).filter(
                (chunk) => (streetArmsAt(seed, chunk)?.length ?? 0) < 4 && isMeeting(seed, chunk),
            ),
        ),
    );
    checkRooms(
        'the home, the street before it and the front door it is come back to by',
        roomsOf((_, layout) => {
            const { chunk, house, frontDoor } = bedroomConfig;
            void layout.exit;
            const { exitFrom } = layout.save;
            return [chunk, house, neighborOf(house, frontDoor.side), ...(exitFrom ? [exitFrom] : [])];
        }),
    );
});

/** Whether streets meet in a chunk, or one turns there. */
const isMeeting = (seed: number, chunk: ChunkCoordinates): boolean =>
    ['crossing', 'avenueCrossing'].includes(estatePlaceAt(seed, chunk));
