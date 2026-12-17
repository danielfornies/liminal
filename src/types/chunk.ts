import type {
    ChunkCoordinates,
    ChunkRecord,
    Collider,
    EdgeShape,
    FloorRegion,
    LightFixture,
    Side,
    Spawn,
} from './world';
import type { ZoneDefinition } from './zones';

/** One side of a chunk as its builder sees it: what the edge is and what lies beyond. */
export type ChunkEdge = { key: string; shape: EdgeShape; neighbor: ChunkRecord };

/** Everything a builder needs to know about the chunk it builds. */
export type ChunkInfo = {
    coordinates: ChunkCoordinates;
    record: ChunkRecord;
    zone: ZoneDefinition;
    edges: Record<Side, ChunkEdge>;
    worldSeed: number;
};

/** What a built chunk tells the simulation, in world coordinates. */
export type ChunkContents = {
    colliders: Collider[];
    floorRegions: FloorRegion[];
    fixtures: LightFixture[];
    spawn?: Spawn;
};
