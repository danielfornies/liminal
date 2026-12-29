import type { ArchetypeId } from './archetypes';

/**
 * Rooms a world holds once, wherever it holds their place at all. The rules never deal them: `WorldLayout.settleOnceOnly`
 * lays each in a room of its zone as the walk first nears one, and the save keeps where (`WorldSave.once`).
 */
export const onceOnlyRooms = ['lionHall', 'wolfTunnel'] as const satisfies readonly ArchetypeId[];

export type OnceOnlyRoom = (typeof onceOnlyRooms)[number];

export const isOnceOnly = (archetype: ArchetypeId): archetype is OnceOnlyRoom =>
    onceOnlyRooms.some((room) => room === archetype);

/** How many rooms of the way on are foreseen, for one of these rooms to stand on it. */
export const onceOnlyAhead = 24;

/**
 * How the wolf's tunnel is made the only way out of the swamp (`WorldLayout.onlyWay`): how many rooms `past` it along the
 * walk are looked through, and how much further to either side, for the walk bends; how wide its far end opens, in metres,
 * and the `ways` along the side it may lie at, off the middle, so that the tunnel has room to bend.
 */
export const onlyWayConfig = { past: 9, wide: 8, opening: 3.6, ways: [6.3, 9.7] } as const;

/**
 * The door on the way into the hall of the lion, which lies over four rooms in a square or two in a row
 * (`WorldLayout.hallOnTheWay`): how wide it is, and how far from the middle of its wall where two rooms share that wall, in
 * metres, so that whoever comes in has the lion as good as straight ahead.
 */
export const wideHallConfig = { doorFromMiddle: 1.4, doorWidth: 1.7 } as const;
