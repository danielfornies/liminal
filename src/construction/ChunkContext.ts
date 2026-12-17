import { worldConfig } from '../design/worldConfig';
import { hash, SeededRandom } from '../shared/random';
import { offsetRect } from '../shared/rect';
import type { ChunkContents, ChunkInfo } from '../types/chunk';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../types/geometry';
import type { Collider, FloorRegion, LightFixture, Spawn } from '../types/world';
import { MeshBatcher } from './MeshBatcher';
import { Placement } from './Placement';

/**
 * What an archetype builds with: geometry ({@link mesh}), seeded randomness, free-floor bookkeeping
 * and the gameplay data the chunk reports. All coordinates are chunk-local metres in `[0, size]`.
 */
export class ChunkContext {
    readonly size = worldConfig.chunkSize;
    readonly mesh: MeshBatcher;
    readonly random: SeededRandom;
    readonly placement: Placement;
    readonly floorHoles: Rect[] = [];
    readonly ceilingHoles: Rect[] = [];
    private readonly colliders: Collider[] = [];
    private readonly floorRegions: FloorRegion[] = [];
    private readonly fixtures: LightFixture[] = [];
    private spawn?: Spawn;

    constructor(readonly info: ChunkInfo) {
        const { coordinates, record, worldSeed } = info;
        this.mesh = new MeshBatcher(this.origin);
        this.random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.archetype, record.variant));
        this.placement = new Placement(info.edges);
    }

    /** The chunk's corner in world metres. */
    get origin(): Vec2 {
        return [this.info.coordinates.x * this.size, this.info.coordinates.z * this.size];
    }

    get ceilingHeight(): number {
        return this.info.zone.ceilingHeight;
    }

    /** Builds a prop in its own frame; geometry, colliders and lights inside follow it. */
    withFrame(placement: PropPlacement, draw: () => void): void {
        this.mesh.withFrame(placement, draw);
    }

    addBoxCollider(rect: Rect): void {
        this.colliders.push({ shape: 'box', ...this.mesh.toChunkRect(rect) });
    }

    addCircleCollider(center: Vec2, radius: number): void {
        const [x, , z] = this.mesh.toChunk([center[0], 0, center[1]]);
        this.colliders.push({ shape: 'circle', center: [x, z], radius });
    }

    /** Later regions win where they overlap, so add a basin before its steps. */
    addFloorRegion(rect: Rect, height: number, water = false): void {
        this.floorRegions.push({ ...rect, height, water });
    }

    addLight(position: Vec3, light: Omit<LightFixture, 'position'>): void {
        this.fixtures.push({ ...light, position: this.mesh.toChunk(position) });
    }

    setSpawn(position: Vec2, yaw: number): void {
        this.spawn = { position, yaw };
    }

    /** The chunk's gameplay data, moved to world coordinates. */
    contents(): ChunkContents {
        const origin = this.origin;
        const [ox, oz] = origin;
        return {
            colliders: this.colliders.map((collider) =>
                collider.shape === 'box'
                    ? { ...collider, ...offsetRect(collider, origin) }
                    : { ...collider, center: [collider.center[0] + ox, collider.center[1] + oz] },
            ),
            floorRegions: this.floorRegions.map((region) => ({ ...region, ...offsetRect(region, origin) })),
            fixtures: this.fixtures.map((fixture) => ({
                ...fixture,
                position: [fixture.position[0] + ox, fixture.position[1], fixture.position[2] + oz],
            })),
            spawn: this.spawn && {
                position: [this.spawn.position[0] + ox, this.spawn.position[1] + oz],
                yaw: this.spawn.yaw,
            },
        };
    }
}
