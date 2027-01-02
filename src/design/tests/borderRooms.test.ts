import { sides, type ZoneId } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { type ArchetypeId, archetypes } from '../archetypes';
import { homeStreetsAt } from '../journey';
import { meetingConfig, zonesSuiting } from '../meetings';
import { borderRooms } from './borderRooms';

type BorderRoom = { archetype: ArchetypeId; suits: boolean };

const suits = (archetype: ArchetypeId, beside: ZoneId[]): boolean => {
    // A court is made for the building round it.
    const suiting = [...zonesSuiting(archetype), ...(archetypes[archetype].courtOf ?? [])];
    return beside.some((zone) => suiting.includes(zone));
};

const walks = [11, 4242, 5, 77, 901];
const planned = new Map<number, BorderRoom[]>();

/** The rooms on the borders of a whole walk, planned once: that takes a busy machine half a minute. */
const roomsOf = (seed: number): BorderRoom[] => {
    const known = planned.get(seed);
    if (known) return known;

    const layout = new WorldLayout(seed, emptySave());
    // The streets of home keep to their plan, whatever they border.
    const bordering = borderRooms(layout, seed).filter((room) => !homeStreetsAt(seed, room));
    const rooms = bordering.map((room) => {
        const { archetype } = layout.chunk(room);
        return {
            archetype,
            suits: suits(
                archetype,
                sides.map((side) => layout.chunk(neighborOf(room, side)).zone),
            ),
        };
    });
    planned.set(seed, rooms);
    return rooms;
};

describe('rooms that suit what they border', () => {
    // Each walk is planned in a test of its own, so that none comes near the time limit.
    test.each(walks)('are of many kinds on walk %i', (seed) => {
        const kinds = new Set(
            roomsOf(seed)
                .filter((room) => room.suits)
                .map(({ archetype }) => archetype),
        );
        expect(kinds.size).toBeGreaterThan(12);
    });

    test('are often met', () => {
        // A room is only drawn towards its neighbours, so it takes every border of several walks to show.
        const met = walks.flatMap(roomsOf);
        expect(met.filter((room) => room.suits).length / met.length).toBeGreaterThan(meetingConfig.share * 0.39);
    });
});
