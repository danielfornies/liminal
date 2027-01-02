import type { Mesh, Object3D, PerspectiveCamera, Scene } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { dampFactor, lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type ParticleKind, particleKinds } from '../../types/zones';
import type { WeatherFront, WeatherNow } from '../../world/WeatherSpells';
import { fogPeriods, fogWallAt } from '../atmosphere/fogNoise';
import type { CloudNoise } from '../CloudNoise';
import { AirParticles } from './AirParticles';
import { CoverMap } from './CoverMap';
import { CrowFlight } from './CrowFlight';
import { type BoltWay, Lightning, type Strike } from './Lightning';
import { PoolMist, type SteamSource } from './PoolMist';
import { particleLooks } from './particleLooks';
import { RainSplashes } from './RainSplashes';
import { sunBreakAt } from './sunBreaks';
import { Thunderheads } from './Thunderheads';
import { showWeatherAir, squallAt, thickenedByWall } from './weatherAir';
import { gustAtPoint, showerAt, type WindNow, windSpeedOf } from './wind';

/** What the weather reads of the world each frame. */
export type WeatherWorld = {
    seconds: number;
    deltaSeconds: number;
    camera: PerspectiveCamera;
    /** The height of the picture in pixels. */
    pixelHeight: number;
    /** How much of the wind reaches the eye, and how open to the sky it is, each from 0 to 1. */
    windHere: number;
    open: number;
    /** How far the sun comes out through breaks in the cloud where the player is (`Atmosphere.sunBreaks`). */
    sunBreaks: number;
    /** The most snow lying anywhere near, from 0 to 1 (`Atmosphere.snowCover`). */
    snowNear: number;
    /** What crows may wheel over in the chunks around (`ChunkContents.crowSigns`). */
    crowSigns: () => Vec3[];
    /** The weather over the player now (see `WeatherSpells`), and the wind as it blows in it. */
    sky: WeatherNow;
    wind: WindNow;
    densityNear: (kind: ParticleKind) => number;
    /** The next way for a bolt among the endless structure, where the player looks out on it. */
    struckTowers?: () => BoltWay | undefined;
    /** The pools near the player that steam. */
    steaming: () => SteamSource[];
    renderer: WebGPURenderer;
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

/**
 * How fast, a second, what lies in the rain soaks it up while it falls, dries once it stops, and is
 * forgotten once the player is away from any rain.
 */
const soakConfig = { soakRate: 0.4, dryRate: 0.02, awayRate: 1.5 } as const;

/**
 * How fog rides the wind, as shares of its speed: its banks, and the walls they gather into, which are slower and lie a
 * little `aslant` of it, in radians, so the banks roll through the walls and no fog slides by all of a piece.
 */
const fogDriftConfig = { banks: 1, walls: 0.7, aslant: 0.5, calmest: 0.25 } as const;

/** Seconds between looks at which pools near the player steam. */
const poolSeconds = 0.5;

/**
 * How the clouds move overhead. Speeds are in units of the cloud deck's noise a second, where one unit is
 * roughly a cloud's width overhead.
 */
const cloudConfig = {
    /** The drift of the air aloft, even when no wind blows below. */
    calmDrift: 0.01,
    /** The drift added for each metre a second the wind blows. */
    driftPerWind: 0.009,
    /** How much of that a sheltered place still sees: the wind aloft blows over walls. */
    sheltered: 0.4,
    /** How fast the clouds reshape, at rest and as a share of their drift. */
    calmChurn: 0.012,
    churnPerDrift: 0.6,
    /** How quickly the drift follows the wind, per second: the air aloft swells with the gusts, slowly. */
    followRate: 0.15,
} as const;

/**
 * The weather: the wind's heading, gusts and showers over time, and what the weather over the player does
 * to the open air, handed to every shader that sways, ripples or reads the air (`u_weather` and the rest),
 * the lightning, and what hangs in the air around the player.
 */
export class WeatherRig {
    private readonly air: AirParticles;
    private readonly mist: PoolMist;
    private readonly crows: CrowFlight;
    private readonly cover: CoverMap;
    private readonly lightning = new Lightning();
    private readonly splashes: RainSplashes;
    private readonly thunderheads: Thunderheads;
    /** How far the air has drifted on the wind, in metres, and its walls of fog, each wrapped where they repeat. */
    private readonly drift: Vec2 = [0, 0];
    private readonly wallDrift: Vec2 = [0, 0];
    private lastPools = Number.NEGATIVE_INFINITY;
    private cloudRate: number = cloudConfig.calmDrift;

    /**
     * `particleShare` of each kind's motes are drawn, as the quality allows; on `layer`. `coverLayers` hold
     * what keeps the rain off. The storm clouds are made of `noise`.
     */
    constructor(
        private readonly scene: Scene,
        private readonly shared: SharedUniforms,
        layer: number,
        particleShare: number,
        coverLayers: number[],
        renderer: WebGPURenderer,
        noise: CloudNoise,
    ) {
        this.air = new AirParticles(scene, shared, layer, particleShare);
        this.mist = new PoolMist(scene, shared, layer);
        this.crows = new CrowFlight(scene, shared, layer);
        this.cover = new CoverMap(shared, coverLayers);
        this.splashes = new RainSplashes(scene, shared, layer, particleShare);
        this.thunderheads = new Thunderheads(renderer, shared, noise);
    }

    /** All that comes and goes with the weather, hidden most of the time. */
    get meshes(): Mesh[] {
        return [...this.air.meshes, this.splashes.mesh, this.mist.mesh, this.crows.mesh];
    }

    update(world: WeatherWorld): WeatherHeard {
        const { seconds, deltaSeconds, camera, sky, wind } = world;
        const { traits } = sky;
        const { direction: windDirection, pivot } = wind;
        const { x, z } = camera.position;
        const wall = fogWallAt([x, z], this.wallDrift);
        const squall = squallAt(wall, traits);
        const rain = Math.min(1, traits.rain * showerAt(seconds) * squall);
        this.shared.u_weather.value.set(windDirection[0], windDirection[1], rain, traits.wind);
        this.shared.u_windPivot.value.set(...pivot.at, pivot.downwind, pivot.across);
        // The gust front where the eye is, as the trees there sway with it and the ears hear it.
        const gust = gustAtPoint(seconds, [x, z], wind, traits.gustiness);
        const windSpeed = windSpeedOf(gust) * traits.wind;
        this.driftFog(deltaSeconds, windDirection, windSpeed);
        this.driftClouds(deltaSeconds, windDirection, windSpeed, world.windHere);
        this.thunderheads.update(deltaSeconds, traits.thunderheads, camera.rotation.y);
        const storm: Vec2 | undefined = sky.front?.isShelf ? [-windDirection[0], -windDirection[1]] : undefined;
        const ground = world.struckTowers && { eye: camera.position.toArray(), way: world.struckTowers };
        const clouds = this.thunderheads.strikable();
        const strike = this.lightning.update(seconds, deltaSeconds, traits, clouds, storm, ground);
        const flash = this.lightning.flashAt(seconds);
        showWeatherAir(this.shared, { traits, drift: this.drift, wallDrift: this.wallDrift, flash });
        // What glows fades by the haze where the eye is, so by the wall of fog it stands in.
        this.shared.u_fogDensity.value *= lerp(1, thickenedByWall(wall, traits), world.open);
        this.showFront(windDirection, sky.front);
        const out = sunBreakAt(seconds, traits) * world.sunBreaks;
        this.shared.u_sunBreak.value = out < 0.004 ? 0 : out;
        const pixelAngle = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, world.pixelHeight);
        const weather = { rain, dust: traits.dust * squall, wind: traits.wind, snow: traits.snow * squall };
        const densityNear = (kind: ParticleKind) => {
            const { follows } = particleLooks[kind];
            return world.densityNear(kind) * (follows ? weather[follows] : 1);
        };
        const openAir = world.snowNear > 0.001 || openAirKinds.some((kind) => densityNear(kind) > 0.001);
        this.shared.u_snowNear.value = world.snowNear;
        this.crows.update(deltaSeconds, camera, world.crowSigns(), traits.snow);
        this.cover.update(world.renderer, this.scene, camera.position, openAir, world.covers(), world.coversVersion);
        const rainNear = world.densityNear('rain') > 0.001;
        this.soak(deltaSeconds, rainNear, rain);
        this.splashes.update(camera.position, rainNear && rain > 0.001, pixelAngle);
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
            this.mist.show(world.steaming());
        }
        return { gust, windHere: world.windHere, wind: traits.wind, rain, ...(strike ? { strike } : {}) };
    }

    /** Stands the front the next weather comes behind upwind, where there is one. */
    private showFront([x, z]: Vec2, front: WeatherFront | undefined): void {
        this.shared.u_front.value.set(-x, -z, front?.comes ?? 0, front?.shows ?? 0);
        if (front) this.shared.u_frontLook.value.set(...front.tint, front.isShelf ? 1 : 0);
    }

    /** Carries the haze's banks and walls along the wind, never quite still, however calm it is. */
    private driftFog(deltaSeconds: number, [x, z]: Vec2, windSpeed: number): void {
        const { banks, walls, aslant, calmest } = fogDriftConfig;
        const metres = Math.max(windSpeed, calmest) * deltaSeconds;
        const [cos, sin] = [Math.cos(aslant), Math.sin(aslant)];
        const carry = (drift: Vec2, [alongX, alongZ]: Vec2, share: number, period: number) => {
            const wrapped = (moved: number) => ((moved % period) + period) % period;
            drift[0] = wrapped(drift[0] + alongX * metres * share);
            drift[1] = wrapped(drift[1] + alongZ * metres * share);
        };
        carry(this.drift, [x, z], banks, fogPeriods.fine);
        carry(this.wallDrift, [x * cos - z * sin, x * sin + z * cos], walls, fogPeriods.walls);
    }

    /**
     * Soaks what lies in the rain near the player while `rain` falls, and dries it slowly once it stops:
     * `u_rainSoak`. Away from any rain (`rainNear` false) it is let go quickly, since nothing there shows it.
     */
    private soak(deltaSeconds: number, rainNear: boolean, rain: number): void {
        const { soakRate, dryRate, awayRate } = soakConfig;
        const uniform = this.shared.u_rainSoak;
        const target = rainNear ? Math.min(1, rain * 2) : 0;
        const rate = !rainNear ? awayRate : target > uniform.value ? soakRate : dryRate;
        uniform.value += (target - uniform.value) * dampFactor(rate, deltaSeconds);
        if (uniform.value < 0.002) uniform.value = 0;
    }

    /**
     * Carries the clouds along the wind, faster the harder it blows and the more of it reaches the places in
     * view (`windHere`), and lets them reshape the faster the more they drift.
     */
    private driftClouds(deltaSeconds: number, [x, z]: [number, number], windSpeed: number, windHere: number): void {
        const { calmDrift, driftPerWind, sheltered, calmChurn, churnPerDrift, followRate } = cloudConfig;
        const exposed = lerp(sheltered, 1, windHere);
        const target = calmDrift + driftPerWind * windSpeed * exposed;
        this.cloudRate += (target - this.cloudRate) * dampFactor(followRate, deltaSeconds);
        const drift = this.shared.u_cloudDrift.value;
        drift.x += x * this.cloudRate * deltaSeconds;
        drift.y += z * this.cloudRate * deltaSeconds;
        drift.z += (calmChurn + churnPerDrift * this.cloudRate) * deltaSeconds;
    }
}
