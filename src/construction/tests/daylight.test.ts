import { describe, expect, it } from 'vitest';
import { ceilingLightGrid } from '../../design/archetypes/recipes';
import { rectOf } from '../../shared/rect';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addBacklitCeiling, letDaylightIn } from '../elements/backlit';

const officeRoom = () => {
    const layout = new WorldLayout(5, emptySave(), { zone: 'office' });
    return new ChunkContext(layout.commitInfo({ x: 3, z: 3 }));
};

const lamps = (context: ChunkContext) => context.contents().fixtures.filter((fixture) => !fixture.fill).length;

const grid = { kind: 'troffer', spacing: 2.4, axis: 'x', odds: { flickering: 0, dead: 0 } } as const;

describe('daylight', () => {
    it('leaves most lamps off under a luminous ceiling', () => {
        const dark = officeRoom();
        ceilingLightGrid(dark, grid);
        const daylit = officeRoom();
        addBacklitCeiling(daylit, rectOf(1, 1, 15, 15), daylit.ceilingHeight);
        ceilingLightGrid(daylit, grid);
        expect(lamps(daylit)).toBeLessThan(lamps(dark) * 0.4);
        expect(daylit.daylitAt([8, 8])).toBe(1);
    });

    it('lets the day in through solid walls only, lighting the floor in front of them', () => {
        const context = officeRoom();
        const panes = letDaylightIn(context, context.random, { walls: 4, layout: 'tall' });
        const solid = (['n', 'e', 's', 'w'] as const).filter((side) => context.info.edges[side].shape.kind !== 'open');
        if (solid.length) expect(panes).toBeGreaterThan(0);
        const fills = context.contents().fixtures.filter((fixture) => fixture.fill);
        expect(fills.length).toBeGreaterThanOrEqual(panes);
    });
});
