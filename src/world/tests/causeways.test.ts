import { causewayConfig, causewayRoom } from '../../design/causeways';
import type { ChunkCoordinates, Side } from '../../types/world';
import { sides } from '../../types/world';
import { edgeKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const reach = 60;

/** A world that is the megastructure from end to end, and every room of it that lies on a long crossing. */
const worldOf = (seed: number) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: [{ zone: 'megastructure' }] });
    const out: ChunkCoordinates[] = [];
    for (let x = -reach; x <= reach; x++)
        for (let z = -reach; z <= reach; z++) {
            if (layout.zoneOf({ x, z }) !== 'megastructure') continue;
            if (layout.chunk({ x, z }).archetype === causewayRoom) out.push({ x, z });
        }
    return { layout, out };
};

describe('the long crossings of the megastructure', () => {
    const worlds = [211, 422, 633, 844].map(worldOf);

    test('most places of any size have one', () => {
        expect(worlds.filter(({ out }) => out.length > 0).length).toBeGreaterThanOrEqual(3);
    });

    test('each runs on level from one end to the other, with only the drop beside it', () => {
        for (const { layout, out } of worlds)
            for (const room of out) {
                const way = layout.causewayNear(room);
                const index = way?.rooms.findIndex(({ x, z }) => x === room.x && z === room.z) ?? -1;
                expect(way && index > 0 && index < way.rooms.length - 1).toBe(true);
                if (!way) continue;

                expect(way.rooms.length).toBeGreaterThanOrEqual(causewayConfig.rooms[0] + 2);
                const along: readonly Side[] = way.axis === 'x' ? ['w', 'e'] : ['n', 's'];
                for (const side of sides) {
                    const next = neighborOf(room, side);
                    const { kind } = layout.edge(edgeKey(room, side));
                    if (!along.includes(side)) expect(kind).toBe('wall');
                    else {
                        expect(layout.elevation(next)).toBe(layout.elevation(room));
                        expect(kind).toBe(layout.chunk(next).archetype === causewayRoom ? 'open' : 'wide');
                    }
                }
            }
    });
});
