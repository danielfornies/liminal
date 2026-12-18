import { ClampToEdgeWrapping, DataArrayTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import { worldConfig } from '../../design/worldConfig';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates, EdgeShape, ZoneId } from '../../types/world';
import { AtmosphereGrid, type AtmosphereWorld, textureLayers, vectorLength } from './atmosphereBlend';

export const atmosphereMapConfig = {
    /** One texel per metre, so walls between unlike places stay sharp. */
    texelMeters: 1,
    /** Chunks covered either side of the player's: past the far plane. */
    radiusChunks: 8,
    /** Haze thins above head height by this fraction per metre, so the sky shows overhead. */
    hazeFalloffPerMeter: 1 / 22,
} as const;

type Job = { grid: AtmosphereGrid; data: Uint16Array; row: number };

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
    private shown?: AtmosphereGrid;
    private job?: Job;
    private stale = false;
    private readonly scratch = new Float32Array(vectorLength);
    /** The plan as last read: it only changes through architect edits, which {@link invalidate}. */
    private readonly zoneMemo = new Map<string, ZoneId>();
    private readonly edgeMemo = new Map<string, EdgeShape>();
    private readonly world: AtmosphereWorld;

    constructor(
        private readonly shared: SharedUniforms,
        plan: AtmosphereWorld,
    ) {
        this.world = {
            zoneOf: (coordinates) =>
                memo(this.zoneMemo, `${coordinates.x},${coordinates.z}`, () => plan.zoneOf(coordinates)),
            edgeOf: (coordinates, side) =>
                memo(this.edgeMemo, `${coordinates.x},${coordinates.z},${side}`, () => plan.edgeOf(coordinates, side)),
        };
        const { radiusChunks, texelMeters } = atmosphereMapConfig;
        this.texels = Math.round(((radiusChunks * 2 + 1) * worldConfig.chunkSize) / texelMeters);
        this.texture = new DataArrayTexture(this.newData(), this.texels, this.texels, textureLayers);
        Object.assign(this.texture, {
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
        shared.u_atmosphere.value = this.texture;
        shared.u_atmosphereWindow.value.w = atmosphereMapConfig.hazeFalloffPerMeter;
    }

    /** Whether a sun or moon shines anywhere near the player, so its shadows are worth drawing. */
    get sunNearby(): boolean {
        return this.shown?.hasSunWithin(2) ?? false;
    }

    /** The plan changed, as in architect mode: the map is rebuilt around the same spot. */
    invalidate(): void {
        this.stale = true;
        this.zoneMemo.clear();
        this.edgeMemo.clear();
    }

    /** Recentres on the player's chunk when needed, working for up to `budgetMilliseconds`. */
    update(focus: Vec2, budgetMilliseconds: number): void {
        const size = worldConfig.chunkSize;
        const center = { x: Math.floor(focus[0] / size), z: Math.floor(focus[1] / size) };
        const target = this.job?.grid ?? this.shown;
        if (this.stale || !target || !sameChunk(target.center, center)) {
            this.stale = false;
            if (this.zoneMemo.size > memoLimit) {
                this.zoneMemo.clear();
                this.edgeMemo.clear();
            }
            this.job = {
                grid: new AtmosphereGrid(this.world, center, atmosphereMapConfig.radiusChunks),
                data: this.newData(),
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
        const { scratch } = this;
        for (let column = 0; column < this.texels; column++) {
            job.grid.blendAt(x0 + (column + 0.5) * texelMeters, z, scratch);
            const base = (row * this.texels + column) * 4;
            for (let layer = 0; layer < textureLayers; layer++) {
                const index = base + layer * layerStride;
                for (let component = 0; component < 4; component++)
                    job.data[index + component] = DataUtils.toHalfFloat(scratch[layer * 4 + component]);
            }
        }
    }

    private show(job: Job): void {
        this.texture.image.data = job.data;
        this.texture.needsUpdate = true;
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
