import { ClampToEdgeWrapping, DataArrayTexture, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import { worldConfig } from '../../design/worldConfig';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates } from '../../types/world';
import { AirBake, airOrigin, type BakedAir, blankAir, KeptPlan, mapLayers, skyLayers, skyTexels } from './AirBake';
import { AtmosphereGrid, type AtmosphereWorld } from './atmosphereBlend';
import { atmosphereMapConfig, atmosphereTexels } from './atmosphereMapConfig';

const sameChunk = (a: ChunkCoordinates, b: ChunkCoordinates) => a.x === b.x && a.z === b.z;

/** Has the air round a chunk baked off the page; undefined where the plan changed meanwhile, or nothing off it could. */
export type BakeAfar = (center: ChunkCoordinates) => Promise<BakedAir | undefined>;

/** How often in a row the air may come back with nothing before the page bakes it after all. */
const mostMisses = 3;

/**
 * A map of the air around the player, read by every surface, the haze and the sky: how each place is lit
 * by its sky and sun, its fog and its zenith, blended across borders (see {@link AtmosphereGrid}). It is
 * recentred whenever the player enters another chunk: by a worker, or a few rows a frame where there is none.
 */
export class AtmosphereMap {
    private readonly texture: DataArrayTexture;
    /** The sky's coarse, blurred copy of the air. */
    private readonly skyTexture: DataArrayTexture;
    private shown?: AtmosphereGrid;
    private job?: AirBake;
    private stale = false;
    private readonly world: KeptPlan;
    /** What is being baked afar, if anything, and whether the plan still is as it was asked. */
    private asked?: { isWanted: boolean };
    private misses = 0;

    constructor(
        private readonly shared: SharedUniforms,
        plan: AtmosphereWorld,
        /** The world height of the land at a world point, which the sea of cloud floats over. */
        private readonly landAt: (point: Vec2) => number,
        private readonly bakeAfar?: BakeAfar,
    ) {
        this.world = new KeptPlan(plan);
        this.texture = halfFloatArray(blankAir(), atmosphereTexels, mapLayers);
        this.skyTexture = halfFloatArray(new Uint16Array(skyTexels * skyTexels * skyLayers * 4), skyTexels, skyLayers);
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
        this.world.forget(true);
        if (this.asked) this.asked.isWanted = false;
    }

    /**
     * Recentres on the player's chunk when needed: has it baked afar, or works at it for up to `budgetMilliseconds`, as it
     * does all at once where that is unlimited.
     */
    update(focus: Vec2, budgetMilliseconds: number): void {
        const size = worldConfig.chunkSize;
        const center = { x: Math.floor(focus[0] / size), z: Math.floor(focus[1] / size) };
        const target = this.job ?? this.shown;
        if (this.stale || !target || !sameChunk(target.center, center)) {
            if (this.bakeAfar && Number.isFinite(budgetMilliseconds) && this.misses < mostMisses) {
                this.job = undefined;
                if (!this.asked) this.ask(center, this.bakeAfar);
                return;
            }
            this.stale = false;
            this.world.forget();
            this.job = new AirBake(this.world, this.landAt, center);
        }
        const { job } = this;
        if (!job) return;

        const deadline = performance.now() + budgetMilliseconds;
        while (!job.isDone && performance.now() < deadline) job.step();
        if (job.isDone) this.show(job.finish(), job.grid);
    }

    private ask(center: ChunkCoordinates, bakeAfar: BakeAfar): void {
        const asked = { isWanted: true };
        this.asked = asked;
        void bakeAfar(center).then((air) => {
            this.asked = undefined;
            if (!asked.isWanted) return;

            this.misses = air ? 0 : this.misses + 1;
            // Baked on the page meanwhile, as after a leap, the map may be newer than this.
            if (!air || this.job) return;

            this.world.forget();
            this.world.learn(air.plan);
            this.stale = false;
            this.show(air, new AtmosphereGrid(this.world, center, atmosphereMapConfig.radiusChunks));
        });
    }

    /** The blended atmosphere at a world point, as surfaces there see it. */
    sampleAt(x: number, z: number, out: Float32Array): void {
        const grid = this.shown ?? this.job?.grid;
        if (grid) grid.blendAt(x, z, out);
    }

    private show({ center, data, sky, mostCloudSea }: BakedAir, grid: AtmosphereGrid): void {
        this.texture.image.data = data;
        this.texture.needsUpdate = true;
        this.skyTexture.image.data = sky;
        this.shared.u_cloudSeaNear.value = mostCloudSea;
        this.skyTexture.needsUpdate = true;
        const [x0, z0] = airOrigin(center);
        this.shared.u_atmosphereWindow.value.set(
            x0,
            z0,
            atmosphereTexels * atmosphereMapConfig.texelMeters,
            atmosphereMapConfig.hazeFalloffPerMeter,
        );
        this.shown = grid;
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
    // Each bake brings arrays of its own, so the page lets go of them once the graphics card has them.
    texture.onUpdate = () => {
        texture.image.data = null;
    };
    return texture;
};
