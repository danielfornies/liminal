import { Data3DTexture, LinearFilter, type PerspectiveCamera, RepeatWrapping, RGFormat } from 'three';
import {
    abs,
    clamp,
    dot,
    exp,
    Fn,
    float,
    getViewPosition,
    If,
    interleavedGradientNoise,
    length,
    max,
    min,
    mix,
    normalize,
    pow,
    screenCoordinate,
    select,
    smoothstep,
    sqrt,
    texture3D,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node, TextureNode } from 'three/webgpu';
import { openAt } from '../materials/nodes/air';
import { namedLoop } from '../materials/nodes/namedLoop';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { hash, SeededRandom } from '../shared/random';
import { LandBelow } from './landBelow';
import { periodicLumps, periodicNoise } from './periodicNoise';
import { skyAir } from './skyAir';
import { lightningColor } from './weather/weatherAir';

/**
 * The sea of cloud where a place has one (`Atmosphere.cloudSea`). Lengths are in metres.
 *
 * - Its base lies over the land where the land would lie: `base.edge` over it at the edge of the sea, where
 *   the ways climb up through it from the ground, and `base.within` out in it, where the land has fallen
 *   far away beneath (`ZoneDefinition.aloft`) and the ways run over it. Its heaps rise `depth` over that.
 * - Its broad pattern repeats every `scale`, and its fluff every `fluffScale`. `coverage` is how much of the
 *   sky it fills, from 0 to 1.
 * - `extinction` is how much light a metre of its thickest cloud stops. Nearer the eye than `clearAround`
 *   it thins away, so someone walking through it sees mist round them rather than nothing.
 * - It is marched out to `reach`, and drifts `windMeters` for each unit the sky's clouds drift
 *   (`u_cloudDrift`), reshaping `churn` times as fast as they do.
 */
export const cloudSeaConfig = {
    base: { edge: 6, within: -30 },
    depth: 20,
    scale: 170,
    fluffScale: 26,
    coverage: 0.72,
    extinction: 0.6,
    clearAround: 4,
    reach: 1600,
    windMeters: 160,
    churn: 0.02,
    /** How far towards the sun a point looks for the cloud that shades it. */
    shadowReach: 4,
    /** How far the air between the eye and the cloud pales it, per metre. */
    hazePerMeter: 0.0011,
} as const;

/**
 * The world height of the sea of cloud's base, from the sky's air where it lies (`skyAir` layer 3): over the
 * land at the edge of the sea, sinking with it further out.
 */
export const cloudBase = (air: Node<'vec4'>): Node<'float'> => {
    const { edge, within } = cloudSeaConfig.base;
    return air.b.add(mix(edge, within, smoothstep(0.35, 0.95, air.g)));
};

/** Texels a side of the cloud's noise, which repeats every side. */
const volumeSize = 48;

/**
 * The cloud's noise, repeating on every side: in red, broad billows (smooth noise heaped into rounded
 * lumps); in green, finer lumps that fray their edges into fluff.
 */
const cloudVolume = (): Data3DTexture => {
    const random = new SeededRandom(hash(5113, 'cloud sea'));
    const lattice = (period: number) => Float32Array.from({ length: period ** 3 }, () => random.next());
    const points = (period: number) => Float32Array.from({ length: period ** 3 * 3 }, () => random.next());
    const octaves = [4, 8, 16].map((period) => ({ period, lattice: lattice(period) }));
    const [coarse, fine] = [
        { period: 4, points: points(4) },
        { period: 8, points: points(8) },
    ];
    const data = new Uint8Array(volumeSize ** 3 * 2);
    for (let z = 0; z < volumeSize; z++)
        for (let y = 0; y < volumeSize; y++)
            for (let x = 0; x < volumeSize; x++) {
                const at = (period: number) => [x, y, z].map((value) => ((value + 0.5) / volumeSize) * period);
                const smooth = octaves.reduce(
                    (sum, { period, lattice: values }, octave) =>
                        sum + periodicNoise(values, period, at(period)) * 0.5 ** octave,
                    0,
                );
                const billows = smooth / 1.75;
                const lumps = periodicLumps(coarse.points, coarse.period, at(coarse.period));
                const broad = billows * 0.45 + lumps * 0.8 - 0.2;
                const fluff = periodicLumps(fine.points, fine.period, at(fine.period));
                const index = (x + y * volumeSize + z * volumeSize * volumeSize) * 2;
                data[index] = Math.round(Math.min(1, Math.max(0, broad)) * 255);
                data[index + 1] = Math.round(fluff * 255);
            }
    const volume = new Data3DTexture(data, volumeSize, volumeSize, volumeSize);
    Object.assign(volume, {
        format: RGFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
        wrapR: RepeatWrapping,
        unpackAlignment: 1,
        needsUpdate: true,
    });
    return volume;
};

/** A one-texel stand-in for the cloud's noise, until a sea of cloud first comes near. */
const emptyVolume = (): Data3DTexture => {
    const volume = new Data3DTexture(new Uint8Array([0, 0]), 1, 1, 1);
    Object.assign(volume, { format: RGFormat, unpackAlignment: 1, needsUpdate: true });
    return volume;
};

/** What the march reads at each point: how thick the cloud is there, and how high up it, from 0 to 1. */
type CloudSample = { density: Node<'float'>; height: Node<'float'> };

/**
 * The sea of cloud, laid over the view after the scene is drawn and before the eye adapts, so it is lit and
 * glares as anything else does. Each pixel marches its ray through the deck of cloud between the eye and
 * whatever the depth says it shows, or out to the horizon where it shows the sky.
 *
 * - The cloud lies with flat bases at one height over the land, and heaps up into rounded crowns, frayed at
 *   their edges, with gaps between them through which the land shows far below.
 * - The sun lights its tops and edges, silver towards it; its bellies are shaded rose and lavender by the
 *   sky. Far off it pales into the haze.
 * - It drifts on the wind and slowly reshapes as the sky's clouds do.
 *
 * It costs one comparison a pixel where no place near has any (`u_cloudSeaNear`).
 */
export class CloudSea {
    private readonly volume = texture3D(emptyVolume());
    private readonly land: LandBelow;
    private filled = false;

    constructor(
        private readonly shared: SharedUniforms,
        private readonly steps: number,
    ) {
        this.land = new LandBelow(shared);
    }

    /** Bakes the cloud's noise the first time a sea of cloud is near, so no other place pays for it. */
    update(): void {
        this.land.update();
        if (this.filled || this.shared.u_cloudSeaNear.value <= 0) return;

        this.volume.value = cloudVolume();
        this.filled = true;
    }

    /** The view `colour`, with the sea of cloud laid over it along every ray out to what `depth` shows. */
    over(colour: Node<'vec4'>, depth: TextureNode, camera: PerspectiveCamera): Node<'vec4'> {
        const { shared } = this;
        const projectionInverse = uniform(camera.projectionMatrixInverse);
        const cameraWorld = uniform(camera.matrixWorld);
        return Fn(() => {
            const result = vec4(colour).toVar();
            If(shared.u_cloudSeaNear.greaterThan(0.002), () => {
                const at = uv().toVar();
                const sampled = depth.sample(at).level(float(0)).r.toVar();
                const view = getViewPosition(at, sampled, projectionInverse);
                const eye = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz.toVar();
                const toTarget = cameraWorld.mul(vec4(view, 1)).xyz.sub(eye).toVar();
                const direction = normalize(toTarget).toVar();
                const sky = sampled.greaterThanEqual(1);
                const surface = select(sky, float(cloudSeaConfig.reach), length(toTarget)).toVar();
                If(sky.and(direction.y.lessThan(0)), () => {
                    const land = this.land.seen(eye, direction, cloudSeaConfig.reach, this.lightAt(eye), (point) =>
                        this.sunThrough(point),
                    );
                    result.assign(vec4(mix(result.rgb, land.colour, land.seen), result.a));
                    surface.assign(select(land.seen.greaterThan(0), land.distance, surface));
                });
                const span = this.spanThroughDeck(eye, direction, surface);
                If(span.y.greaterThan(span.x), () => {
                    const { light, transmittance } = this.march(eye, direction, span);
                    result.assign(vec4(result.rgb.mul(transmittance).add(light), result.a));
                });
            });
            return result;
        })();
    }

    /** The light of the sky where the eye is: its haze, its zenith and its sun. */
    private lightAt(eye: Node<'vec3'>) {
        const { shared } = this;
        return {
            haze: skyAir(shared, eye.xz, 0).rgb.toVar(),
            zenith: skyAir(shared, eye.xz, 1).rgb.toVar(),
            sun: skyAir(shared, eye.xz, 2).rgb.toVar(),
        };
    }

    /** How much of the sun reaches `point` far below through the cloud, from a third under the thickest to all of it. */
    private sunThrough(point: Node<'vec3'>): Node<'float'> {
        const toSun = normalize(this.shared.u_sunDirection);
        const middle = cloudBase(skyAir(this.shared, point.xz, 3)).add(cloudSeaConfig.depth * 0.3);
        const along = middle.sub(point.y).div(max(toSun.y, 0.15));
        const { density } = this.sample(point.add(toSun.mul(along)), float(cloudSeaConfig.reach));
        return mix(1, 0.3, clamp(density.mul(1.5), 0, 1));
    }

    /**
     * Where along the ray from `eye` it is inside the deck, as distances from the eye, out to `surface`: a
     * span empty (its end before its start) where it never is. The deck's base is read under the eye, and
     * the span widened a little, as the base rolls with the land.
     */
    private spanThroughDeck(eye: Node<'vec3'>, direction: Node<'vec3'>, surface: Node<'float'>): Node<'vec2'> {
        const { base, depth } = cloudSeaConfig;
        const slack = 6;
        const land = skyAir(this.shared, eye.xz, 3).b;
        const low = land.add(base.within - slack);
        const high = land.add(base.edge + depth + slack);
        const rising = select(abs(direction.y).lessThan(1e-4), float(1e-4), direction.y);
        const toLow = low.sub(eye.y).div(rising);
        const toHigh = high.sub(eye.y).div(rising);
        const start = max(min(toLow, toHigh), 0);
        const end = min(min(max(toLow, toHigh), surface), cloudSeaConfig.reach);
        return vec2(start, end);
    }

    /** How thick the cloud is at `point`, `distance` from the eye, and how high up the deck it lies there. */
    private sample(point: Node<'vec3'>, distance: Node<'float'>): CloudSample {
        const { shared, volume } = this;
        const { depth, scale, fluffScale, coverage, windMeters, churn, clearAround } = cloudSeaConfig;
        const air = skyAir(shared, point.xz, 3);
        const height = point.y.sub(cloudBase(air)).div(depth).toVar();
        const drift = shared.u_cloudDrift;
        const carried = point.xz.sub(drift.xy.mul(windMeters)).toVar();
        const slice = drift.z.mul(churn);
        /** The broad noise at `point` scaled down by `across` metres, turned by `turn` so no two scales line up. */
        const broadAt = (across: number, turn: number, offset: number) => {
            const [c, s] = [Math.cos(turn), Math.sin(turn)];
            const u = carried.x.mul(c).sub(carried.y.mul(s)).div(across).add(offset);
            const v = carried.x
                .mul(s)
                .add(carried.y.mul(c))
                .div(across)
                .add(offset * 0.7);
            return volume.sample(vec3(u, slice.add(offset * 0.13), v)).level(float(0)).r;
        };
        // Wide stretches where the sea lies thick, and others where it opens on the land below.
        const cover = broadAt(scale * 3.7, 1.1, 0.31)
            .sub(0.5)
            .mul(0.9)
            .add(coverage);
        const broad = broadAt(scale, 0.45, 0)
            .mul(0.65)
            .add(broadAt(scale * 0.41, -0.8, 0.57).mul(0.35));
        const fluff = volume
            .sample(
                vec3(
                    carried.x.div(fluffScale),
                    point.y.div(fluffScale * 0.8).add(drift.z.mul(churn * 4)),
                    carried.y.div(fluffScale),
                ),
            )
            .level(float(0)).g;
        // Heaps narrow as they rise, so their crowns are round and their bases flat.
        const heap = broad.sub(cover.oneMinus()).sub(height.mul(height).mul(0.45));
        // Far off, finer than a pixel, the fluff evens out to its mean, so distant tops do not sparkle.
        const evened = mix(fluff, 0.4, smoothstep(fluffScale * 3, fluffScale * 20, distance));
        const frayed = heap.sub(evened.oneMinus().mul(0.16));
        const inDeck = smoothstep(0, 0.06, height).mul(smoothstep(1.05, 0.9, height));
        const density = clamp(frayed.mul(16), 0, 1)
            .mul(inDeck)
            .mul(air.g)
            .mul(openAt(shared, point.xz))
            .mul(smoothstep(0, clearAround, distance));
        return { density, height };
    }

    /**
     * The light the cloud scatters towards the eye along `span` of the ray, and how much of what lies behind
     * shows through. Steps lengthen with distance, so the near cloud is sharp and the far costs no more.
     */
    private march(
        eye: Node<'vec3'>,
        direction: Node<'vec3'>,
        span: Node<'vec2'>,
    ): { light: Node<'vec3'>; transmittance: Node<'float'> } {
        const { shared, steps } = this;
        const { extinction, shadowReach, hazePerMeter } = cloudSeaConfig;
        const { sun, zenith, haze } = this.lightAt(eye);
        const toSun = normalize(shared.u_sunDirection).toVar();
        const facing = max(dot(direction, toSun), 0);
        // Light through thin cloud towards the sun: a silver lining.
        const forward = pow(facing, 6).mul(0.6).add(pow(facing, 40).mul(1.2)).add(0.55).toVar();
        const skylight = zenith.mul(0.8).add(haze.mul(1.1)).toVar();
        // Lightning in the deck lights it from within round where it struck, out towards the far strikes.
        const flash = shared.u_weatherFlash;
        const struck = eye.xz.add(flash.xy.mul(mix(1200, 160, flash.z))).toVar();
        const belly = vec3(1.0, 0.82, 0.94);
        const jitter = interleavedGradientNoise(screenCoordinate.xy).toVar();
        const length = span.y.sub(span.x).toVar();
        const transmittance = float(1).toVar();
        const light = vec3(0).toVar();
        namedLoop('cloudStep', { start: 0, end: steps }, (index) => {
            If(transmittance.greaterThan(0.01), () => {
                const near = float(index).div(steps);
                const far = float(index).add(1).div(steps);
                const [from, to] = [near.mul(near), far.mul(far)];
                const distance = span.x.add(length.mul(mix(from, to, jitter))).toVar();
                const stepLength = length.mul(to.sub(from)).toVar();
                const point = eye.add(direction.mul(distance)).toVar();
                const { density, height } = this.sample(point, distance);
                If(density.greaterThan(0.002), () => {
                    const shading = this.sample(point.add(toSun.mul(shadowReach)), distance.add(shadowReach)).density;
                    const sunlit = exp(shading.mul(-extinction * shadowReach * 1.4));
                    const ambient = skylight
                        .mul(mix(belly, vec3(1), smoothstep(0, 0.8, height)))
                        .mul(height.mul(0.65).add(0.35));
                    const fromStrike = point.xz.sub(struck);
                    const nearStrike = exp(sqrt(dot(fromStrike, fromStrike)).div(-380))
                        .mul(0.9)
                        .add(0.1);
                    const lightning = lightningColor
                        .mul(flash.w.mul(nearStrike).mul(0.4))
                        .mul(height.oneMinus().mul(0.6).add(0.4));
                    const lit = sun.mul(sunlit).mul(forward).mul(0.75).add(ambient).add(lightning);
                    const aired = mix(lit, haze, exp(distance.mul(-hazePerMeter)).oneMinus());
                    const absorbed = exp(density.mul(stepLength).mul(-extinction)).toVar();
                    light.addAssign(aired.mul(transmittance.mul(absorbed.oneMinus())));
                    transmittance.mulAssign(absorbed);
                });
            });
        });
        return { light, transmittance };
    }
}
