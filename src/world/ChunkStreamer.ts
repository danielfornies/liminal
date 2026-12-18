import type { Scene } from 'three';
import { type BuiltChunk, buildChunk, disposeChunk } from '../construction/buildChunk';
import type { OddityId } from '../design/oddities';
import { worldConfig } from '../design/worldConfig';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { lightColor, lightLevel } from '../shared/lightBehavior';
import type { Vec2 } from '../types/geometry';
import { type ChunkCoordinates, sides } from '../types/world';
import { chunkAt, chunkKey, neighborOf } from './chunkKeys';
import type { HungDoor } from './DoorSystem';
import type { WorldLayout } from './WorldLayout';

export type LoadedChunk = BuiltChunk & { coordinates: ChunkCoordinates };

/** Keeps the chunks around the player built, nearest first, within a per-frame time budget. */
export class ChunkStreamer {
    private readonly loaded = new Map<string, LoadedChunk>();
    private pending: ChunkCoordinates[] = [];
    /** Counts every chunk built or taken down, so others can tell when the scene changed. */
    private builds = 0;

    constructor(
        private readonly scene: Scene,
        private readonly layout: WorldLayout,
        private readonly library: MaterialLibrary,
        /** Geometry detail for curved surfaces, from the quality preset. */
        private readonly detail = 1,
        /** An oddity to let into every room, to look at it; otherwise they come by chance. */
        private readonly oddity?: OddityId,
    ) {}

    get pendingCount(): number {
        return this.pending.length;
    }

    get version(): number {
        return this.builds;
    }

    get chunks(): IterableIterator<LoadedChunk> {
        return this.loaded.values();
    }

    /** Queues what came into range, unloads what fell out, and builds until the budget runs out. */
    update(position: Vec2, budgetMilliseconds: number): void {
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const radius = worldConfig.loadRadius;
        this.pending = [];
        for (let dx = -radius; dx <= radius; dx++) {
            for (let dz = -radius; dz <= radius; dz++) {
                const coordinates = { x: center.x + dx, z: center.z + dz };
                if (Math.hypot(dx, dz) <= radius + 0.5 && !this.loaded.has(chunkKey(coordinates)))
                    this.pending.push(coordinates);
            }
        }
        this.pending.sort(
            (a, b) => Math.hypot(a.x - center.x, a.z - center.z) - Math.hypot(b.x - center.x, b.z - center.z),
        );
        for (const [key, chunk] of this.loaded) {
            if (Math.hypot(chunk.coordinates.x - center.x, chunk.coordinates.z - center.z) > radius + 1.5)
                this.unload(key);
        }
        const deadline = performance.now() + budgetMilliseconds;
        for (const coordinates of this.pending) {
            if (performance.now() > deadline) break;

            this.load(coordinates);
        }
        this.pending = this.pending.filter((coordinates) => !this.loaded.has(chunkKey(coordinates)));
    }

    /** The loaded chunk, building it now if needed. */
    ensure(coordinates: ChunkCoordinates): LoadedChunk {
        return this.loaded.get(chunkKey(coordinates)) ?? this.load(coordinates);
    }

    /** The loaded chunk at chunk coordinates, if any. */
    chunk(coordinates: ChunkCoordinates): LoadedChunk | undefined {
        return this.loaded.get(chunkKey(coordinates));
    }

    chunkAt(position: Vec2): LoadedChunk | undefined {
        return this.loaded.get(chunkKey(chunkAt(position[0], position[1], worldConfig.chunkSize)));
    }

    /** Loaded chunks in the square of `radius` chunks around a position. */
    around(position: Vec2, radius = 1): LoadedChunk[] {
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const found: LoadedChunk[] = [];
        for (let dx = -radius; dx <= radius; dx++) {
            for (let dz = -radius; dz <= radius; dz++) {
                const chunk = this.loaded.get(chunkKey({ x: center.x + dx, z: center.z + dz }));
                if (chunk) found.push(chunk);
            }
        }
        return found;
    }

    /** Every door in the loaded chunks, with the leaves that turn. */
    *hungDoors(): Generator<HungDoor> {
        for (const chunk of this.loaded.values()) {
            for (const [index, door] of chunk.doors.entries()) yield { door, leaves: chunk.doorLeaves[index] ?? [] };
        }
    }

    /** Rebuilds a chunk after an edit, with its neighbours, whose shared edges may have changed. */
    rebuild(coordinates: ChunkCoordinates): void {
        for (const target of [coordinates, ...sides.map((side) => neighborOf(coordinates, side))]) {
            const key = chunkKey(target);
            if (!this.loaded.has(key)) continue;

            this.unload(key);
            this.load(target);
        }
    }

    rebuildAll(): void {
        for (const key of [...this.loaded.keys()]) this.unload(key);
    }

    /** Steps every animated light surface to `seconds`, in step with the point lights of its fixture. */
    animate(seconds: number): void {
        for (const chunk of this.loaded.values()) {
            for (const { behavior, seed, color, apply } of chunk.animatedMaterials) {
                apply(lightLevel(behavior, seconds, seed), lightColor(behavior, color, seconds, seed));
            }
        }
    }

    private load(coordinates: ChunkCoordinates): LoadedChunk {
        const chunk = {
            ...buildChunk(this.layout.commitInfo(coordinates), this.library, this.detail, {
                always: !!this.oddity,
                only: this.oddity,
            }),
            coordinates,
        };
        this.loaded.set(chunkKey(coordinates), chunk);
        this.scene.add(chunk.group);
        this.builds++;
        return chunk;
    }

    private unload(key: string): void {
        const chunk = this.loaded.get(key);
        if (!chunk) return;

        this.scene.remove(chunk.group);
        disposeChunk(chunk);
        this.loaded.delete(key);
        this.builds++;
    }
}
