import { describe, expect, test } from 'vitest';
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { worldConfig } from '../../design/worldConfig';
import { rectEncloses } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { buildShell } from '../shell';

const { chunkSize: size } = worldConfig;
const rooms = [
    'cavern',
    'caveCrawlway',
    'chasm',
    'moltenWay',
    'hotSqueeze',
    'infernoHall',
] as const satisfies ArchetypeId[];

const built = (id: ArchetypeId, layout: WorldLayout, x: number, z: number): ChunkContext => {
    const context = new ChunkContext(layout.commitInfo({ x, z }));
    archetypes[id].build(context);
    buildShell(context);
    return context;
};

const worldOf = (id: ArchetypeId, seed: number) =>
    new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });

describe.each(rooms)('the floor of a %s', (id) => {
    test('is never level for long, and never a step too high to walk', () => {
        const context = built(id, worldOf(id, 5), 2, 3);
        const row = Array.from({ length: 65 }, (_, index) => (index * size) / 64);
        const heights = row.map((z) => row.map((x) => context.groundHeight([x, z])));
        const isFloor = (point: Vec2) => !context.floorHoles.some((hole) => rectEncloses(hole, point));
        const all = heights.flatMap((line, z) => line.filter((_, x) => isFloor([row[x], row[z]])));
        const mean = all.reduce((sum, height) => sum + height, 0) / all.length;
        const spread = Math.sqrt(all.reduce((sum, height) => sum + (height - mean) ** 2, 0) / all.length);
        expect(spread).toBeGreaterThan(0.05);
        for (const line of heights)
            for (const [index, height] of line.slice(1).entries())
                expect(Math.abs(height - line[index])).toBeLessThan(worldConfig.maximumStep);
    });

    test('runs on over an open edge into the next, and is level in a doorway', () => {
        for (const seed of [3, 41]) {
            const layout = worldOf(id, seed);
            const [here, next] = [built(id, layout, 2, 3), built(id, layout, 3, 3)];
            if (Math.abs(here.info.edges.e.rise) < 0.01)
                for (let z = 0; z <= size; z += 0.5)
                    expect(here.groundHeight([size, z])).toBeCloseTo(next.groundHeight([0, z]), 5);
            for (const side of sides) {
                const { shape, level } = here.info.edges[side];
                if (shape.kind !== 'door' || Math.abs(level) > 0.05) continue;

                const middle = (shape.start + shape.end) / 2;
                const inside: Record<typeof side, Vec2> = {
                    n: [middle, 0.5],
                    s: [middle, size - 0.5],
                    w: [0.5, middle],
                    e: [size - 0.5, middle],
                };
                expect(here.groundHeight(inside[side])).toBeCloseTo(0);
            }
        }
    });
});
