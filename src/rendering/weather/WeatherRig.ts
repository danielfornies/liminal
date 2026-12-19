import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { type ParticleKind, particleKinds } from '../../types/zones';
import type { WeatherNow } from '../../world/WeatherSpells';
import { AirParticles } from './AirParticles';
import { CoverMap } from './CoverMap';
import { Lightning, type Strike } from './Lightning';
import { PoolMist, type SteamingPool } from './PoolMist';
import { particleLooks } from './particleLooks';
import { hazeBankPeriod, showWeatherAir } from './weatherAir';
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
    /** The weather over the player now (see `WeatherSpells`). */
    sky: WeatherNow;
    densityNear: (kind: ParticleKind) => number;
    /** The pools near the player that steam. */
    pools: () => SteamingPool[];
    renderer: WebGLRenderer;
    /** What keeps the rain off: the chunks' groups, and a number that changes whenever they do. */
    covers: () => Iterable<Object3D>;
    coversVersion: number;
};

/**
 * The weather where the player is, as heard: how the wind gusts there and how much of it reaches them, how
 * hard it blows (1 as usual), how hard it rains as a share of a downpour, and a strike of lightning that
 * fell this frame.
 */
export type WeatherHeard = { gust: number; windHere: number; wind: number; rain: number; strike?: Strike };

/** The kinds only in the open air, which need to know what stands overhead. */
const openAirKinds = particleKinds.filter((kind) => particleLooks[kind].fromSky);

/** Seconds between looks at which pools near the player steam. */
const poolSeconds = 0.5;

/**
 * The weather: the wind's heading, gusts and showers over time, and what the weather over the player does
 * to the open air, handed to every shader that sways, ripples or reads the air (`u_weather` and the rest),
 * the lightning, and what hangs in the air around the player.
 */
export class WeatherRig {
    private readonly air: AirParticles;
    private readonly mist: PoolMist;
    private readonly cover: CoverMap;
    private readonly lightning = new Lightning();
    /** How far the air has drifted on the wind, in metres, wrapped where the haze's banks repeat. */
    private readonly drift: [number, number] = [0, 0];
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
        const { seconds, deltaSeconds, camera, sky } = world;
        const { traits, veer } = sky;
        const windDirection = windDirectionAt(seconds, veer);
        const rain = traits.rain * showerAt(seconds);
        this.shared.u_weather.value.set(windDirection[0], windDirection[1], rain, traits.wind);
        const windSpeed = windSpeedAt(seconds, traits.gustiness) * traits.wind;
        for (const axis of [0, 1] as const) {
            const moved = this.drift[axis] + windDirection[axis] * windSpeed * deltaSeconds;
            this.drift[axis] = ((moved % hazeBankPeriod) + hazeBankPeriod) % hazeBankPeriod;
        }
        const strike = this.lightning.update(seconds, deltaSeconds, traits);
        showWeatherAir(this.shared, { traits, drift: this.drift, flash: this.lightning.flashAt(seconds) });
        const pixelAngle = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, world.pixelHeight);
        const { x, z } = camera.position;
        const gust = gustAtPoint(seconds, [x, z], veer, traits.gustiness);
        const weather = { rain, dust: traits.dust, wind: traits.wind };
        const densityNear = (kind: ParticleKind) => {
            const { follows } = particleLooks[kind];
            return world.densityNear(kind) * (follows ? weather[follows] : 1);
        };
        const openAir = openAirKinds.some((kind) => densityNear(kind) > 0.001);
        this.cover.update(world.renderer, this.scene, camera.position, openAir, world.covers(), world.coversVersion);
        this.air.update({
            eye: camera.position,
            deltaSeconds,
            windSpeed,
            windDirection,
            windHere: world.windHere,
            weather,
            gust,
            pixelAngle,
            densityNear: world.densityNear,
        });
        if (seconds - this.lastPools > poolSeconds || seconds < this.lastPools) {
            this.lastPools = seconds;
            this.mist.show(world.pools());
        }
        return { gust, windHere: world.windHere, wind: traits.wind, rain, ...(strike ? { strike } : {}) };
    }
}
