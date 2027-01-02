import { type Camera, DirectionalLight, type Object3D, type Scene, Vector3 } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { casterLayer, mirrorLayer, reflectiveLayer } from '../construction/buildChunk';
import { gloomUnder, seaSkyConfig } from '../design/seaWaters';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { clamp, dampFactor, lerp } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { WeatherTraits } from '../types/weather';
import { type ParticleKind, particleKinds } from '../types/zones';
import { AtmosphereMap, type BakeAfar } from './atmosphere/AtmosphereMap';
import { type AtmosphereWorld, channels, particleChannels, vectorLength } from './atmosphere/atmosphereBlend';
import type { DayClock, HoursKept } from './DayClock';
import { SkyDome } from './SkyDome';
import type { SeaAir } from './sea/Ocean';
import { sunShadowFilter } from './sunShadows';
import { lightningShade, weatherExposure, weatheredHazeDensity } from './weather/weatherAir';

/**
 * The sun's shadow box: `halfExtent` metres either side of the player across the sun, and `reach` metres
 * along it, from the sun's eye down past the player. Wide and deep enough for the far walls of a hall and for
 * walls and roofs a hundred metres overhead; outside it everything reads as sunlit.
 */
const shadowBox = { halfExtent: 48, reach: 400 } as const;
/** How far up the sun's eye sits from the player, so the tallest structure overhead still casts. */
const sunEyeMetres = 200;
/** How far, roughly, the player walks before the sun's shadow box follows (see `followFocus`). */
const shadowStepMetres = 2;
/** The share of the sun's light that what it falls on scatters back into the air round it. */
const scatteredSun = 0.3;
/** How strongly any open air catches a low sun in shafts (`SunShafts.ts`), over how bright its rays are (`HourLight.rays`). */
const openAirCatches = 0.14;
/** How quickly the eye adapts to a brighter or darker view, per second. */
const adaptationRate = 0.9;

/**
 * Where the eye looks, for adapting to the light: where it stands, and points ahead along the view,
 * each with its share.
 */
const lookSamples = [
    { distance: 0, weight: 0.4 },
    { distance: 5, weight: 0.25 },
    { distance: 12, weight: 0.2 },
    { distance: 24, weight: 0.15 },
] as const;

/**
 * Where to look for what hangs in the air near the eye: rings round it, out past the furthest any kind of
 * particle is drawn, so rain in the street outside shows from a doorway. Looked at a few times a second.
 */
const nearbyRings = [0, 6, 12] as const;
/** Rings further out, where only lying snow is looked for: it is seen from afar. */
const snowRings = [28, 52] as const;
const nearbySeconds = 0.25;

/**
 * The light and air of the world. Every surface is lit by the sky, ground and sun of its own place and
 * fogged by the haze of every place between it and the eye (see {@link AtmosphereMap}); the sky shows
 * each place's zenith. Only what belongs to the eye follows the player: exposure and grade adapt to the
 * places in view, gradually, as eyes do.
 */
export class AtmosphereRig {
    private readonly map: AtmosphereMap;
    private readonly sun = new DirectionalLight(0xffffff, 1);
    private readonly adapted = new Float32Array(vectorLength);
    private readonly target = new Float32Array(vectorLength);
    private readonly sample = new Float32Array(vectorLength);
    /** What {@link windAt} reads the map into. */
    private readonly probe = new Float32Array(vectorLength);
    private readonly forward = new Vector3();
    private adaptedOnce = false;
    /** Whether the clock has been told what the places round the first view keep. */
    private settled = false;
    /** The most of each kind of particle in the air near the eye, by {@link particleKinds} order. */
    private readonly nearby = new Float32Array(particleKinds.length);
    /** The most snow lying near the eye, and further out than any other thing in the air is looked for. */
    private snowNear = 0;
    /** How much of the works' smog hangs round the eye, on the whole. */
    private smogAround = 0;
    private nearbyAge = Number.POSITIVE_INFINITY;
    /** Whether the shadow box or what casts into it has moved since the sun's shadows were last drawn. */
    private shadowStale = true;

    /** The sky as it is drawn, round the whole scene. */
    readonly sky: Object3D;

    constructor(
        scene: Scene,
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        shadowMapSize: number,
        world: AtmosphereWorld,
        skyLayer: number,
        /** The world height of the land at a world point, which a sea of cloud floats over. */
        private readonly landAt: (point: Vec2) => number,
        private readonly clock: DayClock,
        /** Bakes the air off the page, where something can. */
        bakeAfar?: BakeAfar,
    ) {
        this.map = new AtmosphereMap(shared, world, landAt, bakeAfar);
        this.sky = new SkyDome(scene, shared, skyLayer).mesh;
        scene.background = null;
        scene.environmentIntensity = 1;
        this.sun.castShadow = true;
        const shadow = this.sun.shadow;
        // Drawn on demand: see `update`.
        shadow.autoUpdate = false;
        // What is new to the sun throws its shadow once its shader is compiled, rather than hold up the frame (`patches/`).
        shadow.camera.userData.whenCompiled = () => {
            this.shadowStale = true;
        };
        shadow.mapSize.set(shadowMapSize, shadowMapSize);
        Object.assign(shadow.camera, {
            left: -shadowBox.halfExtent,
            right: shadowBox.halfExtent,
            top: shadowBox.halfExtent,
            bottom: -shadowBox.halfExtent,
            near: 1,
            far: shadowBox.reach,
        });
        // Its own layers, rather than those of whichever camera happens to draw next.
        for (const layer of [reflectiveLayer, mirrorLayer, casterLayer]) shadow.camera.layers.enable(layer);
        shadow.camera.updateProjectionMatrix();
        // Depth bias is a share of the reach, about 6 cm; normal bias is in metres, a few of the finest texels.
        shadow.bias = -0.06 / shadowBox.reach;
        shadow.normalBias = 0.07;
        // three.js reads the filter off the shadow, though its types leave it out.
        Object.assign(shadow, { filterNode: sunShadowFilter(3, shadowMapSize) });
        scene.add(this.sun, this.sun.target);
    }

    get reflectionIntensity(): number {
        return this.adapted[channels.reflection];
    }

    /** How much of the wind reaches the places in view, from 0 to 1. */
    get wind(): number {
        return this.adapted[channels.wind];
    }

    /** How far the sun comes out through breaks in the cloud over the places in view, from 0 to 1. */
    get sunBreaks(): number {
        return this.adapted[channels.sunBreaks];
    }

    /** How much of the wind reaches world point `[x, z]`, from 0 to 1, as the shaders read it there. */
    windAt([x, z]: Vec2): number {
        this.probe.fill(0);
        this.map.sampleAt(x, z, this.probe);
        return this.probe[channels.wind];
    }

    /**
     * The daylight or moonlight that fills the air at world point `[x, z]` at this hour under `weather`, as a linear
     * colour: its sky, and the share of its sun that the ground and walls there scatter on.
     */
    daylightAt([x, z]: Vec2, weather: WeatherTraits): Vec3 {
        this.probe.fill(0);
        this.map.sampleAt(x, z, this.probe);
        const { probe } = this;
        const open = probe[channels.open];
        const sky = lerp(1, weather.fill, open);
        const sun = lerp(1, weather.sun, open) * open * scatteredSun;
        const { light } = this.clock;
        return [0, 1, 2].map(
            (index) =>
                probe[channels.sky + index] * lerp(1, light.fill[index], open) * sky +
                probe[channels.sun + index] * light.sun[index] * sun,
        ) as Vec3;
    }

    /** How open to the sky the places in view are, from 0 under a roof to 1 out in the weather. */
    get open(): number {
        return this.adapted[channels.open];
    }

    /** How strongly the air shimmers with heat in the places in view, from 0 to 1: less as the evening cools it. */
    get heat(): number {
        return this.adapted[channels.heat] * this.clock.light.heat;
    }

    /** How much richer the hour makes the colours of the places in view, from 0. */
    get vivid(): number {
        return this.clock.light.vivid * this.open;
    }

    /** The most of `kind` there is in the air near the eye, lately. */
    densityNear(kind: ParticleKind): number {
        return this.nearby[particleKinds.indexOf(kind)];
    }

    /** The most snow lying anywhere near the eye, from 0 to 1. */
    get snow(): number {
        return this.snowNear;
    }

    /**
     * What the sea takes of the air: the colour of its water, where it is in view, the daylight on it, and what of that the
     * weather lets down into it.
     */
    get seaAir(): Omit<SeaAir, 'wind'> {
        const near = this.adapted[channels.sea];
        const [sky, sun, water] = [channels.sky, channels.sun, channels.seaColor].map((channel) =>
            this.colorAt(channel),
        );
        const { u_openFill, u_openSun, u_weatherAir, u_weatherFlash, u_polarAurora } = this.shared;
        const total = (light: readonly number[]) => light.reduce((sum, value) => sum + value, 0);
        const fill = u_openFill.value.toArray().map((value, index) => sky[index] * value);
        const beam = u_openSun.value.toArray().map((value, index) => sun[index] * value * scatteredSun);
        const all = total(fill) + total(beam);
        // What a fair day at this hour would let down, against what this one does.
        const { x: dimmed, y: shaded } = u_weatherAir.value;
        const fair = total(fill) / Math.max(dimmed, 0.05) + total(beam) / Math.max(shaded, 0.05);
        const gloom = gloomUnder(all / Math.max(fair, 1e-4));
        const flash = u_weatherFlash.value.w * u_weatherFlash.value.z * seaSkyConfig.flash;
        return {
            beneath: {
                daylight: fill.map(
                    (value, index) => (value + beam[index]) * gloom + seaSkyConfig.aurora[index] * u_polarAurora.value,
                ) as Vec3,
                flash: lightningShade.map((value) => value * flash) as Vec3,
                sunlit: total(beam) / Math.max(all, 1e-4),
            },
            color: near > 0.08 ? [water[0] / near, water[1] / near, water[2] / near] : undefined,
            daylight: [0, 1, 2].map(
                (index) =>
                    sky[index] * this.clock.light.fill[index] + sun[index] * this.clock.light.sun[index] * scatteredSun,
            ) as Vec3,
        };
    }

    get tint(): Vec3 {
        return this.colorAt(channels.tint);
    }

    /** The colour of the shadows in the places in view (`Atmosphere.grade.shade`). */
    get shade(): Vec3 {
        return this.colorAt(channels.shade);
    }

    private colorAt(at: number): Vec3 {
        return [this.adapted[at], this.adapted[at + 1], this.adapted[at + 2]];
    }

    /** Has the light that falls straight in come from the lamps in the lid of the megastructure, or from the sky. */
    set fromLamps(isFrom: boolean) {
        this.clock.fromLamps = isFrom;
    }

    /** Has the hour stand still over the open places, or go on. */
    set hourStands(stands: boolean) {
        this.clock.stands = stands;
    }

    /** The plan changed under the player: rebuild the map of the air. */
    invalidate(): void {
        this.map.invalidate();
    }

    /**
     * Keeps the map around `camera`, and adapts the eye to what it looks at. `castersMoved` says that
     * something casting shadows was built, taken down or moved, so the sun's shadows need drawing again.
     * Under `weather` the haze of the open air thickens or thins.
     */
    update(
        deltaSeconds: number,
        camera: Camera,
        budgetMilliseconds: number,
        castersMoved = false,
        weather?: WeatherTraits,
    ): void {
        const { position } = camera;
        this.map.update([position.x, position.z], budgetMilliseconds);
        this.look(camera);
        this.nearbyAge += deltaSeconds;
        if (this.nearbyAge >= nearbySeconds) this.gatherNearby(position.x, position.z);
        const t = this.adaptedOnce ? dampFactor(adaptationRate, deltaSeconds) : 1;
        for (let index = 0; index < vectorLength; index++)
            this.adapted[index] += (this.target[index] - this.adapted[index]) * t;
        this.hangSmog(position, t);
        this.adaptedOnce = true;
        const open = this.adapted[channels.open];
        const sunTurned = this.clock.update(deltaSeconds, this.hoursKept(), !this.settled);
        this.settled = true;
        this.renderer.toneMappingExposure =
            this.adapted[channels.exposure] *
            lerp(1, this.clock.light.exposure, open) *
            (weather ? weatherExposure(open, weather) : 1);
        // Glowing air fades by the haze where the eye is; solid surfaces march their own.
        const haze = this.adapted[channels.fogDensity];
        this.shared.u_fogDensity.value = weather ? weatheredHazeDensity(haze, open, weather) : haze;
        this.shadowStale = this.followFocus(position, sunTurned) || castersMoved || this.shadowStale;
        if (this.shadowStale && this.map.sunNearby) {
            this.sun.shadow.needsUpdate = true;
            this.shadowStale = false;
        }
        this.shareShadow();
        this.fillWithSun(open, weather);
    }

    /** Whether the next view drawn draws the sun's shadows with it. */
    get areShadowsDue(): boolean {
        return this.sun.shadow.needsUpdate;
    }

    /** How the places in view keep the hours, or undefined where none of them lets the sky in. */
    private hoursKept(): HoursKept | undefined {
        const [open, hours, gold, overhead] = [channels.open, channels.hours, channels.gold, channels.overhead].map(
            (at) => this.target[at],
        );
        const skylit = Math.max(open, gold);
        if (skylit <= 0.05) return undefined;

        return { keeps: hours / skylit, gold: gold / skylit, overhead: overhead / skylit };
    }

    /** Hands the light the air catches to the shafts of sun (`SunShafts`): the sun's own, as the hour and the `weather` leave it. */
    private fillWithSun(open: number, weather?: WeatherTraits): void {
        const { rays } = this.clock.light;
        const amount = Math.max(this.adapted[channels.sunShafts], Math.max(...rays) * openAirCatches * open);
        const sun = this.colorAt(channels.sun).map(
            (level, index) => level * lerp(1, this.clock.light.sun[index] * (weather?.sun ?? 1), open) * amount,
        ) as Vec3;
        this.shared.u_sunShafts.value.set(...sun);
    }

    /** Hangs the smog over the land the eye is on: it comes on as the yards do, all over the sky at once, `t` of the way. */
    private hangSmog({ x, z }: Vector3, t: number): void {
        const smog = this.shared.u_smog.value;
        // Clear of the yards the ceiling moves to the next land unseen.
        const land = this.landAt([x, z]);
        smog.y += (land - smog.y) * (smog.x < 0.002 ? 1 : t);
        smog.x += (this.smogAround - smog.x) * t;
    }

    /** Hands the sun's shadows to what reads them, such as beams the rock cuts, once they are first drawn. */
    private shareShadow(): void {
        const depth = this.sun.shadow.map?.depthTexture;
        if (!depth) return;

        this.shared.u_sunShadow.value = depth;
        this.shared.u_sunShadowMatrix.value = this.sun.shadow.matrix;
    }

    /** What the eye adapts to: the air where it stands and along where it looks. */
    private look(camera: Camera): void {
        camera.getWorldDirection(this.forward);
        this.forward.y = 0;
        if (this.forward.lengthSq() < 1e-6) this.forward.set(0, 0, -1);
        this.forward.normalize();
        this.target.fill(0);
        for (const { distance, weight } of lookSamples) {
            this.map.sampleAt(
                camera.position.x + this.forward.x * distance,
                camera.position.z + this.forward.z * distance,
                this.sample,
            );
            for (let index = 0; index < vectorLength; index++) this.target[index] += this.sample[index] * weight;
        }
    }

    private gatherNearby(x: number, z: number): void {
        this.nearbyAge = 0;
        this.nearby.fill(0);
        this.snowNear = 0;
        const smog = { gathered: 0, weight: 0 };
        for (const radius of [...nearbyRings, ...snowRings]) {
            const points = radius === 0 ? 1 : 8;
            for (let point = 0; point < points; point++) {
                const angle = (point / points) * Math.PI * 2;
                this.map.sampleAt(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, this.sample);
                this.snowNear = Math.max(this.snowNear, this.sample[channels.snowCover]);
                if (radius > nearbyRings[nearbyRings.length - 1]) continue;

                // The yards themselves say how thick it is, and the halls between them hardly.
                const weight = this.sample[channels.open] + 0.05;
                smog.gathered += this.sample[channels.smog] * weight;
                smog.weight += weight;

                particleKinds.forEach((kind, index) => {
                    this.nearby[index] = Math.max(this.nearby[index], this.sample[particleChannels[kind]]);
                });
            }
        }
        // Half of what lies round about being the works' is enough for all of the sky over them.
        this.smogAround = clamp((2 * smog.gathered) / smog.weight, 0, 1);
    }

    /**
     * Keeps the sun's shadow box around the player. It moves in steps of whole shadow texels, against
     * shimmer, and about `shadowStepMetres` long, so its shadows are redrawn only now and then as the player walks.
     * The light itself turns with the sun every frame. Returns whether the shadows need drawing again.
     */
    private followFocus(focus: Vector3, sunTurned: boolean): boolean {
        const texel = (shadowBox.halfExtent * 2) / this.sun.shadow.mapSize.x;
        const step = Math.max(1, Math.round(shadowStepMetres / texel)) * texel;
        const x = Math.round(focus.x / step) * step;
        const z = Math.round(focus.z / step) * step;
        // Levels follow in whole storeys, so climbing a stair does not redraw the shadows at every step.
        const y = Math.round(focus.y / 4) * 4;
        const { position } = this.sun.target;
        const moved = x !== position.x || y !== position.y || z !== position.z;
        if (moved) {
            position.set(x, y, z);
            this.sun.target.updateMatrixWorld();
        }
        this.sun.position.copy(position).addScaledVector(this.clock.shining, sunEyeMetres);
        return moved || sunTurned;
    }
}
