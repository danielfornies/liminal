import type { ChunkCoordinates } from '../../types/world';
import { chunkKey, edgeKey } from '../chunkKeys';
import { onlyWayBetween } from '../onlyWay';

/** A walk five rooms wide, going north, every edge open but for `walled`. */
const walk = (walled: readonly string[] = []) => {
    const rooms = new Map<string, ChunkCoordinates>();
    for (let x = -2; x <= 2; x++) for (let z = -4; z <= 4; z++) rooms.set(chunkKey({ x, z }), { x, z });
    return { rooms, isBefore: ({ z }: ChunkCoordinates) => z > 0, isOpen: (edge: string) => !walled.includes(edge) };
};

describe('the only way over a line', () => {
    const [from, to] = [
        { x: 0, z: 1 },
        { x: 0, z: 0 },
    ];

    it('walls every other way over it, and nothing else', () => {
        const { walls, before, after } = onlyWayBetween(from, to, walk());
        const across = [-2, -1, 1, 2].map((x) => edgeKey({ x, z: 1 }, 'n'));
        expect(walls.sort()).toEqual(across.sort());
        expect(before.size + after.size).toBe(45);
    });

    it('leaves nobody shut in: a room reached only from past the line goes with what lies there', () => {
        // The corner room short of the line, open to nothing beside or behind it.
        const corner = { x: 2, z: 1 };
        const { walls, after } = onlyWayBetween(from, to, walk([edgeKey(corner, 'w'), edgeKey(corner, 's')]));
        expect(after.has(chunkKey(corner))).toBe(true);
        expect(walls).not.toContain(edgeKey(corner, 'n'));
    });
});
