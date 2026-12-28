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
import { atmosphereMapConfig, atmosphereTexels } from './atmosphereMapConfig';
import { fogNoiseLayer, fogNoiseTexels } from './fogNoise';
import { soften } from './skyMap';

/**
 * What the sky reads, one texture layer each: haze colour and density, zenith and stars, sun and clouds,
 * the structure beyond, the sea of cloud, the land's height (see {@link landComponent}) and how far it
 * falls away, the aurora, the city beyond, and how open the place is to the sky.
 */
const skyChannels = [
    [channels.fog, channels.fog + 1, channels.fog + 2, channels.fogDensity],
    [channels.zenith, channels.zenith + 1, channels.zenith + 2, channels.stars],
    [channels.sun, channels.sun + 1, channels.sun + 2, channels.clouds],
    [channels.beyond, channels.cloudSea, undefined, channels.landFall],
    [channels.aurora, channels.polarAurora, channels.cityBeyond, channels.open],
] as const;
const skyLayers = skyChannels.length;
/** The first of them are the sky's own colours, which only places under it have a say in (`channels.skyShare`). */
const colourLayers = 3;
/** The layers of the map itself: those of the air, and one of how the fog lies in it (`fogNoise.ts`). */
const mapLayers = textureLayers + 1;
/** Where in the sky's map the world height of the land lies, read from the land under each cell. */
const landComponent = { layer: 3, component: 2 } as const;

type Job = {
    grid: AtmosphereGrid;
    data: Uint16Array;
    sky: Float32Array;
    shares: Float32Array;
    row: number;
    chunk: number;
};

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
    private readonly texels = atmosphereTexels;
    private readonly fogNoise = fogNoiseTexels();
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
        /** The world height of the land at a world point, which the sea of cloud floats over. */
        private readonly landAt: (point: Vec2) => number,
    ) {
        this.world = {
            placeOf: (coordinates) =>
                memo(this.placeMemo, `${coordinates.x},${coordinates.z}`, () => plan.placeOf(coordinates)),
            edgeOf: (coordinates, side) =>
                memo(this.edgeMemo, `${coordinates.x},${coordinates.z},${side}`, () => plan.edgeOf(coordinates, side)),
        };
        this.texture = halfFloatArray(this.newData(), this.texels, mapLayers);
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
                shares: new Float32Array(this.skyTexels * this.skyTexels),
                row: 0,
                chunk: 0,
            };
        }
        const job = this.job;
        if (!job) return;

        const deadline = performance.now() + budgetMilliseconds;
        while (job.row < this.texels && performance.now() < deadline) {
            // A chunk's stretch at a time: the first row over new chunks reads the plan of each, and all at once is long.
            this.bakeStretch(job, job.row, job.chunk++);
            if (job.chunk * worldConfig.chunkSize < this.texels * atmosphereMapConfig.texelMeters) continue;

            job.chunk = 0;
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
        const layer = this.texels * this.texels * 4;
        const data = new Uint16Array(layer * mapLayers);
        data.set(this.fogNoise, layer * fogNoiseLayer);
        return data;
    }

    private originOf(grid: AtmosphereGrid): Vec2 {
        const size = worldConfig.chunkSize;
        const { radiusChunks } = atmosphereMapConfig;
        return [(grid.center.x - radiusChunks) * size, (grid.center.z - radiusChunks) * size];
    }

    /** Bakes the texels of `row` that lie over the chunk `chunk` along from the map's first. */
    private bakeStretch(job: Job, row: number, chunk: number): void {
        const { texelMeters } = atmosphereMapConfig;
        const [x0, z0] = this.originOf(job.grid);
        const z = z0 + (row + 0.5) * texelMeters;
        const layerStride = this.texels * this.texels * 4;
        const { scratch, skyTexels } = this;
        const { skyTexelsPerCell } = atmosphereMapConfig;
        const skyRow = Math.floor(row / skyTexelsPerCell);
        const skyLayerStride = skyTexels * skyTexels * 4;
        const stretch = worldConfig.chunkSize / texelMeters;
        for (let column = chunk * stretch; column < (chunk + 1) * stretch; column++) {
            job.grid.blendAt(x0 + (column + 0.5) * texelMeters, z, scratch);
            const base = (row * this.texels + column) * 4;
            for (let layer = 0; layer < textureLayers; layer++) {
                const index = base + layer * layerStride;
                for (let component = 0; component < 4; component++)
                    job.data[index + component] = DataUtils.toHalfFloat(scratch[layer * 4 + component]);
            }
            const skyCell = skyRow * skyTexels + Math.floor(column / skyTexelsPerCell);
            const skyBase = skyCell * 4;
            const share = scratch[channels.skyShare];
            job.shares[skyCell] += share;
            for (let layer = 0; layer < skyLayers; layer++) {
                const index = skyBase + layer * skyLayerStride;
                const counted = layer < colourLayers ? share : 1;
                skyChannels[layer].forEach((channel, component) => {
                    if (channel !== undefined) job.sky[index + component] += scratch[channel] * counted;
                });
            }
            // The land is read once a cell, at its corner, and counted for every fine texel in the cell.
            if (row % skyTexelsPerCell === 0 && column % skyTexelsPerCell === 0) {
                const cellTexels = this.cellTexels(skyRow) * this.cellTexels(column / skyTexelsPerCell);
                const land = this.landAt([x0 + (column + 0.5) * texelMeters, z]);
                job.sky[skyBase + landComponent.layer * skyLayerStride + landComponent.component] += land * cellTexels;
            }
        }
    }

    /** How many fine texels fall in the sky's cell `cell` along one axis: the last may be cut short. */
    private cellTexels(cell: number): number {
        const { skyTexelsPerCell } = atmosphereMapConfig;
        return Math.min(skyTexelsPerCell, this.texels - cell * skyTexelsPerCell);
    }

    /**
     * The sky's map, finished: each cell the mean of the fine texels in it, softened so that a far border between unlike
     * places shows as a gradient across the sky rather than an edge.
     */
    private blurSky({ sky, shares }: Job): Uint16Array {
        const { skyTexels } = this;
        const { skyBlend, skyTexelsPerCell, texelMeters } = atmosphereMapConfig;
        const cellMeters = skyTexelsPerCell * texelMeters;
        const cells = skyTexels * skyTexels;
        const weights = shares.slice();
        soften(weights, skyTexels, 1, skyBlend.colour / cellMeters);
        for (let layer = 0; layer < skyLayers; layer++) {
            const values = sky.subarray(layer * cells * 4, (layer + 1) * cells * 4);
            const isColour = layer < colourLayers;
            if (!isColour)
                for (let cell = 0; cell < cells; cell++) {
                    const count = this.cellTexels(Math.floor(cell / skyTexels)) * this.cellTexels(cell % skyTexels);
                    for (let component = 0; component < 4; component++) values[cell * 4 + component] /= count;
                }
            soften(values, skyTexels, 4, (isColour ? skyBlend.colour : skyBlend.rest) / cellMeters);
            if (isColour)
                for (let index = 0; index < values.length; index++) values[index] /= weights[Math.floor(index / 4)];
        }
        return Uint16Array.from(sky, (value) => DataUtils.toHalfFloat(value));
    }

    /** The most of a sea of cloud anywhere in the sky's map, so the eye skips it where there is none. */
    private mostCloudSea(sky: Uint16Array): number {
        const cells = this.skyTexels * this.skyTexels;
        const offset = cells * 4 * landComponent.layer + 1;
        let most = 0;
        for (let cell = 0; cell < cells; cell++) most = Math.max(most, DataUtils.fromHalfFloat(sky[offset + cell * 4]));
        return most;
    }

    private show(job: Job): void {
        this.texture.image.data = job.data;
        this.texture.needsUpdate = true;
        const sky = this.blurSky(job);
        this.skyTexture.image.data = sky;
        this.shared.u_cloudSeaNear.value = this.mostCloudSea(sky);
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
