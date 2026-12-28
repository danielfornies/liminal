import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { worldConfig } from '../../design/worldConfig';
import { typedKeys } from '../../shared/objects';
import { edgeKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { buildWalkGraph, cellMeters } from '../walkGraph';

const canyons: ArchetypeId[] = typedKeys(archetypes).filter(
    (id) => archetypes[id].zone === 'canyon' && (archetypes[id].weight ?? 0) > 0,
);

/** Where along its east or west side a canyon room lets a body stand, a pace in from the border. */
const mouth = (layout: WorldLayout, at: { x: number; z: number }, side: 'e' | 'w'): Set<number> => {
    const graph = buildWalkGraph(assembleChunk(layout.commitInfo(at)), worldConfig.bodyHeight);
    const column = side === 'e' ? graph.count - 1 : 0;
    return new Set(
        Array.from({ length: graph.count }, (_, row) => row).filter((row) =>
            graph.surfaces[row * graph.count + column].some(({ free }) => free),
        ),
    );
};

test.each(canyons)('the slots of two canyons meet where nothing stands between them: %s', (archetype) => {
    let met = 0;
    for (let seed = 1; seed < 40 && met < 2; seed++) {
        const layout = new WorldLayout(seed, emptySave(), { zone: 'canyon', archetype });
        for (let x = 2; x < 12 && met < 2; x++) {
            const [here, there] = [
                { x, z: -5 },
                { x: x + 1, z: -5 },
            ];
            if (layout.edge(edgeKey(here, 'e')).kind !== 'open') continue;

            met++;
            const beyond = mouth(layout, there, 'w');
            const shared = [...mouth(layout, here, 'e')].filter((row) => beyond.has(row));
            expect(shared.length * cellMeters, `seed ${seed} at ${x}`).toBeGreaterThan(0.6);
        }
    }
    expect(met).toBeGreaterThan(0);
});
