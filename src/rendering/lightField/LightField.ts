import {
    Box3,
    type Color,
    Data3DTexture,
    DataTexture,
    LinearFilter,
    RedFormat,
    RepeatWrapping,
    RGBAFormat,
    UnsignedByteType,
    Vector2,
    Vector3,
} from 'three';
import type { Storage3DTexture, WebGPURenderer } from 'three/webgpu';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { type SharedUniforms, valuesOf } from '../../materials/sharedUniforms';
import { joined } from '../../shared/arrays';
import { clamp, smoothstep } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates, Collider } from '../../types/world';
import type { LoadedChunk } from '../../world/ChunkStreamer';
import { AtmosphereGrid, type AtmosphereWorld, channels, vectorLength } from '../atmosphere/atmosphereBlend';
import {
    type BakeSource,
    bakeSteps,
    blockIndex,
    blockLength,
    cellBytes,
    fillNeutral,
    lightFieldConfig,
    lowestLayer,
    patchesNear,
    toFieldFixture,
} from './bake';
import { type CardShare, ComputeBake } from './ComputeBake';
import { buildOccupancy, castsLightShadow } from './occupancy';
import { patchesOf } from './surfaces';

/**
 * What the field reads of the world: the loaded chunks, whether a chunk is open to the sky, the plan its
 * zones' darkness is blended over (see {@link AtmosphereGrid}), and the colour light takes on bouncing off
 * each material, if it bounces at all (`MaterialLibrary.albedo`).
 */
export type LightFieldWorld = {
    chunks: () => Iterable<LoadedChunk>;
    chunk: (coordinates: ChunkCoordinates) => LoadedChunk | undefined;
    isOutdoor: (coordinates: ChunkCoordinates) => boolean;
    plan: AtmosphereWorld;
    albedo: (key: MaterialKey) => Color | undefined;
    /** Hears of a chunk whose light changed at a stroke. */
    onStroke: (chunk: LoadedChunk) => void;
};

type Neighborhood = (LoadedChunk | undefined)[];

/** What a chunk was baked among, where one since taken down is `gone`: to name it would keep all it was built of. */
type BakedAmong = (LoadedChunk | 'gone' | undefined)[];

/** A chunk's bake, a step at a time (see {@link LightField.bake}). */
type Job = { chunk: LoadedChunk; neighbors: Neighborhood; steps: BakeSteps<void> };

/** Work done a step at a time, as many to a frame as there is time for, but for those that are the graphics card's share of one. */
type BakeSteps<Result> = Generator<CardShare | undefined, Result>;

/**
 * The walls spots are shaded by (see `materials/nodes/walls.ts`): a top-down map of what stops light, finer than
 * the field's own so a lamp's pool or the shimmer off a pool stops at the wall of its room. It wraps over
 * the same slots as the field, `cellsPerMetre` texels a metre, each blocked where a wall comes within
 * `radius` of its centre (see `castsLightShadow`).
 */
const occlusionConfig = { cellsPerMetre: 4, radius: 0.15 } as const;

/** How long a chunk's light takes to ease over to a later bake, once more of what is around it is known. */
const easeSeconds = 3;

const offsets = [-1, 0, 1].flatMap((dz) => [-1, 0, 1].map((dx) => [dx, dz] as const));

/** The slot that holds a chunk. */
export const slotOf = (coordinates: ChunkCoordinates): number => {
    const { slots } = lightFieldConfig;
    const wrap = (value: number) => ((value % slots) + slots) % slots;
    return wrap(coordinates.x) + slots * wrap(coordinates.z);
};

/** The first texel of a slot of the field, along x and z. */
const slotCorner = (slot: number): Vec2 => {
    const { slots, cellsPerChunk } = lightFieldConfig;
    return [(slot % slots) * cellsPerChunk, Math.floor(slot / slots) * cellsPerChunk];
};

/** The blended darkness at the centre of each column of a chunk's cells, read from the air of the chunk and its neighbours. */
function* darknessAround(
    plan: AtmosphereWorld,
    coordinates: ChunkCoordinates,
    origin: Vec2,
): Generator<undefined, Float32Array> {
    const grid = new AtmosphereGrid(plan, coordinates, 0);
    const air = new Float32Array(vectorLength);
    const side = lightFieldConfig.cellsPerChunk;
    const darkness = new Float32Array(side * side);
    for (let row = 0; row < side; row++) {
        for (let column = 0; column < side; column++) {
            grid.blendAt(origin[0] + column + 0.5, origin[1] + row + 0.5, air);
            darkness[row * side + column] = air[channels.darkness];
        }
        yield;
    }
    return darkness;
}

/** The texture's layers from top to bottom: those of the light, then those of the way it comes from. */
const textureLayers = lightFieldConfig.heldLayers * 2;

/**
 * A chunk's block of cells as the texture holds it, its layers moved round so that the lowest lies at `first`: the light in
 * the lower half, and the way it comes from in the upper (see `sampleLightField`).
 */
const asHeld = (block: Uint8Array, first: number): Uint8Array => {
    const { cellsPerChunk, layers, heldLayers } = lightFieldConfig;
    const out = new Uint8Array(cellsPerChunk ** 2 * textureLayers * 4);
    for (let z = 0; z < cellsPerChunk; z++)
        for (let held = 0; held < heldLayers; held++) {
            const layer = (held - first + 2 * layers) % layers;
            for (let x = 0; x < cellsPerChunk; x++) {
                const from = blockIndex(x, layer, z);
                const to = (x + cellsPerChunk * (held + textureLayers * z)) * 4;
                out.set(block.subarray(from, from + 4), to);
                out.set(block.subarray(from + 4, from + cellBytes), to + cellsPerChunk * heldLayers * 4);
            }
        }
    return out;
};

const neutralBlock = (): Uint8Array => {
    const block = new Uint8Array(blockLength());
    fillNeutral(block);
    return asHeld(block, 0);
};

const sameNeighbors = (a: BakedAmong, b: Neighborhood): boolean => a.every((chunk, index) => chunk === b[index]);

/** The bake on the GPU, where the renderer draws with WebGPU; WebGL 2 has no compute passes that write textures. */
const computeBakeFor = (renderer: WebGPURenderer): ComputeBake | undefined =>
    'isWebGPUBackend' in renderer.backend ? new ComputeBake(renderer) : undefined;

/**
 * Bakes, chunk by chunk, how the light of every fixture spreads through the rooms around it, walls
 * casting their shadows, into a texture all lit surfaces sample. It makes rooms with working lights
 * bright, rooms without them dark, and lets light spill through doorways. A chunk is baked as soon as it is
 * loaded, by what is loaded around it, and again once all its neighbours are, or at each change of one when
 * the player is near. The later bake eases in, so a room far off never changes its light at a stroke. Bakes run
 * on the GPU where they can (see `ComputeBake.ts`), otherwise on the CPU a few rows a frame. Whatever light comes at a stroke all
 * the same, the view shows slowly (see `Arrivals`).
 */
export class LightField {
    private readonly texture: Data3DTexture | Storage3DTexture;
    private readonly compute?: ComputeBake;
    /** Holds one chunk's cells on the CPU for upload; never itself sent to the GPU. */
    private readonly block: Data3DTexture;
    private readonly slotOwners = new Map<number, LoadedChunk>();
    private readonly baked = new Map<LoadedChunk, BakedAmong>();
    /** How far each chunk baked on the GPU has eased to its latest bake, from 0 to 1. */
    private readonly eased = new Map<LoadedChunk, number>();
    private lastSeconds?: number;
    /** Each chunk's surface patches, worked out once (see `surfaces.ts`). */
    private readonly surfaces = new WeakMap<LoadedChunk, Float32Array>();
    private readonly neutral = neutralBlock();
    private job?: Job;
    private readonly levels: unknown[];
    private readonly occlusion: DataTexture;
    /** Holds one chunk's walls for upload, like `block`. */
    private readonly occlusionBlock: DataTexture;
    private readonly openOcclusion: Uint8Array;
    /** How often the map of walls has changed, for whatever is worked out from it to know when to do so again. */
    wallChanges = 0;

    constructor(
        private readonly renderer: WebGPURenderer,
        shared: SharedUniforms,
        private readonly seed: number,
        private readonly world: LightFieldWorld,
    ) {
        const { slots, cellsPerChunk, lightRange, bottom } = lightFieldConfig;
        const width = slots * cellsPerChunk;
        this.compute = computeBakeFor(renderer);
        this.texture = this.compute?.field ?? this.neutralTexture(width);
        Object.assign(this.texture, {
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            wrapS: RepeatWrapping,
            wrapT: RepeatWrapping,
            wrapR: RepeatWrapping,
            generateMipmaps: false,
        });
        this.block = new Data3DTexture(this.neutral, cellsPerChunk, textureLayers, cellsPerChunk);
        this.block.format = RGBAFormat;
        this.block.type = UnsignedByteType;
        renderer.initTexture(this.texture);
        // The bake writes its texture on the GPU, and so starts it empty: every slot starts neutral.
        if (this.compute) for (let slot = 0; slot < slots * slots; slot++) this.uploadTo(slot, this.neutral);
        shared.u_lightField.value = this.texture;
        this.levels = valuesOf(shared.u_lightFieldLevels);
        shared.u_lightFieldSpan.value.set(width, bottom, lightFieldConfig.layers, lightRange);

        const occlusionSide = worldConfig.chunkSize * occlusionConfig.cellsPerMetre;
        this.openOcclusion = new Uint8Array(occlusionSide * occlusionSide);
        const occlusionWidth = occlusionSide * slots;
        this.occlusion = new DataTexture(
            new Uint8Array(occlusionWidth * occlusionWidth),
            occlusionWidth,
            occlusionWidth,
        );
        Object.assign(this.occlusion, {
            format: RedFormat,
            type: UnsignedByteType,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            wrapS: RepeatWrapping,
            wrapT: RepeatWrapping,
            generateMipmaps: false,
            unpackAlignment: 1,
            needsUpdate: true,
        });
        this.occlusionBlock = new DataTexture(this.openOcclusion, occlusionSide, occlusionSide);
        this.occlusionBlock.format = RedFormat;
        this.occlusionBlock.type = UnsignedByteType;
        this.occlusionBlock.unpackAlignment = 1;
        renderer.initTexture(this.occlusion);
        shared.u_lightOcclusion.value = this.occlusion;
    }

    private neutralTexture(width: number): Data3DTexture {
        const data = new Uint8Array(width * width * textureLayers * 4);
        // The neutral block is the same in every column, so its rows lie one after another over the whole.
        const { cellsPerChunk } = lightFieldConfig;
        for (let layer = 0; layer < textureLayers; layer++) {
            const texel = this.neutral.subarray(layer * cellsPerChunk * 4, layer * cellsPerChunk * 4 + 4);
            for (let z = 0; z < width; z++)
                for (let x = 0; x < width; x++) data.set(texel, (x + width * (layer + textureLayers * z)) * 4);
        }
        const texture = new Data3DTexture(data, width, textureLayers, width);
        Object.assign(texture, { format: RGBAFormat, type: UnsignedByteType, unpackAlignment: 1, needsUpdate: true });
        // Every bake writes straight to the graphics card, so the page need not keep what it began as.
        texture.onUpdate = () => {
            texture.image.data = null;
        };
        return texture;
    }

    /** Whether the light of `chunk` is in the field as it will stay, with all its neighbours known. */
    isSettled(chunk: LoadedChunk): boolean {
        return !!this.baked.get(chunk)?.every(Boolean) && (this.eased.get(chunk) ?? 1) === 1;
    }

    /**
     * Claims texture slots for new chunks and eases the light of others on to the time `seconds`, then bakes
     * the most urgent chunk for up to `budgetMilliseconds`.
     */
    update(focus: Vec2, seconds: number, budgetMilliseconds: number): void {
        this.letGo();
        this.claimSlots();
        this.ease(seconds);
        const deadline = performance.now() + budgetMilliseconds;
        while (performance.now() < deadline) {
            if (!this.job || !this.isCurrent(this.job)) this.job = this.nextJob(focus);
            const job = this.job;
            if (!job) return;

            const step = job.steps.next();
            if (step.done) this.job = undefined;
            else if (step.value === 'card' && Number.isFinite(budgetMilliseconds)) return;
        }
    }

    /**
     * Bakes `chunk` a step at a time, none of them long enough to hold up a frame: the surfaces of each neighbour not yet
     * known, then what the bake reads of them. On the GPU the rest is a share a frame. On the CPU it is the light bouncing off
     * the surfaces, then the chunk's own cells.
     */
    private *bake(chunk: LoadedChunk, neighbors: Neighborhood): BakeSteps<void> {
        for (const neighbor of neighbors) {
            if (!neighbor || this.surfaces.has(neighbor)) continue;

            this.surfaces.set(neighbor, this.surfacesOf(neighbor));
            yield;
        }
        const source = yield* this.sourceOf(chunk, neighbors);
        yield;
        if (!(yield* this.bakeOnCard(chunk, source))) {
            const data = yield* bakeSteps(source);
            this.upload(chunk.coordinates, asHeld(data, lowestLayer(source.floor)));
            this.eased.delete(chunk);
            this.world.onStroke(chunk);
            yield;
        }
        this.uploadOcclusion(chunk, neighbors);
        this.baked.set(chunk, neighbors);
    }

    /** Has the GPU bake `chunk`, answering whether it can. */
    private *bakeOnCard(chunk: LoadedChunk, source: BakeSource): BakeSteps<boolean> {
        const { compute } = this;
        if (!compute) return false;

        const corner = slotCorner(slotOf(chunk.coordinates));
        const isBaked = yield* compute.bake(source, corner, () => smoothstep(0, 1, this.eased.get(chunk) ?? 1));
        if (!isBaked) return false;

        // Light worked out on the GPU eases on from there; the first of a chunk is there in full at once.
        const before = this.eased.get(chunk);
        this.eased.set(chunk, before === undefined ? 1 : 0);
        if (before === undefined) {
            compute.ease(corner, lowestLayer(source.floor), 1);
            this.world.onStroke(chunk);
        }
        yield 'card';
        return true;
    }

    private ease(seconds: number): void {
        const step = clamp(seconds - (this.lastSeconds ?? seconds), 0, 0.1) / easeSeconds;
        this.lastSeconds = seconds;
        if (step === 0) return;

        for (const [chunk, before] of this.eased) {
            if (before === 1) continue;

            const eased = Math.min(1, before + step);
            this.eased.set(chunk, eased);
            this.compute?.ease(
                slotCorner(slotOf(chunk.coordinates)),
                lowestLayer(chunk.elevation),
                smoothstep(0, 1, eased),
            );
        }
    }

    /** Forgets every chunk taken down since. Its light stays in its slot until another claims that. */
    private letGo(): void {
        const gone = new Set<LoadedChunk>();
        for (const [slot, chunk] of this.slotOwners) {
            if (this.world.chunk(chunk.coordinates) === chunk) continue;

            gone.add(chunk);
            this.slotOwners.delete(slot);
            this.baked.delete(chunk);
            this.eased.delete(chunk);
        }
        if (!gone.size) return;

        for (const [chunk, among] of this.baked)
            this.baked.set(
                chunk,
                among.map((each) => (each && each !== 'gone' && gone.has(each) ? 'gone' : each)),
            );
    }

    private claimSlots(): void {
        for (const chunk of this.world.chunks()) {
            const slot = slotOf(chunk.coordinates);
            if (this.slotOwners.get(slot) === chunk) continue;

            const previous = this.slotOwners.get(slot);
            if (previous) {
                this.baked.delete(previous);
                this.eased.delete(previous);
            }
            this.slotOwners.set(slot, chunk);
            this.levels[slot] = chunk.elevation;
            this.upload(chunk.coordinates, this.neutral);
            this.uploadOcclusionBlock(chunk.coordinates, this.openOcclusion);
        }
    }

    private isCurrent(job: Job): boolean {
        return this.slotOwners.get(slotOf(job.chunk.coordinates)) === job.chunk;
    }

    private neighborsOf({ x, z }: ChunkCoordinates): Neighborhood {
        return offsets.map(([dx, dz]) => this.world.chunk({ x: x + dx, z: z + dz }));
    }

    /** The nearest chunk whose bake is missing, or stale with its surroundings known well enough. */
    private nextJob(focus: Vec2): Job | undefined {
        const size = worldConfig.chunkSize;
        const center = { x: Math.floor(focus[0] / size), z: Math.floor(focus[1] / size) };
        let best: { chunk: LoadedChunk; neighbors: Neighborhood; distance: number } | undefined;
        for (const chunk of this.world.chunks()) {
            if (this.slotOwners.get(slotOf(chunk.coordinates)) !== chunk) continue;

            const neighbors = this.neighborsOf(chunk.coordinates);
            const done = this.baked.get(chunk);
            if (done && sameNeighbors(done, neighbors)) continue;

            const distance = Math.max(
                Math.abs(chunk.coordinates.x - center.x),
                Math.abs(chunk.coordinates.z - center.z),
            );
            if (done && distance > 1 && neighbors.some((neighbor) => !neighbor)) continue;
            if (!best || distance < best.distance) best = { chunk, neighbors, distance };
        }
        if (!best) return undefined;

        const { chunk, neighbors } = best;
        return { chunk, neighbors, steps: this.bake(chunk, neighbors) };
    }

    /**
     * What stops light in a chunk, the same for every chunk beside it. The field knows no heights, so a rock's shadow
     * stands as tall as the water over it, which would show in the open sea: there only walls stop any.
     */
    private lightStoppersOf({ colliders, elevation, coordinates, bySea }: LoadedChunk): Collider[] {
        const isSea = bySea && this.world.isOutdoor(coordinates);
        return colliders.filter((collider) => (isSea ? collider.wall === true : castsLightShadow(collider, elevation)));
    }

    private surfacesOf(chunk: LoadedChunk): Float32Array {
        const size = worldConfig.chunkSize;
        const origin: Vec2 = [chunk.coordinates.x * size, chunk.coordinates.z * size];
        return patchesOf(chunk.surfaces, this.world.albedo, origin, chunk.elevation);
    }

    private *sourceOf(chunk: LoadedChunk, neighbors: Neighborhood): Generator<undefined, BakeSource> {
        const size = worldConfig.chunkSize;
        const origin: Vec2 = [chunk.coordinates.x * size, chunk.coordinates.z * size];
        const present = neighbors.filter((neighbor): neighbor is LoadedChunk => !!neighbor);
        const outdoor = this.world.isOutdoor(chunk.coordinates);
        const surfaces: Float32Array[] = [];
        for (const neighbor of present) {
            surfaces.push(patchesNear(this.surfaces.get(neighbor) ?? new Float32Array(0), origin, chunk.elevation));
            yield;
        }
        const occupancy = buildOccupancy(
            present.flatMap((neighbor) => this.lightStoppersOf(neighbor)),
            [origin[0] - size, origin[1] - size],
            [size * 3, size * 3],
            0.5,
        );
        yield;
        const darkness = yield* darknessAround(this.world.plan, chunk.coordinates, origin);
        return {
            origin,
            floor: chunk.elevation,
            fixtures: present.flatMap((neighbor) => neighbor.fixtures.map(toFieldFixture)),
            surfaces: joined(surfaces),
            occupancy,
            outdoor,
            darkness,
            seed: this.seed,
            skyRim: chunk.skyRim,
        };
    }

    /** Rasterises the walls standing in a chunk, its neighbours' too where they reach into it, into the occlusion map. */
    private uploadOcclusion(chunk: LoadedChunk, neighbors: Neighborhood): void {
        const size = worldConfig.chunkSize;
        const occupancy = buildOccupancy(
            neighbors.flatMap((neighbor) => (neighbor ? this.lightStoppersOf(neighbor) : [])),
            [chunk.coordinates.x * size, chunk.coordinates.z * size],
            [size, size],
            1 / occlusionConfig.cellsPerMetre,
            occlusionConfig.radius,
        );
        const data = occupancy.blocked;
        for (let index = 0; index < data.length; index++) data[index] *= 255;
        this.uploadOcclusionBlock(chunk.coordinates, data);
    }

    private uploadOcclusionBlock(coordinates: ChunkCoordinates, data: Uint8Array): void {
        const { slots } = lightFieldConfig;
        const side = worldConfig.chunkSize * occlusionConfig.cellsPerMetre;
        const slot = slotOf(coordinates);
        this.occlusionBlock.image.data = data;
        this.occlusionBlock.needsUpdate = true;
        const position = new Vector2((slot % slots) * side, Math.floor(slot / slots) * side);
        this.wallChanges++;
        this.renderer.copyTextureToTexture(this.occlusionBlock, this.occlusion, null, position);
    }

    private upload(coordinates: ChunkCoordinates, data: Uint8Array): void {
        this.uploadTo(slotOf(coordinates), data);
    }

    private uploadTo(slot: number, data: Uint8Array): void {
        this.block.image.data = data;
        this.block.needsUpdate = true;
        const [x, z] = slotCorner(slot);
        const position = new Vector3(x, 0, z);
        // Without a region of its full depth, WebGPU copies only the block's first slice.
        const { width, height, depth } = this.block.image;
        const whole = new Box3(new Vector3(), new Vector3(width, height, depth));
        this.renderer.copyTextureToTexture(this.block, this.texture, whole, position);
    }
}
