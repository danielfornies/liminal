import { archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';

/** A room with nothing built in it yet, for a test to build one thing in. */
export const emptyRoom = (): ChunkContext => {
    const layout = new WorldLayout(5, emptySave(), { zone: archetypes.pillarHall.zone, archetype: 'pillarHall' });
    return new ChunkContext(layout.commitInfo({ x: 2, z: 3 }));
};
