import { expect, test } from 'vitest';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { addIcefall } from '../elements/ice';

/** A rock 8 m high and 2 m thick that ends short of where the ice would. */
const [front, back, end] = [8, 10, 9] as const;
const topAt = ([x, z]: Vec2): number | undefined => (z >= front && z <= back && x <= end ? 8 : undefined);

test('an icefall wider than its rock never comes out behind it', () => {
    const layout = new WorldLayout(3, emptySave(), { zone: 'downs', archetype: 'rollingDowns' });
    const context = assembleChunk(layout.commitInfo({ x: 0, z: 0 }));
    const fall = { foot: [8, front - 0.2], out: [0, -1], width: 5, most: 8 } as const;
    expect(addIcefall(context, { topAt }, { ...fall, foot: [...fall.foot], out: [...fall.out] })).toBeDefined();
    const ice = context.mesh.entries().filter(({ slot }) => slot.material.startsWith('fallIce'));
    expect(ice.length).toBeGreaterThan(0);
    for (const { positions } of ice)
        for (let v = 0; v < positions.length; v += 3) expect(positions[v + 2]).toBeLessThan(back);
});
