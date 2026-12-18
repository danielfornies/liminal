import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { type ParticleKind, particleKinds } from '../../types/zones';
import { AirParticles } from './AirParticles';
import { CoverMap } from './CoverMap';
import { PoolMist, type SteamingPool } from './PoolMist';
import { particleLooks } from './particleLooks';
import { gustAtPoint, showerAt, windDirectionAt, windSpeedAt } from './wind';

/** What the weather reads of the world each frame. */
export type WeatherWorld = {
    seconds: number;
    deltaSeconds: number;
    camera: PerspectiveCamera;
    /** The height of the picture in pixels. */
    pixelHeight: number;
    /** How much of the wind reaches the eye, from 0 to 1. */
    windHere: number;
    densityNear: (kind: ParticleKind) => number;
    /** The pools near the player that steam. */
    pools: () => SteamingPool[];
    renderer: WebGLRenderer;
    /** What keeps the rain off: the chunks' groups, and a number that changes whenever they do. */
    covers: () => Iterable<Object3D>;
    coversVersion: number;
};

/** The weather where the player is, as heard: how the wind gusts there and how hard it rains. */
export type WeatherHeard = { gust: number; windHere: number; shower: number };

/** The kinds only in the open air, which need to know what stands overhead. */
const openAirKinds = particleKinds.filter((kind) => particleLooks[kind].fromSky);

/** Seconds between looks at which pools near the player steam. */
const poolSeconds = 0.5;

/**
 * The weather: the wind's heading, gusts and showers over time, handed to every shader that sways or
 * ripples with them (`u_weather`), and what hangs in the air around the player.
 */
export class WeatherRig {
    private readonly air: AirParticles;
    private readonly mist: PoolMist;
    private readonly cover: CoverMap;
    private lastPools = Number.NEGATIVE_INFINITY;

    /**
     * `particleShare` of each kind's motes are drawn, as the quality allows; on `layer`. `coverLayers` hold
     * what keeps the rain off.
     */
    constructor(
        private readonly scene: Scene,
        private readonly shared: SharedUniforms,
        layer: number,
        particleShare: number,
        coverLayers: number[],
    ) {
        this.air = new AirParticles(scene, shared, layer, particleShare);
        this.mist = new PoolMist(scene, shared, layer);
        this.cover = new CoverMap(shared, coverLayers);
    }

    update(world: WeatherWorld): WeatherHeard {
        const { seconds, camera } = world;
        const windDirection = windDirectionAt(seconds);
        const shower = showerAt(seconds);
        this.shared.u_weather.value.set(windDirection[0], windDirection[1], shower, 0);
        const pixelAngle = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, world.pixelHeight);
        const { x, z } = camera.position;
        const gust = gustAtPoint(seconds, [x, z]);
        const openAir = openAirKinds.some((kind) => world.densityNear(kind) > 0.001);
        this.cover.update(world.renderer, this.scene, camera.position, openAir, world.covers(), world.coversVersion);
        this.air.update({
            eye: camera.position,
            deltaSeconds: world.deltaSeconds,
            windSpeed: windSpeedAt(seconds),
            windDirection,
            windHere: world.windHere,
            shower,
            gust,
            pixelAngle,
            densityNear: world.densityNear,
        });
        if (seconds - this.lastPools > poolSeconds || seconds < this.lastPools) {
            this.lastPools = seconds;
            this.mist.show(world.pools());
        }
        return { gust, windHere: world.windHere, shower };
    }
}
