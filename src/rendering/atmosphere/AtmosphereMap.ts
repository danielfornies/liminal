import { ClampToEdgeWrapping, DataArrayTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import { worldConfig } from '../../design/worldConfig';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates, EdgeShape } from '../../types/world';
import {
    AtmosphereGrid,
    type AtmosphereWorld,
    channels,
    type Place,
    textureLayers,
    vectorLength,
} from './atmosphereBlend';

export const atmosphereMapConfig = {
    /** One texel per metre, so walls between unlike places stay sharp. */
    texelMeters: 1,
    /** Chunks covered either side of the player's: past the far plane. */
    radiusChunks: 8,
    /** Haze thins above head height by this fraction per metre, so the sky shows overhead. */
    hazeFalloffPerMeter: 1 / 22,
    /** Fine texels averaged into each texel of the sky's map: walls far out never draw lines across the sky. */
    skyTexelsPerCell: 8,
    /** Passes of a [1 2 1] blur over the sky's map, softening its cells into gradients. */
    skyBlurPasses: 3,
} as const;

/**
 * What the sky reads, one texture layer each: haze colour and density, zenith and stars, sun and clouds,
 * and the structure beyond (in every component of its layer).
 */
const skyChannels = [
    [channels.fog, channels.fog + 1, channels.fog + 2, channels.fogDensity],
    [channels.zenith, channels.zenith + 1, channels.zenith + 2, channels.stars],
    [channels.sun, channels.sun + 1, channels.sun + 2, channels.clouds],
    [channels.beyond, channels.beyond, channels.beyond, channels.beyond],
] as const;
const skyLayers = skyChannels.length;

type Job = { grid: AtmosphereGrid; data: Uint16Array; sky: Float32Array; row: number };

/** Plan reads kept before the memo starts over, after a long walk. */
const memoLimit = 20_000;

const memo = <T>(cache: Map<string, T>, key: string, read: () => T): T => {
    let value = cache.get(key);
    if (value === undefined) {
        value = read();
        cache.set(key, value);
    }
    return value;
};

const sameChunk = (a: ChunkCoordinates, b: ChunkCoordinates) => a.x === b.x && a.z === b.z;

/**
 * A map of the air around the player, read by every surface, the haze and the sky: how each place is lit
 * by its sky and sun, its fog and its zenith, blended across borders (see {@link AtmosphereGrid}). It is
 * recentred, a few rows a frame, whenever the player enters another chunk.
 */
export class AtmosphereMap {
    private readonly texture: DataArrayTexture;
    private readonly texels: number;
    /** The sky's coarse, blurred copy of the air: see {@link blurSky}. */
    private readonly skyTexture: DataArrayTexture;
    private readonly skyTexels: number;
    private shown?: AtmosphereGrid;
    private job?: Job;
    private stale = false;
    private readonly scratch = new Float32Array(vectorLength);
    /** The plan as last read: it only changes through architect edits, which {@link invalidate}. */
    private readonly placeMemo = new Map<string, Place>();
    private readonly edgeMemo = new Map<string, EdgeShape>();
    private readonly world: AtmosphereWorld;

    constructor(
        private readonly shared: SharedUniforms,
        plan: AtmosphereWorld,
    ) {
        this.world = {
            placeOf: (coordinates) =>
                memo(this.placeMemo, `${coordinates.x},${coordinates.z}`, () => plan.placeOf(coordinates)),
            edgeOf: (coordinates, side) =>
                memo(this.edgeMemo, `${coordinates.x},${coordinates.z},${side}`, () => plan.edgeOf(coordinates, side)),
        };
        const { radiusChunks, texelMeters } = atmosphereMapConfig;
        this.texels = Math.round(((radiusChunks * 2 + 1) * worldConfig.chunkSize) / texelMeters);
        this.texture = halfFloatArray(this.newData(), this.texels, textureLayers);
        this.skyTexels = Math.ceil(this.texels / atmosphereMapConfig.skyTexelsPerCell);
        this.skyTexture = halfFloatArray(
            new Uint16Array(this.skyTexels * this.skyTexels * skyLayers * 4),
            this.skyTexels,
            skyLayers,
        );
        shared.u_atmosphere.value = this.texture;
        shared.u_skyAir.value = this.skyTexture;
        shared.u_atmosphereWindow.value.w = atmosphereMapConfig.hazeFalloffPerMeter;
    }

    /** Whether a sun or moon shines anywhere near the player, so its shadows are worth drawing. */
    get sunNearby(): boolean {
        return this.shown?.hasSunWithin(2) ?? false;
    }

    /** The plan changed, as in architect mode: the map is rebuilt around the same spot. */
    invalidate(): void {
        this.stale = true;
        this.placeMemo.clear();
        this.edgeMemo.clear();
    }

    /** Recentres on the player's chunk when needed, working for up to `budgetMilliseconds`. */
    update(focus: Vec2, budgetMilliseconds: number): void {
        const size = worldConfig.chunkSize;
        const center = { x: Math.floor(focus[0] / size), z: Math.floor(focus[1] / size) };
        const target = this.job?.grid ?? this.shown;
        if (this.stale || !target || !sameChunk(target.center, center)) {
            this.stale = false;
            if (this.placeMemo.size > memoLimit) {
                this.placeMemo.clear();
                this.edgeMemo.clear();
            }
            this.job = {
                grid: new AtmosphereGrid(this.world, center, atmosphereMapConfig.radiusChunks),
                data: this.newData(),
                sky: new Float32Array(this.skyTexels * this.skyTexels * skyLayers * 4),
                row: 0,
            };
        }
        const job = this.job;
        if (!job) return;

        const deadline = performance.now() + budgetMilliseconds;
        while (job.row < this.texels && performance.now() < deadline) {
            this.bakeRow(job, job.row);
            job.row++;
        }
        if (job.row === this.texels) this.show(job);
    }

    /** The blended atmosphere at a world point, as surfaces there see it. */
    sampleAt(x: number, z: number, out: Float32Array): void {
        const grid = this.shown ?? this.job?.grid;
        if (grid) grid.blendAt(x, z, out);
    }

    private newData(): Uint16Array {
        return new Uint16Array(this.texels * this.texels * textureLayers * 4);
    }

    private originOf(grid: AtmosphereGrid): Vec2 {
        const size = worldConfig.chunkSize;
        const { radiusChunks } = atmosphereMapConfig;
        return [(grid.center.x - radiusChunks) * size, (grid.center.z - radiusChunks) * size];
    }

    private bakeRow(job: Job, row: number): void {
        const { texelMeters } = atmosphereMapConfig;
        const [x0, z0] = this.originOf(job.grid);
        const z = z0 + (row + 0.5) * texelMeters;
        const layerStride = this.texels * this.texels * 4;
        const { scratch, skyTexels } = this;
        const { skyTexelsPerCell } = atmosphereMapConfig;
        const skyRow = Math.floor(row / skyTexelsPerCell);
        const skyLayerStride = skyTexels * skyTexels * 4;
        for (let column = 0; column < this.texels; column++) {
            job.grid.blendAt(x0 + (column + 0.5) * texelMeters, z, scratch);
            const base = (row * this.texels + column) * 4;
            for (let layer = 0; layer < textureLayers; layer++) {
                const index = base + layer * layerStride;
                for (let component = 0; component < 4; component++)
                    job.data[index + component] = DataUtils.toHalfFloat(scratch[layer * 4 + component]);
            }
            const skyBase = (skyRow * skyTexels + Math.floor(column / skyTexelsPerCell)) * 4;
            for (let layer = 0; layer < skyLayers; layer++) {
                const index = skyBase + layer * skyLayerStride;
                for (let component = 0; component < 4; component++)
                    job.sky[index + component] += scratch[skyChannels[layer][component]];
            }
        }
    }

    /**
     * The sky's map, finished: each cell the mean of the fine texels in it, blurred so that a far wall
     * between unlike places shows as a gradient across the sky rather than an edge.
     */
    private blurSky(job: Job): Uint16Array {
        const { skyTexels } = this;
        const { skyTexelsPerCell, skyBlurPasses } = atmosphereMapConfig;
        const counts = new Float32Array(skyTexels);
        for (let fine = 0; fine < this.texels; fine++) counts[Math.floor(fine / skyTexelsPerCell)]++;
        const values = job.sky;
        const stride = skyTexels * skyTexels * 4;
        for (let layer = 0; layer < skyLayers; layer++) {
            for (let row = 0; row < skyTexels; row++) {
                for (let column = 0; column < skyTexels; column++) {
                    const index = layer * stride + (row * skyTexels + column) * 4;
                    const count = counts[row] * counts[column];
                    for (let component = 0; component < 4; component++) values[index + component] /= count;
                }
            }
        }
        const swap = new Float32Array(values.length);
        for (let pass = 0; pass < skyBlurPasses; pass++) {
            blurAxis(values, swap, skyTexels, 1, 0);
            blurAxis(swap, values, skyTexels, 0, 1);
        }
        const data = new Uint16Array(values.length);
        for (let index = 0; index < values.length; index++) data[index] = DataUtils.toHalfFloat(values[index]);
        return data;
    }

    private show(job: Job): void {
        this.texture.image.data = job.data;
        this.texture.needsUpdate = true;
        this.skyTexture.image.data = this.blurSky(job);
        this.skyTexture.needsUpdate = true;
        const [x0, z0] = this.originOf(job.grid);
        this.shared.u_atmosphereWindow.value.set(
            x0,
            z0,
            this.texels * atmosphereMapConfig.texelMeters,
            atmosphereMapConfig.hazeFalloffPerMeter,
        );
        this.shown = job.grid;
        this.job = undefined;
    }
}

/** A linearly filtered stack of RGBA half-float layers, `size` texels square. */
const halfFloatArray = (data: Uint16Array, size: number, layers: number): DataArrayTexture => {
    const texture = new DataArrayTexture(data, size, size, layers);
    Object.assign(texture, {
        format: RGBAFormat,
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: ClampToEdgeWrapping,
        wrapT: ClampToEdgeWrapping,
        generateMipmaps: false,
        unpackAlignment: 2,
        needsUpdate: true,
    });
    return texture;
};

/**
 * One [1 2 1] blur of every layer of a square RGBA stack along `(dx, dy)`, from `source` into `target`.
 * At the border the edge texel stands in for the one beyond, as the texture clamps.
 */
const blurAxis = (source: Float32Array, target: Float32Array, size: number, dx: number, dy: number): void => {
    const layers = source.length / (size * size * 4);
    for (let layer = 0; layer < layers; layer++) {
        const offset = layer * size * size * 4;
        for (let row = 0; row < size; row++) {
            for (let column = 0; column < size; column++) {
                const at = (c: number, r: number) =>
                    offset + (Math.min(size - 1, Math.max(0, r)) * size + Math.min(size - 1, Math.max(0, c))) * 4;
                const before = at(column - dx, row - dy);
                const here = at(column, row);
                const after = at(column + dx, row + dy);
                for (let component = 0; component < 4; component++)
                    target[here + component] =
                        0.25 * source[before + component] +
                        0.5 * source[here + component] +
                        0.25 * source[after + component];
            }
        }
    }
};
