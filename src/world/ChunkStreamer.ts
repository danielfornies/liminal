import type { Layers, Object3D, Scene } from 'three';
import {
    type BuiltChunk,
    buildChunk,
    casterLayer,
    type DrawnChunk,
    disposeChunk,
    drawChunk,
    drawStatue,
    materialsOf,
} from '../construction/buildChunk';
import type { Drawing, DrawRequest } from '../construction/chunkWorker';
import type { DrawnMesh } from '../construction/merge';
import type { BeastDraw } from '../construction/props/beastPieces';
import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { DreamerState } from '../construction/props/dreamer/slips';
import { drawHuntingBeast } from '../construction/props/huntingBeast';
import { worldRulesOf } from '../design/journey';
import type { OddityId, OddityOptions } from '../design/oddities';
import { worldConfig } from '../design/worldConfig';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { lightColor, lightLevel } from '../shared/lightBehavior';
import { spareCores, type Tenure, WorkerPool } from '../shared/WorkerPool';
import type { BeastStone, ChunkInfo } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import { type ChunkCoordinates, type Holding, sides } from '../types/world';
import { chunkAt, chunkKey, chunksBetween, metersToChunk, neighborOf } from './chunkKeys';
import type { HungDoor } from './DoorSystem';
import type { PlanAhead } from './PlanAhead';
import { chunksInSight } from './sightLines';
import type { WorldLayout } from './WorldLayout';

export type LoadedChunk = BuiltChunk & { coordinates: ChunkCoordinates };

/**
 * A chunk this many metres off is needed now: it is built before its textures are baked, and shown before its shaders are
 * compiled, which may freeze the picture. The fastest run covers it in over two seconds.
 */
const urgentMeters = 5;

/** Takes a chunk's `group` out of all that is drawn. Returns what puts it back. */
const hide = (group: Object3D) => {
    group.visible = false;
    return () => {
        group.visible = true;
    };
};

/** Takes a chunk's `group` out of the view, but not out of the sun's shadows. Returns what puts it back. */
const leaveToTheSun = (group: Object3D) => {
    const moved: { layers: Layers; mask: number }[] = [];
    group.traverseVisible(({ layers, castShadow }) => {
        moved.push({ layers, mask: layers.mask });
        if (castShadow) layers.set(casterLayer);
        else layers.disableAll();
    });
    return () => {
        for (const { layers, mask } of moved) layers.mask = mask;
    };
};

/** How far round a chunk, in chunks, the others must stand before someone is put down in it. */
const settledRadius = 1.5;

/**
 * Keeps the chunks around the player built, nearest first, within a per-frame time budget. Workers lay out
 * and draw each chunk, so a heavy room never stalls a frame; the page only turns the drawing into meshes.
 * A chunk the player may step into before a worker is done is drawn in place, and so is every chunk when
 * the budget is unlimited, or where there are no workers.
 *
 * A chunk whose textures are still baking is held back until they are, its stand-in showing meanwhile,
 * unless it lies so near that the player may step into it. Once built, it stays out of the scene until its
 * shaders are compiled (`warm`), so it never freezes the frame it first appears in.
 */
export class ChunkStreamer {
    private readonly loaded = new Map<string, LoadedChunk>();
    /** Chunks drawn and waiting to be built, on their textures or on the budget, by chunk key. */
    private readonly held = new Map<string, DrawnChunk>();
    /** Chunks built and compiling their shaders, out of the scene until they are ready, by chunk key. */
    private readonly warming = new Map<string, LoadedChunk>();
    /** Chunks a worker is drawing, by chunk key, with the request whose answer is still wanted. */
    private readonly drawing = new Map<string, number>();
    private readonly drawers: WorkerPool<DrawRequest, Drawing>;
    private requests = 0;
    private pending: ChunkCoordinates[] = [];
    /** Where the player was at the last update. */
    private position: Vec2 = [0, 0];
    /** Counts every chunk built or taken down, so others can tell when the scene changed. */
    private builds = 0;

    constructor(
        private readonly scene: Scene,
        private readonly layout: WorldLayout,
        private readonly library: MaterialLibrary,
        /** Geometry detail for curved surfaces, from the quality preset. */
        private readonly detail: number,
        /** The most workers that draw chunks at once, where there are cores to spare, and how long each stays. */
        { chunks, tenure }: { chunks: number; tenure?: Tenure },
        /** An oddity to let into every room, to look at it; otherwise they come by chance. */
        private readonly oddity?: OddityId,
        /**
         * Compiles the shaders of a built chunk before it is shown, unless it is no longer `wanted` when its
         * turn comes, the one the fewest metres `away` first; without it, a chunk is shown at once.
         */
        private readonly warm?: (group: Object3D, wanted: () => boolean, away: () => number) => Promise<void>,
        /** Hears of every chunk shown and taken down, and how many metres from the player. */
        private readonly onStroke?: (metres: number) => void,
        /** Plans the chunks the workers draw, where there is a worker for that too. */
        private readonly plans?: PlanAhead,
    ) {
        this.drawers = new WorkerPool(
            () => new Worker(new URL('../construction/chunkWorker.ts', import.meta.url), { type: 'module' }),
            spareCores(chunks),
            tenure,
        );
    }

    /** Stops the workers drawing chunks, for a world left behind. */
    dispose(): void {
        this.drawers.terminate();
    }

    /** Has a worker carve the statue of the dreamer in `pose` and `state`, between two chunks. */
    async carveStatue(pose: DreamerPose, state?: DreamerState): Promise<DrawnMesh> {
        if (!this.drawers.size) return drawStatue(pose, this.detail, state);

        const drawing = await this.drawers.run({ kind: 'statue', pose, state, detail: this.detail });
        if (drawing.kind !== 'statue') throw new Error('A worker drew a chunk where the statue was asked for');
        return drawing.statue;
    }

    /** Has a worker carve a beast that hunts from `stone`, in pieces, between two chunks. */
    async carveBeast(stone: BeastStone): Promise<BeastDraw[]> {
        if (!this.drawers.size) return drawHuntingBeast(stone);

        const drawing = await this.drawers.run({ kind: 'beast', stone });
        if (drawing.kind !== 'beast') throw new Error('A worker drew something else where a beast was asked for');
        return drawing.beast;
    }

    get pendingCount(): number {
        return this.pending.length;
    }

    get version(): number {
        return this.builds;
    }

    /**
     * Draws only the chunks with any part of them within `sight` metres of a point on the floor plane, and from under the
     * sea, where `sight` ends, only those the sea reaches: the others' surfaces know nothing of the water between.
     */
    showWithin(position: Vec2, sight: number): void {
        for (const { coordinates, group, bySea } of this.loaded.values()) {
            const beside = metersToChunk(position, coordinates);
            // One already drawn is kept a metre longer, so none comes and goes as the swell rocks the eye.
            const seen = (bySea || sight === Number.POSITIVE_INFINITY) && beside <= sight + (group.visible ? 1 : 0);
            // Come into sight again, it is as if it were just built to whatever was drawn without it.
            if (seen && !group.visible) this.builds++;
            group.visible = seen;
        }
    }

    /** The keys of the chunks some part of which might be seen from `eye`. */
    inSight(eye: Vec3): ReadonlySet<string> {
        return chunksInSight({ eye, wallsOf: (key) => this.loaded.get(key)?.walls });
    }

    /**
     * Calls `draw` with every chunk but those `seen` left out of the view, for as long as it takes. Nothing drawn from
     * anywhere else, such as a mirror, may be drawn meanwhile, but for the sun's shadows. Where those are due
     * (`isShadowed`), what is left out still throws them.
     */
    drawOnly(seen: ReadonlySet<string>, isShadowed: boolean, draw: () => void): void {
        const left = [...this.loaded].flatMap(([key, { group }]) => (group.visible && !seen.has(key) ? [group] : []));
        const putBack = left.map(isShadowed ? leaveToTheSun : hide);
        draw();
        for (const put of putBack) put();
    }

    get chunks(): IterableIterator<LoadedChunk> {
        return this.loaded.values();
    }

    /**
     * Somewhere else the player is about to be all at once, whose chunks the workers draw and keep meanwhile: the far end
     * of a lock. Undefined where the only way on is on foot.
     */
    ahead?: ChunkCoordinates;

    /**
     * Queues what came into range, unloads what fell out, asks the workers for what is not drawn, and builds
     * what is until the budget runs out. What lies {@link ahead} comes last.
     */
    update(position: Vec2, budgetMilliseconds: number): void {
        this.position = position;
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const radius = worldConfig.loadRadius;
        const centers = this.ahead ? [center, this.ahead] : [center];
        this.pending = centers.flatMap((each) => this.missingRound(each));
        for (const [key, { coordinates }] of this.loaded) {
            const isFar = centers.every((each) => chunksBetween(each, coordinates) > radius + 1.5);
            if (isFar || this.layout.isGone(coordinates)) this.unload(key);
        }
        const inPlace = !Number.isFinite(budgetMilliseconds) || !this.drawers.size;
        const deadline = performance.now() + budgetMilliseconds;
        for (const coordinates of this.pending) {
            if (performance.now() > deadline) break;

            this.advance(coordinates, inPlace);
        }
        this.pending = this.pending.filter((coordinates) => !this.loaded.has(chunkKey(coordinates)));
        const wanted = new Set(this.pending.map(chunkKey));
        for (const key of this.held.keys()) if (!wanted.has(key)) this.held.delete(key);
        for (const key of this.warming.keys()) if (!wanted.has(key)) this.dropWarming(key);
    }

    /**
     * Before the world is shown: draws every chunk in range, and builds those that may be seen from any of `eyes` or walked
     * into at once, asking for their textures first and building them where they are baked. Those further off, out of
     * sight, come as they do on any walk. Called again once the textures are there.
     */
    surround(position: Vec2, eyes: readonly Vec3[]): void {
        this.position = position;
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        this.pending = this.missingRound(center);
        for (const coordinates of this.pending) {
            const key = chunkKey(coordinates);
            if (!this.held.has(key)) this.held.set(key, this.drawNow(coordinates));
        }
        const wallsOf = (key: string) => (this.loaded.get(key) ?? this.held.get(key)?.contents)?.walls;
        const seen = new Set(eyes.flatMap((eye) => [...chunksInSight({ eye, wallsOf })]));
        const isNeeded = (coordinates: ChunkCoordinates) =>
            chunksBetween(coordinates, center) <= settledRadius || seen.has(chunkKey(coordinates));
        for (const coordinates of this.pending) {
            const drawn = this.held.get(chunkKey(coordinates));
            if (isNeeded(coordinates)) this.advance(coordinates, true);
            else if (drawn) this.library.prepareAfar(materialsOf(drawn));
        }
        this.pending = this.pending.filter((coordinates) => !this.loaded.has(chunkKey(coordinates)));
    }

    /** The chunks in range of `center` that are not loaded, nearest first. */
    private missingRound(center: ChunkCoordinates): ChunkCoordinates[] {
        const radius = worldConfig.loadRadius;
        const missing: { coordinates: ChunkCoordinates; away: number }[] = [];
        for (let dx = -radius; dx <= radius; dx++)
            for (let dz = -radius; dz <= radius; dz++) {
                const coordinates = { x: center.x + dx, z: center.z + dz };
                const away = Math.hypot(dx, dz);
                if (away > radius + 0.5 || this.loaded.has(chunkKey(coordinates))) continue;
                if (!this.layout.isGone(coordinates)) missing.push({ coordinates, away });
            }
        return missing.sort((a, b) => a.away - b.away).map(({ coordinates }) => coordinates);
    }

    /** The loaded chunk, building it now if needed. */
    ensure(coordinates: ChunkCoordinates): LoadedChunk {
        const key = chunkKey(coordinates);
        const warming = this.warming.get(key);
        return (
            this.loaded.get(key) ??
            (warming && this.show(key, warming)) ??
            this.load(coordinates, this.held.get(key) ?? this.drawNow(coordinates))
        );
    }

    /** Whether a chunk and all those that touch it are loaded. */
    isBuiltRound(center: ChunkCoordinates): boolean {
        return this.missingRound(center).every((chunk) => chunksBetween(chunk, center) > settledRadius);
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
            this.dropWarming(key);
            if (!this.loaded.has(key)) continue;

            this.unload(key);
            this.load(target, this.drawNow(target));
        }
    }

    /** Takes down every loaded chunk that `isGone` says has changed, to be built again as it is wanted. */
    takeDown(isGone: (coordinates: ChunkCoordinates) => boolean): void {
        for (const { coordinates } of [...this.loaded.values()]) {
            if (!isGone(coordinates)) continue;

            const key = chunkKey(coordinates);
            this.held.delete(key);
            this.drawing.delete(key);
            this.dropWarming(key);
            this.unload(key);
        }
    }

    /** Lets go of whatever held for less than `seconds` once the great wave had set out (`design/shoreGives.ts`): true if anything went. */
    giveWay(seconds: number): boolean {
        const stands = ({ holds }: Holding) => holds === undefined || holds > seconds;
        const giving = [...this.loaded.values()].filter(
            ({ colliders, floorRegions }) => !colliders.every(stands) || !floorRegions.every(stands),
        );
        for (const chunk of giving) {
            chunk.colliders = chunk.colliders.filter(stands);
            chunk.floorRegions = chunk.floorRegions.filter(stands);
        }
        return giving.length > 0;
    }

    /** Steps every animated light surface to `seconds`, in step with the point lights of its fixture. */
    animate(seconds: number): void {
        for (const chunk of this.loaded.values()) {
            for (const { behavior, seed, color, apply } of chunk.animatedGlows) {
                apply(lightLevel(behavior, seconds, seed), lightColor(behavior, color, seconds, seed));
            }
        }
    }

    /**
     * Takes a pending chunk one step on: asks for its drawing, holds it back for its textures, or builds it.
     * Where the player is about to step into it, or `inPlace`, it is drawn here rather than waited for, and shown
     * before its shaders are ready.
     */
    private advance(coordinates: ChunkCoordinates, inPlace: boolean): void {
        const key = chunkKey(coordinates);
        const urgent = metersToChunk(this.position, coordinates) <= urgentMeters;
        const warming = this.warming.get(key);
        if (warming) {
            if (urgent || inPlace) this.show(key, warming);
            return;
        }
        const drawn = this.held.get(key) ?? (inPlace || urgent ? this.drawNow(coordinates) : undefined);
        if (!drawn) this.askDrawers(coordinates);
        else if (urgent || this.library.prepare(materialsOf(drawn))) this.load(coordinates, drawn, !urgent && !inPlace);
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
        if (this.drawing.has(key) || this.drawing.size >= this.mostAtOnce) return;

        const request = this.requests++;
        this.drawing.set(key, request);
        const current = () => this.drawing.get(key) === request;
        const draw = (info: ChunkInfo) =>
            this.drawers.run({
                kind: 'chunk',
                info,
                rules: worldRulesOf(info.worldSeed),
                detail: this.detail,
                oddities: this.oddities,
            });
        const drawn = this.plans?.isThere
            ? this.plans.room(coordinates).then((info) => (info && current() ? draw(info) : undefined))
            : draw(this.layout.commitInfo(coordinates));
        drawn.then(
            (drawing) => {
                if (!current()) return;

                // Planned in vain, as the plan changed meanwhile, it is asked for again.
                this.drawing.delete(key);
                if (drawing?.kind === 'chunk' && !this.loaded.has(key)) this.held.set(key, drawing.chunk);
            },
            (error: Error) => {
                if (!current()) return;

                console.error(`A worker failed to draw ${key}; drawing it in place`, error);
                this.held.set(key, this.drawNow(coordinates));
            },
        );
    }

    /** How many chunks are asked for at once: one waiting for each at work, and another to plan meanwhile. */
    private get mostAtOnce(): number {
        return this.drawers.size * 2 + (this.plans?.isThere ? 1 : 0);
    }

    /** Builds the chunk, and shows it at once, or once its shaders are warm when `warmFirst`. */
    private load(coordinates: ChunkCoordinates, drawn: DrawnChunk, warmFirst = false): LoadedChunk {
        const key = chunkKey(coordinates);
        this.held.delete(key);
        const chunk = { ...buildChunk(drawn, this.library), coordinates };
        if (!warmFirst || !this.warm) return this.show(key, chunk);

        this.warming.set(key, chunk);
        const wanted = () => this.warming.get(key) === chunk;
        void this.warm(chunk.group, wanted, () => metersToChunk(this.position, coordinates)).then(() => {
            if (wanted()) this.show(key, chunk);
        });
        return chunk;
    }

    private show(key: string, chunk: LoadedChunk): LoadedChunk {
        this.warming.delete(key);
        this.loaded.set(key, chunk);
        this.scene.add(chunk.group);
        this.builds++;
        this.onStroke?.(metersToChunk(this.position, chunk.coordinates));
        return chunk;
    }

    private dropWarming(key: string): void {
        const chunk = this.warming.get(key);
        if (!chunk) return;

        this.warming.delete(key);
        disposeChunk(chunk);
    }

    private unload(key: string): void {
        const chunk = this.loaded.get(key);
        if (!chunk) return;

        this.scene.remove(chunk.group);
        disposeChunk(chunk);
        this.loaded.delete(key);
        this.builds++;
        this.onStroke?.(metersToChunk(this.position, chunk.coordinates));
    }
}
