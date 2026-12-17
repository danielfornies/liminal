import type { ArchetypeId } from '../design/archetypes';
import type { Rect, Vec2, Vec3 } from './geometry';

export const sides = ['n', 'e', 's', 'w'] as const;
/** A chunk side: `n` faces -z, `s` faces +z, `w` faces -x, `e` faces +x. */
export type Side = (typeof sides)[number];

export const oppositeSide = { n: 's', s: 'n', e: 'w', w: 'e' } as const satisfies Record<Side, Side>;

export const zoneIds = ['spa', 'service', 'office'] as const;
export type ZoneId = (typeof zoneIds)[number];

export const edgeKinds = ['wall', 'door', 'wide', 'open'] as const;
export type EdgeKind = (typeof edgeKinds)[number];

/** What separates two neighbouring chunks. A span runs in metres along the edge, from its lower coordinate. */
export type EdgeShape = { kind: 'wall' } | { kind: 'open' } | { kind: 'door' | 'wide'; start: number; end: number };

/** Integer chunk coordinates; chunk `(x, z)` covers `[x, x + 1) × [z, z + 1)` chunk sizes. */
export type ChunkCoordinates = { x: number; z: number };

/** Every decision that defines a chunk. Frozen into the save the first time the chunk is built. */
export type ChunkRecord = { zone: ZoneId; archetype: ArchetypeId; variant: number };

export type FootstepSurface = 'tile' | 'carpet' | 'water';

export type Collider = ({ shape: 'box' } & Rect) | { shape: 'circle'; center: Vec2; radius: number };

/** A patch of floor at a height other than 0, such as a pool basin or one of its steps. */
export type FloorRegion = Rect & { height: number; water: boolean };

export type LightFixture = { position: Vec3; color: number; candela: number; flickers: boolean };

export type Spawn = { position: Vec2; yaw: number };
