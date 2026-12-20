import type { Scene } from 'three';
import {
    type BuiltChunk,
    buildChunk,
    type DrawnChunk,
    disposeChunk,
    drawChunk,
    materialsOf,
} from '../construction/buildChunk';
import type { DrawRequest } from '../construction/chunkWorker';
import type { OddityId, OddityOptions } from '../design/oddities';
import { worldConfig } from '../design/worldConfig';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { lightColor, lightLevel } from '../shared/lightBehavior';
import { spareCores, WorkerPool } from '../shared/WorkerPool';
import type { Vec2 } from '../types/geometry';
import { type ChunkCoordinates, sides } from '../types/world';
import { chunkAt, chunkKey, neighborOf } from './chunkKeys';
import type { HungDoor } from './DoorSystem';
import type { WorldLayout } from './WorldLayout';

export type LoadedChunk = BuiltChunk & { coordinates: ChunkCoordinates };

/** Chunks within this many chunks of the player's are built at once, before their textures are baked. */
const urgentRadius = 1.5;

/**
 * Keeps the chunks around the player built, nearest first, within a per-frame time budget. Workers lay out
 * and draw each chunk, so a heavy room never stalls a frame; the page only turns the drawing into meshes.
 * A chunk the player may step into before a worker is done is drawn in place, and so is every chunk when
 * the budget is unlimited, or where there are no workers.
 *
 * A chunk whose textures are still baking is held back until they are, its stand-in showing meanwhile,
 * unless it lies so near that the player may step into it.
 */
export class ChunkStreamer {
    private readonly loaded = new Map<string, LoadedChunk>();
    /** Chunks drawn and waiting to be built, on their textures or on the budget, by chunk key. */
    private readonly held = new Map<string, DrawnChunk>();
    /** Chunks a worker is drawing, by chunk key, with the request whose answer is still wanted. */
    private readonly drawing = new Map<string, number>();
    private readonly drawers = new WorkerPool<DrawRequest, DrawnChunk>(
        () => new Worker(new URL('../construction/chunkWorker.ts', import.meta.url), { type: 'module' }),
        spareCores(3),
    );
    private requests = 0;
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

    /**
     * Queues what came into range, unloads what fell out, asks the workers for what is not drawn, and builds
     * what is until the budget runs out.
     */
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
        const inPlace = !Number.isFinite(budgetMilliseconds) || !this.drawers.size;
        const deadline = performance.now() + budgetMilliseconds;
        for (const coordinates of this.pending) {
            if (performance.now() > deadline) break;

            this.advance(coordinates, center, inPlace);
        }
        this.pending = this.pending.filter((coordinates) => !this.loaded.has(chunkKey(coordinates)));
        const wanted = new Set(this.pending.map(chunkKey));
        for (const key of this.held.keys()) if (!wanted.has(key)) this.held.delete(key);
    }

    /** The loaded chunk, building it now if needed. */
    ensure(coordinates: ChunkCoordinates): LoadedChunk {
        return (
            this.loaded.get(chunkKey(coordinates)) ??
            this.load(coordinates, this.held.get(chunkKey(coordinates)) ?? this.drawNow(coordinates))
        );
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
            this.held.delete(key);
            this.drawing.delete(key);
            if (!this.loaded.has(key)) continue;

            this.unload(key);
            this.load(target, this.drawNow(target));
        }
    }

    rebuildAll(): void {
        this.held.clear();
        this.drawing.clear();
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

    /**
     * Takes a pending chunk one step on: asks for its drawing, holds it back for its textures, or builds it.
     * Near `center`, or `inPlace`, it is drawn here rather than waited for.
     */
    private advance(coordinates: ChunkCoordinates, center: ChunkCoordinates, inPlace: boolean): void {
        const key = chunkKey(coordinates);
        const urgent = Math.hypot(coordinates.x - center.x, coordinates.z - center.z) <= urgentRadius;
        const drawn = this.held.get(key) ?? (inPlace || urgent ? this.drawNow(coordinates) : undefined);
        if (!drawn) this.askDrawers(coordinates);
        else if (urgent || this.library.prepare(materialsOf(drawn))) this.load(coordinates, drawn);
        else this.held.set(key, drawn);
    }

    private get oddities(): OddityOptions {
        return { always: !!this.oddity, only: this.oddity };
    }

    /** Draws the chunk here and now, setting aside whatever a worker may still answer for it. */
    private drawNow(coordinates: ChunkCoordinates): DrawnChunk {
        this.drawing.delete(chunkKey(coordinates));
        return drawChunk(this.layout.commitInfo(coordinates), this.detail, this.oddities);
    }

    /**
     * Asks a worker to draw the chunk, unless one is already at it or the workers have enough to do. Its
     * drawing is held for building once it comes, if nothing has drawn or rebuilt the chunk meanwhile.
     */
    private askDrawers(coordinates: ChunkCoordinates): void {
        const key = chunkKey(coordinates);
        if (this.drawing.has(key) || this.drawing.size >= this.drawers.size * 2) return;

        const request = this.requests++;
        this.drawing.set(key, request);
        const info = this.layout.commitInfo(coordinates);
        const current = () => this.drawing.get(key) === request;
        this.drawers.run({ info, detail: this.detail, oddities: this.oddities }).then(
            (drawn) => {
                if (!current()) return;

                this.drawing.delete(key);
                if (!this.loaded.has(key)) this.held.set(key, drawn);
            },
            (error: Error) => {
                if (!current()) return;

                console.error(`A worker failed to draw ${key}; drawing it in place`, error);
                this.held.set(key, this.drawNow(coordinates));
            },
        );
    }

    private load(coordinates: ChunkCoordinates, drawn: DrawnChunk): LoadedChunk {
        const key = chunkKey(coordinates);
        this.held.delete(key);
        const chunk = { ...buildChunk(drawn, this.library), coordinates };
        this.loaded.set(key, chunk);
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
