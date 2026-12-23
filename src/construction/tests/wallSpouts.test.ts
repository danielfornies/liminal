import { describe, expect, it, vi } from 'vitest';
import { furnishWalls } from '../../design/archetypes/bathRecipes';
import { worldConfig } from '../../design/worldConfig';
import type { PropPlacement } from '../../types/geometry';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';

const spouts = vi.hoisted((): PropPlacement[] => []);

vi.mock('../props/spaProps', async (importOriginal) => {
    const original = await importOriginal<typeof import('../props/spaProps')>();
    return {
        ...original,
        addWallSpout: (context: ChunkContext, placement: PropPlacement, height?: number) => {
            spouts.push(placement);
            original.addWallSpout(context, placement, height);
        },
    };
});

const { chunkSize, wallHalfThickness } = worldConfig;

describe('wall spouts in the baths', () => {
    it('hang flush on a solid stretch of an edge wall, never out in the room or across an opening', () => {
        const layout = new WorldLayout(11, emptySave(), { zone: 'spa' });
        for (let x = 0; x < 12; x++)
            for (let z = 0; z < 8; z++) {
                const context = new ChunkContext(layout.commitInfo({ x, z }));
                const before = spouts.length;
                furnishWalls(context);
                for (const placement of spouts.slice(before)) {
                    const [px, pz] = placement.position;
                    const offsets = { n: pz, s: chunkSize - pz, w: px, e: chunkSize - px };
                    const side = sides.find((candidate) => Math.abs(offsets[candidate] - wallHalfThickness) < 0.01);
                    expect(side, `spout at ${px}, ${pz} stands off the wall`).toBeDefined();
                    if (!side) continue;

                    const along = side === 'n' || side === 's' ? px : pz;
                    const span = openSpanOf(context.info.edges[side].shape);
                    const solid = !span || along + 0.25 < span[0] || along - 0.25 > span[1];
                    expect(solid, `spout at ${px}, ${pz} hangs across the opening on ${side}`).toBe(true);
                }
            }
        expect(spouts.length).toBeGreaterThan(5);
    });
});
