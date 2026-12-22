import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addPodium, type PodiumTop, podiumGround } from '../elements/podium';

const steps = { steps: 7, rise: 0.15, tread: 0.36, material: 'concrete' } as const;

const tops: [string, PodiumTop][] = [
    ['round', { kind: 'round', center: [8, 8], radius: 3 }],
    ['square', { kind: 'square', rect: { x0: 5, z0: 5, x1: 11, z1: 11 }, open: ['n', 'e', 's', 'w'] }],
    ['terraced', { kind: 'square', rect: { x0: 0, z0: 0, x1: 16, z1: 5 }, open: ['s'] }],
];

test.each(tops)('a %s podium keeps to its ground, and what is set on it stands on its top', (_, top) => {
    const info = new WorldLayout(5, emptySave(), { archetype: 'pillarHall' }).commitInfo({ x: 2, z: 3 });
    const context = new ChunkContext(info);
    const height = addPodium(context, top, steps);
    const ground = podiumGround(top, steps);

    expect(height).toBeCloseTo(1.05);
    for (const { positions } of context.mesh.entries())
        for (let index = 0; index < positions.length; index += 3) {
            expect(positions[index]).toBeGreaterThan(ground.x0 - 1e-3);
            expect(positions[index]).toBeLessThan(ground.x1 + 1e-3);
            expect(positions[index + 2]).toBeGreaterThan(ground.z0 - 1e-3);
            expect(positions[index + 2]).toBeLessThan(ground.z1 + 1e-3);
        }
    const middle = top.kind === 'round' ? top.center : ([8, 4] as const);
    expect(
        context.standingHeight([middle[0], top.kind === 'square' && top.open.length > 1 ? 8 : middle[1]]),
    ).toBeCloseTo(height);
    expect(context.placement.isFree(ground, { borderMargin: -1 })).toBe(false);
});
