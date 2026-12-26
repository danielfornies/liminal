import { archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';

test('lays out the ways between the machines in a room walled on every side', () => {
    const id = 'machineWarren';
    const layout = new WorldLayout(3, emptySave(), { zone: archetypes[id].zone, archetype: id });
    const info = layout.commitInfo({ x: 3, z: -5 });
    const wall = { ...info.edges.n, shape: { kind: 'wall' as const } };
    const context = new ChunkContext({ ...info, edges: { n: wall, s: wall, e: wall, w: wall } }, 1);

    expect(() => archetypes[id].build(context)).not.toThrow();
});
