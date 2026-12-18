import type { MaterialKey } from '../materials/materialCatalog';
import type { Door } from './doors';
import type { Rect, Vec2 } from './geometry';
import type {
    ChunkCoordinates,
    ChunkRecord,
    Collider,
    EdgeShape,
    FloorRegion,
    LightFixture,
    Rail,
    Seat,
    Side,
    Spawn,
} from './world';
import type { ZoneDefinition } from './zones';

/** One side of a chunk as its builder sees it: what the edge is and what lies beyond. */
export type ChunkEdge = { key: string; shape: EdgeShape; neighbor: ChunkRecord };

/** Height of rolling ground at the chunk's corners, in metres: `[x0z0, x1z0, x0z1, x1z1]`. */
export type CornerAmplitudes = [number, number, number, number];

/** Everything a builder needs to know about the chunk it builds. */
export type ChunkInfo = {
    coordinates: ChunkCoordinates;
    record: ChunkRecord;
    zone: ZoneDefinition;
    edges: Record<Side, ChunkEdge>;
    /** Shared with the neighbours at each corner, so their ground meets. */
    terrainCorners: CornerAmplitudes;
    worldSeed: number;
    /** Built the same in every world: the room's random stream leaves out the world's seed. */
    sameInEveryWorld?: boolean;
};

/** What a built chunk tells the simulation, in world coordinates. */
export type ChunkContents = {
    colliders: Collider[];
    floorRegions: FloorRegion[];
    fixtures: LightFixture[];
    /** Height of the open ground at a world point inside the chunk; 0 on a flat floor. */
    ground: (position: Vec2) => number;
    spawn?: Spawn;
    /** The way out of the world, if this chunk holds it: reaching within `radius` of `position` ends the game. */
    exit?: ExitPortal;
    /** The hinged doors this chunk hangs: their leaves swing into it, and stop whoever they meet. */
    doors: Door[];
    /** Chairs, benches and loungers nobody sits on, where the player may. */
    seats: Seat[];
    /** Level guards along edges, such as a balcony's railing, that the player may lean on. */
    rails: Rail[];
};

export type ExitPortal = { position: Vec2; radius: number };

/**
 * A beam of light slanting down through the air: the chunk-local `rect` at height `top`, sliding by
 * `shear` metres for every metre it falls, down to `bottom`.
 */
export type Beam = { rect: Rect; top: number; bottom: number; shear: Vec2; material: MaterialKey };
