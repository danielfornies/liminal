import { curatedWorld } from '../../design/curated';
import { roomsOf } from '../../shared/plans';
import type { WorldPlan } from '../../types/world';
import { edgeKey } from '../chunkKeys';
import { curatedMap } from '../curatedMap';

describe('the curated world map', () => {
    test('shows every room and the exit, all reached on foot and pinned', () => {
        const map = curatedMap();
        for (const { archetype } of Object.values(roomsOf(curatedWorld)))
            if (archetype) expect(map).toContain(archetype.slice(0, 13));
        for (const { name, note } of Object.values(curatedWorld.acts)) expect(map).toContain(`${name}: ${note}`);
        expect(map.match(/EXIT/g)).toHaveLength(1);
        expect(map).toContain('Every room is reached on foot.');
        expect(map).toContain('Everything is pinned.');
    });

    test('marks a room the rules decide part of, and a room walled off from the way', () => {
        const { arrival } = curatedWorld.acts;
        const { mood, ...corridor } = arrival.chunks['0,-1'];
        const plan: WorldPlan = {
            ...curatedWorld,
            acts: {
                ...curatedWorld.acts,
                arrival: {
                    ...arrival,
                    chunks: { ...arrival.chunks, '0,-1': corridor },
                    edges: { ...arrival.edges, [edgeKey({ x: 0, z: -2 }, 'e')]: 'wall' },
                },
            },
        };
        const map = curatedMap(plan);
        expect(map).toMatch(/^0,-1 .* rules: mood$/m);
        expect(map).toContain('Not reached on foot: 1,-2.');
        expect(map).toContain('Left to the rules: 1 rooms and 0 edges.');
    });
});
