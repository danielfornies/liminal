import type { ArchetypeId } from './archetypes';

/**
 * Rooms a world holds once, wherever it holds their place at all. The rules never deal them: `WorldLayout.settleOnceOnly`
 * lays each in a room of its zone as the walk first nears one, and the save keeps where (`WorldSave.once`).
 */
export const onceOnlyRooms = ['lionHall'] as const satisfies readonly ArchetypeId[];

export type OnceOnlyRoom = (typeof onceOnlyRooms)[number];

export const isOnceOnly = (archetype: ArchetypeId): archetype is OnceOnlyRoom =>
    onceOnlyRooms.some((room) => room === archetype);

/** How many rooms of the way on are foreseen, for one of these rooms to stand on it. */
export const onceOnlyAhead = 24;
