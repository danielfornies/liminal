import { worldConfig } from '../../design/worldConfig';
import type { Side } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { buildWalkGraph, flood, isEntered, openingCells } from '../walkGraph';

describe('the spirals of a hall', () => {
    test.each([4.5, 9])('are climbed %f metres upright, all the way under their own landing', (level) => {
        const raised: Side = 'n';
        let climbed = 0;
        for (const seed of [3, 41, 977, 202, 3333]) {
            const layout = new WorldLayout(seed, emptySave(), { zone: 'service', archetype: 'spiralHall' });
            for (let index = 0; index < 5; index++) {
                const info = layout.commitInfo({ x: 3 + index * 2, z: -5 });
                const shape = { kind: 'door', start: 7, end: 9 } as const;
                const edges = {
                    ...info.edges,
                    [raised]: { ...info.edges[raised], shape, level, rise: level },
                    s: { ...info.edges.s, shape, level: 0, rise: 0 },
                };
                const context = assembleChunk({ ...info, edges });
                const reaches = (bodyHeight: number): boolean => {
                    const graph = buildWalkGraph(context, bodyHeight);
                    const openings = openingCells(context, graph);
                    const from = openings.find(({ side }) => side === 's');
                    const to = openings.find(({ side }) => side === raised);
                    return !!from && !!to && isEntered(graph, flood(graph, from.cells), to.cells);
                };
                if (!reaches(worldConfig.crouch.bodyHeight)) continue;

                climbed++;
                expect({ seed, index, upright: reaches(worldConfig.bodyHeight + 0.05) }).toEqual({
                    seed,
                    index,
                    upright: true,
                });
            }
        }
        expect(climbed).toBeGreaterThan(10);
    });
});
